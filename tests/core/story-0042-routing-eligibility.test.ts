// Story 0042 (option A, D1-D4): a Story 0039 resolution is informational only. These tests fail if any of
// invariants I1-I8 is broken. No provider inference; all inputs are fixed fixtures.
import assert from "node:assert/strict"
import test from "node:test"
import { recommendAnthropicProfile } from "../../src/core/anthropic-profile-policy.ts"
import {
  resolveUncertainty,
  validateSemanticCandidate,
  type SemanticCandidate,
  type UncertaintyResolution,
} from "../../src/core/semantic-assessment.ts"
import { recommendOpenAIEffort } from "../../src/core/routing-policy.ts"
import { assessTask, type TaskAssessment } from "../../src/core/task-assessment.ts"

const candidate = (overrides: Partial<SemanticCandidate> = {}): SemanticCandidate => ({
  taskType: "debug",
  reasoningDemand: "high",
  scope: "single",
  risks: [],
  uncertainty: ["INSUFFICIENT_EVIDENCE"],
  ...overrides,
})

const RECOGNITION = "Our customers are charged twice when a request is retried. Look at the payment flow."
const CONTEXT_REQUIRED = "Do that and then tell me the result."
const ASSESSED = "Write a parser for the auth tokens."

function uncertainFrom(text: string): TaskAssessment {
  const det = assessTask({ request: { text } })
  assert.equal(det.status, "uncertain", `precondition: uncertain for "${text.slice(0, 40)}"`)
  return det
}

const FORBIDDEN_ROUTING_KEYS = /^(level|confidence|profile|model|effort|routing|recommendation)$/iu

/** Returns the routing-relevant keys present on a resolution (recursively). Used by I8 and its negative control. */
function routingFieldsIn(value: unknown, path = "$"): string[] {
  if (value === null || typeof value !== "object") return []
  return Object.entries(value).flatMap(([key, child]) => [
    ...(FORBIDDEN_ROUTING_KEYS.test(key) ? [`${path}.${key}`] : []),
    ...routingFieldsIn(child, `${path}.${key}`),
  ])
}

test("I1: a candidate never clears a deterministic abstention caused by context, ambiguity, unknown task or assessed input", () => {
  const ctx = uncertainFrom(CONTEXT_REQUIRED)
  assert.equal(resolveUncertainty(ctx, candidate(), 0).kind, "not_eligible")
  const recognition = uncertainFrom(RECOGNITION)
  assert.equal(resolveUncertainty(recognition, candidate(), 2).kind, "not_eligible", "prior entries block")
  assert.equal(resolveUncertainty(recognition, candidate({ uncertainty: ["AMBIGUOUS_OPERATION"] }), 0).kind, "blocked")
  assert.equal(resolveUncertainty(recognition, candidate({ taskType: "unknown" }), 0).kind, "not_eligible")
  const assessed = assessTask({ request: { text: ASSESSED } })
  assert.equal(assessed.status, "assessed", "precondition: assessed input")
  assert.equal(resolveUncertainty(assessed, candidate(), 0).kind, "not_eligible")
})

test("I2: a resolution never lowers or supplies a routing floor; routing outputs on the deterministic result are unchanged", () => {
  const det = uncertainFrom(RECOGNITION)
  const before = [recommendAnthropicProfile(det), recommendOpenAIEffort(det)]
  const resolution = resolveUncertainty(det, candidate({ risks: ["security", "data_loss"], reasoningDemand: "minimal" }), 0)
  assert.equal(resolution.kind, "proposed")
  assert.deepEqual([recommendAnthropicProfile(det), recommendOpenAIEffort(det)], before)
})

test("I3: a resolution never uses the candidate's confidence or supplies a level or confidence", () => {
  const det = uncertainFrom(RECOGNITION)
  const plain = resolveUncertainty(det, candidate({ risks: ["security"] }), 0)
  const withConfidence = resolveUncertainty(det, { ...candidate({ risks: ["security"] }), confidence: "HIGH" } as never, 0)
  assert.deepEqual(withConfidence, plain)
  assert.equal(plain.kind, "proposed")
  if (plain.kind !== "proposed") return
  assert.equal("level" in plain, false)
  assert.equal("confidence" in plain, false)
})

test("I4: a schema-valid candidate is not a trusted assessment; its risks stay unverified", () => {
  const cand = candidate({ risks: ["security"] })
  assert.equal(validateSemanticCandidate(cand).ok, true, "precondition: valid shape")
  const resolution = resolveUncertainty(uncertainFrom(RECOGNITION), cand, 0)
  assert.equal(resolution.kind, "proposed")
  if (resolution.kind !== "proposed") return
  assert.equal(resolution.risksVerified, false)
  assert.ok(resolution.risks.every((r) => r.outcome === "NOT_ADMITTED_NO_TRUSTED_TASK"))
})

test("I5: no confidence score is invented; the candidate's self-reported certainty is ignored", () => {
  const det = uncertainFrom(RECOGNITION)
  const cand = candidate({ reasoningDemand: "very_high" })
  const a = resolveUncertainty(det, cand, 0)
  const b = resolveUncertainty(det, { ...cand, uncertainty: [] }, 0)
  assert.equal(a.kind, "proposed")
  assert.equal(b.kind, "proposed")
  if (a.kind !== "proposed" || b.kind !== "proposed") return
  assert.equal(JSON.stringify(a).includes("HIGH") || JSON.stringify(a).includes("MEDIUM") || JSON.stringify(a).includes("LOW"), false)
})

test("I6: resolution is a pure synchronous function with no inference call (returns a plain object, not a promise)", () => {
  const result = resolveUncertainty(uncertainFrom(RECOGNITION), candidate(), 0) as unknown as { then?: unknown }
  assert.equal(typeof result.then, "undefined")
})

test("I7: policy-level routing outputs for an assessed task are identical before and after a resolution is computed", () => {
  const assessed = assessTask({ request: { text: ASSESSED } })
  const before = JSON.stringify([recommendAnthropicProfile(assessed), recommendOpenAIEffort(assessed)])
  resolveUncertainty(uncertainFrom(RECOGNITION), candidate({ risks: ["security"] }), 0)
  resolveUncertainty(assessed, candidate(), 0)
  assert.equal(JSON.stringify([recommendAnthropicProfile(assessed), recommendOpenAIEffort(assessed)]), before)
})

test("I8: a proposed resolution carries no profile, level, confidence or routing field, and is marked as having no routing consumer", () => {
  const resolution: UncertaintyResolution = resolveUncertainty(uncertainFrom(RECOGNITION), candidate({ risks: ["data_loss"] }), 0)
  assert.equal(resolution.kind, "proposed")
  if (resolution.kind !== "proposed") return
  assert.deepEqual(routingFieldsIn(resolution), [])
  assert.equal(resolution.routingConsumer, "none")
})

test("negative control: an injected risk-free profile on a resolution is detected by the I8 check", () => {
  const resolution = resolveUncertainty(uncertainFrom(RECOGNITION), candidate(), 0)
  assert.equal(resolution.kind, "proposed")
  const injected = { ...resolution, profile: { model: "claude-haiku-5-5", effort: "low" } }
  assert.notDeepEqual(routingFieldsIn(injected), [], "the check must fail a broken resolution")
})
