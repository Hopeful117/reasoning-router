/**
 * Minimal structural subset of the Claude Code 2.1.330 mod API used by this adapter
 * (Story 0013 Section 3). The engine's own declarations are authoritative; the built mod is
 * type-checked against them. Every field is read defensively because the API is early access.
 */
import type { BandElements } from "./band.ts"

/** Story 0026: `section` is the pane's selected section, volatile and reset on session end. */
export type StateKey = "mode" | "latest" | "probe" | "isProbeArmed" | "section"
export type StateRef = { readonly plugin: "reasoning-router"; readonly key: StateKey }

export type ModApi = {
  state: {
    get(ref: StateRef): Promise<{ value?: unknown; version: number }>
    set(ref: StateRef, value: unknown): Promise<unknown>
  }
  command: {
    register(spec: { name: string; description: string; argumentHint?: string }): Promise<unknown>
  }
  ui: {
    resolve(e: unknown): BandElements
    /** Story 0025: opens the native pane. `isPlaced` is false while no surface places panes yet. */
    open(spec: { id: string; title?: string; closeOnEscape?: boolean }): Promise<{ isPlaced: boolean; reason?: string }>
    /** Story 0025: closes the pane by id; a missing pane is a no-op. */
    close(spec: { id: string }): Promise<unknown>
    toast(text: string): Promise<unknown>
  }
  clock: {
    now(): Promise<number>
  }
  /** Story 0035: declared by the host; read only for an eligible SHADOW turn. Called at the call site. */
  model: {
    complete(args: { model: string; effort: string; prompt: string; maxTokens: number; timeoutMs: number }): Promise<unknown>
  }
  /** Story 0017: declared on 2.1.330; read once per eligible AUTO or ADVISOR turn. */
  session?: {
    messages(args: { last: number }): Promise<unknown>
    /** Story 0025 Increment C′: CLI-reported session usage. Not verified on Desktop; read fail-open, never required. */
    usage?(): Promise<unknown>
  }
}

export type PromptSubmitEvent = {
  text?: unknown
  command?: unknown
  isMeta?: unknown
  attachments?: unknown
  turnId?: unknown
  origin?: { kind?: unknown }
}
export type CommandRunEvent = { command?: unknown; args?: unknown }
export type TurnStartEvent = { text?: unknown; turnId?: unknown; agentId?: unknown }
export type TurnStepEvent = { turnId?: unknown; index?: unknown; model?: unknown; effort?: unknown; agentId?: unknown }
export type SessionCompactEvent = { agentId?: unknown; trigger?: unknown }
export type TurnCompleteEvent = { turnId?: unknown; agentId?: unknown; reason?: unknown }
export type AbovePromptEvent = { props?: { hasSurvey?: unknown } }
export type PaneRenderEvent = { requestId?: unknown; component?: unknown }

type Next<E> = (e: E) => Promise<unknown>
type Hook<E> = ($: ModApi, e: E, next: Next<E>) => unknown
type StreamHook<E> = ($: ModApi, e: E, next: (e: E) => AsyncGenerator<unknown, unknown, unknown>) => AsyncGenerator<unknown, unknown, unknown>

export type On = {
  (event: "session.start", hook: Hook<unknown>): unknown
  (event: "session.end", hook: Hook<unknown>): unknown
  (event: "session.compact", hook: Hook<SessionCompactEvent>): unknown
  (event: "command.run", matcher: { command: string }, hook: Hook<CommandRunEvent>): unknown
  (event: "prompt.submit", hook: Hook<PromptSubmitEvent>): unknown
  (event: "turn.start", hook: Hook<TurnStartEvent>): unknown
  (event: "turn.step", hook: StreamHook<TurnStepEvent>): unknown
  (event: "turn.complete", hook: Hook<TurnCompleteEvent>): unknown
  (event: "ui.render", matcher: { component: "AbovePrompt" }, hook: Hook<AbovePromptEvent>): unknown
  (event: "ui.render", matcher: { component: "Pane"; requestId: string }, hook: Hook<PaneRenderEvent>): unknown
}
