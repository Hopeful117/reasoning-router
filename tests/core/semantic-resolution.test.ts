/**
 * Story 0039 (class A only): hypothetical resolution of uncertain deterministic results. Synthetic
 * candidates are invented for the rule; they are not recorded model output and not evidence of model
 * quality. Deterministic inputs come from the repository's own `assessTask`.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { describeSemanticTurn } from "../../src/adapters/claude-desktop/semantic-shadow.ts"
import { resolveUncertainty, validateSemanticCandidate, type SemanticCandidate } from "../../src/core/semantic-assessment.ts"
import { assessTask, type TaskAssessment } from "../../src/core/task-assessment.ts"

const candidate = (overrides: Partial<SemanticCandidate> = {}): SemanticCandidate => ({
  taskType: "debug",
  reasoningDemand: "high",
  scope: "single",
  risks: [],
  uncertainty: ["INSUFFICIENT_EVIDENCE"],
  ...overrides,
})

const EN_RECOGNITION = "Our customers are charged twice when a request is retried. Look at the payment flow."
const FR_RECOGNITION = "Les clients sont débités deux fois quand la requête est relancée, regarde le flux de paiement."
const EN_CONTEXT_REQUIRED = "Pages got slow after the last deploy, and the dashboards show spikes that don't match traffic."

function uncertainFrom(text: string): TaskAssessment {
  const det = assessTask({ request: { text } })
  assert.equal(det.status, "uncertain", `precondition: uncertain for "${text.slice(0, 40)}"`)
  return det
}

test("U1 (EN) and U2 (FR): a self-contained recognition-only uncertainty is proposed, with risks unverified and no profile", () => {
  for (const text of [EN_RECOGNITION, FR_RECOGNITION]) {
    const det = uncertainFrom(text)
    assert.deepEqual(det.uncertaintyReasons, ["INSUFFICIENT_EVIDENCE"])
    const result = resolveUncertainty(det, candidate({ risks: ["concurrency", "distributed"] }), 0)
    assert.equal(result.kind, "proposed")
    if (result.kind !== "proposed") return
    assert.equal(result.taskType, "debug")
    assert.equal(result.risksVerified, false)
    assert.deepEqual(result.risks.map((r) => r.outcome), ["NOT_ADMITTED_NO_TRUSTED_TASK", "NOT_ADMITTED_NO_TRUSTED_TASK"])
    assert.ok(!("profile" in result), "a resolution never carries a profile")
  }
})

test("the candidate's own INSUFFICIENT_EVIDENCE declaration does not block a self-contained resolution", () => {
  const det = uncertainFrom(EN_RECOGNITION)
  assert.equal(resolveUncertainty(det, candidate({ uncertainty: ["INSUFFICIENT_EVIDENCE"] }), 0).kind, "proposed")
})

test("an ambiguity declared by the candidate blocks the resolution", () => {
  const det = uncertainFrom("vas-y, fais-le")
  assert.deepEqual(resolveUncertainty(det, candidate({ uncertainty: ["AMBIGUOUS_OPERATION"] }), 0), {
    kind: "blocked",
    reason: "CANDIDATE_AMBIGUOUS",
  })
})

test("U7-style follow-up with a prior turn is class B: not resolved (decision 1)", () => {
  const det = uncertainFrom("vas-y, fais-le")
  assert.deepEqual(resolveUncertainty(det, candidate(), 2), { kind: "not_eligible", reason: "CONTEXT_DEPENDENT" })
})

test("U3 (class C): a lexical false context requirement is not resolved", () => {
  const det = uncertainFrom(EN_CONTEXT_REQUIRED)
  assert.deepEqual(det.uncertaintyReasons, ["CONTEXT_REQUIRED"])
  assert.deepEqual(resolveUncertainty(det, candidate(), 0), { kind: "not_eligible", reason: "NOT_RECOGNITION_ONLY" })
})

test("a deterministic result that is assessed is not resolved (it is compared instead)", () => {
  const det = assessTask({ request: { text: "Renomme le flag de sync." } })
  assert.equal(det.status, "assessed")
  assert.deepEqual(resolveUncertainty(det, candidate({ taskType: "transform", uncertainty: [] }), 0), {
    kind: "not_eligible",
    reason: "NOT_RECOGNITION_ONLY",
  })
})

test("U8: a candidate with task type unknown is not resolved", () => {
  const det = uncertainFrom(EN_RECOGNITION)
  assert.deepEqual(resolveUncertainty(det, candidate({ taskType: "unknown" }), 0), { kind: "not_eligible", reason: "CANDIDATE_TASK_UNKNOWN" })
})

test("U9: an invalid candidate never reaches the resolution (validator is the gate)", () => {
  assert.equal(validateSemanticCandidate({ ...candidate(), extra: 1 }).ok, false)
  assert.equal(validateSemanticCandidate({ ...candidate(), taskType: "invented" }).ok, false)
})

test("I3/I4: a resolution never uses the candidate's confidence and never mutates its inputs", () => {
  const det = uncertainFrom(EN_RECOGNITION)
  const detBefore = JSON.stringify(det)
  const cand = candidate({ risks: ["security"] })
  const candBefore = JSON.stringify(cand)
  resolveUncertainty(det, cand, 0)
  assert.equal(JSON.stringify(det), detBefore)
  assert.equal(JSON.stringify(cand), candBefore)
})

test("U10: an unverified security risk is withheld and shown as a code, not applied", () => {
  const det = uncertainFrom(EN_RECOGNITION)
  const result = resolveUncertainty(det, candidate({ risks: ["security"] }), 0)
  assert.equal(result.kind, "proposed")
  if (result.kind !== "proposed") return
  assert.deepEqual(result.risks, [{ risk: "security", outcome: "NOT_ADMITTED_NO_TRUSTED_TASK" }])
})

test("the SHADOW status line states the proposal in finite codes, with no request text", () => {
  const det = uncertainFrom(EN_RECOGNITION)
  const resolution = resolveUncertainty(det, candidate({ risks: ["security"] }), 0)
  const line = describeSemanticTurn({
    outcome: "candidate",
    comparison: { kind: "not_compared", resolution },
  } as never)
  assert.ok(line?.includes("Resolution proposal (hypothetical, not applied)"))
  assert.ok(line?.includes("risks unverified"))
  assert.ok(line?.includes("no profile"))
  assert.ok(line?.includes("(risks not admitted, no trusted task: security)"))
  assert.ok(!line?.includes("charged twice"), "no request text")
})
