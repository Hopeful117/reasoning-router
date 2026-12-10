import type { ReasoningMode } from "../../core/mode-policy.ts"
import type { BandElements, ElementFactory } from "./band.ts"
import { describeConfig, modeLabel, overviewLines } from "./mode-commands.ts"
import type { RoutingConfig, TurnSummary } from "./turn-correlation.ts"

/** Story 0025: the pane id, which the `ui.render` matcher and `ui.open`/`ui.close` share. */
export const PANE_ID = "reasoning-router"
export const PANE_TITLE = "Reasoning Router"

export type PaneView = {
  mode: ReasoningMode
  summary: TurnSummary | null
  config: RoutingConfig
  /** Story 0023: the observed facts stay opt-in; they move from the band to this pane. */
  observing: boolean
}

/**
 * The native pane body. Overview only: Increment B lists the latest turn one labelled fact per line;
 * section buttons and the other sections arrive later. Text comes from the existing prompt-free projections.
 */
export function renderPane(h: ElementFactory, elements: BandElements, view: PaneView): unknown {
  const { Box, Text } = elements
  const turn = view.summary === null ? ["No eligible turn yet."] : overviewLines(view.summary, view.observing)
  return h(
    Box,
    { key: "reasoning-router-pane", flexDirection: "column", rowGap: 1 },
    h(Text, { bold: true }, "Overview"),
    h(Text, {}, `Mode: ${modeLabel(view.mode)}`),
    ...turn.map((line, index) => h(Text, { key: `turn-${index}` }, line)),
    h(Text, { dimColor: true }, `Routing: ${describeConfig(view.config)}`),
    h(Text, { dimColor: true }, "Requests are not evidence of provider effect. Display only."),
  )
}
