class SnapshotCoordinator {
  #activeKey
  #fetchSnapshot
  #apply
  #dirty = false
  #running = false
  #waiters = []
  #lastSnapshot
  #disposed = false

  activate(key, fetchSnapshot, apply) {
    if (this.#disposed) return
    this.#activeKey = key
    this.#fetchSnapshot = fetchSnapshot
    this.#apply = apply
    this.#lastSnapshot = undefined
    this.invalidate()
  }

  invalidate(wait = false) {
    if (this.#disposed || !this.#activeKey || !this.#fetchSnapshot) {
      return Promise.resolve(undefined)
    }
    this.#dirty = true
    const result = wait
      ? new Promise((resolve) => this.#waiters.push(resolve))
      : undefined
    if (!this.#running) void this.#drain()
    return result ?? Promise.resolve(undefined)
  }

  deactivate() {
    this.#activeKey = undefined
    this.#fetchSnapshot = undefined
    this.#apply = undefined
    this.#lastSnapshot = undefined
    this.#dirty = false
    for (const resolve of this.#waiters.splice(0)) resolve(undefined)
  }

  dispose() {
    this.#disposed = true
    this.deactivate()
  }

  async #drain() {
    if (this.#running || this.#disposed) return
    this.#running = true
    let result
    while (this.#dirty && !this.#disposed) {
      this.#dirty = false
      const key = this.#activeKey
      const fetchSnapshot = this.#fetchSnapshot
      try {
        const snapshot = await fetchSnapshot?.()
        if (key === this.#activeKey && snapshot && this.#accept(snapshot)) {
          if (!this.#lastSnapshot || snapshot.revision > this.#lastSnapshot.revision) {
            this.#lastSnapshot = snapshot
          }
          this.#apply?.(this.#lastSnapshot)
          result = this.#lastSnapshot
        } else if (key === this.#activeKey && snapshot) {
          this.#apply?.(this.#lastSnapshot)
          result = this.#lastSnapshot
        }
      } catch {
        if (key === this.#activeKey) {
          this.#lastSnapshot = undefined
          result = undefined
          this.#apply?.(undefined)
        }
      }
    }
    this.#running = false
    for (const resolve of this.#waiters.splice(0)) resolve(result)
    if (this.#dirty && !this.#disposed) void this.#drain()
  }

  #accept(snapshot) {
    const revision = snapshot?.revision
    if (!Number.isSafeInteger(revision) || revision < 0) return false
    if (!this.#lastSnapshot) return true
    return revision > this.#lastSnapshot.revision
  }
}

module.exports = { SnapshotCoordinator }
