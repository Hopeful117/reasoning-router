import assert from "node:assert/strict"
import test from "node:test"
import { overviewLines } from "../src/adapters/claude-desktop/mode-commands.ts"
import type { TurnSummary } from "../src/adapters/claude-desktop/turn-correlation.ts"

// Story 0025 Increment B: the pane Overview keeps native, recommended and requested profiles apart.
const base: TurnSummary = {
  modeAtStart: "auto",
  eligibility: "ELIGIBLE",
  level: "COMPLEX",
  confidence: "HIGH",
  reasoningDemand: "high",
  recommendedModel: "claude-sonnet-5-5",
  recommendedEffort: "high",
  nativeModel: "claude-opus-5-5",
  nativeEffort: "medium",
  stepsSeen: 2,
  stepsOverridden: 2,
  lastStep: "OVERRIDE_REQUESTED",
}

test("a PROFILE decision lists native, recommended and requested on separate labelled lines", () => {
  const lines = overviewLines({ ...base, decision: "PROFILE", requestedModel: "claude-sonnet-5-5", requestedEffort: "high" })
  assert.ok(lines.includes("Assessment: COMPLEX · HIGH confidence · demand high"))
  assert.ok(lines.includes("Native: Opus 5.5 / medium"))
  assert.ok(lines.includes("Recommended: Sonnet 5.5 / high"))
  assert.ok(lines.includes("Requested: Sonnet 5.5 / high (request only; provider effect not verified)"))
  assert.ok(lines.includes("Steps: 2 seen, 2 with override requested"))
  assert.ok(lines.includes("Last step: override requested (provider effect unverified)"))
})

test("an EFFORT_ONLY decision names the native model and never calls the request effective", () => {
  const lines = overviewLines({ ...base, decision: "EFFORT_ONLY", requestedEffort: "high" })
  assert.ok(lines.includes("Requested: effort high on native Opus 5.5 (request only; provider effect not verified)"))
})

test("a PRESERVE decision says that nothing is requested, with the reason", () => {
  const lines = overviewLines({ ...base, decision: "PRESERVE", decisionReason: "ALREADY_MATCHING", lastStep: "ALREADY_MATCHING" })
  assert.ok(lines.includes("Requested: none (native settings kept)"))
  assert.ok(lines.some((line) => line.startsWith("Decision: preserved: already matching")))
  assert.ok(lines.every((line) => !line.startsWith("Last step:")), "no last-step line for a preserved turn")
})

test("ADVISOR lists no requested profile and labels what AUTO would do", () => {
  const lines = overviewLines({ ...base, modeAtStart: "advisor", decision: "PROFILE", requestedModel: "claude-sonnet-5-5", requestedEffort: "high" })
  assert.ok(lines.includes("Requested: none (ADVISOR never applies a profile)"))
  assert.ok(lines.some((line) => line.startsWith("Would apply in AUTO: ")))
  assert.ok(lines.every((line) => !line.startsWith("Decision: ")))
})

test("an ineligible or abstained turn is one preserved line", () => {
  assert.deepEqual(overviewLines({ ...base, eligibility: "TEXT_CHANGED" }), ["Turn: preserved (text changed after submission)"])
  assert.deepEqual(overviewLines({ ...base, abstention: "UNCERTAIN" }), ["Turn: preserved (uncertain classification)"])
})

test("no overview line calls a profile effective, and observed facts appear only when observation is on", () => {
  const summary = { ...base, decision: "PROFILE" as const, requestedModel: "claude-sonnet-5-5" as const, requestedEffort: "high" as const, answeringModel: "claude-sonnet-5-5" }
  for (const line of overviewLines(summary, true)) assert.doesNotMatch(line, /effective/i)
  assert.equal(overviewLines(summary, false).some((line) => line.startsWith("observed: ")), false)
  assert.equal(overviewLines(summary, true).some((line) => line.startsWith("observed: ")), true)
})
