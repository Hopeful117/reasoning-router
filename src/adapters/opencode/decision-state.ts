import {
  projectEvaluation,
  type DecisionSnapshot,
  type RouteEvaluation,
} from "../../core/decision-projection.ts"
import type { ReasoningMode } from "../../core/mode-policy.ts"
import { MAX_NON_MANUAL_SESSIONS } from "./mode-control.ts"

type StoredSnapshot = Omit<DecisionSnapshot, "mode">

/**
 * Volatile, latest-only decision state. Entries exist only for AUTO sessions,
 * so the existing mode cap also bounds this store.
 */
export class DecisionState {
  readonly #sessions = new Map<string, StoredSnapshot>()
  readonly #listeners = new Set<() => void>()
  #revision = 0

  get size(): number {
    return this.#sessions.size
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener)
    return () => this.#listeners.delete(listener)
  }

  snapshot(sessionID: string, mode: ReasoningMode): DecisionSnapshot {
    const stored = mode === "auto" ? this.#sessions.get(sessionID) : undefined
    return stored
      ? { ...stored, mode }
      : { schemaVersion: 1, revision: this.#revision, mode, status: "idle" }
  }

  modeChanged(sessionID: string, mode: ReasoningMode): void {
    if (mode === "auto") {
      if (!this.#sessions.has(sessionID) && this.#sessions.size >= MAX_NON_MANUAL_SESSIONS) return
      this.#sessions.set(sessionID, {
        schemaVersion: 1,
        revision: this.#advance(),
        status: "idle",
      })
    } else {
      this.#sessions.delete(sessionID)
      this.#advance()
    }
    this.#notify()
  }

  awaiting(sessionID: string, mode: ReasoningMode): void {
    if (mode !== "auto" || !this.#ensure(sessionID)) return
    this.#sessions.set(sessionID, {
      schemaVersion: 1,
      revision: this.#advance(),
      status: "awaiting",
    })
    this.#notify()
  }

  record(
    sessionID: string,
    mode: ReasoningMode,
    evaluation: RouteEvaluation,
    optionEffect: "applied" | "preserved",
  ): void {
    if (mode !== "auto" || !this.#ensure(sessionID)) return
    this.#sessions.set(sessionID, {
      schemaVersion: 1,
      revision: this.#advance(),
      status: "evaluated",
      evaluation: projectEvaluation(evaluation, optionEffect),
    })
    this.#notify()
  }

  clearSession(sessionID: string): void {
    this.#sessions.delete(sessionID)
    this.#advance()
    this.#notify()
  }

  clear(): void {
    if (this.#sessions.size === 0) return
    this.#sessions.clear()
    this.#advance()
    this.#notify()
  }

  #ensure(sessionID: string): boolean {
    if (this.#sessions.has(sessionID)) return true
    return this.#sessions.size < MAX_NON_MANUAL_SESSIONS
  }

  #advance(): number {
    this.#revision += 1
    if (!Number.isSafeInteger(this.#revision)) this.#revision = 1
    return this.#revision
  }

  #notify(): void {
    for (const listener of this.#listeners) {
      try {
        listener()
      } catch {
        // State publication cannot affect routing or mode changes.
      }
    }
  }
}
