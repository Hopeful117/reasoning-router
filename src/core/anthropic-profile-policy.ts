import {
  ANTHROPIC_AUTO_TARGET,
  ANTHROPIC_EFFORTS,
  decideAnthropicEffort,
  isAnthropicEffort,
  recommendAnthropicEffort,
  type AnthropicTargetEffort,
} from "./anthropic-effort-policy.ts"
import type { ClassificationResult, ReasoningLevel } from "./classification.ts"

/**
 * Story 0014 owner-approved Anthropic model catalog (Gate 1, 2026-12-08). Exact IDs only; an alias,
 * a dated or `[1m]` variant, Fable, Mythos, or any other model is outside the catalog. Capabilities
 * are documented API capabilities, not account entitlement, which the owner declares (D4).
 */
export const ANTHROPIC_MODEL_CATALOG = {
  "claude-haiku-5-5": { label: "Haiku 5.5", supportedEfforts: ANTHROPIC_EFFORTS, documentedDefaultEffort: "medium" },
  "claude-sonnet-5-5": { label: "Sonnet 5.5", supportedEfforts: ANTHROPIC_EFFORTS, documentedDefaultEffort: "high" },
  "claude-opus-5-5": { label: "Opus 5.5", supportedEfforts: ANTHROPIC_EFFORTS, documentedDefaultEffort: "medium" },
} as const

export const ANTHROPIC_CATALOG_EVIDENCE = {
  documentation: "Claude API reference bundled with Claude Code 2.1.330 (model table cached 2026-11-03)",
  serialization: "Claude Code 2.1.330 aliases haiku/sonnet/opus serialize to these IDs (local fake API, 2026-12-08)",
  checkedAt: "2026-12-08",
} as const

export type AnthropicModelID = keyof typeof ANTHROPIC_MODEL_CATALOG
export type AnthropicProfile = { readonly model: AnthropicModelID; readonly effort: AnthropicTargetEffort }

/** Uncalibrated policy hypothesis (Story 0014 Section 5). Never `max`, never Fable. */
export const ANTHROPIC_LEVEL_TO_PROFILE = {
  TRIVIAL: { model: "claude-haiku-5-5", effort: "low" },
  SIMPLE: { model: "claude-haiku-5-5", effort: "medium" },
  STANDARD: { model: "claude-sonnet-5-5", effort: "medium" },
  COMPLEX: { model: "claude-sonnet-5-5", effort: "high" },
  ADVANCED: { model: "claude-opus-5-5", effort: "high" },
  EXPERT: { model: "claude-opus-5-5", effort: "xhigh" },
} as const satisfies Record<ReasoningLevel, AnthropicProfile>

/** Approved default for the model-switch guard (D3): Haiku 5.5's documented price-tier boundary. */
export const DEFAULT_MODEL_SWITCH_CONTEXT_LIMIT = 100_000

export function isCatalogModel(value: unknown): value is AnthropicModelID {
  return typeof value === "string" && Object.hasOwn(ANTHROPIC_MODEL_CATALOG, value)
}

export type AnthropicProfileRecommendation =
  | {
      kind: "recommend"
      level: ReasoningLevel
      confidence: "MEDIUM" | "HIGH"
      profile: AnthropicProfile
      /** The Story 0013 effort for native Opus 5.5, used by the effort-only fallback (D8). */
      fallbackEffort: AnthropicTargetEffort
    }
  | { kind: "abstain"; reason: "UNCERTAIN" | "INVALID_CLASSIFICATION" }

/** Pure mapping from a classification to a profile; EXPERT reaches `xhigh` only with HIGH confidence. */
export function recommendAnthropicProfile(classification: ClassificationResult | unknown): AnthropicProfileRecommendation {
  const effort = recommendAnthropicEffort(classification)
  if (effort.kind === "abstain") return effort
  const mapped = ANTHROPIC_LEVEL_TO_PROFILE[effort.level]
  const profile: AnthropicProfile =
    effort.level === "EXPERT" && effort.confidence !== "HIGH" ? { model: mapped.model, effort: "high" } : mapped
  return { kind: "recommend", level: effort.level, confidence: effort.confidence, profile, fallbackEffort: effort.effort }
}

/** Why a model change was not requested even though the recommended model differs from the native one. */
export type ModelSwitchBlock =
  | "TARGET_NOT_ENABLED"
  | "TARGET_UNAVAILABLE"
  | "SERVER_TOOL_SEEN"
  | "CONTEXT_UNKNOWN"
  | "CONTEXT_ABOVE_LIMIT"

export type ProfilePreserveReason =
  | "NATIVE_MODEL_UNSUPPORTED"
  | "NATIVE_EFFORT_UNKNOWN"
  | "EXPLICIT_MAX"
  | "ALREADY_MATCHING"
  | "EFFORT_ONLY_UNQUALIFIED"

export type AnthropicProfileDecision =
  | { kind: "profile"; model: AnthropicModelID; effort: AnthropicTargetEffort }
  | { kind: "effort-only"; effort: AnthropicTargetEffort; blocked?: ModelSwitchBlock }
  | { kind: "preserve"; reason: ProfilePreserveReason; blocked?: ModelSwitchBlock }

export type ProfileDecisionInput = {
  recommendation: Extract<AnthropicProfileRecommendation, { kind: "recommend" }>
  nativeModel: unknown
  nativeEffort: unknown
  enabledTargets: ReadonlySet<string>
  unavailableTargets: ReadonlySet<string>
  contextEstimate: number | undefined
  contextLimit: number
  serverToolSeen: boolean
}

/**
 * Story 0014 Section 6 decision for one turn, taken once at its first main-loop step. Any doubt
 * preserves. A blocked model change falls back to the Story 0013 effort policy on native Opus 5.5
 * only; no other effort-only path is qualified (D8).
 */
export function decideAnthropicProfile(input: ProfileDecisionInput): AnthropicProfileDecision {
  if (!isCatalogModel(input.nativeModel)) return { kind: "preserve", reason: "NATIVE_MODEL_UNSUPPORTED" }
  if (!isAnthropicEffort(input.nativeEffort)) return { kind: "preserve", reason: "NATIVE_EFFORT_UNKNOWN" }
  if (input.nativeEffort === "max") return { kind: "preserve", reason: "EXPLICIT_MAX" }

  const target = input.recommendation.profile
  if (target.model !== input.nativeModel) {
    const blocked = modelSwitchBlock(input, target.model)
    if (blocked === undefined) return { kind: "profile", model: target.model, effort: target.effort }
    return effortOnly(input, blocked)
  }
  return effortOnly(input, undefined)
}

function modelSwitchBlock(input: ProfileDecisionInput, model: AnthropicModelID): ModelSwitchBlock | undefined {
  if (!input.enabledTargets.has(model)) return "TARGET_NOT_ENABLED"
  if (input.unavailableTargets.has(model)) return "TARGET_UNAVAILABLE"
  if (input.serverToolSeen) return "SERVER_TOOL_SEEN"
  const estimate = input.contextEstimate
  if (estimate === undefined || !Number.isFinite(estimate) || estimate < 0) return "CONTEXT_UNKNOWN"
  if (estimate > input.contextLimit) return "CONTEXT_ABOVE_LIMIT"
  return undefined
}

function effortOnly(input: ProfileDecisionInput, blocked: ModelSwitchBlock | undefined): AnthropicProfileDecision {
  const withBlock = blocked === undefined ? {} : { blocked }
  if (input.nativeModel !== ANTHROPIC_AUTO_TARGET.modelID) return { kind: "preserve", reason: "EFFORT_ONLY_UNQUALIFIED", ...withBlock }
  const decision = decideAnthropicEffort({
    target: input.recommendation.fallbackEffort,
    modelID: input.nativeModel,
    nativeEffort: input.nativeEffort,
  })
  if (decision.kind === "override") return { kind: "effort-only", effort: decision.effort, ...withBlock }
  // Unsupported model, unknown effort, and max were excluded above; only a match remains.
  return { kind: "preserve", reason: "ALREADY_MATCHING", ...withBlock }
}
