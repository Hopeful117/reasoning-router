export const MAX_TRACKED_AUTO_SESSIONS = 128
export const MAX_PENDING_CANDIDATES_PER_SESSION = 1

type SessionState = {
  active?: string
  previousActive?: string
  pending?: string
  blocked: boolean
}

export type TranscriptIdentity = {
  id: unknown
  role: unknown
  ordinaryTextUser: boolean
}

export type IdentityResolution =
  | { kind: "untracked" }
  | { kind: "matched"; messageID: string }
  | { kind: "pending" }
  | { kind: "blocked" }
  | { kind: "missing" }

function isHostMessageID(value: unknown): value is string {
  return typeof value === "string" && value.startsWith("msg_")
}

function isHostSessionID(value: unknown): value is string {
  return typeof value === "string" && value.startsWith("ses")
}

function newState(): SessionState {
  return { blocked: false }
}

/**
 * Stores only the active ID, one previous-ID admission guard, one pending ID,
 * and a sticky block flag. It never retains transcript or prompt content.
 */
export class TurnIdentityRegistry {
  readonly #sessions = new Map<string, SessionState>()
  #unavailable = false

  get sessionCount(): number {
    return this.#sessions.size
  }

  observe(sessionID: unknown, messageID: unknown): boolean {
    if (!isHostSessionID(sessionID)) return false
    if (!isHostMessageID(messageID)) {
      this.blockSession(sessionID)
      return false
    }

    const state = this.#state(sessionID)
    if (!state || state.blocked) return false
    if (state.previousActive === messageID) {
      this.#block(state)
      return false
    }
    if (state.active === messageID || state.pending === messageID) return true

    if (state.pending !== undefined) {
      // Do not guess which of two unresolved admissions a later primary request
      // represents. Block before either candidate can become active.
      this.#block(state)
      return false
    }

    state.pending = messageID
    return true
  }

  /** Invalid or unsupported AUTO-mode state remains blocked until lifecycle reset. */
  blockSession(sessionID: unknown): void {
    if (!isHostSessionID(sessionID)) return
    const state = this.#state(sessionID)
    if (state) this.#block(state)
  }

  resolve(sessionID: unknown, transcript: readonly TranscriptIdentity[]): IdentityResolution {
    if (!isHostSessionID(sessionID) || this.#unavailable) return { kind: "blocked" }
    let state = this.#sessions.get(sessionID)
    const seenIDs = new Set<string>()
    for (const message of transcript) {
      if (typeof message.id !== "string") continue
      if (seenIDs.has(message.id)) {
        state ??= this.#state(sessionID)
        if (state) this.#block(state)
        return { kind: "blocked" }
      }
      seenIDs.add(message.id)
    }
    if (!state) return { kind: "untracked" }
    if (state.blocked) return { kind: "blocked" }

    const occurrences = new Map<string, TranscriptIdentity[]>()
    const knownIDs = [state.active, state.pending].filter(
      (messageID): messageID is string => messageID !== undefined,
    )

    for (const message of transcript) {
      if (!isHostMessageID(message.id) || !knownIDs.includes(message.id)) continue
      const entries = occurrences.get(message.id) ?? []
      entries.push(message)
      occurrences.set(message.id, entries)
    }

    for (const entries of occurrences.values()) {
      if (entries.length !== 1 || !entries[0]?.ordinaryTextUser) {
        this.#block(state)
        return { kind: "blocked" }
      }
    }

    if (state.pending !== undefined && occurrences.has(state.pending)) {
      const messageID = state.pending
      if (state.active) state.previousActive = state.active
      else delete state.previousActive
      state.active = messageID
      delete state.pending
      return { kind: "matched", messageID }
    }

    if (state.active && occurrences.has(state.active)) {
      return { kind: "matched", messageID: state.active }
    }
    if (state.pending !== undefined) return { kind: "pending" }
    if (state.active) return { kind: "missing" }
    return { kind: "blocked" }
  }

  clearSession(sessionID: unknown): void {
    if (isHostSessionID(sessionID)) this.#sessions.delete(sessionID)
  }

  initializeSession(sessionID: unknown): void {
    if (!isHostSessionID(sessionID)) return
    if (this.#sessions.has(sessionID)) {
      this.#block(this.#sessions.get(sessionID)!)
      return
    }
    this.#state(sessionID)
  }

  clear(): void {
    this.#sessions.clear()
    this.#unavailable = false
  }

  #state(sessionID: string): SessionState | undefined {
    if (this.#unavailable) return undefined
    const existing = this.#sessions.get(sessionID)
    if (existing) return existing
    if (this.#sessions.size >= MAX_TRACKED_AUTO_SESSIONS) {
      // Capacity should be unreachable while mode and identity state agree. If
      // they drift, disable correlation globally rather than evicting a session.
      this.#unavailable = true
      return undefined
    }
    const created = newState()
    this.#sessions.set(sessionID, created)
    return created
  }

  #block(state: SessionState): void {
    delete state.active
    delete state.previousActive
    delete state.pending
    state.blocked = true
  }
}
