import assert from "node:assert/strict"
import test from "node:test"
import { DecisionState } from "../src/adapters/opencode/decision-state.ts"
import { MAX_NON_MANUAL_SESSIONS } from "../src/adapters/opencode/mode-control.ts"

test("decision state is latest-only, session-isolated, revisioned, and cleaned", () => {
  const state = new DecisionState()
  const events: number[] = []
  state.subscribe(() => events.push(events.length + 1))

  state.modeChanged("ses_a", "auto")
  state.modeChanged("ses_b", "auto")
  state.awaiting("ses_a", "auto")
  const a = state.snapshot("ses_a", "auto")
  const b = state.snapshot("ses_b", "auto")
  assert.equal(a.status, "awaiting")
  assert.equal(b.status, "idle")
  assert.ok(a.revision > b.revision)
  assert.equal(state.size, 2)

  state.modeChanged("ses_a", "manual")
  const manual = state.snapshot("ses_a", "manual")
  assert.equal(manual.mode, "manual")
  assert.equal(manual.status, "idle")
  assert.ok(manual.revision > a.revision)
  assert.equal(state.snapshot("ses_b", "auto").status, "idle")

  state.modeChanged("ses_b", "advisor")
  const advisor = state.snapshot("ses_b", "advisor")
  assert.equal(advisor.mode, "advisor")
  assert.equal(advisor.status, "idle")
  assert.equal(state.size, 0)

  state.modeChanged("ses_b", "auto")
  const countBeforeDelete = state.size
  state.clearSession("ses_b")
  assert.equal(state.size, countBeforeDelete - 1)
  state.clear()
  assert.equal(state.size, 0)
  assert.ok(events.length >= 5)
})

test("projection capacity cannot exceed existing AUTO session capacity", () => {
  const state = new DecisionState()
  for (let i = 0; i < MAX_NON_MANUAL_SESSIONS + 3; i++) {
    state.modeChanged(`ses_${i}`, "auto")
  }
  assert.equal(state.size, MAX_NON_MANUAL_SESSIONS)
})
