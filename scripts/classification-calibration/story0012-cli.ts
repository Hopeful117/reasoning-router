import { createHash } from "node:crypto"
import { readFile, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import {
  evaluateStory0012,
  story0012Inventory,
  validateStory0012PartitionIsolation,
  validateStory0012Corpus,
  type Story0012Partition,
} from "./story0012.ts"

const values = new Map<string, string>()
let invalidArgument = false
for (const argument of process.argv.slice(2)) {
  const match = /^--([a-z-]+)=(.+)$/u.exec(argument)
  if (!match || values.has(match[1]!)) {
    invalidArgument = true
    break
  }
  values.set(match[1]!, match[2]!)
}

const mode = values.get("mode") ?? "validate"
const partition = values.get("partition")
const file = values.get("file")
const output = values.get("output")
const developmentFile = values.get("development-file")
const allowed = new Set(["mode", "partition", "file", "output", "development-file"])
if ([...values.keys()].some((key) => !allowed.has(key))) invalidArgument = true
if (mode !== "validate" && mode !== "baseline" && mode !== "candidate") invalidArgument = true
if (partition !== "development" && partition !== "validation") invalidArgument = true
if (!file || (mode === "validate" ? output !== undefined : !output)) invalidArgument = true
if ((partition === "validation" && !developmentFile)
  || (partition === "development" && developmentFile !== undefined)) invalidArgument = true

if (invalidArgument) {
  console.error([
    "Usage:",
    "  npm run evaluate:classification:story0012 -- --mode=validate --partition=development --file=<corpus.json>",
    "  npm run evaluate:classification:story0012 -- --mode=validate --partition=validation --file=<validation.json> --development-file=<development.json>",
    "  npm run evaluate:classification:story0012 -- --mode=baseline|candidate --partition=development --file=<corpus.json> --output=<new-result.json>",
    "  npm run evaluate:classification:story0012 -- --mode=baseline|candidate --partition=validation --file=<validation.json> --development-file=<development.json> --output=<new-result.json>",
  ].join("\n"))
  process.exitCode = 2
} else {
  try {
    const corpusPath = resolve(file!)
    const rawCorpus = await readFile(corpusPath, "utf8")
    const corpus = validateStory0012Corpus(
      JSON.parse(rawCorpus) as unknown,
      partition as Story0012Partition,
    )
    if (developmentFile) {
      const developmentText = await readFile(resolve(developmentFile), "utf8")
      const developmentCorpus = validateStory0012Corpus(
        JSON.parse(developmentText) as unknown,
        "development",
      )
      validateStory0012PartitionIsolation(developmentCorpus, corpus)
    }
    if (mode === "validate") {
      process.stdout.write(`${JSON.stringify({
        status: "valid",
        benchmark: corpus.benchmark,
        schemaVersion: corpus.schemaVersion,
        ...(developmentFile ? { familyIsolationAgainstDevelopment: "verified" } : {}),
        ...story0012Inventory(corpus),
      }, null, 2)}\n`)
    } else {
      // The Story 0012 path classifies once and derives both per-record and aggregate
      // metrics from the same prediction. The frozen V1.2 evaluator is not invoked.
      const evaluation = await evaluateStory0012(corpus)
      const classifierSource = await readFile(resolve("src/core/classification.ts"))
      const corpusDigest = createHash("sha256").update(rawCorpus).digest("hex")
      const classifierDigest = createHash("sha256").update(classifierSource).digest("hex")
      const adapterSource = await readFile(resolve("scripts/classification-calibration/story0012.ts"))
      const result = {
        evaluationMode: mode,
        benchmark: corpus.benchmark,
        schemaVersion: corpus.schemaVersion,
        partition: corpus.partition,
        evaluatedExamples: evaluation.evaluatedExamples,
        corpusSha256: corpusDigest,
        classifierSha256: classifierDigest,
        story0012EvaluationSha256: createHash("sha256").update(adapterSource).digest("hex"),
        aggregate: evaluation.aggregate,
        byLanguage: evaluation.byLanguage,
        byCategory: evaluation.byCategory,
        records: evaluation.records,
      }
      await writeFile(resolve(output!), `${JSON.stringify(result, null, 2)}\n`, { flag: "wx" })
      process.stdout.write(`Wrote Story 0012 ${mode} aggregate to ${resolve(output!)}\n`)
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Story 0012 corpus operation failed")
    process.exitCode = 1
  }
}
