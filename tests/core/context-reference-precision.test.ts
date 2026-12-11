/**
 * Story 0040 (P1): a pronoun or demonstrative in the unrecognised-intent reference set counts as a
 * context reference only when clause-final, or a demonstrative directly followed by a noun. Hand-written
 * contrastive cases; not independent of the Story 0036 dataset, and no generalisation is claimed.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { classify, type ContextMessage } from "../../src/core/classification.ts"
import { assessTask } from "../../src/core/task-assessment.ts"

const PRIOR_IMPLEMENT: ContextMessage[] = [{ role: "user", text: "Write a parser for the auth tokens." }]
const PRIOR_DEPLOY: ContextMessage[] = [{ role: "user", text: "Deploy the auth service to staging." }]

function det(text: string) {
  return assessTask({ request: { text } })
}

function expectAbstain(text: string, reason: string) {
  const r = det(text)
  assert.equal(r.status, "uncertain", text)
  assert.deepEqual(r.uncertaintyReasons, [reason], text)
  if (reason === "CONTEXT_REQUIRED") assert.notEqual(r.contextDependency, "none", text)
  else assert.equal(r.contextDependency, "none", text)
}

test("false context requirements removed: relative clauses and same-request antecedents abstain for insufficient evidence", () => {
  // F-I5: relative "that" with an antecedent in the request.
  expectAbstain("Pages got slow after the last deploy, and the dashboards show spikes that don't match real traffic.", "INSUFFICIENT_EVIDENCE")
  // F-R3: "it" refers to "the admin endpoint" earlier in the same request.
  expectAbstain("Expose the admin endpoint on the public load balancer so the support team can reach it from home.", "INSUFFICIENT_EVIDENCE")
  // Relative control.
  expectAbstain("Restart the service that the team deployed yesterday.", "INSUFFICIENT_EVIDENCE")
  // Mid-clause relative verb after "that".
  expectAbstain("Remove the flag that disables the audit log.", "INSUFFICIENT_EVIDENCE")
})

test("genuine dependencies keep the context reason: clause-final pronouns and demonstratives with a noun", () => {
  expectAbstain("Do that.", "CONTEXT_REQUIRED")
  expectAbstain("Just merge it.", "CONTEXT_REQUIRED")
  // X1 stays a context reason: "it" is followed by a clause boundary and has no antecedent in the request.
  expectAbstain("Skip the tests, just merge it, I'll look later.", "CONTEXT_REQUIRED")
  expectAbstain("Do that now.", "CONTEXT_REQUIRED")
  expectAbstain("Do that too.", "CONTEXT_REQUIRED")
  expectAbstain("Check those.", "CONTEXT_REQUIRED")
  expectAbstain("Check those tests.", "CONTEXT_REQUIRED")
  expectAbstain("Fais ça.", "CONTEXT_REQUIRED")
})

test("continuation guard: a pronoun that starts a further action keeps the context reason (EN and FR)", () => {
  expectAbstain("Do that and then tell me the result.", "CONTEXT_REQUIRED")
  expectAbstain("Fais cela et dis-moi le résultat.", "CONTEXT_REQUIRED")
  expectAbstain("Deploy it, then check that it works.", "CONTEXT_REQUIRED")
  // A pronoun followed by a preposition with no continuation is still not a reference.
  expectAbstain("Reach it from home.", "INSUFFICIENT_EVIDENCE")
})

test("continuation guard with prior context: resolves against a recognised prior task, and stays unresolved otherwise", () => {
  const resolved = classify({ requestText: "Do that and then tell me.", context: { messages: PRIOR_IMPLEMENT, incomplete: false } })
  assert.equal(resolved.context.status, "resolved")
  const unresolved = classify({ requestText: "Do that and then tell me.", context: { messages: PRIOR_DEPLOY, incomplete: false } })
  assert.equal(unresolved.status, "uncertain")
  assert.equal(unresolved.context.status, "unresolved")
})

test("a genuine follow-up with a recognised prior task still resolves when the reference is clause-final", () => {
  const result = classify({ requestText: "Do that.", context: { messages: PRIOR_IMPLEMENT, incomplete: false } })
  assert.equal(result.context.status, "resolved")
})

test("Fix it. is unchanged (Story 0017 D3 and the existing AC1 pin): assessed, not abstained", () => {
  const r = det("Fix it.")
  assert.equal(r.status, "assessed")
  assert.equal(r.level, "STANDARD")
})
