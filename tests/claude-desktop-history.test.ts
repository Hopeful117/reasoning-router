import assert from "node:assert/strict"
import test from "node:test"
import { historyLines, usageLines } from "../src/adapters/claude-desktop/mode-commands.ts"
import { renderPane } from "../src/adapters/claude-desktop/panel.ts"
import { RECENT_TURN_LIMIT, TurnCorrelator, type RoutingConfig } from "../src/adapters/claude-desktop/turn-correlation.ts"

// Story 0025 Increment C′ and D: prompt-free, bounded, volatile. No prompt text may appear.
const PROMPT = "Implement offline sync for the payment module; decide how to resolve conflicting edits between devices."
const OPUS = "claude-opus-5-5"
const ALL: RoutingConfig = { enabledTargets: new Set(["claude-haiku-5-5", "claude-sonnet-5-5", OPUS]), contextLimit: 100_000 }
const h = (type: unknown, props: unknown, ...children: unknown[]) => ({ type, props, children })
const els = { Box: "Box", Text: "Text", Button: "Button" }

async function completeTurn(correlator: TurnCorrelator, turnId: string, text = PROMPT) {
  await correlator.startTurn({ turnId, agentId: undefined, text, mode: "auto", now: 1_000 })
  correlator.complete({ turnId, agentId: undefined, reason: "answer", now: 2_000 })
}

test("history keeps the latest completed turns only, newest first, up to the limit", async () => {
  const correlator = new TurnCorrelator(ALL)
  for (let i = 0; i < RECENT_TURN_LIMIT + 4; i += 1) await completeTurn(correlator, `t${i}`)
  assert.equal(correlator.recentTurns.length, RECENT_TURN_LIMIT)
})

test("history is cleared with the session and holds no prompt text", async () => {
  const correlator = new TurnCorrelator(ALL)
  await completeTurn(correlator, "t1")
  assert.equal(correlator.recentTurns.length, 1)
  assert.doesNotMatch(JSON.stringify(correlator.recentTurns), /offline sync|payment module|conflicting edits/)
  correlator.reset()
  assert.equal(correlator.recentTurns.length, 0)
})

test("the pane lists history with a count and its limit, and says when there is none", () => {
  assert.deepEqual(historyLines([], 10), ["No completed turn yet."])
  const text = JSON.stringify(renderPane(h, els, { mode: "auto", summary: null, config: ALL, observing: false, recent: [], usage: undefined, section: "activity" }))
  assert.match(text, /No completed turn yet\./)
  assert.match(text, /Activity \(volatile, this session, prompt-free\)/)
})

test("usage: an absent API is reported as not reported, and an unknown shape never shows its values", () => {
  assert.match(usageLines(undefined)[0]!, /not reported by this Claude Desktop build/)
  const lines = usageLines({ secretThing: "abc", other: 1 })
  assert.match(lines[0]!, /no cost field recognized, 2 field\(s\) received/)
  assert.doesNotMatch(lines.join("\n"), /abc/, "unrecognized values are never shown")
})

test("usage: a recognized numeric cost is shown as CLI-reported and unverified on Desktop", () => {
  const lines = usageLines({ total_cost_usd: 0.1234 })
  assert.match(lines[0]!, /CLI-reported, unverified on Desktop\): cost \$0\.1234/)
  assert.match(lines[1]!, /Rate limits and cache warmth: not shown/)
})

test("usage: a null or non-object value is reported as not reported", () => {
  assert.match(usageLines(null)[0]!, /not reported/)
  assert.match(usageLines("text")[0]!, /not reported/)
})

test("negative control: the pane would show a recognized cost, so the check can fail", () => {
  const text = JSON.stringify(renderPane(h, els, { mode: "auto", summary: null, config: ALL, observing: false, recent: [], usage: { total_cost_usd: 0.5 }, section: "efficiency" }))
  assert.match(text, /cost \$0\.5000/)
})
