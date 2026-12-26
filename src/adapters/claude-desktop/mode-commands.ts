import { ANTHROPIC_MODEL_CATALOG, isCatalogModel, type ModelSwitchBlock } from "../../core/anthropic-profile-policy.ts"
import { parseModeArgument, type ReasoningMode } from "../../core/mode-policy.ts"
import type { ClassCell, SessionStats } from "../../core/routing-observation.ts"
import { OTHER_MODEL, UNREPORTED_MODEL, cacheReadRatio } from "../../core/routing-observation.ts"
import type { DemandRaise, RoutingConfig, SessionCounters, TurnSummary } from "./turn-correlation.ts"

export const COMMAND_NAME = "reasoning-router"
export const COMMAND_DESCRIPTION = "Reasoning Router mode: manual, advisor, auto, status, probe, or panel"
export const COMMAND_ARGUMENT_HINT = "[status|manual|advisor|auto|probe|panel|observe on|observe off]"

/** Origin metadata recorded by the one-shot Q4 probe; never prompt content. */
export type ProbeResult = {
  originKind: string
  isMeta: boolean
  hasAttachments: boolean
}

export type CommandAction =
  | { kind: "status" }
  | { kind: "set-mode"; mode: ReasoningMode }
  | { kind: "probe" }
  | { kind: "panel" }
  | { kind: "observe"; on: boolean }
  | { kind: "help" }
  | { kind: "usage" }

export function parseCommand(args: unknown): CommandAction {
  if (typeof args !== "string") return { kind: "usage" }
  const trimmed = args.trim()
  if (trimmed === "" || trimmed === "status") return { kind: "status" }
  if (trimmed === "probe") return { kind: "probe" }
  if (trimmed === "panel") return { kind: "panel" }
  if (trimmed === "help") return { kind: "help" }
  if (trimmed === "observe on" || trimmed === "observe off") return { kind: "observe", on: trimmed === "observe on" }
  const mode = parseModeArgument(trimmed)
  return mode === undefined ? { kind: "usage" } : { kind: "set-mode", mode }
}

export const USAGE_TEXT = `Usage: /${COMMAND_NAME} ${COMMAND_ARGUMENT_HINT}. Mode unchanged. Run /${COMMAND_NAME} help for each command.`

/** Story 0023 follow-up: one line per subcommand. Display text only; no inference, no state change. */
export const HELP_TEXT = [
  `Reasoning Router commands (/${COMMAND_NAME}):`,
  "  status          show the mode, the latest turn, and the session observation block when on",
  "  manual          native model and effort are preserved; nothing is classified (default)",
  "  advisor         classify submitted turns and show a recommendation; never applied",
  "  auto            route model and effort for owner-enabled targets, per turn",
  "  probe           arm a one-shot probe that records prompt origin metadata; the next prompt is not sent",
  "  panel           open the Reasoning Router pane (routing overview; display only)",
  "  observe on|off  opt-in, volatile session statistics; off clears them; routing is unchanged",
  "  help            this list",
  "Mode changes apply from the next turn. Observation is off by default and is never written to disk.",
].join("\n")

export const PROBE_ARMED_TEXT =
  "Reasoning Router probe armed: your next prompt will not be sent. Only its origin kind, meta flag, and attachment presence are recorded."

export const PROBE_DROP_REASON = "Reasoning Router probe: origin metadata recorded; this prompt was not sent."

const IMPLICATIONS: Record<ReasoningMode, string> = {
  manual: "native model and effort are preserved; nothing is classified",
  advisor: "submitted turns are classified after submission; recommendations are never applied",
  auto: `model and effort per turn for owner-enabled Claude 5.5 and 5.6 targets, otherwise effort only on native Opus or Sonnet 5.5 or 5.6, or Haiku 5.5; the native session model is never changed`,
}

export function modeLabel(mode: ReasoningMode): string {
  return mode.toUpperCase()
}

/** Short display label: the catalog's for an exact catalog ID, else the raw (bounded) ID. */
export function modelLabel(model: string | undefined): string {
  if (model === undefined) return "unknown model"
  return isCatalogModel(model) ? ANTHROPIC_MODEL_CATALOG[model].label : model
}

export function modeChangedText(mode: ReasoningMode): string {
  return `Reasoning Router mode: ${modeLabel(mode)} (${IMPLICATIONS[mode]}). Applies from the next turn.`
}

export function statusText(
  mode: ReasoningMode,
  summary: TurnSummary | null,
  probe: ProbeResult | null,
  config?: RoutingConfig,
  observation?: SessionStats,
): string {
  const lines = [`Reasoning Router mode: ${modeLabel(mode)} — ${IMPLICATIONS[mode]}.`]
  if (config !== undefined) lines.push(`Routing: ${describeConfig(config)}.`)
  if (summary !== null) {
    lines.push(`Latest turn: ${describeSummary(summary, observation !== undefined)}.`)
    lines.push(`Latest turn observation: ${describeObservation(summary)}.`)
    if (summary.demandRaise !== undefined) lines.push(`Latest turn: ${describeRaise(summary, summary.demandRaise)}.`)
    // Story 0017 D8: availability only; context content is never shown.
    if (summary.conversation !== undefined) lines.push(`Latest turn conversation context: ${summary.conversation}.`)
    if (summary.session !== undefined) lines.push(`Session: ${describeSession(summary.session)}.`)
  }
  if (probe !== null) lines.push(`Last probe: ${describeProbe(probe)}.`)
  if (observation !== undefined) lines.push(describeSessionObservation(observation))
  lines.push("Decisions are per turn. A requested override is not evidence of provider-side effort or model.")
  if (observation !== undefined) lines.push("Turn completion is not task success; observed usage is reported by the provider, not measured for quality.")
  return lines.join("\n")
}

export function describeConfig(config: RoutingConfig): string {
  const targets = Object.keys(ANTHROPIC_MODEL_CATALOG).map((model) => `${modelLabel(model)} ${config.enabledTargets.has(model) ? "on" : "off"}`)
  return `targets ${targets.join(", ")}; model changes only with a known context of at most ${config.contextLimit} tokens`
}

/** Prompt-free step counts and API-reported usage; requested overrides are not provider evidence. */
export function describeObservation(summary: TurnSummary): string {
  const parts = [
    `${summary.stepsSeen} step(s) seen`,
    `${summary.stepsOverridden} with override requested`,
    `answering model ${summary.answeringModel ?? "not reported"}`,
  ]
  if (summary.stepsWithUsage !== undefined) {
    parts.push(`cache read ${summary.cacheReadTokens ?? 0} / written ${summary.cacheCreationTokens ?? 0} tokens over ${summary.stepsWithUsage} step(s)`)
  }
  if (summary.contextEstimateAtDecision !== undefined) parts.push(`context estimate ${summary.contextEstimateAtDecision} tokens at decision`)
  if (summary.correlation !== undefined) parts.push(`correlated ${summary.correlation}`)
  if (summary.ended !== undefined) parts.push(`ended ${summary.ended}`)
  return parts.join(", ")
}

export function describeSession(session: SessionCounters): string {
  const unavailable = session.unavailableTargets.length === 0 ? "none" : session.unavailableTargets.map(modelLabel).join(", ")
  return (
    `${session.modelSwitchTurns} model-switch turn(s), ${session.effortOnlyTurns} effort-only turn(s); ` +
    `cache written ${session.cacheCreationOnSwitchTurns} tokens on model-switch turns, ${session.cacheCreationOnOtherTurns} on others; ` +
    `unavailable targets ${unavailable}`
  )
}

export function describeProbe(probe: ProbeResult): string {
  return `origin ${probe.originKind}, meta ${probe.isMeta ? "yes" : "no"}, attachments ${probe.hasAttachments ? "yes" : "no"}`
}

const INELIGIBLE_TEXT: Record<Exclude<TurnSummary["eligibility"], "ELIGIBLE">, string> = {
  NO_ADMISSION: "no correlated submission",
  AMBIGUOUS_ASSOCIATION: "ambiguous turn",
  UNQUALIFIED_ORIGIN: "ineligible origin",
  QUEUED_OR_DELIVERED: "queued or delivered prompt",
  META_OR_COMMAND: "meta prompt or command",
  TEXT_CHANGED: "text changed after submission",
  CONTINUATION: "continuation turn",
}

const ABSTENTION_TEXT: Record<NonNullable<TurnSummary["abstention"]>, string> = {
  NON_TEXT_CONTENT: "non-text content",
  EXPLICIT_EFFORT_REQUEST: "explicit effort request",
  UNCERTAIN: "uncertain classification",
  INVALID_CLASSIFICATION: "invalid classification",
}

const PRESERVE_TEXT: Record<NonNullable<TurnSummary["decisionReason"]>, string> = {
  NATIVE_MODEL_UNSUPPORTED: "native model not in the routing catalog",
  NATIVE_EFFORT_UNKNOWN: "native effort unknown",
  EXPLICIT_MAX: "native max",
  ALREADY_MATCHING: "already matching, no change",
  EFFORT_ONLY_UNQUALIFIED: "effort-only routing is qualified on native Opus and Sonnet 5.5 and 5.6, and Haiku 5.5, only",
}

const BLOCK_TEXT: Record<ModelSwitchBlock, string> = {
  TARGET_NOT_ENABLED: "target not enabled",
  TARGET_UNAVAILABLE: "target unavailable this session",
  SERVER_TOOL_SEEN: "server-side tool in use",
  CONTEXT_UNKNOWN: "context unknown",
  CONTEXT_ABOVE_LIMIT: "context above limit",
}

const STEP_TEXT: Record<NonNullable<TurnSummary["lastStep"]>, string> = {
  OVERRIDE_REQUESTED: "override requested (provider effect unverified)",
  ALREADY_MATCHING: "already matching, no change",
  MODEL_CHANGED: "stopped: native model changed",
  FALLBACK_OBSERVED: "stopped: answering model differed",
  NATIVE_EFFORT_UNKNOWN: "stopped: native effort unknown",
  EXPLICIT_MAX: "stopped: native max",
  NATIVE_MODEL_UNSUPPORTED: "native model not in the routing catalog",
  EFFORT_ONLY_UNQUALIFIED: "effort-only routing is qualified on native Opus and Sonnet 5.5 and 5.6, and Haiku 5.5, only",
}

function nativeText(summary: TurnSummary): string {
  return `native ${modelLabel(summary.nativeModel)} / ${summary.nativeEffort ?? "unknown effort"}`
}

/** What AUTO decided (or, for ADVISOR, would decide); undefined before the first step. */
function decisionText(summary: TurnSummary): string | undefined {
  const blocked = summary.blocked === undefined ? "" : ` (model switch blocked: ${BLOCK_TEXT[summary.blocked]})`
  if (summary.decision === "PROFILE") {
    return `${modelLabel(summary.requestedModel)} / ${summary.requestedEffort} requested (${nativeText(summary)})`
  }
  if (summary.decision === "EFFORT_ONLY") return `effort only: ${modelLabel(summary.nativeModel)} / ${summary.requestedEffort}${blocked}`
  if (summary.decision === "PRESERVE") {
    return `preserved: ${summary.decisionReason === undefined ? "not evaluated" : PRESERVE_TEXT[summary.decisionReason]}${blocked}`
  }
  return undefined
}

export const PANEL_OPENED_TEXT = "Reasoning Router panel opened. It shows the routing overview for the latest turn."
export const PANEL_WAITING_TEXT = "Reasoning Router panel is waiting for a Claude Desktop surface; it opens when one attaches."

/**
 * Story 0025 Increment A band line: what the latest turn requested, labelled as a request. In ADVISOR
 * the text is a recommendation, never applied. Display only; no new routing input.
 */
export function requestedProfileText(summary: TurnSummary): string {
  if (summary.eligibility !== "ELIGIBLE") return `preserved: ${INELIGIBLE_TEXT[summary.eligibility]}`
  if (summary.abstention !== undefined) return `preserved: ${ABSTENTION_TEXT[summary.abstention]}`
  if (summary.level === undefined || summary.recommendedModel === undefined) return "preserved: not evaluated"
  if (summary.modeAtStart === "advisor") {
    return `recommends ${modelLabel(summary.recommendedModel)} / ${summary.recommendedEffort} (not applied)`
  }
  if (summary.decision === "PROFILE") return `requested ${modelLabel(summary.requestedModel)} / ${summary.requestedEffort}`
  if (summary.decision === "EFFORT_ONLY") return `requested effort ${summary.requestedEffort} on native ${modelLabel(summary.nativeModel)}`
  if (summary.decision === "PRESERVE") {
    return `preserved: ${summary.decisionReason === undefined ? "not evaluated" : PRESERVE_TEXT[summary.decisionReason]}`
  }
  return "pending"
}

/** Prompt-free description of one turn's decision, distinguishing native, recommended, and requested profiles. */
export function describeSummary(summary: TurnSummary, observing = false): string {
  const base = describeDecisionSummary(summary)
  return observing ? `${base} · ${describeObserved(summary)}` : base
}

/**
 * Story 0025 Increment B: the pane's Overview for the latest turn, one labelled fact per line. Native,
 * recommended and requested profiles stay apart. A request is never called effective: it is not
 * provider evidence. Existing projections only; no prompt, digest or context content.
 */
export function overviewLines(summary: TurnSummary, observing = false): string[] {
  if (summary.eligibility !== "ELIGIBLE") return [`Turn: preserved (${INELIGIBLE_TEXT[summary.eligibility]})`]
  if (summary.abstention !== undefined) return [`Turn: preserved (${ABSTENTION_TEXT[summary.abstention]})`]
  if (summary.level === undefined || summary.recommendedModel === undefined) return ["Turn: preserved (not evaluated)"]
  const demand = summary.reasoningDemand === undefined ? "" : ` · demand ${summary.reasoningDemand.replace("_", " ")}`
  const lines = [
    `Assessment: ${summary.level} · ${summary.confidence ?? "?"} confidence${demand}`,
    `Native: ${modelLabel(summary.nativeModel)} / ${summary.nativeEffort ?? "unknown effort"}`,
    `Recommended: ${modelLabel(summary.recommendedModel)} / ${summary.recommendedEffort}`,
    ...(summary.demandRaise === undefined ? [] : [capitalized(describeRaise(summary, summary.demandRaise))]),
    requestedLine(summary),
    summary.modeAtStart === "advisor"
      ? `Would apply in AUTO: ${decisionText(summary) ?? "pending"}`
      : `Decision: ${decisionText(summary) ?? "pending"}`,
    `Steps: ${summary.stepsSeen} seen, ${summary.stepsOverridden} with override requested`,
  ]
  if (summary.lastStep !== undefined && summary.decision !== "PRESERVE") lines.push(`Last step: ${STEP_TEXT[summary.lastStep]}`)
  if (observing) lines.push(describeObserved(summary))
  return lines
}

/** Story 0044: the values before and after a raise, and whether the raised profile was withheld. */
function describeRaise(summary: TurnSummary, raise: DemandRaise): string {
  const demand = `demand raised by Haiku 5.5: ${raise.fromDemand.replace("_", " ")} to ${summary.reasoningDemand?.replace("_", " ") ?? "?"}`
  const from = `${modelLabel(raise.fromProfile.model)} / ${raise.fromProfile.effort}`
  const to = `${modelLabel(summary.recommendedModel)} / ${summary.recommendedEffort}`
  const profile = from === to ? `profile unchanged (${to})` : `profile ${from} to ${to}`
  const withheld = raise.withheld === undefined ? "" : "; not used, because the targets available now would give a less capable model"
  return `${demand}; ${profile}${withheld}`
}

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function requestedLine(summary: TurnSummary): string {
  if (summary.modeAtStart === "advisor") return "Requested: none (ADVISOR never applies a profile)"
  if (summary.decision === "PROFILE") {
    return `Requested: ${modelLabel(summary.requestedModel)} / ${summary.requestedEffort} (request only; provider effect not verified)`
  }
  if (summary.decision === "EFFORT_ONLY") {
    return `Requested: effort ${summary.requestedEffort} on native ${modelLabel(summary.nativeModel)} (request only; provider effect not verified)`
  }
  if (summary.decision === "PRESERVE") return "Requested: none (native settings kept)"
  return "Requested: pending (no step yet)"
}

/** Story 0023: what the answer reported, kept apart from what was recommended and requested. */
export function describeObserved(summary: TurnSummary): string {
  const answered = summary.answeringModel === undefined ? "answering model not reported" : `answered by ${modelLabel(summary.answeringModel)}`
  const usage =
    summary.stepsWithUsage === undefined
      ? "usage not reported"
      : `${summary.stepsWithUsage} step(s) with usage, cache read ${summary.cacheReadTokens ?? 0} / written ${summary.cacheCreationTokens ?? 0}`
  const ended = summary.ended === undefined ? "completion not reported" : `ended ${summary.ended}`
  return `observed: ${answered}, ${usage}, ${ended}`
}

/**
 * Story 0025 Increment C: the pane's Efficiency lines. Observed counts only, each with its denominator
 * (turns observed); no savings, speed or quality figure. Model and duration counts come from the
 * pure counters; the cache share is shown as not reported when no usage was reported.
 */
export function efficiencyLines(stats: SessionStats): string[] {
  const observed = stats.turnsObserved
  const ratio = cacheReadRatio(stats)
  const models = Object.entries(stats.models).map(([model, count]) => `${modelDisplay(model)} ${count}`)
  const durations = [
    `under 30 s ${stats.durations["under-30s"]}`,
    `30 s to 5 min ${stats.durations["30s-5m"]}`,
    `over 5 min ${stats.durations["over-5m"]}`,
    `unknown ${stats.durations.unknown}`,
  ]
  return [
    `Turns observed: ${observed}`,
    `Override requested: ${stats.turnsApplied} of ${observed} turn(s)`,
    `Answering model: ${models.length === 0 ? "no turns yet" : models.join(", ")} (of ${observed} turn(s))`,
    `Turn duration: ${durations.join(", ")} (of ${observed} turn(s))`,
    `Cache read share: ${ratio === undefined ? "not reported" : `${Math.round(ratio * 100)}% of input-side tokens`}`,
  ]
}

/**
 * Story 0025 Increment C′: the CLI-reported session usage, shown only for the field names this code
 * recognizes. The Desktop shape is not verified, so anything else is reported as not shown.
 */
const COST_FIELDS = ["total_cost_usd", "totalCostUsd", "costUsd", "cost_usd"] as const

export function usageLines(usage: unknown): string[] {
  const lines = ["Rate limits and cache warmth: not shown (Desktop shape not verified)."]
  if (typeof usage !== "object" || usage === null) {
    return ["Session usage (CLI-reported): not reported by this Claude Desktop build.", ...lines]
  }
  const record = usage as Record<string, unknown>
  const field = COST_FIELDS.find((key) => typeof record[key] === "number" && Number.isFinite(record[key]))
  const cost = field === undefined ? "no cost field recognized" : `cost $${(record[field] as number).toFixed(4)}`
  return [`Session usage (CLI-reported, unverified on Desktop): ${cost}, ${Object.keys(record).length} field(s) received`, ...lines]
}

/**
 * Story 0026 Activity: one compact, prompt-free line per completed turn, newest first. Mode, level, the
 * requested (or recommended, for ADVISOR) profile or the preservation reason, and the end state.
 */
export function historyLines(recent: readonly TurnSummary[], limit: number): string[] {
  if (recent.length === 0) return ["No completed turn yet."]
  return [
    `Last ${recent.length} of up to ${limit} completed turn(s), newest first:`,
    ...recent.map((summary, index) => {
      const level = summary.level ?? "no level"
      const ended = summary.ended === undefined ? "" : ` · ended ${summary.ended}`
      return `${index + 1}. ${modeLabel(summary.modeAtStart)} · ${level} · ${requestedProfileText(summary)}${ended}`
    }),
  ]
}

/**
 * Story 0026 Efficiency, detail rows: completions, token sums, the Story 0024 transition and gap counts,
 * and first and compacted turns. Each count carries its denominator. Shown only while observing with at
 * least one turn; a class with no usage is not shown as zero tokens.
 */
export function efficiencyDetailLines(stats: SessionStats): string[] {
  const observed = stats.turnsObserved
  const c = stats.completions
  const withUsage = observed - stats.turnsWithoutUsage
  const usage = stats.usage
  const tokens =
    withUsage === 0
      ? "Tokens: not reported for these turns."
      : `Tokens (${withUsage} of ${observed} turn(s) with usage${stats.turnsPartialUsage === 0 ? "" : `, ${stats.turnsPartialUsage} partial`}): input ${usage.input} · output ${usage.output} · cache read ${usage.cacheRead} · written ${usage.cacheCreation}`
  return [
    `Completions (of ${observed}): answered ${c.answered} · aborted ${c.aborted} · errored ${c.errored} · refused ${c.refused} · unknown ${c.unknown}`,
    tokens,
    `Cache written on model-change turns: ${stats.modelChangeCacheCreation} (of ${stats.turnsModelChange} model-change turn(s))`,
    `Model sequence (of ${observed}): ${describeClassCells(stats.transitions, ["none", "preserved", "switch", "switch-back", "unknown"])}`,
    `Gap since previous turn (of ${observed}): ${describeClassCells(stats.gaps, ["under-5m", "5-60m", "over-60m", "unknown"])}`,
    `First turns ${stats.firstTurns} · compacted before turn ${stats.compactedTurns} (of ${observed})`,
  ]
}

function modelDisplay(model: string): string {
  if (model === UNREPORTED_MODEL || model === OTHER_MODEL) return model
  return modelLabel(model)
}

/** Story 0023 session block: every count is shown with its denominator; no savings or quality figure. */
export function describeSessionObservation(stats: SessionStats): string {
  const observed = stats.turnsObserved
  const share = (n: number) => `${n} of ${observed}`
  const ratio = cacheReadRatio(stats)
  const ratioText = ratio === undefined ? "not reported" : `${Math.round(ratio * 100)}% of input-side tokens`
  const c = stats.completions
  return [
    `Observation (this session, volatile): ${observed} main-loop turn(s) observed; correlated ${share(stats.turnsCorrelated)}; eligible ${share(stats.turnsEligible)}; override requested ${share(stats.turnsApplied)}`,
    `model change requested ${share(stats.turnsModelChange)}; effort-only ${share(stats.turnsEffortOnly)}; answered by another model ${share(stats.turnsFallback)}`,
    `completions: answered ${c.answered}, aborted ${c.aborted}, errored ${c.errored}, refused ${c.refused}, unknown ${c.unknown}`,
    `usage over ${observed - stats.turnsWithoutUsage} turn(s) with usage: input ${stats.usage.input}, output ${stats.usage.output}, cache read ${stats.usage.cacheRead}, written ${stats.usage.cacheCreation}; cache read share ${ratioText}`,
    `cache written on ${stats.turnsModelChange} model-change turn(s): ${stats.modelChangeCacheCreation}; turns without usage ${stats.turnsWithoutUsage}, partial usage ${stats.turnsPartialUsage}, without answering model ${stats.turnsWithoutAnsweringModel}, duplicate steps ${stats.duplicateSteps}`,
    `answering-model sequence (turns; cache written, n with usage): ${describeClassCells(stats.transitions, ["none", "preserved", "switch", "switch-back", "unknown"])}; first turn ${stats.firstTurns}; compacted before turn ${stats.compactedTurns}; gap since previous turn: ${describeClassCells(stats.gaps, ["under-5m", "5-60m", "over-60m", "unknown"])}`,
  ].join(". ")
}

/** Story 0024 Increment 1: each class with its turn count, written tokens, and the turns that reported usage. */
function describeClassCells(cells: Record<string, ClassCell>, order: readonly string[]): string {
  return order
    .map((key) => {
      const cell = cells[key]!
      return `${key} ${cell.turns} (${cell.cacheCreation} written, n=${cell.withUsage})`
    })
    .join("; ")
}

function describeDecisionSummary(summary: TurnSummary): string {
  if (summary.eligibility !== "ELIGIBLE") return `preserved: ${INELIGIBLE_TEXT[summary.eligibility]}`
  if (summary.abstention !== undefined) return `preserved: ${ABSTENTION_TEXT[summary.abstention]}`
  if (summary.level === undefined || summary.recommendedModel === undefined) return "preserved: not evaluated"
  const demand = summary.reasoningDemand === undefined ? "" : ` · demand ${summary.reasoningDemand.replace("_", " ")}`
  const head = `${summary.level} · ${summary.confidence ?? "?"} confidence${demand}`
  const recommended = `${modelLabel(summary.recommendedModel)} / ${summary.recommendedEffort}`
  const decided = decisionText(summary)
  if (summary.modeAtStart === "advisor") {
    return `after submission · ${head} · recommends ${recommended} (not applied)${decided === undefined ? "" : ` · AUTO would: ${decided}`}`
  }
  if (decided === undefined) return `${head} · recommends ${recommended} · pending`
  const step = summary.lastStep === undefined || summary.decision === "PRESERVE" ? "" : ` · ${STEP_TEXT[summary.lastStep]}`
  return `${head} · recommends ${recommended} · ${decided}${step}`
}
