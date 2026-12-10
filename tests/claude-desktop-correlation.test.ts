import assert from "node:assert/strict"
import test from "node:test"
import {
  ADMISSION_TTL_MS,
  QUALIFIED_ORIGINS,
  TurnCorrelator,
  type AdmissionInput,
  type AdmissionOutcome,
} from "../src/adapters/claude-desktop/turn-correlation.ts"
import type { ReasoningMode } from "../src/core/mode-policy.ts"

// Story 0021: a COMPLEX task whose high reasoning demand keeps a `high` target effort.
const COMPLEX = "Implement offline sync for the payment module; decide how to resolve conflicting edits between devices."
const TRIVIAL = "hi"
const T0 = 1_000_000

const admission = (text: string, overrides: Partial<AdmissionInput> = {}): AdmissionInput => ({
  text,
  originKind: "composer",
  isMeta: undefined,
  command: undefined,
  turnId: undefined,
  hasAttachments: false,
  mode: "auto",
  now: T0,
  ...overrides,
})

const start = (correlator: TurnCorrelator, text: string, turnId = "t1", now = T0 + 10, mode: ReasoningMode = "auto") =>
  correlator.startTurn({ turnId, agentId: undefined, text, mode, now })

/** The Desktop order: `prompt.submit` settles (queued) before `turn.start`. */
async function submitQueuedThenStart(
  correlator: TurnCorrelator,
  text: string,
  options: { admission?: Partial<AdmissionInput>; turnText?: string; turnId?: string; outcome?: AdmissionOutcome; now?: number } = {},
) {
  const settle = await correlator.admit(admission(text, options.admission))
  settle(options.outcome ?? "entered")
  return start(correlator, options.turnText ?? text, options.turnId ?? "t1", options.now ?? T0 + 10)
}

test("composer and sdk are the only qualified origins (D2 option a)", async () => {
  assert.deepEqual([...QUALIFIED_ORIGINS], ["composer", "sdk"])
  const summary = await submitQueuedThenStart(new TurnCorrelator(), COMPLEX, { admission: { originKind: "sdk" } })
  assert.equal(summary?.eligibility, "ELIGIBLE")
})

test("a queued admission correlates a later matching turn without retaining text", async () => {
  const correlator = new TurnCorrelator()
  const summary = await submitQueuedThenStart(correlator, COMPLEX)
  assert.equal(summary?.eligibility, "ELIGIBLE")
  assert.equal(summary?.correlation, "queued")
  assert.ok(summary?.level !== undefined && summary.targetEffort !== undefined)
  assert.equal(JSON.stringify(summary).includes("payment"), false)
  assert.deepEqual(
    Object.keys(summary ?? {}).sort(),
    ["confidence", "conversation", "correlation", "eligibility", "firstTurn", "gap", "level", "modeAtStart", "reasoningDemand", "recommendedEffort", "recommendedModel", "stepsOverridden", "stepsSeen", "targetEffort"].sort(),
  )
  assert.deepEqual(correlator.size, { records: 1, slotOpen: false }, "the admission is consumed")
})

test("a turn that starts while prompt.submit is pending correlates in-flight", async () => {
  const correlator = new TurnCorrelator()
  const settle = await correlator.admit(admission(COMPLEX))
  const summary = await start(correlator, COMPLEX)
  settle("entered")
  assert.equal(summary?.eligibility, "ELIGIBLE")
  assert.equal(summary?.correlation, "in-flight")
  assert.equal(correlator.size.slotOpen, false, "a late settle does not resurrect a consumed admission")
})

test("MANUAL neither admits nor tracks turns", async () => {
  const correlator = new TurnCorrelator()
  const settle = await correlator.admit(admission(COMPLEX, { mode: "manual" }))
  settle("entered")
  assert.equal(correlator.size.slotOpen, false)
  assert.equal(await start(correlator, COMPLEX, "t1", T0 + 10, "manual"), undefined)
  assert.deepEqual(correlator.size, { records: 0, slotOpen: false })
})

test("unqualified, meta, command, and delivered submissions are ineligible in flight and discarded once settled", async () => {
  const cases: [Partial<AdmissionInput>, string][] = [
    [{ originKind: "bridge" }, "UNQUALIFIED_ORIGIN"],
    [{ originKind: "peer" }, "UNQUALIFIED_ORIGIN"],
    [{ originKind: "unclassified" }, "UNQUALIFIED_ORIGIN"],
    [{ originKind: "task-notification" }, "UNQUALIFIED_ORIGIN"],
    [{ originKind: "plugin" }, "UNQUALIFIED_ORIGIN"],
    [{ originKind: undefined }, "UNQUALIFIED_ORIGIN"],
    [{ isMeta: true }, "META_OR_COMMAND"],
    [{ command: { name: "x" } }, "META_OR_COMMAND"],
    [{ turnId: "running" }, "QUEUED_OR_DELIVERED"],
  ]
  for (const [overrides, expected] of cases) {
    const inFlight = new TurnCorrelator()
    const settle = await inFlight.admit(admission(COMPLEX, overrides))
    const summary = await start(inFlight, COMPLEX)
    settle("entered")
    assert.equal(summary?.eligibility, expected, JSON.stringify(overrides))
    assert.equal(summary?.targetEffort, undefined)

    const queued = await submitQueuedThenStart(new TurnCorrelator(), COMPLEX, { admission: overrides })
    assert.equal(queued?.eligibility, "NO_ADMISSION", `rejected admissions are not kept: ${JSON.stringify(overrides)}`)
  }
})

test("a rejected command admission does not block the next prompt", async () => {
  const correlator = new TurnCorrelator()
  const settleCommand = await correlator.admit(admission("/reasoning-router status", { command: { name: "reasoning-router" } }))
  settleCommand("entered")
  assert.equal((await submitQueuedThenStart(correlator, COMPLEX, { admission: { now: T0 + 5 }, now: T0 + 20 }))?.eligibility, "ELIGIBLE")
})

test("dropped and failed submissions are discarded", async () => {
  for (const outcome of ["dropped", "failed"] as const) {
    const summary = await submitQueuedThenStart(new TurnCorrelator(), COMPLEX, { outcome })
    assert.equal(summary?.eligibility, "NO_ADMISSION", outcome)
  }
})

test("expired, clockless, and future-dated admissions never correlate", async () => {
  assert.equal(
    (await submitQueuedThenStart(new TurnCorrelator(), COMPLEX, { now: T0 + ADMISSION_TTL_MS + 1 }))?.eligibility,
    "NO_ADMISSION",
  )
  assert.equal((await submitQueuedThenStart(new TurnCorrelator(), COMPLEX, { now: T0 + ADMISSION_TTL_MS }))?.eligibility, "ELIGIBLE")
  assert.equal((await submitQueuedThenStart(new TurnCorrelator(), COMPLEX, { now: Number.NaN }))?.eligibility, "NO_ADMISSION")
  assert.equal((await submitQueuedThenStart(new TurnCorrelator(), COMPLEX, { admission: { now: Number.NaN } }))?.eligibility, "NO_ADMISSION")
  assert.equal((await submitQueuedThenStart(new TurnCorrelator(), COMPLEX, { now: T0 - 1 }))?.eligibility, "NO_ADMISSION")
})

test("changed text consumes the admission; missing admission and continuations are not correlated", async () => {
  const correlator = new TurnCorrelator()
  assert.equal((await submitQueuedThenStart(correlator, COMPLEX, { turnText: `${COMPLEX} extra` }))?.eligibility, "TEXT_CHANGED")
  assert.equal((await start(correlator, COMPLEX, "t2"))?.eligibility, "NO_ADMISSION", "a mismatch consumes the admission")
  assert.equal((await start(new TurnCorrelator(), COMPLEX))?.eligibility, "NO_ADMISSION")

  const continuation = new TurnCorrelator()
  const settle = await continuation.admit(admission(COMPLEX))
  settle("entered")
  assert.equal((await start(continuation, "", "c"))?.eligibility, "CONTINUATION")
  assert.equal((await start(continuation, COMPLEX, "t"))?.eligibility, "ELIGIBLE", "a continuation does not consume the admission")
})

test("overlapping admissions are ambiguous, and a consumed admission never correlates a second turn", async () => {
  const correlator = new TurnCorrelator()
  const settleFirst = await correlator.admit(admission(COMPLEX))
  const settleSecond = await correlator.admit(admission(COMPLEX, { now: T0 + 1 }))
  assert.equal((await start(correlator, COMPLEX, "a"))?.eligibility, "AMBIGUOUS_ASSOCIATION")
  settleSecond("entered")
  settleFirst("entered")
  assert.equal(correlator.size.slotOpen, false)

  const queuedPair = new TurnCorrelator()
  const first = await queuedPair.admit(admission(COMPLEX))
  first("entered")
  const second = await queuedPair.admit(admission(TRIVIAL, { now: T0 + 2 }))
  second("entered")
  assert.equal((await start(queuedPair, COMPLEX, "a"))?.eligibility, "AMBIGUOUS_ASSOCIATION")
  assert.equal((await start(queuedPair, TRIVIAL, "b"))?.eligibility, "NO_ADMISSION")

  const once = new TurnCorrelator()
  assert.equal((await submitQueuedThenStart(once, COMPLEX, { turnId: "x" }))?.eligibility, "ELIGIBLE")
  assert.equal((await start(once, COMPLEX, "y"))?.eligibility, "NO_ADMISSION")
})

test("subagent turns are ignored and do not consume the admission", async () => {
  const correlator = new TurnCorrelator()
  const settle = await correlator.admit(admission(COMPLEX))
  settle("entered")
  assert.equal(await correlator.startTurn({ turnId: "sub", agentId: "agent-1", text: COMPLEX, mode: "auto", now: T0 + 5 }), undefined)
  assert.equal((await start(correlator, COMPLEX, "main"))?.eligibility, "ELIGIBLE")
})

test("attachments and ultrathink abstain before classification (D3)", async () => {
  const attached = await submitQueuedThenStart(new TurnCorrelator(), COMPLEX, { admission: { hasAttachments: true } })
  assert.equal(attached?.abstention, "NON_TEXT_CONTENT")
  assert.equal(attached?.targetEffort, undefined)
  for (const text of [`ultrathink: ${COMPLEX}`, `${COMPLEX} UltraThink`, `please (ultrathink) this`]) {
    assert.equal((await submitQueuedThenStart(new TurnCorrelator(), text))?.abstention, "EXPLICIT_EFFORT_REQUEST", text)
  }
  assert.notEqual((await submitQueuedThenStart(new TurnCorrelator(), "ultrathinking is a word here"))?.abstention, "EXPLICIT_EFFORT_REQUEST")
})

test("uncertain classification abstains", async () => {
  const summary = await submitQueuedThenStart(new TurnCorrelator(), "do it")
  assert.equal(summary?.eligibility, "ELIGIBLE")
  assert.equal(summary?.abstention, "UNCERTAIN")
})

test("cleanup: completion deletes records, new turns evict abandoned ones, reset clears all", async () => {
  const correlator = new TurnCorrelator()
  await submitQueuedThenStart(correlator, COMPLEX, { turnId: "t1" })
  assert.equal(correlator.complete({ turnId: "t1", agentId: undefined, reason: "aborted" })?.ended, "aborted")
  assert.equal(correlator.size.records, 0)
  assert.equal(correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" }), undefined)

  await submitQueuedThenStart(correlator, COMPLEX, { turnId: "old" })
  await submitQueuedThenStart(correlator, TRIVIAL, { turnId: "new" })
  assert.equal(correlator.size.records, 1)
  assert.deepEqual(correlator.step({ turnId: "old", agentId: undefined, model: "claude-opus-5-5", effort: "medium" }), { kind: "pass" })

  const settle = await correlator.admit(admission(COMPLEX))
  settle("entered")
  correlator.reset()
  assert.deepEqual(correlator.size, { records: 0, slotOpen: false })
  await submitQueuedThenStart(correlator, COMPLEX, { turnId: "z" })
  assert.equal(correlator.complete({ turnId: "z", agentId: undefined, reason: "nonsense" })?.ended, "unknown")
})
