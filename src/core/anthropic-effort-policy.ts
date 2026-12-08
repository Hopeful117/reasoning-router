import type { ClassificationResult, ReasoningLevel } from "./classification.ts"

/**
 * Story 0013 owner-approved Anthropic effort policy (ADR 0001). Effort only, for one exact
 * model. Anthropic effort labels are not equivalent to OpenAI labels; this mapping is an
 * uncalibrated policy hypothesis, not a measured optimum.
 */
export const ANTHROPIC_EFFORTS = ["low", "medium", "high", "xhigh", "max"] as const
export type AnthropicEffort = (typeof ANTHROPIC_EFFORTS)[number]

export const ANTHROPIC_AUTO_TARGET = {
  modelID: "claude-opus-5-5",
  supportedEfforts: ANTHROPIC_EFFORTS,
  documentedDefaultEffort: "medium",
  evidence: {
    documentation: "https://code.claude.com/docs/en/model-config",
    referenceRuntime: "Claude Code 2.1.330",
    checkedAt: "2026-12-08",
    accountAvailability: "observed in the reference session only",
  },
} as const

/** AUTO never selects `max`; EXPERT escalates to `xhigh` only with HIGH confidence. */
export const ANTHROPIC_LEVEL_TO_EFFORT = {
  TRIVIAL: "low",
  SIMPLE: "low",
  STANDARD: "medium",
  COMPLEX: "high",
  ADVANCED: "high",
  EXPERT: "xhigh",
} as const satisfies Record<ReasoningLevel, Exclude<AnthropicEffort, "max">>

export type AnthropicTargetEffort = Exclude<AnthropicEffort, "max">

export type AnthropicRecommendation =
  | { kind: "recommend"; level: ReasoningLevel; confidence: "MEDIUM" | "HIGH"; effort: AnthropicTargetEffort }
  | { kind: "abstain"; reason: "UNCERTAIN" | "INVALID_CLASSIFICATION" }

const levels = new Set<string>(Object.keys(ANTHROPIC_LEVEL_TO_EFFORT))

/** Pure mapping from a classification to a target effort; never selects a model. */
export function recommendAnthropicEffort(classification: ClassificationResult | unknown): AnthropicRecommendation {
  if (typeof classification !== "object" || classification === null) {
    return { kind: "abstain", reason: "INVALID_CLASSIFICATION" }
  }
  const result = classification as Partial<Record<string, unknown>>
  if (result.status === "uncertain") return { kind: "abstain", reason: "UNCERTAIN" }
  if (
    result.status !== "classified" ||
    typeof result.level !== "string" ||
    !levels.has(result.level) ||
    (result.confidence !== "MEDIUM" && result.confidence !== "HIGH")
  ) {
    return { kind: "abstain", reason: "INVALID_CLASSIFICATION" }
  }
  const level = result.level as ReasoningLevel
  const confidence = result.confidence
  const effort: AnthropicTargetEffort =
    level === "EXPERT" && confidence !== "HIGH" ? "high" : ANTHROPIC_LEVEL_TO_EFFORT[level]
  return { kind: "recommend", level, confidence, effort }
}

export type AnthropicEffortDecision =
  | { kind: "override"; effort: AnthropicTargetEffort }
  | {
      kind: "preserve"
      reason:
        | "NOOP_ALREADY_MATCHING"
        | "PRESERVE_UNSUPPORTED_MODEL"
        | "PRESERVE_NATIVE_EFFORT_UNKNOWN"
        | "PRESERVE_EXPLICIT_MAX"
    }

export function isAnthropicEffort(value: unknown): value is AnthropicEffort {
  return typeof value === "string" && (ANTHROPIC_EFFORTS as readonly string[]).includes(value)
}

/** Pure request-scoped decision for one model request; preserves on any unsupported input. */
export function decideAnthropicEffort(input: {
  target: AnthropicTargetEffort
  modelID: unknown
  nativeEffort: unknown
}): AnthropicEffortDecision {
  if (input.modelID !== ANTHROPIC_AUTO_TARGET.modelID) {
    return { kind: "preserve", reason: "PRESERVE_UNSUPPORTED_MODEL" }
  }
  if (!isAnthropicEffort(input.nativeEffort)) {
    return { kind: "preserve", reason: "PRESERVE_NATIVE_EFFORT_UNKNOWN" }
  }
  if (input.nativeEffort === "max") return { kind: "preserve", reason: "PRESERVE_EXPLICIT_MAX" }
  if (input.nativeEffort === input.target) return { kind: "preserve", reason: "NOOP_ALREADY_MATCHING" }
  return { kind: "override", effort: input.target }
}
