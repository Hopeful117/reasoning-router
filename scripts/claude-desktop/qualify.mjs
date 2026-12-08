// Story 0013 reproducible qualification for the Claude Desktop mod. No paid inference:
//   1. `claude plugin test` runs the engine-level mod tests against the built artifact.
//   2. Headless `claude -p` sessions (the SDK path Desktop uses) load the artifact with
//      `--plugin-dir`, talk to a local fake Messages API, and every serialized request is asserted.
// Every `claude` invocation after the version probe (validate, plugin test, sessions) gets a fresh
// temporary HOME and CLAUDE_CONFIG_DIR; sessions also get a dummy API key and a base URL on 127.0.0.1.
// No credential or setting from the caller's environment is passed through. This is endpoint
// configuration, not enforced network isolation: no sandbox blocks other outbound connections.
import { spawn, spawnSync } from "node:child_process"
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { startFakeMessagesApi } from "./fake-messages-api.mjs"

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..")
// RR_PLUGIN_DIR qualifies another build of the plugin (used for negative controls).
const PLUGIN = resolve(process.env.RR_PLUGIN_DIR ?? join(ROOT, "dist/claude-desktop/reasoning-router"))
const MOD_TESTS = join(ROOT, "scripts/claude-desktop/mod-tests")
const REPORT_DIR = join(ROOT, "dist/claude-desktop-qualification")
const REFERENCE_VERSION = "2.1.330"
const TARGET_MODEL = "claude-opus-5-5"
const FAKE_KEY = "sk-ant-test-local-fake-key"
const TURN_TIMEOUT_MS = 60_000
const COMMAND_TIMEOUT_MS = 120_000
const KILL_GRACE_MS = 5_000

// Temporary directories and children still owned by the run, cleaned up on SIGINT/SIGTERM too.
const active = new Set()
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    for (const cleanup of active) cleanup()
    process.exit(130)
  })
}

function temporaryHome(prefix) {
  const home = mkdtempSync(join(tmpdir(), prefix))
  const cleanup = () => rmSync(home, { recursive: true, force: true })
  active.add(cleanup)
  return { home, dispose: () => { active.delete(cleanup); cleanup() } }
}

/** Minimal environment with an empty config: no caller credential, setting, or API endpoint. */
function bareEnv(home) {
  const config = join(home, ".claude")
  mkdirSync(config, { recursive: true })
  return { PATH: process.env.PATH ?? "/usr/bin:/bin", HOME: home, CLAUDE_CONFIG_DIR: config, NO_COLOR: "1", DISABLE_TELEMETRY: "1", DISABLE_AUTOUPDATER: "1", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" }
}

function claudeBinary() {
  const candidates = [process.env.CLAUDE_BIN, process.env.CLAUDE_CODE_EXECPATH, "claude"].filter(Boolean)
  for (const candidate of candidates) {
    const probe = spawnSync(candidate, ["--version"], { encoding: "utf8", timeout: COMMAND_TIMEOUT_MS })
    if (probe.status === 0) return { path: candidate, version: probe.stdout.trim() }
  }
  throw new Error("Claude Code CLI not found: set CLAUDE_BIN or put `claude` on PATH")
}

function isolatedEnv(baseUrl, home) {
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(baseUrl)) throw new Error(`refusing non-local API URL ${baseUrl}`)
  return { ...bareEnv(home), ANTHROPIC_BASE_URL: baseUrl, ANTHROPIC_API_KEY: FAKE_KEY }
}

/** One headless session: sends user messages in order, waiting for each one's `result`. */
async function runSession(claude, scenario) {
  const { home, dispose } = temporaryHome("rr-qualify-")
  const work = join(home, "work")
  mkdirSync(work)
  const readmePath = join(work, "README.md")
  writeFileSync(readmePath, "# Demo project\n\nA tiny README used by the Reasoning Router qualification.\n")
  const api = await startFakeMessagesApi({ readmePath, delayMs: scenario.delayMs ?? 0 })
  const args = [
    "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
    "--model", scenario.model ?? TARGET_MODEL, "--effort", scenario.effort ?? "medium",
    "--plugin-dir", PLUGIN,
  ]
  const child = spawn(claude.path, args, { cwd: work, env: isolatedEnv(api.url, home), stdio: ["pipe", "pipe", "pipe"] })
  const killChild = () => { if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL") }
  active.add(killChild)
  const events = []
  let buffer = ""
  let stderr = ""
  child.stdout.setEncoding("utf8")
  child.stdout.on("data", (chunk) => {
    buffer += chunk
    let newline
    while ((newline = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, newline).trim()
      buffer = buffer.slice(newline + 1)
      if (!line) continue
      try { events.push(JSON.parse(line)) } catch { /* not JSON */ }
    }
  })
  child.stderr.setEncoding("utf8")
  child.stderr.on("data", (chunk) => { stderr += chunk })
  const closed = new Promise((done) => child.on("close", done))
  const results = () => events.filter((event) => event.type === "result").length
  const waitFor = async (predicate) => {
    const deadline = Date.now() + TURN_TIMEOUT_MS
    while (!predicate()) {
      if (Date.now() > deadline) throw new Error(`${scenario.name}: timed out`)
      await new Promise((done) => setTimeout(done, 50))
    }
  }
  const outputs = []
  try {
    for (const step of scenario.steps) {
      const before = results()
      const beforeRequests = api.requests.length
      if (step.interrupt) {
        child.stdin.write(`${JSON.stringify({ type: "user", message: { role: "user", content: step.send } })}\n`)
        await waitFor(() => api.requests.length > beforeRequests)
        child.stdin.write(`${JSON.stringify({ type: "control_request", request_id: `interrupt-${Date.now()}`, request: { subtype: "interrupt" } })}\n`)
      } else {
        child.stdin.write(`${JSON.stringify({ type: "user", message: { role: "user", content: step.send } })}\n`)
      }
      await waitFor(() => results() > before)
      outputs.push({ send: step.send, requests: api.requests.slice(beforeRequests), text: localOutput(events, before) })
    }
  } finally {
    child.stdin.end()
    const exited = (ms) => Promise.race([closed.then(() => true), new Promise((done) => setTimeout(() => done(false), ms))])
    if (!(await exited(10_000))) {
      child.kill("SIGTERM")
      if (!(await exited(KILL_GRACE_MS))) killChild()
    }
    active.delete(killChild)
    await api.close()
    dispose()
  }
  return { outputs, stderr }
}

/** Text the session showed for the step: local command stdout or assistant text since `afterResult`. */
function localOutput(events, afterResult) {
  let seen = 0
  const texts = []
  for (const event of events) {
    if (event.type === "result") { seen += 1; continue }
    if (seen < afterResult || event.type !== "assistant") continue
    for (const block of event.message?.content ?? []) if (block?.type === "text") texts.push(block.text)
  }
  return texts.join("\n")
}

const messageRequests = (requests) => requests.filter((request) => request.method === "POST" && request.path === "/v1/messages")
const effortOf = (request) => request.body?.output_config?.effort
const modelOf = (request) => request.body?.model

const SCENARIOS = [
  {
    name: "Q3 commands run without inference",
    steps: [{ send: "/reasoning-router auto" }, { send: "/reasoning-router status" }, { send: "/reasoning-router bogus" }, { send: "/reasoning-router manual" }],
    check: (out, ok) => {
      ok(out.every((step) => messageRequests(step.requests).length === 0), "no Messages API request for any command")
      ok(/Reasoning Router mode: AUTO/.test(out[0].text), "auto command reports AUTO")
      ok(/Usage: \/reasoning-router/.test(out[2].text), "invalid argument shows usage")
    },
  },
  {
    name: "Q7 MANUAL preserves native effort and model",
    steps: [{ send: "Open README.md and summarize it in detail." }],
    check: (out, ok) => {
      const requests = messageRequests(out[0].requests)
      ok(requests.length >= 2, `tool turn made ${requests.length} requests (>= 2)`)
      ok(requests.every((r) => effortOf(r) === "medium"), `efforts ${requests.map(effortOf)} all native medium`)
      ok(requests.every((r) => modelOf(r) === TARGET_MODEL), "model unchanged")
    },
  },
  {
    name: "Q5/Q7 ADVISOR correlates, recommends, and preserves",
    steps: [{ send: "/reasoning-router advisor" }, { send: "Open README.md and summarize it in detail." }, { send: "/reasoning-router status" }],
    check: (out, ok) => {
      const requests = messageRequests(out[1].requests)
      ok(requests.length >= 2 && requests.every((r) => effortOf(r) === "medium"), `efforts ${requests.map(effortOf)} all native medium`)
      ok(/recommended effort low \(not applied\)/.test(out[2].text), "status shows a post-submission recommendation")
      ok(/correlated (queued|in-flight)/.test(out[2].text), "turn positively correlated")
      ok(/0 with effort override requested/.test(out[2].text), "no override requested")
    },
  },
  {
    name: "Q6/Q8/Q10 AUTO requests and serializes the same effort on every step",
    steps: [{ send: "/reasoning-router auto" }, { send: "Open README.md and summarize it in detail." }, { send: "/reasoning-router status" }],
    check: (out, ok) => {
      const requests = messageRequests(out[1].requests)
      ok(requests.length >= 2, `tool turn made ${requests.length} requests (>= 2)`)
      ok(requests.every((r) => effortOf(r) === "low"), `serialized efforts ${requests.map(effortOf)} all low (L4)`)
      ok(requests.every((r) => modelOf(r) === TARGET_MODEL), "model unchanged")
      const steps = /(\d+) step\(s\) seen, (\d+) with effort override requested/.exec(out[2].text)
      ok(steps !== null && steps[1] === steps[2] && Number(steps[1]) === requests.length, `status steps ${steps?.slice(1)} match ${requests.length} requests`)
      ok(/answering model claude-opus-5-5/.test(out[2].text), "answering model reported")
      ok(/correlated (queued|in-flight)/.test(out[2].text), "turn positively correlated")
    },
  },
  {
    name: "AUTO preserves uncertain classification",
    steps: [{ send: "/reasoning-router auto" }, { send: "do it" }, { send: "/reasoning-router status" }],
    check: (out, ok) => {
      const requests = messageRequests(out[1].requests)
      ok(requests.length >= 1 && requests.every((r) => effortOf(r) === "medium"), `efforts ${requests.map(effortOf)} native`)
      ok(/preserved: uncertain classification/.test(out[2].text), "status shows uncertain preservation")
    },
  },
  {
    name: "AUTO preserves explicit ultrathink",
    steps: [{ send: "/reasoning-router auto" }, { send: "ultrathink: Open README.md and summarize it in detail." }, { send: "/reasoning-router status" }],
    check: (out, ok) => {
      const requests = messageRequests(out[1].requests)
      ok(requests.length >= 1 && requests.every((r) => effortOf(r) !== "low"), `efforts ${requests.map(effortOf)} not overridden`)
      ok(/preserved: explicit effort request/.test(out[2].text), "status shows explicit effort preservation")
    },
  },
  {
    name: "AUTO preserves a native max effort",
    effort: "max",
    steps: [{ send: "/reasoning-router auto" }, { send: "Open README.md and summarize it in detail." }, { send: "/reasoning-router status" }],
    check: (out, ok) => {
      const requests = messageRequests(out[1].requests)
      ok(requests.length >= 1 && requests.every((r) => effortOf(r) === "max"), `efforts ${requests.map(effortOf)} native max`)
      ok(/preserved: native max/.test(out[2].text), "status shows native max preservation")
    },
  },
  {
    name: "AUTO preserves an unsupported model",
    model: "claude-sonnet-5-5",
    steps: [{ send: "/reasoning-router auto" }, { send: "Open README.md and summarize it in detail." }, { send: "/reasoning-router status" }],
    check: (out, ok) => {
      const requests = messageRequests(out[1].requests)
      ok(requests.length >= 1 && requests.every((r) => effortOf(r) === "medium" && modelOf(r) === "claude-sonnet-5-5"), `requests ${requests.map((r) => `${modelOf(r)}/${effortOf(r)}`)} native`)
      ok(/preserved: model changed or unsupported/.test(out[2].text), "status shows model preservation")
    },
  },
  {
    name: "Q4 probe drops one prompt without inference",
    steps: [{ send: "/reasoning-router probe" }, { send: "probe" }, { send: "/reasoning-router status" }],
    check: (out, ok) => {
      ok(messageRequests(out[1].requests).length === 0, "probed prompt was not sent")
      ok(/Last probe: origin sdk, meta no, attachments no/.test(out[2].text), "probe recorded the sdk origin")
    },
  },
  {
    name: "Q9 interruption finalizes the turn and /clear resets to MANUAL",
    delayMs: 400,
    steps: [{ send: "/reasoning-router auto" }, { send: "Open README.md and summarize it in detail.", interrupt: true }, { send: "/reasoning-router status" }, { send: "/clear" }, { send: "/reasoning-router status" }],
    check: (out, ok) => {
      ok(/ended aborted/.test(out[2].text), "interrupted turn ended aborted")
      ok(/Reasoning Router mode: MANUAL/.test(out[4].text), "mode reset to MANUAL after /clear")
    },
  },
]

/** `claude plugin validate` with an empty config. */
function runValidate(claude) {
  const { home, dispose } = temporaryHome("rr-validate-")
  try {
    const run = spawnSync(claude.path, ["plugin", "validate", PLUGIN], { encoding: "utf8", env: bareEnv(home), timeout: COMMAND_TIMEOUT_MS })
    return run.status === 0
  } finally {
    dispose()
  }
}

/** Every declared mod test must run and pass: a zero exit with fewer passes than declared tests fails. */
function runModTests(claude) {
  const { home, dispose } = temporaryHome("rr-modtest-")
  const stage = join(home, "plugin")
  try {
    cpSync(PLUGIN, stage, { recursive: true })
    let declared = 0
    for (const file of readdirSync(MOD_TESTS)) {
      cpSync(join(MOD_TESTS, file), join(stage, file))
      declared += (readFileSync(join(MOD_TESTS, file), "utf8").match(/^test\(/gm) ?? []).length
    }
    const run = spawnSync(claude.path, ["plugin", "test", stage], { encoding: "utf8", env: bareEnv(home), timeout: COMMAND_TIMEOUT_MS })
    const output = `${run.stdout}${run.stderr}`
    const counts = /(\d+) pass[\s\S]*?(\d+) fail/.exec(output)
    const passes = counts === null ? 0 : Number(counts[1])
    const failures = counts === null ? Number.NaN : Number(counts[2])
    const passed = run.status === 0 && failures === 0 && declared > 0 && passes === declared
    return { passed, declared, summary: counts === null ? "(no summary)" : `${passes} pass, ${failures} fail of ${declared} declared`, output }
  } finally {
    dispose()
  }
}

async function main() {
  if (!existsSync(join(PLUGIN, "hooks/register.js"))) throw new Error("artifact missing: run `npm run build:claude` first")
  const claude = claudeBinary()
  const report = { claudeVersion: claude.version, referenceVersion: REFERENCE_VERSION, modTests: undefined, scenarios: [] }
  if (!claude.version.startsWith(REFERENCE_VERSION)) console.warn(`warning: Claude Code ${claude.version}, reference is ${REFERENCE_VERSION}`)

  report.validate = runValidate(claude)
  console.log(`${report.validate ? "PASS" : "FAIL"}  claude plugin validate`)

  report.modTests = runModTests(claude)
  console.log(`${report.modTests.passed ? "PASS" : "FAIL"}  engine-level mod tests (${report.modTests.summary})`)
  if (!report.modTests.passed) console.log(report.modTests.output)

  for (const scenario of SCENARIOS) {
    const checks = []
    const ok = (condition, label) => checks.push({ passed: Boolean(condition), label })
    try {
      const { outputs } = await runSession(claude, scenario)
      scenario.check(outputs, ok)
    } catch (error) {
      ok(false, `error: ${error instanceof Error ? error.message : String(error)}`)
    }
    const passed = checks.every((check) => check.passed)
    report.scenarios.push({ name: scenario.name, passed, checks })
    console.log(`${passed ? "PASS" : "FAIL"}  ${scenario.name}`)
    for (const check of checks) if (!check.passed || process.env.VERBOSE) console.log(`      ${check.passed ? "ok " : "NOT"} ${check.label}`)
  }

  report.passed = report.validate && report.modTests.passed && report.scenarios.every((scenario) => scenario.passed)
  mkdirSync(REPORT_DIR, { recursive: true })
  const { output: _output, ...modTestsSummary } = report.modTests
  writeFileSync(join(REPORT_DIR, "report.json"), `${JSON.stringify({ ...report, modTests: modTestsSummary }, null, 2)}\n`)
  console.log(`\n${report.passed ? "QUALIFICATION PASSED" : "QUALIFICATION FAILED"} — Claude Code ${claude.version}; report: dist/claude-desktop-qualification/report.json`)
  console.log("Evidence: engine-level hook chain (mod tests) and options serialized by headless SDK sessions against a local fake API. Not evaluated: the Desktop app's own runtime and rendering, provider behavior, cache effects.")
  process.exitCode = report.passed ? 0 : 1
}

await main()
