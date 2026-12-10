import assert from "node:assert/strict"
import test from "node:test"
import { ANTHROPIC_AUTO_TARGET, decideAnthropicEffort } from "../../src/core/anthropic-effort-policy.ts"

// Story 0021 D6: the level-to-effort table and its recommendation were retired; the target effort now
// comes from the dimension-based profile policy (tests/core/anthropic-dimension-policy.test.ts).
test("the effort-only target is exactly claude-opus-5-5", () => {
  assert.equal(ANTHROPIC_AUTO_TARGET.modelID, "claude-opus-5-5")
  assert.ok(!(ANTHROPIC_AUTO_TARGET.supportedEfforts as readonly string[]).includes("auto"))
})

test("decisions override only the qualified 5.5 models with a known non-max differing native effort", () => {
  for (const model of ["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"]) {
    assert.deepEqual(decideAnthropicEffort({ target: "low", modelID: model, nativeEffort: "high" }), { kind: "override", effort: "low" })
  }
  const model = "claude-opus-5-5"
  assert.deepEqual(decideAnthropicEffort({ target: "low", modelID: model, nativeEffort: "medium" }), { kind: "override", effort: "low" })
  assert.deepEqual(decideAnthropicEffort({ target: "xhigh", modelID: model, nativeEffort: "low" }), { kind: "override", effort: "xhigh" })
  assert.deepEqual(decideAnthropicEffort({ target: "medium", modelID: model, nativeEffort: "medium" }), { kind: "preserve", reason: "NOOP_ALREADY_MATCHING" })
  assert.deepEqual(decideAnthropicEffort({ target: "low", modelID: model, nativeEffort: "max" }), { kind: "preserve", reason: "PRESERVE_EXPLICIT_MAX" })
  for (const nativeEffort of [undefined, 3, "none", "LOW", null]) {
    assert.deepEqual(decideAnthropicEffort({ target: "low", modelID: model, nativeEffort }), { kind: "preserve", reason: "PRESERVE_NATIVE_EFFORT_UNKNOWN" })
  }
  for (const modelID of ["claude-opus-5", "opus", "claude-opus-5-5[1m]", "claude-haiku-4-5", undefined]) {
    assert.deepEqual(decideAnthropicEffort({ target: "low", modelID, nativeEffort: "medium" }), { kind: "preserve", reason: "PRESERVE_UNSUPPORTED_MODEL" })
  }
})
