/**
 * Story 0021: dimension-based Anthropic routing. Property tests over the full dimension grid, plus
 * regression tests for the design-time outcomes (Section 4.7). Expected profiles are policy
 * hypotheses, not quality labels.
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import test from "node:test"
import { ANTHROPIC_EFFORTS } from "../../src/core/anthropic-effort-policy.ts"
import {
  ANTHROPIC_DEMAND_EFFORT,
  ANTHROPIC_MODEL_CATALOG,
  isCatalogModel,
  recommendAnthropicProfile,
  type AnthropicModelID,
  type AnthropicProfile,
} from "../../src/core/anthropic-profile-policy.ts"
import { REASONING_LEVELS, type ContextMessage, type ReasoningLevel } from "../../src/core/classification.ts"
import { assessTask, type ReasoningDemand, type TaskAssessmentInput, type TaskRisk, type TaskScope } from "../../src/core/task-assessment.ts"

const ROOT = resolve(import.meta.dirname, "../..")
const DEMANDS: readonly ReasoningDemand[] = ["minimal", "low", "moderate", "high", "very_high"]
const SCOPES: readonly TaskScope[] = ["single", "multistep", "multicomponent"]
const RISK_SETS: readonly (readonly TaskRisk[])[] = [[], ["security"], ["data_loss"], ["correctness"], ["concurrency", "distributed"]]
const TASK_TYPES = ["greeting", "fact", "transform", "explain", "implement", "debug", "design", "audit", "compare", "verify"] as const
const MODEL_RANK: Record<AnthropicModelID, number> = { "claude-haiku-5-5": 0, "claude-sonnet-5-5": 1, "claude-sonnet-5-6": 1, "claude-opus-5-5": 2, "claude-opus-5-6": 2 }
const EFFORT_RANK = { low: 0, medium: 1, high: 2, xhigh: 3 } as const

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

function profileOf(d: Dimensions) {
  const result = recommendAnthropicProfile({ status: "assessed", ...d })
  assert.equal(result.kind, "recommend", JSON.stringify(d))
  if (result.kind !== "recommend") throw new Error("unreachable")
  return result
}

const short = (p: AnthropicProfile) => `${p.model.replace("claude-", "").replace("-5-5", "")}/${p.effort}`
const alone = (text: string): TaskAssessmentInput => ({ request: { text } })

test("AC2: only catalog models and supported non-max efforts; never Fable", () => {
  for (const d of grid()) {
    const { profile, fallbackEffort } = profileOf(d)
    assert.ok(isCatalogModel(profile.model))
    assert.ok((ANTHROPIC_MODEL_CATALOG[profile.model].supportedEfforts as readonly string[]).includes(profile.effort))
    assert.notEqual(profile.effort, "max")
    assert.notEqual(fallbackEffort, "max")
    assert.ok((ANTHROPIC_EFFORTS as readonly string[]).includes(fallbackEffort))
  }
})

test("AC2: any engaged risk selects Opus 5.5; workspace-changing or multi-component work is at least Sonnet 5.5", () => {
  for (const d of grid()) {
    const { model } = profileOf(d).profile
    if (d.risks.length > 0) assert.equal(model, "claude-opus-5-5", JSON.stringify(d))
    if (d.taskType === "implement" || d.taskType === "debug" || d.scope === "multicomponent") {
      assert.ok(MODEL_RANK[model] >= MODEL_RANK["claude-sonnet-5-5"], JSON.stringify(d))
    }
    if (d.reasoningDemand === "very_high") assert.equal(model, "claude-opus-5-5")
  }
})

test("AC2/D4: xhigh only for very_high demand with the EXPERT projection at HIGH confidence", () => {
  for (const d of grid()) {
    const { profile, fallbackEffort } = profileOf(d)
    const gate = d.reasoningDemand === "very_high" && d.level === "EXPERT" && d.confidence === "HIGH"
    assert.equal(profile.effort === "xhigh", gate, JSON.stringify(d))
    assert.equal(fallbackEffort === "xhigh", gate, JSON.stringify(d))
  }
})

test("AC1: effort is a function of demand and the selected model only", () => {
  const seen = new Map<string, string>()
  for (const d of grid()) {
    const { profile } = profileOf(d)
    const key = `${d.reasoningDemand}|${profile.model}|${profile.effort === "xhigh" ? "gate" : ""}`
    const previous = seen.get(key)
    if (previous !== undefined) assert.equal(profile.effort, previous, key)
    seen.set(key, profile.effort)
  }
  // Breadth and risk act only through the model; Sonnet and Opus share every demand cell they both serve,
  // so moving between them never changes effort. Only leaving Haiku changes the effort label (Haiku
  // `medium` for low demand becomes the stronger model's `low`).
  for (const demand of DEMANDS) {
    const sonnet = (ANTHROPIC_DEMAND_EFFORT["claude-sonnet-5-5"] as Partial<Record<ReasoningDemand, string>>)[demand]
    if (sonnet !== undefined) assert.equal(sonnet, ANTHROPIC_DEMAND_EFFORT["claude-opus-5-5"][demand], demand)
  }
})

test("AC1: higher demand never lowers model or effort, everything else equal", () => {
  for (const d of grid()) {
    const index = DEMANDS.indexOf(d.reasoningDemand)
    if (index === DEMANDS.length - 1) continue
    const lower = profileOf(d).profile
    const higher = profileOf({ ...d, reasoningDemand: DEMANDS[index + 1]! }).profile
    assert.ok(MODEL_RANK[higher.model] >= MODEL_RANK[lower.model], JSON.stringify(d))
    if (higher.model === lower.model) assert.ok(EFFORT_RANK[higher.effort] >= EFFORT_RANK[lower.effort], JSON.stringify(d))
  }
})

test("AC4: the effort-only fallback equals the Opus 5.5 profile effort for every input", () => {
  for (const d of grid()) {
    const result = profileOf(d)
    const asOpus = profileOf({ ...d, risks: ["security"] })
    assert.equal(asOpus.profile.model, "claude-opus-5-5")
    assert.equal(result.fallbackEffort, asOpus.profile.effort, JSON.stringify(d))
    if (result.profile.model === "claude-opus-5-5") assert.equal(result.profile.effort, result.fallbackEffort)
  }
})

test("AC2: uncertain and malformed assessments abstain", () => {
  assert.deepEqual(recommendAnthropicProfile({ status: "uncertain" }), { kind: "abstain", reason: "UNCERTAIN" })
  assert.deepEqual(recommendAnthropicProfile(assessTask(alone("go ahead"))), { kind: "abstain", reason: "UNCERTAIN" })
  const valid = { status: "assessed", reasoningDemand: "low", taskType: "fact", scope: "single", risks: [], confidence: "HIGH", level: "SIMPLE" }
  assert.equal(recommendAnthropicProfile(valid).kind, "recommend")
  const broken: unknown[] = [
    null, undefined, "x", 3, {},
    { ...valid, status: "classified" },
    { ...valid, reasoningDemand: "extreme" },
    { ...valid, reasoningDemand: undefined },
    { ...valid, taskType: 4 },
    { ...valid, scope: "galaxy" },
    { ...valid, risks: "security" },
    { ...valid, risks: ["fire"] },
    { ...valid, confidence: "LOW" },
    { ...valid, level: "HUGE" },
  ]
  for (const value of broken) assert.deepEqual(recommendAnthropicProfile(value), { kind: "abstain", reason: "INVALID_CLASSIFICATION" }, JSON.stringify(value))
})

test("AC3: Section 4.7 task families and qualification prompts", () => {
  const cases: Array<[string, string, string]> = [
    // [request, profile, Opus effort-only]
    ["Thanks!", "haiku/low", "low"],
    ["Format this JSON.", "haiku/medium", "low"],
    ["Fix the typo in the README.", "sonnet/low", "low"],
    ["Rename getUser to fetchUser across all 40 files in the repository.", "sonnet/low", "low"],
    ["Rename the auth module's config keys to snake_case.", "sonnet/low", "low"],
    ["Add a createdAt field to the User model.", "sonnet/medium", "medium"],
    ["Implement offline sync; decide how to resolve conflicting edits between devices.", "sonnet/high", "high"],
    ["Compare Python lists and tuples.", "sonnet/medium", "medium"],
    ["Compare Postgres and DynamoDB for our ingestion pipeline.", "sonnet/medium", "medium"],
    ["Explain how TCP congestion control works.", "sonnet/medium", "medium"],
    ["Prove that this lock-free queue is linearizable.", "opus/high", "high"],
    ["Formally verify the lease protocol's mutual exclusion.", "opus/high", "high"],
    ["Audit the auth module for privilege escalation.", "opus/high", "high"],
    ["Add an authentication check to the export endpoint.", "opus/medium", "medium"],
    ["Write a script that deletes the legacy tables.", "opus/medium", "medium"],
    ["Fix the race condition in the payment worker.", "opus/high", "high"],
    ["Quelle commande Linux affiche l'espace disque disponible ?", "haiku/medium", "low"],
    ["Audit the distributed lease protocol across services for race conditions and concurrency; reconstruct failure scenarios with counterexamples.", "opus/high", "high"],
    // Qualification prompts (scripts/claude-desktop/qualify.mjs).
    ["Open README.md and summarize it in detail.", "haiku/medium", "low"],
    ["Refactor the payment module across services, add migrations and tests, and handle rollback safely.", "sonnet/medium", "medium"],
    ["Review the configuration migration flow for privilege escalation and unintended disclosure; identify trust boundaries and tests.", "opus/high", "high"],
    ["hi", "haiku/low", "low"],
  ]
  for (const [text, profile, fallback] of cases) {
    const result = recommendAnthropicProfile(assessTask(alone(text)))
    assert.equal(result.kind, "recommend", text)
    if (result.kind !== "recommend") continue
    assert.equal(short(result.profile), profile, text)
    assert.equal(result.fallbackEffort, fallback, text)
  }
  // French and English renderings route identically.
  const pairs: Array<[string, string]> = [
    ["Rename getUser to fetchUser across all 40 files in the repository.", "Renomme getUser en fetchUser dans tous les fichiers du dépôt."],
    ["Prove that this lock-free queue is linearizable.", "Prouve que cette file sans verrou est linéarisable."],
    ["Audit the auth module for privilege escalation.", "Audite le module d'authentification pour l'escalade de privilèges."],
  ]
  for (const [english, french] of pairs) {
    assert.deepEqual(recommendAnthropicProfile(assessTask(alone(french))), recommendAnthropicProfile(assessTask(alone(english))), french)
  }
})

test("AC5/D5: approvals carry the continued task's demand into the profile; missing context preserves", () => {
  const prior = "Audit the distributed lease protocol across services for race conditions and concurrency; reconstruct failure scenarios with counterexamples."
  const value: ContextMessage[] = [{ role: "user", text: prior }, { role: "assistant", text: "Shall I proceed?" }]
  const approval = recommendAnthropicProfile(assessTask({ request: { text: "go ahead" }, conversation: { availability: "provided", value } }))
  assert.equal(approval.kind === "recommend" && short(approval.profile), "opus/high")
  const partial = recommendAnthropicProfile(assessTask({ request: { text: "go ahead" }, conversation: { availability: "partial", reason: "compacted", value } }))
  assert.equal(partial.kind, "abstain")
})

/** Story 0014 Gate 1 level table, frozen here only to measure the Story 0021 change (D6 retired it). */
const STORY_0014: Record<ReasoningLevel, string> = {
  TRIVIAL: "haiku/low", SIMPLE: "haiku/medium", STANDARD: "sonnet/medium", COMPLEX: "sonnet/high", ADVANCED: "opus/high", EXPERT: "opus/xhigh",
}

test("AC3/AC6: corpus change counts match the Section 4.7 measurement (non-held-out corpora)", () => {
  const v12 = (JSON.parse(readFileSync(join(ROOT, "data/classification-calibration/v1/reference-corpus-v1.2.json"), "utf8")) as Array<{ requestText: string; partition: string }>)
    .filter((record) => record.partition !== "held-out")
  const s12 = (JSON.parse(readFileSync(join(ROOT, "data/classification-calibration/story0012/regression-corpus-v1.json"), "utf8")) as { records: Array<{ requestText: string }> }).records
  const changes = new Map<string, number>()
  let classified = 0
  for (const record of [...v12, ...s12]) {
    const assessment = assessTask(alone(record.requestText))
    const result = recommendAnthropicProfile(assessment)
    assert.equal(result.kind === "recommend", assessment.status === "assessed")
    if (result.kind !== "recommend") continue
    classified += 1
    const before = assessment.level === "EXPERT" && assessment.confidence !== "HIGH" ? "opus/high" : STORY_0014[assessment.level!]
    const after = short(result.profile)
    if (before !== after) changes.set(`${before} -> ${after}`, (changes.get(`${before} -> ${after}`) ?? 0) + 1)
  }
  assert.equal(classified, 115)
  assert.deepEqual(Object.fromEntries([...changes].sort()), {
    "haiku/low -> haiku/medium": 1,
    "sonnet/high -> opus/high": 1,
    "sonnet/high -> sonnet/medium": 7,
    "sonnet/medium -> sonnet/high": 2,
    "sonnet/medium -> sonnet/low": 1,
  })
})
