import { ANTHROPIC_AUTO_TARGET } from "../../core/anthropic-effort-policy.ts"
import { parseModeArgument, type ReasoningMode } from "../../core/mode-policy.ts"
import type { TurnSummary } from "./turn-correlation.ts"

export const COMMAND_NAME = "reasoning-router"
export const COMMAND_DESCRIPTION = "Reasoning Router mode: manual, advisor, auto, status, or probe"
export const COMMAND_ARGUMENT_HINT = "[status|manual|advisor|auto|probe]"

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
  | { kind: "usage" }

export function parseCommand(args: unknown): CommandAction {
  if (typeof args !== "string") return { kind: "usage" }
  const trimmed = args.trim()
  if (trimmed === "" || trimmed === "status") return { kind: "status" }
  if (trimmed === "probe") return { kind: "probe" }
  const mode = parseModeArgument(trimmed)
  return mode === undefined ? { kind: "usage" } : { kind: "set-mode", mode }
}

export const USAGE_TEXT = `Usage: /${COMMAND_NAME} ${COMMAND_ARGUMENT_HINT}. Mode unchanged.`

export const PROBE_ARMED_TEXT =
  "Reasoning Router probe armed: your next prompt will not be sent. Only its origin kind, meta flag, and attachment presence are recorded."

export const PROBE_DROP_REASON = "Reasoning Router probe: origin metadata recorded; this prompt was not sent."

const IMPLICATIONS: Record<ReasoningMode, string> = {
  manual: "native model and effort are preserved; nothing is classified",
  advisor: "submitted turns are classified after submission; recommendations are never applied",
  auto: `effort only, for ${ANTHROPIC_AUTO_TARGET.modelID} only; the model is never changed`,
}

export function modeLabel(mode: ReasoningMode): string {
  return mode.toUpperCase()
}

export function modeChangedText(mode: ReasoningMode): string {
  return `Reasoning Router mode: ${modeLabel(mode)} (${IMPLICATIONS[mode]}). Applies from the next turn.`
}

export function statusText(mode: ReasoningMode, summary: TurnSummary | null, probe: ProbeResult | null): string {
  const lines = [`Reasoning Router mode: ${modeLabel(mode)} — ${IMPLICATIONS[mode]}.`]
  if (summary !== null) {
    lines.push(`Latest turn: ${describeSummary(summary)}.`)
    lines.push(`Latest turn observation: ${describeObservation(summary)}.`)
  }
  if (probe !== null) lines.push(`Last probe: ${describeProbe(probe)}.`)
  lines.push("Decisions are per turn. A requested override is not evidence of provider-side effort.")
  return lines.join("\n")
}

/** Prompt-free step counts and API-reported usage; requested overrides are not provider evidence. */
export function describeObservation(summary: TurnSummary): string {
  const parts = [
    `${summary.stepsSeen} step(s) seen`,
    `${summary.stepsOverridden} with effort override requested`,
    `answering model ${summary.answeringModel ?? "not reported"}`,
  ]
  if (summary.stepsWithUsage !== undefined) {
    parts.push(`cache read ${summary.cacheReadTokens ?? 0} / written ${summary.cacheCreationTokens ?? 0} tokens over ${summary.stepsWithUsage} step(s)`)
  }
  if (summary.correlation !== undefined) parts.push(`correlated ${summary.correlation}`)
  if (summary.ended !== undefined) parts.push(`ended ${summary.ended}`)
  return parts.join(", ")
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

const STEP_TEXT: Record<NonNullable<TurnSummary["lastStep"]>, string> = {
  OVERRIDE_REQUESTED: "override requested (provider effect unverified)",
  ALREADY_MATCHING: "already matching, no change",
  MODEL_CHANGED: "preserved: model changed or unsupported",
  NATIVE_EFFORT_UNKNOWN: "preserved: native effort unknown",
  EXPLICIT_MAX: "preserved: native max",
  MODE_CHANGED: "preserved: left AUTO",
}

/** Prompt-free description of one turn's decision, distinguishing requested from effective effort. */
export function describeSummary(summary: TurnSummary): string {
  if (summary.eligibility !== "ELIGIBLE") return `preserved: ${INELIGIBLE_TEXT[summary.eligibility]}`
  if (summary.abstention !== undefined) return `preserved: ${ABSTENTION_TEXT[summary.abstention]}`
  if (summary.level === undefined || summary.targetEffort === undefined) return "preserved: not evaluated"
  const head = `${summary.level} · ${summary.confidence ?? "?"} confidence`
  if (summary.modeAtStart === "advisor") {
    return `after submission · ${head} · recommended effort ${summary.targetEffort} (not applied)`
  }
  const step = summary.lastStep === undefined ? "pending" : STEP_TEXT[summary.lastStep]
  return `${head} · effort ${summary.targetEffort} · ${step}`
}
