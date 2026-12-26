import { modeFromStoredMode, type ReasoningMode } from "../../core/mode-policy.ts"
import { renderBand, type ElementFactory } from "./band.ts"
import {
  COMMAND_ARGUMENT_HINT,
  COMMAND_DESCRIPTION,
  COMMAND_NAME,
  PANEL_OPENED_TEXT,
  PANEL_WAITING_TEXT,
  PROBE_ARMED_TEXT,
  PROBE_DROP_REASON,
  HELP_TEXT,
  USAGE_TEXT,
  modeChangedText,
  parseCommand,
  statusText,
  type ProbeResult,
} from "./mode-commands.ts"
import type { ModApi, On } from "./mod-types.ts"
import { PANE_ID, PANE_TITLE, paneSection, renderPane, type PaneSection } from "./panel.ts"
import { routingConfigFromOptions, semanticShadowFromOptions } from "./routing-config.ts"
import { describeSemanticState, describeSemanticTurn, SemanticShadow, type SemanticUse } from "./semantic-shadow.ts"
import { conversationFromSession, SESSION_MESSAGES_READ, TranscriptHistory } from "./session-context.ts"
import { TurnCorrelator, type TurnSummary } from "./turn-correlation.ts"

// The mod environment's global JSX factory.
declare const h: ElementFactory

const MODE = { plugin: "reasoning-router", key: "mode" } as const
const LATEST = { plugin: "reasoning-router", key: "latest" } as const
const PROBE = { plugin: "reasoning-router", key: "probe" } as const
const PROBE_ARMED = { plugin: "reasoning-router", key: "isProbeArmed" } as const
const SECTION = { plugin: "reasoning-router", key: "section" } as const

/** Story 0026: the selected section; a missing or unknown value reads as the Overview. */
async function readSection($: ModApi): Promise<PaneSection> {
  return paneSection((await $.state.get(SECTION)).value)
}

async function readMode($: ModApi): Promise<ReasoningMode> {
  return modeFromStoredMode((await $.state.get(MODE)).value)
}

/** Story 0025 Increment C′: fail-open host read; an absent or failing API is shown as not reported. */
async function readSessionUsage($: ModApi): Promise<unknown> {
  try {
    // Called in the engine's `$.noun.event(...)` form: `$.session` is not a value the engine accepts on its own.
    return await $.session!.usage!()
  } catch {
    return undefined
  }
}

async function readLatest($: ModApi): Promise<TurnSummary | null> {
  const { value } = await $.state.get(LATEST)
  return typeof value === "object" && value !== null ? (value as TurnSummary) : null
}

async function readProbe($: ModApi): Promise<ProbeResult | null> {
  const { value } = await $.state.get(PROBE)
  return typeof value === "object" && value !== null ? (value as ProbeResult) : null
}

async function readProbeArmed($: ModApi): Promise<boolean> {
  return (await $.state.get(PROBE_ARMED)).value === true
}

async function readNow($: ModApi): Promise<number> {
  try {
    return await $.clock.now()
  } catch {
    return Number.NaN // An unknown time expires any admission, so the turn is preserved.
  }
}

async function setMode($: ModApi, mode: ReasoningMode): Promise<void> {
  await $.state.set(MODE, mode)
}

/** Story 0025: opens the pane; a refused open reads as not placed, never as a routing change. */
async function openPanel($: ModApi): Promise<boolean> {
  try {
    return (await $.ui.open({ id: PANE_ID, title: PANE_TITLE, closeOnEscape: true })).isPlaced
  } catch {
    return false
  }
}

/** Band press: a pane that waits for a surface is announced with a toast, not a state change. */
async function openPanelFromBand($: ModApi): Promise<void> {
  if (await openPanel($)) return
  try {
    await $.ui.toast(PANEL_WAITING_TEXT)
  } catch {
    // Display only; a refused toast leaves the band unchanged.
  }
}

/**
 * Story 0013/0014 Claude Desktop adapter. MANUAL (default) never mutates a request; ADVISOR only
 * displays; AUTO rewrites `model` and `effort` (or `effort` alone) on eligible main-loop steps,
 * pinned per turn, for owner-enabled exact targets. Hook failures before `next` are skipped by
 * the engine, so the original request continues.
 */
export const register = (on: On, options?: unknown) => {
  const config = routingConfigFromOptions(options)
  const correlator = new TurnCorrelator(config)
  const history = new TranscriptHistory()
  // Story 0035 and 0044: no auxiliary call unless one of the two options is on; both share one call per turn.
  const semanticUse: SemanticUse = config.semanticRouting === true ? "routing" : semanticShadowFromOptions(options) ? "shadow" : "off"
  const semantic = new SemanticShadow()

  on("session.start", async ($, e, next) => {
    history.sessionStarted()
    try {
      await $.command.register({
        name: COMMAND_NAME,
        description: COMMAND_DESCRIPTION,
        argumentHint: COMMAND_ARGUMENT_HINT,
      })
    } catch {
      // A refused registration leaves the band buttons as the mode control.
    }
    return next(e)
  })

  on("session.end", async ($, e, next) => {
    correlator.reset()
    semantic.reset()
    try {
      // Story 0025: the pane is session-scoped; a failed close leaves the host's own disposal.
      await $.ui.close({ id: PANE_ID })
    } catch {
      // Nothing to close, or the host already removed it.
    }
    try {
      await Promise.all([
        $.state.set(MODE, "manual"),
        $.state.set(LATEST, null),
        $.state.set(PROBE, null),
        $.state.set(PROBE_ARMED, false),
        $.state.set(SECTION, "overview"),
      ])
    } catch {
      // State is session-scoped; a failed reset still leaves the new session at its default.
    }
    return next(e)
  })

  on("command.run", { command: COMMAND_NAME }, async ($, e) => {
    const action = parseCommand(e.args)
    if (action.kind === "set-mode") {
      await setMode($, action.mode)
      return { text: modeChangedText(action.mode), isTextDisplayOnly: true }
    }
    if (action.kind === "probe") {
      await $.state.set(PROBE_ARMED, true)
      return { text: PROBE_ARMED_TEXT, isTextDisplayOnly: true }
    }
    if (action.kind === "panel") {
      const placed = await openPanel($)
      return { text: placed ? PANEL_OPENED_TEXT : PANEL_WAITING_TEXT, isTextDisplayOnly: true }
    }
    if (action.kind === "observe") {
      correlator.setObserving(action.on)
      const text = action.on
        ? "Reasoning Router observation: on for this session (volatile, opt-in). Routing is unchanged; counters start at zero."
        : "Reasoning Router observation: off. Counters cleared."
      return { text, isTextDisplayOnly: true }
    }
    if (action.kind === "status") {
      const latest = await readLatest($)
      const parts = [statusText(await readMode($), latest, await readProbe($), config, correlator.observation)]
      const semanticTurn = describeSemanticTurn(latest?.semantic, semanticUse)
      if (semanticTurn !== undefined) parts.push(semanticTurn)
      parts.push(describeSemanticState(semanticUse, semantic))
      return { text: parts.join("\n"), isTextDisplayOnly: true }
    }
    if (action.kind === "help") return { text: HELP_TEXT, isTextDisplayOnly: true }
    return { text: USAGE_TEXT, isTextDisplayOnly: true }
  })

  on("prompt.submit", async ($, e, next) => {
    if (e.command === undefined && (await readProbeArmed($))) {
      const probe: ProbeResult = {
        originKind: typeof e.origin?.kind === "string" ? e.origin.kind : "unknown",
        isMeta: e.isMeta !== undefined,
        hasAttachments: Array.isArray(e.attachments) && e.attachments.length > 0,
      }
      await $.state.set(PROBE_ARMED, false)
      await $.state.set(PROBE, probe)
      return { drop: PROBE_DROP_REASON }
    }
    const settle = await correlator.admit({
      text: e.text,
      originKind: e.origin?.kind,
      isMeta: e.isMeta,
      command: e.command,
      turnId: e.turnId,
      hasAttachments: Array.isArray(e.attachments) && e.attachments.length > 0,
      mode: await readMode($),
      now: await readNow($),
    })
    let result: unknown
    try {
      result = await next(e)
    } catch (error) {
      settle("failed")
      throw error
    }
    const dropped = typeof result === "object" && result !== null && typeof (result as { drop?: unknown }).drop === "string"
    settle(dropped ? "dropped" : "entered")
    return result
  })

  // Story 0017 V3: a main-conversation compaction makes later windows partial. Observation only.
  on("session.compact", async ($, e, next) => {
    if (e.agentId === undefined) {
      history.compactionObserved()
      correlator.noteCompaction()
    }
    return next(e)
  })

  on("turn.start", async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)
    const turnsBefore = history.turnStarted()
    const text = e.text
    const summary = await correlator.startTurn({
      turnId: e.turnId,
      agentId: e.agentId,
      text,
      mode: await readMode($),
      now: await readNow($),
      // Story 0017 Section 4.4: one bounded read, only for an eligible correlated turn in AUTO or ADVISOR.
      // `$` nouns are only ever called at the call site; a missing API throws and the correlator fails open.
      readConversation: async () => {
        if (typeof text !== "string") return { conversation: { availability: "unavailable" } }
        const rows = await $.session!.messages({ last: SESSION_MESSAGES_READ })
        return conversationFromSession(rows, text, history.state(rows, turnsBefore))
      },
      // Story 0035: one bounded call, awaited before dispatch; any failure is a finite outcome, never a throw.
      shadow: semanticUse !== "off"
        ? async (shadowInput) => {
            try {
              return await semantic.run(
                { turnId: String(e.turnId), text: shadowInput.text, messages: shadowInput.messages, assessment: shadowInput.assessment },
                // Called at the call site (the mod validator forbids reading `$.model` as a value); an absent API throws and is a host outcome.
                (args) => $.model.complete(args),
              )
            } catch {
              return { outcome: "host_unavailable" as const }
            }
          }
        : undefined,
    })
    if (summary !== undefined) await $.state.set(LATEST, summary)
    return next(e)
  })

  on("turn.step", async function* ($, e, next) {
    if (e.agentId !== undefined) return yield* next(e)
    // The decision is pinned per turn (Story 0014 D6), so the mode is not re-read here.
    const decision = correlator.step({ turnId: e.turnId, agentId: e.agentId, model: e.model, effort: e.effort })
    const request =
      decision.kind === "override"
        ? { ...e, ...(decision.model === undefined ? {} : { model: decision.model }), effort: decision.effort }
        : e
    const result = yield* next(request)
    try {
      const response = result as { usage?: unknown; serverToolUses?: unknown } | undefined
      correlator.observe({
        turnId: e.turnId,
        agentId: e.agentId,
        index: e.index,
        usage: response?.usage,
        serverToolUses: response?.serverToolUses,
      })
    } catch {
      // Observation never affects the response.
    }
    return result
  })

  on("turn.complete", async ($, e, next) => {
    const summary = correlator.complete({ turnId: e.turnId, agentId: e.agentId, reason: e.reason, now: await readNow($) })
    if (summary !== undefined) await $.state.set(LATEST, summary)
    return next(e)
  })

  on("ui.render", { component: "AbovePrompt" }, async ($, e, next) => {
    if (e.props?.hasSurvey === true) return next(e)
    const view = {
      mode: await readMode($),
      summary: await readLatest($),
      probe: await readProbe($),
      isProbeArmed: await readProbeArmed($),
    }
    return renderBand(
      h,
      $.ui.resolve(e),
      view,
      (mode) => setMode($, mode),
      () => openPanelFromBand($),
    )
  })

  // Story 0025: the native pane reads the same state the band reads; drawing stays pure.
  on("ui.render", { component: "Pane", requestId: PANE_ID }, async ($, e, next) => {
    if (e.requestId !== PANE_ID) return next(e)
    const view = {
      mode: await readMode($),
      summary: await readLatest($),
      config,
      observing: correlator.observing,
      ...(correlator.observation === undefined ? {} : { observation: correlator.observation }),
      recent: correlator.recentTurns,
      usage: await readSessionUsage($),
      section: await readSection($),
      // Story 0026: a press writes only the section, in this handler; rendering writes nothing.
      onSection: (section: PaneSection) => $.state.set(SECTION, section),
    }
    return renderPane(h, $.ui.resolve(e), view)
  })
}
