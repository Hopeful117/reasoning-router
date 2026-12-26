/**
 * Campaign transport (Stories 0043 and 0044): one short Claude Code process per case, running one plugin command that
 * makes one `$.model.complete` call. Claude Code performs its own sign-in; no credential is read here.
 */
import { spawn, spawnSync } from "node:child_process"
import { mkdtempSync, rmSync } from "node:fs"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { homedir, tmpdir } from "node:os"
import { join } from "node:path"
import type { CompleteArgs } from "../../src/adapters/claude-desktop/semantic-shadow.ts"

const PLUGIN = join(import.meta.dirname, "claude-plugin")
const COMMAND = "story-0043-stage-b"
const CLAUDE = process.env.CLAUDE_BIN ?? "claude"
/** Startup and shutdown allowance on top of the completion's own deadline. */
const PROCESS_MARGIN_MS = 20_000

/** `turns` above zero means Claude Code ran a main-loop turn; `result` is undefined when the plugin gave none. */
export type HostReply = { result: unknown; turns: number; keySource: string | undefined }
export type Complete = (args: CompleteArgs) => Promise<HostReply>

export function claudeVersion(): string {
  const probe = spawnSync(CLAUDE, ["--version"], { encoding: "utf8", timeout: 30_000 })
  if (probe.status !== 0) throw new Error("Claude Code not found: set CLAUDE_BIN or put `claude` on PATH")
  return probe.stdout.trim()
}

/**
 * A sign-in kept apart from `~/.claude`. In Stage B, `claude auth status` reported a token from the user's
 * settings that the campaign ignores, and the first attempt failed (Story 0043 §18.1).
 */
export const LOGIN_DIRECTORY = join(homedir(), ".reasoning-router", "claude-login")

/** The owner's own sign-in, without any variable that could select a key, another endpoint or a cloud provider. */
export function signedInEnvironment(source: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const kept = Object.entries(source).filter(([name]) => !/^(ANTHROPIC_|AWS_BEARER_TOKEN|CLAUDE_CODE_(OAUTH|USE|SKIP|MAX|EXTRA)_)/.test(name))
  return { ...Object.fromEntries(kept), CLAUDE_CONFIG_DIR: LOGIN_DIRECTORY }
}

/**
 * Requires a claude.ai sign-in, without any request. Returns no account identity: `auth status` also
 * reports an e-mail address, which must not be printed or stored.
 */
export function assertSubscriptionSignIn(status: string = authStatus()): string {
  let parsed: { loggedIn?: unknown; authMethod?: unknown; apiProvider?: unknown }
  try { parsed = JSON.parse(status) } catch { throw new Error("`claude auth status` returned no readable answer") }
  const { loggedIn, authMethod, apiProvider } = parsed
  if (loggedIn !== true || apiProvider !== "firstParty" || authMethod !== "claude.ai") {
    throw new Error("Claude Code is not signed in with a claude.ai account: run `CLAUDE_CONFIG_DIR=~/.reasoning-router/claude-login claude auth login`")
  }
  return authMethod
}

function authStatus(): string {
  return spawnSync(CLAUDE, ["auth", "status"], { encoding: "utf8", env: signedInEnvironment(), timeout: 30_000 }).stdout ?? ""
}

function fakeEnvironment(url: string, home: string): NodeJS.ProcessEnv {
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(url)) throw new Error(`refusing ${url}: a fake must listen on 127.0.0.1`)
  return {
    PATH: process.env.PATH, HOME: home, CLAUDE_CONFIG_DIR: join(home, ".claude"),
    ANTHROPIC_BASE_URL: url, ANTHROPIC_API_KEY: "sk-ant-test-local-fake-key",
  }
}

type StreamEvent = { type?: unknown; subtype?: unknown; apiKeySource?: unknown; num_turns?: unknown; result?: unknown }

/** Reads the stream-json output of one process. */
export function parseOutput(output: string): HostReply {
  const events = output.split("\n").flatMap((line): StreamEvent[] => {
    try { return [JSON.parse(line) as StreamEvent] } catch { return [] }
  })
  const init = events.find((event) => event.type === "system" && event.subtype === "init")
  const end = events.filter((event) => event.type === "result").at(-1)
  const encoded = typeof end?.result === "string" ? /STAGE_B_RESULT:([^:]*):END/.exec(end.result)?.[1] : undefined
  let result: unknown
  try { result = encoded === undefined ? undefined : JSON.parse(decodeURIComponent(encoded)) } catch { result = undefined }
  return {
    result,
    turns: typeof end?.num_turns === "number" ? end.num_turns : 0,
    keySource: typeof init?.apiKeySource === "string" ? init.apiKeySource : undefined,
  }
}

/** Runs against the signed-in account, or against a loopback fake with an isolated home when `fakeUrl` is set. */
export function claudeComplete(fakeUrl?: string): Complete {
  return async (args) => {
    const home = mkdtempSync(join(tmpdir(), "rr-stage-b-"))
    try {
      const child = spawn(CLAUDE, [
        "-p", `/${COMMAND} ${encodeURIComponent(JSON.stringify(args))}`,
        "--output-format", "stream-json", "--verbose", "--model", args.model,
        "--plugin-dir", PLUGIN, "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--no-session-persistence",
      ], {
        cwd: home,
        env: {
          ...(fakeUrl === undefined ? signedInEnvironment() : fakeEnvironment(fakeUrl, home)),
          DISABLE_AUTOUPDATER: "1", DISABLE_TELEMETRY: "1", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
        },
        stdio: ["ignore", "pipe", "ignore"],
        timeout: args.timeoutMs + PROCESS_MARGIN_MS,
        killSignal: "SIGKILL",
      })
      let output = ""
      child.stdout.setEncoding("utf8")
      child.stdout.on("data", (chunk) => { output += chunk })
      await new Promise<void>((done) => { child.on("close", () => done()); child.on("error", () => done()) })
      return parseOutput(output)
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  }
}

/**
 * Checks this Claude Code installation against a throwaway loopback server before any real call: the
 * plugin must load, send exactly the expected request, and start no main-loop turn. When a plugin does
 * not load, Claude Code treats its command as an ordinary prompt and would spend primary requests.
 */
export async function preflight(args: CompleteArgs, serializedMaxTokens: number): Promise<void> {
  const bodies: Record<string, unknown>[] = []
  const server = createServer((req, res) => {
    let raw = ""
    req.on("data", (chunk) => { raw += chunk })
    req.on("end", () => {
      if (req.method === "POST") bodies.push(JSON.parse(raw || "{}"))
      res.writeHead(200, { "content-type": "application/json" })
      res.end(JSON.stringify({
        id: "msg_preflight", type: "message", role: "assistant", model: args.model, stop_reason: "end_turn", stop_sequence: null,
        content: [{ type: "text", text: "preflight" }],
        usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
      }))
    })
  })
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done))
  try {
    const { result, turns } = await claudeComplete(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)(args)
    const body = bodies[0]
    const expected = bodies.length === 1 && turns === 0 && (result as { text?: unknown } | undefined)?.text === "preflight"
      && body?.model === args.model && body.max_tokens === serializedMaxTokens && body.thinking === undefined
      && (body.output_config as { effort?: unknown } | undefined)?.effort === args.effort
      && JSON.stringify(body.messages) === JSON.stringify([{ role: "user", content: args.prompt }])
    if (!expected) throw new Error(`preflight failed: this Claude Code sent ${bodies.length} request(s) of an unexpected shape to the local check`)
  } finally {
    server.close()
    server.closeAllConnections()
  }
}
