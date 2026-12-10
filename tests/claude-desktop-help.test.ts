import assert from "node:assert/strict"
import test from "node:test"
import { HELP_TEXT, parseCommand, USAGE_TEXT } from "../src/adapters/claude-desktop/mode-commands.ts"

test("help is a display-only subcommand that lists every subcommand", () => {
  assert.deepEqual(parseCommand("help"), { kind: "help" })
  assert.deepEqual(parseCommand("  help  "), { kind: "help" })
  const lines = HELP_TEXT.split("\n").map((line) => line.trim())
  for (const command of ["status", "manual", "advisor", "auto", "probe", "observe on|off", "help"]) {
    assert.ok(lines.some((line) => line.startsWith(command)), `help lists ${command}`)
  }
})

test("help text states the defaults and makes no savings, quality, or telemetry claim", () => {
  assert.match(HELP_TEXT, /Observation is off by default/)
  assert.match(HELP_TEXT, /never written to disk/)
  assert.doesNotMatch(HELP_TEXT, /sav|quality|success|telemetry\s+(is|are)\s+(sent|enabled)/i)
})

test("an invalid argument points to help without changing the mode", () => {
  assert.deepEqual(parseCommand("bogus"), { kind: "usage" })
  assert.match(USAGE_TEXT, /Run \/reasoning-router help/)
})
