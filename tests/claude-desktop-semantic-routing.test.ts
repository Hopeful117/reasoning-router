import assert from "node:assert/strict"
import test from "node:test"
import { statusText, overviewLines } from "../src/adapters/claude-desktop/mode-commands.ts"
import { routingConfigFromOptions } from "../src/adapters/claude-desktop/routing-config.ts"
import { SemanticShadow, describeSemanticState, describeSemanticTurn, type SemanticTurnSummary } from "../src/adapters/claude-desktop/semantic-shadow.ts"
import { TurnCorrelator, type RoutingConfig } from "../src/adapters/claude-desktop/turn-correlation.ts"
import {
  ANTHROPIC_MODEL_CATALOG,
  decideAnthropicProfile,
  decideRaisedProfile,
  recommendAnthropicProfile,
  type AnthropicProfileDecision,
} from "../src/core/anthropic-profile-policy.ts"
import type { ReasoningMode } from "../src/core/mode-policy.ts"
import { raiseDemand } from "../src/core/semantic-assessment.ts"
import { assessTask, type ReasoningDemand, type TaskAssessment } from "../src/core/task-assessment.ts"

const HAIKU = "claude-haiku-5-5"
const SONNET = "claude-sonnet-5-5"
const OPUS = "claude-opus-5-5"
const MODELS = [HAIKU, SONNET, OPUS]
const DEMANDS: ReasoningDemand[] = ["minimal", "low", "moderate", "high", "very_high"]
/** Assessed `implement`, demand `moderate`, no risk: Sonnet 5.5 / medium without the candidate. */
const MODERATE = "Implement a retry counter for the upload client."
/** Uncertain, and still selected by the activation policy. */
const UNCERTAIN = "Rework the nightly numbers so they line up."

const ON: RoutingConfig = { enabledTargets: new Set(MODELS), contextLimit: 100_000, semanticRouting: true }
const OFF: RoutingConfig = { ...ON, semanticRouting: false }

const candidate = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({ taskType: "implement", reasoningDemand: "high", scope: "single", risks: [], uncertainty: [], ...overrides })
const answered = (text: string) => async () => ({ isAnswered: true, text })

/** One correlated turn through the real SHADOW runner and a fake completion, then its first step. */
async function routeTurn(options: {
  config?: RoutingConfig
  complete?: () => Promise<unknown>
  text?: string
  mode?: ReasoningMode
  native?: string
  effort?: string
}) {
  const { config = ON, complete, text = MODERATE, mode = "auto", native = OPUS, effort = "low" } = options
  const correlator = new TurnCorrelator(config)
  correlator.observe({
    turnId: "earlier",
    agentId: undefined,
    usage: { model: OPUS, input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 20_000, cache_creation_input_tokens: 0 },
  })
  const settle = await correlator.admit({ text, originKind: "sdk", isMeta: undefined, command: undefined, turnId: undefined, hasAttachments: false, mode, now: 1_000 })
  settle("entered")
  const semantic = new SemanticShadow()
  let calls = 0
  const summary = await correlator.startTurn({
    turnId: "t1",
    agentId: undefined,
    text,
    mode,
    now: 1_010,
    ...(complete === undefined
      ? {}
      : { shadow: (input) => semantic.run({ turnId: "t1", ...input }, () => { calls += 1; return complete() }) }),
  })
  const step = correlator.step({ turnId: "t1", agentId: undefined, model: native, effort })
  const done = correlator.complete({ turnId: "t1", agentId: undefined, reason: "answer" })
  assert.ok(summary !== undefined && done !== undefined)
  return { summary, step, done, calls }
}

test("semanticRouting is off unless it is exactly true", () => {
  for (const options of [undefined, null, "x", {}, { semanticRouting: "true" }, { semanticRouting: 1 }, { semanticShadow: true }]) {
    assert.equal(routingConfigFromOptions(options).semanticRouting, false, JSON.stringify(options))
  }
  assert.equal(routingConfigFromOptions({ semanticRouting: true }).semanticRouting, true)
})

test("a higher demand raises the requested profile, with one call and the values before and after", async () => {
  const without = await routeTurn({})
  assert.deepEqual(without.step, { kind: "override", model: SONNET, effort: "medium" })
  const high = await routeTurn({ complete: answered(candidate()) })
  assert.deepEqual(high.step, { kind: "override", model: SONNET, effort: "high" })
  assert.equal(high.calls, 1)
  assert.deepEqual(high.summary.demandRaise, { fromDemand: "moderate", fromProfile: { model: SONNET, effort: "medium" } })
  const veryHigh = await routeTurn({ complete: answered(candidate({ reasoningDemand: "very_high" })), native: SONNET })
  assert.deepEqual(veryHigh.step, { kind: "override", model: OPUS, effort: "high" })
  const status = statusText("auto", high.done, null, ON)
  assert.match(status, /demand raised by Haiku 5\.5: moderate to high; profile Sonnet 5\.5 \/ medium to Sonnet 5\.5 \/ high\./)
  assert.ok(overviewLines(high.done).some((line) => line.startsWith("Demand raised by Haiku 5.5: moderate to high")))
})

test("an equal or lower demand changes nothing", async () => {
  const without = await routeTurn({})
  for (const reasoningDemand of ["minimal", "low", "moderate"]) {
    const result = await routeTurn({ complete: answered(candidate({ reasoningDemand })) })
    assert.deepEqual(result.step, without.step, reasoningDemand)
    assert.equal(result.summary.demandRaise, undefined)
  }
})

test("I1: only the candidate's demand counts; its risks, scope, task type and uncertainty never change the profile", async () => {
  const reference = await routeTurn({ complete: answered(candidate()) })
  const variants: Record<string, unknown>[] = [
    ...["security", "data_loss", "correctness", "concurrency", "distributed"].map((risk) => ({ risks: [risk] })),
    { risks: ["security", "data_loss", "correctness", "concurrency", "distributed"] },
    { scope: "multistep" },
    { scope: "multicomponent" },
    { taskType: "debug" },
    { taskType: "unknown", uncertainty: ["AMBIGUOUS_OPERATION", "INSUFFICIENT_EVIDENCE"] },
  ]
  for (const overrides of variants) {
    const result = await routeTurn({ complete: answered(candidate(overrides)) })
    assert.deepEqual(result.step, reference.step, JSON.stringify(overrides))
    // Risks alone, without a higher demand, change nothing either.
    const alone = await routeTurn({ complete: answered(candidate({ ...overrides, reasoningDemand: "moderate" })) })
    assert.deepEqual(alone.step, { kind: "override", model: SONNET, effort: "medium" }, JSON.stringify(overrides))
  }
  const before = assessTask({ request: { text: MODERATE } })
  assert.deepEqual(raiseDemand(before, "high"), { ...before, reasoningDemand: "high" })
})

test("I2: a raise never gives a lower model, nor a lower effort on the same model, whatever is reachable", () => {
  const EFFORTS = ["low", "medium", "high", "xhigh", "max"]
  const TIERS = ["haiku", "sonnet", "opus"]
  const CATALOG = Object.keys(ANTHROPIC_MODEL_CATALOG)
  const tierOf = (model: string) => ANTHROPIC_MODEL_CATALOG[model as keyof typeof ANTHROPIC_MODEL_CATALOG].tier
  const effective = (decision: AnthropicProfileDecision, native: string, effort: string) => ({
    model: TIERS.indexOf(tierOf(decision.kind === "profile" ? decision.model : native)),
    effort: EFFORTS.indexOf(decision.kind === "preserve" ? effort : decision.effort),
  })
  const seed = assessTask({ request: { text: MODERATE } })
  let checked = 0
  let withheld = 0
  for (const taskType of ["implement", "debug", "design", "audit"] as const)
    for (const scope of ["single", "multistep", "multicomponent"] as const)
      for (const risks of [[], ["security"]] as TaskAssessment["risks"][])
        for (const [level, confidence] of [["SIMPLE", "MEDIUM"], ["EXPERT", "HIGH"]] as const)
          for (const from of DEMANDS)
            for (const to of DEMANDS)
              for (const native of CATALOG)
                for (const effort of EFFORTS)
                  for (let mask = 0; mask < 2 ** CATALOG.length; mask += 1) {
                    const base = { ...seed, taskType, scope, risks, level, confidence, reasoningDemand: from } as TaskAssessment
                    const raised = raiseDemand(base, to)
                    const deterministic = recommendAnthropicProfile(base)
                    const recommendation = recommendAnthropicProfile(raised)
                    assert.ok(deterministic.kind === "recommend" && recommendation.kind === "recommend")
                    const input = {
                      nativeModel: native,
                      nativeEffort: effort,
                      enabledTargets: new Set(CATALOG.filter((_, index) => (mask & (1 << index)) !== 0)),
                      unavailableTargets: new Set<string>(),
                      contextEstimate: 1_000,
                      contextLimit: 100_000,
                      serverToolSeen: false,
                    }
                    const before = effective(decideAnthropicProfile({ ...input, recommendation: deterministic }), native, effort)
                    const result = decideRaisedProfile({ ...input, recommendation }, deterministic)
                    const after = effective(result.decision, native, effort)
                    const name = JSON.stringify({ taskType, scope, risks, level, from, to, native, effort, mask, before, after })
                    assert.ok(after.model >= before.model, name)
                    if (after.model === before.model) assert.ok(after.effort >= before.effort, name)
                    checked += 1
                    if (result.withheld) withheld += 1
                  }
  assert.ok(checked > 0 && withheld > 0, "the unreachable-target case is exercised")
  assert.equal(CATALOG.length, 5)
})

test("I2: when Opus 5.5 is not enabled, a raise to it keeps the reachable deterministic profile and says so", async () => {
  const config = { ...ON, enabledTargets: new Set([HAIKU, SONNET]) }
  const complete = answered(candidate({ reasoningDemand: "very_high" }))
  const result = await routeTurn({ config, complete, native: HAIKU })
  assert.deepEqual(result.step, { kind: "override", model: SONNET, effort: "medium" })
  assert.equal(result.done.demandRaise?.withheld, true)
  assert.match(statusText("auto", result.done, null, config), /not used, because the targets available now would give a less capable model/)
})

test("I3: with the option off, a candidate changes neither the request nor the recommendation", async () => {
  const without = await routeTurn({ config: OFF })
  for (const config of [OFF, { enabledTargets: OFF.enabledTargets, contextLimit: OFF.contextLimit }]) {
    const result = await routeTurn({ config, complete: answered(candidate({ reasoningDemand: "very_high", risks: ["security"] })) })
    assert.deepEqual(result.step, without.step)
    const { semantic, ...summary } = result.summary
    assert.equal(semantic?.outcome, "candidate")
    assert.deepEqual(summary, without.summary)
  }
})

test("I4: an uncertain deterministic result still abstains, whatever the candidate says", async () => {
  const assessment = assessTask({ request: { text: UNCERTAIN } })
  assert.equal(assessment.status, "uncertain")
  assert.equal(raiseDemand(assessment, "very_high"), assessment)
  const result = await routeTurn({ text: UNCERTAIN, complete: answered(candidate({ reasoningDemand: "very_high" })) })
  assert.equal(result.calls, 1, "the candidate was requested, so its refusal is meaningful")
  assert.deepEqual(result.step, { kind: "pass" })
  assert.equal(result.summary.abstention, "UNCERTAIN")
  assert.equal(result.summary.demandRaise, undefined)
})

test("every other outcome gives exactly the deterministic profile, without a retry", async () => {
  const without = await routeTurn({})
  const cases: [string, () => Promise<unknown>][] = [
    ["invalid", answered("not json {")],
    ["invalid", answered(candidate({ reasoningDemand: "extreme" }))],
    ["timeout", async () => ({ isAnswered: false, reason: "aborted" })],
    ["timeout", () => new Promise(() => undefined)],
    ["api_error", async () => ({ isAnswered: false, reason: "api-error", status: 500 })],
    ["model_unavailable", async () => ({ isAnswered: false, reason: "api-error", status: 404 })],
    ["host_unavailable", () => Promise.reject(new Error("socket hang up"))],
  ]
  for (const [outcome, complete] of cases) {
    const result = await routeTurn({ complete })
    assert.equal(result.summary.semantic?.outcome, outcome)
    assert.equal(result.calls, 1, outcome)
    assert.deepEqual(result.step, without.step, outcome)
    assert.equal(result.summary.demandRaise, undefined, outcome)
  }
  const greeting = await routeTurn({ text: "Hello!", complete: answered(candidate({ reasoningDemand: "very_high" })) })
  assert.equal(greeting.calls, 0)
  assert.equal(greeting.summary.semantic?.outcome, "skipped_policy")
  assert.equal(greeting.summary.recommendedModel, HAIKU)
})

test("native max is still preserved, and ADVISOR shows the raise without applying it", async () => {
  const complete = answered(candidate())
  assert.deepEqual((await routeTurn({ complete, effort: "max" })).step, { kind: "pass" })
  const advisor = await routeTurn({ complete, mode: "advisor" })
  assert.deepEqual(advisor.step, { kind: "pass" })
  assert.equal(advisor.summary.recommendedEffort, "high")
  assert.match(statusText("advisor", advisor.done, null, ON), /demand raised by Haiku 5\.5: moderate to high/)
})

test("the status text says what may be applied, and keeps the SHADOW wording when routing is off", async () => {
  const { summary } = await routeTurn({ complete: answered(candidate({ risks: ["security"] })) })
  const semantic = summary.semantic as SemanticTurnSummary
  assert.match(describeSemanticTurn(semantic, "routing") ?? "", /^Latest turn semantic assessment \(only a higher demand can be applied\): demand raise/)
  assert.match(describeSemanticTurn(semantic) ?? "", /^Latest turn semantic SHADOW \(hypothetical, not applied\): demand raise/)
  const shadow = new SemanticShadow()
  assert.match(describeSemanticState("routing", shadow), /^Semantic routing: on\. .*scope, risks and task type are never applied\./)
  assert.match(describeSemanticState("shadow", shadow), /routing is unchanged/)
  assert.match(describeSemanticState("off", shadow), /^Semantic SHADOW: off/)
})
