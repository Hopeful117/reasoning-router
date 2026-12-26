import assert from "node:assert/strict"
import test from "node:test"
import {
  ANTHROPIC_MODEL_CATALOG,
  DEFAULT_MODEL_SWITCH_CONTEXT_LIMIT,
  decideAnthropicProfile,
  isCatalogModel,
  recommendAnthropicProfile,
  type ProfileDecisionInput,
} from "../../src/core/anthropic-profile-policy.ts"

const ALL = new Set(["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"])
const NONE = new Set<string>()

/**
 * Story 0021: representative assessments whose recommended profiles equal the Story 0014 profiles the
 * guard tests below were written against (TRIVIAL Haiku/low, SIMPLE Haiku/medium, COMPLEX Sonnet/high,
 * ADVANCED Opus/high, EXPERT Opus/xhigh).
 */
const ASSESSMENTS = {
  TRIVIAL: { reasoningDemand: "minimal", taskType: "greeting", scope: "single", risks: [], confidence: "HIGH" },
  SIMPLE: { reasoningDemand: "low", taskType: "transform", scope: "single", risks: [], confidence: "HIGH" },
  COMPLEX: { reasoningDemand: "high", taskType: "implement", scope: "multistep", risks: [], confidence: "HIGH" },
  ADVANCED: { reasoningDemand: "high", taskType: "audit", scope: "single", risks: ["security"], confidence: "HIGH" },
  EXPERT: { reasoningDemand: "very_high", taskType: "verify", scope: "multicomponent", risks: ["concurrency"], confidence: "HIGH" },
} as const

function recommendation(level: keyof typeof ASSESSMENTS) {
  const result = recommendAnthropicProfile({ status: "assessed", level, ...ASSESSMENTS[level] })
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

test("the catalog holds exactly the Claude 5.5 IDs, Sonnet 5.6 and Opus 5.6; aliases, variants, and Fable are outside it", () => {
  assert.deepEqual(Object.keys(ANTHROPIC_MODEL_CATALOG), ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-sonnet-5-6", "claude-opus-5-5", "claude-opus-5-6"])
  for (const id of ["haiku", "claude-haiku-5-6", "claude-opus-5-6[1m]", "claude-fable-5-6", "opus", "claude-opus-5-5[1m]", "claude-fable-5-2", "claude-mythos-5-2", "claude-opus-5", "toString", "", 5, undefined]) {
    assert.equal(isCatalogModel(id), false, String(id))
  }
  assert.equal(DEFAULT_MODEL_SWITCH_CONTEXT_LIMIT, 100_000)
})

test("the representative assessments keep the profiles the guard tests rely on", () => {
  assert.deepEqual(recommendation("TRIVIAL").profile, { model: "claude-haiku-5-5", effort: "low" })
  assert.deepEqual(recommendation("SIMPLE").profile, { model: "claude-haiku-5-5", effort: "medium" })
  assert.deepEqual(recommendation("COMPLEX").profile, { model: "claude-sonnet-5-5", effort: "high" })
  assert.deepEqual(recommendation("ADVANCED").profile, { model: "claude-opus-5-5", effort: "high" })
  assert.deepEqual(recommendation("EXPERT").profile, { model: "claude-opus-5-5", effort: "xhigh" })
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

test("each guard blocks the model change and falls back to effort only on a qualified native model", () => {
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
      { kind: "effort-only", effort: "low", blocked },
      `${blocked} on native Sonnet 5.5 is effort only (owner extension of D8)`,
    )
    assert.deepEqual(
      decide({ recommendation: trivial, nativeModel: "claude-haiku-4-5", ...overrides }),
      { kind: "preserve", reason: "NATIVE_MODEL_UNSUPPORTED" },
      `${blocked} on a model outside the 5.5 catalog preserves before any guard`,
    )
  }
  assert.deepEqual(decide({ recommendation: trivial, contextLimit: 5_000 }), { kind: "effort-only", effort: "low", blocked: "CONTEXT_ABOVE_LIMIT" })
})

test("a target equal to the native model is effort-only on the qualified 5.5 models and preserved elsewhere", () => {
  assert.deepEqual(decide({ recommendation: recommendation("EXPERT") }), { kind: "effort-only", effort: "xhigh" })
  assert.deepEqual(decide({ recommendation: recommendation("ADVANCED"), nativeEffort: "high" }), { kind: "preserve", reason: "ALREADY_MATCHING" })
  assert.deepEqual(decide({ recommendation: recommendation("TRIVIAL"), nativeModel: "claude-haiku-5-5", nativeEffort: "high" }), {
    kind: "effort-only",
    effort: "low",
  })
  assert.deepEqual(decide({ recommendation: recommendation("TRIVIAL"), nativeModel: "claude-haiku-4-5", nativeEffort: "high" }), {
    kind: "preserve",
    reason: "NATIVE_MODEL_UNSUPPORTED",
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

test("Story 0046: each 5.6 target is requested only when its own option is enabled, and is preferred over 5.5", () => {
  const complex = recommendation("COMPLEX")
  const advanced = recommendation("ADVANCED")
  const only = (...models: string[]) => new Set(models)
  assert.deepEqual(decide({ recommendation: complex }), { kind: "profile", model: "claude-sonnet-5-5", effort: "high" }, "5.6 off: unchanged")
  assert.deepEqual(decide({ recommendation: complex, enabledTargets: only("claude-sonnet-5-6") }), { kind: "profile", model: "claude-sonnet-5-6", effort: "high" })
  assert.deepEqual(decide({ recommendation: complex, enabledTargets: only("claude-sonnet-5-5", "claude-sonnet-5-6") }), { kind: "profile", model: "claude-sonnet-5-6", effort: "high" })
  assert.deepEqual(
    decide({ recommendation: advanced, nativeModel: "claude-sonnet-5-6", enabledTargets: only("claude-opus-5-5", "claude-opus-5-6") }),
    { kind: "profile", model: "claude-opus-5-6", effort: "high" },
  )
})

test("Story 0046: a native model of the recommended tier is kept, whichever version is enabled", () => {
  const every = new Set(Object.keys(ANTHROPIC_MODEL_CATALOG))
  const advanced = recommendation("ADVANCED")
  const complex = recommendation("COMPLEX")
  for (const nativeModel of ["claude-opus-5-5", "claude-opus-5-6"]) {
    assert.deepEqual(decide({ recommendation: advanced, nativeModel, enabledTargets: every }), { kind: "effort-only", effort: "high" }, nativeModel)
  }
  for (const nativeModel of ["claude-sonnet-5-5", "claude-sonnet-5-6"]) {
    assert.deepEqual(decide({ recommendation: complex, nativeModel, enabledTargets: every }), { kind: "effort-only", effort: "high" }, nativeModel)
  }
})

test("Story 0046: a latched 5.6 target gives way to an enabled 5.5 one; otherwise the turn is effort only", () => {
  const complex = recommendation("COMPLEX")
  const both = new Set(["claude-sonnet-5-5", "claude-sonnet-5-6"])
  assert.deepEqual(
    decide({ recommendation: complex, enabledTargets: both, unavailableTargets: new Set(["claude-sonnet-5-6"]) }),
    { kind: "profile", model: "claude-sonnet-5-5", effort: "high" },
  )
  assert.deepEqual(decide({ recommendation: complex, enabledTargets: both, unavailableTargets: both }), { kind: "effort-only", effort: "high", blocked: "TARGET_UNAVAILABLE" })
})

test("Story 0046: native 5.6 models get the same guards and effort-only fallback as 5.5", () => {
  const trivial = recommendation("TRIVIAL")
  for (const nativeModel of ["claude-opus-5-6", "claude-sonnet-5-6"]) {
    assert.deepEqual(decide({ recommendation: trivial, nativeModel }), { kind: "profile", model: "claude-haiku-5-5", effort: "low" })
    assert.deepEqual(decide({ recommendation: trivial, nativeModel, enabledTargets: NONE }), { kind: "effort-only", effort: "low", blocked: "TARGET_NOT_ENABLED" })
    assert.deepEqual(decide({ recommendation: trivial, nativeModel, nativeEffort: "max" }), { kind: "preserve", reason: "EXPLICIT_MAX" })
    assert.deepEqual(decide({ recommendation: trivial, nativeModel, contextEstimate: 100_001 }), { kind: "effort-only", effort: "low", blocked: "CONTEXT_ABOVE_LIMIT" })
  }
})
