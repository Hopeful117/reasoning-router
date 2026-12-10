import assert from "node:assert/strict"
import test from "node:test"
import { efficiencyDetailLines, historyLines } from "../src/adapters/claude-desktop/mode-commands.ts"
import { PANE_SECTIONS, paneSection, renderPane } from "../src/adapters/claude-desktop/panel.ts"
import type { RoutingConfig, TurnSummary } from "../src/adapters/claude-desktop/turn-correlation.ts"
import { emptySessionStats, foldObservation, type TurnObservation } from "../src/core/routing-observation.ts"

// Story 0026: the three pane sections. Presentation only; text comes from prompt-free projections.
const PROMPT = "Implement offline sync for the payment module; decide how to resolve conflicting edits between devices."
const OPUS = "claude-opus-5-5"
const SONNET = "claude-sonnet-5-5"
const ALL: RoutingConfig = { enabledTargets: new Set(["claude-haiku-5-5", SONNET, OPUS]), contextLimit: 100_000 }
const h = (type: unknown, props: unknown, ...children: unknown[]) => ({ type, props, children })
const els = { Box: "Box", Text: "Text", Button: "Button" }

type El = { type: unknown; props: Record<string, unknown> | null; children: unknown[] }
function texts(node: unknown): string[] {
  if (typeof node === "string") return [node]
  if (Array.isArray(node)) return node.flatMap(texts)
  if (typeof node === "object" && node !== null) {
    const el = node as El
    return [...Object.values(el.props ?? {}).filter((v): v is string => typeof v === "string"), ...texts(el.children)]
  }
  return []
}

const summary = (over: Partial<TurnSummary> = {}): TurnSummary => ({
  modeAtStart: "auto",
  eligibility: "ELIGIBLE",
  level: "COMPLEX",
  confidence: "HIGH",
  recommendedModel: SONNET,
  recommendedEffort: "high",
  nativeModel: OPUS,
  nativeEffort: "medium",
  decision: "PROFILE",
  requestedModel: SONNET,
  requestedEffort: "high",
  stepsSeen: 1,
  stepsOverridden: 1,
  lastStep: "OVERRIDE_REQUESTED",
  ended: "answer",
  ...over,
})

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

test("the pane has three sections, Overview first, and the selected one is marked", () => {
  assert.deepEqual([...PANE_SECTIONS], ["overview", "efficiency", "activity"])
  const pane = texts(renderPane(h, els, { mode: "auto", summary: null, config: ALL, observing: false }))
  assert.ok(pane.includes("Overview ✓"))
  assert.ok(pane.includes("Efficiency"))
  assert.ok(pane.includes("Activity"))
  assert.ok(pane.includes("No eligible turn yet. Submit a prompt in AUTO or ADVISOR to see its routing overview."))
})

test("an unknown section value reads as the Overview", () => {
  assert.equal(paneSection("activity"), "activity")
  assert.equal(paneSection("bogus"), "overview")
  assert.equal(paneSection(undefined), "overview")
})

test("MANUAL with no turn says nothing is classified", () => {
  const pane = texts(renderPane(h, els, { mode: "manual", summary: null, config: ALL, observing: false }))
  assert.ok(pane.includes("MANUAL preserves native settings; nothing is classified."))
})

test("Overview keeps native, recommended and requested apart and never calls a request effective", () => {
  const pane = texts(renderPane(h, els, { mode: "auto", summary: summary(), config: ALL, observing: false }))
  assert.ok(pane.includes("Native: Opus 5.5 / medium"))
  assert.ok(pane.includes("Recommended: Sonnet 5.5 / high"))
  assert.ok(pane.includes("Requested: Sonnet 5.5 / high (request only; provider effect not verified)"))
  assert.doesNotMatch(pane.join("\n"), /effective/i)
})

test("Activity lists rows newest first, one compact line each, with the limit shown", () => {
  // An ADVISOR turn has no applied decision: the recommendation is its only profile text.
  const { decision: _decision, requestedModel: _model, requestedEffort: _effort, ...advisorOnly } = summary({ modeAtStart: "advisor", ended: "aborted" })
  const rows = historyLines([summary({ level: "ADVANCED" }), advisorOnly], 10)
  assert.equal(rows[0], "Last 2 of up to 10 completed turn(s), newest first:")
  assert.equal(rows[1], "1. AUTO · ADVANCED · requested Sonnet 5.5 / high · ended answer")
  assert.equal(rows[2], "2. ADVISOR · COMPLEX · recommends Sonnet 5.5 / high (not applied) · ended aborted")
  assert.equal(rows.length, 3, "one line per turn, no detail lines")
})

test("Efficiency shows an observation-on empty state until a turn is observed", () => {
  const text = texts(
    renderPane(h, els, { mode: "auto", summary: null, config: ALL, observing: true, observation: emptySessionStats(), section: "efficiency" }),
  )
  assert.ok(text.includes("Observation on. No turn observed yet."))
})

test("Efficiency detail lines carry denominators and say not reported when no usage exists", () => {
  const stats = emptySessionStats()
  foldObservation(stats, { ...base, answeringModel: OPUS, transition: "switch", gap: "under-5m", firstTurn: true, completion: "answered" })
  foldObservation(stats, { ...base, transition: "preserved", gap: "5-60m", completion: "aborted" })
  const lines = efficiencyDetailLines(stats)
  assert.ok(lines.includes("Completions (of 2): answered 1 · aborted 1 · errored 0 · refused 0 · unknown 0"))
  assert.ok(lines.includes("Tokens: not reported for these turns."))
  assert.ok(lines.includes("First turns 1 · compacted before turn 0 (of 2)"))
  assert.ok(lines.some((line) => line.startsWith("Model sequence (of 2): ") && line.includes("switch 1")))
  assert.ok(lines.some((line) => line.startsWith("Gap since previous turn (of 2): ") && line.includes("5-60m 1")))
})

test("Efficiency tokens name the turns with usage and the partial ones when usage is reported", () => {
  const stats = emptySessionStats()
  foldObservation(stats, { ...base, usage: { input: 10, output: 2, cacheRead: 30, cacheCreation: 5 }, steps: { seen: 1, withUsage: 1, duplicates: 0 } })
  foldObservation(stats, base)
  const tokens = efficiencyDetailLines(stats).find((line) => line.startsWith("Tokens ("))
  assert.equal(tokens, "Tokens (1 of 2 turn(s) with usage): input 10 · output 2 · cache read 30 · written 5")
})

test("no prompt text, and no savings, speed or quality word, in any section", () => {
  const stats = emptySessionStats()
  foldObservation(stats, { ...base, answeringModel: OPUS, durationMs: 1_000, usage: { input: 1, output: 1, cacheRead: 0, cacheCreation: 0 } })
  for (const section of PANE_SECTIONS) {
    const text = texts(
      renderPane(h, els, { mode: "auto", summary: summary(), config: ALL, observing: true, observation: stats, recent: [summary()], section }),
    ).join("\n")
    assert.doesNotMatch(text, /offline sync|payment module|conflicting edits/, `no prompt text in ${section}`)
    assert.doesNotMatch(text, /saved|savings|faster|quality|success/i, `no savings or quality claim in ${section}`)
  }
  // Negative control: a prompt string placed in a pane node is detected by the same search.
  assert.match(texts(h("Text", null, PROMPT)).join("\n"), /payment module/)
})
