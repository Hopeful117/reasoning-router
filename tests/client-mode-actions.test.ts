import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { runInNewContext } from "node:vm"
import test from "node:test"
import tuiPlugin from "../src/adapters/opencode/tui.ts"
import { requestSessionMode } from "../src/adapters/opencode/client-mode-action.ts"
import { MODE_COMMAND, MODE_COMMAND_DESCRIPTION } from "../src/adapters/opencode/mode-control.ts"

test("client mode request verifies the server command and awaits its confirmed result", async () => {
  const calls: unknown[] = []
  const client = {
    command: {
      list: async () => ({
        location: {},
        data: [{ name: MODE_COMMAND, description: MODE_COMMAND_DESCRIPTION }],
      }),
    },
    session: {
      command: async (input: unknown) => {
        calls.push(input)
      },
    },
  }
  const result = await requestSessionMode(client, "ses_current", "auto")
  assert.deepEqual(result, { ok: true, mode: "auto" })
  assert.deepEqual(calls, [{
    sessionID: "ses_current",
    name: "reasoning-router",
    text: "auto",
  }])
})

test("collision, invalid session, and server rejection do not report success", async () => {
  let dispatched = false
  const wrongCommand = {
    command: {
      list: async () => ({ data: [{ name: MODE_COMMAND, description: "unrelated" }] }),
    },
    session: {
      command: async () => {
        dispatched = true
      },
    },
  }
  assert.deepEqual(await requestSessionMode(wrongCommand, "ses_1", "auto"), {
    ok: false,
    mode: "auto",
  })
  assert.deepEqual(await requestSessionMode(wrongCommand, "not-a-session", "manual"), {
    ok: false,
    mode: "manual",
  })
  assert.equal(dispatched, false)

  const rejected = {
    command: {
      list: async () => ({
        data: [{ name: MODE_COMMAND, description: MODE_COMMAND_DESCRIPTION }],
      }),
    },
    session: {
      command: async () => {
        throw new Error("server rejected command")
      },
    },
  }
  assert.deepEqual(await requestSessionMode(rejected, "ses_2", "auto"), {
    ok: false,
    mode: "auto",
  })
})

test("TUI exposes two palette actions and notifies only after server command completion", async () => {
  const actions: Array<{ id: string; title?: string; run?: () => void | Promise<void> }> = []
  const notifications: unknown[] = []
  const dispatched: unknown[] = []
  let serverCommandResolve!: () => void
  const pendingCommand = new Promise<void>((resolve) => {
    serverCommandResolve = resolve
  })
  const ctx = {
    id: "reasoning-router",
    options: {},
    location: undefined,
    app: {},
    renderer: {},
    client: {
      command: {
        list: async () => ({
          data: [{ name: MODE_COMMAND, description: MODE_COMMAND_DESCRIPTION }],
        }),
      },
      session: {
        command: async (input: unknown) => {
          dispatched.push(input)
          await pendingCommand
        },
      },
    },
    data: {},
    attention: {},
    theme: {},
    themeMode: "dark",
    markdown: {},
    keymap: {
      layer(factory: () => { commands?: typeof actions }) {
        actions.push(...(factory().commands ?? []))
      },
    },
    storage: {},
    ui: {
      router: { current: () => ({ type: "session", sessionID: "ses_tui" }) },
      toast: { show: (input: unknown) => notifications.push(input) },
    },
    signal: new AbortController().signal,
  } as never

  tuiPlugin.setup(ctx)
  assert.equal(actions.length, 2)
  assert.deepEqual(actions.map((action) => action.title), [
    "Reasoning Router: Enable AUTO",
    "Reasoning Router: Enable MANUAL",
  ])

  const running = actions[0]?.run?.()
  await Promise.resolve()
  assert.equal(dispatched.length, 1)
  assert.equal(notifications.length, 0)
  serverCommandResolve()
  await running
  assert.equal(notifications.length, 1)
  assert.match(String((notifications[0] as { message: string }).message), /AUTO enabled/)
  assert.deepEqual(dispatched[0], {
    sessionID: "ses_tui",
    name: MODE_COMMAND,
    text: "auto",
  })
})

test("GUI CJS entrypoint exposes palette actions with confirmed success and rejection toasts", async () => {
  const source = await readFile(
    new URL("../src/adapters/opencode/gui-experimental.cjs", import.meta.url),
    "utf8",
  )
  const registrations: Array<{ id: string; title: string; run: () => void | Promise<void> }> = []
  const sdkCommand = {}
  const pluginDefinition = {
    define: (input: unknown) => input,
  }
  const module = { exports: {} as unknown }
  runInNewContext(source, {
    module,
    exports: module.exports,
    require: (name: string) => {
      assert.equal(name, "@opencode/plugin/gui")
      return { Command: sdkCommand, Plugin: pluginDefinition }
    },
  })
  const definition = (module.exports as { default: {
    setup(ctx: { add(token: unknown, item: () => typeof registrations[number]): void }): void
  } }).default
  const toasts: unknown[] = []
  const sent: unknown[] = []
  let shouldReject = false
  const ctx = {
    signal: new AbortController().signal,
    sessions: {
      current: () => ({
        id: "ses_gui",
        server: {
          client: {
            command: {
              list: async () => ({
                data: [{ name: MODE_COMMAND, description: MODE_COMMAND_DESCRIPTION }],
              }),
            },
            session: {
              command: async (input: unknown) => {
                sent.push(input)
                if (shouldReject) throw new Error("capacity")
              },
            },
          },
        },
      }),
    },
    toast: { show: (toast: unknown) => toasts.push(toast) },
    add(token: unknown, item: () => typeof registrations[number]) {
      assert.equal(token, sdkCommand)
      registrations.push(item())
    },
  }
  definition.setup(ctx)
  assert.deepEqual(registrations.map((item) => item.title), [
    "Reasoning Router: Enable AUTO",
    "Reasoning Router: Enable MANUAL",
  ])

  await registrations[0]?.run()
  assert.match(String((toasts[0] as { description: string }).description), /AUTO enabled/)
  assert.deepEqual(JSON.parse(JSON.stringify(sent[0])), {
    sessionID: "ses_gui",
    name: MODE_COMMAND,
    text: "auto",
  })

  shouldReject = true
  await registrations[1]?.run()
  assert.match(String((toasts[1] as { description: string }).description), /Unable to enable MANUAL/)
  assert.equal((toasts[1] as { variant: string }).variant, "error")
})
