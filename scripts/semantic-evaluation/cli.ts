/**
 * Story 0043 Stage B command line.
 *
 *   check  --cases <file>                                          no network: hash, plan and limits
 *   run    --cases <file> --fake-url http://127.0.0.1:<port> --out <dir> [--resume]
 *   run    --cases <file> --live [--resume]                        refused until authorized
 *   replay --cases <file> (--out <dir> | --live)                   no network: scores recorded candidates
 *
 * A live run reads its key from RR_STAGE_B_API_KEY only, so an ambient ANTHROPIC_API_KEY is never spent.
 */
import { parseArgs } from "node:util"
import {
  buildRequestBody, DATASET_SHA256, LIMITS, LIVE_AUTHORIZATION, LIVE_DIRECTORY, LIVE_ORIGIN, loadCases, readCandidates, runCampaign, selectCases,
} from "./stage-b.ts"
import { replay } from "./replay.ts"

const FAKE_KEY = "sk-ant-test-local-fake-key"
const print = (value: unknown) => console.log(JSON.stringify(value, null, 2))

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      cases: { type: "string" }, out: { type: "string" }, "fake-url": { type: "string" },
      live: { type: "boolean", default: false }, resume: { type: "boolean", default: false },
    },
  })
  const command = positionals[0]
  if (values.cases === undefined) throw new Error("--cases <file> is required")
  if (values.live && (values.out !== undefined || values["fake-url"] !== undefined)) throw new Error("--live accepts neither --out nor --fake-url")
  const cases = selectCases(loadCases(values.cases))

  if (command === "check") {
    const characters = cases.map((c) => buildRequestBody(c.request).messages[0]!.content.length)
    return print({
      dataset: DATASET_SHA256,
      requests: cases.length,
      cases: cases.map((c) => c.id),
      promptCharacters: { largest: Math.max(...characters), total: characters.reduce((sum, n) => sum + n, 0) },
      request: { ...buildRequestBody(""), messages: "one user message: the production prompt" },
      limits: LIMITS,
      liveAuthorization: LIVE_AUTHORIZATION,
    })
  }

  const directory = values.live ? LIVE_DIRECTORY : values.out
  if (directory === undefined) throw new Error("--out <dir> is required")
  if (command === "replay") return print(replay(cases, readCandidates(directory)))
  if (command !== "run") throw new Error("expected a command: check, run or replay")

  const origin = values.live ? LIVE_ORIGIN : values["fake-url"]
  if (origin === undefined) throw new Error("--fake-url or --live is required")
  if (!values.live && origin === LIVE_ORIGIN) throw new Error("the live origin requires --live")
  const workspaceId = process.env.RR_STAGE_B_WORKSPACE_ID
  const summary = await runCampaign({
    cases,
    datasetSha256: DATASET_SHA256,
    origin,
    apiKey: values.live ? process.env.RR_STAGE_B_API_KEY ?? "" : FAKE_KEY,
    ...(values.live && workspaceId !== undefined ? { workspaceId } : {}),
    directory,
    resume: values.resume,
  })
  print(summary)
  if (summary.stopped !== null) process.exitCode = 2
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
