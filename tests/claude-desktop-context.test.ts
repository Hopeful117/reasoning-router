/**
 * Story 0017 Section 4.4: Claude Desktop conversation layer from `$.session.messages()`, its
 * transcript-history tracking, and its use by the correlator through `register.ts`.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { register } from "../src/adapters/claude-desktop/register.ts"
import { conversationFromSession, SESSION_MESSAGES_READ, TranscriptHistory } from "../src/adapters/claude-desktop/session-context.ts"
import type { ModApi, On } from "../src/adapters/claude-desktop/mod-types.ts"

const TASK = "Audit authentication security and authorization boundaries."
const row = (role: "user" | "assistant", text: string, extra: Record<string, unknown> = {}) => ({ role, text, toolUses: [], ...extra })
const COMMAND = "<command-name>/reasoning-router</command-name>\n<command-message>reasoning-router</command-message>\n<command-args>auto</command-args>"

Object.assign(globalThis, { h: (type: unknown, props: unknown, ...children: unknown[]) => ({ type, props, children }) })

test("maps prior rows, drops the current prompt, skips command rows, and flags tool activity", () => {
  const rows = [
    row("user", TASK),
    row("assistant", "", { toolUses: [{ name: "Read", text: "SECRET-TOOL" }] }),
    row("user", "", { toolResults: [{ tool_use_id: "x", text: "SECRET-RESULT" }] }),
    row("user", COMMAND),
    row("assistant", "Shall I start?"),
    row("user", "go ahead"),
  ]
  const layers = conversationFromSession(rows, "go ahead", "fresh")
  assert.deepEqual(layers, {
    conversation: {
      availability: "provided",
      // Two adjacent tool-activity rows are one marker (Story 0037 §5 step 3).
      value: [
        { role: "user", text: TASK },
        { role: "tool", text: "" },
        { role: "assistant", text: "Shall I start?" },
      ],
    },
    turn: { kind: "continuation" },
  })
  assert.ok(!JSON.stringify(layers).includes("SECRET"))
  assert.ok(!JSON.stringify(layers).includes("command-name"))
})

test("the trailing row must be the current prompt; deny, mismatch, and bad shapes are unavailable", () => {
  const unavailable = { conversation: { availability: "unavailable" } }
  assert.deepEqual(conversationFromSession({ deny: "no" }, "go ahead", "fresh"), unavailable)
  assert.deepEqual(conversationFromSession([], "go ahead", "fresh"), unavailable)
  assert.deepEqual(conversationFromSession([row("user", TASK), row("user", "other")], "go ahead", "fresh"), unavailable)
  assert.deepEqual(conversationFromSession([row("user", TASK), row("assistant", "go ahead")], "go ahead", "fresh"), unavailable)
  assert.deepEqual(conversationFromSession([{ role: "system", text: "x" }, row("user", "go ahead")], "go ahead", "fresh"), unavailable)
  assert.deepEqual(conversationFromSession([row("user", "go ahead")], "go ahead", "fresh"), {
    conversation: { availability: "provided", value: [] },
    turn: { kind: "initial" },
  })
})

test("compacted, resumed, and unobserved histories are partial; the window keeps one extra entry", () => {
  const rows = [row("user", TASK), row("assistant", "ok"), row("user", "go ahead")]
  assert.deepEqual(conversationFromSession(rows, "go ahead", "compacted").conversation, {
    availability: "partial", reason: "compacted", value: [{ role: "user", text: TASK }, { role: "assistant", text: "ok" }],
  })
  for (const state of ["resumed", "unknown"] as const) {
    assert.equal(conversationFromSession(rows, "go ahead", state).conversation?.availability, "partial")
  }
  const long = [...Array.from({ length: 8 }, (_, index) => row(index % 2 ? "assistant" : "user", `Note ${index}`)), row("user", "go ahead")]
  const layers = conversationFromSession(long, "go ahead", "fresh")
  assert.equal(layers.conversation?.availability === "provided" ? layers.conversation.value.length : 0, 5)
})

test("transcript history: unknown until session.start; resume and compaction are sticky; counters only", () => {
  const history = new TranscriptHistory()
  const rows = [row("user", TASK), row("assistant", "ok"), row("user", "go ahead")]
  assert.equal(history.state(rows, 0), "unknown")
  history.sessionStarted()
  assert.equal(history.turnStarted(), 0)
  assert.equal(history.state([row("user", "go ahead")], 0), "fresh")
  assert.equal(history.turnStarted(), 1)
  assert.equal(history.state(rows, 1), "fresh", "one prior prompt, one prior turn")
  assert.equal(history.state([row("user", COMMAND), row("user", "go ahead")], 0), "fresh", "command rows are not prompts")
  assert.equal(history.state([row("user", TASK), row("user", "next"), row("user", "go ahead")], 1), "resumed", "more prompts than turns")
  assert.equal(history.state(rows, 5), "resumed", "sticky")
  history.sessionStarted()
  assert.equal(history.state(rows, 1), "fresh", "a new session clears it")
  history.compactionObserved()
  assert.equal(history.state(rows, 1), "compacted")
})

function harness(transcript: { rows: unknown[] | (() => Promise<unknown>) }) {
  const hooks = new Map<string, (...args: unknown[]) => unknown>()
  const on = ((event: string, matcherOrHook: unknown, maybeHook?: unknown) => {
    hooks.set(event, (maybeHook ?? matcherOrHook) as (...args: unknown[]) => unknown)
  }) as unknown as On
  const state = new Map<string, unknown>()
  const reads: Array<{ last: number }> = []
  const $: ModApi = {
    state: {
      get: async (ref) => (state.has(ref.key) ? { value: state.get(ref.key), version: 1 } : { version: 0 }),
      set: async (ref, value) => void state.set(ref.key, value),
    },
    command: { register: async () => undefined },
    ui: {
      resolve: () => ({ Box: "Box", Text: "Text", Button: "Button" }),
      open: async () => ({ isPlaced: true }),
      close: async () => undefined,
      toast: async () => undefined,
    },
    model: { complete: async () => ({ isAnswered: false, reason: "unanswered" }) },
  clock: { now: async () => 1_000_000 },
    session: {
      messages: async (args) => {
        reads.push(args)
        return typeof transcript.rows === "function" ? transcript.rows() : transcript.rows
      },
    },
  }
  register(on, undefined)
  const call = (event: string, e: unknown, next: (e: unknown) => unknown = async (x) => x) => hooks.get(event)!($, e, next)
  const turn = async (text: string, turnId: string) => {
    await call("prompt.submit", { text, origin: { kind: "sdk" }, wait: false }, async () => ({ text }))
    await call("turn.start", { text, turnId })
    return state.get("latest") as Record<string, unknown> | undefined
  }
  return { state, reads, call, turn }
}

test("MANUAL never reads the transcript; AUTO reads once per eligible turn with a bounded request", async () => {
  const h = harness({ rows: [row("user", TASK), row("assistant", "Shall I start?"), row("user", "go ahead")] })
  await h.call("session.start", { cwd: "/", surface: null, isInteractive: false })
  await h.turn(TASK, "t1")
  assert.equal(h.reads.length, 0, "MANUAL")
  h.state.set("mode", "auto")
  const summary = await h.turn("go ahead", "t2")
  assert.deepEqual(h.reads, [{ last: SESSION_MESSAGES_READ }])
  assert.equal(summary?.conversation, "provided")
  assert.equal(summary?.level, "ADVANCED")
  assert.ok(!JSON.stringify([...h.state.values()]).includes("authorization boundaries"), "no context text in state")
  // A continuation without text and an ineligible turn read nothing.
  await h.call("turn.start", { text: "", turnId: "t3" })
  await h.call("turn.start", { text: "never admitted", turnId: "t4" })
  assert.equal(h.reads.length, 1)
})

test("a failed or denied read fails open to the request layer alone", async () => {
  for (const rows of [async () => { throw new Error("boom") }, async () => ({ deny: "refused" })]) {
    const h = harness({ rows })
    await h.call("session.start", { cwd: "/", surface: null, isInteractive: false })
    h.state.set("mode", "auto")
    const approval = await h.turn("go ahead", "t1")
    assert.equal(approval?.conversation, "unavailable")
    assert.equal(approval?.abstention, "UNCERTAIN")
    const standalone = await h.turn(TASK, "t2")
    assert.equal(standalone?.level, "ADVANCED")
  }
})

test("after an observed compaction or a resume, follow-ups abstain instead of inheriting", async () => {
  const rows = [row("user", "Summary of the earlier conversation: implement tenant isolation."), row("assistant", "ok"), row("user", "go ahead")]
  const compacted = harness({ rows })
  await compacted.call("session.start", { cwd: "/", surface: null, isInteractive: false })
  compacted.state.set("mode", "auto")
  await compacted.call("session.compact", { trigger: "manual" })
  const afterCompaction = await compacted.turn("go ahead", "t1")
  assert.equal(afterCompaction?.conversation, "partial")
  assert.equal(afterCompaction?.abstention, "UNCERTAIN")

  // A subagent's compaction does not affect the main conversation.
  const subagent = harness({ rows: [row("user", TASK), row("assistant", "ok"), row("user", "go ahead")] })
  await subagent.call("session.start", { cwd: "/", surface: null, isInteractive: false })
  await subagent.turn("hi", "t0")
  subagent.state.set("mode", "auto")
  await subagent.call("session.compact", { trigger: "auto", agentId: "a1" })
  assert.equal((await subagent.turn("go ahead", "t1"))?.conversation, "provided")

  // Prior prompts this process never saw start a turn: the history predates it.
  const resumed = harness({ rows: [row("user", TASK), row("assistant", "ok"), row("user", "go ahead")] })
  await resumed.call("session.start", { cwd: "/", surface: null, isInteractive: false })
  resumed.state.set("mode", "auto")
  const afterResume = await resumed.turn("go ahead", "t1")
  assert.equal(afterResume?.conversation, "partial")
  assert.equal(afterResume?.abstention, "UNCERTAIN")
})
