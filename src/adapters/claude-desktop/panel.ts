import type { ReasoningMode } from "../../core/mode-policy.ts"
import type { BandElements, ElementFactory } from "./band.ts"
import type { SessionStats } from "../../core/routing-observation.ts"
import {
  describeConfig,
  efficiencyDetailLines,
  efficiencyLines,
  historyLines,
  modeLabel,
  overviewLines,
  usageLines,
} from "./mode-commands.ts"
import { RECENT_TURN_LIMIT, type RoutingConfig, type TurnSummary } from "./turn-correlation.ts"

/** Story 0025: the pane id, which the `ui.render` matcher and `ui.open`/`ui.close` share. */
export const PANE_ID = "reasoning-router"
export const PANE_TITLE = "Reasoning Router"

/** Story 0026: the three pane sections. The selected one is held in `$.state` (key `section`). */
export type PaneSection = "overview" | "efficiency" | "activity"
export const PANE_SECTIONS: readonly PaneSection[] = ["overview", "efficiency", "activity"]
const SECTION_LABEL: Record<PaneSection, string> = { overview: "Overview", efficiency: "Efficiency", activity: "Activity" }

/** Unknown or missing values read as the Overview, so a missing key never breaks the pane. */
export function paneSection(value: unknown): PaneSection {
  return PANE_SECTIONS.includes(value as PaneSection) ? (value as PaneSection) : "overview"
}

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
  /** Story 0026: the selected section; defaults to the Overview. */
  section?: PaneSection
  /** Story 0026: called by a section button press; the only write path for the section. */
  onSection?: (section: PaneSection) => unknown
}

/**
 * The native pane: a title, a section strip of three Buttons (the selected one marked `✓`, as in the
 * band), the selected section's body, and one footer. Text comes from the existing prompt-free projections.
 */
export function renderPane(h: ElementFactory, elements: BandElements, view: PaneView): unknown {
  const { Box, Text, Button } = elements
  const section = view.section ?? "overview"
  return h(
    Box,
    { key: "reasoning-router-pane", flexDirection: "column", rowGap: 1 },
    h(Text, { bold: true, key: "pane-title" }, PANE_TITLE),
    h(
      Box,
      { key: "pane-sections", flexDirection: "row", columnGap: 1 },
      ...PANE_SECTIONS.map((value) =>
        h(Button, {
          key: `section-${value}`,
          label: value === section ? `${SECTION_LABEL[value]} ✓` : SECTION_LABEL[value],
          onPress: () => view.onSection?.(value),
        }),
      ),
    ),
    ...sectionBody(h, elements, view, section),
    h(Text, { dimColor: true, key: "pane-footer" }, "Requests are not evidence of provider effect. Display only."),
  )
}

function sectionBody(h: ElementFactory, elements: BandElements, view: PaneView, section: PaneSection): unknown[] {
  const { Text } = elements
  const lines = (keyPrefix: string, items: readonly string[], dim = false) =>
    items.map((line, index) => h(Text, { key: `${keyPrefix}-${index}`, dimColor: dim }, line))
  if (section === "overview") {
    const turn =
      view.summary === null
        ? [view.mode === "manual" ? "MANUAL preserves native settings; nothing is classified." : "No eligible turn yet. Submit a prompt in AUTO or ADVISOR to see its routing overview."]
        : overviewLines(view.summary, view.observing)
    return [
      h(Text, { bold: true, key: "overview-title" }, "Overview"),
      h(Text, { key: "overview-mode" }, `Mode: ${modeLabel(view.mode)}`),
      ...lines("turn", turn),
      ...lines("routing", [`Routing: ${describeConfig(view.config)}`], true),
    ]
  }
  if (section === "efficiency") {
    const observed =
      view.observation === undefined
        ? ["Observation is off. Run `/reasoning-router observe on` to count this session's turns (volatile)."]
        : view.observation.turnsObserved === 0
          ? ["Observation on. No turn observed yet."]
          : [...efficiencyLines(view.observation), ...efficiencyDetailLines(view.observation)]
    return [
      h(Text, { bold: true, key: "efficiency-title" }, "Efficiency (observed, this session, volatile)"),
      ...lines("efficiency", observed),
      h(Text, { bold: true, key: "usage-title" }, "Native usage (CLI-reported)"),
      ...lines("usage", usageLines(view.usage)),
    ]
  }
  return [
    h(Text, { bold: true, key: "activity-title" }, "Activity (volatile, this session, prompt-free)"),
    ...lines("activity", historyLines(view.recent ?? [], RECENT_TURN_LIMIT)),
  ]
}
