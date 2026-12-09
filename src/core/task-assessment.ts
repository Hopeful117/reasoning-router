/**
 * Story 0016 / ADR 0002: shared, provider-independent task assessment.
 *
 * The assessment is additive. Its level projection, status, confidence, and uncertainty reasons
 * equal `classify()` on the same input by construction, because both read one shared analysis.
 * It carries no request or context text, no provider value, and no platform value. Only the request
 * and conversation layers affect the result; the turn, attachment, active-task, and execution layers
 * are validated and reported until Story 0017 interprets them.
 */
import {
  analyzeClassification,
  type ClassificationAnalysis,
  type ClassificationInput,
  type ClassificationResult,
  type ConfidenceLimiter,
  type ContextMessage,
  type ReasoningLevel,
  type SignalCode,
  type UncertaintyReason,
} from "./classification.ts"

export type PartialReason = "truncated" | "compacted" | "budget" | "unknown"
export type Availability<T> =
  | { availability: "provided"; value: T }
  | { availability: "partial"; reason: PartialReason; value: T }
  | { availability: "unavailable" }
export type TurnKind = "initial" | "continuation" | "unknown"
export type AttachmentState = "none" | "present" | "unknown"

export type TaskAssessmentInput = {
  request: { text: string }
  /** Prior messages from a supported native contract; absent means unavailable, never "none needed". */
  conversation?: Availability<readonly ContextMessage[]>
  turn?: { kind: TurnKind }
  attachments?: AttachmentState
  /** Reserved (ADR 0002): no platform exposes these reliably yet. */
  activeTask?: { availability: "unavailable" }
  execution?: { availability: "unavailable" }
}

export type TaskType =
  | "greeting" | "acknowledgement" | "fact" | "transform" | "explain" | "implement"
  | "debug" | "design" | "audit" | "compare" | "verify" | "unknown"
/**
 * Story 0019 D1: the deliberation needed to complete the task reliably. It is ordinal and
 * provider-independent, and distinct from breadth (`scope`) and consequences (`risks`). Consumed by
 * nothing yet; still an uncalibrated hypothesis.
 */
export type ReasoningDemand = "minimal" | "low" | "moderate" | "high" | "very_high"
/** Story 0019 D6: why reasoning demand has its value (diagnostic only). */
export type ReasoningDemandDriver =
  | "operation_family" | "bounded_definition" | "expert_level" | "rigor" | "interacting_constraints"
  | "unresolved_decision" | "concurrency_reasoning" | "correctness_invariants" | "mechanical" | "inherited"
export type TaskScope = "single" | "multistep" | "multicomponent"
export type TaskRisk = "security" | "data_loss" | "correctness" | "concurrency" | "distributed"
export type ContextDependencyState =
  | "none" | "resolved" | "required_unavailable" | "required_partial" | "required_unresolved"
export type AssessmentConfidenceLimiter = ConfidenceLimiter | "context_partial"

export type TaskAssessment = {
  schemaVersion: 1
  status: "assessed" | "uncertain"
  taskType: TaskType
  reasoningDemand?: ReasoningDemand
  /** Story 0019 D6: present exactly when `reasoningDemand` is. */
  reasoningDemandDrivers?: readonly ReasoningDemandDriver[]
  scope: TaskScope
  risks: readonly TaskRisk[]
  contextDependency: ContextDependencyState
  confidence: "LOW" | "MEDIUM" | "HIGH"
  uncertaintyReasons: readonly UncertaintyReason[]
  confidenceLimiters: readonly AssessmentConfidenceLimiter[]
  /** Six-level compatibility projection (ADR 0002 A4); absent when uncertain. */
  level?: ReasoningLevel
  inputs: {
    conversation: "provided" | "partial" | "unavailable"
    turn: TurnKind
    attachments: AttachmentState
  }
  /** Diagnostic signal codes only. */
  signals: readonly SignalCode[]
}

const RISK_SIGNALS: ReadonlyArray<[SignalCode, TaskRisk]> = [
  ["RISK_SECURITY_ENGAGED", "security"],
  ["RISK_DATA_LOSS_ENGAGED", "data_loss"],
  ["RISK_CORRECTNESS_CRITICAL", "correctness"],
  ["RISK_CONCURRENCY", "concurrency"],
  ["RISK_DISTRIBUTED_SYSTEM", "distributed"],
]
const PARTIAL_REASONS: ReadonlySet<string> = new Set(["truncated", "compacted", "budget", "unknown"])
const TURN_KINDS: ReadonlySet<string> = new Set(["initial", "continuation", "unknown"])
const ATTACHMENT_STATES: ReadonlySet<string> = new Set(["none", "present", "unknown"])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

type Mapped = {
  input: ClassificationInput
  conversation: TaskAssessment["inputs"]["conversation"]
  turn: TurnKind
  attachments: AttachmentState
}

/** Maps the layered input onto today's analysis input; `undefined` means the shape is invalid. */
function mapInput(raw: unknown): Mapped | undefined {
  if (!isRecord(raw) || !isRecord(raw.request) || typeof raw.request.text !== "string") return undefined
  const requestText = raw.request.text
  let turn: TurnKind = "unknown"
  if (raw.turn !== undefined) {
    if (!isRecord(raw.turn) || typeof raw.turn.kind !== "string" || !TURN_KINDS.has(raw.turn.kind)) return undefined
    turn = raw.turn.kind as TurnKind
  }
  let attachments: AttachmentState = "unknown"
  if (raw.attachments !== undefined) {
    if (typeof raw.attachments !== "string" || !ATTACHMENT_STATES.has(raw.attachments)) return undefined
    attachments = raw.attachments as AttachmentState
  }
  for (const reserved of [raw.activeTask, raw.execution]) {
    if (reserved !== undefined && (!isRecord(reserved) || reserved.availability !== "unavailable")) return undefined
  }
  const conversation = raw.conversation
  if (conversation === undefined) return { input: { requestText }, conversation: "unavailable", turn, attachments }
  if (!isRecord(conversation)) return undefined
  if (conversation.availability === "unavailable") {
    return { input: { requestText }, conversation: "unavailable", turn, attachments }
  }
  // Message contents are validated by the shared analysis exactly as `classify()` validates them.
  if (!Array.isArray(conversation.value)) return undefined
  const messages = conversation.value as readonly ContextMessage[]
  if (conversation.availability === "provided") {
    return { input: { requestText, context: { messages, incomplete: false } }, conversation: "provided", turn, attachments }
  }
  if (conversation.availability === "partial"
    && typeof conversation.reason === "string" && PARTIAL_REASONS.has(conversation.reason)) {
    return { input: { requestText, context: { messages, incomplete: true } }, conversation: "partial", turn, attachments }
  }
  return undefined
}

type Demand = { reasoningDemand: ReasoningDemand; reasoningDemandDrivers: ReasoningDemandDriver[] }

const BASE_DEMAND: Readonly<Record<TaskType, ReasoningDemand>> = {
  greeting: "minimal", acknowledgement: "minimal", fact: "low", transform: "low", explain: "moderate",
  implement: "moderate", compare: "moderate", debug: "high", design: "high", audit: "high", verify: "high",
  unknown: "high",
}
const RIGOR_OPERATIONS: ReadonlySet<TaskType> = new Set(["verify", "audit", "design", "debug", "explain"])
const DELIBERATION_RAISED: ReadonlySet<TaskType> = new Set(["implement", "explain", "compare"])

/**
 * Story 0019 Section 6.1: an ordered decision table, not a score. Breadth (scope, dependency chain,
 * length) and consequence-only risks (security, data loss) never change the result; one deliberation
 * driver suffices and more do not raise it further.
 */
function deriveDemand(taskType: TaskType, level: ReasoningLevel, signals: readonly SignalCode[], features: ClassificationAnalysis["features"]): Demand {
  if (level === "EXPERT") return { reasoningDemand: "very_high", reasoningDemandDrivers: ["expert_level"] }
  if (features.includes("rigor") && RIGOR_OPERATIONS.has(taskType)) return { reasoningDemand: "very_high", reasoningDemandDrivers: ["rigor"] }
  const base: Demand = taskType === "explain" && level === "SIMPLE"
    ? { reasoningDemand: "low", reasoningDemandDrivers: ["bounded_definition"] }
    : { reasoningDemand: BASE_DEMAND[taskType], reasoningDemandDrivers: ["operation_family"] }
  if (!DELIBERATION_RAISED.has(taskType)) return base
  const drivers: ReasoningDemandDriver[] = []
  if (signals.includes("CONSTRAINT_INTERACTION")) drivers.push("interacting_constraints")
  if (features.includes("unresolved_decision")) drivers.push("unresolved_decision")
  if (signals.includes("RISK_CONCURRENCY") || signals.includes("RISK_DISTRIBUTED_SYSTEM")) drivers.push("concurrency_reasoning")
  if (signals.includes("RISK_CORRECTNESS_CRITICAL")) drivers.push("correctness_invariants")
  if (drivers.length > 0) return { reasoningDemand: "high", reasoningDemandDrivers: drivers }
  if (taskType === "implement" && features.includes("mechanical")) return { reasoningDemand: "low", reasoningDemandDrivers: ["mechanical"] }
  return base
}

/**
 * Story 0019 D4: an approval or continuation carries the demand of the request it resolved to, from
 * that request's own analysis; otherwise the request's own derivation applies.
 */
function demandFor(analysis: ClassificationAnalysis, level: ReasoningLevel): Demand {
  const referent = analysis.referent
  if (referent?.result.status === "classified") {
    const prior = deriveDemand(referent.operation, referent.result.level, referent.result.signals, referent.features)
    return { reasoningDemand: prior.reasoningDemand, reasoningDemandDrivers: ["inherited", ...prior.reasoningDemandDrivers] }
  }
  return deriveDemand(analysis.operation, level, analysis.result.signals, analysis.features)
}

/** Shared task assessment (Story 0016). Never throws; invalid input yields `uncertain` with `INVALID_INPUT`. */
export function assessTask(raw: TaskAssessmentInput | unknown): TaskAssessment {
  return assessWithProjection(raw).assessment
}

/**
 * Story 0017 D6: adapter entry point. Returns the assessment and the `ClassificationResult`
 * projection that provider policies consume, both from one analysis of the same layered input.
 * Never throws; invalid input yields an `uncertain` assessment and an `INVALID_INPUT` projection.
 */
export function assessWithProjection(raw: TaskAssessmentInput | unknown): {
  assessment: TaskAssessment
  classification: ClassificationResult
} {
  const mapped = mapInput(raw)
  if (!mapped) {
    const classification: ClassificationResult = {
      status: "uncertain",
      confidence: "LOW",
      signals: [],
      context: { status: "none", messagesConsulted: 0, incomplete: false },
      uncertaintyReasons: ["INVALID_INPUT"],
    }
    return { classification, assessment: {
      schemaVersion: 1,
      status: "uncertain",
      taskType: "unknown",
      scope: "single",
      risks: [],
      contextDependency: "none",
      confidence: "LOW",
      uncertaintyReasons: ["INVALID_INPUT"],
      confidenceLimiters: [],
      inputs: { conversation: "unavailable", turn: "unknown", attachments: "unknown" },
      signals: [],
    } }
  }
  const analysis = analyzeClassification(mapped.input)
  const { result, operation, limiters } = analysis
  const signals = result.signals
  const scope: TaskScope = signals.includes("SCOPE_MULTICOMPONENT")
    ? "multicomponent"
    : signals.includes("SCOPE_MULTISTEP") ? "multistep" : "single"
  const risks = RISK_SIGNALS.filter(([signal]) => signals.includes(signal)).map(([, risk]) => risk)
  let contextDependency: ContextDependencyState = result.context.status === "resolved" ? "resolved" : "none"
  if (result.context.status === "unresolved") {
    contextDependency = mapped.conversation === "unavailable"
      ? "required_unavailable"
      : mapped.conversation === "partial" ? "required_partial" : "required_unresolved"
  }
  const confidenceLimiters: AssessmentConfidenceLimiter[] = [...limiters]
  if (result.status === "classified" && mapped.conversation === "partial") confidenceLimiters.push("context_partial")
  const base = {
    schemaVersion: 1 as const,
    taskType: operation,
    scope,
    risks,
    contextDependency,
    confidenceLimiters,
    inputs: { conversation: mapped.conversation, turn: mapped.turn, attachments: mapped.attachments },
    signals,
  }
  if (result.status === "uncertain") {
    return {
      classification: result,
      assessment: { ...base, status: "uncertain", confidence: result.confidence, uncertaintyReasons: result.uncertaintyReasons },
    }
  }
  return {
    classification: result,
    assessment: {
      ...base,
      status: "assessed",
      ...demandFor(analysis, result.level),
      confidence: result.confidence,
      uncertaintyReasons: [],
      level: result.level,
    },
  }
}
