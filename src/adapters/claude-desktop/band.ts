import type { ReasoningMode } from "../../core/mode-policy.ts"
import { describeProbe, modeLabel, requestedProfileText, type ProbeResult } from "./mode-commands.ts"
import type { TurnSummary } from "./turn-correlation.ts"

/** The mod environment's JSX factory (`h`), injected so the tree is testable outside the engine. */
export type ElementFactory = (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]) => unknown
export type BandElements = { Box: unknown; Text: unknown; Button: unknown }

export type BandView = {
  mode: ReasoningMode
  summary: TurnSummary | null
  probe: ProbeResult | null
  isProbeArmed: boolean
}

const MODES: readonly ReasoningMode[] = ["manual", "advisor", "auto"]

/**
 * Story 0025 Increment A: the single band line after the mode. Shows only what the latest turn
 * requested (or, in ADVISOR, recommended), a probe notice, or a mode-level hint. Rationale and
 * observation live in the native pane.
 */
export function bandDetail(view: BandView): string {
  if (view.isProbeArmed) return "probe armed: next prompt will not be sent"
  if (view.mode === "manual") return "native settings preserved"
  if (view.summary !== null) return requestedProfileText(view.summary)
  if (view.probe !== null) return `last probe: ${describeProbe(view.probe)}`
  return view.mode === "advisor" ? "recommendations appear after submission" : "waiting for an eligible turn"
}

/**
 * One compact AbovePrompt row: identity and mode, the latest requested profile, the mode buttons,
 * and a control that opens the native panel.
 */
export function renderBand(
  h: ElementFactory,
  elements: BandElements,
  view: BandView,
  onSelect: (mode: ReasoningMode) => unknown,
  onOpenPanel: () => unknown,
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
    h(Button, { key: "panel-open", label: "Panel ▸", onPress: () => onOpenPanel() }),
  )
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1)
}
