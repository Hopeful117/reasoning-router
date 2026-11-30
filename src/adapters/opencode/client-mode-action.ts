import {
  MODE_COMMAND,
  MODE_COMMAND_DESCRIPTION,
  isHostSessionID,
} from "./mode-control.ts"
import type { ReasoningMode } from "../../core/mode-policy.ts"

export interface ModeActionClient {
  command: {
    list(): Promise<{
      data: Array<{ name: string; description?: string }>
    }>
  }
  session: {
    command(input: { sessionID: string; name: string; text: string }): Promise<void>
  }
}

export type ModeActionResult =
  | { ok: true; mode: ReasoningMode }
  | { ok: false; mode: ReasoningMode }

export async function requestSessionMode(
  client: ModeActionClient,
  sessionID: unknown,
  mode: ReasoningMode,
): Promise<ModeActionResult> {
  if (!isHostSessionID(sessionID)) return { ok: false, mode }

  try {
    const commands = await client.command.list()
    const registration = commands.data.find((command) => command.name === MODE_COMMAND)
    if (registration?.description !== MODE_COMMAND_DESCRIPTION) return { ok: false, mode }

    await client.session.command({ sessionID, name: MODE_COMMAND, text: mode })
    return { ok: true, mode }
  } catch {
    return { ok: false, mode }
  }
}
