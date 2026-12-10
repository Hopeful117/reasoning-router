import type { ReasoningMode } from "../../core/mode-policy.ts"
import type { BandElements, ElementFactory } from "./band.ts"
import type { SessionStats } from "../../core/routing-observation.ts"
import { describeConfig, efficiencyLines, historyLines, modeLabel, overviewLines, usageLines } from "./mode-commands.ts"
import { RECENT_TURN_LIMIT, type RoutingConfig, type TurnSummary } from "./turn-correlation.ts"

/** Story 0025: the pane id, which the `ui.render` matcher and `ui.open`/`ui.close` share. */
export const PANE_ID = "reasoning-router"
export const PANE_TITLE = "Reasoning Router"

export type PaneView = {
  mode: ReasoningMode
  summary: TurnSummary | null
  config: RoutingConfig
  /** Story 0023: the observed facts stay opt-in; they move from the band to this pane. */
  observing: boolean
  /** Story 0025 Increment C: the session's observation counters, present only while observation is on. */
  observation?: SessionStats
  /** Story 0025 Increment D: the latest completed turns, newest first (prompt-free summaries). */
  recent?: readonly TurnSummary[]
  /** Story 0025 Increment C′: the host's session usage value as read; undefined when not available. */
  usage?: unknown
}

/**
 * The native pane body: the Overview section, then the Efficiency section while observation is on.
 * Section buttons arrive with later sections. Text comes from the existing prompt-free projections.
 */
export function renderPane(h: ElementFactory, elements: BandElements, view: PaneView): unknown {
  const { Box, Text } = elements
  const turn = view.summary === null ? ["No eligible turn yet."] : overviewLines(view.summary, view.observing)
  const efficiency = view.observation === undefined ? [] : efficiencyLines(view.observation)
  return h(
    Box,
    { key: "reasoning-router-pane", flexDirection: "column", rowGap: 1 },
    h(Text, { bold: true }, "Overview"),
    h(Text, {}, `Mode: ${modeLabel(view.mode)}`),
    ...turn.map((line, index) => h(Text, { key: `turn-${index}` }, line)),
    h(Text, { dimColor: true }, `Routing: ${describeConfig(view.config)}`),
    ...(view.observation === undefined
      ? []
      : [
          h(Text, { bold: true, key: "efficiency-title" }, "Efficiency (observed, this session, volatile)"),
          ...efficiency.map((line, index) => h(Text, { key: `efficiency-${index}` }, line)),
        ]),
    h(Text, { bold: true, key: "usage-title" }, "Session usage"),
    ...usageLines(view.usage).map((line, index) => h(Text, { key: `usage-${index}` }, line)),
    h(Text, { bold: true, key: "history-title" }, "Recent turns (volatile, this session, prompt-free)"),
    ...historyLines(view.recent ?? [], RECENT_TURN_LIMIT).map((line, index) => h(Text, { key: `history-${index}` }, line)),
    h(Text, { dimColor: true }, "Requests are not evidence of provider effect. Display only."),
  )
}
