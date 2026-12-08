import { classify } from "../../core/classification.ts"
import {
  decideAnthropicEffort,
  recommendAnthropicEffort,
  type AnthropicTargetEffort,
} from "../../core/anthropic-effort-policy.ts"
import type { ReasoningMode } from "../../core/mode-policy.ts"
import type { ReasoningLevel } from "../../core/classification.ts"

/**
 * Story 0013 Section 5.1 / D2 (owner decision 2026-12-08, option a): `composer` and `sdk` are
 * qualified. The Q4 probe showed Desktop composer prompts arrive as `sdk`; app-generated Desktop
 * deliveries may share that origin and be indistinguishable from typed prompts (accepted caveat).
 */
export const QUALIFIED_ORIGINS: ReadonlySet<string> = new Set(["composer", "sdk"])
/** Section 5 amendment (0.1.3): a queued admission stays correlatable for at most this long. */
export const ADMISSION_TTL_MS = 60_000

export type IneligibleReason =
  | "NO_ADMISSION"
  | "AMBIGUOUS_ASSOCIATION"
  | "UNQUALIFIED_ORIGIN"
  | "QUEUED_OR_DELIVERED"
  | "META_OR_COMMAND"
  | "TEXT_CHANGED"
  | "CONTINUATION"

export type AbstentionReason = "NON_TEXT_CONTENT" | "EXPLICIT_EFFORT_REQUEST" | "UNCERTAIN" | "INVALID_CLASSIFICATION"

export type StepPreserveReason =
  | "ALREADY_MATCHING"
  | "MODEL_CHANGED"
  | "NATIVE_EFFORT_UNKNOWN"
  | "EXPLICIT_MAX"
  | "MODE_CHANGED"

/** Coarse, prompt-free turn summary: the only decision data that leaves this module. */
export type TurnSummary = {
  modeAtStart: Exclude<ReasoningMode, "manual">
  eligibility: "ELIGIBLE" | IneligibleReason
  abstention?: AbstentionReason
  level?: ReasoningLevel
  confidence?: "MEDIUM" | "HIGH"
  targetEffort?: AnthropicTargetEffort
  stepsSeen: number
  stepsOverridden: number
  lastStep?: "OVERRIDE_REQUESTED" | StepPreserveReason
  ended?: "answer" | "aborted" | "error" | "refusal" | "unknown"
  /** Volatile per-turn observation (Q6/Q8/Q10): the model the API reported and cache token sums. */
  answeringModel?: string
  stepsWithUsage?: number
  cacheReadTokens?: number
  cacheCreationTokens?: number
  /** How the admission was matched: while `prompt.submit` was pending, or after it queued. */
  correlation?: "in-flight" | "queued"
}

type TurnRecord = TurnSummary & { turnId: string; modelChanged: boolean }

type Slot = {
  owner: symbol
  digest: string
  status: "candidate" | "ambiguous" | "rejected"
  reason?: IneligibleReason
  hasAttachments: boolean
  admittedAt: number
  queued: boolean
}

/** How `prompt.submit`'s `next` settled: the prompt entered or queued, a hook dropped it, or it failed. */
export type AdmissionOutcome = "entered" | "dropped" | "failed"

export type AdmissionInput = {
  text: unknown
  originKind: unknown
  isMeta: unknown
  command: unknown
  turnId: unknown
  hasAttachments: boolean
  mode: ReasoningMode
  now: number
}

export type StepInput = {
  turnId: unknown
  agentId: unknown
  model: unknown
  effort: unknown
  mode: ReasoningMode
}

export type StepDecision = { kind: "override"; effort: AnthropicTargetEffort } | { kind: "pass" }

const encoder = new TextEncoder()
const ULTRATHINK = /(^|[^\p{L}\p{N}_])ultrathink($|[^\p{L}\p{N}_])/iu

export async function digestText(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(text)))
  let hex = ""
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0")
  return hex
}

/**
 * Bounded, process-local correlation between one human prompt admission and one main-loop
 * turn (Story 0013 Section 5, amended for 0.1.3). Holds at most one digest, never prompt text.
 * A turn is eligible only when its text digest equals a single unambiguous, unexpired admission;
 * any doubt yields an ineligible record, so requests are preserved.
 */
export class TurnCorrelator {
  private slot: Slot | undefined
  private readonly records = new Map<string, TurnRecord>()

  /**
   * Returns a settle function to call when `prompt.submit`'s `next` settles. On the Desktop SDK
   * host `next` can resolve when the prompt is queued, before `turn.start`, so an entered
   * candidate stays correlatable until consumed, superseded, expired, or reset.
   */
  async admit(input: AdmissionInput): Promise<(outcome: AdmissionOutcome) => void> {
    if (input.mode === "manual" || typeof input.text !== "string") return noop
    this.expire(input.now)
    if (this.slot !== undefined) {
      this.slot.status = "ambiguous"
      delete this.slot.reason
      return noop
    }
    const owner = Symbol("admission")
    const reason = admissionRejection(input)
    const slot: Slot = {
      owner,
      digest: "",
      status: reason === undefined ? "candidate" : "rejected",
      hasAttachments: input.hasAttachments,
      admittedAt: input.now,
      queued: false,
      ...(reason === undefined ? {} : { reason }),
    }
    this.slot = slot
    try {
      slot.digest = await digestText(input.text)
    } catch {
      slot.status = "ambiguous"
    }
    return (outcome) => {
      if (this.slot?.owner !== owner) return
      if (outcome !== "entered" || this.slot.status !== "candidate") {
        this.slot = undefined
        return
      }
      this.slot.queued = true
    }
  }

  /** Classifies once per eligible main-loop turn. Returns undefined when not tracked. */
  async startTurn(input: { turnId: unknown; agentId: unknown; text: unknown; mode: ReasoningMode; now: number }): Promise<TurnSummary | undefined> {
    if (input.agentId !== undefined || typeof input.turnId !== "string") return undefined
    // Only one main-loop turn runs at a time: an older incomplete record is abandoned.
    this.records.clear()
    if (input.mode === "manual") return undefined
    const record: TurnRecord = {
      turnId: input.turnId,
      modeAtStart: input.mode,
      eligibility: "NO_ADMISSION",
      stepsSeen: 0,
      stepsOverridden: 0,
      modelChanged: false,
    }
    this.records.set(input.turnId, record)
    if (typeof input.text !== "string" || input.text.length === 0) {
      record.eligibility = "CONTINUATION"
      return summarize(record)
    }
    this.expire(input.now)
    const slot = this.slot
    if (slot === undefined) return summarize(record)
    // Consumed by this main-loop turn whatever the outcome: it can never correlate another.
    this.slot = undefined
    if (slot.status === "ambiguous" || slot.digest === "") {
      record.eligibility = "AMBIGUOUS_ASSOCIATION"
      return summarize(record)
    }
    let digest: string
    try {
      digest = await digestText(input.text)
    } catch {
      record.eligibility = "AMBIGUOUS_ASSOCIATION"
      return summarize(record)
    }
    if (digest !== slot.digest) {
      record.eligibility = slot.status === "candidate" ? "TEXT_CHANGED" : "AMBIGUOUS_ASSOCIATION"
      return summarize(record)
    }
    record.correlation = slot.queued ? "queued" : "in-flight"
    if (slot.status === "rejected") {
      record.eligibility = slot.reason ?? "AMBIGUOUS_ASSOCIATION"
      return summarize(record)
    }
    record.eligibility = "ELIGIBLE"
    if (slot.hasAttachments) {
      record.abstention = "NON_TEXT_CONTENT"
      return summarize(record)
    }
    if (ULTRATHINK.test(input.text)) {
      record.abstention = "EXPLICIT_EFFORT_REQUEST"
      return summarize(record)
    }
    const recommendation = recommendAnthropicEffort(classify({ requestText: input.text }))
    if (recommendation.kind === "abstain") {
      record.abstention = recommendation.reason
      return summarize(record)
    }
    record.level = recommendation.level
    record.confidence = recommendation.confidence
    record.targetEffort = recommendation.effort
    return summarize(record)
  }

  /** Story 0013 Section 6: effort-only, exact-model, main-loop, eligible AUTO turns. */
  step(input: StepInput): StepDecision {
    if (input.agentId !== undefined || typeof input.turnId !== "string") return pass
    const record = this.records.get(input.turnId)
    if (record === undefined) return pass
    record.stepsSeen += 1
    if (record.modeAtStart !== "auto" || record.eligibility !== "ELIGIBLE" || record.targetEffort === undefined) {
      return pass
    }
    if (input.mode !== "auto") return preserve(record, "MODE_CHANGED")
    if (record.modelChanged) return preserve(record, "MODEL_CHANGED")
    const decision = decideAnthropicEffort({
      target: record.targetEffort,
      modelID: input.model,
      nativeEffort: input.effort,
    })
    if (decision.kind === "override") {
      record.stepsOverridden += 1
      record.lastStep = "OVERRIDE_REQUESTED"
      return decision
    }
    switch (decision.reason) {
      case "PRESERVE_UNSUPPORTED_MODEL":
        record.modelChanged = true
        return preserve(record, "MODEL_CHANGED")
      case "PRESERVE_NATIVE_EFFORT_UNKNOWN":
        return preserve(record, "NATIVE_EFFORT_UNKNOWN")
      case "PRESERVE_EXPLICIT_MAX":
        return preserve(record, "EXPLICIT_MAX")
      case "NOOP_ALREADY_MATCHING":
        return preserve(record, "ALREADY_MATCHING")
    }
  }

  /** Finalizes and deletes the main-loop record; returns its summary for display. */
  complete(input: { turnId: unknown; agentId: unknown; reason: unknown }): TurnSummary | undefined {
    if (input.agentId !== undefined || typeof input.turnId !== "string") return undefined
    const record = this.records.get(input.turnId)
    if (record === undefined) return undefined
    this.records.delete(input.turnId)
    record.ended = isEndReason(input.reason) ? input.reason : "unknown"
    return summarize(record)
  }

  /** Records what the API reported for a tracked main-loop step; never prompt content. */
  observe(input: { turnId: unknown; agentId: unknown; usage: unknown }): void {
    if (input.agentId !== undefined || typeof input.turnId !== "string") return
    const record = this.records.get(input.turnId)
    if (record === undefined || typeof input.usage !== "object" || input.usage === null) return
    const usage = input.usage as Record<string, unknown>
    if (typeof usage.model === "string" && usage.model.length <= 128) record.answeringModel = usage.model
    record.stepsWithUsage = (record.stepsWithUsage ?? 0) + 1
    record.cacheReadTokens = (record.cacheReadTokens ?? 0) + tokenCount(usage.cache_read_input_tokens)
    record.cacheCreationTokens = (record.cacheCreationTokens ?? 0) + tokenCount(usage.cache_creation_input_tokens)
  }

  private expire(now: number): void {
    const slot = this.slot
    if (slot === undefined) return
    if (!Number.isFinite(now) || !Number.isFinite(slot.admittedAt) || now < slot.admittedAt || now - slot.admittedAt > ADMISSION_TTL_MS) {
      this.slot = undefined
    }
  }

  reset(): void {
    this.slot = undefined
    this.records.clear()
  }

  /** Test and status visibility into bounded state; contains no prompt-derived content. */
  get size(): { records: number; slotOpen: boolean } {
    return { records: this.records.size, slotOpen: this.slot !== undefined }
  }
}

const noop = () => {}
const pass: StepDecision = { kind: "pass" }

function preserve(record: TurnRecord, reason: StepPreserveReason): StepDecision {
  record.lastStep = reason
  return pass
}

function admissionRejection(input: AdmissionInput): IneligibleReason | undefined {
  if (input.isMeta !== undefined || input.command !== undefined) return "META_OR_COMMAND"
  if (input.turnId !== undefined) return "QUEUED_OR_DELIVERED"
  if (typeof input.originKind !== "string" || !QUALIFIED_ORIGINS.has(input.originKind)) return "UNQUALIFIED_ORIGIN"
  return undefined
}

function tokenCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0
}

function isEndReason(value: unknown): value is "answer" | "aborted" | "error" | "refusal" {
  return value === "answer" || value === "aborted" || value === "error" || value === "refusal"
}

function summarize(record: TurnRecord): TurnSummary {
  const { turnId: _turnId, modelChanged: _modelChanged, ...summary } = record
  return { ...summary }
}
