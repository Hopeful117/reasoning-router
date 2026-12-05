import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { runInNewContext } from "node:vm"
import test from "node:test"
import { createRequire } from "node:module"
import tuiPlugin from "../src/adapters/opencode/tui.ts"
import { requestSessionMode } from "../src/adapters/opencode/client-mode-action.ts"
import { MODE_COMMAND, MODE_COMMAND_DESCRIPTION } from "../src/adapters/opencode/mode-control.ts"

const require = createRequire(import.meta.url)
const decisionRpc = require("../src/adapters/opencode/decision-rpc.cjs")
const decisionView = require("../src/adapters/opencode/decision-view.cjs")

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

test("client mode request preserves the explicit ADVISOR command argument", async () => {
  const calls: unknown[] = []
  const client = {
    command: {
      list: async () => ({
        location: {},
        data: [{ name: MODE_COMMAND, description: MODE_COMMAND_DESCRIPTION }],
      }),
    },
    session: {
      command: async (input: unknown) => { calls.push(input) },
    },
  }
  assert.deepEqual(await requestSessionMode(client, "ses_advisor", "advisor"), {
    ok: true,
    mode: "advisor",
  })
  assert.deepEqual(calls, [{
    sessionID: "ses_advisor",
    name: MODE_COMMAND,
    text: "advisor",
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

test("built GUI CJS bundle exposes palette actions and the ComposerPill", async () => {
  const source = await readFile(
    new URL("../dist/gui-experimental.cjs", import.meta.url),
    "utf8",
  )
  const registrations: Array<{ id: string; title: string; run: () => void | Promise<void> }> = []
  const pills: Array<{ show(input: { session: unknown; screen: unknown }): unknown }> = []
  const sdkCommand = {}
  const sdkComposerPill = {}
  const pluginDefinition = {
    define: (input: unknown) => input,
  }
  const module = { exports: {} as unknown }
  runInNewContext(source, {
    module,
    exports: module.exports,
    TextEncoder,
    require: (name: string) => {
      if (name === "@opencode/plugin/gui") {
        return { Command: sdkCommand, ComposerPill: sdkComposerPill, Plugin: pluginDefinition }
      }
      if (name === "./decision-rpc.cjs") return decisionRpc
      if (name === "./decision-view.cjs") return decisionView
      throw new Error(`Unexpected require: ${name}`)
    },
  })
  const definition = (module.exports as { default: {
    setup(ctx: unknown): (() => void) | void
  } }).default
  const toasts: unknown[] = []
  const sent: unknown[] = []
  let shouldReject = false
  let leaveModeUnchanged = false
  let serverMode = "manual"
  let serverRevision = 0
  let serverEvaluation: Record<string, unknown> | undefined
  let invalidationHandler: (() => void) | undefined
  const rpcLocations: unknown[] = []
  const rpcInputs: unknown[] = []
  const viewStore: Record<string, unknown> = {}
  const guiClient = {
    command: {
      list: async () => ({
        data: [{ name: MODE_COMMAND, description: MODE_COMMAND_DESCRIPTION }],
      }),
    },
    session: {
      command: async (input: unknown) => {
        sent.push(input)
        if (shouldReject) throw new Error("capacity")
        if (!leaveModeUnchanged) {
          serverMode = (input as { text: string }).text
          serverRevision++
          serverEvaluation = serverMode === "auto"
            ? {
                classificationStatus: "classified",
                level: "COMPLEX",
                confidence: "HIGH",
                mappedEffort: "high",
                outcome: "override",
                optionEffect: "applied",
                reasonCategory: "NONE",
              }
            : undefined
        }
      },
    },
    rpc: () => ({
      getSnapshot: async (input: unknown, options: unknown) => {
        rpcInputs.push(input)
        rpcLocations.push(options)
        return {
          schemaVersion: 1,
          revision: serverRevision,
          mode: serverMode,
          status: serverEvaluation ? "evaluated" : "idle",
          ...(serverEvaluation ? { evaluation: serverEvaluation } : {}),
        }
      },
      events: {
        on: (_name: string, handler: () => void) => {
          invalidationHandler = handler
          return () => { invalidationHandler = undefined }
        },
      },
    }),
  }
  const guiServer = { id: "server", connected: true, client: guiClient }
  let guiSession = {
    key: "server\nses_gui",
    id: "ses_gui",
    directory: "/workspace",
    server: guiServer,
  }
  let draftText = "Formally prove the invariant across distributed services under retries."
  const screen = { composer: { text: () => draftText } }
  const ctx = {
    signal: new AbortController().signal,
    sessions: {
      current: () => guiSession,
    },
    toast: { show: (toast: unknown) => toasts.push(toast) },
    storage: {
      memory: () => [
        viewStore,
        (mutation: (draft: Record<string, unknown>) => void) => mutation(viewStore),
      ],
    },
    add(token: unknown, item: unknown) {
      if (token === sdkCommand) registrations.push((item as () => typeof registrations[number])())
      else if (token === sdkComposerPill) pills.push(item as typeof pills[number])
      else assert.fail("Unexpected GUI contribution")
    },
  }
  const cleanup = definition.setup(ctx)
  assert.deepEqual(registrations.map((item) => item.title), [
    "Reasoning Router: Enable AUTO",
    "Reasoning Router: Enable MANUAL",
    "Reasoning Router: Enable ADVISOR",
  ])
  assert.equal(pills.length, 1)

  const session = guiSession
  const shown = pills[0]!.show({ session, screen }) as { label: string }
  assert.equal(shown.label, "Reasoning: unavailable")
  await new Promise<void>((resolve) => setImmediate(resolve))
  assert.equal((pills[0]!.show({ session, screen }) as { label: string }).label, "Reasoning: MANUAL")
  assert.deepEqual(
    JSON.parse(JSON.stringify(rpcLocations[0])),
    { location: { directory: "/workspace" } },
  )

  await registrations[0]?.run()
  assert.match(String((toasts[0] as { description: string }).description), /AUTO confirmed/)
  const autoPill = pills[0]!.show({ session, screen }) as {
    label: string
    rows: Array<{ label: string }>
  }
  assert.equal(autoPill.label, "Reasoning: AUTO")
  assert.ok(autoPill.rows.some((row) => row.label.includes("COMPLEX (HIGH confidence)")))
  assert.ok(autoPill.rows.some((row) => row.label.includes("Recommended effort: high")))
  assert.ok(autoPill.rows.some((row) => row.label.includes("Provider-received effort: not verified")))
  assert.equal(JSON.stringify(autoPill).includes("signals"), false)
  assert.deepEqual(JSON.parse(JSON.stringify(sent[0])), {
    sessionID: "ses_gui",
    name: MODE_COMMAND,
    text: "auto",
  })

  await registrations[1]?.run()
  assert.match(String((toasts[1] as { description: string }).description), /MANUAL confirmed/)

  await registrations[2]?.run()
  assert.match(String((toasts[2] as { description: string }).description), /ADVISOR confirmed/)
  const advisorPill = pills[0]!.show({ session, screen }) as {
    label: string
    rows: Array<{ label: string }>
  }
  assert.equal(advisorPill.label, "Reasoning: ADVISOR")
  assert.ok(advisorPill.rows.some((row) => row.label.includes("EXPERT (MEDIUM confidence)")))
  assert.ok(advisorPill.rows.some((row) => row.label.includes("openai/gpt-6.2-astra")))
  assert.ok(advisorPill.rows.some((row) => row.label.includes("Recommended effort: high")))
  assert.ok(advisorPill.rows.some((row) => row.label.includes("Recommendation only — not applied")))
  assert.ok(advisorPill.rows.some((row) => row.label.includes("Account availability unverified")))
  assert.ok(advisorPill.rows.some((row) => row.label.includes("available composer text only")))
  assert.equal(JSON.stringify(rpcInputs).includes(draftText), false)
  assert.equal(JSON.stringify(viewStore).includes(draftText), false)
  assert.equal(JSON.stringify(viewStore).includes("recommendation"), false)

  draftText = ""
  const emptyAdvisor = pills[0]!.show({ session, screen }) as {
    rows: Array<{ id: string; label: string }>
  }
  assert.ok(emptyAdvisor.rows.some((row) => row.id === "advisor-abstain"))
  assert.equal(emptyAdvisor.rows.some((row) => row.id === "advisor-model"), false)

  draftText = "What is the capital of France?"
  const changedDraft = pills[0]!.show({ session, screen }) as {
    rows: Array<{ label: string }>
  }
  assert.ok(changedDraft.rows.some((row) => row.label.includes("Recommended model: openai/gpt-6-luna")))
  assert.ok(changedDraft.rows.some((row) => row.label.includes("Recommended effort: low")))

  guiSession = {
    key: "server\nses_other",
    id: "ses_other",
    directory: "/workspace",
    server: guiServer,
  }
  serverMode = "manual"
  serverEvaluation = undefined
  serverRevision++
  const switchedSession = pills[0]!.show({ session: guiSession, screen }) as {
    label: string
    rows: Array<{ id: string }>
  }
  assert.equal(switchedSession.label, "Reasoning: unavailable")
  assert.equal(switchedSession.rows.some((row) => row.id === "advisor-model"), false)
  await new Promise<void>((resolve) => setImmediate(resolve))
  const newSessionView = pills[0]!.show({ session: guiSession, screen }) as {
    label: string
    rows: Array<{ id: string }>
  }
  assert.equal(newSessionView.label, "Reasoning: MANUAL")
  assert.equal(newSessionView.rows.some((row) => row.id === "advisor-model"), false)

  leaveModeUnchanged = true
  await registrations[0]?.run()
  assert.match(String((toasts[3] as { description: string }).description), /Unable to confirm AUTO/)
  assert.equal((toasts[3] as { variant: string }).variant, "error")

  shouldReject = true
  await registrations[1]?.run()
  assert.match(String((toasts[4] as { description: string }).description), /Unable to confirm MANUAL/)
  assert.equal((toasts[4] as { variant: string }).variant, "error")
  assert.ok(invalidationHandler)
  if (typeof cleanup === "function") cleanup()
})
