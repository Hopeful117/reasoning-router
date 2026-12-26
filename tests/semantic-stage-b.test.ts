/** Story 0043 Stage B harness with a stand-in for Claude Code. No process or provider request is started here. */
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test, { type TestContext } from "node:test"
import { buildSemanticPrompt, type CompleteArgs } from "../src/adapters/claude-desktop/semantic-shadow.ts"
import { assertSubscriptionSignIn, claudeComplete, parseOutput, LOGIN_DIRECTORY, signedInEnvironment, type HostReply } from "../scripts/semantic-evaluation/claude-host.ts"
import { scoreDemandRouting } from "../scripts/semantic-evaluation/demand-routing.ts"
import { replay } from "../scripts/semantic-evaluation/replay.ts"
import {
  assertLiveAuthorized, assertOutsideRepository, classify, LIMITS, LIVE_AUTHORIZATION, loadCases, MAX_TOKENS, readCandidates, readLedger,
  runCampaign, sha256, type CampaignOptions, type CaseLabel, type EvaluationCase, type Limits,
} from "../scripts/semantic-evaluation/stage-b.ts"

const ROOT = join(import.meta.dirname, "..")
const CANDIDATE = { taskType: "debug", reasoningDemand: "high", scope: "single", risks: ["correctness"], uncertainty: [] }
const USAGE = { input_tokens: 330, output_tokens: 90, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }

const LABEL: CaseLabel = {
  task_allowed: ["debug"], demand_allowed: ["high"], scope_allowed: ["single"], risks_required: [], risks_allowed: [], raise: "not_scored", context: false,
}
const evaluationCase = (id: string, request = `Synthetic request ${id}.`, label: Partial<CaseLabel> = {}): EvaluationCase =>
  ({ id, cat: "test", lang: "EN", request, label: { ...LABEL, ...label } })
const casesOf = (n: number) => Array.from({ length: n }, (_, i) => evaluationCase(`T${i + 1}`))

type Reply = (index: number) => HostReply | Promise<HostReply>

const host = (result: unknown, extra: Partial<HostReply> = {}): HostReply => ({ result, turns: 0, keySource: "none", ...extra })
/** The result shapes observed from `$.model.complete` with Claude Code 2.1.358. */
const answered = (overrides: Record<string, unknown> = {}) =>
  host({ isAnswered: true, text: JSON.stringify(CANDIDATE), usage: USAGE, model: "claude-haiku-5-5", ...overrides })
const NO_USAGE = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
const failed = (status: number, error: string) => host({ isAnswered: false, reason: "api-error", status, error, usage: NO_USAGE })
const empty = (outputTokens = 5) => host({ isAnswered: false, reason: "empty-reply", usage: { ...USAGE, output_tokens: outputTokens } })
const aborted = host({ isAnswered: false, reason: "aborted", usage: NO_USAGE })
const ok: Reply = () => answered()

function temporaryDirectory(t: TestContext): string {
  const directory = mkdtempSync(join(tmpdir(), "rr-stage-b-"))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  return directory
}

function setup(t: TestContext, reply: Reply) {
  const calls: CompleteArgs[] = []
  const directory = join(temporaryDirectory(t), "campaign")
  const run = (cases: EvaluationCase[], limits: Partial<Limits> = {}, extra: Partial<CampaignOptions> = {}) => runCampaign({
    cases, datasetSha256: "test", target: "fake", claudeVersion: "test", directory,
    complete: async (args) => { calls.push(args); return reply(calls.length) },
    limits: { ...LIMITS, ...limits }, ...extra,
  })
  return { calls, directory, run }
}

test("makes one call per case, with the production arguments", async (t) => {
  const { calls, directory, run } = setup(t, ok)
  const cases = casesOf(3)
  const summary = await run(cases)
  assert.deepEqual(summary, {
    planned: 3, dispatched: 3, neverSent: [], outcomes: { valid: 3 }, chargedInputTokens: 990, chargedOutputTokens: 270, usageUnknown: 0, stopped: null,
  })
  assert.deepEqual(calls, cases.map((c) => (
    { model: "claude-haiku-5-5", effort: "low", prompt: buildSemanticPrompt(c.request, undefined), maxTokens: 256, timeoutMs: 30_000 }
  )))
  assert.equal(readCandidates(directory).size, 3)
})

test("the ledger holds no request, candidate or host text, and files are private", async (t) => {
  const { directory, run } = setup(t, (index) => index === 1 ? answered() : failed(400, "quoted Synthetic request"))
  await run(casesOf(2))
  const ledger = readFileSync(join(directory, "ledger.jsonl"), "utf8")
  assert.match(ledger, /"httpStatus":400/)
  assert.doesNotMatch(ledger, /Synthetic request|taskType/)
  for (const file of ["ledger.jsonl", "candidates.jsonl"]) assert.equal(statSync(join(directory, file)).mode & 0o077, 0)
})

test("the call ceiling blocks the next call before it starts", async (t) => {
  const { calls, run } = setup(t, ok)
  const summary = await run(casesOf(LIMITS.maxCalls + 1))
  assert.equal(summary.stopped, "call_ceiling")
  assert.equal(calls.length, LIMITS.maxCalls)
  assert.deepEqual(summary.neverSent, [`T${LIMITS.maxCalls + 1}`])
})

test("limits can be lowered but never raised", async (t) => {
  const { calls, run } = setup(t, ok)
  await assert.rejects(run(casesOf(1), { maxCalls: LIMITS.maxCalls + 1 }), /maxCalls=41/)
  await assert.rejects(run(casesOf(1), { maxOutputTokens: 60_001 }), /maxOutputTokens/)
  assert.equal(calls.length, 0)
})

test("the token ceilings stop the campaign on reported usage", async (t) => {
  const { calls, run } = setup(t, () => answered({ usage: { ...USAGE, output_tokens: 100 } }))
  const summary = await run(casesOf(5), { maxOutputTokens: 200 })
  assert.equal(summary.stopped, "token_ceiling")
  assert.equal(calls.length, 2)

  const cached = setup(t, () => answered({ usage: { ...USAGE, input_tokens: 0, cache_read_input_tokens: 300 } }))
  assert.equal((await cached.run(casesOf(5), { maxInputTokens: 500 })).stopped, "token_ceiling")
  assert.equal(cached.calls.length, 2)
})

const stops: [string, HostReply][] = [
  ["api_error", failed(500, "server_error")],
  ["api_error", failed(429, "rate_limit")],
  ["api_error", failed(401, "authentication_failed")],
  ["empty_reply", empty()],
  ["usage_missing", answered({ usage: undefined })],
  ["host_failure", host(undefined)],
  ["host_failure", host({ isAnswered: false, reason: "threw" })],
  ["primary_turn", host(undefined, { turns: 1 })],
]
for (const [index, [reason, reply]] of stops.entries()) {
  test(`stops at the first ${reason}, without another call (${index + 1})`, async (t) => {
    const { calls, run } = setup(t, () => reply)
    const summary = await run(casesOf(3))
    assert.equal(summary.stopped, reason)
    assert.equal(calls.length, 1)
    assert.deepEqual(summary.neverSent, ["T2", "T3"])
  })
}

test("two consecutive timeouts stop the campaign and are charged at the full reservation", async (t) => {
  const { calls, run } = setup(t, () => aborted)
  const summary = await run(casesOf(3))
  assert.equal(summary.stopped, "consecutive_timeouts")
  assert.equal(calls.length, 2)
  assert.equal(summary.usageUnknown, 2)
  assert.equal(summary.chargedOutputTokens, 2 * MAX_TOKENS)
})

test("separated timeouts do not stop", async (t) => {
  const { directory, run } = setup(t, (index) => index % 2 === 0 ? answered() : aborted)
  const summary = await run(casesOf(4))
  assert.equal(summary.stopped, null)
  assert.deepEqual(summary.outcomes, { timeout: 2, valid: 2 })
  assert.deepEqual([...readCandidates(directory).keys()], ["T2", "T4"])
})

test("invalid and truncated candidates are recorded and the campaign goes on", async (t) => {
  const { run } = setup(t, (index) => index === 1 ? answered({ text: "not json" }) : index === 2 ? empty(MAX_TOKENS) : answered())
  assert.deepEqual((await run(casesOf(3))).outcomes, { invalid: 1, truncated: 1, valid: 1 })
})

test("relaunching never resets the budget or resends a case", async (t) => {
  const { calls, directory, run } = setup(t, (index) => index === 2 ? failed(500, "server_error") : answered())
  assert.equal((await run(casesOf(4))).stopped, "api_error")
  await assert.rejects(run(casesOf(4)), /must be explicit/)
  await assert.rejects(run(casesOf(4), {}, { resume: true, datasetSha256: "other" }), /another dataset/)
  assert.equal(calls.length, 2)

  const resumed = await run(casesOf(4), { maxCalls: 3 }, { resume: true })
  assert.equal(resumed.stopped, "call_ceiling")
  assert.equal(calls.length, 3)
  assert.deepEqual(readLedger(directory).flatMap((row) => row.type === "dispatch" ? [row.caseId] : []), ["T1", "T2", "T3"])
})

test("a dispatch is on disk before the call starts, and a second concurrent run is refused", async (t) => {
  let seen: string[] = []
  let concurrent: Promise<unknown> | undefined
  const context: ReturnType<typeof setup> = setup(t, async () => {
    seen = readLedger(context.directory).map((row) => row.type)
    concurrent = context.run(casesOf(1), {}, { resume: true }).then(() => "ran", (error: NodeJS.ErrnoException) => error.code)
    await concurrent
    return answered()
  })
  await context.run(casesOf(1))
  assert.deepEqual(seen, ["campaign", "dispatch"])
  assert.equal(await concurrent, "EEXIST")
  assert.equal(context.calls.length, 1)
})

test("live use needs a recorded authorization that matches the dataset and the limit", async (t) => {
  const authorization = { datasetSha256: "a", maxCalls: 25, approvedOn: "2026-01-01", reference: "test" }
  assert.throws(() => assertLiveAuthorized("a", 25, null), /not authorized/)
  assert.throws(() => assertLiveAuthorized("b", 25, authorization), /another dataset/)
  assert.throws(() => assertLiveAuthorized("a", 26, authorization), /above the recorded/)
  assert.doesNotThrow(() => assertLiveAuthorized("a", 25, authorization))
  assert.deepEqual([LIVE_AUTHORIZATION?.reference, LIVE_AUTHORIZATION?.maxCalls], ["Story 0045 §6: one campaign", 40], "changing the authorization must update this test on purpose")
  const { calls, run } = setup(t, ok)
  await assert.rejects(run(casesOf(1), {}, { target: "live" }), /another dataset/)
  assert.equal(calls.length, 0)
})

test("a signed-in run cannot select a key, another endpoint or a cloud provider", () => {
  assert.deepEqual(signedInEnvironment({
    PATH: "/bin", HOME: "/home/x", CLAUDE_CONFIG_DIR: "/c", ANTHROPIC_API_KEY: "k", ANTHROPIC_AUTH_TOKEN: "t", ANTHROPIC_BASE_URL: "u",
    CLAUDE_CODE_USE_BEDROCK: "1", CLAUDE_CODE_EXTRA_BODY: "{}", CLAUDE_CODE_MAX_OUTPUT_TOKENS: "9",
    CLAUDE_CODE_OAUTH_TOKEN: "t",
  }), { PATH: "/bin", HOME: "/home/x", CLAUDE_CONFIG_DIR: LOGIN_DIRECTORY })
  const status = (authMethod: string, loggedIn = true, apiProvider = "firstParty") => JSON.stringify({ loggedIn, authMethod, apiProvider, email: "x" })
  assert.equal(assertSubscriptionSignIn(status("claude.ai")), "claude.ai")
  for (const refused of [status("api_key"), status("oauth_token"), status("none", false), status("claude.ai", true, "bedrock"), ""]) {
    assert.throws(() => assertSubscriptionSignIn(refused), /claude/)
  }
})

test("a live reply that did not use the subscription is an outcome that stops the campaign", () => {
  assert.equal(classify(answered(), "live").outcome, "valid")
  assert.equal(classify({ ...answered(), keySource: "ANTHROPIC_API_KEY" }, "live").outcome, "unexpected_credential")
  assert.equal(classify({ ...answered(), keySource: undefined }, "live").outcome, "unexpected_credential")
})

test("a fake run accepts only a loopback address", async () => {
  for (const url of ["https://api.anthropic.com", "http://127.0.0.1.example.com:80", "http://localhost:1"]) {
    await assert.rejects(claudeComplete(url)({ model: "m", effort: "low", prompt: "p", maxTokens: 1, timeoutMs: 1 }), /refusing/)
  }
})

test("the plugin relays one call unchanged, and its result is read back from the process output", async () => {
  const handlers = new Map<string, (...args: unknown[]) => Promise<{ text: string }>>()
  const { register } = await import(join(ROOT, "scripts/semantic-evaluation/claude-plugin/hooks/register.js")) as { register: (on: unknown) => void }
  register((name: string, ...rest: unknown[]) => { handlers.set(name, rest.at(-1) as never) })
  const args = { prompt: "« é » 100% : \n<ok>" }
  const result = { isAnswered: true, text: "a:END «é» %" }
  const received: unknown[] = []
  const complete = async (value: unknown) => { received.push(value); return result }
  const { text } = await handlers.get("command.run")!({ model: { complete } }, { args: encodeURIComponent(JSON.stringify(args)) })
  assert.deepEqual(received, [args])

  const output = (end: object) => [{ type: "system", subtype: "init", apiKeySource: "none" }, { type: "result", ...end }].map((e) => JSON.stringify(e)).join("\n")
  assert.deepEqual(parseOutput(output({ num_turns: 0, result: `story-0043-stage-b: ${text}` })), { result, turns: 0, keySource: "none" })
  assert.deepEqual(parseOutput(output({ num_turns: 1, result: "an ordinary answer" })), { result: undefined, turns: 1, keySource: "none" })
  assert.deepEqual(parseOutput("not json"), { result: undefined, turns: 0, keySource: undefined })
})

test("campaign files are refused inside the repository, including through a link", (t) => {
  const link = join(temporaryDirectory(t), "link")
  symlinkSync(ROOT, link)
  assert.throws(() => assertOutsideRepository(join(ROOT, "data/new")), /outside the repository/)
  assert.throws(() => assertOutsideRepository(join(link, "data/new")), /outside the repository/)
  assert.throws(() => assertOutsideRepository(ROOT), /outside the repository/)
  assert.doesNotThrow(() => assertOutsideRepository(join(tmpdir(), "elsewhere")))
})

test("the dataset is accepted only with the expected hash, and context cases are left out", (t) => {
  const path = join(temporaryDirectory(t), "cases.json")
  const content = JSON.stringify([evaluationCase("S1"), evaluationCase("C1"), evaluationCase("G2")])
  writeFileSync(path, content)
  assert.throws(() => loadCases(path), /hash mismatch/)
  const loaded = loadCases(path, { [sha256(content)]: { story: "test", excluded: ["C1", "G2"], directory: "/unused" } })
  assert.deepEqual(loaded.cases.map((c) => c.id), ["S1"])
})

test("the command line refuses a modified dataset", (t) => {
  const path = join(temporaryDirectory(t), "cases.json")
  writeFileSync(path, "[]")
  const result = spawnSync(process.execPath, ["--experimental-strip-types", "scripts/semantic-evaluation/cli.ts", "run", "--cases", path, "--live"], { cwd: ROOT, encoding: "utf8" })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /hash mismatch/)
})

test("replay reports each measure with its denominator and separates B from C", () => {
  const cases = [
    // Uncertain class A: the candidate names the task and a required risk that enrichment cannot deliver (F5).
    evaluationCase("U1", "Each retry sends the payment again, and some customers see two charges.", { risks_required: ["correctness"], risks_allowed: ["correctness"], raise: "raise_allowed" }),
    // Assessed and invoked, no raise allowed: the candidate's demand causes an unnecessary escalation.
    evaluationCase("N1", "Write a unit test for the date parser.", { task_allowed: ["implement"], demand_allowed: ["moderate"], raise: "no_raise" }),
    // Assessed with a deterministic risk, so skipped by the policy: a demand raise is missed (F1).
    evaluationCase("K1", "Supprime la table des commandes archivées avant la fin de la migration.", { task_allowed: ["implement"], demand_allowed: ["high"], risks_required: ["data_loss"], risks_allowed: ["data_loss"], raise: "raise_allowed" }),
    // Null labels are not scored.
    evaluationCase("X1", "Restart the service that the team deployed yesterday.", { task_allowed: null, demand_allowed: null, scope_allowed: null, risks_required: null, risks_allowed: null }),
    evaluationCase("Z1"),
  ]
  const answer = (overrides: object) => JSON.stringify({ ...CANDIDATE, ...overrides })
  const report = replay(cases, new Map([
    ["U1", answer({})],
    ["N1", answer({ taskType: "implement", risks: [] })],
    ["K1", answer({ taskType: "implement", risks: ["data_loss", "security"] })],
    ["X1", answer({ risks: ["concurrency"] })],
    ["Z1", "not json"],
  ]))
  assert.deepEqual(report.candidates, { valid: 4, of: 5, withoutCandidate: ["Z1"] })
  assert.deepEqual(report.analytical.task, { candidate: { n: 3, of: 3, ids: ["U1", "N1", "K1"] }, deterministic: { n: 2, of: 3, ids: ["N1", "K1"] } })
  assert.deepEqual(report.analytical.demand.candidate, { n: 2, of: 3, ids: ["U1", "K1"] })
  assert.deepEqual(report.risks.requiredRecall.candidate, { n: 2, of: 2, ids: ["U1:correctness", "K1:data_loss"] })
  assert.deepEqual(report.risks.requiredRecall.enriched, { n: 1, of: 2, ids: ["K1:data_loss"] })
  assert.deepEqual(report.risks.requiredFoundButNotDelivered.ids, ["U1:correctness"])
  assert.deepEqual(report.risks.candidateOutsideAllowed, { n: 1, of: 3, ids: ["K1"] })
  assert.deepEqual(report.risks.incorrectAdmissions, { n: 1, of: 1, ids: ["K1:security"] })
  assert.deepEqual(report.activation.usefulFindings, [
    { id: "U1", findings: ["task", "risk"], invoked: true },
    { id: "K1", findings: ["demand"], invoked: false },
  ])
  assert.deepEqual(report.activation.usefulMissed, { n: 1, of: 2, ids: ["K1"] })
  assert.deepEqual(report.resolution.unscored, ["X1"])
  assert.deepEqual(report.resolution.correctTaskAndDemand, { n: 1, of: 1, ids: ["U1"] })
  assert.deepEqual(report.hypotheticalRouting.systematic.changes.ids, ["N1", "K1"])
  assert.deepEqual(report.hypotheticalRouting.selective.changes.ids, ["N1"])
  assert.deepEqual(report.hypotheticalRouting.selective.unnecessaryEscalation, { n: 1, of: 1, ids: ["N1"] })
})

test("the Story 0044 dataset is the frozen one, and every scored case could be routed", () => {
  const { dataset, cases } = loadCases(join(ROOT, "scripts/semantic-evaluation/story-0044-cases.json"))
  assert.equal(dataset.story, "0044")
  assert.equal(cases.length, 22)
  const same = new Map(cases.map((c) => [c.id, JSON.stringify({ ...CANDIDATE, reasoningDemand: "minimal", risks: [] })]))
  const { routable, corrected, needlessChanges, changes } = scoreDemandRouting(cases, same)
  // A candidate that never raises changes nothing: 12 underestimated cases stay uncorrected.
  assert.deepEqual([routable, corrected.n, corrected.of, needlessChanges.n, needlessChanges.of, changes.length], [22, 0, 12, 0, 10, 0])
})

test("demand routing counts corrections and needless changes, and ignores candidate risks", () => {
  const cases = [
    evaluationCase("LOW", "Write a parser for arithmetic expressions with operator precedence.", { demand_allowed: ["high"] }),
    evaluationCase("OVER", "Write a parser for dates.", { demand_allowed: ["high"] }),
    evaluationCase("FINE", "Write a function that adds two numbers.", { demand_allowed: ["low", "moderate"] }),
    evaluationCase("RISK", "Write a function that parses dates.", { demand_allowed: ["low", "moderate"] }),
    evaluationCase("UNCERTAIN", "Restart the service that the team deployed yesterday.", { demand_allowed: ["high"] }),
  ]
  const answer = (reasoningDemand: string, risks: string[] = []) => JSON.stringify({ ...CANDIDATE, reasoningDemand, risks })
  const score = scoreDemandRouting(cases, new Map([
    ["LOW", answer("high")], ["OVER", answer("very_high")], ["FINE", answer("high")], ["RISK", answer("moderate", ["security", "data_loss"])], ["UNCERTAIN", answer("high")],
  ]))
  assert.equal(score.routable, 4)
  assert.deepEqual(score.corrected, { n: 1, of: 2, ids: ["LOW"] })
  assert.deepEqual(score.needlessChanges, { n: 1, of: 2, ids: ["FINE"] })
  assert.deepEqual(score.aboveAllowed.ids, ["OVER", "FINE"])
  assert.deepEqual(score.changes[0], { id: "LOW", demand: "moderate -> high", profile: "claude-sonnet-5-5 medium -> claude-sonnet-5-5 high" })
  assert.deepEqual(score.changes.map((c) => c.id), ["LOW", "OVER", "FINE"])
})
