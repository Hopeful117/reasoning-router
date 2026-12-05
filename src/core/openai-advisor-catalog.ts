export const OPENAI_REASONING_EFFORTS = [
  "none",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
] as const

export type OpenAIReasoningEffort = (typeof OPENAI_REASONING_EFFORTS)[number]

export type OpenAIAdvisorModel = {
  providerID: "openai"
  modelID: string
  openCodeModelID: `openai/${string}`
  supportedEfforts: readonly OpenAIReasoningEffort[]
  evidence: {
    apiDocumentation: string
    installedCatalogVersion: "2.4.2"
    installedCatalogCheckedAt: "2026-12-05"
    accountAvailability: "unknown"
  }
}

const catalogEvidence = (apiDocumentation: string) => ({
  apiDocumentation,
  installedCatalogVersion: "2.4.2" as const,
  installedCatalogCheckedAt: "2026-12-05" as const,
  accountAvailability: "unknown" as const,
})

export const OPENAI_ADVISOR_CATALOG = [
  {
    providerID: "openai",
    modelID: "gpt-6-luna",
    openCodeModelID: "openai/gpt-6-luna",
    supportedEfforts: ["none", "low", "medium", "high", "xhigh", "max"],
    evidence: catalogEvidence("https://developers.openai.com/api/docs/models/gpt-6-luna"),
  },
  {
    providerID: "openai",
    modelID: "gpt-6.1-terra",
    openCodeModelID: "openai/gpt-6.1-terra",
    supportedEfforts: ["none", "low", "medium", "high", "xhigh", "max"],
    evidence: catalogEvidence("https://developers.openai.com/api/docs/models/gpt-6.1-terra"),
  },
  {
    providerID: "openai",
    modelID: "gpt-6-sol",
    openCodeModelID: "openai/gpt-6-sol",
    supportedEfforts: ["none", "low", "medium", "high", "xhigh", "max"],
    evidence: catalogEvidence("https://developers.openai.com/api/docs/models/gpt-6-sol"),
  },
  {
    providerID: "openai",
    modelID: "gpt-6.1-sol",
    openCodeModelID: "openai/gpt-6.1-sol",
    supportedEfforts: ["low", "medium", "high", "xhigh", "max"],
    evidence: catalogEvidence("https://developers.openai.com/api/docs/models/gpt-6.1-sol"),
  },
  {
    providerID: "openai",
    modelID: "gpt-6.2-sol",
    openCodeModelID: "openai/gpt-6.2-sol",
    supportedEfforts: ["low", "medium", "high", "xhigh", "max"],
    evidence: catalogEvidence("https://developers.openai.com/api/docs/models/gpt-6.2-sol"),
  },
  {
    providerID: "openai",
    modelID: "gpt-6-astra",
    openCodeModelID: "openai/gpt-6-astra",
    supportedEfforts: ["low", "medium", "high", "xhigh", "max"],
    evidence: catalogEvidence("https://developers.openai.com/api/docs/models/gpt-6-astra"),
  },
  {
    providerID: "openai",
    modelID: "gpt-6.2-astra",
    openCodeModelID: "openai/gpt-6.2-astra",
    supportedEfforts: ["low", "medium", "high", "xhigh", "max"],
    evidence: catalogEvidence("https://developers.openai.com/api/docs/models/gpt-6.2-astra"),
  },
] as const satisfies readonly OpenAIAdvisorModel[]

export type OpenAIAdvisorModelID = (typeof OPENAI_ADVISOR_CATALOG)[number]["modelID"]
