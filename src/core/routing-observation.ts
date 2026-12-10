/**
 * Story 0023: provider-independent observation of routed turns. Pure, bounded aggregation only:
 * adapters convert their native events to `TurnObservation` and discard the raw event. No prompt,
 * tool, or credential content, no provider types, and no routing input. Denominators are reported
 * by the caller next to each count; missing values are counted as unavailable, never as zero.
 */

export type CompletionStatus = "answered" | "aborted" | "errored" | "refused" | "unknown"

/** One main-loop turn, as observed. `usage` is present only when the adapter reported token counts. */
export type TurnObservation = {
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
  }
}

/** Folds one turn into the counters. Mutates `stats`; keeps no observation. */
export function foldObservation(stats: SessionStats, turn: TurnObservation): void {
  stats.turnsObserved += 1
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
