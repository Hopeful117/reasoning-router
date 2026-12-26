import {
  ANTHROPIC_EFFORT_ONLY_MODELS,
  ANTHROPIC_EFFORTS,
  decideAnthropicEffort,
  isAnthropicEffort,
  type AnthropicTargetEffort,
} from "./anthropic-effort-policy.ts"
import { REASONING_LEVELS, type ReasoningLevel } from "./classification.ts"
import type { ReasoningDemand, TaskRisk, TaskScope } from "./task-assessment.ts"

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

/** Least to most capable; a floor only ever moves a selection up this order (Story 0021 D2). */
const MODEL_ORDER: readonly AnthropicModelID[] = ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"]

/**
 * Story 0021 D2 (Gate 1, 2026-12-09), an uncalibrated policy hypothesis: the deliberation base model.
 * Floors then raise it for workspace-changing or multi-component work (Sonnet 5.5) and for any
 * engaged risk (Opus 5.5). Never Fable.
 */
export const ANTHROPIC_DEMAND_BASE_MODEL = {
  minimal: "claude-haiku-5-5",
  low: "claude-haiku-5-5",
  moderate: "claude-sonnet-5-5",
  high: "claude-sonnet-5-5",
  very_high: "claude-opus-5-5",
} as const satisfies Record<ReasoningDemand, AnthropicModelID>

/**
 * Story 0021 D3: effort from reasoning demand, relative to the selected model; breadth and risk change
 * it only through the model choice. Cells a model cannot be selected for are absent. Never `max`; `xhigh` only through the
 * D4 gate in `recommendAnthropicProfile`.
 */
export const ANTHROPIC_DEMAND_EFFORT = {
  "claude-haiku-5-5": { minimal: "low", low: "medium" },
  "claude-sonnet-5-5": { minimal: "low", low: "low", moderate: "medium", high: "high" },
  "claude-opus-5-5": { minimal: "low", low: "low", moderate: "medium", high: "high", very_high: "high" },
} as const satisfies { readonly [M in AnthropicModelID]: Partial<Record<ReasoningDemand, AnthropicTargetEffort>> }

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
      reasoningDemand: ReasoningDemand
      profile: AnthropicProfile
      /** The Opus 5.5 effort for the same demand, used by the effort-only fallback (Story 0021 D5). */
      fallbackEffort: AnthropicTargetEffort
    }
  | { kind: "abstain"; reason: "UNCERTAIN" | "INVALID_CLASSIFICATION" }

const DEMANDS = new Set<string>(Object.keys(ANTHROPIC_DEMAND_BASE_MODEL))
const SCOPES = new Set<string>(["single", "multistep", "multicomponent"] satisfies TaskScope[])
const RISKS = new Set<string>(["security", "data_loss", "correctness", "concurrency", "distributed"] satisfies TaskRisk[])
const LEVELS = new Set<string>(REASONING_LEVELS)
const INVALID = { kind: "abstain", reason: "INVALID_CLASSIFICATION" } as const

function atLeast(model: AnthropicModelID, floor: AnthropicModelID): AnthropicModelID {
  return MODEL_ORDER.indexOf(floor) > MODEL_ORDER.indexOf(model) ? floor : model
}

/**
 * Story 0021: pure mapping from a shared task assessment to a profile. The model follows capability
 * need (deliberation, execution breadth, consequences) and the effort follows deliberation only.
 * Malformed input abstains, so the adapter preserves the native profile.
 */
export function recommendAnthropicProfile(assessment: unknown): AnthropicProfileRecommendation {
  if (typeof assessment !== "object" || assessment === null) return INVALID
  const a = assessment as Partial<Record<string, unknown>>
  if (a.status === "uncertain") return { kind: "abstain", reason: "UNCERTAIN" }
  if (
    a.status !== "assessed" ||
    typeof a.reasoningDemand !== "string" || !DEMANDS.has(a.reasoningDemand) ||
    typeof a.taskType !== "string" ||
    typeof a.scope !== "string" || !SCOPES.has(a.scope) ||
    !Array.isArray(a.risks) || !a.risks.every((risk) => typeof risk === "string" && RISKS.has(risk)) ||
    (a.confidence !== "MEDIUM" && a.confidence !== "HIGH") ||
    typeof a.level !== "string" || !LEVELS.has(a.level)
  ) {
    return INVALID
  }
  const demand = a.reasoningDemand as ReasoningDemand
  const level = a.level as ReasoningLevel
  const confidence = a.confidence

  let model: AnthropicModelID = ANTHROPIC_DEMAND_BASE_MODEL[demand]
  if (a.taskType === "implement" || a.taskType === "debug" || a.scope === "multicomponent") model = atLeast(model, "claude-sonnet-5-5")
  if (a.risks.length > 0) model = atLeast(model, "claude-opus-5-5")

  // D4: `xhigh` keeps the Story 0013/0014 gate, so its exposure is unchanged.
  const xhigh = demand === "very_high" && level === "EXPERT" && confidence === "HIGH"
  const fallbackEffort: AnthropicTargetEffort = xhigh ? "xhigh" : ANTHROPIC_DEMAND_EFFORT["claude-opus-5-5"][demand]
  const effort: AnthropicTargetEffort | undefined =
    model === "claude-opus-5-5" ? fallbackEffort : (ANTHROPIC_DEMAND_EFFORT[model] as Partial<Record<ReasoningDemand, AnthropicTargetEffort>>)[demand]
  // Unreachable by construction (the base model and floors never pick a model without a cell); fail open.
  if (effort === undefined) return INVALID
  return { kind: "recommend", level, confidence, reasoningDemand: demand, profile: { model, effort }, fallbackEffort }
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
 * preserves. A blocked model change falls back to the Story 0013 effort policy on the native Opus,
 * Sonnet or Haiku 5.5 model (owner decision 2026-12-10; Story 0014 D8 amended). Other models preserve.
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
  if (!(ANTHROPIC_EFFORT_ONLY_MODELS as readonly unknown[]).includes(input.nativeModel)) {
    return { kind: "preserve", reason: "EFFORT_ONLY_UNQUALIFIED", ...withBlock }
  }
  const decision = decideAnthropicEffort({
    target: input.recommendation.fallbackEffort,
    modelID: input.nativeModel,
    nativeEffort: input.nativeEffort,
  })
  if (decision.kind === "override") return { kind: "effort-only", effort: decision.effort, ...withBlock }
  // Unsupported model, unknown effort, and max were excluded above; only a match remains.
  return { kind: "preserve", reason: "ALREADY_MATCHING", ...withBlock }
}

/**
 * Story 0044 I2: decides a turn whose demand was raised, never on a less capable model than without the raise.
 * That can happen when only one of the two recommended models is reachable: a raise to Opus 5.5, not enabled,
 * would leave a Haiku session on Haiku although Sonnet was reachable; a raise from Haiku, not enabled, to
 * Sonnet would move an Opus session down. The deterministic decision is then used.
 */
export function decideRaisedProfile(
  input: ProfileDecisionInput,
  deterministic: ProfileDecisionInput["recommendation"],
): { decision: AnthropicProfileDecision; withheld: boolean } {
  const raised = decideAnthropicProfile(input)
  const base = decideAnthropicProfile({ ...input, recommendation: deterministic })
  const native = input.nativeModel
  if (!isCatalogModel(native)) return { decision: raised, withheld: false }
  const rank = (decision: AnthropicProfileDecision) => MODEL_ORDER.indexOf(decision.kind === "profile" ? decision.model : native)
  return rank(raised) < rank(base) ? { decision: base, withheld: true } : { decision: raised, withheld: false }
}
