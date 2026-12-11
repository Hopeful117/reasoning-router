import type { UncertaintyReason } from "./classification.ts"
import type { TaskAssessment } from "./task-assessment.ts"

/**
 * Story 0041: shared, provider-independent usefulness of a semantic candidate for a deterministic
 * assessment. It decides potential usefulness only. Runtime authorization (mode, configuration,
 * breaker, limits, model availability) stays in the platform adapter.
 */
export type ActivationReason = "INVOKE_CLASS_A_RECOGNITION" | "INVOKE_ASSESSED_UNDER_ASSESSMENT"

export type SkipReason =
  | "SKIP_GREETING_OR_ACK"
  | "SKIP_RECOGNISED_LOW_DEMAND"
  | "SKIP_MECHANICAL_TRANSFORM"
  | "SKIP_CONTEXT_MISSING"
  | "SKIP_CONTEXT_INCOMPLETE"
  | "SKIP_CLARIFICATION_REQUIRED"
  | "SKIP_INVALID_OR_LIMIT"
  | "SKIP_UNSUPPORTED_LANGUAGE"
  | "SKIP_NO_CONTRIBUTION"

export type ActivationDecision =
  | { kind: "invoke"; reason: ActivationReason }
  | { kind: "skip"; reason: SkipReason }

const INVALID_REASONS: ReadonlySet<UncertaintyReason> = new Set(["INVALID_INPUT", "INPUT_LIMIT_EXCEEDED", "EMPTY_REQUEST"])
/** Assessed tasks whose deterministic result is most often under-assessed (Story 0036 dataset, `raise_allowed`). */
const UNDER_ASSESSMENT_TASKS: ReadonlySet<string> = new Set(["debug", "implement", "design", "audit"])
/** Recognised low-demand tasks: a semantic raise here was a false escalation in the dataset. */
const LOW_DEMAND_TASKS: ReadonlySet<string> = new Set(["fact", "explain", "transform"])
const LOW_DEMAND: ReadonlySet<string> = new Set(["minimal", "low", "moderate"])

export function decideSemanticActivation(assessment: TaskAssessment): ActivationDecision {
  if (assessment.status === "uncertain") return decideUncertain(assessment)
  return decideAssessed(assessment)
}

function decideUncertain(assessment: TaskAssessment): ActivationDecision {
  const reasons = assessment.uncertaintyReasons
  if (reasons.some((r) => INVALID_REASONS.has(r))) return { kind: "skip", reason: "SKIP_INVALID_OR_LIMIT" }
  if (reasons.includes("UNSUPPORTED_LANGUAGE")) return { kind: "skip", reason: "SKIP_UNSUPPORTED_LANGUAGE" }
  if (reasons.includes("CONTEXT_INCOMPLETE")) return { kind: "skip", reason: "SKIP_CONTEXT_INCOMPLETE" }
  if (reasons.includes("CONTEXT_REQUIRED")) return { kind: "skip", reason: "SKIP_CONTEXT_MISSING" }
  if (reasons.includes("AMBIGUOUS_OPERATION")) return { kind: "skip", reason: "SKIP_CLARIFICATION_REQUIRED" }
  // Story 0039 class A: recognition is the only gap, and no context is needed or partial.
  if (reasons.length === 1 && reasons[0] === "INSUFFICIENT_EVIDENCE"
    && assessment.contextDependency === "none" && assessment.inputs.conversation !== "partial") {
    return { kind: "invoke", reason: "INVOKE_CLASS_A_RECOGNITION" }
  }
  return { kind: "skip", reason: "SKIP_NO_CONTRIBUTION" }
}

function decideAssessed(assessment: TaskAssessment): ActivationDecision {
  const task: string = assessment.taskType
  if (task === "greeting" || task === "acknowledgement") return { kind: "skip", reason: "SKIP_GREETING_OR_ACK" }
  const noRisk = assessment.risks.length === 0
  // Story 0041: a mechanical edit (for example a rename) is recognised by its demand driver, whatever its task family.
  if (noRisk && assessment.reasoningDemandDrivers?.includes("mechanical")) return { kind: "skip", reason: "SKIP_MECHANICAL_TRANSFORM" }
  if (LOW_DEMAND_TASKS.has(task) && noRisk && assessment.reasoningDemand !== undefined && LOW_DEMAND.has(assessment.reasoningDemand)) {
    return { kind: "skip", reason: "SKIP_RECOGNISED_LOW_DEMAND" }
  }
  if (UNDER_ASSESSMENT_TASKS.has(task) && noRisk) return { kind: "invoke", reason: "INVOKE_ASSESSED_UNDER_ASSESSMENT" }
  return { kind: "skip", reason: "SKIP_NO_CONTRIBUTION" }
}
