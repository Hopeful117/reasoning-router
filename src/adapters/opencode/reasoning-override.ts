import { Plugin } from "@opencode/plugin"
import type { ClassificationInput, ClassificationResult, ContextMessage } from "../../core/classification.ts"
import { assessWithProjection, type TaskAssessment, type TaskAssessmentInput } from "../../core/task-assessment.ts"
import {
  CAPABILITY_ROUTE,
  decideRouting,
  type RoutingDecision,
} from "../../core/routing-policy.ts"
import { shouldRoute } from "../../core/mode-policy.ts"
import { DecisionState } from "./decision-state.ts"
import { DecisionRouterRpc } from "./decision-rpc.cjs"
import { setupModeControl } from "./mode-control.ts"
import type { TranscriptIdentity } from "./turn-identity.ts"

export const TARGET_PROVIDER_ID = "openai"
export const TARGET_MODEL_ID = "gpt-6-luna"

export type EligibilityReason =
  | "ELIGIBLE_INITIAL_USER_REQUEST"
  | "INELIGIBLE_INVALID_REQUEST"
  | "INELIGIBLE_MESSAGE_COUNT"
  | "INELIGIBLE_NON_USER_MESSAGE"
  | "INELIGIBLE_MISSING_MESSAGE_ID"
  | "INELIGIBLE_NON_TEXT_CONTENT"
  | "INVALID_REQUEST_TOO_LARGE"

export type RouteResult = {
  eligibility: EligibilityReason
  classification?: ClassificationResult
  /** Story 0022: the assessment the policy consumed; transient, never persisted. */
  assessment?: TaskAssessment
  /** Story 0017 D8: availability label of the conversation layer used; never its content. */
  conversation?: "provided" | "partial" | "unavailable"
  decision: RoutingDecision
}

/** Story 0017 layers an adapter supplies alongside the current request. */
export type ConversationLayers = Pick<TaskAssessmentInput, "conversation" | "turn">

const MAX_PRIOR_MESSAGES = 4
const COMPACTION_METADATA = /compact|summar/iu

/** Maps one transcript message; `undefined` means its shape cannot be characterized. */
function mapPriorMessage(message: unknown): ContextMessage[] | undefined {
  if (!isRecord(message) || !Array.isArray(message.content)) return undefined
  if (isRecord(message.metadata) && Object.keys(message.metadata).some((key) => COMPACTION_METADATA.test(key))) {
    return undefined
  }
  if (message.role === "tool") return [{ role: "tool", text: "" }]
  if (message.role !== "user" && message.role !== "assistant") return undefined
  const texts: string[] = []
  let tool = false
  for (const part of message.content as unknown[]) {
    if (!isRecord(part)) return undefined
    if (part.type === "text" && typeof part.text === "string") texts.push(part.text)
    else if (part.type === "tool-call" || part.type === "tool-result") tool = true
    // Assistant reasoning is never read.
    else if (part.type === "reasoning" && message.role === "assistant") continue
    else return undefined
  }
  const mapped: ContextMessage[] = []
  if (texts.length > 0) mapped.push({ role: message.role, text: texts.join("") })
  if (tool) mapped.push({ role: "tool", text: "" })
  return mapped
}

/**
 * Story 0017 Section 4.3: the bounded conversation before the correlated current message. Tool
 * activity is flagged, never read. A history the adapter cannot characterize is `unavailable`.
 */
export function priorConversation(messages: readonly unknown[], currentIndex: number): ConversationLayers {
  const prior = messages.slice(0, Math.max(0, currentIndex))
  const turn = { kind: prior.length === 0 ? "initial" as const : "continuation" as const }
  const mapped: ContextMessage[] = []
  for (const message of prior) {
    const entries = mapPriorMessage(message)
    if (entries === undefined) return { conversation: { availability: "unavailable" }, turn }
    mapped.push(...entries)
  }
  // One entry beyond the window tells the analysis that older history exists (Story 0017 D4).
  return { conversation: { availability: "provided", value: mapped.slice(-(MAX_PRIOR_MESSAGES + 1)) }, turn }
}

const MAX_CURRENT_REQUEST_BYTES = 16 * 1024
const encoder = new TextEncoder()

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function currentText(message: unknown): string | undefined {
  if (!isRecord(message) || message.role !== "user" || !Array.isArray(message.content)) return
  const parts: string[] = []
  let bytes = 0
  for (const part of message.content as unknown[]) {
    if (!isRecord(part) || part.type !== "text" || typeof part.text !== "string") return
    bytes += encoder.encode(part.text).byteLength
    if (bytes > MAX_CURRENT_REQUEST_BYTES) return
    parts.push(part.text)
  }
  return parts.join("")
}

function requestWithCurrentMessage(request: unknown, message: unknown): unknown {
  if (!isRecord(request) || !isRecord(message)) return request
  return {
    ...request,
    messages: [{
      id: message.id,
      role: message.role,
      content: message.content,
    }],
  }
}

/**
 * The supported initial path is deliberately narrow: a primary context request
 * with one identified user message and text-only content. Never infer "current"
 * from the last message in a multi-message transcript.
 */
function extractInitialUserRequest(messages: unknown): {
  eligibility: EligibilityReason
  input?: ClassificationInput
} {
  if (!Array.isArray(messages)) return { eligibility: "INELIGIBLE_INVALID_REQUEST" }
  if (messages.length !== 1) return { eligibility: "INELIGIBLE_MESSAGE_COUNT" }

  const message: unknown = messages[0]
  if (!isRecord(message) || !Array.isArray(message.content)) {
    return { eligibility: "INELIGIBLE_INVALID_REQUEST" }
  }
  if (message.role !== "user") return { eligibility: "INELIGIBLE_NON_USER_MESSAGE" }
  if (typeof message.id !== "string" || message.id.trim().length === 0) {
    return { eligibility: "INELIGIBLE_MISSING_MESSAGE_ID" }
  }

  const textParts: string[] = []
  let totalBytes = 0
  for (const part of message.content as unknown[]) {
    if (!isRecord(part) || part.type !== "text" || typeof part.text !== "string") {
      return { eligibility: "INELIGIBLE_NON_TEXT_CONTENT" }
    }
    totalBytes += encoder.encode(part.text).byteLength
    if (totalBytes > MAX_CURRENT_REQUEST_BYTES) {
      return { eligibility: "INVALID_REQUEST_TOO_LARGE" }
    }
    textParts.push(part.text)
  }

  return {
    eligibility: "ELIGIBLE_INITIAL_USER_REQUEST",
    input: { requestText: textParts.join("") },
  }
}

/**
 * Runs the deterministic classifier and mutates only reasoningEffort when the
 * pure policy authorizes an override. All preservation branches are no-write.
 */
export function routeRequest(
  request: unknown,
  hostVersion: unknown,
  layers: ConversationLayers = {},
): RouteResult {
  try {
    if (!isRecord(request) || !isRecord(request.model) || !isRecord(request.options)) {
      return {
        eligibility: "INELIGIBLE_INVALID_REQUEST",
        decision: { kind: "preserve", reason: "PRESERVE_INVALID_INPUT" },
      }
    }
    const extracted = extractInitialUserRequest(request.messages)
    if (!extracted.input) {
      return {
        eligibility: extracted.eligibility,
        decision: {
          kind: "preserve",
          reason: extracted.eligibility === "INELIGIBLE_INVALID_REQUEST"
            || extracted.eligibility === "INVALID_REQUEST_TOO_LARGE"
            ? "PRESERVE_INVALID_INPUT"
            : "PRESERVE_INELIGIBLE",
        },
      }
    }
    if (request.model.providerID !== TARGET_PROVIDER_ID) {
      return {
        eligibility: extracted.eligibility,
        decision: { kind: "preserve", reason: "PRESERVE_UNSUPPORTED_PROVIDER" },
      }
    }
    if (request.model.id !== TARGET_MODEL_ID) {
      return {
        eligibility: extracted.eligibility,
        decision: { kind: "preserve", reason: "PRESERVE_UNSUPPORTED_MODEL" },
      }
    }
    if (hostVersion !== CAPABILITY_ROUTE.hostVersion) {
      return {
        eligibility: extracted.eligibility,
        decision: { kind: "preserve", reason: "PRESERVE_CAPABILITY_UNAVAILABLE" },
      }
    }
    const { assessment, classification } = assessWithProjection({ request: { text: extracted.input.requestText }, ...layers })
    const conversation = layers.conversation?.availability ?? "unavailable"
    const decision = decideRouting({
      eligible: true,
      validInput: true,
      providerID: request.model.providerID,
      modelID: request.model.id,
      assessment,
      currentEffort: request.options.reasoningEffort,
      capabilitiesAvailable: hostVersion === CAPABILITY_ROUTE.hostVersion,
    })
    if (decision.kind === "override") request.options.reasoningEffort = decision.effort
    return { eligibility: extracted.eligibility, classification, assessment, conversation, decision }
  } catch {
    return {
      eligibility: "INELIGIBLE_INVALID_REQUEST",
      decision: { kind: "preserve", reason: "PRESERVE_ROUTING_ERROR" },
    }
  }
}

export default Plugin.define({
  id: "reasoning-router",
  async setup(ctx) {
    const modeControl = await setupModeControl(ctx)
    const decisionState = new DecisionState()
    let promptRegistration: Awaited<ReturnType<typeof ctx.session.hook>> | undefined
    let contextRegistration: Awaited<ReturnType<typeof ctx.session.hook>> | undefined
    let rpcRegistration: Awaited<ReturnType<typeof ctx.rpc.register<typeof DecisionRouterRpc>>> | undefined
    let unsubscribeState: (() => void) | undefined
    let unsubscribeModes: (() => void) | undefined
    let invalidationPending = false
    let invalidationRunning = false

    const invalidate = () => {
      if (!rpcRegistration) return
      invalidationPending = true
      if (invalidationRunning) return
      invalidationRunning = true
      void (async () => {
        while (invalidationPending && rpcRegistration) {
          invalidationPending = false
          await rpcRegistration.events.emit("invalidated", {}).catch(() => undefined)
        }
      })().finally(() => {
        invalidationRunning = false
        if (invalidationPending) invalidate()
      })
    }

    try {
      if (ctx.rpc) {
        try {
          rpcRegistration = await ctx.rpc.register(DecisionRouterRpc, {
            getSnapshot: async (input) => {
              const { sessionID } = input as { sessionID: string }
              return decisionState.snapshot(sessionID, modeControl.modes.mode(sessionID))
            },
          })
          unsubscribeState = decisionState.subscribe(invalidate)
          unsubscribeModes = modeControl.modes.onChange((sessionID, mode) => {
            decisionState.modeChanged(sessionID, mode)
          })
        } catch {
          // Projection transport failure must not change routing or mode behavior.
          await rpcRegistration?.dispose().catch(() => undefined)
          rpcRegistration = undefined
        }
      }

      promptRegistration = await ctx.session.hook("prompt", (event) => {
        try {
          const mode = modeControl.modes.mode(event.sessionID)
          if (!shouldRoute(mode)) return
          modeControl.modes.identities.observe(event.sessionID, event.messageID)
          decisionState.awaiting(event.sessionID, mode)
        } catch {
          modeControl.modes.identities.blockSession(event?.sessionID)
        }
      })
      contextRegistration = await ctx.session.hook("context", (request) => {
        try {
          if (!shouldRoute(modeControl.modes.mode(request.sessionID))) return
          if (!isRecord(request)
            || !isRecord(request.model)
            || !isRecord(request.options)
            || !Array.isArray(request.messages)) return

          const transcript: TranscriptIdentity[] = request.messages.map((message: unknown) => ({
            id: isRecord(message) ? message.id : undefined,
            role: isRecord(message) ? message.role : undefined,
            ordinaryTextUser: currentText(message) !== undefined,
          }))
          const resolution = modeControl.modes.identities.resolve(request.sessionID, transcript)
          let message: unknown
          let layers: ConversationLayers = {}

          if (resolution.kind === "matched") {
            const matches = request.messages.filter((candidate: unknown) =>
              isRecord(candidate) && candidate.id === resolution.messageID,
            )
            if (matches.length !== 1 || currentText(matches[0]) === undefined) {
              modeControl.modes.identities.blockSession(request.sessionID)
              return
            }
            message = matches[0]
            layers = priorConversation(
              request.messages,
              request.messages.findIndex((candidate: unknown) => isRecord(candidate) && candidate.id === resolution.messageID),
            )
          } else {
            return
          }

          if (currentText(message) === undefined) return
          const result = routeRequest(requestWithCurrentMessage(request, message), ctx.app.version, layers)
          const optionEffect = result.decision.kind === "override" &&
              request.options.reasoningEffort === result.decision.effort
            ? "applied"
            : "preserved"
          decisionState.record(request.sessionID, modeControl.modes.mode(request.sessionID), result, optionEffect)
        } catch {
          // Hook failures are fail-open; no request option is changed here.
        }
      })
    } catch (error) {
      await contextRegistration?.dispose().catch(() => undefined)
      await promptRegistration?.dispose().catch(() => undefined)
      unsubscribeModes?.()
      unsubscribeState?.()
      await rpcRegistration?.dispose().catch(() => undefined)
      decisionState.clear()
      await modeControl.cleanup()
      throw error
    }

    return async () => {
      await contextRegistration?.dispose().catch(() => undefined)
      await promptRegistration?.dispose().catch(() => undefined)
      unsubscribeModes?.()
      unsubscribeState?.()
      await rpcRegistration?.dispose().catch(() => undefined)
      decisionState.clear()
      await modeControl.cleanup()
    }
  },
})
