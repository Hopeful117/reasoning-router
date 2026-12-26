/** Story 0043 Stage B harness against a loopback fake Messages API. No provider request is possible here. */
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs"
import { createServer, type IncomingHttpHeaders, type ServerResponse } from "node:http"
import type { AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test, { type TestContext } from "node:test"
import { buildSemanticPrompt } from "../src/adapters/claude-desktop/semantic-shadow.ts"
import { replay } from "../scripts/semantic-evaluation/replay.ts"
import {
  assertOriginAllowed, assertOutsideRepository, LIMITS, LIVE_AUTHORIZATION, LIVE_ORIGIN, loadCases, MAX_TOKENS, readCandidates, readLedger,
  runCampaign, selectCases, sha256, type CampaignOptions, type CaseLabel, type EvaluationCase, type Limits,
} from "../scripts/semantic-evaluation/stage-b.ts"

const ROOT = join(import.meta.dirname, "..")
const KEY = "sk-ant-test-SENTINEL"
const CANDIDATE = { taskType: "debug", reasoningDemand: "high", scope: "single", risks: ["correctness"], uncertainty: [] }
const USAGE = { input_tokens: 330, output_tokens: 90, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }

const LABEL: CaseLabel = {
  task_allowed: ["debug"], demand_allowed: ["high"], scope_allowed: ["single"], risks_required: [], risks_allowed: [], raise: "not_scored", context: false,
}
const evaluationCase = (id: string, request = `Synthetic request ${id}.`, label: Partial<CaseLabel> = {}): EvaluationCase =>
  ({ id, cat: "test", lang: "EN", request, label: { ...LABEL, ...label } })
const casesOf = (n: number) => Array.from({ length: n }, (_, i) => evaluationCase(`T${i + 1}`))

type Hit = { path: string; headers: IncomingHttpHeaders; body: Record<string, unknown> }
type Reply = (res: ServerResponse, index: number) => void

const json = (res: ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { "content-type": "application/json", "request-id": "req_fake" })
  res.end(JSON.stringify(body))
}
const message = (overrides: Record<string, unknown> = {}) => ({
  type: "message", role: "assistant", model: "claude-haiku-5-5", stop_reason: "end_turn", usage: USAGE,
  content: [{ type: "thinking", thinking: "", signature: "fake" }, { type: "text", text: JSON.stringify(CANDIDATE) }],
  ...overrides,
})
const ok: Reply = (res) => json(res, 200, message())
const replyWith = (overrides: Record<string, unknown>): Reply => (res) => json(res, 200, message(overrides))
const silent: Reply = () => undefined

function temporaryDirectory(t: TestContext): string {
  const directory = mkdtempSync(join(tmpdir(), "rr-stage-b-"))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  return directory
}

async function setup(t: TestContext, reply: Reply) {
  const hits: Hit[] = []
  const server = createServer((req, res) => {
    let raw = ""
    req.on("data", (chunk) => { raw += chunk })
    req.on("end", () => {
      hits.push({ path: req.url ?? "", headers: req.headers, body: JSON.parse(raw || "{}") })
      reply(res, hits.length)
    })
  })
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  t.after(() => { server.close(); server.closeAllConnections() })
  const directory = join(temporaryDirectory(t), "campaign")
  const run = (cases: EvaluationCase[], limits: Partial<Limits> = {}, extra: Partial<CampaignOptions> = {}) => runCampaign({
    cases, datasetSha256: "test", origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, apiKey: KEY, directory,
    limits: { ...LIMITS, ...limits }, ...extra,
  })
  return { hits, directory, run }
}

test("sends each case once, with the content the native path serializes", async (t) => {
  const { hits, directory, run } = await setup(t, ok)
  const cases = casesOf(3)
  const summary = await run(cases)
  assert.deepEqual(summary, {
    planned: 3, dispatched: 3, neverSent: [], outcomes: { valid: 3 }, chargedInputTokens: 990, chargedOutputTokens: 270, usageUnknown: 0, stopped: null,
  })
  assert.equal(hits.length, 3)
  for (const [index, hit] of hits.entries()) {
    assert.equal(hit.path, "/v1/messages")
    assert.equal(hit.headers.authorization, `Bearer ${KEY}`)
    assert.equal(hit.headers["anthropic-version"], "2026-10-21")
    // Exact equality also proves that no tool, system, thinking or streaming field is sent.
    assert.deepEqual(hit.body, {
      model: "claude-haiku-5-5",
      max_tokens: 2304,
      output_config: { effort: "low" },
      messages: [{ role: "user", content: buildSemanticPrompt(cases[index]!.request, undefined) }],
    })
  }
  assert.equal(readCandidates(directory).size, 3)
})

test("the ledger holds no key, request or candidate text, and files are private", async (t) => {
  const { directory, run } = await setup(t, (res) => json(res, 400, { type: "error", error: { type: "invalid_request_error", message: "quoted Synthetic request" } }))
  await run(casesOf(1))
  const ledger = readFileSync(join(directory, "ledger.jsonl"), "utf8")
  assert.match(ledger, /invalid_request_error/)
  assert.doesNotMatch(ledger, /SENTINEL|Synthetic request|taskType/)
  assert.equal(statSync(join(directory, "ledger.jsonl")).mode & 0o077, 0)
})

test("the request ceiling blocks the next request before it is sent", async (t) => {
  const { hits, run } = await setup(t, ok)
  const summary = await run(casesOf(31))
  assert.equal(summary.stopped, "request_ceiling")
  assert.equal(hits.length, 30)
  assert.deepEqual(summary.neverSent, ["T31"])
})

test("limits can be lowered but never raised", async (t) => {
  const { hits, run } = await setup(t, ok)
  await assert.rejects(run(casesOf(1), { maxRequests: 31 }), /maxRequests=31/)
  await assert.rejects(run(casesOf(1), { maxOutputTokens: 8_001 }), /maxOutputTokens/)
  assert.equal(hits.length, 0)
})

test("the token ceilings stop the campaign on reported usage", async (t) => {
  const { hits, run } = await setup(t, replyWith({ usage: { ...USAGE, output_tokens: 100 } }))
  const summary = await run(casesOf(5), { maxOutputTokens: 200 })
  assert.equal(summary.stopped, "token_ceiling")
  assert.equal(hits.length, 2)

  const cached = await setup(t, replyWith({ usage: { ...USAGE, input_tokens: 0, cache_read_input_tokens: 300 } }))
  assert.equal((await cached.run(casesOf(5), { maxInputTokens: 500 })).stopped, "token_ceiling")
  assert.equal(cached.hits.length, 2)
})

const stops: [string, Reply][] = [
  ["http_error", (res) => json(res, 500, { type: "error", error: { type: "api_error" } })],
  ["http_error", (res) => json(res, 429, { type: "error", error: { type: "rate_limit_error" } })],
  ["redirect", (res) => { res.writeHead(307, { location: "/elsewhere" }); res.end() }],
  ["network_error", (res) => { res.destroy() }],
  ["unreadable_response", (res) => { res.writeHead(200); res.end("<html>") }],
  ["unexpected_block", replyWith({ stop_reason: "tool_use", content: [{ type: "tool_use", id: "t", name: "x", input: {} }] })],
  ["refusal", replyWith({ stop_reason: "refusal", content: [] })],
  ["model_mismatch", replyWith({ model: "claude-opus-5-6" })],
  ["usage_missing", replyWith({ usage: undefined })],
]
for (const [reason, reply] of stops) {
  test(`stops at the first ${reason}, without a retry (${stops.findIndex((s) => s[1] === reply) + 1})`, async (t) => {
    const { hits, run } = await setup(t, reply)
    const summary = await run(casesOf(3))
    assert.equal(summary.stopped, reason)
    assert.equal(hits.length, 1)
    assert.deepEqual(summary.neverSent, ["T2", "T3"])
  })
}

test("two consecutive timeouts stop the campaign and are charged at the full reservation", async (t) => {
  const { hits, run } = await setup(t, silent)
  const summary = await run(casesOf(3), { timeoutMs: 100 })
  assert.equal(summary.stopped, "consecutive_timeouts")
  assert.equal(hits.length, 2)
  assert.equal(summary.usageUnknown, 2)
  assert.equal(summary.chargedOutputTokens, 2 * MAX_TOKENS)
})

test("separated timeouts do not stop, and the deadline also covers a stalled body", async (t) => {
  const { hits, directory, run } = await setup(t, (res, index) => {
    if (index % 2 === 0) return ok(res, index)
    res.writeHead(200, { "content-type": "application/json" })
    res.write("{")
  })
  const summary = await run(casesOf(4), { timeoutMs: 300 })
  assert.equal(summary.stopped, null)
  assert.deepEqual(summary.outcomes, { timeout: 2, valid: 2 })
  assert.equal(hits.length, 4)
  assert.deepEqual([...readCandidates(directory).keys()], ["T2", "T4"])
})

test("invalid and truncated candidates are recorded and the campaign goes on", async (t) => {
  const { run } = await setup(t, (res, index) => index === 1
    ? json(res, 200, message({ content: [{ type: "text", text: "not json" }] }))
    : index === 2 ? json(res, 200, message({ stop_reason: "max_tokens", content: [{ type: "thinking", thinking: "", signature: "x" }] })) : ok(res, index))
  assert.deepEqual((await run(casesOf(3))).outcomes, { invalid: 1, truncated: 1, valid: 1 })
})

test("relaunching never resets the budget or resends a case", async (t) => {
  const { hits, directory, run } = await setup(t, (res, index) => index === 2 ? json(res, 500, {}) : ok(res, index))
  assert.equal((await run(casesOf(4))).stopped, "http_error")
  await assert.rejects(run(casesOf(4)), /must be explicit/)
  await assert.rejects(run(casesOf(4), {}, { resume: true, datasetSha256: "other" }), /another dataset/)
  assert.equal(hits.length, 2)

  const resumed = await run(casesOf(4), { maxRequests: 3 }, { resume: true })
  assert.equal(resumed.stopped, "request_ceiling")
  assert.equal(hits.length, 3)
  assert.deepEqual(readLedger(directory).flatMap((row) => row.type === "dispatch" ? [row.caseId] : []), ["T1", "T2", "T3"])
})

test("a dispatch is on disk before the request arrives, and a second concurrent run is refused", async (t) => {
  let seen: string[] = []
  let concurrent: Promise<unknown> | undefined
  const context = await setup(t, (res, index) => {
    seen = readLedger(context.directory).map((row) => row.type)
    concurrent = context.run(casesOf(1), {}, { resume: true }).then(() => "ran", (error: NodeJS.ErrnoException) => error.code)
    void concurrent.then(() => ok(res, index))
  })
  await context.run(casesOf(1))
  assert.deepEqual(seen, ["campaign", "dispatch"])
  assert.equal(await concurrent, "EEXIST")
  assert.equal(context.hits.length, 1)
})

test("live use needs a recorded authorization that matches the dataset and the limit", () => {
  const authorization = { datasetSha256: "a", maxRequests: 25, approvedOn: "2026-01-01", reference: "test" }
  assert.throws(() => assertOriginAllowed(LIVE_ORIGIN, "a", 25, null), /not authorized/)
  assert.throws(() => assertOriginAllowed(LIVE_ORIGIN, "b", 25, authorization), /another dataset/)
  assert.throws(() => assertOriginAllowed(LIVE_ORIGIN, "a", 26, authorization), /above the recorded/)
  assert.doesNotThrow(() => assertOriginAllowed(LIVE_ORIGIN, "a", 25, authorization))
  for (const origin of ["https://example.com", "http://127.0.0.1.example.com:80", "http://localhost:1", `${LIVE_ORIGIN}/`]) {
    assert.throws(() => assertOriginAllowed(origin, "a", 1, authorization), /refusing origin/)
  }
  assert.equal(LIVE_AUTHORIZATION, null, "recording an authorization must update this test on purpose")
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
  assert.deepEqual(selectCases(loadCases(path, sha256(content))).map((c) => c.id), ["S1"])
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
