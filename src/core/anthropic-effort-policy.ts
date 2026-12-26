/**
 * Story 0013 Anthropic effort vocabulary and the effort-only decision for one exact model (ADR 0001).
 * Anthropic effort labels are not equivalent to OpenAI labels. Since Story 0021 the target effort
 * comes from the dimension-based profile policy, not from a level table.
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

/**
 * Native models on which the effort-only fallback is qualified (owner decision, 2026-12-10, extending
 * Story 0014 D8). Each is documented with the same effort levels (low through max) in the Claude Code
 * model configuration; qualification uses the local fake API, not provider acceptance. Story 0046 adds
 * the 5.6 models, documented with the same levels.
 */
export const ANTHROPIC_EFFORT_ONLY_MODELS = [
  "claude-opus-5-6",
  "claude-opus-5-5",
  "claude-sonnet-5-6",
  "claude-sonnet-5-5",
  "claude-haiku-5-5",
] as const

export type AnthropicTargetEffort = Exclude<AnthropicEffort, "max">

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
  if (!(ANTHROPIC_EFFORT_ONLY_MODELS as readonly unknown[]).includes(input.modelID)) {
    return { kind: "preserve", reason: "PRESERVE_UNSUPPORTED_MODEL" }
  }
  if (!isAnthropicEffort(input.nativeEffort)) {
    return { kind: "preserve", reason: "PRESERVE_NATIVE_EFFORT_UNKNOWN" }
  }
  if (input.nativeEffort === "max") return { kind: "preserve", reason: "PRESERVE_EXPLICIT_MAX" }
  if (input.nativeEffort === input.target) return { kind: "preserve", reason: "NOOP_ALREADY_MATCHING" }
  return { kind: "override", effort: input.target }
}
