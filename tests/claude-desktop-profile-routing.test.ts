import assert from "node:assert/strict"
import test from "node:test"
import { TurnCorrelator, type RoutingConfig } from "../src/adapters/claude-desktop/turn-correlation.ts"
import type { ReasoningMode } from "../src/core/mode-policy.ts"

const TRIVIAL = "hi"
// Story 0021: a COMPLEX task whose high reasoning demand keeps a `high` target effort.
const COMPLEX = "Implement offline sync for the payment module; decide how to resolve conflicting edits between devices."
const OPUS = "claude-opus-5-5"
const HAIKU = "claude-haiku-5-5"
const ALL: RoutingConfig = { enabledTargets: new Set([HAIKU, "claude-sonnet-5-5", OPUS]), contextLimit: 100_000 }

let clock = 1_000

/** Correlates one turn the Desktop way (queued admission, then turn.start). */
async function turn(correlator: TurnCorrelator, text: string, turnId: string, mode: ReasoningMode = "auto") {
  const now = (clock += 1_000)
  const settle = await correlator.admit({ text, originKind: "sdk", isMeta: undefined, command: undefined, turnId: undefined, hasAttachments: false, mode, now })
  settle("entered")
  return correlator.startTurn({ turnId, agentId: undefined, text, mode, now: now + 10 })
}

const usage = (model: string, extra: Record<string, number> = {}) => ({
  model,
  input_tokens: 10,
  output_tokens: 5,
  cache_read_input_tokens: 0,
  cache_creation_input_tokens: 0,
  ...extra,
})

/** A correlator whose context estimate is known (one earlier main-loop step observed). */
function warmed(config: RoutingConfig = ALL, contextTokens = 20_000) {
  const correlator = new TurnCorrelator(config)
  correlator.observe({ turnId: "earlier", agentId: undefined, usage: usage(OPUS, { cache_read_input_tokens: contextTokens }) })
  return correlator
}

const step = (correlator: TurnCorrelator, turnId: string, overrides: Record<string, unknown> = {}) =>
  correlator.step({ turnId, agentId: undefined, model: OPUS, effort: "medium", ...overrides })

test("AUTO pins the full profile at the first step and reapplies model and effort on every main-loop step", async () => {
  const correlator = warmed()
  const summary = await turn(correlator, TRIVIAL, "t1")
  assert.equal(summary?.recommendedModel, HAIKU)
  assert.equal(summary?.recommendedEffort, "low")
  for (let index = 0; index < 3; index += 1) {
    assert.deepEqual(step(correlator, "t1"), { kind: "override", model: HAIKU, effort: "low" })
    correlator.observe({ turnId: "t1", agentId: undefined, usage: usage(HAIKU) })
  }
  assert.deepEqual(correlator.step({ turnId: "t1", agentId: "sub", model: OPUS, effort: "medium" }), { kind: "pass" }, "subagents untouched")
  const done = correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })
  assert.equal(done?.decision, "PROFILE")
  assert.equal(done?.requestedModel, HAIKU)
  assert.equal(done?.nativeModel, OPUS)
  assert.equal(done?.nativeEffort, "medium")
  assert.equal(done?.stepsOverridden, 3)
  assert.equal(done?.answeringModel, HAIKU)
  assert.equal(done?.session?.modelSwitchTurns, 1)
  assert.equal(JSON.stringify(done).includes(TRIVIAL), false)
})

test("ADVISOR records what AUTO would do and never overrides", async () => {
  const correlator = warmed()
  await turn(correlator, TRIVIAL, "a1", "advisor")
  assert.deepEqual(step(correlator, "a1"), { kind: "pass" })
  assert.deepEqual(step(correlator, "a1"), { kind: "pass" })
  const done = correlator.complete({ turnId: "a1", agentId: undefined, reason: "answer" })
  assert.equal(done?.decision, "PROFILE")
  assert.equal(done?.stepsOverridden, 0)
  assert.equal(done?.session?.modelSwitchTurns, 0)
})

test("with no target enabled, AUTO behaves like 0.1.3: effort only on native Opus 5.5", async () => {
  const correlator = warmed({ enabledTargets: new Set(), contextLimit: 100_000 })
  await turn(correlator, TRIVIAL, "t1")
  assert.deepEqual(step(correlator, "t1"), { kind: "override", effort: "low" })
  const done = correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })
  assert.equal(done?.decision, "EFFORT_ONLY")
  assert.equal(done?.blocked, "TARGET_NOT_ENABLED")
  assert.equal(done?.session?.effortOnlyTurns, 1)
})

test("unknown context (first turn after start or reload) and context above the limit block the model change", async () => {
  const fresh = new TurnCorrelator(ALL)
  await turn(fresh, TRIVIAL, "t1")
  assert.deepEqual(step(fresh, "t1"), { kind: "override", effort: "low" })
  assert.equal(fresh.complete({ turnId: "t1", agentId: undefined, reason: "answer" })?.blocked, "CONTEXT_UNKNOWN")

  const large = warmed(ALL, 150_000)
  await turn(large, TRIVIAL, "t2")
  assert.deepEqual(step(large, "t2"), { kind: "override", effort: "low" })
  const done = large.complete({ turnId: "t2", agentId: undefined, reason: "answer" })
  assert.equal(done?.blocked, "CONTEXT_ABOVE_LIMIT")
  assert.equal(done?.contextEstimateAtDecision, 150_015)
})

test("a native Sonnet session with the switch blocked is effort only (Sonnet 5.5 qualified, owner decision 2026-12-10)", async () => {
  const correlator = new TurnCorrelator(ALL)
  await turn(correlator, TRIVIAL, "t1")
  assert.deepEqual(step(correlator, "t1", { model: "claude-sonnet-5-5" }), { kind: "override", effort: "low" })
  const done = correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })
  assert.equal(done?.decision, "EFFORT_ONLY")
})

test("an answering model other than the requested one stops the turn and latches the target for the session", async () => {
  const correlator = warmed()
  await turn(correlator, TRIVIAL, "t1")
  assert.equal(step(correlator, "t1").kind, "override")
  // The engine substituted the session model (as an `availableModels` restriction does).
  correlator.observe({ turnId: "t1", agentId: undefined, usage: usage(OPUS) })
  assert.deepEqual(step(correlator, "t1"), { kind: "pass" })
  const done = correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })
  assert.equal(done?.lastStep, "FALLBACK_OBSERVED")
  assert.deepEqual(done?.session?.unavailableTargets, [HAIKU])

  await turn(correlator, TRIVIAL, "t2")
  assert.deepEqual(step(correlator, "t2"), { kind: "override", effort: "low" }, "next turn is effort-only, not model-routed")
  assert.equal(correlator.complete({ turnId: "t2", agentId: undefined, reason: "answer" })?.blocked, "TARGET_UNAVAILABLE")
})

test("an effort-only turn answered by another model stops but latches nothing", async () => {
  const correlator = warmed({ enabledTargets: new Set(), contextLimit: 100_000 })
  await turn(correlator, TRIVIAL, "t1")
  assert.equal(step(correlator, "t1").kind, "override")
  correlator.observe({ turnId: "t1", agentId: undefined, usage: usage(HAIKU) })
  const done = correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })
  assert.equal(done?.lastStep, "FALLBACK_OBSERVED")
  assert.deepEqual(done?.session?.unavailableTargets, [])
})

test("a native model change mid-turn stops overriding for the rest of the turn", async () => {
  const correlator = warmed()
  await turn(correlator, TRIVIAL, "t1")
  assert.equal(step(correlator, "t1").kind, "override")
  assert.deepEqual(step(correlator, "t1", { model: "claude-sonnet-5-5" }), { kind: "pass" })
  assert.deepEqual(step(correlator, "t1"), { kind: "pass" })
  assert.equal(correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })?.lastStep, "MODEL_CHANGED")
})

test("a routed turn ending in error or refusal latches the target for the session; an interruption does not", async () => {
  for (const reason of ["error", "refusal"] as const) {
    const correlator = warmed()
    await turn(correlator, TRIVIAL, "t1")
    step(correlator, "t1")
    assert.deepEqual(correlator.complete({ turnId: "t1", agentId: undefined, reason })?.session?.unavailableTargets, [HAIKU])
    correlator.observe({ turnId: "x", agentId: undefined, usage: usage(OPUS) })
    await turn(correlator, TRIVIAL, "t2")
    assert.deepEqual(step(correlator, "t2"), { kind: "override", effort: "low" })
    assert.equal(correlator.complete({ turnId: "t2", agentId: undefined, reason: "answer" })?.blocked, "TARGET_UNAVAILABLE")
    correlator.reset()
    correlator.observe({ turnId: "x", agentId: undefined, usage: usage(OPUS) })
    await turn(correlator, TRIVIAL, "t3")
    assert.deepEqual(step(correlator, "t3").kind, "override")
    assert.equal(correlator.complete({ turnId: "t3", agentId: undefined, reason: "answer" })?.decision, "PROFILE", "reset clears the latch")
  }
  const interrupted = warmed()
  await turn(interrupted, TRIVIAL, "t1")
  step(interrupted, "t1")
  assert.deepEqual(interrupted.complete({ turnId: "t1", agentId: undefined, reason: "aborted" })?.session?.unavailableTargets, [])
})

test("server-side tool use on a main-loop step blocks model changes for the session", async () => {
  const correlator = warmed()
  correlator.observe({ turnId: "earlier", agentId: undefined, usage: usage(OPUS), serverToolUses: [{ id: "s", name: "advisor" }] })
  await turn(correlator, TRIVIAL, "t1")
  assert.deepEqual(step(correlator, "t1"), { kind: "override", effort: "low" })
  assert.equal(correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })?.blocked, "SERVER_TOOL_SEEN")
})

test("subagent usage never feeds the context estimate; reset makes it unknown again", async () => {
  const correlator = new TurnCorrelator(ALL)
  correlator.observe({ turnId: "sub", agentId: "agent-1", usage: usage(HAIKU) })
  await turn(correlator, TRIVIAL, "t1")
  step(correlator, "t1")
  assert.equal(correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })?.blocked, "CONTEXT_UNKNOWN")
})

test("native max and unknown effort at a later step stop overriding for the rest of the turn", async () => {
  for (const [effort, reason] of [["max", "EXPLICIT_MAX"], [undefined, "NATIVE_EFFORT_UNKNOWN"]] as const) {
    const correlator = warmed()
    await turn(correlator, COMPLEX, "t1")
    assert.equal(step(correlator, "t1").kind, "override")
    assert.deepEqual(step(correlator, "t1", { effort }), { kind: "pass" })
    assert.deepEqual(step(correlator, "t1"), { kind: "pass" })
    assert.equal(correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })?.lastStep, reason)
  }
})

test("Story 0046: the displayed recommendation names the version the decision uses", async () => {
  const SONNET_56 = "claude-sonnet-5-6"
  const OPUS_56 = "claude-opus-5-6"
  const config: RoutingConfig = { enabledTargets: new Set(["claude-sonnet-5-5", SONNET_56]), contextLimit: 100_000 }
  const correlator = warmed(config)
  assert.equal((await turn(correlator, COMPLEX, "t1"))?.recommendedModel, SONNET_56)
  assert.deepEqual(step(correlator, "t1", { model: OPUS_56 }), { kind: "override", model: SONNET_56, effort: "high" })
  const routed = correlator.complete({ turnId: "t1", agentId: undefined, reason: "error" })
  assert.equal(routed?.recommendedModel, SONNET_56)
  assert.equal(routed?.nativeModel, OPUS_56)
  assert.deepEqual(routed?.session?.unavailableTargets, [SONNET_56], "only the failed version is latched")

  assert.equal((await turn(correlator, COMPLEX, "t2"))?.recommendedModel, "claude-sonnet-5-5")
  assert.deepEqual(step(correlator, "t2", { model: OPUS_56 }), { kind: "override", model: "claude-sonnet-5-5", effort: "high" })
  correlator.complete({ turnId: "t2", agentId: undefined, reason: "answer" })

  const native = warmed({ enabledTargets: new Set([SONNET_56]), contextLimit: 100_000 })
  assert.equal((await turn(native, COMPLEX, "t3"))?.recommendedModel, SONNET_56)
  assert.deepEqual(step(native, "t3", { model: "claude-sonnet-5-5" }), { kind: "override", effort: "high" })
  assert.equal(native.complete({ turnId: "t3", agentId: undefined, reason: "answer" })?.recommendedModel, "claude-sonnet-5-5", "a native Sonnet 5.5 is kept")
})
