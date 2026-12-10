import assert from "node:assert/strict"
import test from "node:test"
import {
  aggregateObservations,
  cacheReadRatio,
  emptySessionStats,
  type TurnObservation,
} from "../../src/core/routing-observation.ts"

const base: TurnObservation = {
  correlated: true,
  eligible: true,
  applied: false,
  modelChange: false,
  effortOnly: false,
  fallback: false,
  answeringModelUnavailable: false,
  steps: { seen: 1, withUsage: 1, duplicates: 0 },
  usage: { input: 10, output: 5, cacheRead: 100, cacheCreation: 20 },
  completion: "answered",
}

/** A turn whose steps reported no usage: the `usage` key is absent, not undefined. */
const { usage: _reported, ...withoutUsage } = base
const silent: TurnObservation = { ...withoutUsage, steps: { seen: 1, withUsage: 0, duplicates: 0 } }

test("an empty session reports zeros, no ratio, and no fabricated savings", () => {
  const stats = emptySessionStats()
  assert.equal(stats.turnsObserved, 0)
  assert.equal(cacheReadRatio(stats), undefined)
})

test("usage sums, completions, and model-change counts use the turns they describe", () => {
  const stats = aggregateObservations([
    { ...base, applied: true, modelChange: true, steps: { seen: 2, withUsage: 2, duplicates: 1 }, usage: { input: 10, output: 5, cacheRead: 100, cacheCreation: 40 } },
    { ...base, applied: true, effortOnly: true, completion: "aborted" },
    { ...silent, correlated: false, eligible: false, completion: "unknown" },
  ])
  assert.equal(stats.turnsObserved, 3)
  assert.equal(stats.turnsCorrelated, 2)
  assert.equal(stats.turnsEligible, 2)
  assert.equal(stats.turnsApplied, 2)
  assert.equal(stats.turnsModelChange, 1)
  assert.equal(stats.turnsEffortOnly, 1)
  assert.deepEqual(stats.completions, { answered: 1, aborted: 1, errored: 0, refused: 0, unknown: 1 })
  assert.deepEqual(stats.usage, { input: 20, output: 10, cacheRead: 200, cacheCreation: 60 })
  assert.equal(stats.modelChangeCacheCreation, 40)
  assert.equal(stats.turnsWithoutUsage, 1)
  assert.equal(stats.duplicateSteps, 1)
})

test("missing metrics are counted as unavailable, never as zero tokens", () => {
  const stats = aggregateObservations([
    silent,
    { ...base, answeringModelUnavailable: true },
    { ...base, steps: { seen: 3, withUsage: 2, duplicates: 0 } },
  ])
  assert.equal(stats.turnsWithoutUsage, 1)
  assert.equal(stats.turnsWithoutAnsweringModel, 1)
  assert.equal(stats.turnsPartialUsage, 1)
  assert.equal(stats.usage.input, 20)
})

test("fallback is counted separately from the model change it follows", () => {
  const stats = aggregateObservations([{ ...base, applied: true, modelChange: true, fallback: true }])
  assert.equal(stats.turnsFallback, 1)
  assert.equal(stats.turnsModelChange, 1)
})

test("the cache read share is read over all input-side tokens reported", () => {
  const stats = aggregateObservations([{ ...base, usage: { input: 50, output: 1, cacheRead: 150, cacheCreation: 0 } }])
  assert.equal(cacheReadRatio(stats), 0.75)
})

test("the aggregation keeps no observation and adds no field beyond its counters", () => {
  const stats = aggregateObservations([base])
  assert.deepEqual(Object.keys(stats).sort(), Object.keys(emptySessionStats()).sort())
  assert.equal(JSON.stringify(stats).includes("claude"), false)
})

test("Story 0024: transition and gap cells count every turn, and sum usage only for turns that reported it", () => {
  const stats = aggregateObservations([
    { ...base, transition: "switch", gap: "under-5m", usage: { input: 1, output: 1, cacheRead: 0, cacheCreation: 20 } },
    { ...silent, transition: "switch", gap: "over-60m" },
  ])
  assert.deepEqual(stats.transitions.switch, { turns: 2, withUsage: 1, cacheRead: 0, cacheCreation: 20 })
  assert.deepEqual(stats.gaps["under-5m"], { turns: 1, withUsage: 1, cacheRead: 0, cacheCreation: 20 })
  assert.deepEqual(stats.gaps["over-60m"], { turns: 1, withUsage: 0, cacheRead: 0, cacheCreation: 0 })
})

test("Story 0024: turns without the new facts count as unknown, never as a class", () => {
  const stats = aggregateObservations([base])
  assert.equal(stats.transitions.unknown.turns, 1)
  assert.equal(stats.gaps.unknown.turns, 1)
  assert.equal(stats.transitions.none.turns, 0)
  assert.equal(stats.firstTurns, 0)
})
