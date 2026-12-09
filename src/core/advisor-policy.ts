import { REASONING_LEVELS, type ReasoningLevel } from "./classification.ts"
import type { ReasoningDemand, TaskAssessment, TaskRisk, TaskScope } from "./task-assessment.ts"
import {
  OPENAI_ADVISOR_CATALOG,
  OPENAI_REASONING_EFFORTS,
  type OpenAIAdvisorModel,
  type OpenAIAdvisorModelID,
  type OpenAIReasoningEffort,
} from "./openai-advisor-catalog.ts"

export type AdvisorRationale =
  | "BASE_MODEL"
  | "DELIBERATION_ESCALATION"
  | "CONSEQUENCE_ESCALATION"
  | "TOP_TIER_EXPERT"
  | "HIGH_EFFORT_CAPPED"

export type AdvisorAbstentionReason =
  | "UNCERTAIN_CLASSIFICATION"
  | "INVALID_CLASSIFICATION"
  | "INVALID_CATALOG"
  | "INSUFFICIENT_STATIC_ELIGIBILITY"
  | "UNSUPPORTED_EFFORT"

export type AdvisorRecommendation = {
  kind: "recommendation"
  providerID: "openai"
  modelID: OpenAIAdvisorModelID
  openCodeModelID: `openai/${string}`
  reasoningEffort: OpenAIReasoningEffort
  confidence: "MEDIUM" | "HIGH"
  level: ReasoningLevel
  reasoningDemand: ReasoningDemand
  rationale: AdvisorRationale
  accountAvailability: "unknown"
}

export type AdvisorDecision =
  | AdvisorRecommendation
  | { kind: "abstain"; reason: AdvisorAbstentionReason }

type AdvisorTier = "gpt-6-luna" | "gpt-6.1-terra" | "gpt-6.2-sol" | "gpt-6.2-astra"

/** Least to most capable; a floor only ever moves a selection up this order (Story 0022 D3). */
const MODEL_ORDER: readonly AdvisorTier[] = ["gpt-6-luna", "gpt-6.1-terra", "gpt-6.2-sol", "gpt-6.2-astra"]

/**
 * Story 0022 D3 (Gate 1, 2026-12-09), an uncalibrated policy hypothesis: the deliberation base model.
 * Any engaged risk then raises it to at least Sol 6.2, and the EXPERT projection selects Astra 6.2.
 * No breadth floor: Luna is OpenCode's base agentic route.
 */
export const ADVISOR_DEMAND_BASE_MODEL = {
  minimal: "gpt-6-luna",
  low: "gpt-6-luna",
  moderate: "gpt-6-luna",
  high: "gpt-6.1-terra",
  very_high: "gpt-6.2-sol",
} as const satisfies Record<ReasoningDemand, AdvisorTier>

/**
 * Story 0022 D4: effort from reasoning demand, relative to the selected model, never above `high`
 * (Story 0011). Terra keeps Story 0011's middle effort. Cells a model cannot be selected for are absent.
 */
export const ADVISOR_DEMAND_EFFORT = {
  "gpt-6-luna": { minimal: "none", low: "low", moderate: "medium" },
  "gpt-6.1-terra": { high: "medium" },
  "gpt-6.2-sol": { minimal: "low", low: "low", moderate: "medium", high: "high", very_high: "high" },
  "gpt-6.2-astra": { minimal: "high", low: "high", moderate: "high", high: "high", very_high: "high" },
} as const satisfies { readonly [M in AdvisorTier]: Partial<Record<ReasoningDemand, OpenAIReasoningEffort>> }

const DEMANDS = new Set<string>(Object.keys(ADVISOR_DEMAND_BASE_MODEL))
const SCOPES = new Set<string>(["single", "multistep", "multicomponent"] satisfies TaskScope[])
const RISKS = new Set<string>(["security", "data_loss", "correctness", "concurrency", "distributed"] satisfies TaskRisk[])
const LEVELS = new Set<string>(REASONING_LEVELS)

function atLeast(model: AdvisorTier, floor: AdvisorTier): AdvisorTier {
  return MODEL_ORDER.indexOf(floor) > MODEL_ORDER.indexOf(model) ? floor : model
}

type ProfileMapping = {
  modelID: AdvisorTier
  reasoningEffort: OpenAIReasoningEffort
  rationale: AdvisorRationale
}

function profileFor(demand: ReasoningDemand, risky: boolean, level: ReasoningLevel): ProfileMapping | undefined {
  const base = ADVISOR_DEMAND_BASE_MODEL[demand]
  let modelID: AdvisorTier = base
  if (risky) modelID = atLeast(modelID, "gpt-6.2-sol")
  if (level === "EXPERT") modelID = "gpt-6.2-astra"
  const reasoningEffort = (ADVISOR_DEMAND_EFFORT[modelID] as Partial<Record<ReasoningDemand, OpenAIReasoningEffort>>)[demand]
  // Unreachable by construction (the base model and floors never pick a model without a cell); fail open.
  if (reasoningEffort === undefined) return undefined
  const rationale: AdvisorRationale = modelID === "gpt-6.2-astra"
    ? "TOP_TIER_EXPERT"
    : modelID !== base
      ? "CONSEQUENCE_ESCALATION"
      : demand === "very_high"
        ? "HIGH_EFFORT_CAPPED"
        : modelID !== "gpt-6-luna" ? "DELIBERATION_ESCALATION" : "BASE_MODEL"
  return { modelID, reasoningEffort, rationale }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function hasCatalogShape(value: unknown): value is OpenAIAdvisorModel {
  if (!isRecord(value) || !isRecord(value.evidence) || !Array.isArray(value.supportedEfforts)) return false
  return value.providerID === "openai"
    && typeof value.modelID === "string"
    && value.openCodeModelID === `openai/${value.modelID}`
    && value.supportedEfforts.every((effort) =>
      OPENAI_REASONING_EFFORTS.includes(effort as OpenAIReasoningEffort),
    )
}

/**
 * Story 0022: pure mapping from a shared task assessment to a recommended OpenAI profile. The model
 * follows capability need (deliberation, consequences) and the effort follows deliberation relative to
 * that model. Uncertain or malformed input abstains. Never applied.
 */
export function recommendAdvisorProfile(
  assessment: TaskAssessment | unknown,
  catalog: unknown = OPENAI_ADVISOR_CATALOG,
): AdvisorDecision {
  if (!isRecord(assessment)) return { kind: "abstain", reason: "INVALID_CLASSIFICATION" }
  if (assessment.status === "uncertain") {
    return { kind: "abstain", reason: "UNCERTAIN_CLASSIFICATION" }
  }
  if (
    assessment.status !== "assessed"
    || typeof assessment.reasoningDemand !== "string" || !DEMANDS.has(assessment.reasoningDemand)
    || typeof assessment.scope !== "string" || !SCOPES.has(assessment.scope)
    || !Array.isArray(assessment.risks)
    || !assessment.risks.every((risk) => typeof risk === "string" && RISKS.has(risk))
    || typeof assessment.level !== "string" || !LEVELS.has(assessment.level)
    || (assessment.confidence !== "MEDIUM" && assessment.confidence !== "HIGH")
  ) {
    return { kind: "abstain", reason: "INVALID_CLASSIFICATION" }
  }

  const level = assessment.level as ReasoningLevel
  const reasoningDemand = assessment.reasoningDemand as ReasoningDemand
  const profile = profileFor(reasoningDemand, assessment.risks.length > 0, level)
  if (profile === undefined) return { kind: "abstain", reason: "INVALID_CLASSIFICATION" }
  if (!Array.isArray(catalog)) return { kind: "abstain", reason: "INVALID_CATALOG" }
  const entries = catalog.filter((entry) =>
    isRecord(entry) && entry.modelID === profile.modelID,
  )
  if (entries.length !== 1 || !hasCatalogShape(entries[0])) {
    return { kind: "abstain", reason: "INVALID_CATALOG" }
  }

  const model = entries[0]
  if (
    typeof model.evidence.apiDocumentation !== "string"
    || !model.evidence.apiDocumentation.startsWith("https://developers.openai.com/api/docs/models/")
    || model.evidence.installedCatalogVersion !== "2.4.2"
    || model.evidence.installedCatalogCheckedAt !== "2026-12-05"
    || model.evidence.accountAvailability !== "unknown"
  ) {
    return { kind: "abstain", reason: "INSUFFICIENT_STATIC_ELIGIBILITY" }
  }
  if (!model.supportedEfforts.includes(profile.reasoningEffort)) {
    return { kind: "abstain", reason: "UNSUPPORTED_EFFORT" }
  }

  return {
    kind: "recommendation",
    providerID: model.providerID,
    modelID: profile.modelID,
    openCodeModelID: model.openCodeModelID,
    reasoningEffort: profile.reasoningEffort,
    confidence: assessment.confidence,
    level,
    reasoningDemand,
    rationale: profile.rationale,
    accountAvailability: model.evidence.accountAvailability,
  }
}
