import { artifactHashes, evaluateFile, thresholdResults, type Partition } from "./evaluator.ts"

const args = process.argv.slice(2)
const partitionArg = args.find((arg) => arg.startsWith("--partition="))
const fileArg = args.find((arg) => arg.startsWith("--file="))
const approvalArg = args.find((arg) => arg.startsWith("--approval-file="))
const freezeArg = args.find((arg) => arg.startsWith("--freeze-file="))
if (args.length !== 4 || !partitionArg || !fileArg || !approvalArg || !freezeArg) {
  console.error("Usage: npm run evaluate:classification -- --partition=calibration|held-out --file=<frozen-v1.2-reference-json-array> --approval-file=<owner-decision-json> --freeze-file=<frozen-hash-manifest>")
  process.exitCode = 2
} else {
  const partition = partitionArg.slice("--partition=".length)
  if (partition !== "calibration" && partition !== "held-out") {
    console.error("Invalid partition; explicitly choose calibration or held-out.")
    process.exitCode = 2
  } else {
    try {
        const approvalFile = approvalArg.slice("--approval-file=".length)
        const evaluation = await evaluateFile(
          fileArg.slice("--file=".length),
          partition as Partition,
          approvalFile,
          freezeArg.slice("--freeze-file=".length),
        )
        const hashes = await artifactHashes(fileArg.slice("--file=".length), approvalFile)
      const result = {
        partition: evaluation.partition,
        artifactHashes: hashes,
        evaluatedExamples: evaluation.evaluatedExamples,
        aggregate: evaluation.aggregate,
        byLanguage: evaluation.byLanguage,
        byCategory: evaluation.byCategory,
        thresholds: partition === "held-out" ? thresholdResults(evaluation) : null,
        severeUnderExampleIds: evaluation.aggregate.severeUnderIds,
        ambiguousActionableExampleIds: evaluation.aggregate.ambiguousActionableIds,
      }
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`)
      if (partition === "held-out" && Object.values(result.thresholds ?? {}).some((metric) => metric.pass !== true)) {
        process.exitCode = 1
      }
    } catch (error) {
      console.error(error instanceof Error ? error.message : "Evaluation failed")
      process.exitCode = 1
    }
  }
}
