import assert from "node:assert/strict"
import test from "node:test"
import {
  ANTHROPIC_AUTO_TARGET,
  ANTHROPIC_LEVEL_TO_EFFORT,
  decideAnthropicEffort,
  recommendAnthropicEffort,
} from "../../src/core/anthropic-effort-policy.ts"
import { REASONING_LEVELS, type ClassificationResult } from "../../src/core/classification.ts"

const classified = (level: (typeof REASONING_LEVELS)[number], confidence: "MEDIUM" | "HIGH" = "HIGH") =>
  ({
    status: "classified",
    level,
    confidence,
    signals: [],
    context: { status: "none", messagesConsulted: 0, incomplete: false },
    uncertaintyReasons: [],
  }) as ClassificationResult

test("the exact target is claude-opus-5-5 and the mapping is the owner-approved table", () => {
  assert.equal(ANTHROPIC_AUTO_TARGET.modelID, "claude-opus-5-5")
  assert.deepEqual(ANTHROPIC_LEVEL_TO_EFFORT, {
    TRIVIAL: "low",
    SIMPLE: "low",
    STANDARD: "medium",
    COMPLEX: "high",
    ADVANCED: "high",
    EXPERT: "xhigh",
  })
  assert.deepEqual(Object.keys(ANTHROPIC_LEVEL_TO_EFFORT), [...REASONING_LEVELS])
})

test("every level maps to a supported non-max effort; EXPERT needs HIGH confidence for xhigh", () => {
  for (const level of REASONING_LEVELS) {
    for (const confidence of ["MEDIUM", "HIGH"] as const) {
      const result = recommendAnthropicEffort(classified(level, confidence))
      assert.equal(result.kind, "recommend")
      if (result.kind !== "recommend") continue
      assert.notEqual(result.effort, "max")
      assert.ok(ANTHROPIC_AUTO_TARGET.supportedEfforts.includes(result.effort))
      assert.equal("model" in result, false)
    }
  }
  const expertHigh = recommendAnthropicEffort(classified("EXPERT", "HIGH"))
  const expertMedium = recommendAnthropicEffort(classified("EXPERT", "MEDIUM"))
  assert.equal(expertHigh.kind === "recommend" && expertHigh.effort, "xhigh")
  assert.equal(expertMedium.kind === "recommend" && expertMedium.effort, "high")
})

test("uncertain and invalid classifications abstain", () => {
  assert.deepEqual(
    recommendAnthropicEffort({
      status: "uncertain",
      confidence: "LOW",
      signals: [],
      context: { status: "none", messagesConsulted: 0, incomplete: false },
      uncertaintyReasons: ["INSUFFICIENT_EVIDENCE"],
    }),
    { kind: "abstain", reason: "UNCERTAIN" },
  )
  for (const invalid of [undefined, null, "x", {}, { status: "classified", level: "HUGE", confidence: "HIGH" }, { status: "classified", level: "SIMPLE", confidence: "LOW" }]) {
    assert.deepEqual(recommendAnthropicEffort(invalid), { kind: "abstain", reason: "INVALID_CLASSIFICATION" })
  }
})

test("decisions override only the exact model with a known non-max differing native effort", () => {
  const model = "claude-opus-5-5"
  assert.deepEqual(decideAnthropicEffort({ target: "low", modelID: model, nativeEffort: "medium" }), { kind: "override", effort: "low" })
  assert.deepEqual(decideAnthropicEffort({ target: "xhigh", modelID: model, nativeEffort: "low" }), { kind: "override", effort: "xhigh" })
  assert.deepEqual(decideAnthropicEffort({ target: "medium", modelID: model, nativeEffort: "medium" }), { kind: "preserve", reason: "NOOP_ALREADY_MATCHING" })
  assert.deepEqual(decideAnthropicEffort({ target: "low", modelID: model, nativeEffort: "max" }), { kind: "preserve", reason: "PRESERVE_EXPLICIT_MAX" })
  for (const nativeEffort of [undefined, 3, "none", "LOW", null]) {
    assert.deepEqual(decideAnthropicEffort({ target: "low", modelID: model, nativeEffort }), { kind: "preserve", reason: "PRESERVE_NATIVE_EFFORT_UNKNOWN" })
  }
  for (const modelID of ["claude-opus-5", "opus", "claude-opus-5-5[1m]", "claude-sonnet-5-5", undefined]) {
    assert.deepEqual(decideAnthropicEffort({ target: "low", modelID, nativeEffort: "medium" }), { kind: "preserve", reason: "PRESERVE_UNSUPPORTED_MODEL" })
  }
})
