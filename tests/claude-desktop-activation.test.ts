import assert from "node:assert/strict"
import test from "node:test"
import { SEMANTIC_INVOCATION_LIMIT, SemanticShadow, describeSemanticState, describeSemanticTurn, type CompleteArgs, type CompleteCall } from "../src/adapters/claude-desktop/semantic-shadow.ts"
import { assessTask } from "../src/core/task-assessment.ts"

const CANDIDATE = JSON.stringify({ taskType: "debug", reasoningDemand: "high", scope: "single", risks: [], uncertainty: [] })
const answered = { isAnswered: true, text: CANDIDATE }

function recordingComplete(): { call: CompleteCall; calls: CompleteArgs[] } {
  const calls: CompleteArgs[] = []
  const call: CompleteCall = (args) => {
    calls.push(args)
    return Promise.resolve(answered)
  }
  return { call, calls }
}

const turn = (turnId: string, text: string) => ({ turnId, text, messages: undefined, assessment: assessTask({ request: { text } }) })

test("Story 0041: a policy skip makes no call, consumes no invocation, and is counted by reason", async () => {
  const shadow = new SemanticShadow()
  const { call, calls } = recordingComplete()
  const summary = await shadow.run(turn("greet", "Hello!"), call)
  assert.equal(summary.outcome, "skipped_policy")
  assert.equal(summary.policyReason, "SKIP_GREETING_OR_ACK")
  assert.equal(calls.length, 0, "no auxiliary request for a skipped turn")
  assert.equal(shadow.state.invocations, 0)
  assert.equal(shadow.state.breakerOpen, false)
  assert.equal(shadow.state.policySkips.get("SKIP_GREETING_OR_ACK"), 1)
  assert.equal(shadow.state.counts.get("skipped_policy"), 1)
})

test("Story 0041: many policy skips never exhaust the invocation limit or open the breaker", async () => {
  const shadow = new SemanticShadow()
  const { call, calls } = recordingComplete()
  for (let i = 0; i < SEMANTIC_INVOCATION_LIMIT + 5; i += 1) await shadow.run(turn(`greet-${i}`, "Hello!"), call)
  assert.equal(calls.length, 0)
  const result = await shadow.run(turn("debug", "Debug why the nightly report drifts from the ledger."), call)
  assert.equal(result.outcome, "candidate", "an invocable turn still runs after policy skips")
  assert.equal(calls.length, 1)
  assert.equal(shadow.state.invocations, 1)
})

test("Story 0041: a skipped turn still consumes its turn identity (duplicate turns remain single)", async () => {
  const shadow = new SemanticShadow()
  const { call, calls } = recordingComplete()
  await shadow.run(turn("same", "Hello!"), call)
  const second = await shadow.run(turn("same", "Debug why the nightly report drifts from the ledger."), call)
  assert.equal(second.outcome, "skipped_duplicate_turn")
  assert.equal(calls.length, 0)
})

test("Story 0041: the status line names the policy skips with finite codes and no request text", async () => {
  const shadow = new SemanticShadow()
  const { call } = recordingComplete()
  await shadow.run(turn("greet", "Hello!"), call)
  const line = describeSemanticState("shadow", shadow)
  assert.ok(line.includes("Policy skips (no call made): SKIP_GREETING_OR_ACK 1."))
  assert.ok(!line.includes("Hello"), "no request text")
  const turnLine = describeSemanticTurn({ outcome: "skipped_policy", policyReason: "SKIP_GREETING_OR_ACK" })
  assert.equal(turnLine, "Latest turn semantic SHADOW: skipped_policy (SKIP_GREETING_OR_ACK) (not compared).")
})
