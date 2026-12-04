import { Plugin } from "@opencode/plugin"
import type { CommandInvocation } from "@opencode/plugin/promise/command"
import {
  modeFromAutoMembership,
  parseModeArgument,
  type ReasoningMode,
} from "../../core/mode-policy.ts"
import { TurnIdentityRegistry } from "./turn-identity.ts"

export const MODE_COMMAND = "reasoning-router"
export const MODE_COMMAND_DESCRIPTION =
  "Reasoning Router session mode control (AUTO/MANUAL; reasoning-router-mode-v1)"
export const MAX_AUTO_SESSIONS = 128

type SessionID = CommandInvocation["sessionID"]
type EventContext = Plugin.Context
type ModeCommandErrorCode = "INVALID_SESSION" | "INVALID_ARGUMENT" | "CAPACITY" | "CONTROL_UNAVAILABLE"

export class ModeCommandError extends Error {
  readonly code: ModeCommandErrorCode

  constructor(code: ModeCommandErrorCode, message: string) {
    super(message)
    this.name = "ModeCommandError"
    this.code = code
  }
}

export function isHostSessionID(value: unknown): value is SessionID {
  return typeof value === "string" && value.startsWith("ses")
}

export class AutoSessionModes {
  readonly #autoSessions = new Set<SessionID>()
  readonly #listeners = new Set<(sessionID: SessionID, mode: "auto" | "manual") => void>()
  readonly identities = new TurnIdentityRegistry()
  #enabled = true

  get size(): number {
    return this.#autoSessions.size
  }

  mode(sessionID: unknown): ReasoningMode {
    if (!this.#enabled || !isHostSessionID(sessionID)) return "manual"
    return modeFromAutoMembership(this.#autoSessions.has(sessionID))
  }

  set(sessionID: unknown, input: unknown): ReasoningMode {
    if (!isHostSessionID(sessionID)) {
      throw new ModeCommandError("INVALID_SESSION", "A valid OpenCode session is required.")
    }

    const mode = parseModeArgument(input)
    if (!mode) {
      throw new ModeCommandError("INVALID_ARGUMENT", "Use exactly `auto` or `manual`.")
    }

    if (mode === "manual") {
      this.#autoSessions.delete(sessionID)
      this.identities.clearSession(sessionID)
      this.#notify(sessionID, mode)
      return "manual"
    }

    if (!this.#enabled) {
      throw new ModeCommandError("CONTROL_UNAVAILABLE", "Reasoning Router mode control is unavailable.")
    }
    if (this.#autoSessions.has(sessionID)) return "auto"
    if (this.#autoSessions.size >= MAX_AUTO_SESSIONS) {
      throw new ModeCommandError("CAPACITY", "AUTO session limit reached; existing sessions were not changed.")
    }

    this.#autoSessions.add(sessionID)
    this.identities.initializeSession(sessionID)
    this.#notify(sessionID, mode)
    return "auto"
  }

  onChange(listener: (sessionID: SessionID, mode: "auto" | "manual") => void): () => void {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  delete(sessionID: unknown): void {
    if (isHostSessionID(sessionID)) {
      this.#autoSessions.delete(sessionID)
      this.identities.clearSession(sessionID)
      this.#notify(sessionID, "manual")
    }
  }

  disable(): void {
    this.#enabled = false
    for (const sessionID of this.#autoSessions) this.#notify(sessionID, "manual")
    this.#autoSessions.clear()
    this.identities.clear()
  }

  clear(): void {
    for (const sessionID of this.#autoSessions) this.#notify(sessionID, "manual")
    this.#autoSessions.clear()
    this.identities.clear()
  }

  #notify(sessionID: SessionID, mode: "auto" | "manual"): void {
    for (const listener of this.#listeners) {
      try {
        listener(sessionID, mode)
      } catch {
        // Observers cannot change mode-command outcomes.
      }
    }
  }
}

function isOwnedCommand(command: { name: string; description?: string }): boolean {
  return command.name === MODE_COMMAND && command.description === MODE_COMMAND_DESCRIPTION
}

async function ownsCommand(ctx: EventContext): Promise<boolean> {
  const result = await ctx.command.list()
  return result.data.some(isOwnedCommand)
}

async function watchCommandAndSessionEvents(
  ctx: EventContext,
  modes: AutoSessionModes,
  signal: AbortSignal,
): Promise<void> {
  for await (const event of ctx.event.subscribe({
    types: ["session.deleted", "command.updated"],
    signal,
  })) {
    if (event.type === "session.deleted") {
      modes.delete(event.data.sessionID)
      continue
    }

    try {
      if (!(await ownsCommand(ctx))) modes.disable()
    } catch {
      modes.disable()
    }
  }
}

export async function setupModeControl(ctx: EventContext): Promise<{
  modes: AutoSessionModes
  cleanup: () => Promise<void>
}> {
  const modes = new AutoSessionModes()
  const controller = new AbortController()
  let commandRegistration: Awaited<ReturnType<typeof ctx.command.transform>> | undefined
  let eventTask: Promise<void> | undefined

  try {
    const existing = await ctx.command.list()
    if (existing.data.some((command) => command.name === MODE_COMMAND)) {
      modes.disable()
      return {
        modes,
        cleanup: async () => modes.clear(),
      }
    }

    commandRegistration = await ctx.command.transform((editor) => {
      editor.add({
        name: MODE_COMMAND,
        description: MODE_COMMAND_DESCRIPTION,
        execute: async ({ sessionID, prompt }) => {
          modes.set(sessionID, prompt.text)
        },
      })
    })

    if (!(await ownsCommand(ctx))) {
      modes.disable()
      await commandRegistration.dispose()
      commandRegistration = undefined
      return {
        modes,
        cleanup: async () => modes.clear(),
      }
    }

    eventTask = watchCommandAndSessionEvents(ctx, modes, controller.signal).catch(() => {
      modes.disable()
    })
  } catch {
    modes.disable()
    await commandRegistration?.dispose().catch(() => undefined)
  }

  return {
    modes,
    cleanup: async () => {
      controller.abort()
      await commandRegistration?.dispose().catch(() => undefined)
      modes.clear()
      await eventTask?.catch(() => undefined)
    },
  }
}
