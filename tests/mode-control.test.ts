import assert from "node:assert/strict"
import test from "node:test"
import plugin from "../src/adapters/opencode/reasoning-override.ts"
import {
  MAX_NON_MANUAL_SESSIONS,
  MODE_COMMAND,
  MODE_COMMAND_DESCRIPTION,
  ModeCommandError,
  SessionModes,
  setupModeControl,
} from "../src/adapters/opencode/mode-control.ts"

test("session mode set is bounded, isolated, idempotent, and MANUAL always works", () => {
  const modes = new SessionModes()
  assert.equal(modes.mode("ses_one"), "manual")
  assert.equal(modes.set("ses_one", "auto"), "auto")
  assert.equal(modes.set("ses_one", "auto"), "auto")
  assert.equal(modes.mode("ses_one"), "auto")
  modes.identities.observe("ses_one", "msg_first")
  assert.equal(modes.identities.sessionCount, 1)
  assert.deepEqual(modes.identities.resolve("ses_one", [
    { id: "msg_first", role: "user", ordinaryTextUser: true },
  ]), { kind: "matched", messageID: "msg_first" })
  modes.identities.observe("ses_one", "msg_pending")
  assert.equal(modes.set("ses_one", "auto"), "auto")
  assert.deepEqual(modes.identities.resolve("ses_one", [
    { id: "msg_first", role: "user", ordinaryTextUser: true },
  ]), { kind: "matched", messageID: "msg_first" })
  assert.deepEqual(modes.identities.resolve("ses_one", [
    { id: "msg_pending", role: "user", ordinaryTextUser: true },
  ]), { kind: "matched", messageID: "msg_pending" })
  assert.equal(modes.set("ses_one", "advisor"), "advisor")
  assert.equal(modes.mode("ses_one"), "advisor")
  assert.equal(modes.identities.sessionCount, 0)
  assert.equal(modes.set("ses_one", "advisor"), "advisor")
  assert.equal(modes.identities.sessionCount, 0)
  assert.equal(modes.set("ses_one", "auto"), "auto")
  assert.equal(modes.mode("ses_one"), "auto")
  assert.equal(modes.identities.sessionCount, 1)
  modes.set("ses_one", "manual")
  assert.equal(modes.identities.sessionCount, 0)
  modes.set("ses_one", "auto")
  modes.identities.observe("ses_one", "msg_second")
  assert.deepEqual(modes.identities.resolve("ses_one", [
    { id: "msg_second", role: "user", ordinaryTextUser: true },
  ]), { kind: "matched", messageID: "msg_second" })
  assert.equal(modes.mode("ses_two"), "manual")

  for (let index = 0; index < MAX_NON_MANUAL_SESSIONS - 1; index++) {
    modes.set(`ses_${index}`, index % 2 === 0 ? "auto" : "advisor")
  }
  assert.equal(modes.size, MAX_NON_MANUAL_SESSIONS)
  assert.equal(modes.set("ses_one", "auto"), "auto")
  assert.throws(
    () => modes.set("ses_overflow", "auto"),
    (error: unknown) => error instanceof ModeCommandError && error.code === "CAPACITY",
  )
  assert.throws(
    () => modes.set("ses_overflow_advisor", "advisor"),
    (error: unknown) => error instanceof ModeCommandError && error.code === "CAPACITY",
  )
  assert.equal(modes.mode("ses_one"), "auto")
  assert.equal(modes.mode("ses_overflow"), "manual")
  assert.equal(modes.set("ses_0", "advisor"), "advisor")
  assert.equal(modes.size, MAX_NON_MANUAL_SESSIONS)
  assert.equal(modes.set("ses_one", "manual"), "manual")
  assert.equal(modes.size, MAX_NON_MANUAL_SESSIONS - 1)
  assert.equal(modes.set("ses_overflow", "auto"), "auto")
})

test("invalid session identity and command text cannot enable AUTO", () => {
  const modes = new SessionModes()
  for (const sessionID of [undefined, null, "", "abc", 5]) {
    assert.throws(
      () => modes.set(sessionID, "auto"),
      (error: unknown) => error instanceof ModeCommandError && error.code === "INVALID_SESSION",
    )
    assert.equal(modes.mode(sessionID), "manual")
  }
  for (const input of ["", "AUTO", "auto manual", "ADVISOR", undefined]) {
    assert.throws(
      () => modes.set("ses_valid", input),
      (error: unknown) => error instanceof ModeCommandError && error.code === "INVALID_ARGUMENT",
    )
  }
  assert.equal(modes.mode("ses_valid"), "manual")
})

test("deleted sessions are removed and disabled control fails closed", () => {
  const modes = new SessionModes()
  modes.set("ses_delete", "auto")
  modes.identities.observe("ses_delete", "msg_delete")
  assert.equal(modes.identities.sessionCount, 1)
  modes.delete("ses_delete")
  assert.equal(modes.mode("ses_delete"), "manual")
  assert.equal(modes.identities.sessionCount, 0)

  modes.set("ses_disable", "auto")
  modes.identities.observe("ses_disable", "msg_disable")
  modes.disable()
  assert.equal(modes.size, 0)
  assert.equal(modes.identities.sessionCount, 0)
  assert.equal(modes.mode("ses_disable"), "manual")
  assert.throws(
    () => modes.set("ses_new", "auto"),
    (error: unknown) => error instanceof ModeCommandError && error.code === "CONTROL_UNAVAILABLE",
  )
  assert.equal(modes.set("ses_new", "manual"), "manual")
})

function controlledEventStream(): {
  stream: AsyncIterable<unknown>
  ready: Promise<void>
  emit: (event: unknown) => void
  close: () => void
} {
  let nextResolve: ((result: IteratorResult<unknown>) => void) | undefined
  let readyResolve!: () => void
  let closed = false
  const ready = new Promise<void>((resolve) => {
    readyResolve = resolve
  })
  return {
    stream: {
      [Symbol.asyncIterator]() {
        return {
          next() {
            readyResolve()
            if (closed) return Promise.resolve({ done: true, value: undefined })
            return new Promise<IteratorResult<unknown>>((resolve) => {
              nextResolve = resolve
            })
          },
          return() {
            closed = true
            nextResolve?.({ done: true, value: undefined })
            return Promise.resolve({ done: true, value: undefined })
          },
        }
      },
    },
    ready,
    emit(event) {
      nextResolve?.({ done: false, value: event })
    },
    close() {
      closed = true
      nextResolve?.({ done: true, value: undefined })
    },
  }
}

test("server command registration checks collisions, dispatches locally, and disposes", async () => {
  let listed = [] as Array<{ name: string; description?: string }>
  let command: { name: string; description?: string; execute(input: never): Promise<void> } | undefined
  let disposed = false
  let receivedEventTypes: readonly string[] | undefined
  const eventSource = controlledEventStream()
  const ctx = {
    command: {
      list: async () => ({ location: {}, data: listed }),
      transform: async (callback: (editor: { add: (definition: typeof command) => void }) => void) => {
        callback({
          add(definition) {
            command = definition as typeof command
            if (command) listed = [{
              name: command.name,
              ...(command.description === undefined ? {} : { description: command.description }),
            }]
          },
        })
        return {
          dispose: async () => {
            disposed = true
            listed = []
          },
        }
      },
    },
    event: {
      subscribe: ({ types, signal }: { types: readonly string[]; signal: AbortSignal }) => {
        receivedEventTypes = types
        signal.addEventListener("abort", eventSource.close, { once: true })
        return eventSource.stream
      },
    },
  } as never

  const control = await setupModeControl(ctx)
  await eventSource.ready
  assert.ok(command)
  assert.deepEqual(receivedEventTypes, ["session.deleted", "command.updated"])
  assert.equal(command.name, MODE_COMMAND)
  assert.equal(command.description, MODE_COMMAND_DESCRIPTION)
  control.modes.set("ses_deleted", "auto")
  control.modes.identities.observe("ses_deleted", "msg_deleted")
  eventSource.emit({ type: "session.deleted", data: { sessionID: "ses_deleted" } })
  await new Promise<void>((resolve) => setImmediate(resolve))
  assert.equal(control.modes.mode("ses_deleted"), "manual")
  assert.equal(control.modes.identities.sessionCount, 0)
  await command.execute({
    sessionID: "ses_command",
    prompt: { text: "auto" },
  } as never)
  assert.equal(control.modes.mode("ses_command"), "auto")
  await assert.rejects(command.execute({
    sessionID: "ses_command",
    prompt: { text: "AUTO" },
  } as never), ModeCommandError)
  assert.equal(control.modes.mode("ses_command"), "auto")

  await control.cleanup()
  assert.equal(disposed, true)
  assert.equal(control.modes.size, 0)
  assert.equal(control.modes.identities.sessionCount, 0)
  assert.equal(control.modes.mode("ses_command"), "manual")
})

test("existing unrelated command is not replaced and mode control remains MANUAL", async () => {
  let transformCalled = false
  const control = await setupModeControl({
    command: {
      list: async () => ({
        location: {},
        data: [{ name: MODE_COMMAND, description: "unrelated command" }],
      }),
      transform: async () => {
        transformCalled = true
        return { dispose: async () => undefined }
      },
    },
    event: { subscribe: () => controlledEventStream().stream },
  } as never)

  assert.equal(transformCalled, false)
  assert.equal(control.modes.mode("ses_any"), "manual")
  assert.throws(
    () => control.modes.set("ses_any", "auto"),
    (error: unknown) => error instanceof ModeCommandError && error.code === "CONTROL_UNAVAILABLE",
  )
  await control.cleanup()
})

test("later command replacement disables AUTO and clears all tracked sessions", async () => {
  let listed: Array<{ name: string; description?: string }> = []
  const eventSource = controlledEventStream()
  const control = await setupModeControl({
    command: {
      list: async () => ({ location: {}, data: listed }),
      transform: async (callback: (editor: { add: (definition: {
        name: string
        description?: string
        execute: (input: never) => Promise<void>
      }) => void }) => void) => {
        callback({
          add(definition) {
            listed = [{
              name: definition.name,
              ...(definition.description === undefined ? {} : { description: definition.description }),
            }]
          },
        })
        return { dispose: async () => undefined }
      },
    },
    event: {
      subscribe: ({ signal }: { signal: AbortSignal }) => {
        signal.addEventListener("abort", eventSource.close, { once: true })
        return eventSource.stream
      },
    },
  } as never)

  await eventSource.ready
  control.modes.set("ses_existing", "auto")
  control.modes.identities.observe("ses_existing", "msg_existing")
  assert.equal(control.modes.identities.sessionCount, 1)
  listed = [{ name: MODE_COMMAND, description: "replaced by another plugin" }]
  eventSource.emit({ type: "command.updated", data: {} })
  await new Promise<void>((resolve) => setImmediate(resolve))
  assert.equal(control.modes.mode("ses_existing"), "manual")
  assert.equal(control.modes.identities.sessionCount, 0)
  assert.throws(
    () => control.modes.set("ses_new", "auto"),
    (error: unknown) => error instanceof ModeCommandError && error.code === "CONTROL_UNAVAILABLE",
  )
  await control.cleanup()
})

test("MANUAL hook bypasses routing, AUTO delegates to Story 0003, then MANUAL disables it", async () => {
  let registeredCommand:
    | { name: string; description?: string; execute(input: never): Promise<void> }
    | undefined
  let listing: Array<{ name: string; description?: string }> = []
  const hooks = new Map<string, (request: unknown) => void>()
  const pluginEvents = controlledEventStream()
  const ctx = {
    app: { version: "2.4.2" },
    command: {
      list: async () => ({ location: {}, data: listing }),
      transform: async (callback: (editor: { add: (definition: unknown) => void }) => void) => {
        callback({
          add(definition) {
            registeredCommand = definition as typeof registeredCommand
            if (registeredCommand) {
              listing = [{
                name: registeredCommand.name,
                ...(registeredCommand.description === undefined
                  ? {}
                  : { description: registeredCommand.description }),
              }]
            }
          },
        })
        return { dispose: async () => undefined }
      },
    },
    event: {
      subscribe: ({ signal }: { signal: AbortSignal }) => {
        signal.addEventListener("abort", pluginEvents.close, { once: true })
        return pluginEvents.stream
      },
    },
    session: {
      hook: async (name: string, callback: (request: unknown) => void) => {
        hooks.set(name, callback)
        return { dispose: async () => undefined }
      },
    },
  } as never

  const cleanup = await plugin.setup(ctx)
  assert.ok(registeredCommand)
  const contextHook = hooks.get("context")
  const promptHook = hooks.get("prompt")
  assert.ok(contextHook)
  assert.ok(promptHook)

  const manualRequest = Object.defineProperties({}, {
    sessionID: { value: "ses_manual", enumerable: true },
    messages: { get() { throw new Error("MANUAL accessed transcript") } },
    model: { get() { throw new Error("MANUAL accessed model") } },
    options: { get() { throw new Error("MANUAL accessed options") } },
  })
  assert.doesNotThrow(() => contextHook(manualRequest))

  await registeredCommand.execute({
    sessionID: "ses_manual",
    prompt: { text: "auto" },
  } as never)
  const autoOptions: Record<string, unknown> = { temperature: 0.4 }
  promptHook({ sessionID: "ses_manual", messageID: "msg_user" })
  contextHook({
    sessionID: "ses_manual",
    model: { providerID: "openai", id: "gpt-6-luna", variant: "medium" },
    options: autoOptions,
    messages: [{
      id: "msg_user",
      role: "user",
      content: [{ type: "text", text: "Debug this parser failure and explain why it occurs." }],
    }],
  })
  assert.equal(autoOptions.reasoningEffort, "high")
  assert.equal(autoOptions.temperature, 0.4)

  await registeredCommand.execute({
    sessionID: "ses_manual",
    prompt: { text: "manual" },
  } as never)
  const afterManual = { temperature: 0.2 }
  promptHook({ sessionID: "ses_manual", messageID: "msg_user_2" })
  contextHook({
    sessionID: "ses_manual",
    model: { providerID: "openai", id: "gpt-6-luna", variant: "medium" },
    options: afterManual,
    messages: [{
      id: "msg_user_2",
      role: "user",
      content: [{ type: "text", text: "Explain closures in JavaScript." }],
    }],
  })
  assert.deepEqual(afterManual, { temperature: 0.2 })
  await cleanup?.()
})
