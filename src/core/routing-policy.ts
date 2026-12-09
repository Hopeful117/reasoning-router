import { REASONING_LEVELS } from "./classification.ts"
import type { ReasoningDemand, TaskAssessment, TaskRisk, TaskScope } from "./task-assessment.ts"

export const CAPABILITY_ROUTE = {
  providerID: "openai",
  modelID: "gpt-6-luna",
  hostVersion: "2.4.2",
  pluginVersion: "2.4.0",
  catalogCommit: "fc31a485317970bcf6be7b431a9830aaef875731",
} as const

/** Efforts the exact AUTO route declares, least to most; a floor only ever moves up this order. */
export const OPENAI_AUTO_EFFORTS = ["none", "low", "medium", "high", "xhigh", "max"] as const
export type ReasoningEffort = (typeof OPENAI_AUTO_EFFORTS)[number]

/**
 * Story 0022 D2 (Gate 1, 2026-12-09), an uncalibrated policy hypothesis: AUTO effort from reasoning
 * demand. AUTO never changes the model, so effort is its only lever: any engaged risk floors it at
 * `xhigh`, and `max` stays reserved for the EXPERT projection (Story 0003 exposure, D5). Breadth never
 * changes it.
 */
export const OPENAI_DEMAND_EFFORT = {
  minimal: "none",
  low: "low",
  moderate: "medium",
  high: "high",
  very_high: "xhigh",
} as const satisfies Record<ReasoningDemand, ReasoningEffort>

export type OpenAIEffortRecommendation =
  | { kind: "recommend"; effort: ReasoningEffort }
  | { kind: "abstain"; reason: "UNCERTAIN" | "INVALID_ASSESSMENT" }

const DEMANDS = new Set<string>(Object.keys(OPENAI_DEMAND_EFFORT))
const SCOPES = new Set<string>(["single", "multistep", "multicomponent"] satisfies TaskScope[])
const RISKS = new Set<string>(["security", "data_loss", "correctness", "concurrency", "distributed"] satisfies TaskRisk[])
const LEVELS = new Set<string>(REASONING_LEVELS)

function atLeast(effort: ReasoningEffort, floor: ReasoningEffort): ReasoningEffort {
  return OPENAI_AUTO_EFFORTS.indexOf(floor) > OPENAI_AUTO_EFFORTS.indexOf(effort) ? floor : effort
}

/** Story 0022: pure mapping from a shared task assessment to the AUTO target effort. Malformed input abstains. */
export function recommendOpenAIEffort(assessment: TaskAssessment | unknown): OpenAIEffortRecommendation {
  if (typeof assessment !== "object" || assessment === null) return { kind: "abstain", reason: "INVALID_ASSESSMENT" }
  const a = assessment as Partial<Record<string, unknown>>
  if (a.status === "uncertain") return { kind: "abstain", reason: "UNCERTAIN" }
  if (
    a.status !== "assessed" ||
    typeof a.reasoningDemand !== "string" || !DEMANDS.has(a.reasoningDemand) ||
    typeof a.scope !== "string" || !SCOPES.has(a.scope) ||
    !Array.isArray(a.risks) || !a.risks.every((risk) => typeof risk === "string" && RISKS.has(risk)) ||
    (a.confidence !== "MEDIUM" && a.confidence !== "HIGH") ||
    typeof a.level !== "string" || !LEVELS.has(a.level)
  ) {
    return { kind: "abstain", reason: "INVALID_ASSESSMENT" }
  }
  if (a.level === "EXPERT") return { kind: "recommend", effort: "max" }
  let effort: ReasoningEffort = OPENAI_DEMAND_EFFORT[a.reasoningDemand as ReasoningDemand]
  if (a.risks.length > 0) effort = atLeast(effort, "xhigh")
  return { kind: "recommend", effort }
}

export const ROUTING_REASONS = [
  "OVERRIDE_MAPPED_LEVEL",
  "NOOP_ALREADY_MATCHING",
  "PRESERVE_INELIGIBLE",
  "PRESERVE_UNCERTAIN",
  "PRESERVE_INVALID_INPUT",
  "PRESERVE_UNSUPPORTED_PROVIDER",
  "PRESERVE_UNSUPPORTED_MODEL",
  "PRESERVE_UNSUPPORTED_EFFORT",
  "PRESERVE_CAPABILITY_UNAVAILABLE",
  "PRESERVE_MAPPING_UNAVAILABLE",
  "PRESERVE_ROUTING_ERROR",
] as const

export type RoutingReason = (typeof ROUTING_REASONS)[number]
/** `OVERRIDE_MAPPED_LEVEL` is kept as a stable code; since Story 0022 the effort is mapped from assessment dimensions. */
export type RoutingDecision =
  | { kind: "override"; effort: ReasoningEffort; reason: "OVERRIDE_MAPPED_LEVEL" }
  | { kind: "preserve"; reason: Exclude<RoutingReason, "OVERRIDE_MAPPED_LEVEL"> }

export type RoutingInput = {
  eligible: boolean
  validInput: boolean
  providerID: unknown
  modelID: unknown
  assessment: TaskAssessment | unknown
  currentEffort: unknown
  supportedEfforts?: readonly string[]
  capabilitiesAvailable?: boolean
}

const declaredEfforts: readonly string[] = OPENAI_AUTO_EFFORTS

/** Pure policy: it never mutates request options or changes the selected route. */
export function decideRouting(input: RoutingInput): RoutingDecision {
  if (!input.eligible) return { kind: "preserve", reason: "PRESERVE_INELIGIBLE" }
  if (!input.validInput) return { kind: "preserve", reason: "PRESERVE_INVALID_INPUT" }
  if (input.providerID !== CAPABILITY_ROUTE.providerID) {
    return { kind: "preserve", reason: "PRESERVE_UNSUPPORTED_PROVIDER" }
  }
  if (input.modelID !== CAPABILITY_ROUTE.modelID) {
    return { kind: "preserve", reason: "PRESERVE_UNSUPPORTED_MODEL" }
  }
  if (input.capabilitiesAvailable === false) {
    return { kind: "preserve", reason: "PRESERVE_CAPABILITY_UNAVAILABLE" }
  }
  const recommendation = recommendOpenAIEffort(input.assessment)
  if (recommendation.kind === "abstain") {
    return {
      kind: "preserve",
      reason: recommendation.reason === "UNCERTAIN" ? "PRESERVE_UNCERTAIN" : "PRESERVE_MAPPING_UNAVAILABLE",
    }
  }
  const effort = recommendation.effort
  const supported = input.supportedEfforts ?? declaredEfforts
  if (!supported.includes(effort)) {
    return { kind: "preserve", reason: "PRESERVE_MAPPING_UNAVAILABLE" }
  }
  if (
    input.currentEffort !== undefined &&
    (typeof input.currentEffort !== "string" || !supported.includes(input.currentEffort))
  ) {
    return { kind: "preserve", reason: "PRESERVE_UNSUPPORTED_EFFORT" }
  }
  if (input.currentEffort === effort) {
    return { kind: "preserve", reason: "NOOP_ALREADY_MATCHING" }
  }
  return { kind: "override", effort, reason: "OVERRIDE_MAPPED_LEVEL" }
}
