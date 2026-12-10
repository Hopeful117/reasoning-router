import assert from "node:assert/strict"
import test from "node:test"
import {
  compareDimensions,
  overlayCandidate,
  parseSemanticCandidate,
  validateSemanticCandidate,
  type SemanticCandidate,
} from "../../src/core/semantic-assessment.ts"
import { assessTask, type TaskAssessment } from "../../src/core/task-assessment.ts"

const valid: SemanticCandidate = {
  taskType: "fact",
  reasoningDemand: "low",
  scope: "single",
  risks: [],
  uncertainty: [],
}

test("validator accepts a well-formed candidate and returns a copy", () => {
  const result = validateSemanticCandidate({ ...valid })
  assert.deepEqual(result, { ok: true, value: valid })
})

test("validator accepts a factual question that engages a real risk", () => {
  // Story 0035 correction B: fact + single + non-empty risks is not a contradiction.
  const result = validateSemanticCandidate({ ...valid, risks: ["security"] })
  assert.equal(result.ok, true)
})

test("validator rejects malformed, unknown and duplicate content", () => {
  assert.deepEqual(validateSemanticCandidate(null), { ok: false, reason: "malformed" })
  assert.deepEqual(validateSemanticCandidate([]), { ok: false, reason: "malformed" })
  assert.deepEqual(validateSemanticCandidate({ ...valid, extra: 1 }), { ok: false, reason: "unknown_field" })
  const { scope: _scope, ...missing } = valid
  assert.deepEqual(validateSemanticCandidate(missing), { ok: false, reason: "malformed" })
  assert.deepEqual(validateSemanticCandidate({ ...valid, taskType: "model:opus" }), { ok: false, reason: "unknown_value" })
  assert.deepEqual(validateSemanticCandidate({ ...valid, reasoningDemand: "max" }), { ok: false, reason: "unknown_value" })
  assert.deepEqual(validateSemanticCandidate({ ...valid, risks: ["security", "security"] }), { ok: false, reason: "duplicate_code" })
  assert.deepEqual(validateSemanticCandidate({ ...valid, risks: ["made_up"] }), { ok: false, reason: "unknown_value" })
  assert.deepEqual(validateSemanticCandidate({ ...valid, uncertainty: ["CONTEXT_REQUIRED"] }), { ok: false, reason: "unknown_value" })
  assert.deepEqual(
    validateSemanticCandidate({ ...valid, uncertainty: ["AMBIGUOUS_OPERATION", "AMBIGUOUS_OPERATION"] }),
    { ok: false, reason: "duplicate_code" },
  )
  assert.deepEqual(
    validateSemanticCandidate({ ...valid, risks: ["security", "data_loss", "correctness", "concurrency", "distributed", "security"] }),
    { ok: false, reason: "too_large" },
  )
})

test("validator rejects a demonstrable contradiction: a greeting spanning several components", () => {
  assert.deepEqual(
    validateSemanticCandidate({ ...valid, taskType: "greeting", scope: "multicomponent" }),
    { ok: false, reason: "contradiction" },
  )
  assert.equal(validateSemanticCandidate({ ...valid, taskType: "greeting", reasoningDemand: "minimal" }).ok, true)
})

test("text parsing is strict: one JSON object, bounded size", () => {
  assert.equal(parseSemanticCandidate(JSON.stringify(valid)).ok, true)
  assert.deepEqual(parseSemanticCandidate("not json {"), { ok: false, reason: "malformed" })
  assert.deepEqual(parseSemanticCandidate("```json\n{}\n```"), { ok: false, reason: "malformed" })
  assert.deepEqual(parseSemanticCandidate(42), { ok: false, reason: "too_large" })
  assert.deepEqual(parseSemanticCandidate("x".repeat(5000)), { ok: false, reason: "too_large" })
})

test("overlay only raises demand and scope and adds risks, and never mutates the deterministic input", () => {
  const det = assessTask({ request: { text: "Explain what a closure is." } })
  assert.equal(det.status, "assessed")
  assert.equal(det.scope, "single")
  const before = JSON.stringify(det)
  const overlay = overlayCandidate(det, { ...valid, reasoningDemand: "very_high", scope: "multistep", risks: ["security"] })
  assert.equal(overlay.reasoningDemand, "very_high")
  assert.equal(overlay.scope, "multistep")
  // Story 0038: a security addition is not admitted for an explanation task.
  assert.ok(!overlay.risks.includes("security"))
  assert.equal(JSON.stringify(det), before)

  const lower = overlayCandidate(det, { ...valid, reasoningDemand: "minimal", scope: "single", risks: [] })
  assert.equal(lower.reasoningDemand, det.reasoningDemand, "a lower candidate demand is not applied")
})

test("comparison keeps dimension differences separate", () => {
  const det = assessTask({ request: { text: "Refactor the authentication middleware." } })
  assert.equal(det.status, "assessed")
  assert.deepEqual(det.risks, ["security"])
  assert.equal(det.reasoningDemand, "moderate")
  const cmp = compareDimensions(det, { ...valid, taskType: "implement", reasoningDemand: "high", scope: "multistep", risks: ["security"], uncertainty: ["AMBIGUOUS_OPERATION"] })
  assert.deepEqual(cmp, {
    taskType: "agree",
    reasoningDemand: "raise",
    scope: "raise",
    risks: "agree",
    risksNotAdmitted: [],
    uncertainty: "suggested",
  })
})

test("removing a deterministic risk is reported as blocked, even alongside a suggested increase", () => {
  const det = assessTask({ request: { text: "Fix the security vulnerability in the auth token validation." } })
  assert.equal(det.status, "assessed")
  assert.deepEqual(det.risks, ["security"])
  const cmp = compareDimensions(det, { ...valid, taskType: "implement", reasoningDemand: "very_high", scope: "single", risks: [], uncertainty: [] })
  assert.ok(cmp !== undefined)
  assert.equal(cmp.risks, "blocked")
  assert.equal(cmp.reasoningDemand, "raise", "a suggested increase stays visible next to a blocked reduction")
  assert.equal(cmp.uncertainty, "none")
})

test("an uncertain deterministic assessment is not compared and is not changed", () => {
  const det: TaskAssessment = assessTask({ request: { text: "" } })
  assert.equal(det.status, "uncertain")
  assert.equal(compareDimensions(det, valid), undefined)
  assert.equal(overlayCandidate(det, { ...valid, reasoningDemand: "very_high" }), det)
})

test("comparison does not mutate either input", () => {
  const det = assessTask({ request: { text: "Summarize this paragraph." } })
  const before = JSON.stringify(det)
  const candidate = { ...valid, risks: ["data_loss" as const] }
  const snapshot = JSON.stringify(candidate)
  compareDimensions(det, candidate)
  assert.equal(JSON.stringify(det), before)
  assert.equal(JSON.stringify(candidate), snapshot)
})
