import { spawn, spawnSync } from "node:child_process"
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { OpenCode } from "@opencode/client"

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const runtime = process.env.OPENCODE_242_BIN ?? "/opt/OpenCode/resources/opencode-cli"
const expectedRuntimeVersion = "opencode v2.4.2"
const bunRuntime = process.env.OPENCODE_QUALIFICATION_BUN ??
  path.join(os.homedir(), ".cache/opencode-qualification/bun-v1.4.5/bun")
const expectedBunVersion = "1.4.5"
const serverPassword = "story0004-local-proof-only"
const startupTimeoutMs = 20_000
const requestTimeoutMs = 8_000
const scenarioCount = 2
const tuiMode = process.argv.includes("--tui")

function bounded(promise, milliseconds, label) {
  let timer
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out after ${milliseconds}ms`)), milliseconds)
    }),
  ]).finally(() => clearTimeout(timer))
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

function check(condition, message) {
  if (!condition) throw new Error(message)
}

async function waitForRpcInvalidation(events, afterCount) {
  const deadline = Date.now() + requestTimeoutMs
  while (Date.now() < deadline) {
    const event = events.slice(afterCount).find((candidate) =>
      candidate.type === "rpc.reasoning-router.invalidated",
    )
    if (event) return event
    await sleep(25)
  }
  throw new Error("No native Reasoning Router invalidation event arrived before timeout.")
}

function makeIsolatedEnvironment(root, evidencePath, tui = false) {
  const directories = {
    home: path.join(root, "home"),
    config: path.join(root, "xdg-config"),
    data: path.join(root, "xdg-data"),
    cache: path.join(root, "xdg-cache"),
    state: path.join(root, "xdg-state"),
    tmp: path.join(root, "tmp"),
  }
  for (const directory of Object.values(directories)) {
    mkdirSync(directory, { recursive: true, mode: 0o700 })
  }
  return {
    ...directories,
    env: {
      PATH: process.env.PATH ?? "/usr/bin:/bin",
      HOME: directories.home,
      SHELL: "/bin/sh",
      XDG_CONFIG_HOME: directories.config,
      XDG_DATA_HOME: directories.data,
      XDG_CACHE_HOME: directories.cache,
      XDG_STATE_HOME: directories.state,
      TMPDIR: directories.tmp,
      OPENCODE_SERVER_PASSWORD: serverPassword,
      OPENCODE_DISABLE_AUTOUPDATE: "1",
      REASONING_ROUTER_PROOF_EVIDENCE: evidencePath,
      ...(tui ? { OPENCODE_BUN: bunRuntime } : {}),
    },
  }
}

function installTemporaryInstrumentedPlugin(root, includeTuiPlugin = false) {
  const pluginRoot = path.join(root, "plugin-copy")
  cpSync(path.join(repository, "src"), path.join(pluginRoot, "src"), { recursive: true })
  cpSync(path.join(repository, "dist"), path.join(pluginRoot, "dist"), { recursive: true })
  cpSync(path.join(repository, "package.json"), path.join(pluginRoot, "package.json"))
  symlinkSync(path.join(repository, "node_modules"), path.join(pluginRoot, "node_modules"), "dir")

  const modeControlPath = path.join(pluginRoot, "src/adapters/opencode/mode-control.ts")
  let source = readFileSync(modeControlPath, "utf8")
  const importLine = 'import { appendFileSync as proofAppendFileSync } from "node:fs"\n'
  source = importLine + source
  source += `

function proofRecord(event: Record<string, unknown>): void {
  const file = process.env.REASONING_ROUTER_PROOF_EVIDENCE
  if (!file) return
  try {
    proofAppendFileSync(file, JSON.stringify(event) + "\\n", { mode: 0o600 })
  } catch {
    // Instrumentation must not change mode-control outcomes.
  }
}
`

  const nativeCommand = `        execute: async ({ sessionID, prompt }) => {
          modes.set(sessionID, prompt.text)
        },`
  const observedNativeCommand = `        execute: async ({ sessionID, prompt }) => {
          try {
            const mode = modes.set(sessionID, prompt.text)
            proofRecord({ kind: "mode-command", sessionID, requested: prompt.text, outcome: "accepted", mode })
          } catch (error) {
            proofRecord({
              kind: "mode-command",
              sessionID,
              requested: prompt.text,
              outcome: "rejected",
              code: error instanceof ModeCommandError ? error.code : "UNKNOWN",
            })
            throw error
          }
        },`
  check(source.includes(nativeCommand), "Could not locate the native command callback for temporary instrumentation.")
  source = source.replace(nativeCommand, observedNativeCommand)

  const beforeEventTask = "    eventTask = watchCommandAndSessionEvents(ctx, modes, controller.signal).catch(() => {"
  const diagnosticCommand = `    proofRegistration = await ctx.command.transform((editor) => {
      editor.add({
        name: "reasoning-router-proof-observe",
        description: "Temporary Story 0004 isolated proof state observation",
        execute: async ({ sessionID }) => {
          proofRecord({ kind: "mode-observation", sessionID, mode: modes.mode(sessionID) })
        },
      })
    })

`
  check(source.includes(beforeEventTask), "Could not locate temporary diagnostic command insertion point.")
  source = source.replace(beforeEventTask, diagnosticCommand + beforeEventTask)
  source = source.replace(
    "  let commandRegistration: Awaited<ReturnType<typeof ctx.command.transform>> | undefined\n",
    "  let commandRegistration: Awaited<ReturnType<typeof ctx.command.transform>> | undefined\n  let proofRegistration: Awaited<ReturnType<typeof ctx.command.transform>> | undefined\n",
  )
  source = source.replace(
    "      await commandRegistration?.dispose().catch(() => undefined)\n      modes.clear()",
    "      await proofRegistration?.dispose().catch(() => undefined)\n      await commandRegistration?.dispose().catch(() => undefined)\n      modes.clear()",
  )
  writeFileSync(modeControlPath, source, { mode: 0o600 })

  const project = path.join(root, "project")
  const localPlugins = path.join(project, ".opencode", "plugins")
  mkdirSync(localPlugins, { recursive: true, mode: 0o700 })
  const entrypoint = path.join(pluginRoot, "src/adapters/opencode/index.ts")
  writeFileSync(
    path.join(localPlugins, "reasoning-router-proof.ts"),
    `export { default } from ${JSON.stringify(pathToFileURL(entrypoint).href)}\n`,
    { mode: 0o600 },
  )
  const tuiPlugin = path.join(root, "xdg-config", "opencode", "plugins", "reasoning-router-tui")
  mkdirSync(tuiPlugin, { recursive: true, mode: 0o700 })
  cpSync(path.join(repository, "src"), path.join(tuiPlugin, "src"), { recursive: true })
  symlinkSync(path.join(repository, "node_modules"), path.join(tuiPlugin, "node_modules"), "dir")
  writeFileSync(
    path.join(tuiPlugin, "tui.ts"),
    'export { default } from "./src/adapters/opencode/tui.ts"\n',
    { mode: 0o600 },
  )
  if (includeTuiPlugin) {
    writeFileSync(
      path.join(root, "xdg-config", "opencode", "cli.json"),
      JSON.stringify({ plugins: ["./plugins/reasoning-router-tui"] }),
      { mode: 0o600 },
    )
  }
  return project
}

function startServer(binary, project, env) {
  const child = spawn(
    binary,
    ["serve", "--hostname", "127.0.0.1", "--port", "0", "--print-logs", "--log-level", "all"],
    {
      cwd: project,
      env,
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    },
  )
  let logs = ""
  child.stdout.setEncoding("utf8")
  child.stderr.setEncoding("utf8")
  child.stdout.on("data", (chunk) => { logs = (logs + chunk).slice(-32_000) })
  child.stderr.on("data", (chunk) => { logs = (logs + chunk).slice(-32_000) })
  return { child, getLogs: () => logs }
}

function runTmux(socket, env, args, checkStatus = true) {
  const result = spawnSync("tmux", ["-L", socket, "-f", "/dev/null", ...args], {
    encoding: "utf8",
    env,
    timeout: 3_000,
  })
  if (checkStatus && result.status !== 0) {
    throw new Error(`tmux ${args[0]} failed (${result.status ?? result.error}): ${(result.stderr || result.stdout).trim()}`)
  }
  return result
}

function startTmuxServer(socket, project, env) {
  const child = spawn("tmux", ["-D", "-L", socket, "-f", "/dev/null"], {
    cwd: project,
    env: { ...env, TERM: "xterm-256color", TMUX_TMPDIR: path.join(path.dirname(env.TMPDIR), "tmux") },
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  })
  child.stdout.resume()
  child.stderr.resume()
  return { child }
}

function shellQuote(value) {
  return `'${value.replaceAll("'", "'\\''")}'`
}

function captureScreen(socket, env) {
  return runTmux(socket, env, ["capture-pane", "-p", "-t", "reasoning-router-proof:0"], false).stdout
}

async function waitForScreen(socket, env, predicate, label) {
  const deadline = Date.now() + requestTimeoutMs
  let lastScreen = ""
  while (Date.now() < deadline) {
    const result = runTmux(socket, env, ["capture-pane", "-p", "-t", "reasoning-router-proof:0"], false)
    if (result.status === 0) {
      lastScreen = result.stdout
      if (predicate(lastScreen)) return lastScreen
    }
    await sleep(75)
  }
  throw new Error(`TUI ${label} was not visible before timeout. Last rendered screen:\n${lastScreen}`)
}

async function runTuiScenario(binary, project, serverUrl, sessionID, client, evidencePath, executionMonitor, env, assertions) {
  const versions = spawnSync("tmux", ["-V"], { encoding: "utf8", timeout: 3_000 })
  check(versions.status === 0, "Installed tmux PTY/screen mechanism is unavailable.")
  const socket = `rr0004-${process.pid}-${Math.random().toString(16).slice(2, 10)}`
  const isolatedEnv = { ...env, TERM: "xterm-256color", TMUX_TMPDIR: path.join(path.dirname(env.TMPDIR), "tmux") }
  mkdirSync(isolatedEnv.TMUX_TMPDIR, { recursive: true, mode: 0o700 })
  const terminal = startTmuxServer(socket, project, isolatedEnv)
  let tmuxStopped
  let failure
  try {
    const deadline = Date.now() + startupTimeoutMs
    while (Date.now() < deadline) {
      const ready = runTmux(socket, isolatedEnv, ["list-sessions"], false)
      if (ready.status === 0 || terminal.child.exitCode !== null) break
      await sleep(75)
    }
    check(terminal.child.exitCode === null, "Proof-owned tmux server exited before readiness.")
    const commandLine = [
      binary,
      "--server",
      serverUrl,
      "--session",
      sessionID,
      project,
    ].map(shellQuote).join(" ")
    runTmux(socket, isolatedEnv, [
      "new-session", "-d", "-s", "reasoning-router-proof", "-x", "120", "-y", "40",
      "-c", project, commandLine,
    ])
    await waitForScreen(
      socket,
      isolatedEnv,
      (screen) => screen.includes("ctrl+p commands") && screen.includes("Story 0004 proof"),
      "startup readiness",
    )
    assertions.push({
      id: "tui-runtime-and-server-connection",
      result: "PASS",
      evidence: "The compatible bundled TUI reached its session screen under tmux and was launched with --server pointing at the isolated loopback server.",
    })

    runTmux(socket, isolatedEnv, ["send-keys", "-t", "reasoning-router-proof:0", "C-p"])
    await waitForScreen(socket, isolatedEnv, (value) => value.includes("Search commands"), "native command palette")
    runTmux(socket, isolatedEnv, ["send-keys", "-t", "reasoning-router-proof:0", "Plugins"])
    await waitForScreen(socket, isolatedEnv, (value) => value.includes("Plugins"), "native Plugins command search")
    runTmux(socket, isolatedEnv, ["send-keys", "-t", "reasoning-router-proof:0", "Enter"])
    let managerScreen = await waitForScreen(
      socket,
      isolatedEnv,
      (value) => value.includes("Plugins") && value.includes("TUI") && value.includes("reasoning-router"),
      "native plugin manager",
    )
    runTmux(socket, isolatedEnv, ["send-keys", "-t", "reasoning-router-proof:0", "Enter"])
    await sleep(250)
    let activationScreen = await captureScreen(socket, isolatedEnv)
    if (activationScreen.includes("Enable plugin") || activationScreen.includes("enable this plugin")) {
      runTmux(socket, isolatedEnv, ["send-keys", "-t", "reasoning-router-proof:0", "Enter"])
    }
    managerScreen = await waitForScreen(
      socket,
      isolatedEnv,
      (value) => value.includes("Plugins") && value.includes("TUI") && value.includes("reasoning-router") &&
        (!value.includes("inactive, local") || value.includes("failed, local")),
      "Reasoning Router TUI plugin activation",
    )
    if (managerScreen.includes("failed, local")) {
      throw new Error(`The TUI plugin manager reports the Reasoning Router entrypoint failed to load:\n${managerScreen}`)
    }
    assertions.push({
      id: "tui-native-plugin-loading",
      result: "PASS",
      evidence: "The isolated native plugin manager discovered and activated the actual Reasoning Router TUI entrypoint; activation is confined to this TUI process.",
    })
    runTmux(socket, isolatedEnv, ["send-keys", "-t", "reasoning-router-proof:0", "Escape"])
    await waitForScreen(socket, isolatedEnv, (value) => value.includes("ctrl+p commands"), "return to session")
    runTmux(socket, isolatedEnv, ["send-keys", "-t", "reasoning-router-proof:0", "C-p"])
    let screen
    try {
      screen = await waitForScreen(
        socket,
        isolatedEnv,
        (value) => value.includes("Reasoning Router: Enable AUTO") && value.includes("Reasoning Router: Enable MANUAL"),
        "AUTO/MANUAL palette discovery",
      )
    } catch (error) {
      const evidence = error instanceof Error ? error.message : String(error)
      let pluginDiagnostics = "Plugin manager was not queried."
      try {
        runTmux(socket, isolatedEnv, ["send-keys", "-t", "reasoning-router-proof:0", "Plugins"])
        runTmux(socket, isolatedEnv, ["send-keys", "-t", "reasoning-router-proof:0", "Enter"])
        let pluginScreen = await waitForScreen(
          socket,
          isolatedEnv,
          (value) => value.includes("Plugins") && (value.includes("TUI") || value.includes("Server")),
          "plugin manager diagnostic",
        )
        if (/reasoning-router/i.test(pluginScreen)) {
          runTmux(socket, isolatedEnv, ["send-keys", "-t", "reasoning-router-proof:0", "Enter"])
          pluginScreen = await waitForScreen(
            socket,
            isolatedEnv,
            (value) => value.includes("TUI plugin error") || value.includes("Plugin:"),
            "plugin load error details",
          )
        }
        pluginDiagnostics = pluginScreen
      } catch (diagnosticError) {
        pluginDiagnostics = diagnosticError instanceof Error ? diagnosticError.message : String(diagnosticError)
      }
      assertions.push({
        id: "tui-native-plugin-loading",
        result: "FAIL",
        evidence: "The real TUI did not activate the Reasoning Router TUI entrypoint. " + evidence + "\nPlugin manager diagnostic:\n" + pluginDiagnostics,
      })
      assertions.push({
        id: "tui-palette-discovery",
        result: "FAIL",
        evidence: "The rendered palette did not contain either expected Reasoning Router action.",
      })
      assertions.push(
        { id: "tui-auto-command-execution", result: "NOT EVALUATED", evidence: "AUTO action was absent from the palette." },
        { id: "tui-auto-server-transition", result: "NOT EVALUATED", evidence: "AUTO action could not be invoked through the TUI." },
        { id: "tui-auto-feedback", result: "NOT EVALUATED", evidence: "No AUTO TUI action completed." },
        { id: "tui-manual-command-execution", result: "NOT EVALUATED", evidence: "MANUAL action was absent from the palette." },
        { id: "tui-manual-server-transition", result: "NOT EVALUATED", evidence: "MANUAL action could not be invoked through the TUI." },
        { id: "tui-manual-feedback", result: "NOT EVALUATED", evidence: "No MANUAL TUI action completed." },
      )
      const messages = await bounded(client.message.list({ sessionID }), requestTimeoutMs, "Read incomplete TUI session messages")
      check(messages.data.length === 0, "Partial TUI palette check submitted a prompt message.")
      check(executionMonitor.started.length === 0, "Partial TUI palette check started session execution.")
      assertions.push({
        id: "tui-no-prompt-submission",
        result: "PASS",
        evidence: "Partial palette discovery produced zero persisted messages and zero session.execution.started events.",
      })
      throw error
    }
    assertions.push({
      id: "tui-native-plugin-and-palette-discovery",
      result: "PASS",
      evidence: "The rendered native command palette contains the AUTO and MANUAL actions contributed by the actual Reasoning Router TUI entrypoint.",
    })

    const beforeAuto = existsSync(evidencePath)
      ? readFileSync(evidencePath, "utf8").split("\n").filter(Boolean).length
      : 0
    runTmux(socket, isolatedEnv, ["send-keys", "-t", "reasoning-router-proof:0", "Reasoning Router: Enable AUTO"])
    runTmux(socket, isolatedEnv, ["send-keys", "-t", "reasoning-router-proof:0", "Enter"])
    await waitForEvidence(
      evidencePath,
      (event) => event.kind === "mode-command" && event.sessionID === sessionID && event.requested === "auto" && event.outcome === "accepted",
      "TUI AUTO action",
      beforeAuto,
    )
    await observeMode(client, evidencePath, sessionID, "auto")
    screen = await waitForScreen(socket, isolatedEnv, (value) => value.includes("AUTO enabled for this session."), "AUTO success feedback")
    assertions.push({
      id: "tui-auto-command-transition",
      result: "PASS",
      evidence: "Selecting the AUTO palette action produced an attributable accepted server callback and a fresh server-side AUTO state observation.",
    })
    assertions.push({
      id: "tui-auto-feedback",
      result: screen.includes("AUTO enabled for this session.") ? "PASS" : "FAIL",
      evidence: screen.includes("AUTO enabled for this session.") ? "tmux rendered screen contains the exact AUTO success message." : "Expected AUTO success message was absent from the rendered terminal screen.",
    })
    check(screen.includes("AUTO enabled for this session."), "AUTO success feedback was not visible in the rendered TUI screen.")

    runTmux(socket, isolatedEnv, ["send-keys", "-t", "reasoning-router-proof:0", "C-p"])
    await waitForScreen(socket, isolatedEnv, (value) => value.includes("Search commands"), "MANUAL palette reopening")
    const beforeManual = readFileSync(evidencePath, "utf8").split("\n").filter(Boolean).length
    runTmux(socket, isolatedEnv, ["send-keys", "-t", "reasoning-router-proof:0", "Reasoning Router: Enable MANUAL"])
    runTmux(socket, isolatedEnv, ["send-keys", "-t", "reasoning-router-proof:0", "Enter"])
    await waitForEvidence(
      evidencePath,
      (event) => event.kind === "mode-command" && event.sessionID === sessionID && event.requested === "manual" && event.outcome === "accepted",
      "TUI MANUAL action",
      beforeManual,
    )
    await observeMode(client, evidencePath, sessionID, "manual")
    screen = await waitForScreen(
      socket,
      isolatedEnv,
      (value) => value.includes("MANUAL enabled. Native reasoning selection restored."),
      "MANUAL success feedback",
    )
    assertions.push({
      id: "tui-manual-command-transition",
      result: "PASS",
      evidence: "Selecting the MANUAL palette action produced an attributable accepted server callback and a fresh server-side MANUAL state observation.",
    })
    assertions.push({
      id: "tui-manual-feedback",
      result: screen.includes("MANUAL enabled. Native reasoning selection restored.") ? "PASS" : "FAIL",
      evidence: screen.includes("MANUAL enabled. Native reasoning selection restored.") ? "tmux rendered screen contains the exact MANUAL success message." : "Expected MANUAL success message was absent from the rendered terminal screen.",
    })
    check(screen.includes("MANUAL enabled. Native reasoning selection restored."), "MANUAL success feedback was not visible in the rendered TUI screen.")

    const messages = await bounded(client.message.list({ sessionID }), requestTimeoutMs, "Read TUI session messages")
    check(messages.data.length === 0, "TUI mode actions submitted a prompt message.")
    check(executionMonitor.started.length === 0, "TUI mode actions started session execution.")
    assertions.push({
      id: "tui-no-prompt-submission",
      result: "PASS",
      evidence: "The test session has zero persisted messages and the subscribed server execution-start event count remains zero.",
    })
    return {
      tmuxVersion: versions.stdout.trim(),
      bunVersion: expectedBunVersion,
      tuiPromptMessages: messages.data.length,
      tuiExecutionStartedEvents: executionMonitor.started.length,
    }
  } catch (error) {
    failure = error
    if (error && typeof error === "object") {
      error.assertions = assertions
    }
    throw error
  } finally {
    runTmux(socket, isolatedEnv, ["kill-server"], false)
    tmuxStopped = await stopServer(terminal)
    check(tmuxStopped.stopped && tmuxStopped.groupGone, "Proof-owned tmux process group did not terminate cleanly.")
    if (failure && typeof failure === "object") {
      failure.tuiCleanup = {
        tmuxVersion: versions.stdout.trim(),
        processGroup: tmuxStopped,
        sessionRemoved: runTmux(socket, isolatedEnv, ["list-sessions"], false).status !== 0,
      }
    }
  }
}

async function waitForServer(server) {
  const deadline = Date.now() + startupTimeoutMs
  let baseUrl
  while (Date.now() < deadline) {
    const line = server.getLogs().match(/server listening on (http:\/\/127\.0\.0\.1:\d+)/)
    if (line) {
      baseUrl = line[1]
      break
    }
    if (server.child.exitCode !== null) {
      throw new Error(`Isolated OpenCode server exited before readiness (exit ${server.child.exitCode}).`)
    }
    await sleep(100)
  }
  check(baseUrl, "Isolated OpenCode server did not announce loopback readiness before timeout.")
  const client = OpenCode.make({
    baseUrl,
    headers: {
      authorization: `Basic ${Buffer.from(`opencode:${serverPassword}`).toString("base64")}`,
    },
  })
  await bounded(client.server.info(), requestTimeoutMs, "Server info request")
  return { baseUrl, client }
}

async function waitForPlugin(client, directory) {
  const deadline = Date.now() + requestTimeoutMs
  while (Date.now() < deadline) {
    const result = await bounded(
      client.plugin.list({ location: { directory } }),
      requestTimeoutMs,
      "Native plugin listing",
    )
    if (result.data.some((plugin) => plugin.id === "reasoning-router")) return result
    await sleep(50)
  }
  throw new Error("OpenCode did not activate the actual Reasoning Router plugin through its project-local plugin loader.")
}

async function stopServer(server) {
  if (!server?.child.pid) return { stopped: true, groupGone: true }
  try {
    process.kill(-server.child.pid, "SIGTERM")
  } catch {}
  const deadline = Date.now() + 5_000
  while (Date.now() < deadline) {
    try {
      process.kill(-server.child.pid, 0)
    } catch {
      return { stopped: true, groupGone: true }
    }
    await sleep(100)
  }
  try {
    process.kill(-server.child.pid, "SIGKILL")
  } catch {}
  await sleep(200)
  try {
    process.kill(-server.child.pid, 0)
    return { stopped: false, groupGone: false }
  } catch {
    return { stopped: true, groupGone: true }
  }
}

async function readMode(client, sessionID) {
  await bounded(
    client.session.command({
      sessionID,
      name: "reasoning-router-proof-observe",
      text: "read",
    }),
    requestTimeoutMs,
    "Temporary mode-state observation command",
  )
}

async function readDecisionSnapshot(client, directory, sessionID) {
  const response = await bounded(
    client.rpc.call({
      rpcID: "reasoning-router",
      method: "getSnapshot",
      location: { directory },
      input: { sessionID },
    }),
    requestTimeoutMs,
    "Native decision snapshot RPC",
  )
  return response.output
}

async function waitForEvidence(evidencePath, predicate, label, afterCount = 0) {
  const deadline = Date.now() + requestTimeoutMs
  while (Date.now() < deadline) {
    if (existsSync(evidencePath)) {
      const entries = readFileSync(evidencePath, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line))
      const match = entries.slice(afterCount).find(predicate)
      if (match) return match
    }
    await sleep(25)
  }
  throw new Error(`No attributable ${label} instrumentation record arrived before timeout.`)
}

async function command(client, evidencePath, sessionID, text, expectedOutcome) {
  const beforeCount = existsSync(evidencePath)
    ? readFileSync(evidencePath, "utf8").split("\n").filter(Boolean).length
    : 0
  let rejected = false
  try {
    await bounded(
      client.session.command({ sessionID, name: "reasoning-router", text }),
      requestTimeoutMs,
      `Native ${text} command`,
    )
  } catch {
    rejected = true
  }
  check(
    rejected === (expectedOutcome === "rejected"),
    `Native ${text} command ${rejected ? "rejected" : "resolved"}; expected ${expectedOutcome}.`,
  )

  const entry = await waitForEvidence(
    evidencePath,
    (event) =>
      event.kind === "mode-command" &&
      event.sessionID === sessionID &&
      event.requested === text &&
      event.outcome === expectedOutcome,
    `native ${text} ${expectedOutcome}`,
    beforeCount,
  )
  const countAfter = readFileSync(evidencePath, "utf8").split("\n").filter(Boolean).length
  check(countAfter > beforeCount, `Native ${text} command produced no new attributable evidence.`)
  return entry
}

async function observeMode(client, evidencePath, sessionID, expectedMode) {
  const beforeCount = existsSync(evidencePath)
    ? readFileSync(evidencePath, "utf8").split("\n").filter(Boolean).length
    : 0
  await readMode(client, sessionID)
  const entry = await waitForEvidence(
    evidencePath,
    (event) =>
      event.kind === "mode-observation" &&
      event.sessionID === sessionID &&
      event.mode === expectedMode,
    `${expectedMode} state observation`,
    beforeCount,
  )
  const countAfter = readFileSync(evidencePath, "utf8").split("\n").filter(Boolean).length
  check(countAfter > beforeCount, `Mode observation for a test action was not recorded.`)
  return entry
}

async function beginExecutionEventMonitor(client) {
  const controller = new AbortController()
  const started = []
  const rpcEvents = []
  let readyResolve
  const ready = new Promise((resolve) => { readyResolve = resolve })
  const task = (async () => {
    for await (const event of client.event.subscribe({
      signal: controller.signal,
    })) {
      if (event.type === "server.connected") {
        readyResolve()
      } else if (event.type === "session.execution.started") {
        started.push(event)
      } else if (event.type === "rpc.reasoning-router.invalidated") {
        rpcEvents.push(event)
      }
    }
  })()
  await bounded(ready, requestTimeoutMs, "Server event stream readiness")
  return {
    started,
    rpcEvents,
    close: async () => {
      controller.abort()
      await bounded(task.catch(() => undefined), 2_000, "Server event stream shutdown")
    },
  }
}

async function runScenario(index, binary) {
  const root = mkdtempSync(path.join(os.tmpdir(), `reasoning-router-story0004-run${index}-`))
  const evidencePath = path.join(root, "mode-evidence.jsonl")
  writeFileSync(evidencePath, "", { mode: 0o600 })
  const isolated = makeIsolatedEnvironment(root, evidencePath, tuiMode)
  const project = installTemporaryInstrumentedPlugin(root, tuiMode)
  let server
  let monitor
  let firstStop
  let secondStop
  const assertions = []
  const cleanup = {
    firstServerProcessGroup: null,
    finalServerProcessGroup: null,
    runtimeRootRemoved: false,
  }
  try {
    server = startServer(binary, project, isolated.env)
    const started = await waitForServer(server)
    let client = started.client
    const executionMonitor = await beginExecutionEventMonitor(client)
    monitor = executionMonitor

    const sessionA = await bounded(
      client.session.create({ title: `Story 0004 proof ${index} A`, location: { directory: project } }),
      requestTimeoutMs,
      "Create session A",
    )
    const sessionB = await bounded(
      client.session.create({ title: `Story 0004 proof ${index} B`, location: { directory: project } }),
      requestTimeoutMs,
      "Create session B",
    )
    const sessionC = await bounded(
      client.session.create({ title: `Story 0004 proof ${index} C`, location: { directory: project } }),
      requestTimeoutMs,
      "Create session C",
    )
    check(
      new Set([sessionA.id, sessionB.id, sessionC.id]).size === 3,
      "OpenCode did not create three distinct sessions.",
    )

    const pluginState = await waitForPlugin(client, project)
    const commands = await bounded(
      client.command.list({ location: { directory: project } }),
      requestTimeoutMs,
      "Native command listing",
    )
    const sanitizedLogs = server.getLogs().replace(/server password .*/gi, "server password [redacted]")
    check(
      commands.data.some((entry) =>
        entry.name === "reasoning-router" &&
        entry.description === "Reasoning Router session mode control (AUTO/ADVISOR/MANUAL; reasoning-router-mode-v2)",
      ),
      `The actual Reasoning Router server command was not registered. Listed names: ${commands.data.map((entry) => entry.name).join(", ")}. Plugin state: ${JSON.stringify(pluginState)}. Server log tail: ${sanitizedLogs.slice(-5_000)}`,
    )
    check(
      commands.data.some((entry) => entry.name === "reasoning-router-proof-observe"),
      "Temporary proof observer command was not registered.",
    )
    assertions.push({ id: "plugin-loaded", result: "PASS", evidence: "Native command list contains the actual command and temporary observer." })

    await observeMode(client, evidencePath, sessionA.id, "manual")
    await observeMode(client, evidencePath, sessionB.id, "manual")
    assertions.push({ id: "initial-manual-default", result: "PASS", evidence: "Temporary in-process observer read MANUAL independently for sessions A and B." })
    const initialSnapshotA = await readDecisionSnapshot(client, project, sessionA.id)
    const initialSnapshotB = await readDecisionSnapshot(client, project, sessionB.id)
    check(initialSnapshotA?.mode === "manual" && initialSnapshotA?.status === "idle", "Snapshot RPC did not return the authoritative initial MANUAL state for session A.")
    check(initialSnapshotB?.mode === "manual" && initialSnapshotB?.status === "idle", "Snapshot RPC did not return the authoritative initial MANUAL state for session B.")
    assertions.push({
      id: "snapshot-rpc-availability-and-manual-state",
      result: "PASS",
      evidence: "The native client RPC returned finite MANUAL/idle snapshots for both isolated sessions.",
    })

    let tuiReport
    if (tuiMode) {
      tuiReport = await runTuiScenario(
        binary,
        project,
        started.baseUrl,
        sessionA.id,
        client,
        evidencePath,
        executionMonitor,
        isolated.env,
        assertions,
      )
      await observeMode(client, evidencePath, sessionA.id, "manual")
    }

    const advisorInvalidationStart = executionMonitor.rpcEvents.length
    const advisorA = await command(client, evidencePath, sessionA.id, "advisor", "accepted")
    check(advisorA.mode === "advisor", "ADVISOR command instrumentation did not observe the accepted ADVISOR state.")
    await observeMode(client, evidencePath, sessionA.id, "advisor")
    await observeMode(client, evidencePath, sessionB.id, "manual")
    const advisorSnapshotA = await readDecisionSnapshot(client, project, sessionA.id)
    const advisorSnapshotB = await readDecisionSnapshot(client, project, sessionB.id)
    check(advisorSnapshotA?.mode === "advisor" && advisorSnapshotA?.status === "idle", "Snapshot RPC did not expose ADVISOR/idle for session A.")
    check(advisorSnapshotB?.mode === "manual" && advisorSnapshotB?.status === "idle", "ADVISOR state leaked into session B.")
    check(
      !("evaluation" in advisorSnapshotA) &&
      !("recommendation" in advisorSnapshotA) &&
      !("classification" in advisorSnapshotA),
      "ADVISOR snapshot exposed classification or recommendation data.",
    )
    await waitForRpcInvalidation(executionMonitor.rpcEvents, advisorInvalidationStart)
    assertions.push({
      id: "advisor-command-and-rpc-projection",
      result: "PASS",
      evidence: "Native advisor command was accepted; RPC exposed only ADVISOR/idle for its session, kept the other session MANUAL, and emitted no classification or recommendation payload.",
    })

    const invalidationStart = executionMonitor.rpcEvents.length
    const autoA = await command(client, evidencePath, sessionA.id, "auto", "accepted")
    check(autoA.mode === "auto", "AUTO command instrumentation did not observe the accepted AUTO state.")
    await observeMode(client, evidencePath, sessionA.id, "auto")
    await observeMode(client, evidencePath, sessionB.id, "manual")
    const autoSnapshotA = await readDecisionSnapshot(client, project, sessionA.id)
    const isolatedSnapshotB = await readDecisionSnapshot(client, project, sessionB.id)
    check(autoSnapshotA?.mode === "auto" && autoSnapshotA?.status === "idle", "Snapshot RPC did not expose AUTO for session A after its accepted mode transition.")
    check(isolatedSnapshotB?.mode === "manual" && isolatedSnapshotB?.status === "idle", "Snapshot RPC leaked session A's AUTO state into session B.")
    const invalidation = await waitForRpcInvalidation(executionMonitor.rpcEvents, invalidationStart)
    check(
      invalidation.data && Object.keys(invalidation.data).length === 0,
      "Native invalidation event contained an unexpected business payload.",
    )
    assertions.push({
      id: "snapshot-rpc-session-isolation",
      result: "PASS",
      evidence: "After AUTO(A), RPC snapshots reported A=AUTO and B=MANUAL.",
    })
    assertions.push({
      id: "snapshot-rpc-empty-invalidation",
      result: "PASS",
      evidence: "The native event stream delivered rpc.reasoning-router.invalidated with an empty data object after AUTO(A).",
    })
    assertions.push({ id: "auto-session-isolation", result: "PASS", evidence: "After AUTO(A), observer read A=AUTO and B=MANUAL." })

    const manualA = await command(client, evidencePath, sessionA.id, "manual", "accepted")
    check(manualA.mode === "manual", "MANUAL command instrumentation did not observe the accepted MANUAL state.")
    await observeMode(client, evidencePath, sessionA.id, "manual")
    await observeMode(client, evidencePath, sessionB.id, "manual")
    assertions.push({ id: "manual-transition", result: "PASS", evidence: "MANUAL(A) accepted; observer read both sessions as MANUAL." })

    const autoB = await command(client, evidencePath, sessionB.id, "auto", "accepted")
    check(autoB.mode === "auto", "AUTO command instrumentation did not observe the accepted AUTO state for B.")
    await observeMode(client, evidencePath, sessionB.id, "auto")
    await observeMode(client, evidencePath, sessionA.id, "manual")

    const invalidB = await command(client, evidencePath, sessionB.id, "AUTO", "rejected")
    check(invalidB.code === "INVALID_ARGUMENT", "Invalid command rejection did not report INVALID_ARGUMENT.")
    await observeMode(client, evidencePath, sessionB.id, "auto")
    await observeMode(client, evidencePath, sessionA.id, "manual")
    assertions.push({ id: "command-acceptance-and-rejection", result: "PASS", evidence: "AUTO/ADVISOR/MANUAL native commands resolved; invalid uppercase AUTO rejected as INVALID_ARGUMENT without changing B=AUTO or A=MANUAL." })

    await monitor.close()
    monitor = undefined
    const messagesA = await bounded(client.message.list({ sessionID: sessionA.id }), requestTimeoutMs, "Read messages for session A")
    const messagesB = await bounded(client.message.list({ sessionID: sessionB.id }), requestTimeoutMs, "Read messages for session B")
    check(messagesA.data.length === 0 && messagesB.data.length === 0, "Mode-control actions left prompt messages in a test session.")
    check(executionMonitor.started.length === 0, "A session execution started during mode-control actions.")
    assertions.push({
      id: "no-provider-inference",
      result: "PASS",
      evidence: "No session.execution.started event and no persisted messages in either session; proof invoked only native command and observer APIs.",
    })

    await command(client, evidencePath, sessionC.id, "auto", "accepted")
    const snapshotBeforeDeletion = await readDecisionSnapshot(client, project, sessionC.id)
    check(snapshotBeforeDeletion?.mode === "auto", "Snapshot RPC did not expose AUTO for the session-deletion cleanup check.")
    await bounded(
      client.session.remove({ sessionID: sessionC.id }),
      requestTimeoutMs,
      "Delete projection cleanup session",
    )
    const deletionDeadline = Date.now() + requestTimeoutMs
    let snapshotAfterDeletion
    while (Date.now() < deletionDeadline) {
      snapshotAfterDeletion = await readDecisionSnapshot(client, project, sessionC.id)
      if (snapshotAfterDeletion?.mode === "manual" && snapshotAfterDeletion?.status === "idle") break
      await sleep(25)
    }
    check(
      snapshotAfterDeletion?.mode === "manual" && snapshotAfterDeletion?.status === "idle",
      "Session deletion did not clear AUTO/projection state in the native snapshot RPC.",
    )
    assertions.push({
      id: "snapshot-rpc-session-deletion-cleanup",
      result: "PASS",
      evidence: "After deleting an AUTO session, the native snapshot RPC returned MANUAL/idle rather than retaining its projection.",
    })

    const beforeRestartA = sessionA.id
    const beforeRestartB = sessionB.id
    await observeMode(client, evidencePath, beforeRestartB, "auto")
    firstStop = await stopServer(server)
    cleanup.firstServerProcessGroup = firstStop
    server = undefined
    check(firstStop.stopped && firstStop.groupGone, "First isolated server process group did not terminate cleanly.")

    server = startServer(binary, project, isolated.env)
    const restarted = await waitForServer(server)
    client = restarted.client
    check((await bounded(client.session.get({ sessionID: beforeRestartA }), requestTimeoutMs, "Find session A after restart")).id === beforeRestartA, "Session A was not retained by the isolated runtime.")
    check((await bounded(client.session.get({ sessionID: beforeRestartB }), requestTimeoutMs, "Find session B after restart")).id === beforeRestartB, "Session B was not retained by the isolated runtime.")
    await observeMode(client, evidencePath, beforeRestartA, "manual")
    await observeMode(client, evidencePath, beforeRestartB, "manual")
    const restartedSnapshotA = await readDecisionSnapshot(client, project, beforeRestartA)
    const restartedSnapshotB = await readDecisionSnapshot(client, project, beforeRestartB)
    check(restartedSnapshotA?.mode === "manual" && restartedSnapshotA?.status === "idle", "Snapshot RPC retained session A projection state across server restart.")
    check(restartedSnapshotB?.mode === "manual" && restartedSnapshotB?.status === "idle", "Snapshot RPC retained session B projection state across server restart.")
    assertions.push({
      id: "snapshot-rpc-restart-cleanup",
      result: "PASS",
      evidence: "RPC snapshots reported MANUAL/idle for both persisted sessions after a clean server restart.",
    })
    assertions.push({ id: "volatile-state-reset", result: "PASS", evidence: "B was observed AUTO before process restart and both persisted sessions were observed MANUAL after restart." })

    return {
      run: index,
      status: "PASS",
      runtimeVersion: spawnSync(binary, ["--version"], { encoding: "utf8" }).stdout.trim(),
      pluginVersion: "@hopeful117/reasoning-router 0.1.0 (temporary instrumented source copy); @opencode/plugin 2.4.0; @opencode/client 2.4.0",
      startup: "isolated direct serve, loopback 127.0.0.1, ephemeral port, whitelisted environment, separate HOME/XDG roots, native project-local .opencode/plugins loader",
      sessions: { A: "created and observed (opaque ID redacted)", B: "created and observed (opaque ID redacted)" },
      assertions,
      instrumentation: "temporary source copy; records accepted/rejected mode callback outcomes and reads the private in-memory mode set; removed with runtime root",
      inference: { promptMessages: 0, sessionExecutionStartedEvents: executionMonitor.started.length },
      ...(tuiReport ? { tui: tuiReport } : {}),
      cleanup,
    }
  } catch (error) {
    if (error && typeof error === "object") {
      error.assertions = assertions
      error.cleanup = cleanup
      cleanup.tui = error.tuiCleanup
    }
    throw error
  } finally {
    await monitor?.close().catch(() => undefined)
    if (server) {
      secondStop = await stopServer(server)
      cleanup.finalServerProcessGroup = secondStop
    }
    if (secondStop && (!secondStop.stopped || !secondStop.groupGone)) {
      throw new Error(`Run ${index}: proof-owned server process group survived cleanup; retained runtime root ${root}`)
    }
    rmSync(root, { recursive: true, force: true })
    cleanup.runtimeRootRemoved = !existsSync(root)
    check(!existsSync(root), `Run ${index}: temporary runtime root remains after cleanup.`)
  }
}

const version = spawnSync(runtime, ["--version"], { encoding: "utf8", timeout: 5_000 })
check(
  version.status === 0 && version.stdout.trim() === expectedRuntimeVersion,
  `Required OpenCode runtime ${expectedRuntimeVersion} at ${runtime}; found ${version.stdout?.trim() || version.error?.message || `exit ${version.status}`}.`,
)
if (tuiMode) {
  const bunVersion = spawnSync(bunRuntime, ["--version"], { encoding: "utf8", timeout: 5_000 })
  check(
    bunVersion.status === 0 && bunVersion.stdout.trim() === expectedBunVersion,
    `TUI qualification requires Bun ${expectedBunVersion} at ${bunRuntime}; found ${bunVersion.stdout?.trim() || bunVersion.error?.message || `exit ${bunVersion.status}`}. Set OPENCODE_QUALIFICATION_BUN to an absolute Bun ${expectedBunVersion} executable.`,
  )
}

const results = []
for (let index = 1; index <= scenarioCount; index++) {
  try {
    results.push(await runScenario(index, runtime))
  } catch (error) {
    results.push({
      run: index,
      status: "FAIL",
      failure: error instanceof Error ? error.message : String(error),
      assertions: error?.assertions ?? [],
      cleanup: error?.cleanup,
    })
    if (!tuiMode || !error?.assertions?.some((assertion) => assertion.id === "tui-runtime-and-server-connection" && assertion.result === "PASS")) break
  }
}

const report = {
  proof: "Story 0004 server-first plugin qualification",
  overall: results.length === scenarioCount && results.every((result) => result.status === "PASS") ? "PASS" : "FAIL",
  repetitionCount: results.length,
  reproductionCommand: tuiMode ? "npm run test:integration:tui" : "npm run test:integration:server",
  runtime: expectedRuntimeVersion,
  runtimeBinary: runtime,
  ...(tuiMode ? { tuiPluginHost: { binary: bunRuntime, version: expectedBunVersion } } : {}),
  results,
}
console.log(JSON.stringify(report, null, 2))
if (report.overall !== "PASS") process.exitCode = 1
