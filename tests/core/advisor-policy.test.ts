import assert from "node:assert/strict"
import test from "node:test"
import { classify } from "../../src/core/classification.ts"
import {
  ADVISOR_LEVEL_TO_PROFILE,
  recommendAdvisorProfile,
} from "../../src/core/advisor-policy.ts"
import {
  OPENAI_ADVISOR_CATALOG,
  type OpenAIAdvisorModel,
} from "../../src/core/openai-advisor-catalog.ts"

const expected = {
  TRIVIAL: ["gpt-6-luna", "none"],
  SIMPLE: ["gpt-6-luna", "low"],
  STANDARD: ["gpt-6-luna", "medium"],
  COMPLEX: ["gpt-6.1-terra", "medium"],
  ADVANCED: ["gpt-6.2-sol", "high"],
  EXPERT: ["gpt-6.2-astra", "high"],
} as const

test("static catalog contains the seven approved exact IDs and evidence", () => {
  assert.deepEqual(OPENAI_ADVISOR_CATALOG.map((model) => model.openCodeModelID), [
    "openai/gpt-6-luna",
    "openai/gpt-6.1-terra",
    "openai/gpt-6-sol",
    "openai/gpt-6.1-sol",
    "openai/gpt-6.2-sol",
    "openai/gpt-6-astra",
    "openai/gpt-6.2-astra",
  ])
  assert.equal(new Set(OPENAI_ADVISOR_CATALOG.map((model) => model.modelID)).size, 7)
  for (const model of OPENAI_ADVISOR_CATALOG) {
    assert.equal(model.providerID, "openai")
    assert.equal(model.openCodeModelID, `openai/${model.modelID}`)
    assert.ok(model.evidence.apiDocumentation.length > 0)
    assert.equal(model.evidence.installedCatalogVersion, "2.4.2")
    assert.equal(model.evidence.accountAvailability, "unknown")
  }
})

test("each approved classifier level maps atomically to its exact compatible profile", () => {
  for (const [level, [modelID, effort]] of Object.entries(expected)) {
    const mapped = ADVISOR_LEVEL_TO_PROFILE[level as keyof typeof expected]
    assert.equal(mapped.modelID, modelID)
    assert.equal(mapped.reasoningEffort, effort)
    const model = OPENAI_ADVISOR_CATALOG.find((entry) => entry.modelID === modelID)!
    assert.ok((model.supportedEfforts as readonly string[]).includes(effort))

    const classification = {
      status: "classified",
      level,
      confidence: "HIGH",
      signals: [],
      context: { status: "none", messagesConsulted: 0, incomplete: false },
      uncertaintyReasons: [],
    } as const
    const result = recommendAdvisorProfile(classification)
    assert.equal(result.kind, "recommendation")
    if (result.kind === "recommendation") {
      assert.equal(result.providerID, "openai")
      assert.equal(result.modelID, modelID)
      assert.equal(result.reasoningEffort, effort)
      assert.equal(result.level, level)
      assert.equal(result.confidence, "HIGH")
      assert.equal(result.accountAvailability, "unknown")
    }
  }
})

test("uncertain, malformed, and unsupported profile data abstain", () => {
  assert.deepEqual(recommendAdvisorProfile(classify({ requestText: "" })), {
    kind: "abstain",
    reason: "UNCERTAIN_CLASSIFICATION",
  })
  assert.deepEqual(recommendAdvisorProfile(undefined), {
    kind: "abstain",
    reason: "INVALID_CLASSIFICATION",
  })

  const lunaWithoutNone = OPENAI_ADVISOR_CATALOG.map((model) =>
    model.modelID === "gpt-6-luna"
      ? { ...model, supportedEfforts: ["low", "medium"] as const }
      : model,
  ) as readonly OpenAIAdvisorModel[]
  const trivial = {
    status: "classified",
    level: "TRIVIAL",
    confidence: "MEDIUM",
    signals: [],
    context: { status: "none", messagesConsulted: 0, incomplete: false },
    uncertaintyReasons: [],
  } as const
  assert.deepEqual(recommendAdvisorProfile(trivial, lunaWithoutNone), {
    kind: "abstain",
    reason: "UNSUPPORTED_EFFORT",
  })

  assert.deepEqual(recommendAdvisorProfile(trivial, []), {
    kind: "abstain",
    reason: "INVALID_CATALOG",
  })
  assert.deepEqual(recommendAdvisorProfile(trivial, [null]), {
    kind: "abstain",
    reason: "INVALID_CATALOG",
  })
  assert.deepEqual(recommendAdvisorProfile(trivial, null), {
    kind: "abstain",
    reason: "INVALID_CATALOG",
  })
})

test("unknown account entitlement does not suppress a statically compatible advisory result", () => {
  const simple = {
    status: "classified",
    level: "SIMPLE",
    confidence: "MEDIUM",
    signals: [],
    context: { status: "none", messagesConsulted: 0, incomplete: false },
    uncertaintyReasons: [],
  } as const
  const result = recommendAdvisorProfile(simple)
  assert.equal(result.kind, "recommendation")
  if (result.kind === "recommendation") {
    assert.equal(result.accountAvailability, "unknown")
  }
})
