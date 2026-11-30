import { Plugin } from "@opencode/plugin"
import { classify, type ClassificationInput, type ClassificationResult } from "../../core/classification.ts"
import {
  CAPABILITY_ROUTE,
  decideRouting,
  type RoutingDecision,
} from "../../core/routing-policy.ts"
import { shouldRoute } from "../../core/mode-policy.ts"
import { setupModeControl } from "./mode-control.ts"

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
  decision: RoutingDecision
}

const MAX_CURRENT_REQUEST_BYTES = 16 * 1024
const encoder = new TextEncoder()

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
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
    const classification = classify(extracted.input)
    const decision = decideRouting({
      eligible: true,
      validInput: true,
      providerID: request.model.providerID,
      modelID: request.model.id,
      classification,
      currentEffort: request.options.reasoningEffort,
      capabilitiesAvailable: hostVersion === CAPABILITY_ROUTE.hostVersion,
    })
    if (decision.kind === "override") request.options.reasoningEffort = decision.effort
    return { eligibility: extracted.eligibility, classification, decision }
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
    let hookRegistration: Awaited<ReturnType<typeof ctx.session.hook>> | undefined

    try {
      hookRegistration = await ctx.session.hook("context", (request) => {
        if (!shouldRoute(modeControl.modes.mode(request.sessionID))) return
        routeRequest(request, ctx.app.version)
      })
    } catch (error) {
      await modeControl.cleanup()
      throw error
    }

    return async () => {
      await hookRegistration?.dispose().catch(() => undefined)
      await modeControl.cleanup()
    }
  },
})
