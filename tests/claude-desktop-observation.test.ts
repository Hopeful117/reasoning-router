import assert from "node:assert/strict"
import test from "node:test"
import { describeObserved, describeSessionObservation, describeSummary, statusText } from "../src/adapters/claude-desktop/mode-commands.ts"
import { bandDetail } from "../src/adapters/claude-desktop/band.ts"
import { renderPane } from "../src/adapters/claude-desktop/panel.ts"
import { TurnCorrelator, type RoutingConfig } from "../src/adapters/claude-desktop/turn-correlation.ts"
import type { ReasoningMode } from "../src/core/mode-policy.ts"
import { emptySessionStats } from "../src/core/routing-observation.ts"

// Story 0023: opt-in observation. Routing decisions must not depend on it.
const COMPLEX = "Implement offline sync for the payment module; decide how to resolve conflicting edits between devices."
const OPUS = "claude-opus-5-5"
const HAIKU = "claude-haiku-5-5"
const ALL: RoutingConfig = { enabledTargets: new Set([HAIKU, "claude-sonnet-5-5", OPUS]), contextLimit: 100_000 }
let clock = 1_000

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

function warmed(config: RoutingConfig = ALL): TurnCorrelator {
  const correlator = new TurnCorrelator(config)
  correlator.observe({ turnId: "earlier", agentId: undefined, usage: usage(OPUS, { cache_read_input_tokens: 20_000 }) })
  return correlator
}

const step = (correlator: TurnCorrelator, turnId: string, index: number, model = OPUS, effort = "medium") =>
  correlator.step({ turnId, agentId: undefined, model, effort, index } as never)

test("observation is off by default and records nothing", async () => {
  const correlator = warmed()
  assert.equal(correlator.observing, false)
  await turn(correlator, COMPLEX, "t1")
  step(correlator, "t1", 0)
  correlator.observe({ turnId: "t1", agentId: undefined, usage: usage(OPUS) })
  correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })
  assert.equal(correlator.observation, undefined)
})

test("a routed AUTO turn is observed: requested, answered, and completed are separate facts", async () => {
  const correlator = warmed()
  correlator.setObserving(true)
  await turn(correlator, COMPLEX, "t1")
  const decision = step(correlator, "t1", 0)
  assert.equal(decision.kind, "override")
  const requested = decision.kind === "override" && decision.model !== undefined ? decision.model : OPUS
  correlator.observe({ turnId: "t1", agentId: undefined, index: 0, usage: usage(requested, { cache_creation_input_tokens: 300 }) })
  const summary = correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })
  const stats = correlator.observation
  assert.ok(stats !== undefined && summary !== undefined)
  assert.equal(stats.turnsObserved, 1)
  assert.equal(stats.turnsApplied, 1)
  assert.equal(stats.completions.answered, 1)
  assert.equal(stats.usage.cacheCreation, 300)
  assert.equal(stats.turnsFallback, 0)
  // Equivalence with the Story 0014 session counters for the same turns.
  assert.equal(stats.turnsModelChange, summary.session?.modelSwitchTurns)
  assert.equal(stats.turnsEffortOnly, summary.session?.effortOnlyTurns)
  assert.equal(stats.modelChangeCacheCreation, summary.session?.cacheCreationOnSwitchTurns)
})

test("a duplicate step index is counted once and reported as a diagnostic", async () => {
  const correlator = warmed()
  correlator.setObserving(true)
  await turn(correlator, COMPLEX, "t1")
  step(correlator, "t1", 0)
  correlator.observe({ turnId: "t1", agentId: undefined, index: 0, usage: usage(OPUS) })
  correlator.observe({ turnId: "t1", agentId: undefined, index: 0, usage: usage(OPUS) })
  correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })
  assert.equal(correlator.observation?.usage.input, 10)
  assert.equal(correlator.observation?.duplicateSteps, 1)
})

test("a turn without reported usage is unavailable, not zero", async () => {
  const correlator = warmed()
  correlator.setObserving(true)
  await turn(correlator, COMPLEX, "t1")
  step(correlator, "t1", 0)
  correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })
  assert.equal(correlator.observation?.turnsWithoutUsage, 1)
  assert.equal(correlator.observation?.usage.input, 0)
})

test("an aborted turn is an interruption; a turn that never completes is unknown, never an interruption", async () => {
  const correlator = warmed()
  correlator.setObserving(true)
  await turn(correlator, COMPLEX, "t1")
  correlator.complete({ turnId: "t1", agentId: undefined, reason: "aborted" })
  await turn(correlator, COMPLEX, "t2")
  assert.equal(correlator.observation?.completions.aborted, 1)
  assert.equal(correlator.observation?.completions.unknown, 0)
  // t2 has no completion; the next main-loop turn replaces it and counts it as unknown.
  await turn(correlator, COMPLEX, "t3")
  assert.equal(correlator.observation?.completions.unknown, 1)
  assert.equal(correlator.observation?.turnsObserved, 2, "t1 and t2 are folded; t3 is still open")
})

test("MANUAL turns are never observed; ADVISOR turns are observed without an applied decision", async () => {
  const correlator = warmed()
  correlator.setObserving(true)
  await turn(correlator, COMPLEX, "m1", "manual")
  assert.equal(correlator.observation?.turnsObserved, 0)
  await turn(correlator, COMPLEX, "a1", "advisor")
  assert.equal(step(correlator, "a1", 0).kind, "pass")
  correlator.complete({ turnId: "a1", agentId: undefined, reason: "answer" })
  assert.equal(correlator.observation?.turnsObserved, 1)
  assert.equal(correlator.observation?.turnsApplied, 0)
})

test("an answering model other than the requested one is counted as a fallback", async () => {
  const correlator = warmed()
  correlator.setObserving(true)
  await turn(correlator, COMPLEX, "t1")
  const decision = step(correlator, "t1", 0)
  const requested = decision.kind === "override" && decision.model !== undefined ? decision.model : OPUS
  const other = requested === HAIKU ? OPUS : HAIKU
  correlator.observe({ turnId: "t1", agentId: undefined, index: 0, usage: usage(other) })
  correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })
  assert.equal(correlator.observation?.turnsFallback, 1, "an answer from another model is a fallback for profile and effort-only alike")
})

test("turning observation off clears the counters; a session reset restarts at off", async () => {
  const correlator = warmed()
  correlator.setObserving(true)
  await turn(correlator, COMPLEX, "t1")
  correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })
  assert.equal(correlator.observation?.turnsObserved, 1)
  correlator.setObserving(false)
  assert.equal(correlator.observation, undefined)
  correlator.setObserving(true)
  correlator.reset()
  assert.equal(correlator.observing, false)
})

test("the display labels recommended, requested, and observed separately, and claims no success", async () => {
  const correlator = warmed()
  correlator.setObserving(true)
  const summary = await turn(correlator, COMPLEX, "t1")
  assert.ok(summary !== undefined)
  const line = describeSummary(summary, true)
  assert.match(line, /recommends/)
  assert.match(line, /observed: /)
  assert.equal(describeSummary(summary), describeSummary(summary, false), "unchanged text when observation is off")
  assert.equal(/saved|savings|success|quality/i.test(describeObserved({ ...summary, ended: "answer" })), false)
  // Story 0025: the band carries only the requested profile; observed facts are shown in the pane.
  assert.doesNotMatch(bandDetail({ mode: "auto", summary, probe: null, isProbeArmed: false }), /observed: /)
  const pane = renderPane(
    (type, props, ...children) => ({ type, props, children }),
    { Box: "Box", Text: "Text", Button: "Button" },
    { mode: "auto", summary, config: ALL, observing: true },
  )
  assert.match(JSON.stringify(pane), /observed: /)
})

test("the status block shows every count with its denominator and no savings figure", () => {
  const text = describeSessionObservation({
    ...emptySessionStats(),
    turnsObserved: 4,
    turnsCorrelated: 3,
    turnsEligible: 3,
    turnsApplied: 2,
    turnsModelChange: 1,
    turnsEffortOnly: 1,
    turnsFallback: 0,
    completions: { answered: 3, aborted: 0, errored: 0, refused: 0, unknown: 1 },
    usage: { input: 10, output: 5, cacheRead: 90, cacheCreation: 10 },
    modelChangeCacheCreation: 10,
    turnsWithoutUsage: 1,
    turnsPartialUsage: 0,
    turnsWithoutAnsweringModel: 0,
    duplicateSteps: 0,
  })
  assert.match(text, /correlated 3 of 4/)
  assert.match(text, /unknown 1/)
  assert.match(text, /cache read share 82%/)
  assert.doesNotMatch(text, /sav|success|quality/i)
  const status = statusText("auto", null, null, undefined, {
    ...emptySessionStats(),
    turnsObserved: 0,
    turnsCorrelated: 0,
    turnsEligible: 0,
    turnsApplied: 0,
    turnsModelChange: 0,
    turnsEffortOnly: 0,
    turnsFallback: 0,
    completions: { answered: 0, aborted: 0, errored: 0, refused: 0, unknown: 0 },
    usage: { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 },
    modelChangeCacheCreation: 0,
    turnsWithoutUsage: 0,
    turnsPartialUsage: 0,
    turnsWithoutAnsweringModel: 0,
    duplicateSteps: 0,
  })
  assert.match(status, /Turn completion is not task success/)
  assert.match(status, /cache read share not reported/)
})

// Story 0024 Increment 1: the answering-model sequence, gap, first-turn and compaction facts. Observation only.
const T0 = 5_000_000
const SONNET = "claude-sonnet-5-5"

async function startAt(correlator: TurnCorrelator, turnId: string, now: number, mode: ReasoningMode = "auto") {
  const settle = await correlator.admit({ text: COMPLEX, originKind: "sdk", isMeta: undefined, command: undefined, turnId: undefined, hasAttachments: false, mode, now })
  settle("entered")
  return correlator.startTurn({ turnId, agentId: undefined, text: COMPLEX, mode, now })
}

/** An observed turn that reports one answering model and then completes at `endAt`. No step is requested. */
async function answeredTurn(correlator: TurnCorrelator, turnId: string, startedAt: number, answered: string | undefined, endAt: number) {
  await startAt(correlator, turnId, startedAt)
  if (answered !== undefined) correlator.observe({ turnId, agentId: undefined, index: 0, usage: usage(answered, { cache_creation_input_tokens: 100 }) })
  return correlator.complete({ turnId, agentId: undefined, reason: "answer", now: endAt })
}

test("the answering-model sequence classifies first, preserved, switch and switch-back, with gap buckets", async () => {
  const correlator = new TurnCorrelator(ALL)
  correlator.setObserving(true)
  const first = await answeredTurn(correlator, "a", T0, OPUS, T0 + 1_000)
  const second = await answeredTurn(correlator, "b", T0 + 60_000, OPUS, T0 + 61_000)
  const third = await answeredTurn(correlator, "c", T0 + 120_000, HAIKU, T0 + 121_000)
  const fourth = await answeredTurn(correlator, "d", T0 + 2_000_000, OPUS, T0 + 2_001_000)
  assert.equal(first?.transition, "none")
  assert.equal(first?.firstTurn, true)
  assert.equal(first?.gap, "unknown")
  assert.equal(second?.transition, "preserved")
  assert.equal(second?.gap, "under-5m")
  assert.equal(third?.transition, "switch")
  assert.equal(fourth?.transition, "switch-back")
  assert.equal(fourth?.gap, "5-60m")
  const stats = correlator.observation
  assert.ok(stats !== undefined)
  assert.equal(stats.transitions.none.turns, 1)
  assert.equal(stats.transitions.preserved.turns, 1)
  assert.equal(stats.transitions.switch.turns, 1)
  assert.equal(stats.transitions.switch.cacheCreation, 100)
  assert.equal(stats.transitions["switch-back"].withUsage, 1)
  assert.equal(stats.gaps["under-5m"].turns, 2)
  assert.equal(stats.gaps["5-60m"].turns, 1)
  assert.equal(stats.gaps.unknown.turns, 1)
  assert.equal(stats.firstTurns, 1)
})

test("the sequence is classified with observation off, so enabling it mid-session is exact from then on", async () => {
  const correlator = new TurnCorrelator(ALL)
  await answeredTurn(correlator, "a", T0, OPUS, T0 + 1_000)
  const second = await answeredTurn(correlator, "b", T0 + 10_000, HAIKU, T0 + 11_000)
  assert.equal(second?.transition, "switch")
  assert.equal(correlator.observation, undefined)
})

test("a manual turn breaks the sequence and the gap, and is not counted", async () => {
  const correlator = new TurnCorrelator(ALL)
  correlator.setObserving(true)
  await answeredTurn(correlator, "a", T0, OPUS, T0 + 1_000)
  assert.equal(await startAt(correlator, "m", T0 + 10_000, "manual"), undefined)
  const after = await answeredTurn(correlator, "b", T0 + 20_000, OPUS, T0 + 21_000)
  assert.equal(after?.transition, "unknown")
  assert.equal(after?.gap, "unknown")
  assert.equal(correlator.observation?.turnsObserved, 2)
})

test("a compaction is carried into the next main-loop turn only", async () => {
  const correlator = new TurnCorrelator(ALL)
  correlator.setObserving(true)
  await answeredTurn(correlator, "a", T0, OPUS, T0 + 1_000)
  correlator.noteCompaction()
  const compacted = await startAt(correlator, "b", T0 + 10_000)
  correlator.complete({ turnId: "b", agentId: undefined, reason: "answer", now: T0 + 11_000 })
  const plain = await answeredTurn(correlator, "c", T0 + 20_000, OPUS, T0 + 21_000)
  assert.equal(compacted?.compacted, true)
  assert.equal(plain?.compacted, undefined)
  assert.equal(correlator.observation?.compactedTurns, 1)
})

test("an unfinished turn is an unknown completion that still advances the sequence", async () => {
  const correlator = new TurnCorrelator(ALL)
  correlator.setObserving(true)
  await answeredTurn(correlator, "a", T0, OPUS, T0 + 1_000)
  await startAt(correlator, "b", T0 + 10_000)
  correlator.observe({ turnId: "b", agentId: undefined, index: 0, usage: usage(HAIKU) })
  const next = await answeredTurn(correlator, "c", T0 + 20_000, OPUS, T0 + 21_000)
  assert.equal(next?.transition, "switch-back")
  assert.equal(correlator.observation?.completions.unknown, 1)
  assert.equal(correlator.observation?.transitions.switch.turns, 1)
})

test("an unreported answering model is unknown and blocks the next classification", async () => {
  const correlator = new TurnCorrelator(ALL)
  correlator.setObserving(true)
  await answeredTurn(correlator, "a", T0, OPUS, T0 + 1_000)
  const silent = await answeredTurn(correlator, "b", T0 + 10_000, undefined, T0 + 11_000)
  const next = await answeredTurn(correlator, "c", T0 + 20_000, OPUS, T0 + 21_000)
  assert.equal(silent?.transition, "unknown")
  assert.equal(next?.transition, "unknown")
  assert.equal(correlator.observation?.transitions.unknown.turns, 2)
})

test("the sequence and gap are reset with the session", async () => {
  const correlator = new TurnCorrelator(ALL)
  await answeredTurn(correlator, "a", T0, OPUS, T0 + 1_000)
  correlator.reset()
  const after = await answeredTurn(correlator, "b", T0 + 2_000, HAIKU, T0 + 3_000)
  assert.equal(after?.transition, "none")
  assert.equal(after?.firstTurn, true)
})
