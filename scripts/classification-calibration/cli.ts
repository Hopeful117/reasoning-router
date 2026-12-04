import { writeFile, readFile } from "node:fs/promises"
import { resolve } from "node:path"
import {
  artifactHashes,
  evaluateCandidateFile,
  evaluateFile,
  thresholdResults,
  type Partition,
} from "./evaluator.ts"

const args = process.argv.slice(2)
const values = new Map<string, string>()
let invalidArgument = false
for (const arg of args) {
  const match = /^--([a-z-]+)=(.+)$/u.exec(arg)
  if (!match || values.has(match[1]!)) {
    invalidArgument = true
    break
  }
  values.set(match[1]!, match[2]!)
}

const allowed = new Set(["mode", "partition", "file", "approval-file", "freeze-file", "output", "compare-file"])
if ([...values.keys()].some((key) => !allowed.has(key))) invalidArgument = true

const mode = values.get("mode") ?? "baseline"
const partition = values.get("partition")
const file = values.get("file")
const approvalFile = values.get("approval-file")
const freezeFile = values.get("freeze-file")
const outputFile = values.get("output")
const compareFile = values.get("compare-file")
const commonMissing = !partition || !file || !approvalFile || !freezeFile
const modeArgumentsInvalid = mode === "candidate"
  ? partition !== "calibration" || !outputFile
  : mode !== "baseline" || outputFile !== undefined || compareFile !== undefined

if (invalidArgument || commonMissing || modeArgumentsInvalid
  || (partition !== "calibration" && partition !== "held-out")) {
  console.error([
    "Usage:",
    "  npm run evaluate:classification -- --partition=calibration|held-out --file=<corpus> --approval-file=<owner-decision> --freeze-file=<freeze>",
    "  npm run evaluate:classification -- --mode=candidate --partition=calibration --file=<corpus> --approval-file=<owner-decision> --freeze-file=<freeze> --output=<new-result.json> [--compare-file=<prior-candidate.json>]",
  ].join("\n"))
  process.exitCode = 2
} else {
  try {
    if (mode === "candidate") {
      // Rejected above before any corpus read or classifier call.
      const candidate = await evaluateCandidateFile(file!, approvalFile!, freezeFile!)
      const hashes = await artifactHashes(file!, approvalFile!)
      const result = {
        evaluationMode: "candidate",
        benchmarkIdentity: candidate.benchmarkIdentity,
        partition: candidate.evaluation.partition,
        evaluatedExamples: candidate.evaluation.evaluatedExamples,
        baselineRevisions: candidate.baselineRevisions,
        candidateRevisions: candidate.candidateRevisions,
        benchmarkHashes: {
          corpus: hashes.corpus,
          partitionMembership: hashes.partitionMembership,
          referenceAnnotations: hashes.referenceAnnotations,
          reviewDispositions: hashes.reviewDispositions,
          reviewDecisions: hashes.reviewDecisions,
          metricDefinitionsAndThresholds: hashes.metricDefinitionsAndThresholds,
        },
        aggregate: candidate.evaluation.aggregate,
        byLanguage: candidate.evaluation.byLanguage,
        byCategory: candidate.evaluation.byCategory,
      }

      const baselinePath = resolve("data/classification-calibration/v1/calibration-evaluation-v1.2.json")
      const baseline = JSON.parse(await readFile(baselinePath, "utf8")) as {
        partition: Partition
        aggregate: typeof candidate.evaluation.aggregate
      }
      if (baseline.partition !== "calibration") throw new Error("Historical calibration baseline is invalid")
      result["comparisonToBaseline" as keyof typeof result] = {
        acceptableRangeAgreement: {
          baseline: baseline.aggregate.acceptableRange,
          candidate: candidate.evaluation.aggregate.acceptableRange,
        },
        exactLevelAgreement: {
          baseline: baseline.aggregate.exactLevel,
          candidate: candidate.evaluation.aggregate.exactLevel,
        },
        actionableCoverage: {
          baseline: baseline.aggregate.selectiveExactLevel.denominator,
          candidate: candidate.evaluation.aggregate.selectiveExactLevel.denominator,
          denominator: candidate.evaluation.aggregate.actionable,
        },
        severeUnderclassification: {
          baseline: baseline.aggregate.severeUnderclassification,
          candidate: candidate.evaluation.aggregate.severeUnderclassification,
        },
        unexpectedAbstention: {
          baseline: baseline.aggregate.unexpectedAbstention,
          candidate: candidate.evaluation.aggregate.unexpectedAbstention,
        },
        incorrectActionableAmbiguous: {
          baseline: baseline.aggregate.incorrectActionableAmbiguous,
          candidate: candidate.evaluation.aggregate.incorrectActionableAmbiguous,
        },
        overclassification: {
          baseline: baseline.aggregate.overclassification,
          candidate: candidate.evaluation.aggregate.overclassification,
        },
        ordinalError: {
          baseline: baseline.aggregate.ordinalError,
          candidate: candidate.evaluation.aggregate.ordinalError,
        },
      }

      if (compareFile) {
        const previous = JSON.parse(await readFile(resolve(compareFile), "utf8")) as {
          evaluationMode: string
          benchmarkIdentity: string
          partition: Partition
          aggregate: typeof candidate.evaluation.aggregate
        }
        if (previous.evaluationMode !== "candidate"
          || previous.partition !== "calibration"
          || previous.benchmarkIdentity !== candidate.benchmarkIdentity) {
          throw new Error("Previous candidate result must use the same calibration benchmark identity")
        }
        result["comparisonToPreviousIncrement" as keyof typeof result] = {
          source: resolve(compareFile),
          acceptableRangeAgreement: {
            previous: previous.aggregate.acceptableRange,
            candidate: candidate.evaluation.aggregate.acceptableRange,
          },
          exactLevelAgreement: {
            previous: previous.aggregate.exactLevel,
            candidate: candidate.evaluation.aggregate.exactLevel,
          },
          actionableCoverage: {
            previous: previous.aggregate.selectiveExactLevel.denominator,
            candidate: candidate.evaluation.aggregate.selectiveExactLevel.denominator,
            denominator: candidate.evaluation.aggregate.actionable,
          },
          severeUnderclassification: {
            previous: previous.aggregate.severeUnderclassification,
            candidate: candidate.evaluation.aggregate.severeUnderclassification,
          },
          unexpectedAbstention: {
            previous: previous.aggregate.unexpectedAbstention,
            candidate: candidate.evaluation.aggregate.unexpectedAbstention,
          },
          incorrectActionableAmbiguous: {
            previous: previous.aggregate.incorrectActionableAmbiguous,
            candidate: candidate.evaluation.aggregate.incorrectActionableAmbiguous,
          },
          overclassification: {
            previous: previous.aggregate.overclassification,
            candidate: candidate.evaluation.aggregate.overclassification,
          },
          ordinalError: {
            previous: previous.aggregate.ordinalError,
            candidate: candidate.evaluation.aggregate.ordinalError,
          },
        }
      }

      // Exclusive creation makes every candidate artifact append-only; an
      // existing baseline or earlier increment result can never be replaced.
      await writeFile(resolve(outputFile!), `${JSON.stringify(result, null, 2)}\n`, { flag: "wx" })
      process.stdout.write(`Wrote calibration candidate evaluation to ${resolve(outputFile!)}\n`)
    } else {
      const evaluation = await evaluateFile(
        file!,
        partition as Partition,
        approvalFile!,
        freezeFile!,
        "baseline",
      )
      const hashes = await artifactHashes(file!, approvalFile!)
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
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Evaluation failed")
    process.exitCode = 1
  }
}
