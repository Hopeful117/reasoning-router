import type { ReasoningMode } from "../../core/mode-policy.ts"
import type { BandElements, ElementFactory } from "./band.ts"
import { describeConfig, describeSummary, modeLabel } from "./mode-commands.ts"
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
 * Story 0025 Increment A: the native pane body. Overview only; section buttons and the other
 * sections arrive in later increments. Text is built from the existing prompt-free projections.
 */
export function renderPane(h: ElementFactory, elements: BandElements, view: PaneView): unknown {
  const { Box, Text } = elements
  return h(
    Box,
    { key: "reasoning-router-pane", flexDirection: "column", rowGap: 1 },
    h(Text, { bold: true }, "Overview"),
    h(Text, {}, `Mode: ${modeLabel(view.mode)}`),
    h(Text, {}, view.summary === null ? "No eligible turn yet." : `Latest turn: ${describeSummary(view.summary, view.observing)}`),
    h(Text, { dimColor: true }, `Routing: ${describeConfig(view.config)}`),
    h(Text, { dimColor: true }, "Requests are not evidence of provider effect. Display only."),
  )
}
