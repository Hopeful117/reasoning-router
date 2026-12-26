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
const REFERENCE_VERSION = "2.1.335"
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

/**
 * Isolated user settings for a session: the plugin's userConfig values (Story 0014), under both keys a
 * `--plugin-dir` plugin's options are read from, plus any scenario-specific settings.
 */
function sessionSettings(scenario) {
  const settings = { ...scenario.settings }
  if (scenario.options !== undefined) {
    settings.pluginConfigs = { "reasoning-router": { options: scenario.options }, "reasoning-router@inline": { options: scenario.options } }
  }
  return settings
}

/** One headless session: sends user messages in order, waiting for each one's `result`. */
async function runSession(claude, scenario) {
  const { home, dispose } = temporaryHome("rr-qualify-")
  const work = join(home, "work")
  mkdirSync(work)
  const readmePath = join(work, "README.md")
  writeFileSync(readmePath, "# Demo project\n\nA tiny README used by the Reasoning Router qualification.\n")
  const api = await startFakeMessagesApi({ readmePath, delayMs: scenario.delayMs ?? 0, ...scenario.api })
  const args = [
    "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
    "--model", scenario.model ?? TARGET_MODEL, "--effort", scenario.effort ?? "medium",
    "--plugin-dir", PLUGIN,
  ]
  const env = isolatedEnv(api.url, home)
  writeFileSync(join(env.CLAUDE_CONFIG_DIR, "settings.json"), `${JSON.stringify(sessionSettings(scenario), null, 2)}\n`)
  const child = spawn(claude.path, args, { cwd: work, env, stdio: ["pipe", "pipe", "pipe"] })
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

const profiles = (requests) => requests.map((r) => `${modelOf(r)}/${effortOf(r)}`).join(", ")

// Story 0014: model and effort routing for owner-enabled targets.
const HAIKU = "claude-haiku-5-5"
const SONNET = "claude-sonnet-5-5"
const SONNET_56 = "claude-sonnet-5-6"
const OPUS_56 = "claude-opus-5-6"
const UNSUPPORTED_MODEL = "claude-opus-5"
const ALL_TARGETS = { enableHaiku55: true, enableSonnet55: true, enableOpus55: true, modelSwitchContextLimit: 100000 }
const ALL_TARGETS_56 = { ...ALL_TARGETS, enableSonnet56: true, enableOpus56: true }
const README_PROMPT = "Open README.md and summarize it in detail."
const COMPLEX_PROMPT = "Refactor the payment module across services, add migrations and tests, and handle rollback safely."
const RENAME_PROMPT = "Rename getUser to fetchUser across all 40 files in the repository."
const ADVANCED_PROMPT = "Review the configuration migration flow for privilege escalation and unintended disclosure; identify trust boundaries and tests."
// A MANUAL main-loop turn first, so the context estimate is known before AUTO decides (D3).
const routedSteps = (prompt) => [{ send: "hi" }, { send: "/reasoning-router auto" }, { send: prompt }, { send: "/reasoning-router status" }]

/** What a rewritten request must share with a native request on the same model: everything but messages. */
function requestShape(request) {
  const body = request.body ?? {}
  return JSON.stringify({
    model: body.model,
    thinking: body.thinking,
    output_config: body.output_config,
    tools: (body.tools ?? []).map((tool) => tool?.name).sort(),
    betas: (request.beta ?? "").split(",").map((beta) => beta.trim()).filter(Boolean).sort(),
  })
}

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
      ok(requests.every((r) => modelOf(r) === TARGET_MODEL), "model unchanged")
      ok(/recommends Haiku 5\.5 \/ medium \(not applied\)/.test(out[2].text), "status shows a post-submission recommendation")
      ok(/correlated (queued|in-flight)/.test(out[2].text), "turn positively correlated")
      ok(/0 with override requested/.test(out[2].text), "no override requested")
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
      const steps = /(\d+) step\(s\) seen, (\d+) with override requested/.exec(out[2].text)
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
    // Story 0017: a follow-up approval is assessed from the prior task read via $.session.messages().
    name: "0017 AUTO assesses an approval follow-up from the prior task in the transcript",
    steps: [{ send: "/reasoning-router auto" }, { send: ADVANCED_PROMPT }, { send: "go ahead" }, { send: "/reasoning-router status" }],
    check: (out, ok) => {
      const task = messageRequests(out[1].requests)
      const followUp = messageRequests(out[2].requests)
      const taskEffort = task.length > 0 ? effortOf(task[0]) : undefined
      ok(taskEffort !== undefined && taskEffort !== "medium", `task routed to ${taskEffort}, not native medium`)
      ok(followUp.length >= 1 && followUp.every((r) => effortOf(r) === taskEffort), `follow-up efforts ${followUp.map(effortOf)} equal the task's ${taskEffort}`)
      ok(/Latest turn conversation context: provided\./.test(out[3].text), "status shows the conversation context was provided")
      ok(!out[3].text.includes("privilege escalation"), "status shows no context text")
    },
  },
  {
    // Negative control: the same follow-up after an observed compaction must not inherit.
    name: "0017 AUTO preserves an approval follow-up after /compact",
    steps: [{ send: "/reasoning-router auto" }, { send: ADVANCED_PROMPT }, { send: "/compact" }, { send: "go ahead" }, { send: "/reasoning-router status" }],
    check: (out, ok) => {
      const followUp = messageRequests(out[3].requests)
      ok(followUp.length >= 1 && followUp.every((r) => effortOf(r) === "medium"), `follow-up efforts ${followUp.map(effortOf)} native`)
      ok(/preserved: uncertain classification/.test(out[4].text), "status shows uncertain preservation")
      ok(/Latest turn conversation context: partial\./.test(out[4].text), "status shows partial context after compaction")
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
    name: "AUTO preserves a model outside the routing catalog, even with every target enabled",
    model: UNSUPPORTED_MODEL,
    options: ALL_TARGETS,
    steps: [{ send: "hi" }, { send: "/reasoning-router auto" }, { send: "Open README.md and summarize it in detail." }, { send: "/reasoning-router status" }],
    check: (out, ok) => {
      const requests = messageRequests(out[2].requests)
      ok(requests.length >= 1 && requests.every((r) => effortOf(r) === "medium" && modelOf(r) === UNSUPPORTED_MODEL), `requests ${profiles(requests)} native`)
      ok(/preserved: native model not in the routing catalog/.test(out[3].text), "status shows catalog preservation")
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
  {
    name: "0014 AUTO routes a tool turn to Haiku 5.5 on every step, serialized like a native Haiku session",
    options: ALL_TARGETS,
    baseline: { name: "native Haiku 5.5 baseline", model: HAIKU, effort: "medium", steps: [{ send: README_PROMPT }] },
    steps: routedSteps(README_PROMPT),
    check: (out, ok, base) => {
      const requests = messageRequests(out[2].requests)
      ok(requests.length >= 2, `tool turn made ${requests.length} requests (>= 2)`)
      ok(requests.every((r) => modelOf(r) === HAIKU && effortOf(r) === "medium"), `serialized ${profiles(requests)} all ${HAIKU}/medium`)
      const native = messageRequests(base[0].requests)
      ok(native.length === requests.length, `native baseline made ${native.length} requests`)
      ok(native.length > 0 && requests.every((r, index) => requestShape(r) === requestShape(native[Math.min(index, native.length - 1)])), "thinking, effort placement, tool list and betas equal the native Haiku session's")
      ok(/Haiku 5\.5 \/ medium requested \(native Opus 5\.5 \/ medium\)/.test(out[3].text), "status shows the requested profile and the native one")
      const steps = /(\d+) step\(s\) seen, (\d+) with override requested/.exec(out[3].text)
      ok(steps !== null && steps[1] === steps[2] && Number(steps[1]) === requests.length, `status steps ${steps?.slice(1)} match ${requests.length} requests`)
      ok(/answering model claude-haiku-5-5/.test(out[3].text), "answering model reported")
    },
  },
  {
    // Story 0021: broad work with moderate reasoning demand keeps Sonnet 5.5 but no longer gets `high`.
    name: "0021 AUTO routes a broad, moderate-demand COMPLEX prompt to Sonnet 5.5 / medium",
    options: ALL_TARGETS,
    steps: routedSteps(COMPLEX_PROMPT),
    check: (out, ok) => {
      const requests = messageRequests(out[2].requests)
      ok(requests.length >= 1 && requests.every((r) => modelOf(r) === SONNET && effortOf(r) === "medium"), `serialized ${profiles(requests)} all ${SONNET}/medium`)
      ok(/COMPLEX · HIGH confidence · demand moderate/.test(out[3].text), "status shows the level and the reasoning demand")
      ok(/Sonnet 5\.5 \/ medium requested/.test(out[3].text), "status shows the Sonnet profile")
    },
  },
  {
    // Story 0021 D3: breadth selects the model (Sonnet floor), never the effort.
    name: "0021 AUTO routes a mechanical rename across many files to Sonnet 5.5 / low",
    options: ALL_TARGETS,
    steps: routedSteps(RENAME_PROMPT),
    check: (out, ok) => {
      const requests = messageRequests(out[2].requests)
      ok(requests.length >= 1 && requests.every((r) => modelOf(r) === SONNET && effortOf(r) === "low"), `serialized ${profiles(requests)} all ${SONNET}/low`)
      ok(/demand low/.test(out[3].text), "status shows low reasoning demand")
      ok(/Sonnet 5\.5 \/ low requested/.test(out[3].text), "status shows the Sonnet / low profile")
    },
  },
  {
    // Story 0023 D1/AC1: observation is display-only. The routed requests equal those of the same session without it.
    name: "0023 observation leaves AUTO requests unchanged and reports the observed fact",
    options: ALL_TARGETS,
    baseline: { name: "observation off", options: ALL_TARGETS, steps: routedSteps(COMPLEX_PROMPT) },
    steps: [{ send: "hi" }, { send: "/reasoning-router auto" }, { send: "/reasoning-router observe on" }, { send: COMPLEX_PROMPT }, { send: "/reasoning-router status" }],
    check: (out, ok, base) => {
      const requests = messageRequests(out[3].requests)
      const native = messageRequests(base[2].requests)
      ok(requests.length >= 1, `observed turn made ${requests.length} request(s)`)
      ok(requests.length === native.length && requests.every((r, index) => modelOf(r) === modelOf(native[index]) && effortOf(r) === effortOf(native[index]) && requestShape(r) === requestShape(native[index])), `serialized ${profiles(requests)} equals observation-off ${profiles(native)}`)
      ok(/Observation \(this session, volatile\): 1 main-loop turn\(s\) observed/.test(out[4].text), "status shows the session observation with its denominator")
      ok(/observed: answered by/.test(out[4].text), "latest turn shows what the answer reported")
      ok(/Turn completion is not task success/.test(out[4].text), "status states that completion is not success")
    },
  },
  {
    // Story 0023 D2: opt-in is a session command; off clears the counters and sends nothing.
    name: "0023 observe on and off are display-only and off clears the counters",
    steps: [{ send: "/reasoning-router observe on" }, { send: "/reasoning-router observe off" }, { send: "/reasoning-router status" }],
    check: (out, ok) => {
      ok(out.every((step) => messageRequests(step.requests).length === 0), "no Messages API request for observe commands")
      ok(/observation: on/.test(out[0].text), "on is confirmed")
      ok(/observation: off/.test(out[1].text), "off is confirmed")
      ok(!/Observation \(this session/.test(out[2].text), "no session observation after off")
    },
  },
  {
    // Display-only help: lists every subcommand and never reaches the Messages API.
    name: "help lists the subcommands without inference",
    steps: [{ send: "/reasoning-router help" }],
    check: (out, ok) => {
      ok(messageRequests(out[0].requests).length === 0, "no Messages API request for help")
      ok(/observe on\|off/.test(out[0].text) && /help/.test(out[0].text), "help lists observe and help")
    },
  },
  {
    // Story 0023 lifecycle: /clear ends the session, so the volatile observation is cleared with the mode reset.
    name: "0023 /clear clears the session observation and resets to MANUAL",
    steps: [{ send: "/reasoning-router observe on" }, { send: "/clear" }, { send: "/reasoning-router status" }],
    check: (out, ok) => {
      ok(/Reasoning Router mode: MANUAL/.test(out[2].text), "mode reset to MANUAL after /clear")
      ok(!/Observation \(this session/.test(out[2].text), "no observation block after /clear")
    },
  },
  {
    name: "0014 AUTO routes an ADVANCED prompt from a native Haiku 5.5 session to Opus 5.5 / high",
    model: HAIKU,
    options: ALL_TARGETS,
    steps: routedSteps(ADVANCED_PROMPT),
    check: (out, ok) => {
      const requests = messageRequests(out[2].requests)
      ok(requests.length >= 1 && requests.every((r) => modelOf(r) === TARGET_MODEL && effortOf(r) === "high"), `serialized ${profiles(requests)} all ${TARGET_MODEL}/high`)
      ok(/Opus 5\.5 \/ high requested \(native Haiku 5\.5 \/ medium\)/.test(out[3].text), "status shows the upgrade")
      ok(messageRequests(out[0].requests).every((r) => modelOf(r) === HAIKU), "the MANUAL turn before stayed on native Haiku")
    },
  },
  {
    name: "0014 a target that is not enabled leaves effort-only routing on native Opus 5.5",
    options: { ...ALL_TARGETS, enableHaiku55: false },
    steps: routedSteps(README_PROMPT),
    check: (out, ok) => {
      const requests = messageRequests(out[2].requests)
      ok(requests.length >= 2 && requests.every((r) => modelOf(r) === TARGET_MODEL && effortOf(r) === "low"), `serialized ${profiles(requests)} all ${TARGET_MODEL}/low`)
      ok(/effort only: Opus 5\.5 \/ low \(model switch blocked: target not enabled\)/.test(out[3].text), "status names the block")
    },
  },
  {
    // Owner decision 2026-12-10: effort-only is qualified on native Sonnet 5.5 and Haiku 5.5 as well.
    name: "0014 effort-only on a native Sonnet 5.5 session keeps the native model (blocked switch)",
    model: SONNET,
    options: { ...ALL_TARGETS, enableHaiku55: false, enableOpus55: false },
    steps: routedSteps(README_PROMPT),
    check: (out, ok) => {
      const status = /effort only: Sonnet 5\.5 \/ (\w+)/.exec(out[3].text)
      ok(status !== null, "status reports effort only on native Sonnet 5.5")
      const requests = messageRequests(out[2].requests)
      ok(status !== null && requests.length >= 1 && requests.every((r) => modelOf(r) === SONNET && effortOf(r) === status[1]), `serialized ${profiles(requests)} all ${SONNET}/${status?.[1]}`)
    },
  },
  {
    name: "0014 effort-only on a native Haiku 5.5 session keeps the native model",
    model: HAIKU,
    options: { ...ALL_TARGETS, enableSonnet55: false, enableOpus55: false },
    steps: routedSteps(README_PROMPT),
    check: (out, ok) => {
      const status = /effort only: Haiku 5\.5 \/ (\w+)/.exec(out[3].text)
      ok(status !== null, "status reports effort only on native Haiku 5.5")
      const requests = messageRequests(out[2].requests)
      ok(status !== null && requests.length >= 1 && requests.every((r) => modelOf(r) === HAIKU && effortOf(r) === status[1]), `serialized ${profiles(requests)} all ${HAIKU}/${status?.[1]}`)
    },
  },
  {
    name: "0046 AUTO routes a native Opus 5.6 session to Haiku 5.5",
    model: OPUS_56,
    options: ALL_TARGETS_56,
    steps: routedSteps(README_PROMPT),
    check: (out, ok) => {
      const requests = messageRequests(out[2].requests)
      ok(requests.length >= 2 && requests.every((r) => modelOf(r) === HAIKU && effortOf(r) === "medium"), `serialized ${profiles(requests)} all ${HAIKU}/medium`)
      ok(messageRequests(out[0].requests).every((r) => modelOf(r) === OPUS_56), "the MANUAL turn before stayed on native Opus 5.6")
      ok(/native Opus 5\.6 \/ medium/.test(out[3].text), "status shows the native Opus 5.6 profile")
    },
  },
  {
    name: "0046 with Sonnet 5.5 and 5.6 enabled, AUTO requests Sonnet 5.6, serialized like a native session",
    model: OPUS_56,
    options: ALL_TARGETS_56,
    baseline: { name: "native Sonnet 5.6 baseline", model: SONNET_56, effort: "medium", steps: [{ send: COMPLEX_PROMPT }] },
    steps: routedSteps(COMPLEX_PROMPT),
    check: (out, ok, base) => {
      const requests = messageRequests(out[2].requests)
      ok(requests.length >= 1 && requests.every((r) => modelOf(r) === SONNET_56 && effortOf(r) === "medium"), `serialized ${profiles(requests)} all ${SONNET_56}/medium`)
      const native = messageRequests(base[0].requests)
      ok(native.length > 0 && requests.every((r) => requestShape(r) === requestShape(native[0])), "thinking, effort placement, tool list and betas equal the native Sonnet 5.6 session's")
      ok(/Sonnet 5\.6 \/ medium requested \(native Opus 5\.6 \/ medium\)/.test(out[3].text), "status shows the Sonnet 5.6 profile")
    },
  },
  {
    name: "0046 AUTO routes an ADVANCED prompt from a native Haiku 5.5 session to Opus 5.6 / high",
    model: HAIKU,
    options: ALL_TARGETS_56,
    steps: routedSteps(ADVANCED_PROMPT),
    check: (out, ok) => {
      const requests = messageRequests(out[2].requests)
      ok(requests.length >= 1 && requests.every((r) => modelOf(r) === OPUS_56 && effortOf(r) === "high"), `serialized ${profiles(requests)} all ${OPUS_56}/high`)
    },
  },
  ...[[OPUS_56, "Opus 5\\.6"], [SONNET_56, "Sonnet 5\\.6"]].map(([model, label]) => ({
    name: `0046 with no target enabled, a native ${model} session is effort only`,
    model,
    steps: routedSteps(README_PROMPT),
    check: (out, ok) => {
      const requests = messageRequests(out[2].requests)
      ok(requests.length >= 2 && requests.every((r) => modelOf(r) === model && effortOf(r) === "low"), `serialized ${profiles(requests)} all ${model}/low`)
      ok(new RegExp(`effort only: ${label} / low`).test(out[3].text), "status reports effort only on the native model")
    },
  })),
  {
    name: "0046 an unavailable Sonnet 5.6 is latched and the next turn uses the enabled Sonnet 5.5",
    model: OPUS_56,
    options: ALL_TARGETS_56,
    api: { unavailableModels: [SONNET_56] },
    steps: [...routedSteps(COMPLEX_PROMPT).slice(0, 3), { send: COMPLEX_PROMPT }, { send: "/reasoning-router status" }],
    check: (out, ok) => {
      const first = messageRequests(out[2].requests)
      const second = messageRequests(out[3].requests)
      ok(first.some((r) => modelOf(r) === SONNET_56 && r.reply === "not_found"), `routed turn requested ${profiles(first)}, answered not_found`)
      ok(second.length >= 1 && second.every((r) => modelOf(r) === SONNET), `next turn serialized ${profiles(second)} all ${SONNET}`)
      ok(/unavailable targets Sonnet 5\.6/.test(out[4].text), "status lists only the latched version")
    },
  },
  {
    name: "0014 an unknown context blocks the model switch",
    options: ALL_TARGETS,
    steps: [{ send: "/reasoning-router auto" }, { send: README_PROMPT }, { send: "/reasoning-router status" }],
    check: (out, ok) => {
      const requests = messageRequests(out[1].requests)
      ok(requests.length >= 1 && requests.every((r) => modelOf(r) === TARGET_MODEL && effortOf(r) === "low"), `serialized ${profiles(requests)} all ${TARGET_MODEL}/low`)
      ok(/model switch blocked: context unknown/.test(out[2].text), "status names the block")
    },
  },
  {
    name: "0014 a context above the limit blocks the model switch",
    options: ALL_TARGETS,
    api: { usage: { cache_read_input_tokens: 150_000 } },
    steps: routedSteps(README_PROMPT),
    check: (out, ok) => {
      const requests = messageRequests(out[2].requests)
      ok(requests.length >= 1 && requests.every((r) => modelOf(r) === TARGET_MODEL && effortOf(r) === "low"), `serialized ${profiles(requests)} all ${TARGET_MODEL}/low`)
      ok(/model switch blocked: context above limit/.test(out[3].text), "status names the block")
    },
  },
  {
    name: "0014 a different answering model stops routing for the rest of the turn",
    options: ALL_TARGETS,
    api: { answerModel: SONNET },
    steps: routedSteps(README_PROMPT),
    check: (out, ok) => {
      const requests = messageRequests(out[2].requests)
      ok(requests.length >= 2, `tool turn made ${requests.length} requests (>= 2)`)
      ok(modelOf(requests[0]) === HAIKU && requests.slice(1).every((r) => modelOf(r) === TARGET_MODEL && effortOf(r) === "medium"), `serialized ${profiles(requests)}: first routed, then native`)
      ok(/stopped: answering model differed/.test(out[3].text), "status shows the stop")
    },
  },
  {
    name: "0014 an unavailable target is latched: the next turn is not model-routed",
    options: ALL_TARGETS,
    api: { unavailableModels: [HAIKU] },
    steps: [...routedSteps("hi").slice(0, 3), { send: "hi" }, { send: "/reasoning-router status" }],
    check: (out, ok) => {
      const first = messageRequests(out[2].requests)
      const second = messageRequests(out[3].requests)
      ok(first.length >= 1 && modelOf(first[0]) === HAIKU, `routed turn requested ${profiles(first)}`)
      ok(first.some((r) => r.reply === "not_found"), "fake API answered not_found")
      ok(second.length >= 1 && second.every((r) => modelOf(r) === TARGET_MODEL && effortOf(r) === "low"), `next turn serialized ${profiles(second)} all ${TARGET_MODEL}/low`)
      ok(/unavailable targets Haiku 5\.5/.test(out[4].text), "status lists the latched target")
      ok(/model switch blocked: target unavailable this session/.test(out[4].text), "next turn names the block")
    },
  },
  {
    // Observed on 2.1.330: a user-level `availableModels` restriction makes the engine substitute the
    // session model for a mod's model rewrite, keeping the rewritten effort, and sends nothing as the target.
    name: "0014 an availableModels restriction substitutes the session model; the target is latched",
    options: ALL_TARGETS,
    settings: { availableModels: ["opus"] },
    steps: [...routedSteps("hi").slice(0, 3), { send: "hi" }, { send: "/reasoning-router status" }],
    check: (out, ok) => {
      const all = out.flatMap((step) => messageRequests(step.requests))
      ok(all.length > 0 && all.every((r) => modelOf(r) !== HAIKU), `no request named ${HAIKU} (${profiles(all)})`)
      const first = messageRequests(out[2].requests)
      ok(first.length >= 1 && first.every((r) => modelOf(r) === TARGET_MODEL && effortOf(r) === "low"), `routed turn serialized ${profiles(first)}: session model, rewritten effort`)
      const second = messageRequests(out[3].requests)
      ok(second.length >= 1 && second.every((r) => modelOf(r) === TARGET_MODEL && effortOf(r) === "low"), `next turn serialized ${profiles(second)}`)
      ok(/unavailable targets Haiku 5\.5/.test(out[4].text), "status lists the latched target")
      ok(/model switch blocked: target unavailable this session/.test(out[4].text), "next turn is effort-only, not model-routed")
    },
  },
]

/** Story 0035: auxiliary SHADOW requests versus primary (main-loop) requests. */
const isAux = (request) => JSON.stringify(request.body?.messages ?? []).includes("assess a coding-assistant task")
const auxOf = (requests) => messageRequests(requests).filter(isAux)
const primaryOf = (requests) => messageRequests(requests).filter((request) => !isAux(request))
/** The serialized primary request, minus metadata and the per-run temporary directory. */
const primarySerialized = (outputs) => outputs.map((step) => primaryOf(step.requests).map((request) => {
  const { metadata: _metadata, ...rest } = request.body ?? {}
  return JSON.stringify(rest).replace(/rr-qualify-[A-Za-z0-9]+/g, "<tmp>")
}))
const SHADOW_OPTIONS = { ...ALL_TARGETS, semanticShadow: true }
const SHADOW_STEPS = [
  { send: "/reasoning-router auto" },
  // Story 0041: prompts are chosen so the shared activation policy invokes (assessed debug or implement, no risk).
  { send: "SEM_OK Debug why the login retry loops forever." },
  { send: "SEM_LOWER Implement a retry counter for the upload client." },
  { send: "/reasoning-router status" },
]
/** A scenario whose primary requests must match the SHADOW-off baseline for the same steps and API. */
const sameAsBaseline = (name, { steps, api, baselineApi = api, options = SHADOW_OPTIONS }, check) => ({
  name,
  baseline: { name: `${name} (SHADOW off)`, options: ALL_TARGETS, steps, ...(baselineApi === undefined ? {} : { api: baselineApi }) },
  options,
  steps,
  ...(api === undefined ? {} : { api }),
  check: (out, ok, baseline) => {
    const base = primarySerialized(baseline)
    const shadow = primarySerialized(out)
    ok(JSON.stringify(base) === JSON.stringify(shadow), `primary requests equal the SHADOW-off baseline (${shadow.flat().length} requests)`)
    check(out, ok, baseline)
  },
})
const SHADOW_SCENARIOS = [
  {
    name: "Story 0035 SHADOW off: no auxiliary request",
    options: ALL_TARGETS,
    steps: SHADOW_STEPS,
    check: (out, ok) => {
      ok(out.every((step) => auxOf(step.requests).length === 0), "zero auxiliary requests with semanticShadow off")
      ok(/Semantic SHADOW: off/.test(out[3].text), "status reports SHADOW off")
    },
  },
  {
    name: "Story 0035 MANUAL with SHADOW configured: no auxiliary request",
    options: SHADOW_OPTIONS,
    steps: [{ send: "SEM_OK Debug why the login retry loops forever." }, { send: "/reasoning-router status" }],
    check: (out, ok) => {
      ok(out.every((step) => auxOf(step.requests).length === 0), "zero auxiliary requests in MANUAL")
      ok(/Reasoning Router mode: MANUAL/.test(out[1].text), "mode is MANUAL")
    },
  },
  sameAsBaseline("Story 0035 SHADOW success: one call per eligible AUTO turn, routing unchanged", {
    steps: SHADOW_STEPS,
  }, (out, ok, baseline) => {
    const aux = out.flatMap((step) => auxOf(step.requests))
    // Comparator sensitivity: a one-field change to the primary serialization must be detected.
    const base = primarySerialized(baseline)
    const mutated = base.map((step) => step.map((request) => request.replace('"model"', '"modelX"')))
    ok(base.flat().length > 0 && JSON.stringify(mutated) !== JSON.stringify(base), "negative control: the primary comparison detects a changed field")
    ok(aux.length === 2, `auxiliary requests ${aux.length} (2 eligible turns, one each)`)
    ok(aux.every((r) => modelOf(r) === HAIKU), `auxiliary model ${[...new Set(aux.map(modelOf))].join(",")}`)
    console.log(`      evidence: aux max_tokens ${aux.map((r) => r.body?.max_tokens)} effort ${aux.map((r) => r.body?.output_config?.effort)} (requested 256 / low)`)
    ok(/Latest turn semantic SHADOW \(hypothetical, not applied\): demand/.test(out[3].text), "status shows the latest comparison, labelled hypothetical")
    ok(/Outcomes: .*candidate 2/.test(out[3].text), "status counts two validated candidates")
  }),
  sameAsBaseline("Story 0035 SHADOW malformed output: breaker opens after three failures", {
    steps: [
      { send: "/reasoning-router auto" },
      { send: "SEM_MALFORMED Debug why the login retry loops forever." },
      { send: "SEM_MALFORMED Debug why the billing report drifts from the ledger." },
      { send: "SEM_MALFORMED Debug why the search results are duplicated." },
      { send: "SEM_OK Debug why the cache misses after a deploy." },
      { send: "/reasoning-router status" },
    ],
  }, (out, ok) => {
    const aux = out.flatMap((step) => auxOf(step.requests))
    ok(aux.length === 3, `auxiliary requests ${aux.length} (three failures, then skipped)`)
    ok(out.slice(1, 5).every((step) => primaryOf(step.requests).length > 0), "every turn still reached the primary request")
    ok(/breaker open \(failures\)/.test(out[5].text), "status shows the breaker open")
  }),
  sameAsBaseline("Story 0035 SHADOW deadline: primary is not held for a slow completion", {
    steps: [{ send: "/reasoning-router auto" }, { send: "SEM_SLOW Debug why the login retry loops forever." }, { send: "/reasoning-router status" }],
  }, (out, ok) => {
    const aux = auxOf(out[1].requests)
    const primary = primaryOf(out[1].requests)
    ok(aux.length === 1, `auxiliary requests ${aux.length}`)
    if (aux.length === 1 && primary.length > 0) {
      const gap = primary[0].at - aux[0].at
      console.log(`      evidence: auxiliary arrival to first primary request ${gap} ms (fake delay ${SEMANTIC_SLOW_MS_FOR_CHECK} ms)`)
      ok(gap < SEMANTIC_SLOW_MS_FOR_CHECK, `primary dispatched before the slow completion (${gap} ms < ${SEMANTIC_SLOW_MS_FOR_CHECK} ms)`)
    } else {
      ok(false, "a primary request followed the auxiliary request")
    }
    ok(/timeout/.test(out[2].text), "status records a timeout outcome")
  }),
  sameAsBaseline("Story 0035 SHADOW HTTP error: fallback to primary routing", {
    steps: [{ send: "/reasoning-router auto" }, { send: "SEM_ERROR Debug why the login retry loops forever." }, { send: "/reasoning-router status" }],
  }, (out, ok) => {
    console.log(`      evidence: auxiliary requests for one invocation ${auxOf(out[1].requests).length}`)
    ok(primaryOf(out[1].requests).length > 0, "primary request still dispatched")
    ok(/api_error/.test(out[2].text), "status records an api_error outcome")
  }),
  sameAsBaseline("Story 0035 SHADOW rejected model: breaker opens, primary unchanged", {
    steps: [{ send: "/reasoning-router auto" }, { send: "SEM_OK Debug why the login retry loops forever." }, { send: "/reasoning-router status" }],
    api: { unavailableModels: [HAIKU] },
    baselineApi: { unavailableModels: [HAIKU] },
  }, (out, ok) => {
    ok(primaryOf(out[1].requests).length > 0, "primary request still dispatched")
    console.log(`      evidence: ${out[2].text.split("\n").filter((line) => /SHADOW/.test(line)).join(" | ")}`)
    ok(/model_unavailable/.test(out[2].text), "status records model_unavailable")
  }),
  sameAsBaseline("Story 0035 SHADOW mode change: no auxiliary request after MANUAL", {
    steps: [
      { send: "/reasoning-router auto" },
      { send: "SEM_OK Debug why the login retry loops forever." },
      { send: "/reasoning-router manual" },
      { send: "SEM_OK Debug why the billing report drifts from the ledger." },
    ],
  }, (out, ok) => {
    ok(auxOf(out[1].requests).length === 1, "one auxiliary request while AUTO")
    ok(auxOf(out[3].requests).length === 0, "no auxiliary request after switching to MANUAL")
  }),
  sameAsBaseline("Story 0041 SHADOW policy skip: a greeting makes no auxiliary request and reaches the primary", {
    // No fake-API marker: the marker text is part of the request and would change the deterministic assessment.
    steps: [{ send: "/reasoning-router auto" }, { send: "Hello!" }, { send: "/reasoning-router status" }],
  }, (out, ok) => {
    ok(auxOf(out[1].requests).length === 0, "no auxiliary request for a policy-skipped greeting")
    ok(primaryOf(out[1].requests).length > 0, "primary request still dispatched")
    ok(/Policy skips \(no call made\): SKIP_GREETING_OR_ACK 1/.test(out[2].text), "status names the policy skip with its finite code")
  }),
]
const SEMANTIC_SLOW_MS_FOR_CHECK = 3500
// Story 0035 SHADOW (Gate 2, fake API only): auxiliary requests carry the assessment prompt; primary
// requests are compared on everything but session metadata and temporary paths.
SCENARIOS.push(...SHADOW_SCENARIOS)

/** Story 0044: the candidate may raise the reasoning demand, and nothing else, when `semanticRouting` is on. */
const ROUTING_OPTIONS = { ...ALL_TARGETS, semanticRouting: true }
const RAISED = "Implement a retry counter for the upload client."
/** The first turn makes the context known; without the candidate the second is Sonnet 5.5 / medium. */
const routingSteps = (marker, mode = "auto") => [
  { send: `/reasoning-router ${mode}` },
  { send: "Hello!" },
  { send: `${marker} ${RAISED}` },
  { send: "/reasoning-router status" },
]
/** Without the model and the effort, which Claude Code also writes in a per-message `output_config`. */
const profileFree = (requests) => requests.map((text) =>
  JSON.stringify(JSON.parse(text), (key, value) => (key === "model" || key === "output_config" ? undefined : value)))
SCENARIOS.push(
  {
    name: "Story 0044 routing on: a higher demand raises the effort; the candidate's security risk does not reach Opus",
    baseline: { name: "Story 0044 (routing off)", options: ALL_TARGETS, steps: routingSteps("SEM_OK") },
    options: ROUTING_OPTIONS,
    steps: routingSteps("SEM_OK"),
    check: (out, ok, baseline) => {
      const before = primaryOf(baseline[2].requests)
      const after = primaryOf(out[2].requests)
      ok(before.length > 0 && before.every((r) => modelOf(r) === SONNET && effortOf(r) === "medium"), `without the option ${profiles(before)}`)
      ok(after.length > 0 && after.every((r) => modelOf(r) === SONNET && effortOf(r) === "high"), `with the option ${profiles(after)}`)
      ok(out.flatMap((step) => auxOf(step.requests)).length === 1, "one auxiliary request for the one selected turn")
      ok(/demand raised by Haiku 5\.5: moderate to high; profile Sonnet 5\.5 \/ medium to Sonnet 5\.5 \/ high/.test(out[3].text), "status shows the values before and after")
      ok(/Semantic routing: on\./.test(out[3].text), "status reports routing on")
      const routed = (outputs) => JSON.stringify(profileFree(primarySerialized(outputs)[2]))
      ok(routed(baseline) === routed(out), "the request differs only in model and effort")
    },
  },
  ...[["SEM_LOWER", "a lower demand", /candidate 1/], ["SEM_MALFORMED", "an invalid answer", /invalid 1/], ["SEM_ERROR", "an HTTP error", /api_error 1/], ["SEM_SLOW", "a missed deadline", /timeout 1/]].map(([marker, label, outcome]) =>
    sameAsBaseline(`Story 0044 routing on: ${label} keeps the deterministic profile`, { steps: routingSteps(marker), options: ROUTING_OPTIONS }, (out, ok) => {
      ok(primaryOf(out[2].requests).every((r) => modelOf(r) === SONNET && effortOf(r) === "medium"), `routed turn ${profiles(primaryOf(out[2].requests))}`)
      ok(outcome.test(out[3].text), `status records the outcome (${outcome.source})`)
      ok(!/demand raised/.test(out[3].text), "status reports no raise")
    })),
  sameAsBaseline("Story 0044 routing on in ADVISOR: the raise is shown and never applied", { steps: routingSteps("SEM_OK", "advisor"), options: ROUTING_OPTIONS }, (out, ok) => {
    ok(/demand raised by Haiku 5\.5: moderate to high/.test(out[3].text), "status shows the raise")
  }),
  sameAsBaseline("Story 0044 routing on in MANUAL: no auxiliary request", { steps: routingSteps("SEM_OK", "manual"), options: ROUTING_OPTIONS }, (out, ok) => {
    ok(out.every((step) => auxOf(step.requests).length === 0), "zero auxiliary requests in MANUAL")
  }),
)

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

  // RR_ONLY narrows the run to scenarios whose name contains it (development aid); a narrowed run never passes.
  const only = process.env.RR_ONLY
  const selected = only ? SCENARIOS.filter((scenario) => scenario.name.includes(only)) : SCENARIOS
  if (only) console.warn(`warning: RR_ONLY=${only}: ${selected.length} of ${SCENARIOS.length} scenarios; this run cannot pass qualification`)
  for (const scenario of selected) {
    const checks = []
    const ok = (condition, label) => checks.push({ passed: Boolean(condition), label })
    try {
      const baseline = scenario.baseline === undefined ? undefined : (await runSession(claude, scenario.baseline)).outputs
      const { outputs } = await runSession(claude, scenario)
      scenario.check(outputs, ok, baseline)
    } catch (error) {
      ok(false, `error: ${error instanceof Error ? error.message : String(error)}`)
    }
    const passed = checks.every((check) => check.passed)
    report.scenarios.push({ name: scenario.name, passed, checks })
    console.log(`${passed ? "PASS" : "FAIL"}  ${scenario.name}`)
    for (const check of checks) if (!check.passed || process.env.VERBOSE) console.log(`      ${check.passed ? "ok " : "NOT"} ${check.label}`)
  }

  report.passed = !only && report.validate && report.modTests.passed && report.scenarios.every((scenario) => scenario.passed)
  mkdirSync(REPORT_DIR, { recursive: true })
  const { output: _output, ...modTestsSummary } = report.modTests
  writeFileSync(join(REPORT_DIR, "report.json"), `${JSON.stringify({ ...report, modTests: modTestsSummary }, null, 2)}\n`)
  console.log(`\n${report.passed ? "QUALIFICATION PASSED" : "QUALIFICATION FAILED"} — Claude Code ${claude.version}; report: dist/claude-desktop-qualification/report.json`)
  console.log("Evidence: engine-level hook chain (mod tests) and options serialized by headless SDK sessions against a local fake API. Not evaluated: the Desktop app's own runtime and rendering, provider behavior, cache effects.")
  process.exitCode = report.passed ? 0 : 1
}

await main()
