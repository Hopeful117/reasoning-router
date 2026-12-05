import { createHash } from "node:crypto"
import { execFileSync } from "node:child_process"
import { readFile, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"
import {
  evaluateStory0012,
  story0012Inventory,
  validateStory0012Corpus,
} from "./story0012.ts"
import {
  compareStory0012Results,
  toStory0012BenchmarkResult,
  type Story0012BenchmarkResult,
} from "./story0012-comparison.ts"

const CORPUS_PATH = "data/classification-calibration/story0012/regression-corpus-v1.json"
const BASELINE_PATH = "data/classification-calibration/story0012/regression-baseline-v1.json"
const CORPUS_VERSION = "v1"
const EXPECTED_REFERENCES = {
  TRIVIAL: 2,
  SIMPLE: 3,
  STANDARD: 2,
  COMPLEX: 4,
  ADVANCED: 4,
  EXPERT: 2,
  uncertain: 3,
} as const

function sha256(value: string | Buffer): string {
  return createHash("sha256").update(value).digest("hex")
}

function evaluatorHash(sources: ReadonlyArray<[string, Buffer]>): string {
  const hash = createHash("sha256")
  for (const [name, source] of sources) {
    hash.update(name).update("\0").update(source).update("\0")
  }
  return hash.digest("hex")
}

export async function writeReferenceBaselineOnce(
  path: string,
  result: Story0012BenchmarkResult,
): Promise<void> {
  await writeFile(path, `${JSON.stringify(result, null, 2)}\n`, { flag: "wx" })
}

async function loadEvaluationContext() {
  const corpusPath = resolve(CORPUS_PATH)
  const rawCorpus = await readFile(corpusPath, "utf8")
  const corpus = validateStory0012Corpus(JSON.parse(rawCorpus) as unknown, "development")
  const inventory = story0012Inventory(corpus)
  if (inventory.records !== 20 || JSON.stringify(inventory.references) !== JSON.stringify(EXPECTED_REFERENCES)) {
    throw new Error("Story 0012 regression corpus inventory does not match the approved 20-example inventory")
  }
  if (inventory.sources["real-sanitized-owner-provided"] !== 2
    || inventory.sources["synthetic-owner-approved"] !== 18) {
    throw new Error("Story 0012 regression corpus source inventory does not match the approved provenance counts")
  }

  const classifierSource = await readFile(resolve("src/core/classification.ts"))
  const evaluatorFiles = [
    "scripts/classification-calibration/story0012.ts",
    "scripts/classification-calibration/story0012-comparison.ts",
    "scripts/classification-calibration/story0012-benchmark.ts",
  ] as const
  const evaluatorSources = await Promise.all(evaluatorFiles.map(async (path) =>
    [path, await readFile(resolve(path))] as [string, Buffer]))
  const classifierRevision = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim()
  const evaluation = await evaluateStory0012(corpus)

  const result = toStory0012BenchmarkResult(evaluation, {
    benchmark: corpus.benchmark,
    schemaVersion: corpus.schemaVersion,
    corpusVersion: CORPUS_VERSION,
    corpusSha256: sha256(rawCorpus),
    classifierRevision,
    classifierSha256: sha256(classifierSource),
    evaluatorSha256: evaluatorHash(evaluatorSources),
  }, "benchmark")
  return { result, inventory }
}

export async function runStory0012Benchmark(writeBaseline = false): Promise<Record<string, unknown>> {
  const { result, inventory } = await loadEvaluationContext()
  if (writeBaseline) {
    if (result.evaluationMode !== "benchmark") throw new Error("Refusing to write a non-benchmark result as baseline")
    await writeReferenceBaselineOnce(resolve(BASELINE_PATH), {
      ...result,
      evaluationMode: "baseline",
    })
    return {
      benchmarkExecution: "SUCCESS",
      baselineWritten: true,
      corpusVersion: result.corpusVersion,
      corpusSha256: result.corpusSha256,
      classifierRevision: result.classifierRevision,
      classifierSha256: result.classifierSha256,
      evaluatorSha256: result.evaluatorSha256,
      inventory,
      actionableCoverage: result.actionableCoverage,
      aggregate: result.aggregate,
    }
  }

  const baseline = JSON.parse(await readFile(resolve(BASELINE_PATH), "utf8")) as Story0012BenchmarkResult
  const comparison = compareStory0012Results(baseline, result)
  return {
    benchmarkExecution: comparison.execution.status,
    corpusVersion: result.corpusVersion,
    corpusSha256: result.corpusSha256,
    classifierRevision: result.classifierRevision,
    classifierSha256: result.classifierSha256,
    evaluatorSha256: result.evaluatorSha256,
    inventory,
    actionableCoverage: result.actionableCoverage,
    aggregate: result.aggregate,
    safetyGuardrails: comparison.safetyGuardrails,
    improvementTargets: comparison.improvementTargets,
    metricChanges: comparison.metricChanges,
    actionableCoverageChange: comparison.actionableCoverageChange,
    summaryCountChanges: comparison.summaryCountChanges,
    ordinalErrorChange: comparison.ordinalErrorChange,
    confusionMatrixChanges: comparison.confusionMatrixChanges,
    perRecordChanges: comparison.perRecordChanges,
    regressions: comparison.regressions,
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  if (args.some((arg) => arg !== "--write-baseline") || args.length > 1) {
    throw new Error("Usage: npm run benchmark [-- --write-baseline]")
  }
  const report = await runStory0012Benchmark(args.includes("--write-baseline"))
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`)
  if ("safetyGuardrails" in report && report.safetyGuardrails === "FAIL") {
    process.exitCode = 1
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    await main()
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Story 0012 benchmark failed")
    process.exitCode = 1
  }
}
