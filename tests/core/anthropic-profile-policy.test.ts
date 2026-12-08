import assert from "node:assert/strict"
import test from "node:test"
import {
  ANTHROPIC_LEVEL_TO_PROFILE,
  ANTHROPIC_MODEL_CATALOG,
  DEFAULT_MODEL_SWITCH_CONTEXT_LIMIT,
  decideAnthropicProfile,
  isCatalogModel,
  recommendAnthropicProfile,
  type ProfileDecisionInput,
} from "../../src/core/anthropic-profile-policy.ts"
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

const ALL = new Set(Object.keys(ANTHROPIC_MODEL_CATALOG))
const NONE = new Set<string>()

function recommendation(level: (typeof REASONING_LEVELS)[number], confidence: "MEDIUM" | "HIGH" = "HIGH") {
  const result = recommendAnthropicProfile(classified(level, confidence))
  assert.equal(result.kind, "recommend")
  if (result.kind !== "recommend") throw new Error("unreachable")
  return result
}

const decide = (overrides: Partial<ProfileDecisionInput> & Pick<ProfileDecisionInput, "recommendation">) =>
  decideAnthropicProfile({
    nativeModel: "claude-opus-5-5",
    nativeEffort: "medium",
    enabledTargets: ALL,
    unavailableTargets: NONE,
    contextEstimate: 20_000,
    contextLimit: DEFAULT_MODEL_SWITCH_CONTEXT_LIMIT,
    serverToolSeen: false,
    ...overrides,
  })

test("the catalog holds exactly the three Claude 5.5 IDs; aliases, variants, and Fable are outside it", () => {
  assert.deepEqual(Object.keys(ANTHROPIC_MODEL_CATALOG), ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"])
  for (const id of ["haiku", "opus", "claude-opus-5-5[1m]", "claude-fable-5-2", "claude-mythos-5-2", "claude-opus-5", "toString", "", 5, undefined]) {
    assert.equal(isCatalogModel(id), false, String(id))
  }
  assert.equal(DEFAULT_MODEL_SWITCH_CONTEXT_LIMIT, 100_000)
})

test("the mapping is the Gate 1 table and never selects max", () => {
  assert.deepEqual(ANTHROPIC_LEVEL_TO_PROFILE, {
    TRIVIAL: { model: "claude-haiku-5-5", effort: "low" },
    SIMPLE: { model: "claude-haiku-5-5", effort: "medium" },
    STANDARD: { model: "claude-sonnet-5-5", effort: "medium" },
    COMPLEX: { model: "claude-sonnet-5-5", effort: "high" },
    ADVANCED: { model: "claude-opus-5-5", effort: "high" },
    EXPERT: { model: "claude-opus-5-5", effort: "xhigh" },
  })
  for (const level of REASONING_LEVELS) {
    for (const confidence of ["MEDIUM", "HIGH"] as const) {
      const result = recommendation(level, confidence)
      assert.notEqual(result.profile.effort, "max")
      assert.ok(isCatalogModel(result.profile.model))
    }
  }
  assert.deepEqual(recommendation("EXPERT", "MEDIUM").profile, { model: "claude-opus-5-5", effort: "high" })
  assert.deepEqual(recommendation("EXPERT", "HIGH").profile, { model: "claude-opus-5-5", effort: "xhigh" })
})

test("uncertain and malformed classifications abstain", () => {
  assert.deepEqual(recommendAnthropicProfile({ status: "uncertain" }), { kind: "abstain", reason: "UNCERTAIN" })
  for (const value of [null, undefined, "x", { status: "classified", level: "NOPE", confidence: "HIGH" }]) {
    assert.equal(recommendAnthropicProfile(value).kind, "abstain")
  }
})

test("an enabled, available target under the context limit gets the full profile", () => {
  assert.deepEqual(decide({ recommendation: recommendation("TRIVIAL") }), { kind: "profile", model: "claude-haiku-5-5", effort: "low" })
  assert.deepEqual(decide({ recommendation: recommendation("COMPLEX") }), { kind: "profile", model: "claude-sonnet-5-5", effort: "high" })
  assert.deepEqual(
    decide({ recommendation: recommendation("ADVANCED"), nativeModel: "claude-haiku-5-5" }),
    { kind: "profile", model: "claude-opus-5-5", effort: "high" },
    "bidirectional within enabled targets (D2)",
  )
  assert.deepEqual(decide({ recommendation: recommendation("SIMPLE"), contextEstimate: 100_000 }).kind, "profile", "the limit is inclusive")
})

test("each guard blocks the model change and falls back to effort only on native Opus 5.5", () => {
  const trivial = recommendation("TRIVIAL")
  const cases: [Partial<ProfileDecisionInput>, string][] = [
    [{ enabledTargets: NONE }, "TARGET_NOT_ENABLED"],
    [{ unavailableTargets: new Set(["claude-haiku-5-5"]) }, "TARGET_UNAVAILABLE"],
    [{ serverToolSeen: true }, "SERVER_TOOL_SEEN"],
    [{ contextEstimate: undefined }, "CONTEXT_UNKNOWN"],
    [{ contextEstimate: Number.NaN }, "CONTEXT_UNKNOWN"],
    [{ contextEstimate: -1 }, "CONTEXT_UNKNOWN"],
    [{ contextEstimate: 100_001 }, "CONTEXT_ABOVE_LIMIT"],
  ]
  for (const [overrides, blocked] of cases) {
    assert.deepEqual(decide({ recommendation: trivial, ...overrides }), { kind: "effort-only", effort: "low", blocked }, blocked)
    assert.deepEqual(
      decide({ recommendation: trivial, nativeModel: "claude-sonnet-5-5", ...overrides }),
      { kind: "preserve", reason: "EFFORT_ONLY_UNQUALIFIED", blocked },
      `${blocked} on a non-Opus native model preserves (D8)`,
    )
  }
  assert.deepEqual(decide({ recommendation: trivial, contextLimit: 5_000 }), { kind: "effort-only", effort: "low", blocked: "CONTEXT_ABOVE_LIMIT" })
})

test("a target equal to the native model is effort-only on Opus 5.5 and preserved elsewhere", () => {
  assert.deepEqual(decide({ recommendation: recommendation("EXPERT") }), { kind: "effort-only", effort: "xhigh" })
  assert.deepEqual(decide({ recommendation: recommendation("ADVANCED"), nativeEffort: "high" }), { kind: "preserve", reason: "ALREADY_MATCHING" })
  assert.deepEqual(decide({ recommendation: recommendation("TRIVIAL"), nativeModel: "claude-haiku-5-5", nativeEffort: "high" }), {
    kind: "preserve",
    reason: "EFFORT_ONLY_UNQUALIFIED",
  })
  assert.deepEqual(decide({ recommendation: recommendation("TRIVIAL"), enabledTargets: NONE, nativeEffort: "low" }), {
    kind: "preserve",
    reason: "ALREADY_MATCHING",
    blocked: "TARGET_NOT_ENABLED",
  })
})

test("non-catalog native models, unknown or numeric effort, and native max preserve before any guard", () => {
  for (const nativeModel of ["claude-fable-5-2", "claude-opus-5-5[1m]", "opus", undefined]) {
    assert.deepEqual(decide({ recommendation: recommendation("TRIVIAL"), nativeModel }), { kind: "preserve", reason: "NATIVE_MODEL_UNSUPPORTED" })
  }
  for (const nativeEffort of [undefined, 3, "none", "auto"]) {
    assert.deepEqual(decide({ recommendation: recommendation("TRIVIAL"), nativeEffort }), { kind: "preserve", reason: "NATIVE_EFFORT_UNKNOWN" })
  }
  assert.deepEqual(decide({ recommendation: recommendation("TRIVIAL"), nativeEffort: "max" }), { kind: "preserve", reason: "EXPLICIT_MAX" })
})
