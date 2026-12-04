import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const { SnapshotCoordinator } = require("../src/adapters/opencode/decision-view.cjs") as {
  SnapshotCoordinator: new () => {
    activate(key: string, fetchSnapshot: () => Promise<unknown>, apply: (snapshot: unknown) => void): void
    invalidate(wait?: boolean): Promise<unknown>
    deactivate(): void
    dispose(): void
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => { resolve = done })
  return { promise, resolve }
}

const flush = () => new Promise<void>((resolve) => setImmediate(resolve))

test("serializes snapshots and coalesces invalidations while one request is pending", async () => {
  const coordinator = new SnapshotCoordinator()
  const first = deferred<{ revision: number }>()
  const second = deferred<{ revision: number }>()
  const applied: number[] = []
  let active = 0
  let maximum = 0
  let calls = 0
  coordinator.activate("server\nses_a", async () => {
    calls++
    active++
    maximum = Math.max(maximum, active)
    const value = await (calls === 1 ? first.promise : second.promise)
    active--
    return value
  }, (snapshot) => applied.push((snapshot as { revision: number }).revision))

  void coordinator.invalidate()
  void coordinator.invalidate()
  assert.equal(calls, 1)
  first.resolve({ revision: 1 })
  await flush()
  assert.equal(calls, 2)
  second.resolve({ revision: 2 })
  await flush()

  assert.equal(maximum, 1)
  assert.deepEqual(applied, [1, 2])
  coordinator.dispose()
})

test("late snapshots after a session switch cannot update the new session", async () => {
  const coordinator = new SnapshotCoordinator()
  const oldRequest = deferred<{ revision: number }>()
  const newRequest = deferred<{ revision: number }>()
  const applied: string[] = []
  coordinator.activate("server\nses_old", () => oldRequest.promise, () => applied.push("old"))
  coordinator.activate("server\nses_new", () => newRequest.promise, () => applied.push("new"))
  oldRequest.resolve({ revision: 50 })
  await flush()
  assert.deepEqual(applied, [])
  newRequest.resolve({ revision: 1 })
  await flush()
  assert.deepEqual(applied, ["new"])
  coordinator.dispose()
})

test("stale or equal revisions do not replace newer projection data", async () => {
  const coordinator = new SnapshotCoordinator()
  const snapshots = [
    { revision: 2, marker: "new" },
    { revision: 1, marker: "old" },
    { revision: 2, marker: "same" },
  ]
  const applied: string[] = []
  coordinator.activate("key", async () => snapshots.shift(), (snapshot) => {
    applied.push((snapshot as { marker: string }).marker)
  })
  await flush()
  await coordinator.invalidate(true)
  await coordinator.invalidate(true)
  assert.deepEqual(applied, ["new", "new", "new"])
  coordinator.dispose()
})

test("a failed snapshot request does not block a later refresh", async () => {
  const coordinator = new SnapshotCoordinator()
  const applied: number[] = []
  let calls = 0
  coordinator.activate("key", async () => {
    calls++
    if (calls === 1) throw new Error("temporary RPC failure")
    return { revision: 1 }
  }, (snapshot) => {
    if (snapshot) applied.push((snapshot as { revision: number }).revision)
  })

  await flush()
  assert.deepEqual(applied, [])
  const recovered = await coordinator.invalidate(true) as { revision: number }
  assert.equal(recovered.revision, 1)
  assert.deepEqual(applied, [1])
  assert.equal(calls, 2)
  coordinator.dispose()
})
