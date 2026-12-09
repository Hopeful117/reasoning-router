import assert from "node:assert/strict"
import test from "node:test"
import { recommendAdvisorProfile } from "../../src/core/advisor-policy.ts"
import { assessTask } from "../../src/core/task-assessment.ts"
import {
  OPENAI_ADVISOR_CATALOG,
  type OpenAIAdvisorModel,
} from "../../src/core/openai-advisor-catalog.ts"

/** Story 0022: representative assessments; their profiles equal the retired Story 0011 level table. */
const expected = {
  TRIVIAL: [{ reasoningDemand: "minimal", risks: [] }, "gpt-6-luna", "none"],
  SIMPLE: [{ reasoningDemand: "low", risks: [] }, "gpt-6-luna", "low"],
  STANDARD: [{ reasoningDemand: "moderate", risks: [] }, "gpt-6-luna", "medium"],
  COMPLEX: [{ reasoningDemand: "high", risks: [] }, "gpt-6.1-terra", "medium"],
  ADVANCED: [{ reasoningDemand: "high", risks: ["security"] }, "gpt-6.2-sol", "high"],
  EXPERT: [{ reasoningDemand: "very_high", risks: ["correctness"] }, "gpt-6.2-astra", "high"],
} as const

function assessment(level: string, dimensions: { reasoningDemand: string; risks: readonly string[] }, confidence = "HIGH") {
  return { status: "assessed", taskType: "explain", scope: "single", confidence, level, ...dimensions }
}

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

test("representative assessments map atomically to their exact compatible profile", () => {
  for (const [level, [dimensions, modelID, effort]] of Object.entries(expected)) {
    const model = OPENAI_ADVISOR_CATALOG.find((entry) => entry.modelID === modelID)!
    assert.ok((model.supportedEfforts as readonly string[]).includes(effort))
    const result = recommendAdvisorProfile(assessment(level, dimensions))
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
  assert.deepEqual(recommendAdvisorProfile(assessTask({ request: { text: "" } })), {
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
  const trivial = assessment("TRIVIAL", expected.TRIVIAL[0], "MEDIUM")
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
  const simple = assessment("SIMPLE", expected.SIMPLE[0], "MEDIUM")
  const result = recommendAdvisorProfile(simple)
  assert.equal(result.kind, "recommendation")
  if (result.kind === "recommendation") {
    assert.equal(result.accountAvailability, "unknown")
  }
})
