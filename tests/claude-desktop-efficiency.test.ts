import assert from "node:assert/strict"
import test from "node:test"
import { efficiencyLines } from "../src/adapters/claude-desktop/mode-commands.ts"
import { renderPane } from "../src/adapters/claude-desktop/panel.ts"
import { TurnCorrelator, type RoutingConfig } from "../src/adapters/claude-desktop/turn-correlation.ts"
import {
  MAX_MODEL_LABELS,
  durationBucket,
  emptySessionStats,
  foldObservation,
  type TurnObservation,
} from "../src/core/routing-observation.ts"

// Story 0025 Increment C: observed model distribution and turn duration. Counts only; no prompt text.
const PROMPT = "Implement offline sync for the payment module; decide how to resolve conflicting edits between devices."
const OPUS = "claude-opus-5-5"
const ALL: RoutingConfig = { enabledTargets: new Set(["claude-haiku-5-5", "claude-sonnet-5-5", OPUS]), contextLimit: 100_000 }

const base: TurnObservation = {
  correlated: true,
  eligible: true,
  applied: false,
  modelChange: false,
  effortOnly: false,
  fallback: false,
  answeringModelUnavailable: false,
  steps: { seen: 1, withUsage: 0, duplicates: 0 },
  completion: "answered",
}

test("duration buckets: boundaries are inclusive at the upper edge, missing or negative is unknown", () => {
  assert.equal(durationBucket(0), "under-30s")
  assert.equal(durationBucket(29_999), "under-30s")
  assert.equal(durationBucket(30_000), "30s-5m")
  assert.equal(durationBucket(300_000), "30s-5m")
  assert.equal(durationBucket(300_001), "over-5m")
  assert.equal(durationBucket(undefined), "unknown")
  assert.equal(durationBucket(-1), "unknown")
  assert.equal(durationBucket(Number.NaN), "unknown")
})

test("model counts keep a bounded label set; further models fold into other, missing counts as unreported", () => {
  const stats = emptySessionStats()
  for (let i = 0; i < MAX_MODEL_LABELS + 3; i += 1) foldObservation(stats, { ...base, answeringModel: `model-${i}` })
  foldObservation(stats, base)
  // MAX_MODEL_LABELS real labels, plus `other` and `unreported`.
  assert.equal(Object.keys(stats.models).length, MAX_MODEL_LABELS + 2)
  assert.equal(stats.models.other, 3)
  assert.equal(stats.models.unreported, 1)
  const total = Object.values(stats.models).reduce((sum, n) => sum + n, 0)
  assert.equal(total, stats.turnsObserved, "every observed turn is counted once")
})

test("the duration counts sum to the turns observed, with unknown kept separate", () => {
  const stats = emptySessionStats()
  foldObservation(stats, { ...base, durationMs: 1_000 })
  foldObservation(stats, { ...base, durationMs: 90_000 })
  foldObservation(stats, base)
  assert.equal(stats.durations["under-30s"], 1)
  assert.equal(stats.durations["30s-5m"], 1)
  assert.equal(stats.durations.unknown, 1)
  assert.equal(Object.values(stats.durations).reduce((sum, n) => sum + n, 0), stats.turnsObserved)
})

test("an observed turn records its answering model and duration from the adapter's own clock", async () => {
  const correlator = new TurnCorrelator(ALL)
  correlator.setObserving(true)
  await correlator.startTurn({ turnId: "t1", agentId: undefined, text: PROMPT, mode: "auto", now: 10_000 })
  correlator.observe({ turnId: "t1", agentId: undefined, index: 0, usage: { model: OPUS, input_tokens: 4, output_tokens: 2 } })
  correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer", now: 10_000 + 45_000 })
  const stats = correlator.observation
  assert.ok(stats !== undefined)
  assert.equal(stats.models[OPUS], 1)
  assert.equal(stats.durations["30s-5m"], 1)
})

test("an unfinished turn is counted as an unknown duration, never as a fast one", async () => {
  const correlator = new TurnCorrelator(ALL)
  correlator.setObserving(true)
  await correlator.startTurn({ turnId: "t1", agentId: undefined, text: PROMPT, mode: "auto", now: 10_000 })
  await correlator.startTurn({ turnId: "t2", agentId: undefined, text: PROMPT, mode: "auto", now: 20_000 })
  assert.equal(correlator.observation?.durations.unknown, 1)
  assert.equal(correlator.observation?.durations["under-30s"], 0)
})

test("observation off: the Efficiency section shows the enable hint and no counts (Story 0026 D2)", () => {
  const pane = JSON.stringify(
    renderPane(
      (type, props, ...children) => ({ type, props, children }),
      { Box: "Box", Text: "Text", Button: "Button" },
      { mode: "auto", summary: null, config: ALL, observing: false, section: "efficiency" },
    ),
  )
  assert.match(pane, /Observation is off\. Run `\/reasoning-router observe on`/)
  assert.doesNotMatch(pane, /Turns observed|Completions \(of/)
})

test("observation on: the Efficiency lines show each count with its denominator", () => {
  const stats = emptySessionStats()
  foldObservation(stats, { ...base, answeringModel: OPUS, durationMs: 1_000, applied: true })
  foldObservation(stats, { ...base, durationMs: 90_000 })
  const lines = efficiencyLines(stats)
  assert.ok(lines.includes("Turns observed: 2"))
  assert.ok(lines.includes("Override requested: 1 of 2 turn(s)"))
  assert.ok(lines.some((line) => line.startsWith("Answering model: ") && line.includes("Opus 5.5 1") && line.includes("unreported 1") && line.endsWith("(of 2 turn(s))")))
  assert.ok(lines.some((line) => line.startsWith("Turn duration: ") && line.includes("under 30 s 1") && line.includes("30 s to 5 min 1") && line.endsWith("(of 2 turn(s))")))
  assert.ok(lines.includes("Cache read share: not reported"))
})

test("the pane's Efficiency text carries no prompt text and no savings, speed or quality claim", () => {
  const stats = emptySessionStats()
  foldObservation(stats, { ...base, answeringModel: OPUS, durationMs: 1_000 })
  const text = JSON.stringify(
    renderPane(
      (type, props, ...children) => ({ type, props, children }),
      { Box: "Box", Text: "Text", Button: "Button" },
      { mode: "auto", summary: null, config: ALL, observing: true, observation: stats, section: "efficiency" },
    ),
  )
  assert.match(text, /Efficiency \(observed, this session, volatile\)/)
  assert.doesNotMatch(text, /offline sync|payment module|conflicting edits/, "no prompt text")
  assert.doesNotMatch(text, /saved|savings|faster|quality|success/i)
  // Negative control: the prompt fixture would be detected if it were rendered.
  assert.match(PROMPT, /payment module/)
})
