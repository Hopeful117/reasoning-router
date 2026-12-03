import assert from "node:assert/strict"
import test from "node:test"
import {
  MAX_PENDING_CANDIDATES_PER_SESSION,
  MAX_TRACKED_AUTO_SESSIONS,
  TurnIdentityRegistry,
} from "../src/adapters/opencode/turn-identity.ts"

const user = (id: string) => ({ id, role: "user", ordinaryTextUser: true })

test("pending identity requires exact positive transcript correlation", () => {
  const registry = new TurnIdentityRegistry()
  registry.initializeSession("ses_one")
  registry.observe("ses_one", "msg_first")
  assert.deepEqual(registry.resolve("ses_one", []), { kind: "pending" })
  assert.deepEqual(registry.resolve("ses_one", [user("msg_first")]), {
    kind: "matched",
    messageID: "msg_first",
  })
})

test("cumulative history and previous active IDs do not block or reactivate later turns", () => {
  const registry = new TurnIdentityRegistry()
  registry.initializeSession("ses_daily")
  const history: ReturnType<typeof user>[] = []
  let active: string | undefined

  for (let turn = 0; turn < 24; turn++) {
    const messageID = `msg_turn_${turn}`
    assert.equal(registry.observe("ses_daily", messageID), true)
    history.push(user(messageID))
    const promoted = registry.resolve("ses_daily", history)
    assert.deepEqual(promoted, { kind: "matched", messageID })
    active = messageID

    // Repeated continuation callback with cumulative old user messages.
    assert.deepEqual(registry.resolve("ses_daily", history), {
      kind: "matched",
      messageID: active,
    })
  }

  assert.equal(MAX_PENDING_CANDIDATES_PER_SESSION, 1)
  assert.deepEqual(registry.resolve("ses_daily", [user("msg_turn_0")]), { kind: "missing" })
  assert.deepEqual(registry.resolve("ses_daily", [
    user("msg_turn_0"),
    user("msg_turn_23"),
  ]), { kind: "matched", messageID: "msg_turn_23" })
})

test("re-observation of the previous active ID blocks instead of replaying it", () => {
  const registry = new TurnIdentityRegistry()
  registry.initializeSession("ses_one")
  registry.observe("ses_one", "msg_a")
  registry.resolve("ses_one", [user("msg_a")])
  registry.observe("ses_one", "msg_b")
  registry.resolve("ses_one", [user("msg_a"), user("msg_b")])

  assert.equal(registry.observe("ses_one", "msg_a"), false)
  assert.deepEqual(registry.resolve("ses_one", [user("msg_a"), user("msg_b")]), { kind: "blocked" })
})

test("overlapping unresolved admissions block before any candidate is promoted", () => {
  for (const transcript of [
    [user("msg_c")],
    [user("msg_b")],
    [user("msg_b"), user("msg_c")],
    [user("msg_a"), user("msg_b"), user("msg_c")],
  ]) {
    const registry = new TurnIdentityRegistry()
    registry.initializeSession("ses_one")
    registry.observe("ses_one", "msg_a")
    registry.resolve("ses_one", [user("msg_a")])
    assert.equal(registry.observe("ses_one", "msg_b"), true)
    assert.equal(registry.observe("ses_one", "msg_c"), false)
    assert.deepEqual(registry.resolve("ses_one", transcript), { kind: "blocked" })
  }
})

test("blocked ambiguity stays blocked through replay and new admission until explicit reset", () => {
  const registry = new TurnIdentityRegistry()
  registry.initializeSession("ses_one")
  registry.observe("ses_one", "msg_a")
  registry.resolve("ses_one", [user("msg_a")])
  registry.observe("ses_one", "msg_b")
  registry.observe("ses_one", "msg_c")

  assert.deepEqual(registry.resolve("ses_one", [user("msg_a"), user("msg_c")]), { kind: "blocked" })
  assert.equal(registry.observe("ses_one", "msg_b"), false)
  assert.equal(registry.observe("ses_one", "msg_new"), false)
  assert.deepEqual(registry.resolve("ses_one", [user("msg_new")]), { kind: "blocked" })

  registry.clearSession("ses_one")
  registry.initializeSession("ses_one")
  assert.equal(registry.observe("ses_one", "msg_reset"), true)
  assert.deepEqual(registry.resolve("ses_one", [user("msg_reset")]), {
    kind: "matched",
    messageID: "msg_reset",
  })
})

test("a session with overlapping admissions blocks without affecting another session", () => {
  const registry = new TurnIdentityRegistry()
  registry.initializeSession("ses_blocked")
  registry.initializeSession("ses_healthy")
  registry.observe("ses_blocked", "msg_b")
  registry.observe("ses_blocked", "msg_c")
  assert.deepEqual(registry.resolve("ses_blocked", [user("msg_c")]), { kind: "blocked" })

  registry.observe("ses_healthy", "msg_healthy")
  assert.deepEqual(registry.resolve("ses_healthy", [user("msg_healthy")]), {
    kind: "matched",
    messageID: "msg_healthy",
  })
})

test("duplicate identifiers anywhere in transcript block", () => {
  const registry = new TurnIdentityRegistry()
  registry.initializeSession("ses_one")
  registry.observe("ses_one", "msg_active")
  registry.resolve("ses_one", [user("msg_active")])
  assert.deepEqual(registry.resolve("ses_one", [
    user("msg_active"),
    { id: "msg_old", role: "user", ordinaryTextUser: true },
    { id: "msg_old", role: "assistant", ordinaryTextUser: false },
  ]), { kind: "blocked" })
})

test("missing and unsupported active identities preserve through blocked resolutions", () => {
  const registry = new TurnIdentityRegistry()
  registry.initializeSession("ses_one")
  registry.observe("ses_one", "msg_current")
  registry.resolve("ses_one", [user("msg_current")])
  assert.deepEqual(registry.resolve("ses_one", []), { kind: "missing" })

  const other = new TurnIdentityRegistry()
  other.initializeSession("ses_other")
  other.observe("ses_other", "msg_transformed")
  assert.deepEqual(other.resolve("ses_other", [
    { id: "msg_transformed", role: "user", ordinaryTextUser: false },
  ]), { kind: "blocked" })
})

test("untracked state stays explicit and invalid IDs cannot authorize", () => {
  const registry = new TurnIdentityRegistry()
  assert.deepEqual(registry.resolve("ses_untracked", [user("msg_untracked")]), { kind: "untracked" })
  assert.equal(registry.observe("ses_bad", "not-a-message"), false)
  assert.deepEqual(registry.resolve("ses_bad", []), { kind: "blocked" })
})

test("session capacity does not evict state and lifecycle cleanup permits reuse", () => {
  const registry = new TurnIdentityRegistry()
  for (let index = 0; index < MAX_TRACKED_AUTO_SESSIONS; index++) {
    registry.initializeSession(`ses_${index}`)
  }
  assert.equal(registry.sessionCount, MAX_TRACKED_AUTO_SESSIONS)
  registry.initializeSession("ses_overflow")
  assert.deepEqual(registry.resolve("ses_0", [user("msg_any")]), { kind: "blocked" })
  registry.clear()
  assert.equal(registry.sessionCount, 0)
  registry.initializeSession("ses_after_reset")
  assert.equal(registry.observe("ses_after_reset", "msg_ok"), true)
})
