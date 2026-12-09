/**
 * Story 0019: reasoning demand semantics. Fixtures are authored synthetic task families, not
 * owner-annotated labels; most assertions are relations (A needs more deliberation than B).
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import test from "node:test"
import { classify, type ContextMessage } from "../../src/core/classification.ts"
import { assessTask, assessWithProjection, type ReasoningDemand, type TaskAssessmentInput } from "../../src/core/task-assessment.ts"

const ROOT = resolve(import.meta.dirname, "../..")
const ORDER: readonly ReasoningDemand[] = ["minimal", "low", "moderate", "high", "very_high"]
const alone = (text: string): TaskAssessmentInput => ({ request: { text } })
const demand = (input: TaskAssessmentInput | string) => assessTask(typeof input === "string" ? alone(input) : input).reasoningDemand
const rank = (input: TaskAssessmentInput | string) => {
  const value = demand(input)
  assert.ok(value !== undefined, `no demand for ${JSON.stringify(input)}`)
  return ORDER.indexOf(value)
}
const withPrior = (text: string, prior: string, availability: "provided" | "partial" = "provided"): TaskAssessmentInput => {
  const value: ContextMessage[] = [{ role: "user", text: prior }, { role: "assistant", text: "Shall I proceed?" }]
  return availability === "provided"
    ? { request: { text }, conversation: { availability, value } }
    : { request: { text }, conversation: { availability, reason: "compacted", value } }
}

/** [lower, higher]: the second needs more deliberation (brief Section 6 families). */
const CONTRASTS: Array<[string, string]> = [
  ["Rename getUser to fetchUser across all 40 files in the repository.", "Investigate why the lock in cache.ts occasionally lets two writers through."],
  ["Implement the endpoint exactly as specified in the approved spec.", "Implement offline sync; decide how to resolve conflicting edits between devices."],
  ["Summarize this 40-page design document.", "Verify that this design document is internally consistent."],
  ["Explain how TCP congestion control works.", "Prove that this lock-free queue is linearizable."],
  ["Rename the auth module's config keys to snake_case.", "Audit the auth module for privilege escalation."],
  ["Fix the typo in the README.", "Fix the flaky checkout test that fails intermittently."],
  ["Compare Python lists and tuples.", "Design a distributed rate limiter across regions with consistency and latency trade-offs."],
  ["Add a createdAt field to the User model.", "Implement tenant isolation across the billing and auth services with a rollback plan."],
]

const ANCHORS: Array<[string, ReasoningDemand]> = [
  ["Thanks!", "minimal"],
  ["Hi!", "minimal"],
  ["Format this JSON.", "low"],
  ["Fix the typo in the README.", "low"],
  ["Rename getUser to fetchUser across all 40 files in the repository.", "low"],
  ["Implement the endpoint exactly as specified in the approved spec.", "moderate"],
  ["Compare Python lists and tuples.", "moderate"],
  ["Explain how TCP congestion control works.", "moderate"],
  ["Investigate the memory leak in the export worker.", "high"],
  ["Implement offline sync; decide how to resolve conflicting edits between devices.", "high"],
  ["Prove that this lock-free queue is linearizable.", "very_high"],
  ["Formally verify the lease protocol's mutual exclusion.", "very_high"],
]

/** English and French renderings of one task. */
const PARITY: Array<[string, string]> = [
  ["Fix the typo in the README.", "Corrige la faute de frappe dans le README."],
  ["Implement offline sync and decide how to resolve conflicting edits.", "Implémente la synchronisation hors ligne et choisis comment résoudre les modifications en conflit."],
  ["Prove that this lock-free queue is linearizable.", "Prouve que cette file sans verrou est linéarisable."],
  ["Investigate the memory leak in the export worker.", "Enquête sur la fuite mémoire du worker d'export."],
  ["Explain how TCP congestion control works.", "Explique comment fonctionne le contrôle de congestion TCP."],
  ["Audit the auth module for privilege escalation.", "Audite le module d'authentification pour l'escalade de privilèges."],
]

test("AC2: contrast pairs are ordered and anchors hold", () => {
  for (const [lower, higher] of CONTRASTS) assert.ok(rank(higher) > rank(lower), `${higher} > ${lower}`)
  for (const [text, expected] of ANCHORS) assert.equal(demand(text), expected, text)
})

test("AC3: breadth alone never changes demand; mechanical stays low at any breadth", () => {
  const variants: Array<[string, string[]]> = [
    ["Rename getUser to fetchUser.", [
      "Rename getUser to fetchUser across all modules and services.",
      "Rename getUser to fetchUser in every file of the repository, then in the tests, then in the docs.",
    ]],
    ["Add a createdAt field to the User model.", [
      "Add a createdAt field to the User model across the api and worker services.",
      "Add a createdAt field to the User model, then update the serializer, then the fixtures.",
    ]],
    ["Investigate the memory leak in the export worker.", ["Investigate the memory leak in the export worker across all services and modules."]],
  ]
  for (const [base, broader] of variants) {
    for (const text of broader) assert.equal(demand(text), demand(base), text)
  }
  for (const text of ["Rename getUser to fetchUser.", "Rename getUser to fetchUser across all modules and services."]) {
    assert.equal(demand(text), "low", text)
  }
})

test("AC4: security and data-loss consequences alone never change demand", () => {
  const pairs: Array<[string, string]> = [
    ["Write a script that deletes the legacy tables.", "Write a script that archives the legacy tables."],
    ["Add an authentication check to the export endpoint.", "Add a size check to the export endpoint."],
  ]
  for (const [risky, plain] of pairs) {
    assert.ok(assessTask(alone(risky)).risks.length > 0, risky)
    assert.equal(demand(risky), demand(plain), risky)
  }
  // Deliberation risks (concurrency, correctness invariants) do raise implementation.
  assert.equal(demand("Add a retry to the payment worker without breaking idempotency invariants."), "high")
  assert.equal(demand("Fix the race condition in the payment worker."), "high")
})

test("AC5: approvals and continuations carry the prior request's demand; missing context gives none", () => {
  const priors = [
    "Audit the distributed lease protocol across services for race conditions and concurrency; reconstruct failure scenarios with counterexamples.",
    "Prove that this lock-free queue is linearizable.",
    "Implement tenant isolation across the billing and auth services with a rollback plan.",
    "Fix the typo in the README.",
  ]
  for (const prior of priors) {
    for (const followUp of ["go ahead", "continue", "vas-y", "oui, fais-le"]) {
      const result = assessTask(withPrior(followUp, prior))
      assert.equal(result.reasoningDemand, demand(prior), `${followUp} after ${prior}`)
      assert.equal(result.reasoningDemandDrivers?.[0], "inherited")
    }
    // Unavailable, partial, or unresolved context never yields a demand.
    assert.equal(demand(alone("go ahead")), undefined)
    assert.equal(demand(withPrior("go ahead", prior, "partial")), undefined)
  }
  // W5: an approval of a very_high task is very_high.
  assert.equal(demand(withPrior("continue", priors[0]!)), "very_high")
  // A new standalone request and an explicit operation use their own derivation.
  assert.equal(demand(withPrior("Format this JSON.", priors[0]!)), "low")
  const explicit = assessTask(withPrior("now fix it", priors[3]!))
  assert.ok(!explicit.reasoningDemandDrivers?.includes("inherited"))
})

test("AC6: French and English renderings have the same demand", () => {
  for (const [english, french] of PARITY) assert.equal(demand(french), demand(english), `${french} / ${english}`)
})

test("equivalent formulations within a family have the same demand", () => {
  const families = [
    ["Fix the typo in the README.", "Please fix the typos in the README.", "Can you fix the README typo?"],
    ["Prove that this lock-free queue is linearizable.", "Please prove this lock-free queue is linearizable.", "Formally prove that this lock-free queue is linearizable."],
    ["Implement offline sync; decide how to resolve conflicting edits.", "Implement offline sync and choose which approach resolves conflicting edits."],
  ]
  for (const family of families) {
    const values = family.map((text) => demand(text))
    assert.equal(new Set(values).size, 1, `${family.join(" | ")}: ${values.join(",")}`)
  }
  // Not a rigor marker.
  assert.notEqual(demand("Explain this proof of concept."), "very_high")
})

test("consistency: demand and drivers exist exactly when assessed; other fields match the projection", () => {
  const inputs = [...CONTRASTS.flat(), ...ANCHORS.map(([text]) => text), ...PARITY.flat(), "go ahead", "Run the test suite.", "", "Corrige el error en el servicio de autenticación."]
  for (const text of inputs) {
    const { assessment, classification } = assessWithProjection(alone(text))
    assert.equal(assessment.reasoningDemand !== undefined, assessment.status === "assessed", text)
    assert.equal(assessment.reasoningDemandDrivers !== undefined, assessment.status === "assessed", text)
    if (assessment.reasoningDemandDrivers) assert.ok(assessment.reasoningDemandDrivers.length > 0, text)
    assert.deepEqual(classification, classify({ requestText: text }), text)
    assert.equal(assessment.level, classification.status === "classified" ? classification.level : undefined, text)
    assert.equal(assessment.confidence, classification.confidence, text)
  }
})

test("AC7: corpus requests keep their classification; demand is reported for every assessed record", () => {
  const records = [
    ...(JSON.parse(readFileSync(join(ROOT, "data/classification-calibration/v1/reference-corpus-v1.2.json"), "utf8")) as Array<{ requestText: string; partition: string }>),
    ...(JSON.parse(readFileSync(join(ROOT, "data/classification-calibration/story0012/regression-corpus-v1.json"), "utf8")) as { records: Array<{ requestText: string; partition: string }> }).records,
  ].filter((record) => record.partition !== "held-out")
  for (const record of records) {
    const { assessment, classification } = assessWithProjection(alone(record.requestText))
    assert.deepEqual(classification, classify({ requestText: record.requestText }))
    assert.equal(assessment.reasoningDemand !== undefined, assessment.status === "assessed")
  }
})
