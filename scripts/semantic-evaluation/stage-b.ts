/**
 * Story 0043 Stage B: candidate-only campaign over the Messages API. Evaluation tooling, never bundled.
 *
 * One request per selected case, sequential, no retry, no primary request, no tool. Every limit is
 * checked before a request is sent, and every dispatch is written to the ledger before it leaves, so a
 * crash or a second launch cannot reset the count. Live runs stay refused while `LIVE_AUTHORIZATION`
 * is null; recording an authorization is a reviewed change to this file.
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
  type SemanticUsage,
} from "../../src/adapters/claude-desktop/semantic-shadow.ts"
import { parseSemanticCandidate } from "../../src/core/semantic-assessment.ts"

const REPOSITORY = resolve(import.meta.dirname, "../..")

/** The frozen v2 dataset (owner label review, 2026-12-26). A label change is a new version with its own hash. */
export const DATASET_SHA256 = "b6ea7ca3188393c6725c34e299251c615ec332b48db46dea3efd200f33ebe6aa"
/** §16.1: no prior turns exist for these cases, so a candidate-only run cannot evaluate them. */
export const EXCLUDED_CASES: readonly string[] = ["C1", "C2", "C3", "G1", "G2"]

export const LIVE_ORIGIN = "https://api.anthropic.com"
export const API_VERSION = "2026-10-21"
/** The live ledger has one fixed place, so relaunching with another directory cannot reset the budget. */
export const LIVE_DIRECTORY = join(homedir(), ".reasoning-router", "story-0043-stage-b")

/**
 * Claude Code serializes the plugin's 256-token request as 2304 (Story 0035; observed again on 2.1.358).
 * Haiku 5.5 thinks by default and thinking counts toward `max_tokens`, so 256 could truncate candidates
 * that the native path would return.
 */
export const HOST_HEADROOM_TOKENS = 2048
export const MAX_TOKENS = SEMANTIC_MAX_TOKENS + HOST_HEADROOM_TOKENS

export type LiveAuthorization = { datasetSha256: string; maxRequests: number; approvedOn: string; reference: string }
/** Null: Stage B is not authorized. Only the owner's explicit approval may be recorded here. */
export const LIVE_AUTHORIZATION: LiveAuthorization | null = null

export type Limits = {
  maxRequests: number
  timeoutMs: number
  maxInputTokens: number
  maxOutputTokens: number
  maxConsecutiveTimeouts: number
}
/** §16.5. These are also upper bounds: a run may lower them, never raise them. */
export const LIMITS: Readonly<Limits> = {
  maxRequests: 30,
  timeoutMs: 30_000,
  maxInputTokens: 30_000,
  maxOutputTokens: 8_000,
  maxConsecutiveTimeouts: 2,
}
/** Input tokens charged to the budget when a request's real usage is unknown (§16.5 estimate, upper end). */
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
  | "request_ceiling" | "token_ceiling" | "http_error" | "redirect" | "network_error" | "unreadable_response"
  | "consecutive_timeouts" | "unexpected_block" | "refusal" | "model_mismatch" | "usage_missing"
export type Outcome = "valid" | "invalid" | "truncated" | "timeout" | StopReason

type CampaignRow = { type: "campaign"; datasetSha256: string; model: string; maxTokens: number; origin: string; at: string }
type DispatchRow = { type: "dispatch"; seq: number; caseId: string; at: string }
export type ResultRow = {
  type: "result"
  caseId: string
  outcome: Outcome
  ms: number
  usage: SemanticUsage | null
  httpStatus?: number
  requestId?: string
  stopReason?: string
  errorType?: string
  rejection?: string
}
type StopRow = { type: "stop"; reason: StopReason; at: string }
export type LedgerRow = CampaignRow | DispatchRow | ResultRow | StopRow

export type CampaignSummary = {
  planned: number
  dispatched: number
  neverSent: string[]
  outcomes: Record<string, number>
  /** Reported usage, plus the full reservation for every request whose usage is unknown. */
  chargedInputTokens: number
  chargedOutputTokens: number
  usageUnknown: number
  stopped: StopReason | null
}

export function sha256(content: string | Uint8Array): string {
  return createHash("sha256").update(content).digest("hex")
}

export function loadCases(path: string, expectedSha256: string = DATASET_SHA256): EvaluationCase[] {
  const content = readFileSync(path)
  const actual = sha256(content)
  if (actual !== expectedSha256) throw new Error(`dataset hash mismatch: expected ${expectedSha256}, got ${actual}`)
  const cases = JSON.parse(content.toString("utf8")) as EvaluationCase[]
  if (new Set(cases.map((c) => c.id)).size !== cases.length) throw new Error("duplicate case id in dataset")
  return cases
}

export function selectCases(cases: readonly EvaluationCase[]): EvaluationCase[] {
  return cases.filter((c) => !EXCLUDED_CASES.includes(c.id))
}

/** The production prompt, model and effort, with the output budget the host serializes. */
export function buildRequestBody(request: string) {
  return {
    model: SEMANTIC_MODEL,
    max_tokens: MAX_TOKENS,
    output_config: { effort: SEMANTIC_EFFORT },
    messages: [{ role: "user", content: buildSemanticPrompt(request, undefined) }],
  }
}

/** Either a loopback fake, or the live origin with a matching recorded authorization. */
export function assertOriginAllowed(
  origin: string,
  datasetSha256: string,
  maxRequests: number,
  authorization: LiveAuthorization | null = LIVE_AUTHORIZATION,
): void {
  if (/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) return
  if (origin !== LIVE_ORIGIN) throw new Error(`refusing origin ${origin}: only a 127.0.0.1 fake or ${LIVE_ORIGIN}`)
  if (authorization === null) throw new Error("Stage B is not authorized: LIVE_AUTHORIZATION is null")
  if (authorization.datasetSha256 !== datasetSha256) throw new Error("the recorded authorization names another dataset")
  if (maxRequests > authorization.maxRequests) throw new Error("request limit above the recorded authorization")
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
  origin: string
  apiKey: string
  workspaceId?: string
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
  assertOriginAllowed(options.origin, options.datasetSha256, limits.maxRequests)
  assertOutsideRepository(options.directory)
  if (options.apiKey === "") throw new Error("missing API key")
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
    type: "campaign", datasetSha256: options.datasetSha256, model: SEMANTIC_MODEL, maxTokens: MAX_TOKENS, origin: options.origin,
  }
  const previous = rows[0]
  if (previous === undefined) {
    write({ ...header, at: new Date().toISOString() })
  } else {
    if (options.resume !== true) throw new Error("a campaign already exists here; resuming it must be explicit")
    if (previous.type !== "campaign" || (Object.keys(header) as (keyof typeof header)[]).some((key) => previous[key] !== header[key])) {
      throw new Error("the existing campaign used another dataset, model, budget or origin")
    }
  }

  let consecutiveTimeouts = 0
  for (const evaluationCase of options.cases) {
    const { dispatched, chargedInputTokens, chargedOutputTokens } = summarize(rows, planned)
    if (rows.some((row) => row.type === "dispatch" && row.caseId === evaluationCase.id)) continue
    if (dispatched >= limits.maxRequests) return stop("request_ceiling")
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

type ApiMessage = { model?: unknown; stop_reason?: unknown; usage?: unknown; content?: unknown; error?: { type?: unknown } }

/** Sends one request. The deadline covers the body, so a stalled response is discarded as a timeout. */
async function send(
  evaluationCase: EvaluationCase,
  options: CampaignOptions,
  timeoutMs: number,
): Promise<{ result: ResultRow; text?: string }> {
  const started = performance.now()
  const signal = AbortSignal.timeout(timeoutMs)
  const details: Partial<ResultRow> = {}
  const end = (outcome: Outcome, usage: SemanticUsage | null = null, text?: string) => ({
    result: { type: "result" as const, caseId: evaluationCase.id, outcome, ms: Math.round(performance.now() - started), usage, ...details },
    ...(text === undefined ? {} : { text }),
  })

  let response: Response
  let raw: string
  try {
    response = await fetch(`${options.origin}/v1/messages`, {
      method: "POST",
      redirect: "manual",
      signal,
      headers: {
        "content-type": "application/json",
        "anthropic-version": API_VERSION,
        authorization: `Bearer ${options.apiKey}`,
        ...(options.workspaceId === undefined ? {} : { "anthropic-workspace-id": options.workspaceId }),
      },
      body: JSON.stringify(buildRequestBody(evaluationCase.request)),
    })
    details.httpStatus = response.status
    const requestId = response.headers.get("request-id")
    if (requestId !== null) details.requestId = requestId
    raw = await response.text()
  } catch {
    return end(signal.aborted ? "timeout" : "network_error")
  }

  let message: ApiMessage | null
  try { message = JSON.parse(raw) as ApiMessage | null } catch { message = null }
  if (response.status >= 300 && response.status < 400) return end("redirect")
  if (response.status !== 200) {
    // Only the provider's error code is kept: its message could quote the request.
    const type = message?.error?.type
    if (typeof type === "string" && /^[a-z_]{1,64}$/.test(type)) details.errorType = type
    return end("http_error")
  }
  if (message === null || typeof message !== "object" || !Array.isArray(message.content)) return end("unreadable_response")

  const usage = readUsage(message.usage) ?? null
  if (typeof message.stop_reason === "string") details.stopReason = message.stop_reason
  if (message.model !== SEMANTIC_MODEL) return end("model_mismatch", usage)
  if (message.stop_reason === "refusal") return end("refusal", usage)
  const blocks = message.content as { type?: unknown; text?: unknown }[]
  // Thinking blocks are expected: Haiku 5.5 thinks by default. Anything else (a tool call) is not.
  if (blocks.some((block) => !["text", "thinking", "redacted_thinking"].includes(String(block?.type)))) return end("unexpected_block", usage)
  const text = blocks.filter((block) => block.type === "text").map((block) => String(block.text)).join("")
  // Without usage the token ceiling is no longer enforceable.
  if (usage === null) return end("usage_missing", null, text)
  if (message.stop_reason === "max_tokens") return end("truncated", usage, text)
  const parsed = parseSemanticCandidate(text)
  if (!parsed.ok) {
    details.rejection = parsed.reason
    return end("invalid", usage, text)
  }
  return end("valid", usage, text)
}
