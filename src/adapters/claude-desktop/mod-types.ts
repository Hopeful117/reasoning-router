/**
 * Minimal structural subset of the Claude Code 2.1.330 mod API used by this adapter
 * (Story 0013 Section 3). The engine's own declarations are authoritative; the built mod is
 * type-checked against them. Every field is read defensively because the API is early access.
 */
import type { BandElements } from "./band.ts"

export type StateKey = "mode" | "latest" | "probe" | "isProbeArmed"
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
  }
  clock: {
    now(): Promise<number>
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
export type TurnStepEvent = { turnId?: unknown; model?: unknown; effort?: unknown; agentId?: unknown }
export type TurnCompleteEvent = { turnId?: unknown; agentId?: unknown; reason?: unknown }
export type AbovePromptEvent = { props?: { hasSurvey?: unknown } }

type Next<E> = (e: E) => Promise<unknown>
type Hook<E> = ($: ModApi, e: E, next: Next<E>) => unknown
type StreamHook<E> = ($: ModApi, e: E, next: (e: E) => AsyncGenerator<unknown, unknown, unknown>) => AsyncGenerator<unknown, unknown, unknown>

export type On = {
  (event: "session.start", hook: Hook<unknown>): unknown
  (event: "session.end", hook: Hook<unknown>): unknown
  (event: "command.run", matcher: { command: string }, hook: Hook<CommandRunEvent>): unknown
  (event: "prompt.submit", hook: Hook<PromptSubmitEvent>): unknown
  (event: "turn.start", hook: Hook<TurnStartEvent>): unknown
  (event: "turn.step", hook: StreamHook<TurnStepEvent>): unknown
  (event: "turn.complete", hook: Hook<TurnCompleteEvent>): unknown
  (event: "ui.render", matcher: { component: "AbovePrompt" }, hook: Hook<AbovePromptEvent>): unknown
}
