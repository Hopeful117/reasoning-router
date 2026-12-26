/**
 * Stories 0043 (Stage B) and 0044 (Increment 0): candidate-only campaign through Claude Code. Evaluation tooling, never bundled.
 *
 * One call per selected case, sequential, never repeated. Every limit is checked before a call, and every
 * dispatch is written to the ledger before it starts, so a crash or a second launch cannot reset the
 * count. Live runs stay refused while `LIVE_AUTHORIZATION` is null; recording an authorization is a
 * reviewed change to this file.
 *
 * The limit counts calls. Claude Code may send up to three provider requests for one call when the
 * provider fails, and a retry that succeeds is not visible here (accepted by the owner, 2026-12-26).
 */
import { createHash } from "node:crypto"
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, realpathSync, rmSync, writeSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, join, relative, resolve, sep } from "node:path"
import {
  buildSemanticPrompt,
  readUsage,
  SEMANTIC_EFFORT,
  SEMANTIC_MAX_TOKENS,
  SEMANTIC_MODEL,
  type CompleteArgs,
  type SemanticUsage,
} from "../../src/adapters/claude-desktop/semantic-shadow.ts"
import { parseSemanticCandidate } from "../../src/core/semantic-assessment.ts"
import type { Complete, HostReply } from "./claude-host.ts"

const REPOSITORY = resolve(import.meta.dirname, "../..")

/** `directory`: the live ledger has one fixed place per dataset, so another directory cannot reset the budget. */
export type Dataset = { story: string; excluded: readonly string[]; directory: string }
const liveDirectory = (name: string) => join(homedir(), ".reasoning-router", name)

/** Frozen datasets by SHA-256. A label change is a new version with its own hash. */
export const DATASETS: Readonly<Record<string, Dataset>> = {
  // v2 (owner label review, 2026-12-26). §16.1: no prior turns exist for the excluded cases.
  b6ea7ca3188393c6725c34e299251c615ec332b48db46dea3efd200f33ebe6aa: {
    story: "0043", excluded: ["C1", "C2", "C3", "G1", "G2"], directory: liveDirectory("story-0043-stage-b"),
  },
  // `story-0044-cases.json`. The deterministic result is uncertain for the excluded cases, so they have no profile to raise.
  "2aa37e5290c9a80ff1aec83c99578c6fe89111a0cce27a9e94bb0b02f62d5a59": {
    story: "0044", excluded: ["H7", "E10b"], directory: liveDirectory("story-0044-increment-0"),
  },
  // `data/semantic-evaluation/story0045/risk-transmission-cases-v1.json`. Its invented candidates are not used by a campaign.
  e9e48619cb029ce90d860940c114618b165cfaa3b927be8c028a683473bb5f0f: {
    story: "0045", excluded: [], directory: liveDirectory("story-0045-campaign"),
  },
}

/**
 * Claude Code adds 2048 tokens to the plugin's 256 (Story 0035; observed again on 2.1.358). Haiku 5.5
 * thinks by default and thinking counts toward this budget.
 */
export const HOST_HEADROOM_TOKENS = 2048
export const MAX_TOKENS = SEMANTIC_MAX_TOKENS + HOST_HEADROOM_TOKENS

export type LiveAuthorization = { datasetSha256: string; maxCalls: number; approvedOn: string; reference: string }
/** Null would mean that no live campaign is authorized. Only the owner's explicit approval may be recorded here. */
export const LIVE_AUTHORIZATION: LiveAuthorization | null = {
  datasetSha256: "e9e48619cb029ce90d860940c114618b165cfaa3b927be8c028a683473bb5f0f",
  maxCalls: 40,
  approvedOn: "2026-12-26",
  reference: "Story 0045 §6: one campaign",
}

export type Limits = {
  maxCalls: number
  timeoutMs: number
  maxInputTokens: number
  maxOutputTokens: number
  maxConsecutiveTimeouts: number
}
/** §16.5 and the owner decisions of 2026-12-26 (25 calls, then 40 for Story 0045). These are also upper bounds: a run may lower them, never raise them. */
export const LIMITS: Readonly<Limits> = {
  maxCalls: 40,
  timeoutMs: 30_000,
  maxInputTokens: 30_000,
  maxOutputTokens: 60_000,
  maxConsecutiveTimeouts: 2,
}
/** Input tokens charged to the budget when a call's real usage is unknown (§16.5 estimate, upper end). */
export const RESERVED_INPUT_TOKENS = 400

export type CaseLabel = {
  task_allowed: string[] | null
  demand_allowed: string[] | null
  scope_allowed: string[] | null
  risks_required: string[] | null
  risks_allowed: string[] | null
  raise: "raise_allowed" | "no_raise" | "not_scored"
  context: boolean
}
export type EvaluationCase = { id: string; cat: string; lang: string; request: string; label: CaseLabel }

export type StopReason =
  | "call_ceiling" | "token_ceiling" | "api_error" | "empty_reply" | "host_failure" | "primary_turn"
  | "unexpected_credential" | "consecutive_timeouts" | "usage_missing"
export type Outcome = "valid" | "invalid" | "truncated" | "timeout" | StopReason

/** `live` is the signed-in Claude Code account; `fake` is a loopback server or a test double. */
export type Target = "live" | "fake"

type CampaignRow = { type: "campaign"; datasetSha256: string; model: string; maxTokens: number; target: Target; claudeVersion: string; at: string }
type DispatchRow = { type: "dispatch"; seq: number; caseId: string; at: string }
export type ResultRow = {
  type: "result"
  caseId: string
  outcome: Outcome
  ms: number
  usage: SemanticUsage | null
  httpStatus?: number
  rejection?: string
}
type StopRow = { type: "stop"; reason: StopReason; at: string }
export type LedgerRow = CampaignRow | DispatchRow | ResultRow | StopRow

export type CampaignSummary = {
  planned: number
  dispatched: number
  neverSent: string[]
  outcomes: Record<string, number>
  /** Reported usage, plus the full reservation for every call whose usage is unknown. */
  chargedInputTokens: number
  chargedOutputTokens: number
  usageUnknown: number
  stopped: StopReason | null
}

export function sha256(content: string | Uint8Array): string {
  return createHash("sha256").update(content).digest("hex")
}

/** Story 0045 cases label risks only. */
type RiskOnlyCase = { id: string; group: string; lang: string; request: string; required: string[]; allowed: string[] }

const withLabel = (c: EvaluationCase | RiskOnlyCase): EvaluationCase => "label" in c ? c : {
  id: c.id, cat: c.group, lang: c.lang, request: c.request,
  label: { task_allowed: null, demand_allowed: null, scope_allowed: null, risks_required: c.required, risks_allowed: c.allowed, raise: "not_scored", context: false },
}

/** Loads the scored cases of a known dataset. */
export function loadCases(path: string, datasets: Readonly<Record<string, Dataset>> = DATASETS): { datasetSha256: string; dataset: Dataset; cases: EvaluationCase[] } {
  const content = readFileSync(path)
  const datasetSha256 = sha256(content)
  const dataset = datasets[datasetSha256]
  if (dataset === undefined) throw new Error(`unknown dataset: hash mismatch, got ${datasetSha256}`)
  const cases = (JSON.parse(content.toString("utf8")) as (EvaluationCase | RiskOnlyCase)[]).map(withLabel)
  if (new Set(cases.map((c) => c.id)).size !== cases.length) throw new Error("duplicate case id in dataset")
  return { datasetSha256, dataset, cases: cases.filter((c) => !dataset.excluded.includes(c.id)) }
}

/** The arguments the production adapter passes, except the deadline: 30 s is a measurement bound (§16.5). */
export function completeArgs(request: string, timeoutMs: number = LIMITS.timeoutMs): CompleteArgs {
  return { model: SEMANTIC_MODEL, effort: SEMANTIC_EFFORT, prompt: buildSemanticPrompt(request, undefined), maxTokens: SEMANTIC_MAX_TOKENS, timeoutMs }
}

export function assertLiveAuthorized(datasetSha256: string, maxCalls: number, authorization: LiveAuthorization | null = LIVE_AUTHORIZATION): void {
  if (authorization === null) throw new Error("live run not authorized: LIVE_AUTHORIZATION is null")
  if (authorization.datasetSha256 !== datasetSha256) throw new Error("the recorded authorization names another dataset")
  if (maxCalls > authorization.maxCalls) throw new Error("call limit above the recorded authorization")
}

function assertLimits(limits: Limits): void {
  for (const key of Object.keys(LIMITS) as (keyof Limits)[]) {
    const value = limits[key]
    if (!Number.isInteger(value) || value < 1 || value > LIMITS[key]) {
      throw new Error(`limit ${key}=${value} is outside 1..${LIMITS[key]}`)
    }
  }
}

/** Resolves symbolic links on the part of the path that exists. */
function realTarget(path: string): string {
  const absolute = resolve(path)
  if (existsSync(absolute)) return realpathSync(absolute)
  const parent = dirname(absolute)
  return parent === absolute ? absolute : join(realTarget(parent), relative(parent, absolute))
}

export function assertOutsideRepository(directory: string): void {
  const path = relative(realpathSync(REPOSITORY), realTarget(directory))
  const outside = path === ".." || path.startsWith(`..${sep}`) || resolve(path) === path
  if (!outside) throw new Error("campaign files hold raw content and must stay outside the repository")
}

const ledgerPath = (directory: string) => join(directory, "ledger.jsonl")
const candidatesPath = (directory: string) => join(directory, "candidates.jsonl")

function readRows<T>(path: string): T[] {
  if (!existsSync(path)) return []
  return readFileSync(path, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line) as T)
}

export const readLedger = (directory: string) => readRows<LedgerRow>(ledgerPath(directory))

/** Raw candidate texts by case id. */
export function readCandidates(directory: string): Map<string, string> {
  return new Map(readRows<{ caseId: string; text: string }>(candidatesPath(directory)).map((row) => [row.caseId, row.text]))
}

/** Appends one row and flushes it to disk before returning. */
function append(path: string, row: unknown): void {
  const file = openSync(path, "a", 0o600)
  try {
    writeSync(file, `${JSON.stringify(row)}\n`)
    fsyncSync(file)
  } finally {
    closeSync(file)
  }
}

export function summarize(rows: readonly LedgerRow[], planned: readonly string[]): CampaignSummary {
  const dispatched = rows.filter((row) => row.type === "dispatch")
  const results = new Map(rows.filter((row) => row.type === "result").map((row) => [row.caseId, row]))
  const summary: CampaignSummary = {
    planned: planned.length,
    dispatched: dispatched.length,
    neverSent: planned.filter((id) => !dispatched.some((row) => row.caseId === id)),
    outcomes: {},
    chargedInputTokens: 0,
    chargedOutputTokens: 0,
    usageUnknown: 0,
    stopped: null,
  }
  for (const { caseId } of dispatched) {
    const result = results.get(caseId)
    const outcome = result?.outcome ?? "interrupted"
    summary.outcomes[outcome] = (summary.outcomes[outcome] ?? 0) + 1
    const usage = result?.usage ?? null
    if (usage === null) summary.usageUnknown += 1
    summary.chargedInputTokens += usage === null
      ? RESERVED_INPUT_TOKENS
      : usage.inputTokens + usage.cacheReadTokens + usage.cacheCreationTokens
    summary.chargedOutputTokens += usage === null ? MAX_TOKENS : usage.outputTokens
  }
  const last = rows.at(-1)
  if (last?.type === "stop") summary.stopped = last.reason
  return summary
}

export type CampaignOptions = {
  cases: readonly EvaluationCase[]
  datasetSha256: string
  target: Target
  claudeVersion: string
  complete: Complete
  directory: string
  limits?: Limits
  /** Continue a stopped campaign: cases already sent are never sent again and still count. */
  resume?: boolean
}

/** Outcomes that end the campaign; the others move on to the next case. */
const CONTINUE: ReadonlySet<Outcome> = new Set(["valid", "invalid", "truncated", "timeout"])

export async function runCampaign(options: CampaignOptions): Promise<CampaignSummary> {
  const limits = options.limits ?? LIMITS
  assertLimits(limits)
  if (options.target === "live") assertLiveAuthorized(options.datasetSha256, limits.maxCalls)
  assertOutsideRepository(options.directory)
  mkdirSync(options.directory, { recursive: true, mode: 0o700 })

  // An exclusive lock keeps two concurrent runs from sharing one budget.
  const lock = join(options.directory, "campaign.lock")
  closeSync(openSync(lock, "wx", 0o600))
  try {
    return await run(options, limits)
  } finally {
    rmSync(lock)
  }
}

async function run(options: CampaignOptions, limits: Limits): Promise<CampaignSummary> {
  const ledger = ledgerPath(options.directory)
  const planned = options.cases.map((c) => c.id)
  const rows = readLedger(options.directory)
  const write = (row: LedgerRow) => { append(ledger, row); rows.push(row) }
  const stop = (reason: StopReason) => {
    write({ type: "stop", reason, at: new Date().toISOString() })
    return summarize(rows, planned)
  }

  const header: Omit<CampaignRow, "at"> = {
    type: "campaign", datasetSha256: options.datasetSha256, model: SEMANTIC_MODEL, maxTokens: MAX_TOKENS,
    target: options.target, claudeVersion: options.claudeVersion,
  }
  const previous = rows[0]
  if (previous === undefined) {
    write({ ...header, at: new Date().toISOString() })
  } else {
    if (options.resume !== true) throw new Error("a campaign already exists here; resuming it must be explicit")
    if (previous.type !== "campaign" || (Object.keys(header) as (keyof typeof header)[]).some((key) => previous[key] !== header[key])) {
      throw new Error("the existing campaign used another dataset, model, budget, target or Claude Code version")
    }
  }

  let consecutiveTimeouts = 0
  for (const evaluationCase of options.cases) {
    const { dispatched, chargedInputTokens, chargedOutputTokens } = summarize(rows, planned)
    if (rows.some((row) => row.type === "dispatch" && row.caseId === evaluationCase.id)) continue
    if (dispatched >= limits.maxCalls) return stop("call_ceiling")
    if (chargedInputTokens >= limits.maxInputTokens || chargedOutputTokens >= limits.maxOutputTokens) return stop("token_ceiling")

    write({ type: "dispatch", seq: dispatched + 1, caseId: evaluationCase.id, at: new Date().toISOString() })
    const { result, text } = await send(evaluationCase, options, limits.timeoutMs)
    if (text !== undefined) append(candidatesPath(options.directory), { caseId: evaluationCase.id, text })
    write(result)

    if (!CONTINUE.has(result.outcome)) return stop(result.outcome as StopReason)
    consecutiveTimeouts = result.outcome === "timeout" ? consecutiveTimeouts + 1 : 0
    if (consecutiveTimeouts >= limits.maxConsecutiveTimeouts) return stop("consecutive_timeouts")
  }
  return summarize(rows, planned)
}

type HostResult = { isAnswered?: unknown; text?: unknown; reason?: unknown; status?: unknown; usage?: unknown }

/** Makes one call and classifies its reply. */
async function send(
  evaluationCase: EvaluationCase,
  options: CampaignOptions,
  timeoutMs: number,
): Promise<{ result: ResultRow; text?: string }> {
  const started = performance.now()
  const reply = await options.complete(completeArgs(evaluationCase.request, timeoutMs))
  const { text, ...rest } = classify(reply, options.target)
  const result: ResultRow = { type: "result", caseId: evaluationCase.id, ms: Math.round(performance.now() - started), ...rest }
  return text === undefined ? { result } : { result, text }
}

export function classify(reply: HostReply, target: Target): Pick<ResultRow, "outcome" | "usage" | "httpStatus" | "rejection"> & { text?: string } {
  // The command became an ordinary prompt: primary requests were spent.
  if (reply.turns > 0) return { outcome: "primary_turn", usage: null }
  // A subscription sign-in reports no key source; anything else would bill a key.
  if (target === "live" && reply.keySource !== "none") return { outcome: "unexpected_credential", usage: null }
  if (typeof reply.result !== "object" || reply.result === null) return { outcome: "host_failure", usage: null }

  const { isAnswered, text, reason, status, usage: reported } = reply.result as HostResult
  if (reason === "aborted") return { outcome: "timeout", usage: null }
  if (reason === "api-error") return { outcome: "api_error", usage: null, ...(typeof status === "number" ? { httpStatus: status } : {}) }
  const usage = readUsage(reported) ?? null
  const truncated = usage !== null && usage.outputTokens >= MAX_TOKENS
  if (isAnswered !== true || typeof text !== "string") {
    if (reason !== "empty-reply") return { outcome: "host_failure", usage }
    // The host reports a refusal, a tool call and an exhausted budget alike; only the last is recognisable.
    return { outcome: truncated ? "truncated" : "empty_reply", usage }
  }
  // Without usage the token ceiling is no longer enforceable.
  if (usage === null) return { outcome: "usage_missing", usage, text }
  if (truncated) return { outcome: "truncated", usage, text }
  const parsed = parseSemanticCandidate(text)
  return parsed.ok ? { outcome: "valid", usage, text } : { outcome: "invalid", usage, text, rejection: parsed.reason }
}
