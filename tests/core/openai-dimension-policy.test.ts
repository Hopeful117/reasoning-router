/**
 * Story 0022: dimension-based OpenAI routing (OpenCode AUTO effort and OpenAI ADVISOR). Property tests
 * over the full dimension grid, plus regression tests for the design-time outcomes (Section 4.4).
 * Expected values are policy hypotheses, not quality labels.
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import test from "node:test"
import {
  ADVISOR_DEMAND_EFFORT,
  recommendAdvisorProfile,
  type AdvisorRecommendation,
} from "../../src/core/advisor-policy.ts"
import { REASONING_LEVELS, type ReasoningLevel } from "../../src/core/classification.ts"
import { OPENAI_ADVISOR_CATALOG } from "../../src/core/openai-advisor-catalog.ts"
import {
  OPENAI_AUTO_EFFORTS,
  recommendOpenAIEffort,
  type ReasoningEffort,
} from "../../src/core/routing-policy.ts"
import { assessTask, type ReasoningDemand, type TaskAssessmentInput, type TaskRisk, type TaskScope } from "../../src/core/task-assessment.ts"

const ROOT = resolve(import.meta.dirname, "../..")
const DEMANDS: readonly ReasoningDemand[] = ["minimal", "low", "moderate", "high", "very_high"]
const SCOPES: readonly TaskScope[] = ["single", "multistep", "multicomponent"]
const RISK_SETS: readonly (readonly TaskRisk[])[] = [[], ["security"], ["data_loss"], ["correctness"], ["concurrency", "distributed"]]
const TASK_TYPES = ["greeting", "fact", "transform", "explain", "implement", "debug", "design", "audit", "compare", "verify"] as const
const MODEL_RANK: Record<string, number> = { "gpt-6-luna": 0, "gpt-6.1-terra": 1, "gpt-6.2-sol": 2, "gpt-6.2-astra": 3 }
const ADVISOR_EFFORT_RANK: Record<string, number> = { none: 0, low: 1, medium: 2, high: 3 }
const autoRank = (effort: ReasoningEffort) => OPENAI_AUTO_EFFORTS.indexOf(effort)

type Dimensions = {
  reasoningDemand: ReasoningDemand
  taskType: (typeof TASK_TYPES)[number]
  scope: TaskScope
  risks: readonly TaskRisk[]
  confidence: "MEDIUM" | "HIGH"
  level: ReasoningLevel
}

function grid(): Dimensions[] {
  const out: Dimensions[] = []
  for (const reasoningDemand of DEMANDS) for (const taskType of TASK_TYPES) for (const scope of SCOPES)
    for (const risks of RISK_SETS) for (const confidence of ["MEDIUM", "HIGH"] as const) for (const level of REASONING_LEVELS)
      out.push({ reasoningDemand, taskType, scope, risks, confidence, level })
  return out
}

function autoOf(d: Dimensions): ReasoningEffort {
  const result = recommendOpenAIEffort({ status: "assessed", ...d })
  assert.equal(result.kind, "recommend", JSON.stringify(d))
  if (result.kind !== "recommend") throw new Error("unreachable")
  return result.effort
}

function advisorOf(d: Dimensions): AdvisorRecommendation {
  const result = recommendAdvisorProfile({ status: "assessed", ...d })
  assert.equal(result.kind, "recommendation", JSON.stringify(d))
  if (result.kind !== "recommendation") throw new Error("unreachable")
  return result
}

const short = (r: AdvisorRecommendation) => `${r.modelID.replace("gpt-", "")}/${r.reasoningEffort}`
const alone = (text: string): TaskAssessmentInput => ({ request: { text } })

test("AC1: AUTO effort depends only on demand, engaged risk, and the EXPERT projection", () => {
  const seen = new Map<string, ReasoningEffort>()
  for (const d of grid()) {
    const effort = autoOf(d)
    const key = `${d.reasoningDemand}|${d.risks.length > 0}|${d.level === "EXPERT"}`
    const prior = seen.get(key)
    if (prior === undefined) seen.set(key, effort)
    else assert.equal(effort, prior, JSON.stringify(d))
  }
})

test("AC1: engaged risk gives at least xhigh; max only for the EXPERT projection", () => {
  for (const d of grid()) {
    const effort = autoOf(d)
    if (d.risks.length > 0) assert.ok(autoRank(effort) >= autoRank("xhigh"), JSON.stringify(d))
    assert.equal(effort === "max", d.level === "EXPERT", JSON.stringify(d))
  }
})

test("AC1: higher demand never lowers AUTO effort, everything else equal", () => {
  for (const d of grid()) {
    const index = DEMANDS.indexOf(d.reasoningDemand)
    if (index === DEMANDS.length - 1) continue
    const higher = { ...d, reasoningDemand: DEMANDS[index + 1]! }
    assert.ok(autoRank(autoOf(higher)) >= autoRank(autoOf(d)), JSON.stringify(d))
  }
})

test("AC2: ADVISOR recommends only catalog models with efforts they support, never above high", () => {
  for (const d of grid()) {
    const r = advisorOf(d)
    const model = OPENAI_ADVISOR_CATALOG.find((entry) => entry.modelID === r.modelID)
    assert.ok(model, r.modelID)
    assert.ok((model.supportedEfforts as readonly string[]).includes(r.reasoningEffort), JSON.stringify(d))
    assert.ok(ADVISOR_EFFORT_RANK[r.reasoningEffort]! <= ADVISOR_EFFORT_RANK.high!, JSON.stringify(d))
    assert.equal(r.reasoningDemand, d.reasoningDemand)
  }
})

test("AC2: engaged risk gives at least Sol 6.2; Astra 6.2 only for the EXPERT projection", () => {
  for (const d of grid()) {
    const r = advisorOf(d)
    if (d.risks.length > 0) assert.ok(MODEL_RANK[r.modelID]! >= MODEL_RANK["gpt-6.2-sol"]!, JSON.stringify(d))
    assert.equal(r.modelID === "gpt-6.2-astra", d.level === "EXPERT", JSON.stringify(d))
  }
})

test("AC2: breadth and task type never change the ADVISOR profile", () => {
  const seen = new Map<string, string>()
  for (const d of grid()) {
    const key = `${d.reasoningDemand}|${d.risks.length > 0}|${d.level === "EXPERT"}`
    const profile = short(advisorOf(d))
    const prior = seen.get(key)
    if (prior === undefined) seen.set(key, profile)
    else assert.equal(profile, prior, JSON.stringify(d))
  }
})

test("AC2: higher demand never lowers the model, nor effort on the same model, everything else equal", () => {
  for (const d of grid()) {
    const index = DEMANDS.indexOf(d.reasoningDemand)
    if (index === DEMANDS.length - 1) continue
    const low = advisorOf(d)
    const high = advisorOf({ ...d, reasoningDemand: DEMANDS[index + 1]! })
    assert.ok(MODEL_RANK[high.modelID]! >= MODEL_RANK[low.modelID]!, JSON.stringify(d))
    if (high.modelID === low.modelID) {
      assert.ok(ADVISOR_EFFORT_RANK[high.reasoningEffort]! >= ADVISOR_EFFORT_RANK[low.reasoningEffort]!, JSON.stringify(d))
    }
  }
})

test("D4: Sol 6.2 and Astra 6.2 never receive none; Terra keeps the middle effort", () => {
  assert.ok(!Object.values(ADVISOR_DEMAND_EFFORT["gpt-6.2-sol"]).includes("none" as never))
  assert.ok(!Object.values(ADVISOR_DEMAND_EFFORT["gpt-6.2-astra"]).includes("none" as never))
  assert.deepEqual(ADVISOR_DEMAND_EFFORT["gpt-6.1-terra"], { high: "medium" })
})

test("AC2: uncertain and malformed assessments abstain in both policies", () => {
  assert.deepEqual(recommendOpenAIEffort({ status: "uncertain" }), { kind: "abstain", reason: "UNCERTAIN" })
  assert.deepEqual(recommendOpenAIEffort(assessTask(alone("go ahead"))), { kind: "abstain", reason: "UNCERTAIN" })
  assert.deepEqual(recommendAdvisorProfile({ status: "uncertain" }), { kind: "abstain", reason: "UNCERTAIN_CLASSIFICATION" })
  assert.deepEqual(recommendAdvisorProfile(assessTask(alone(""))), { kind: "abstain", reason: "UNCERTAIN_CLASSIFICATION" })
  const valid = { status: "assessed", reasoningDemand: "low", taskType: "fact", scope: "single", risks: [], confidence: "HIGH", level: "SIMPLE" }
  assert.equal(recommendOpenAIEffort(valid).kind, "recommend")
  assert.equal(recommendAdvisorProfile(valid).kind, "recommendation")
  const broken: unknown[] = [
    null, undefined, "x", 3, {},
    { ...valid, status: "classified" },
    { ...valid, reasoningDemand: "extreme" },
    { ...valid, reasoningDemand: undefined },
    { ...valid, scope: "galaxy" },
    { ...valid, risks: "security" },
    { ...valid, risks: ["fire"] },
    { ...valid, confidence: "LOW" },
    { ...valid, level: "HUGE" },
  ]
  for (const value of broken) {
    assert.deepEqual(recommendOpenAIEffort(value), { kind: "abstain", reason: "INVALID_ASSESSMENT" }, JSON.stringify(value))
    assert.deepEqual(recommendAdvisorProfile(value), { kind: "abstain", reason: "INVALID_CLASSIFICATION" }, JSON.stringify(value))
  }
})

test("AC3: Section 4.4 task families", () => {
  const cases: Array<[string, ReasoningEffort, string, string]> = [
    // [request, AUTO effort, ADVISOR profile, ADVISOR rationale]
    ["Thanks!", "none", "6-luna/none", "BASE_MODEL"],
    ["Fix the typo in the README.", "low", "6-luna/low", "BASE_MODEL"],
    ["Rename getUser to fetchUser across all 40 files in the repository.", "low", "6-luna/low", "BASE_MODEL"],
    ["Compare Postgres and DynamoDB for our ingestion pipeline.", "medium", "6-luna/medium", "BASE_MODEL"],
    ["Refactor the payment module across services, add migrations and tests, and handle rollback safely.", "medium", "6-luna/medium", "BASE_MODEL"],
    ["Implement offline sync; decide how to resolve conflicting edits between devices.", "high", "6.1-terra/medium", "DELIBERATION_ESCALATION"],
    ["Prove that this lock-free queue is linearizable.", "xhigh", "6.2-sol/high", "HIGH_EFFORT_CAPPED"],
    ["Add an authentication check to the export endpoint.", "xhigh", "6.2-sol/medium", "CONSEQUENCE_ESCALATION"],
    ["Write a script that deletes the legacy tables.", "xhigh", "6.2-sol/medium", "CONSEQUENCE_ESCALATION"],
    ["Audit the auth module for privilege escalation.", "xhigh", "6.2-sol/high", "CONSEQUENCE_ESCALATION"],
    ["Audit the distributed lease protocol across services for race conditions and concurrency; reconstruct failure scenarios with counterexamples.", "max", "6.2-astra/high", "TOP_TIER_EXPERT"],
  ]
  for (const [text, auto, profile, rationale] of cases) {
    const assessment = assessTask(alone(text))
    const effort = recommendOpenAIEffort(assessment)
    assert.deepEqual(effort, { kind: "recommend", effort: auto }, text)
    const advisor = recommendAdvisorProfile(assessment)
    assert.equal(advisor.kind, "recommendation", text)
    if (advisor.kind !== "recommendation") continue
    assert.equal(short(advisor), profile, text)
    assert.equal(advisor.rationale, rationale, text)
  }
})

/** Story 0003 and Story 0011 level tables, frozen here only to measure the Story 0022 change (D6 retired them). */
const STORY_0003: Record<ReasoningLevel, ReasoningEffort> = {
  TRIVIAL: "none", SIMPLE: "low", STANDARD: "medium", COMPLEX: "high", ADVANCED: "xhigh", EXPERT: "max",
}
const STORY_0011: Record<ReasoningLevel, string> = {
  TRIVIAL: "6-luna/none", SIMPLE: "6-luna/low", STANDARD: "6-luna/medium", COMPLEX: "6.1-terra/medium", ADVANCED: "6.2-sol/high", EXPERT: "6.2-astra/high",
}

test("AC3/AC6: corpus change counts match the Section 4.4 measurement (non-held-out corpora)", () => {
  const v12 = (JSON.parse(readFileSync(join(ROOT, "data/classification-calibration/v1/reference-corpus-v1.2.json"), "utf8")) as Array<{ requestText: string; partition: string }>)
    .filter((record) => record.partition !== "held-out")
  const s12 = (JSON.parse(readFileSync(join(ROOT, "data/classification-calibration/story0012/regression-corpus-v1.json"), "utf8")) as { records: Array<{ requestText: string }> }).records
  const autoChanges = new Map<string, number>()
  const advisorChanges = new Map<string, number>()
  const bump = (map: Map<string, number>, key: string) => map.set(key, (map.get(key) ?? 0) + 1)
  let classified = 0
  for (const record of [...v12, ...s12]) {
    const assessment = assessTask(alone(record.requestText))
    const auto = recommendOpenAIEffort(assessment)
    const advisor = recommendAdvisorProfile(assessment)
    assert.equal(auto.kind === "recommend", assessment.status === "assessed")
    assert.equal(advisor.kind === "recommendation", assessment.status === "assessed")
    if (auto.kind !== "recommend" || advisor.kind !== "recommendation") continue
    classified += 1
    const level = assessment.level!
    if (STORY_0003[level] !== auto.effort) {
      bump(autoChanges, `${STORY_0003[level]} -> ${auto.effort}`)
      // No task with an engaged risk is lowered.
      if (assessment.risks.length > 0) assert.ok(autoRank(auto.effort) > autoRank(STORY_0003[level]), record.requestText)
    }
    if (STORY_0011[level] !== short(advisor)) bump(advisorChanges, `${STORY_0011[level]} -> ${short(advisor)}`)
  }
  assert.equal(classified, 115)
  assert.deepEqual(Object.fromEntries([...autoChanges].sort()), {
    "high -> medium": 7,
    "high -> xhigh": 1,
    "medium -> high": 2,
    "medium -> low": 1,
    "none -> low": 1,
  })
  assert.deepEqual(Object.fromEntries([...advisorChanges].sort()), {
    "6-luna/medium -> 6-luna/low": 1,
    "6-luna/medium -> 6.1-terra/medium": 2,
    "6-luna/none -> 6-luna/low": 1,
    "6.1-terra/medium -> 6-luna/medium": 7,
    "6.1-terra/medium -> 6.2-sol/high": 1,
  })
})
