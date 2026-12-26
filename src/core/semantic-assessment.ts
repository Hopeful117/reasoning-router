/**
 * Story 0035 Increment A: provider-independent semantic candidate contract, pure validator and
 * shadow comparison (ADR 0002; Story 0033 Section 7). The candidate reuses the existing
 * `TaskAssessment` enumerations and carries no free text, no model, no effort and no context
 * dependency. Semantic output is untrusted: nothing here changes the deterministic assessment or
 * the routing decision. The comparison only describes differences.
 */
import type { ReasoningDemand, TaskAssessment, TaskRisk, TaskScope, TaskType } from "./task-assessment.ts"

export type SemanticUncertainty = "AMBIGUOUS_OPERATION" | "INSUFFICIENT_EVIDENCE"

export type SemanticCandidate = {
  taskType: TaskType
  reasoningDemand: ReasoningDemand
  scope: TaskScope
  risks: TaskRisk[]
  uncertainty: SemanticUncertainty[]
}

export type SemanticRejection =
  | "malformed"
  | "unknown_field"
  | "unknown_value"
  | "duplicate_code"
  | "too_large"
  | "contradiction"

export type SemanticValidation = { ok: true; value: SemanticCandidate } | { ok: false; reason: SemanticRejection }

/** Exhaustive records: adding an enumeration member without listing it here is a compile error. */
const TASK_TYPES: Record<TaskType, true> = {
  greeting: true, acknowledgement: true, fact: true, transform: true, explain: true, implement: true,
  debug: true, design: true, audit: true, compare: true, verify: true, unknown: true,
}
const DEMANDS: Record<ReasoningDemand, true> = { minimal: true, low: true, moderate: true, high: true, very_high: true }
const SCOPES: Record<TaskScope, true> = { single: true, multistep: true, multicomponent: true }
const RISKS: Record<TaskRisk, true> = { security: true, data_loss: true, correctness: true, concurrency: true, distributed: true }
const UNCERTAINTY: Record<SemanticUncertainty, true> = { AMBIGUOUS_OPERATION: true, INSUFFICIENT_EVIDENCE: true }

const FIELDS: readonly string[] = ["reasoningDemand", "risks", "scope", "taskType", "uncertainty"]
const MAX_RISKS = Object.keys(RISKS).length
const MAX_UNCERTAINTY = Object.keys(UNCERTAINTY).length
/** Upper bound for the raw text the adapter will parse; a candidate is far smaller. */
export const MAX_SEMANTIC_TEXT_CHARS = 4096

const TRIVIAL_TASKS: ReadonlySet<string> = new Set(["greeting", "acknowledgement"])

function member<T extends string>(record: Record<T, true>, value: unknown): value is T {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(record, value)
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/** Strict structural validation of an untrusted candidate. Schema validity is not semantic correctness. */
export function validateSemanticCandidate(raw: unknown): SemanticValidation {
  if (!isPlainObject(raw)) return { ok: false, reason: "malformed" }
  const keys = Object.keys(raw)
  if (keys.some((key) => !FIELDS.includes(key))) return { ok: false, reason: "unknown_field" }
  if (FIELDS.some((key) => !keys.includes(key))) return { ok: false, reason: "malformed" }

  const { taskType, reasoningDemand, scope, risks, uncertainty } = raw
  if (!member(TASK_TYPES, taskType) || !member(DEMANDS, reasoningDemand) || !member(SCOPES, scope)) {
    return { ok: false, reason: "unknown_value" }
  }
  if (!Array.isArray(risks) || !Array.isArray(uncertainty)) return { ok: false, reason: "malformed" }
  if (risks.length > MAX_RISKS || uncertainty.length > MAX_UNCERTAINTY) return { ok: false, reason: "too_large" }
  if (!risks.every((risk) => member(RISKS, risk)) || !uncertainty.every((code) => member(UNCERTAINTY, code))) {
    return { ok: false, reason: "unknown_value" }
  }
  if (new Set(risks).size !== risks.length || new Set(uncertainty).size !== uncertainty.length) {
    return { ok: false, reason: "duplicate_code" }
  }
  // The only demonstrable contradiction: a greeting or acknowledgement is a single, trivial exchange.
  // A factual question with a real risk is NOT rejected here; risk and fact are independent.
  if (TRIVIAL_TASKS.has(taskType) && scope !== "single") return { ok: false, reason: "contradiction" }

  return {
    ok: true,
    value: {
      taskType,
      reasoningDemand,
      scope,
      risks: [...risks] as TaskRisk[],
      uncertainty: [...uncertainty] as SemanticUncertainty[],
    },
  }
}

/** Parses model text as a single JSON value, then validates it. Text is untrusted until this returns ok. */
export function parseSemanticCandidate(text: unknown): SemanticValidation {
  if (typeof text !== "string" || text.length > MAX_SEMANTIC_TEXT_CHARS) return { ok: false, reason: "too_large" }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, reason: "malformed" }
  }
  return validateSemanticCandidate(parsed)
}

const ORDER_SCOPE: Record<TaskScope, number> = { single: 0, multistep: 1, multicomponent: 2 }
const ORDER_DEMAND: Record<ReasoningDemand, number> = { minimal: 0, low: 1, moderate: 2, high: 3, very_high: 4 }

export type Direction = "agree" | "raise" | "lower"

/**
 * Dimension-level comparison, provider-independent. Every field stays separate so one difference
 * never hides another. `risks`: `raise` means the candidate adds risks; `blocked` means it would
 * remove deterministic risks (a floor, Story 0033 D6); both may occur together. Profile differences
 * need provider policy and are computed by the adapter, not here (ADR 0002).
 */
export type DimensionComparison = {
  taskType: "agree" | "differs"
  reasoningDemand: Direction
  scope: Direction
  /** Describes the admitted additions only; a candidate-only risk that was not admitted is listed in `risksNotAdmitted`. */
  risks: "agree" | "raise" | "blocked" | "raise_and_blocked"
  /** Story 0038: candidate risks that were proposed but not admitted. Kept visible, never applied. */
  risksNotAdmitted: TaskRisk[]
  uncertainty: "none" | "suggested"
}

/**
 * Story 0038 §6: the task types that may admit a candidate-only risk. Keyed by the deterministic task
 * type, which is trusted; the candidate's own task type is never used to admit a risk.
 */
const ADMISSION_TASKS: Record<TaskRisk, ReadonlySet<string>> = {
  security: new Set(["implement", "design", "debug", "audit", "verify"]),
  data_loss: new Set(["implement", "design", "debug", "audit", "verify", "transform"]),
  correctness: new Set(["debug", "audit", "verify"]),
  concurrency: new Set(["implement", "design", "debug"]),
  distributed: new Set(["implement", "design", "debug"]),
}

/** Finite admission outcomes for one proposed risk (Story 0038 AC8). */
export type RiskAdmissionOutcome = "ALREADY_ESTABLISHED" | "ADMITTED" | "NOT_ADMITTED_TASK_GATE"
export type RiskAdmission = { risk: TaskRisk; outcome: RiskAdmissionOutcome }

/**
 * Pure admission of a validated candidate's risks over an assessed deterministic result. Deterministic
 * risks are a floor and are never removed. A candidate-only risk is admitted only when the deterministic
 * task type (and, for `distributed`, a non-single scope) engages it. Every proposed risk gets an outcome.
 */
export function admitSemanticRisks(deterministic: TaskAssessment, candidate: SemanticCandidate): RiskAdmission[] {
  const floor = new Set<string>(deterministic.risks)
  const seen = new Set<string>()
  const outcomes: RiskAdmission[] = []
  for (const risk of candidate.risks) {
    if (seen.has(risk)) continue
    seen.add(risk)
    if (floor.has(risk)) {
      outcomes.push({ risk, outcome: "ALREADY_ESTABLISHED" })
      continue
    }
    const taskAllowed = deterministic.taskType !== undefined && ADMISSION_TASKS[risk].has(deterministic.taskType)
    const scopeAllowed = risk !== "distributed" || deterministic.scope !== "single"
    outcomes.push({ risk, outcome: taskAllowed && scopeAllowed ? "ADMITTED" : "NOT_ADMITTED_TASK_GATE" })
  }
  return outcomes
}

/**
 * Raising-only overlay of a candidate onto a deterministic assessment. It keeps the deterministic
 * status, confidence, level, context dependency, inputs and abstentions; it may only raise demand
 * and scope, and add the risks admitted by `admitSemanticRisks`. Used for a hypothetical recommendation only.
 */
export function overlayCandidate(deterministic: TaskAssessment, candidate: SemanticCandidate): TaskAssessment {
  if (deterministic.status !== "assessed" || deterministic.reasoningDemand === undefined) return deterministic
  const demand = ORDER_DEMAND[candidate.reasoningDemand] > ORDER_DEMAND[deterministic.reasoningDemand]
    ? candidate.reasoningDemand
    : deterministic.reasoningDemand
  const scope = ORDER_SCOPE[candidate.scope] > ORDER_SCOPE[deterministic.scope] ? candidate.scope : deterministic.scope
  const admitted = admitSemanticRisks(deterministic, candidate).filter((o) => o.outcome === "ADMITTED").map((o) => o.risk)
  const risks = [...new Set([...deterministic.risks, ...admitted])]
  return { ...deterministic, reasoningDemand: demand, scope, risks }
}

/**
 * Story 0044: the only candidate dimension that may reach routing. Returns the assessment with a higher
 * reasoning demand, or the same object when nothing is raised. Task type, scope, risks, confidence,
 * level, status and context dependency always stay deterministic; an uncertain result is never raised.
 */
export function raiseDemand(deterministic: TaskAssessment, candidateDemand: ReasoningDemand): TaskAssessment {
  if (deterministic.status !== "assessed" || deterministic.reasoningDemand === undefined) return deterministic
  if (ORDER_DEMAND[candidateDemand] <= ORDER_DEMAND[deterministic.reasoningDemand]) return deterministic
  return { ...deterministic, reasoningDemand: candidateDemand }
}

function direction(candidate: number, deterministic: number): Direction {
  if (candidate === deterministic) return "agree"
  return candidate > deterministic ? "raise" : "lower"
}

/**
 * Pure dimension comparison. Returns undefined when the deterministic assessment has no reasoning
 * demand to compare (uncertain). Never changes either input.
 */
export function compareDimensions(deterministic: TaskAssessment, candidate: SemanticCandidate): DimensionComparison | undefined {
  if (deterministic.status !== "assessed" || deterministic.reasoningDemand === undefined) return undefined
  const candRisks = new Set<string>(candidate.risks)
  const outcomes = admitSemanticRisks(deterministic, candidate)
  const added = outcomes.some((o) => o.outcome === "ADMITTED")
  const removed = deterministic.risks.some((risk) => !candRisks.has(risk))
  return {
    taskType: candidate.taskType === deterministic.taskType ? "agree" : "differs",
    reasoningDemand: direction(ORDER_DEMAND[candidate.reasoningDemand], ORDER_DEMAND[deterministic.reasoningDemand]),
    scope: direction(ORDER_SCOPE[candidate.scope], ORDER_SCOPE[deterministic.scope]),
    risks: added && removed ? "raise_and_blocked" : added ? "raise" : removed ? "blocked" : "agree",
    risksNotAdmitted: outcomes.filter((o) => o.outcome === "NOT_ADMITTED_TASK_GATE").map((o) => o.risk),
    uncertainty: candidate.uncertainty.length > 0 ? "suggested" : "none",
  }
}

/** Story 0039 §5: why a candidate was not used to resolve an uncertain deterministic result. Finite codes. */
export type UncertaintyResolutionBlock = "NOT_RECOGNITION_ONLY" | "CONTEXT_DEPENDENT" | "CANDIDATE_TASK_UNKNOWN" | "CANDIDATE_AMBIGUOUS"

/** Story 0039 §7: candidate risks on a resolution have no trusted task type to admit them. */
export type UnverifiedRiskOutcome = { risk: TaskRisk; outcome: "NOT_ADMITTED_NO_TRUSTED_TASK" }

export type UncertaintyResolution =
  | { kind: "not_eligible"; reason: UncertaintyResolutionBlock }
  | { kind: "blocked"; reason: "CANDIDATE_AMBIGUOUS" }
  | {
      kind: "proposed"
      taskType: TaskType
      reasoningDemand: ReasoningDemand
      scope: TaskScope
      risks: UnverifiedRiskOutcome[]
      risksVerified: false
      /** Story 0042 D1 (option A): a resolution has no routing consumer; it never yields a level, confidence or profile. */
      routingConsumer: "none"
    }

/**
 * Story 0039 §5 (class A only): a hypothetical resolution of an uncertain deterministic result. It is
 * proposed only when the only deterministic reason is a recognition limitation on a self-contained
 * request (`priorEntries` counts conversation entries of role user or assistant). It never produces a profile,
 * never admits a risk, and never mutates its inputs. A
 * deterministic result that is not uncertain is not resolved (the caller compares it instead).
 */
export function resolveUncertainty(deterministic: TaskAssessment, candidate: SemanticCandidate, priorEntries: number): UncertaintyResolution {
  const reasons = deterministic.uncertaintyReasons
  const recognitionOnly = deterministic.status === "uncertain"
    && reasons.length === 1 && reasons[0] === "INSUFFICIENT_EVIDENCE"
  if (!recognitionOnly) return { kind: "not_eligible", reason: "NOT_RECOGNITION_ONLY" }
  // Class A is a self-contained request: no prior conversation entries (the window may be `provided` yet empty),
  // no context dependency, and no partial window. Any prior entry makes it a class B case, which is not resolved.
  if (deterministic.contextDependency !== "none" || deterministic.inputs.conversation === "partial" || priorEntries > 0) {
    return { kind: "not_eligible", reason: "CONTEXT_DEPENDENT" }
  }
  if (candidate.taskType === "unknown") return { kind: "not_eligible", reason: "CANDIDATE_TASK_UNKNOWN" }
  // The candidate's own INSUFFICIENT_EVIDENCE declaration does not block (observed to be near-universal, Story 0039 O2).
  if (candidate.uncertainty.includes("AMBIGUOUS_OPERATION")) return { kind: "blocked", reason: "CANDIDATE_AMBIGUOUS" }
  return {
    kind: "proposed",
    taskType: candidate.taskType,
    reasoningDemand: candidate.reasoningDemand,
    scope: candidate.scope,
    risks: [...new Set(candidate.risks)].map((risk) => ({ risk, outcome: "NOT_ADMITTED_NO_TRUSTED_TASK" as const })),
    risksVerified: false,
    routingConsumer: "none",
  }
}
