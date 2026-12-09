/**
 * Story 0017 Section 4.4: bounded, volatile conversation layer from `$.session.messages()` on
 * Claude Code 2.1.330. Pure mapping; the read itself happens in `register.ts`, once per eligible
 * turn, and the result lives only for that assessment.
 *
 * Runtime observations (Gate 2, headless `claude -p` against the local fake API):
 * - V2: at `turn.start` the transcript already ends with the submitted prompt as a user row whose
 *   text equals the `turn.start` text.
 * - V3: `session.compact` fires for `/compact`, and the summary then appears as an ordinary user row;
 *   a resumed session already holds rows at `session.start`, a fresh one holds none.
 * - Local slash commands appear as user rows made of `<command-name>…` markup; they are not turns.
 */
import type { ContextMessage } from "../../core/classification.ts"
import type { TaskAssessmentInput } from "../../core/task-assessment.ts"

/** What this process knows about the transcript's history (V3). */
export type TranscriptState = "fresh" | "resumed" | "compacted" | "unknown"
export type ConversationLayers = Pick<TaskAssessmentInput, "conversation" | "turn">

/** Rows read per turn: the current prompt plus enough prior rows to detect older history. */
export const SESSION_MESSAGES_READ = 6
const MAX_PRIOR_ENTRIES = 4
const COMMAND_ROW = /^\s*<(?:command-name|command-message|local-command-[a-z-]+)>/u
const UNAVAILABLE: ConversationLayers = { conversation: { availability: "unavailable" } }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

const hasEntries = (value: unknown) => Array.isArray(value) && value.length > 0

/** Maps one transcript row; `undefined` means the row's shape is not the declared one. */
function mapRow(row: unknown): ContextMessage[] | undefined {
  if (!isRecord(row) || (row.role !== "user" && row.role !== "assistant") || typeof row.text !== "string") return undefined
  if (row.role === "user" && COMMAND_ROW.test(row.text)) return []
  const entries: ContextMessage[] = []
  if (row.text.length > 0) entries.push({ role: row.role, text: row.text })
  // Tool activity is flagged, never read (Story 0017 D5).
  if (hasEntries(row.toolUses) || hasEntries(row.toolResults)) entries.push({ role: "tool", text: "" })
  return entries
}

/**
 * Builds the conversation layer from a `$.session.messages({ last })` result. The trailing row must
 * be the current prompt; anything else, a `{ deny }`, or an unexpected shape is `unavailable`.
 */
export function conversationFromSession(rows: unknown, currentText: string, state: TranscriptState): ConversationLayers {
  if (!Array.isArray(rows) || rows.length === 0) return UNAVAILABLE
  const current = rows[rows.length - 1]
  if (!isRecord(current) || current.role !== "user" || current.text !== currentText) return UNAVAILABLE
  const mapped: ContextMessage[] = []
  for (const row of rows.slice(0, -1)) {
    const entries = mapRow(row)
    if (entries === undefined) return UNAVAILABLE
    mapped.push(...entries)
  }
  const turn = { kind: rows.length === 1 && state === "fresh" ? "initial" as const : "continuation" as const }
  // One entry beyond the window tells the analysis that older history exists (Story 0017 D4).
  const value = mapped.slice(-(MAX_PRIOR_ENTRIES + 1))
  if (state === "fresh") return { conversation: { availability: "provided", value }, turn }
  return {
    conversation: { availability: "partial", reason: state === "compacted" ? "compacted" : "unknown", value },
    turn,
  }
}

const isPrompt = (row: unknown) => isRecord(row) && row.role === "user" && typeof row.text === "string"
  && row.text.length > 0 && !COMMAND_ROW.test(row.text) && !hasEntries(row.toolResults)

/**
 * Volatile, process-local knowledge of the session's history (V3). It holds counters and flags only,
 * never content. MANUAL turns are counted but never read.
 */
export class TranscriptHistory {
  private observed = false
  private compacted = false
  private resumed = false
  private mainTurns = 0

  sessionStarted(): void {
    this.observed = true
    this.compacted = false
    this.resumed = false
    this.mainTurns = 0
  }

  /** A main-conversation compaction was observed; the summary now reads as a user row. */
  compactionObserved(): void {
    this.compacted = true
  }

  /** Counts a main-loop `turn.start`; returns how many main turns this process saw before it. */
  turnStarted(): number {
    return this.mainTurns++
  }

  /**
   * Every prompt of this process started a main turn, so more prior prompts in the window than turns
   * seen means the history predates this process (a resume). Resume and compaction are sticky.
   */
  state(rows: unknown, turnsBefore: number): TranscriptState {
    if (!this.observed) return "unknown"
    if (this.compacted) return "compacted"
    if (!this.resumed && Array.isArray(rows) && rows.slice(0, -1).filter(isPrompt).length > turnsBefore) this.resumed = true
    return this.resumed ? "resumed" : "fresh"
  }
}
