import type { ClassificationResult, ReasoningLevel } from "./classification.ts"
import {
  OPENAI_ADVISOR_CATALOG,
  OPENAI_REASONING_EFFORTS,
  type OpenAIAdvisorModel,
  type OpenAIAdvisorModelID,
  type OpenAIReasoningEffort,
} from "./openai-advisor-catalog.ts"

export type AdvisorRationale =
  | "LOWEST_DECLARED_EFFORT"
  | "ROUTINE_BASE_MODEL"
  | "BASELINE_EFFORT"
  | "FIRST_MODEL_ESCALATION"
  | "HIGHER_CLASSIFIED_COMPLEXITY"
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
  rationale: AdvisorRationale
  accountAvailability: "unknown"
}

export type AdvisorDecision =
  | AdvisorRecommendation
  | { kind: "abstain"; reason: AdvisorAbstentionReason }

type ProfileMapping = {
  modelID: OpenAIAdvisorModelID
  reasoningEffort: OpenAIReasoningEffort
  rationale: AdvisorRationale
}

export const ADVISOR_LEVEL_TO_PROFILE = {
  TRIVIAL: {
    modelID: "gpt-6-luna",
    reasoningEffort: "none",
    rationale: "LOWEST_DECLARED_EFFORT",
  },
  SIMPLE: {
    modelID: "gpt-6-luna",
    reasoningEffort: "low",
    rationale: "ROUTINE_BASE_MODEL",
  },
  STANDARD: {
    modelID: "gpt-6-luna",
    reasoningEffort: "medium",
    rationale: "BASELINE_EFFORT",
  },
  COMPLEX: {
    modelID: "gpt-6.1-terra",
    reasoningEffort: "medium",
    rationale: "FIRST_MODEL_ESCALATION",
  },
  ADVANCED: {
    modelID: "gpt-6.2-sol",
    reasoningEffort: "high",
    rationale: "HIGHER_CLASSIFIED_COMPLEXITY",
  },
  EXPERT: {
    modelID: "gpt-6.2-astra",
    reasoningEffort: "high",
    rationale: "HIGH_EFFORT_CAPPED",
  },
} as const satisfies Record<ReasoningLevel, ProfileMapping>

const levels = new Set<ReasoningLevel>(Object.keys(ADVISOR_LEVEL_TO_PROFILE) as ReasoningLevel[])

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

export function recommendAdvisorProfile(
  classification: ClassificationResult | unknown,
  catalog: unknown = OPENAI_ADVISOR_CATALOG,
): AdvisorDecision {
  if (!isRecord(classification)) return { kind: "abstain", reason: "INVALID_CLASSIFICATION" }
  if (classification.status === "uncertain") {
    return { kind: "abstain", reason: "UNCERTAIN_CLASSIFICATION" }
  }
  if (
    classification.status !== "classified"
    || typeof classification.level !== "string"
    || !levels.has(classification.level as ReasoningLevel)
    || (classification.confidence !== "MEDIUM" && classification.confidence !== "HIGH")
  ) {
    return { kind: "abstain", reason: "INVALID_CLASSIFICATION" }
  }

  const level = classification.level as ReasoningLevel
  const profile = ADVISOR_LEVEL_TO_PROFILE[level]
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
    confidence: classification.confidence,
    level,
    rationale: profile.rationale,
    accountAvailability: model.evidence.accountAvailability,
  }
}
