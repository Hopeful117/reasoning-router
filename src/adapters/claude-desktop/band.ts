import type { ReasoningMode } from "../../core/mode-policy.ts"
import { describeProbe, describeSummary, modeLabel, type ProbeResult } from "./mode-commands.ts"
import type { TurnSummary } from "./turn-correlation.ts"

/** The mod environment's JSX factory (`h`), injected so the tree is testable outside the engine. */
export type ElementFactory = (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]) => unknown
export type BandElements = { Box: unknown; Text: unknown; Button: unknown }

export type BandView = {
  mode: ReasoningMode
  summary: TurnSummary | null
  probe: ProbeResult | null
  isProbeArmed: boolean
  /** Story 0023: adds the observed fact to the latest turn; off by default. */
  observing?: boolean
}

const MODES: readonly ReasoningMode[] = ["manual", "advisor", "auto"]

export function bandDetail(view: BandView): string {
  if (view.isProbeArmed) return "probe armed: next prompt will not be sent"
  if (view.mode === "manual") return "native settings preserved"
  if (view.summary !== null) return describeSummary(view.summary, view.observing === true)
  if (view.probe !== null) return `last probe: ${describeProbe(view.probe)}`
  return view.mode === "advisor" ? "recommendations appear after submission" : "waiting for an eligible turn"
}

/** One compact AbovePrompt row: mode, latest prompt-free decision, and mode buttons. */
export function renderBand(
  h: ElementFactory,
  elements: BandElements,
  view: BandView,
  onSelect: (mode: ReasoningMode) => unknown,
): unknown {
  const { Box, Text, Button } = elements
  return h(
    Box,
    { key: "reasoning-router", flexDirection: "row", columnGap: 1 },
    h(Text, { bold: true }, `Reasoning Router · ${modeLabel(view.mode)}`),
    h(Text, { dimColor: true, wrap: "truncate" }, bandDetail(view)),
    ...MODES.map((mode) =>
      h(Button, {
        key: `mode-${mode}`,
        label: mode === view.mode ? `${capitalize(mode)} ✓` : capitalize(mode),
        onPress: () => onSelect(mode),
      }),
    ),
  )
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1)
}
