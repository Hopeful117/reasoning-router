import assert from "node:assert/strict"
import test from "node:test"
import {
  modeFromAutoMembership,
  parseModeArgument,
  shouldRoute,
} from "../../src/core/mode-policy.ts"

test("missing and unrecognized state is MANUAL; only explicit AUTO routes", () => {
  assert.equal(modeFromAutoMembership(false), "manual")
  assert.equal(modeFromAutoMembership(undefined), "manual")
  assert.equal(modeFromAutoMembership("auto"), "manual")
  assert.equal(modeFromAutoMembership(true), "auto")
  assert.equal(shouldRoute(undefined), false)
  assert.equal(shouldRoute("manual"), false)
  assert.equal(shouldRoute("auto"), true)
})

test("mode command arguments accept only trimmed lowercase auto or manual", () => {
  assert.equal(parseModeArgument("auto"), "auto")
  assert.equal(parseModeArgument(" manual "), "manual")
  for (const input of ["", "AUTO", "Manual", "auto now", "manual auto", undefined, null, 1]) {
    assert.equal(parseModeArgument(input), undefined, String(input))
  }
})
