import type { ClassificationResult, ReasoningLevel } from "./classification.ts"

export const CAPABILITY_ROUTE = {
  providerID: "openai",
  modelID: "gpt-6-luna",
  hostVersion: "2.4.2",
  pluginVersion: "2.4.0",
  catalogCommit: "fc31a485317970bcf6be7b431a9830aaef875731",
} as const

export const LEVEL_TO_EFFORT = {
  TRIVIAL: "none",
  SIMPLE: "low",
  STANDARD: "medium",
  COMPLEX: "high",
  ADVANCED: "xhigh",
  EXPERT: "max",
} as const satisfies Record<ReasoningLevel, string>
export type ReasoningEffort = (typeof LEVEL_TO_EFFORT)[ReasoningLevel]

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
export type RoutingDecision =
  | { kind: "override"; effort: ReasoningEffort; reason: "OVERRIDE_MAPPED_LEVEL" }
  | { kind: "preserve"; reason: Exclude<RoutingReason, "OVERRIDE_MAPPED_LEVEL"> }

export type RoutingInput = {
  eligible: boolean
  validInput: boolean
  providerID: unknown
  modelID: unknown
  classification: ClassificationResult
  currentEffort: unknown
  supportedEfforts?: readonly string[]
  capabilitiesAvailable?: boolean
}

const declaredEfforts = Object.values(LEVEL_TO_EFFORT)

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
  if (input.classification.status !== "classified") {
    return { kind: "preserve", reason: "PRESERVE_UNCERTAIN" }
  }
  const effort = LEVEL_TO_EFFORT[input.classification.level]
  if (typeof effort !== "string") {
    return { kind: "preserve", reason: "PRESERVE_MAPPING_UNAVAILABLE" }
  }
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
