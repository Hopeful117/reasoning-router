/**
 * Command line of the live candidate campaigns (Stories 0043, 0044 and 0045). The dataset is recognised by its hash.
 *
 *   check     --cases <file>                                       plan and limits; no process, no network
 *   preflight                                                      installed Claude Code and sign-in; no provider request
 *   run       --cases <file> --fake-url http://127.0.0.1:<port> --out <dir> [--resume]
 *   run       --cases <file> --live [--resume]                     signed-in account; refused until authorized
 *   replay    --cases <file> (--out <dir> | --live)                scores recorded candidates; no network
 *   rules     [--cases <file> (--out <dir> | --live)]              Story 0045: compares risk rules; synthetic cases by default
 */
import { parseArgs } from "node:util"
import { assertSubscriptionSignIn, claudeComplete, claudeVersion, preflight } from "./claude-host.ts"
import { scoreDemandRouting } from "./demand-routing.ts"
import { replay } from "./replay.ts"
import { parseSemanticCandidate } from "../../src/core/semantic-assessment.ts"
import { compareRiskRules, loadSyntheticCases } from "./risk-rules.ts"
import {
  assertLiveAuthorized, completeArgs, LIMITS, LIVE_AUTHORIZATION, loadCases, MAX_TOKENS, readCandidates, runCampaign,
} from "./stage-b.ts"

const print = (value: unknown) => console.log(JSON.stringify(value, null, 2))
const checkInstallation = () => preflight(completeArgs("Preflight « é » 100% <ok>."), MAX_TOKENS)

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      cases: { type: "string" }, out: { type: "string" }, "fake-url": { type: "string" },
      live: { type: "boolean", default: false }, resume: { type: "boolean", default: false },
    },
  })
  const command = positionals[0]
  if (command === "preflight") {
    await checkInstallation()
    return print({ claudeVersion: claudeVersion(), preflight: "passed", signIn: assertSubscriptionSignIn() })
  }
  if (command === "rules" && values.cases === undefined) return print(compareRiskRules(loadSyntheticCases()))
  if (values.cases === undefined) throw new Error("--cases <file> is required")
  if (values.live && (values.out !== undefined || values["fake-url"] !== undefined)) throw new Error("--live accepts neither --out nor --fake-url")
  const { datasetSha256, dataset, cases } = loadCases(values.cases)

  if (command === "check") {
    return print({
      story: dataset.story,
      dataset: datasetSha256,
      calls: cases.length,
      cases: cases.map((c) => c.id),
      call: { ...completeArgs(""), prompt: "the production prompt" },
      serializedMaxTokens: MAX_TOKENS,
      limits: LIMITS,
      liveAuthorization: LIVE_AUTHORIZATION,
    })
  }

  const limits = { ...LIMITS, maxCalls: Math.min(LIMITS.maxCalls, cases.length) }

  const directory = values.live ? dataset.directory : values.out
  if (directory === undefined) throw new Error("--out <dir> is required")
  if (command === "replay") {
    const candidates = readCandidates(directory)
    return print({ ...replay(cases, candidates), demandRouting: scoreDemandRouting(cases, candidates) })
  }
  if (command === "rules") {
    const candidates = readCandidates(directory)
    return print(compareRiskRules(cases.flatMap((c) => {
      const parsed = parseSemanticCandidate(candidates.get(c.id))
      const { risks_required: required, risks_allowed: allowed } = c.label
      return parsed.ok && required !== null && allowed !== null ? [{ ...c, required, allowed, candidate: parsed.value }] : []
    })))
  }
  if (command !== "run") throw new Error("expected a command: check, preflight, run, replay or rules")

  const fakeUrl = values["fake-url"]
  if (values.live) {
    assertLiveAuthorized(datasetSha256, limits.maxCalls)
    assertSubscriptionSignIn()
  } else if (fakeUrl === undefined) throw new Error("--fake-url or --live is required")
  await checkInstallation()
  const summary = await runCampaign({
    cases,
    datasetSha256,
    target: values.live ? "live" : "fake",
    claudeVersion: claudeVersion(),
    complete: claudeComplete(fakeUrl),
    directory,
    limits,
    resume: values.resume,
  })
  print(summary)
  if (summary.stopped !== null) process.exitCode = 2
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
