import type { ClassificationResult, ReasoningLevel } from "../../core/classification.ts"
import type { ReasoningMode } from "../../core/mode-policy.ts"
import { recommendOpenAIEffort, type ReasoningEffort, type RoutingDecision } from "../../core/routing-policy.ts"
import type { TaskAssessment } from "../../core/task-assessment.ts"

export type ProjectionStatus = "idle" | "awaiting" | "evaluated"
export type ProjectionReasonCategory =
  | "UNCERTAIN"
  | "UNSUPPORTED_ROUTE"
  | "INELIGIBLE"
  | "CAPABILITY_UNAVAILABLE"
  | "NONE"

export type DecisionEvaluation = {
  classificationStatus: "classified" | "uncertain" | "not_run"
  level?: ReasoningLevel
  confidence?: "LOW" | "MEDIUM" | "HIGH"
  mappedEffort?: ReasoningEffort
  outcome: "override" | "preserve" | "not_evaluated"
  optionEffect: "applied" | "preserved" | "not_applicable"
  reasonCategory?: ProjectionReasonCategory
}

export type DecisionSnapshot = {
  schemaVersion: 1
  revision: number
  mode: ReasoningMode
  status: ProjectionStatus
  evaluation?: DecisionEvaluation
}

export type RouteEvaluation = {
  eligibility: string
  classification?: ClassificationResult
  assessment?: TaskAssessment
  decision: RoutingDecision
}

export function reasonCategory(
  eligibility: string,
  classification: ClassificationResult | undefined,
  decision: RoutingDecision,
): ProjectionReasonCategory {
  if (classification?.status === "uncertain" || decision.reason === "PRESERVE_UNCERTAIN") {
    return "UNCERTAIN"
  }
  if (eligibility !== "ELIGIBLE_INITIAL_USER_REQUEST" || decision.reason === "PRESERVE_INELIGIBLE") {
    return "INELIGIBLE"
  }
  if (
    decision.reason === "PRESERVE_UNSUPPORTED_PROVIDER" ||
    decision.reason === "PRESERVE_UNSUPPORTED_MODEL" ||
    decision.reason === "PRESERVE_UNSUPPORTED_EFFORT"
  ) {
    return "UNSUPPORTED_ROUTE"
  }
  if (
    decision.reason === "PRESERVE_CAPABILITY_UNAVAILABLE" ||
    decision.reason === "PRESERVE_MAPPING_UNAVAILABLE" ||
    decision.reason === "PRESERVE_ROUTING_ERROR"
  ) {
    return "CAPABILITY_UNAVAILABLE"
  }
  return "NONE"
}

/** Story 0022 D7: the policy's target effort, whatever the outcome; absent when the policy abstains. */
function mappedEffort(assessment: TaskAssessment | undefined): { mappedEffort?: ReasoningEffort } {
  if (assessment === undefined) return {}
  const recommendation = recommendOpenAIEffort(assessment)
  return recommendation.kind === "recommend" ? { mappedEffort: recommendation.effort } : {}
}

export function projectEvaluation(
  result: RouteEvaluation,
  optionEffect: "applied" | "preserved",
): DecisionEvaluation {
  const classification = result.classification
  const decision = result.decision
  return {
    classificationStatus: classification?.status ?? "not_run",
    ...(classification?.status === "classified"
      ? { level: classification.level, confidence: classification.confidence }
      : classification?.status === "uncertain"
        ? { confidence: classification.confidence }
        : {}),
    ...mappedEffort(result.assessment),
    outcome: decision.kind,
    optionEffect,
    reasonCategory: reasonCategory(result.eligibility, classification, decision),
  }
}
