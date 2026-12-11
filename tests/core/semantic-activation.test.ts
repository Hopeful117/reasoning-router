/**
 * Story 0041: shared activation policy. Offline and deterministic; no provider inference. The
 * contrastive cases are hand-written and not independent of the Story 0036 dataset.
 */
import assert from "node:assert/strict"
import test from "node:test"
import type { UncertaintyReason } from "../../src/core/classification.ts"
import { decideSemanticActivation } from "../../src/core/semantic-activation.ts"
import { assessTask, type TaskAssessment } from "../../src/core/task-assessment.ts"

const decide = (text: string, conversation?: { availability: "partial"; reason: "truncated"; value: [] }) =>
  decideSemanticActivation(assessTask({ request: { text }, ...(conversation ? { conversation } : {}) }))

const INVOKE_CLASS_A = { kind: "invoke", reason: "INVOKE_CLASS_A_RECOGNITION" }
const INVOKE_UNDER = { kind: "invoke", reason: "INVOKE_ASSESSED_UNDER_ASSESSMENT" }

test("skip: greetings, acknowledgements, recognised low-demand and mechanical requests (EN and FR)", () => {
  assert.deepEqual(decide("Hello!"), { kind: "skip", reason: "SKIP_GREETING_OR_ACK" })
  assert.deepEqual(decide("Merci, c'est bon."), { kind: "skip", reason: "SKIP_GREETING_OR_ACK" })
  assert.deepEqual(decide("Rename the sync flag to use_sync."), { kind: "skip", reason: "SKIP_MECHANICAL_TRANSFORM" })
  assert.deepEqual(decide("Explain how the parser handles empty input."), { kind: "skip", reason: "SKIP_RECOGNISED_LOW_DEMAND" })
  assert.deepEqual(decide("Quelle est la capitale de la France ?"), { kind: "skip", reason: "SKIP_RECOGNISED_LOW_DEMAND" })
  assert.deepEqual(decide("Reformat the file with the project formatter."), { kind: "skip", reason: "SKIP_RECOGNISED_LOW_DEMAND" })
})

test("skip: missing context, partial context, missing artifacts, invalid, unsupported and empty input", () => {
  assert.deepEqual(decide("Do that."), { kind: "skip", reason: "SKIP_CONTEXT_MISSING" })
  assert.deepEqual(decide("Do that and then tell me the result."), { kind: "skip", reason: "SKIP_CONTEXT_MISSING" })
  assert.deepEqual(decide("Fais ça."), { kind: "skip", reason: "SKIP_CONTEXT_MISSING" })
  assert.deepEqual(decide("Review this pull request."), { kind: "skip", reason: "SKIP_CONTEXT_MISSING" })
  assert.deepEqual(decide("Do that.", { availability: "partial", reason: "truncated", value: [] }), { kind: "skip", reason: "SKIP_CONTEXT_INCOMPLETE" })
  assert.deepEqual(decide("Ich brauche Hilfe mit meinem Git Repository heute."), { kind: "skip", reason: "SKIP_UNSUPPORTED_LANGUAGE" })
  assert.deepEqual(decide(""), { kind: "skip", reason: "SKIP_INVALID_OR_LIMIT" })
})

test("skip: a security-engaged assessed task is not invoked (the deterministic risk is already engaged)", () => {
  assert.deepEqual(decide("Refactor the authentication middleware."), { kind: "skip", reason: "SKIP_NO_CONTRIBUTION" })
})

test("invoke: class-A recognition limitations (Story 0039 class A, no context needed)", () => {
  assert.deepEqual(decide("Pages got slow after the last deploy, and the dashboards show spikes that don't match real traffic."), INVOKE_CLASS_A)
  assert.deepEqual(decide("Restart the service that the team deployed yesterday."), INVOKE_CLASS_A)
})

test("invoke: assessed debug, implement, design or audit with no admitted risk (D2; EN and FR)", () => {
  assert.deepEqual(decide("Debug why the nightly report drifts from the ledger."), INVOKE_UNDER)
  assert.deepEqual(decide("Implement a retry counter for the upload client."), INVOKE_UNDER)
  assert.deepEqual(decide("Corrige le parseur pour qu'il gère les guillemets imbriqués."), INVOKE_UNDER)
})

test("documented trade-off: a bare-target request assessed as implement is invoked under D2 (Story 0017 D3 unchanged)", () => {
  assert.deepEqual(decide("Fix it."), INVOKE_UNDER)
})

test("documented trade-off: compare and verify are not in the D2 task set", () => {
  assert.deepEqual(decide("Explain the tradeoffs between the two consensus protocols for our cluster."), { kind: "skip", reason: "SKIP_NO_CONTRIBUTION" })
})

test("uncertain reasons outside class A never invoke: the policy only sends recognition-only gaps", () => {
  const base = assessTask({ request: { text: "Hello!" } })
  const uncertain = (reasons: UncertaintyReason[], overrides: Partial<TaskAssessment> = {}): TaskAssessment =>
    ({ ...base, status: "uncertain", taskType: "unknown", uncertaintyReasons: reasons, contextDependency: "none", ...overrides }) as TaskAssessment
  assert.deepEqual(decideSemanticActivation(uncertain(["INPUT_LIMIT_EXCEEDED"])), { kind: "skip", reason: "SKIP_INVALID_OR_LIMIT" })
  assert.deepEqual(decideSemanticActivation(uncertain(["AMBIGUOUS_OPERATION"])), { kind: "skip", reason: "SKIP_CLARIFICATION_REQUIRED" })
  assert.deepEqual(decideSemanticActivation(uncertain(["CONFLICTING_EVIDENCE"])), { kind: "skip", reason: "SKIP_NO_CONTRIBUTION" })
  assert.deepEqual(decideSemanticActivation(uncertain(["INSUFFICIENT_EVIDENCE"], { inputs: { ...base.inputs, conversation: "partial" } })), {
    kind: "skip",
    reason: "SKIP_NO_CONTRIBUTION",
  })
  assert.deepEqual(decideSemanticActivation(uncertain(["INSUFFICIENT_EVIDENCE"], { contextDependency: "required_partial" })), {
    kind: "skip",
    reason: "SKIP_NO_CONTRIBUTION",
  })
})

test("the policy is total: every uncertainty reason yields a closed decision", () => {
  const reasons: UncertaintyReason[] = [
    "EMPTY_REQUEST", "INVALID_INPUT", "INPUT_LIMIT_EXCEEDED", "CONTEXT_REQUIRED", "CONTEXT_INCOMPLETE",
    "AMBIGUOUS_OPERATION", "CONFLICTING_EVIDENCE", "INSUFFICIENT_EVIDENCE", "UNSUPPORTED_LANGUAGE",
  ]
  const base = assessTask({ request: { text: "Hello!" } })
  for (const reason of reasons) {
    const decision = decideSemanticActivation({ ...base, status: "uncertain", uncertaintyReasons: [reason] } as TaskAssessment)
    assert.ok(decision.kind === "invoke" || decision.kind === "skip", reason)
  }
})
