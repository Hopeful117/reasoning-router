/**
 * Story 0023: provider-independent observation of routed turns. Pure, bounded aggregation only:
 * adapters convert their native events to `TurnObservation` and discard the raw event. No prompt,
 * tool, or credential content, no provider types, and no routing input. Denominators are reported
 * by the caller next to each count; missing values are counted as unavailable, never as zero.
 */

export type CompletionStatus = "answered" | "aborted" | "errored" | "refused" | "unknown"

/**
 * Story 0024 Increment 1: how this turn's answering model relates to the previous observed turn's.
 * `none` means no previous observed turn in the session; `unknown` means either model is unreported,
 * or a manual turn or an unfinished turn broke the sequence. `switch-back` is A→B→A.
 */
export type TransitionClass = "none" | "preserved" | "switch" | "switch-back" | "unknown"

/** Story 0024 Increment 1: time since the previous main-loop turn completed, bucketed. */
export type GapBucket = "under-5m" | "5-60m" | "over-60m" | "unknown"

export const TRANSITION_CLASSES: readonly TransitionClass[] = ["none", "preserved", "switch", "switch-back", "unknown"]
export const GAP_BUCKETS: readonly GapBucket[] = ["under-5m", "5-60m", "over-60m", "unknown"]

/** Token sums and turn counts for one class; sums include only turns that reported usage. */
export type ClassCell = { turns: number; withUsage: number; cacheRead: number; cacheCreation: number }

/** One main-loop turn, as observed. `usage` is present only when the adapter reported token counts. */
export type TurnObservation = {
  /** Story 0024: optional so that observations without the Increment 1 facts count as `unknown`. */
  transition?: TransitionClass
  gap?: GapBucket
  firstTurn?: boolean
  compacted?: boolean
  correlated: boolean
  eligible: boolean
  /** At least one step had an override requested (requested, not provider-confirmed). */
  applied: boolean
  /** The pinned decision was a model-and-effort profile that requested a model change. */
  modelChange: boolean
  /** The pinned decision was effort-only on the native model. */
  effortOnly: boolean
  /** The answering model differed from the requested one (a fallback was observed). */
  fallback: boolean
  /** The adapter could not read any answering model for the turn. */
  answeringModelUnavailable: boolean
  steps: { seen: number; withUsage: number; duplicates: number }
  usage?: { input: number; output: number; cacheRead: number; cacheCreation: number }
  completion: CompletionStatus
}

export type SessionStats = {
  turnsObserved: number
  turnsCorrelated: number
  turnsEligible: number
  turnsApplied: number
  turnsModelChange: number
  turnsEffortOnly: number
  turnsFallback: number
  completions: Record<CompletionStatus, number>
  /** Token sums over every reported step; the cache read ratio is shown with `turnsWithoutUsage`. */
  usage: { input: number; output: number; cacheRead: number; cacheCreation: number }
  /** Cache creation summed over model-change turns only, with their count (Story 0014 counters). */
  modelChangeCacheCreation: number
  /** Turns with no reported usage: their tokens are not in the sums. */
  turnsWithoutUsage: number
  /** Turns where some steps reported usage and others did not: their reported tokens are in the sums. */
  turnsPartialUsage: number
  turnsWithoutAnsweringModel: number
  duplicateSteps: number
  /** Story 0024 Increment 1: per transition class, with n (`turns`) beside each cache sum. */
  transitions: Record<TransitionClass, ClassCell>
  /** Story 0024 Increment 1: per gap bucket since the previous main-loop turn. */
  gaps: Record<GapBucket, ClassCell>
  firstTurns: number
  compactedTurns: number
}

function emptyCell(): ClassCell {
  return { turns: 0, withUsage: 0, cacheRead: 0, cacheCreation: 0 }
}

export function emptySessionStats(): SessionStats {
  return {
    turnsObserved: 0,
    turnsCorrelated: 0,
    turnsEligible: 0,
    turnsApplied: 0,
    turnsModelChange: 0,
    turnsEffortOnly: 0,
    turnsFallback: 0,
    completions: { answered: 0, aborted: 0, errored: 0, refused: 0, unknown: 0 },
    usage: { input: 0, output: 0, cacheRead: 0, cacheCreation: 0 },
    modelChangeCacheCreation: 0,
    turnsWithoutUsage: 0,
    turnsPartialUsage: 0,
    turnsWithoutAnsweringModel: 0,
    duplicateSteps: 0,
    transitions: { none: emptyCell(), preserved: emptyCell(), switch: emptyCell(), "switch-back": emptyCell(), unknown: emptyCell() },
    gaps: { "under-5m": emptyCell(), "5-60m": emptyCell(), "over-60m": emptyCell(), unknown: emptyCell() },
    firstTurns: 0,
    compactedTurns: 0,
  }
}

function addToCell(cell: ClassCell, turn: TurnObservation): void {
  cell.turns += 1
  if (turn.usage === undefined) return
  cell.withUsage += 1
  cell.cacheRead += turn.usage.cacheRead
  cell.cacheCreation += turn.usage.cacheCreation
}

/** Folds one turn into the counters. Mutates `stats`; keeps no observation. */
export function foldObservation(stats: SessionStats, turn: TurnObservation): void {
  stats.turnsObserved += 1
  addToCell(stats.transitions[turn.transition ?? "unknown"], turn)
  addToCell(stats.gaps[turn.gap ?? "unknown"], turn)
  if (turn.firstTurn === true) stats.firstTurns += 1
  if (turn.compacted === true) stats.compactedTurns += 1
  if (turn.correlated) stats.turnsCorrelated += 1
  if (turn.eligible) stats.turnsEligible += 1
  if (turn.applied) stats.turnsApplied += 1
  if (turn.modelChange) stats.turnsModelChange += 1
  if (turn.effortOnly) stats.turnsEffortOnly += 1
  if (turn.fallback) stats.turnsFallback += 1
  stats.completions[turn.completion] += 1
  stats.duplicateSteps += turn.steps.duplicates
  if (turn.answeringModelUnavailable) stats.turnsWithoutAnsweringModel += 1
  if (turn.usage === undefined) {
    stats.turnsWithoutUsage += 1
    return
  }
  if (turn.steps.withUsage < turn.steps.seen) stats.turnsPartialUsage += 1
  stats.usage.input += turn.usage.input
  stats.usage.output += turn.usage.output
  stats.usage.cacheRead += turn.usage.cacheRead
  stats.usage.cacheCreation += turn.usage.cacheCreation
  if (turn.modelChange) stats.modelChangeCacheCreation += turn.usage.cacheCreation
}

/** Cache read share of the input-side tokens over reported steps; `undefined` when none are reported. */
export function cacheReadRatio(stats: SessionStats): number | undefined {
  const total = stats.usage.input + stats.usage.cacheRead + stats.usage.cacheCreation
  return total === 0 ? undefined : stats.usage.cacheRead / total
}

export function aggregateObservations(turns: Iterable<TurnObservation>): SessionStats {
  const stats = emptySessionStats()
  for (const turn of turns) foldObservation(stats, turn)
  return stats
}
