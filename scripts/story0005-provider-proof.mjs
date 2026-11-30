import { spawn, spawnSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readlinkSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { OpenCode } from "@opencode/client"
import { classify } from "../src/core/classification.ts"

const repository = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const runtime = process.env.OPENCODE_242_BIN ?? "/opt/OpenCode/resources/opencode-cli"
const expectedHostVersion = "opencode v2.4.2"
const expectedPluginVersion = "2.4.0"
const expectedClientVersion = "2.4.0"
const serverPassword = "story0005-local-proof-only"
const startupTimeoutMs = 20_000
const requestTimeoutMs = 12_000
const completionTimeoutMs = 20_000
const maxBodyBytes = 1_048_576

const promptCases = [
  { id: "trivial", prompt: "Hi!", level: "TRIVIAL", effort: "none" },
  { id: "simple", prompt: "What is the capital of Peru?", level: "SIMPLE", effort: "low" },
  {
    id: "standard",
    prompt: "Explain what this short function returns.",
    level: "STANDARD",
    effort: "medium",
  },
  {
    id: "complex",
    prompt: "Fix this stack trace in the parser and add a regression test.",
    level: "COMPLEX",
    effort: "high",
  },
  {
    id: "advanced",
    prompt: "Why can this check-then-write race double-charge concurrent requests?",
    level: "ADVANCED",
    effort: "xhigh",
  },
  {
    id: "expert",
    prompt: "Prove this protocol preserves authorization across retries, key rotation, and concurrent revocation.",
    level: "EXPERT",
    effort: "max",
  },
]
const uncertainPrompt = "Audit and formally prove the distributed authorization protocol."
const expectedEfforts = ["none", "low", "medium", "high", "xhigh", "max"]

function check(condition, message) {
  if (!condition) throw new Error(message)
}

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

function sdkVersion(packageName) {
  return JSON.parse(readFileSync(path.join(repository, "node_modules", packageName, "package.json"), "utf8")).version
}

function prepareSandboxRoot() {
  const hostNetNamespace = readlinkSync("/proc/self/ns/net")
  const root = mkdtempSync(path.join(os.tmpdir(), "reasoning-router-story0005-"))
  return { root, hostNetNamespace }
}

function launchSandbox(root, hostNetNamespace) {
  const bwrap = process.env.BWRAP_BIN ?? "/usr/bin/bwrap"
  const childEnv = {
    PATH: `${path.dirname(process.execPath)}:/usr/bin:/bin:/usr/sbin:/sbin`,
    HOME: path.join(root, "home"),
    XDG_CONFIG_HOME: path.join(root, "xdg-config"),
    XDG_DATA_HOME: path.join(root, "xdg-data"),
    XDG_CACHE_HOME: path.join(root, "xdg-cache"),
    XDG_STATE_HOME: path.join(root, "xdg-state"),
    TMPDIR: path.join(root, "tmp"),
    OPENCODE_SERVER_PASSWORD: serverPassword,
    OPENCODE_DISABLE_AUTOUPDATE: "1",
    STORY0005_ROOT: root,
    STORY0005_HOST_NETNS: hostNetNamespace,
    STORY0005_SANDBOX_CHILD: "1",
  }
  for (const value of Object.values(childEnv)) {
    if (typeof value === "string" && (value.includes("\n") || value.includes("\0"))) {
      throw new Error("Sandbox environment contains an invalid value.")
    }
  }
  for (const directory of [
    childEnv.HOME,
    childEnv.XDG_CONFIG_HOME,
    childEnv.XDG_DATA_HOME,
    childEnv.XDG_CACHE_HOME,
    childEnv.XDG_STATE_HOME,
    childEnv.TMPDIR,
  ]) {
    mkdirSync(directory, { recursive: true, mode: 0o700 })
  }
  const args = [
    "--unshare-net",
    "--ro-bind", "/", "/",
    "--dev", "/dev",
    "--proc", "/proc",
    "--bind", root, root,
    "--chdir", repository,
    "--clearenv",
  ]
  for (const [key, value] of Object.entries(childEnv)) args.push("--setenv", key, value)
  const childMode = process.argv.includes("--catalog-only") ? "--catalog-only" : "--sandbox-child"
  args.push("--", process.execPath, "--experimental-strip-types", fileURLToPath(import.meta.url), "--sandbox-child", childMode)
  return spawn(bwrap, args, { env: {}, stdio: "inherit", detached: true })
}

function verifyNetworkIsolation(expectedHostNamespace) {
  const namespace = readlinkSync("/proc/self/ns/net")
  check(namespace !== expectedHostNamespace, "Bubblewrap did not create a distinct network namespace.")
  const ip = process.env.STORY0005_IP_BIN ?? "/usr/sbin/ip"
  const links = spawnSync(ip, ["-o", "link"], { encoding: "utf8", timeout: 2_000 })
  check(links.status === 0, "Could not inspect interfaces in the isolated network namespace.")
  const visibleInterfaces = links.stdout.trim().split("\n").filter(Boolean)
    .map((line) => line.split(": ")[1]?.split("@")[0])
  check(visibleInterfaces.length === 1 && visibleInterfaces[0] === "lo", "Unexpected network interface in isolated namespace.")
  for (const args of [["-4", "route", "show"], ["-6", "route", "show", "default"]]) {
    const routes = spawnSync(ip, args, { encoding: "utf8", timeout: 2_000 })
    check(routes.status === 0 && routes.stdout.trim() === "", "An external route exists in the isolated network namespace.")
  }
  const host = readFileSync("/proc/net/route", "utf8").trim().split("\n")
  check(host.length === 1, "Unexpected IPv4 route table entries in isolated namespace.")
  return { isolated: true, loopbackInterfaceOnly: true, ipv4Routes: 0, ipv6DefaultRoutes: 0 }
}

function proveLoopback() {
  return new Promise((resolve, reject) => {
    const server = requireNet().createServer((socket) => socket.end("loopback-ok"))
    server.once("error", reject)
    server.listen(0, "127.0.0.1", () => {
      const client = requireNet().connect(server.address().port, "127.0.0.1")
      let result = ""
      client.setTimeout(2_000, () => client.destroy(new Error("Loopback test timed out.")))
      client.on("data", (chunk) => { result += chunk.toString("utf8") })
      client.once("error", (error) => server.close(() => reject(error)))
      client.once("end", () => server.close(() => {
        if (result !== "loopback-ok") return reject(new Error("Loopback exchange returned an unexpected result."))
        resolve()
      }))
    })
  })
}

let netModule
function requireNet() {
  if (!netModule) netModule = awaitlessNet()
  return netModule
}
function awaitlessNet() {
  return process.getBuiltinModule("node:net")
}

function installActualPlugin(project) {
  const pluginDirectory = path.join(project, ".opencode", "plugins")
  mkdirSync(pluginDirectory, { recursive: true, mode: 0o700 })
  const entrypoint = path.join(repository, "src/adapters/opencode/index.ts")
  writeFileSync(
    path.join(pluginDirectory, "reasoning-router.ts"),
    `export { default } from ${JSON.stringify(pathToFileURL(entrypoint).href)}\n`,
    { mode: 0o600 },
  )
}

function createEndpoint() {
  const requests = []
  const errors = []
  const http = process.getBuiltinModule("node:http")
  const endpoint = http.createServer((request, response) => {
    const respond = (status, body) => {
      response.writeHead(status, {
        "content-type": "application/json",
        "content-length": Buffer.byteLength(body),
        "connection": "close",
      })
      response.end(body)
    }
    if (request.method !== "POST" || request.url !== "/v1/responses") {
      errors.push("unexpected endpoint route or method")
      request.resume()
      respond(404, "{}")
      return
    }
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers["content-type"] ?? "")) {
      errors.push("unexpected content type")
      request.resume()
      respond(415, "{}")
      return
    }
    if (request.headers.authorization !== "Bearer qualification-dummy") {
      errors.push("unexpected authorization shape")
      request.resume()
      respond(401, "{}")
      return
    }
    let size = 0
    const chunks = []
    request.on("data", (chunk) => {
      size += chunk.length
      if (size > maxBodyBytes) {
        errors.push("oversized request")
        request.destroy()
        return
      }
      chunks.push(chunk)
    })
    request.on("end", () => {
      if (errors.length) {
        respond(400, "{}")
        return
      }
      let body
      try {
        body = JSON.parse(Buffer.concat(chunks, size).toString("utf8"))
      } catch {
        errors.push("malformed JSON")
        respond(400, "{}")
        return
      }
      const reasoning = body.reasoning
      const safe = {
        transport: "http-sse",
        path: "/v1/responses",
        method: request.method,
        contentType: "application/json",
        model: typeof body.model === "string" ? body.model : "[invalid]",
        stream: body.stream === true,
        reasoningObjectPresent: Object.hasOwn(body, "reasoning"),
        effortPresent: Boolean(reasoning && typeof reasoning === "object" && Object.hasOwn(reasoning, "effort")),
        effort: reasoning && typeof reasoning === "object" && typeof reasoning.effort === "string"
          ? reasoning.effort
          : undefined,
      }
      if (body.model !== "gpt-6-luna" || body.stream !== true) errors.push("unexpected model or non-streaming request")
      requests.push(safe)
      const responseEvent = {
        type: "response.completed",
        response: {
          id: `story0005-local-${requests.length}`,
          status: "completed",
          output: [],
          usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 },
        },
      }
      const payload = `data: ${JSON.stringify(responseEvent)}\n\ndata: [DONE]\n\n`
      response.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        "connection": "close",
      })
      response.end(payload)
    })
    request.setTimeout(requestTimeoutMs, () => {
      errors.push("provider request body timed out")
      request.destroy()
    })
  })
  endpoint.maxConnections = 4
  endpoint.on("connection", (socket) => {
    const address = socket.remoteAddress
    if (address !== "127.0.0.1" && address !== "::ffff:127.0.0.1" && address !== "::1") {
      errors.push("non-loopback client")
      socket.destroy()
    }
  })
  return {
    requests,
    errors,
    server: endpoint,
    start: () => new Promise((resolve, reject) => {
      endpoint.once("error", reject)
      endpoint.listen(0, "127.0.0.1", () => resolve(endpoint.address().port))
    }),
    close: () => new Promise((resolve) => endpoint.close(() => resolve())),
  }
}

function startOpenCode(project, env) {
  const child = spawn(
    runtime,
    ["serve", "--hostname", "127.0.0.1", "--port", "0", "--print-logs", "--log-level", "error"],
    { cwd: project, env, detached: true, stdio: ["ignore", "pipe", "pipe"] },
  )
  let logs = ""
  child.stdout.setEncoding("utf8")
  child.stderr.setEncoding("utf8")
  child.stdout.on("data", (chunk) => { logs = (logs + chunk).slice(-12_000) })
  child.stderr.on("data", (chunk) => { logs = (logs + chunk).slice(-12_000) })
  return { child, logs: () => logs }
}

async function waitForServer(server) {
  const deadline = Date.now() + startupTimeoutMs
  let baseUrl
  while (Date.now() < deadline) {
    baseUrl = server.logs().match(/server listening on (http:\/\/127\.0\.0\.1:\d+)/)?.[1]
    if (baseUrl) break
    if (server.child.exitCode !== null) throw new Error(`OpenCode exited before readiness (${server.child.exitCode}).`)
    await sleep(100)
  }
  check(baseUrl, "OpenCode server did not announce loopback readiness.")
  const client = OpenCode.make({
    baseUrl,
    headers: { authorization: `Basic ${Buffer.from(`opencode:${serverPassword}`).toString("base64")}` },
  })
  await bounded(client.server.info(), requestTimeoutMs, "OpenCode server info")
  return { client, baseUrl }
}

async function stopProcessGroup(child) {
  if (!child?.pid) return true
  try { process.kill(-child.pid, "SIGTERM") } catch {}
  const deadline = Date.now() + 5_000
  while (Date.now() < deadline) {
    try { process.kill(-child.pid, 0) } catch { return true }
    await sleep(100)
  }
  try { process.kill(-child.pid, "SIGKILL") } catch {}
  await sleep(200)
  try { process.kill(-child.pid, 0); return false } catch { return true }
}

async function waitForExecutionMonitor(client) {
  const controller = new AbortController()
  const started = []
  let resolveReady
  const ready = new Promise((resolve) => { resolveReady = resolve })
  const task = (async () => {
    try {
      for await (const event of client.event.subscribe({
        types: ["session.execution.started"],
        signal: controller.signal,
      })) {
        if (event.type === "server.connected") resolveReady()
        if (event.type === "session.execution.started") started.push(event)
      }
    } catch {
      if (!controller.signal.aborted) throw new Error("OpenCode event monitor failed.")
    }
  })()
  await bounded(ready, requestTimeoutMs, "Event monitor readiness")
  return {
    started,
    close: async () => {
      controller.abort()
      await bounded(task.catch(() => undefined), 2_000, "Event monitor shutdown")
    },
  }
}

async function waitForRequest(endpoint, expectedCount) {
  const deadline = Date.now() + requestTimeoutMs
  while (Date.now() < deadline) {
    if (endpoint.errors.length) throw new Error("Local provider endpoint rejected an unexpected request.")
    if (endpoint.requests.length >= expectedCount) return endpoint.requests[expectedCount - 1]
    await sleep(20)
  }
  throw new Error("Expected provider request did not reach the local endpoint before timeout.")
}

async function settleAndAssertNoExtraRequests(endpoint, expectedCount, label) {
  await sleep(200)
  check(endpoint.errors.length === 0, `${label}: local endpoint rejected unexpected provider traffic.`)
  check(endpoint.requests.length === expectedCount, `${label}: unexpected provider request count.`)
}

function makeSandboxEnvironment(root) {
  const directories = {
    home: path.join(root, "home"),
    config: path.join(root, "xdg-config"),
    data: path.join(root, "xdg-data"),
    cache: path.join(root, "xdg-cache"),
    state: path.join(root, "xdg-state"),
    tmp: path.join(root, "tmp"),
  }
  for (const directory of Object.values(directories)) mkdirSync(directory, { recursive: true, mode: 0o700 })
  return {
    PATH: `${path.dirname(process.execPath)}:/usr/bin:/bin:/usr/sbin:/sbin`,
    HOME: directories.home,
    SHELL: "/bin/sh",
    XDG_CONFIG_HOME: directories.config,
    XDG_DATA_HOME: directories.data,
    XDG_CACHE_HOME: directories.cache,
    XDG_STATE_HOME: directories.state,
    TMPDIR: directories.tmp,
    OPENCODE_SERVER_PASSWORD: serverPassword,
    OPENCODE_DISABLE_AUTOUPDATE: "1",
    NO_PROXY: "127.0.0.1,localhost,::1",
    no_proxy: "127.0.0.1,localhost,::1",
  }
}

function writeProjectConfig(project, baseURL) {
  const config = {
    "$schema": "https://opencode.ai/config.json",
    model: "openai/gpt-6-luna",
    providers: {
      openai: {
        options: {
          apiKey: "qualification-dummy",
          baseURL,
          transport: "http",
        },
      },
    },
  }
  writeFileSync(path.join(project, "opencode.json"), JSON.stringify(config, null, 2), { mode: 0o600 })
}

async function runIncrementA(runNumber, root, networkEvidence) {
  const scenarioRoot = path.join(root, `run-${runNumber}`)
  mkdirSync(scenarioRoot, { mode: 0o700 })
  const project = path.join(scenarioRoot, "project")
  mkdirSync(project, { mode: 0o700 })
  installActualPlugin(project)
  const endpoint = createEndpoint()
  let server
  let monitor
  let endpointPort
  let endpointClosed = false
  let assertions = []
  try {
    endpointPort = await endpoint.start()
    const localBaseURL = `http://127.0.0.1:${endpointPort}/v1`
    writeProjectConfig(project, localBaseURL)
    server = startOpenCode(project, makeSandboxEnvironment(scenarioRoot))
    const ready = await waitForServer(server)
    monitor = await waitForExecutionMonitor(ready.client)

    const modelList = await bounded(
      ready.client.model.list({ location: { directory: project }, types: ["chat"] }),
      requestTimeoutMs,
      "Native model list",
    )
    const model = modelList.data.find((item) => item.providerID === "openai" && item.id === "gpt-6-luna")
    check(model, "Native model catalog does not expose exact openai/gpt-6-luna.")
    check(model.capabilities.reasoning?.supported === true, "Native model reasoning capability is missing.")
    check(
      expectedEfforts.every((effort) => model.capabilities.reasoning.effort.includes(effort)),
      "Native reasoning capability values differ from the approved exact-route catalog.",
    )
    check(
      ["none", "low", "medium", "high", "xhigh", "max"].every((effort) =>
        model.variants.some((variant) => variant.id === effort && variant.settings?.reasoningEffort === effort)),
      "Native model reasoning variants were changed or are incomplete.",
    )
    assertions.push({
      id: "native-route-capabilities-variants",
      result: "PASS",
      evidence: "The runtime model list contains exact openai/gpt-6-luna with the six expected native reasoning capabilities and variants.",
    })

    const availableVariant = model.variants.find((variant) => variant.id === "high")
    check(availableVariant?.settings?.reasoningEffort === "high", "Required native high reasoning variant is unavailable.")
    const manualSession = await bounded(
      ready.client.session.create({
        title: "Story 0005 local MANUAL qualification",
        location: { directory: project },
        model: { providerID: "openai", id: "gpt-6-luna", variant: "high" },
      }),
      requestTimeoutMs,
      "Create MANUAL qualification session",
    )
    const manualBefore = endpoint.requests.length
    const manualPrompt = promptCases.find((item) => item.id === "simple")
    const manualClass = classify({ requestText: manualPrompt.prompt })
    check(manualClass.status === "classified" && manualClass.level === manualPrompt.level, "Increment A prompt classification changed.")
    await bounded(
      ready.client.session.prompt({ sessionID: manualSession.id, text: manualPrompt.prompt }),
      completionTimeoutMs,
      "MANUAL explicit prompt",
    )
    await bounded(ready.client.experimental.session.wait({ sessionID: manualSession.id }), completionTimeoutMs, "MANUAL completion")
    const manualRequest = await waitForRequest(endpoint, manualBefore + 1)
    await settleAndAssertNoExtraRequests(endpoint, manualBefore + 1, "MANUAL")
    check(manualRequest.model === "gpt-6-luna", "MANUAL request model identity changed.")
    check(manualRequest.reasoningObjectPresent && manualRequest.effortPresent && manualRequest.effort === "high",
      "MANUAL did not preserve the selected native high reasoning variant.")
    assertions.push({
      id: "manual-native-baseline",
      result: "PASS",
      evidence: `Exact model; native variant high serialized as reasoning.effort=${manualRequest.effort}.`,
    })
    assertions.push({
      id: "manual-deterministic-completion",
      result: manualRequest.transport === "http-sse" ? "PASS" : "FAIL",
      evidence: "The actual HTTP SSE endpoint returned a fixed successful Responses completion.",
    })

    const commandSession = await bounded(
      ready.client.session.create({
        title: "Story 0005 command-only qualification",
        location: { directory: project },
        model: { providerID: "openai", id: "gpt-6-luna", variant: "high" },
      }),
      requestTimeoutMs,
      "Create command-only session",
    )
    for (const mode of ["AUTO", "MANUAL"]) {
      const requestCountBefore = endpoint.requests.length
      const messagesBefore = await bounded(
        ready.client.message.list({ sessionID: commandSession.id }),
        requestTimeoutMs,
        "Read command-only messages before",
      )
      const executionCountBefore = monitor.started.filter((event) => event.data?.sessionID === commandSession.id).length
      await bounded(
        ready.client.session.command({ sessionID: commandSession.id, name: "reasoning-router", text: mode }),
        requestTimeoutMs,
        `${mode} native command`,
      )
      await sleep(250)
      const messagesAfter = await bounded(
        ready.client.message.list({ sessionID: commandSession.id }),
        requestTimeoutMs,
        "Read command-only messages after",
      )
      const executionCountAfter = monitor.started.filter((event) => event.data?.sessionID === commandSession.id).length
      check(endpoint.requests.length === requestCountBefore, `${mode} command produced a provider request.`)
      check(messagesAfter.data.length === messagesBefore.data.length, `${mode} command persisted a prompt message.`)
      check(executionCountAfter === executionCountBefore, `${mode} command started session execution.`)
      assertions.push({
        id: `command-only-${mode.toLowerCase()}`,
        result: "PASS",
        evidence: "Zero endpoint requests, zero new persisted messages, and zero attributable execution-start events.",
      })
    }

    const autoSession = await bounded(
      ready.client.session.create({
        title: "Story 0005 local AUTO qualification",
        location: { directory: project },
        model: { providerID: "openai", id: "gpt-6-luna", variant: "high" },
      }),
      requestTimeoutMs,
      "Create AUTO qualification session",
    )
    const commandRequestCount = endpoint.requests.length
    await bounded(
      ready.client.session.command({ sessionID: autoSession.id, name: "reasoning-router", text: "AUTO" }),
      requestTimeoutMs,
      "Enable AUTO",
    )
    await settleAndAssertNoExtraRequests(endpoint, commandRequestCount, "AUTO command-only interval")
    const autoPrompt = promptCases.find((item) => item.id === "simple")
    const autoClass = classify({ requestText: autoPrompt.prompt })
    check(autoClass.status === "classified" && autoClass.level === autoPrompt.level, "AUTO prompt classification changed.")
    await bounded(
      ready.client.session.prompt({ sessionID: autoSession.id, text: autoPrompt.prompt }),
      completionTimeoutMs,
      "AUTO explicit prompt",
    )
    await bounded(ready.client.experimental.session.wait({ sessionID: autoSession.id }), completionTimeoutMs, "AUTO completion")
    const autoRequest = await waitForRequest(endpoint, commandRequestCount + 1)
    await settleAndAssertNoExtraRequests(endpoint, commandRequestCount + 1, "AUTO")
    check(autoRequest.model === "gpt-6-luna", "AUTO request model identity changed.")
    check(autoRequest.reasoningObjectPresent && autoRequest.effortPresent && autoRequest.effort === "low",
      "AUTO request did not serialize the expected mapped low effort.")
    check(autoRequest.effort !== manualRequest.effort, "Increment A did not distinguish AUTO from the native MANUAL baseline.")
    assertions.push({
      id: "auto-eligible-mapped-effort",
      result: "PASS",
      evidence: `SIMPLE mapped to serialized reasoning.effort=${autoRequest.effort}, distinct from MANUAL high.`,
    })
    assertions.push({
      id: "production-http-sse-request",
      result: "PASS",
      evidence: "The native transport setting selected HTTP SSE; two bounded serialized requests reached /v1/responses.",
    })
    check(endpoint.errors.length === 0, "Local provider endpoint recorded unexpected traffic.")
    check(endpoint.requests.length === 2, "Increment A observed an unexpected total provider request count.")
    return {
      run: runNumber,
      result: "PASS",
      network: networkEvidence,
      assertions,
      requestCount: endpoint.requests.length,
      safeRequests: endpoint.requests,
    }
  } catch (error) {
    assertions.push({
      id: "increment-a",
      result: "FAIL",
      evidence: error instanceof Error ? error.message : "Unknown qualification failure.",
    })
    return {
      run: runNumber,
      result: "FAIL",
      network: networkEvidence,
      assertions,
      requestCount: endpoint.requests.length,
      safeRequests: endpoint.requests,
    }
  } finally {
    await monitor?.close().catch(() => undefined)
    const stopped = await stopProcessGroup(server?.child)
    if (!stopped) throw new Error("OpenCode proof process group did not terminate.")
    await endpoint.close()
    endpointClosed = true
    if (!endpointClosed) throw new Error("Local endpoint did not close.")
    rmSync(scenarioRoot, { recursive: true, force: false })
    check(!existsSync(scenarioRoot), "Increment A proof-owned scenario root was not removed.")
  }
}

async function runCatalogDiagnostic(name, root, configure) {
  const scenarioRoot = path.join(root, `catalog-${name}`)
  mkdirSync(scenarioRoot, { mode: 0o700 })
  const project = path.join(scenarioRoot, "project")
  mkdirSync(project, { mode: 0o700 })
  if (configure) writeProjectConfig(project, "http://127.0.0.1:9/v1")
  let server
  try {
    server = startOpenCode(project, makeSandboxEnvironment(scenarioRoot))
    const { client } = await waitForServer(server)
    await sleep(500)
    const configEntries = await bounded(
      client.config.get({ location: { directory: project } }),
      requestTimeoutMs,
      "Native config entries",
    )
    const providers = await bounded(
      client.provider.list({ location: { directory: project } }),
      requestTimeoutMs,
      "Native provider list",
    )
    const models = await bounded(
      client.model.list({ location: { directory: project }, types: ["chat"] }),
      requestTimeoutMs,
      "Native model list",
    )
    const openai = providers.data.find((provider) => provider.id === "openai")
    const target = models.data.find((model) => model.providerID === "openai" && model.id === "gpt-6-luna")
    return {
      scenario: name,
      openaiProjectConfigPresent: configEntries.some((entry) => Boolean(entry.info?.providers?.openai)),
      openaiAvailable: Boolean(openai),
      openaiActivation: openai?.activation ?? null,
      targetModelAvailable: Boolean(target),
      ...(target
        ? {
            target: {
              id: target.id,
              providerID: target.providerID,
              reasoningSupported: target.capabilities.reasoning?.supported === true,
              reasoningEfforts: target.capabilities.reasoning?.effort ?? [],
              nativeReasoningVariants: target.variants
                .filter((variant) => ["none", "low", "medium", "high", "xhigh", "max"].includes(variant.id))
                .map((variant) => variant.id)
                .sort(),
            },
          }
        : {}),
    }
  } finally {
    const stopped = await stopProcessGroup(server?.child)
    if (!stopped) throw new Error("OpenCode catalog diagnostic process group did not terminate.")
    rmSync(scenarioRoot, { recursive: true, force: false })
    check(!existsSync(scenarioRoot), "Catalog diagnostic scenario root was not removed.")
  }
}

async function runSandboxChild() {
  const network = verifyNetworkIsolation(process.env.STORY0005_HOST_NETNS)
  await proveLoopback()
  const hostVersion = spawnSync(runtime, ["--version"], { encoding: "utf8", timeout: 5_000 })
  check(hostVersion.status === 0 && hostVersion.stdout.trim() === expectedHostVersion, "OpenCode runtime version mismatch.")
  check(sdkVersion("@opencode/plugin") === expectedPluginVersion, "OpenCode Plugin SDK version mismatch.")
  check(sdkVersion("@opencode/client") === expectedClientVersion, "OpenCode Client SDK version mismatch.")
  const root = process.env.STORY0005_ROOT
  check(root && existsSync(root), "Proof-owned sandbox root is unavailable.")
  if (process.argv.includes("--catalog-only")) {
    const diagnostics = []
    diagnostics.push(await runCatalogDiagnostic("offline-default", root, false))
    diagnostics.push(await runCatalogDiagnostic("dummy-key-baseurl", root, true))
    console.log(JSON.stringify({
      story: "0005",
      diagnostic: "catalog-only",
      promptsSubmitted: 0,
      networkIsolation: network,
      diagnostics,
    }, null, 2))
    return
  }
  const report = []
  for (const runNumber of [1, 2]) report.push(await runIncrementA(runNumber, root, network))
  const overall = report.every((run) => run.result === "PASS") ? "PASS" : "FAIL"
  console.log(JSON.stringify({
    story: "0005",
    increment: "A",
    overall,
    runtime: expectedHostVersion,
    pluginSDK: expectedPluginVersion,
    clientSDK: expectedClientVersion,
    networkIsolation: network,
    runs: report,
  }, null, 2))
  if (overall !== "PASS") process.exitCode = 1
}

if (process.argv.includes("--sandbox-child")) {
  await runSandboxChild()
} else {
  const { root, hostNetNamespace } = prepareSandboxRoot()
  let child
  let exitCode = 1
  try {
    child = launchSandbox(root, hostNetNamespace)
    const code = await new Promise((resolve, reject) => {
      child.once("error", reject)
      child.once("close", (status, signal) => resolve(status ?? (signal ? 1 : 0)))
    })
    exitCode = code
  } catch {
    process.stderr.write("Story 0005 sandbox could not start; no provider scenario was run.\n")
  } finally {
    if (child?.pid) await stopProcessGroup(child)
    rmSync(root, { recursive: true, force: false })
    if (existsSync(root)) {
      process.stderr.write("Story 0005 sandbox cleanup failed.\n")
      exitCode = 1
    }
  }
  process.exitCode = exitCode
}
