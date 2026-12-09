import assert from "node:assert/strict"
import test from "node:test"
import { TurnCorrelator } from "../src/adapters/claude-desktop/turn-correlation.ts"
import type { ReasoningMode } from "../src/core/mode-policy.ts"

// Story 0021: a COMPLEX task whose high reasoning demand keeps a `high` target effort.
const COMPLEX = "Implement offline sync for the payment module; decide how to resolve conflicting edits between devices."
const TRIVIAL = "hi"
const MODEL = "claude-opus-5-5"

async function eligibleTurn(text: string, mode: ReasoningMode = "auto", turnId = "t1") {
  const correlator = new TurnCorrelator()
  const settle = await correlator.admit({
    text,
    originKind: "composer",
    isMeta: undefined,
    command: undefined,
    turnId: undefined,
    hasAttachments: false,
    mode,
    now: 1_000,
  })
  settle("entered")
  const summary = await correlator.startTurn({ turnId, agentId: undefined, text, mode, now: 1_010 })
  return { correlator, summary }
}

const step = (correlator: TurnCorrelator, overrides: Record<string, unknown> = {}) =>
  correlator.step({ turnId: "t1", agentId: undefined, model: MODEL, effort: "medium", mode: "auto", ...overrides } as never)

test("AUTO requests the same target effort on every eligible step of the turn, never a model", async () => {
  const { correlator, summary } = await eligibleTurn(COMPLEX)
  assert.equal(summary?.targetEffort, "high")
  for (let index = 0; index < 3; index += 1) {
    const decision = step(correlator)
    assert.deepEqual(decision, { kind: "override", effort: "high" })
    assert.equal("model" in decision, false)
  }
  const done = correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })
  assert.equal(done?.stepsSeen, 3)
  assert.equal(done?.stepsOverridden, 3)
  assert.equal(done?.lastStep, "OVERRIDE_REQUESTED")
})

test("AUTO can lower effort (direction a) and preserves when already matching", async () => {
  const lower = await eligibleTurn(TRIVIAL)
  assert.deepEqual(step(lower.correlator, { effort: "high" }), { kind: "override", effort: "low" })
  const matching = await eligibleTurn(TRIVIAL)
  assert.deepEqual(step(matching.correlator, { effort: "low" }), { kind: "pass" })
  assert.equal(matching.correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })?.lastStep, "ALREADY_MATCHING")
})

test("ADVISOR never requests an override", async () => {
  const { correlator, summary } = await eligibleTurn(COMPLEX, "advisor")
  assert.equal(summary?.targetEffort, "high")
  assert.deepEqual(step(correlator, { mode: "advisor" }), { kind: "pass" })
  assert.deepEqual(step(correlator, { mode: "auto" }), { kind: "pass" }, "entering AUTO mid-turn does not affect this turn")
  const done = correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })
  assert.equal(done?.stepsOverridden, 0)
})

test("the decision pinned at the first step completes the turn; the mode is not re-read per step (D6)", async () => {
  const { correlator } = await eligibleTurn(COMPLEX)
  for (let index = 0; index < 3; index += 1) assert.deepEqual(step(correlator), { kind: "override", effort: "high" })
  assert.equal(correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })?.stepsOverridden, 3)
})

test("an unsupported native model preserves the turn; a later native model change stops overriding for good", async () => {
  const unsupported = await eligibleTurn(COMPLEX)
  assert.deepEqual(step(unsupported.correlator, { model: "claude-opus-5" }), { kind: "pass" })
  assert.deepEqual(step(unsupported.correlator, { model: MODEL }), { kind: "pass" }, "the preserve decision is pinned")
  assert.equal(unsupported.correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })?.lastStep, "NATIVE_MODEL_UNSUPPORTED")

  const { correlator } = await eligibleTurn(COMPLEX)
  assert.equal(step(correlator).kind, "override")
  assert.deepEqual(step(correlator, { model: "claude-sonnet-5-5" }), { kind: "pass" })
  assert.deepEqual(step(correlator, { model: MODEL }), { kind: "pass" }, "model change is sticky for the turn")
  assert.equal(correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })?.lastStep, "MODEL_CHANGED")
})

test("unknown, numeric, and max native effort are preserved", async () => {
  for (const [effort, reason] of [
    [undefined, "NATIVE_EFFORT_UNKNOWN"],
    [2, "NATIVE_EFFORT_UNKNOWN"],
    ["none", "NATIVE_EFFORT_UNKNOWN"],
    ["max", "EXPLICIT_MAX"],
  ] as const) {
    const { correlator } = await eligibleTurn(COMPLEX)
    assert.deepEqual(step(correlator, { effort }), { kind: "pass" })
    assert.equal(correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })?.lastStep, reason)
  }
})

test("subagent steps, unknown turns, and ineligible or abstaining turns pass unchanged", async () => {
  const { correlator } = await eligibleTurn(COMPLEX)
  assert.deepEqual(step(correlator, { agentId: "agent-1" }), { kind: "pass" })
  assert.deepEqual(step(correlator, { turnId: "other" }), { kind: "pass" })
  assert.deepEqual(step(correlator, { turnId: undefined }), { kind: "pass" })

  const uncertain = await eligibleTurn("do it")
  assert.deepEqual(step(uncertain.correlator), { kind: "pass" })

  const ineligible = new TurnCorrelator()
  await ineligible.startTurn({ turnId: "t1", agentId: undefined, text: COMPLEX, mode: "auto", now: 1_010 })
  assert.deepEqual(step(ineligible), { kind: "pass" })
})
