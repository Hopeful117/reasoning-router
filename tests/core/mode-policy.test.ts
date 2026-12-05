import assert from "node:assert/strict"
import test from "node:test"
import {
  modeFromStoredMode,
  parseModeArgument,
  shouldRoute,
} from "../../src/core/mode-policy.ts"

test("missing and unrecognized state is MANUAL; only explicit AUTO routes", () => {
  assert.equal(modeFromStoredMode(undefined), "manual")
  assert.equal(modeFromStoredMode("invalid"), "manual")
  assert.equal(modeFromStoredMode("advisor"), "advisor")
  assert.equal(modeFromStoredMode("auto"), "auto")
  assert.equal(shouldRoute(undefined), false)
  assert.equal(shouldRoute("manual"), false)
  assert.equal(shouldRoute("advisor"), false)
  assert.equal(shouldRoute("auto"), true)
})

test("mode command arguments accept only trimmed lowercase supported values", () => {
  assert.equal(parseModeArgument("auto"), "auto")
  assert.equal(parseModeArgument(" advisor "), "advisor")
  assert.equal(parseModeArgument(" manual "), "manual")
  for (const input of ["", "AUTO", "Manual", "auto now", "manual auto", undefined, null, 1]) {
    assert.equal(parseModeArgument(input), undefined, String(input))
  }
})
