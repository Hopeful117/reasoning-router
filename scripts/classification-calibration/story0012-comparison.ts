import type {
  Story0012Count,
  Story0012Evaluation,
  Story0012GroupMetrics,
  Story0012PerRecordResult,
} from "./story0012.ts"

export type Story0012BenchmarkResult = {
  evaluationMode: "baseline" | "benchmark"
  benchmark: string
  schemaVersion: string
  partition: "development"
  evaluatedExamples: number
  corpusVersion: string
  corpusSha256: string
  classifierRevision: string
  classifierSha256: string
  evaluatorSha256: string
  actionableCoverage: Story0012Count
  aggregate: Story0012GroupMetrics
  byLanguage: Record<string, Story0012GroupMetrics>
  byCategory: Record<string, Story0012GroupMetrics>
  records: Story0012PerRecordResult[]
}

export type Story0012Comparison = {
  execution: {
    status: "SUCCESS"
    corpusIdentityMatch: true
    recordIdentityMatch: true
  }
  metricChanges: Record<string, {
    baseline: Story0012Count
    current: Story0012Count
    rateDelta: number | null
  }>
  actionableCoverageChange: {
    baseline: Story0012Count
    current: Story0012Count
    rateDelta: number | null
  }
  summaryCountChanges: Record<"examples" | "actionable" | "goldUncertain" | "predictedUncertain", number>
  ordinalErrorChange: {
    baseline: Story0012GroupMetrics["ordinalError"]
    current: Story0012GroupMetrics["ordinalError"]
    meanDelta: number | null
  }
  confusionMatrixChanges: Record<string, Record<string, number>>
  perRecordChanges: Array<{
    exampleId: string
    from: Story0012PerRecordResult["prediction"]
    to: Story0012PerRecordResult["prediction"]
  }>
  regressions: {
    newSevereUnderclassificationIds: string[]
    safetyFloorViolationIds: string[]
    newFalseActionableIds: string[]
    correctAbstentionToActionableIds: string[]
    overclassificationRateIncreased: boolean
  }
  safetyGuardrails: "PASS" | "FAIL" | "INDETERMINATE"
  improvementTargets: {
    acceptableRange: {
      status: "PASS" | "FAIL" | "UNDEFINED"
      rateDelta: number | null
      requiredDelta: 0.1
    }
    unexpectedAbstentionReduction: {
      status: "PASS" | "FAIL" | "UNDEFINED"
      relativeReduction: number | null
      requiredReduction: 0.25
    }
    overall: "PASS" | "FAIL" | "UNDEFINED"
  }
}

const COUNT_METRICS = [
  "classificationCoverage",
  "abstentionRate",
  "exactLevel",
  "selectiveExactLevel",
  "acceptableRange",
  "underclassification",
  "overclassification",
  "severeUnderclassification",
  "safetyFloorViolations",
  "uncertainRecall",
  "unexpectedAbstention",
  "incorrectActionableAmbiguous",
] as const satisfies readonly (keyof Story0012GroupMetrics)[]

function subtract(current: readonly string[], previous: readonly string[]): string[] {
  const previousSet = new Set(previous)
  return current.filter((value) => !previousSet.has(value)).sort()
}

function predictionEqual(
  left: Story0012PerRecordResult["prediction"],
  right: Story0012PerRecordResult["prediction"],
): boolean {
  return left.status === right.status && left.level === right.level
}

export function compareStory0012Results(
  baseline: Story0012BenchmarkResult,
  current: Story0012BenchmarkResult,
): Story0012Comparison {
  if (baseline.benchmark !== current.benchmark
    || baseline.schemaVersion !== current.schemaVersion
    || baseline.partition !== "development"
    || current.partition !== "development"
    || baseline.corpusVersion !== current.corpusVersion
    || baseline.corpusSha256 !== current.corpusSha256) {
    throw new Error("Story 0012 comparison requires identical benchmark, schema, partition, corpus version, and corpus hash")
  }
  if (baseline.evaluatorSha256 !== current.evaluatorSha256) {
    throw new Error("Story 0012 evaluator identity differs from the immutable baseline")
  }
  if (baseline.records.length !== current.records.length
    || baseline.evaluatedExamples !== current.evaluatedExamples
    || baseline.records.some((record, index) =>
      record.exampleId !== current.records[index]?.exampleId)) {
    throw new Error("Story 0012 comparison requires the same stable record IDs in the same order")
  }

  const metricChanges = Object.fromEntries(COUNT_METRICS.map((metric) => {
    const before = baseline.aggregate[metric] as Story0012Count
    const after = current.aggregate[metric] as Story0012Count
    return [metric, {
      baseline: before,
      current: after,
      rateDelta: before.rate === null || after.rate === null ? null : after.rate - before.rate,
    }]
  }))
  const actionableCoverageChange = {
    baseline: baseline.actionableCoverage,
    current: current.actionableCoverage,
    rateDelta: baseline.actionableCoverage.rate === null || current.actionableCoverage.rate === null
      ? null
      : current.actionableCoverage.rate - baseline.actionableCoverage.rate,
  }
  const ordinalErrorChange = {
    baseline: baseline.aggregate.ordinalError,
    current: current.aggregate.ordinalError,
    meanDelta: baseline.aggregate.ordinalError.mean === null || current.aggregate.ordinalError.mean === null
      ? null
      : current.aggregate.ordinalError.mean - baseline.aggregate.ordinalError.mean,
  }
  const summaryCountChanges = {
    examples: current.aggregate.examples - baseline.aggregate.examples,
    actionable: current.aggregate.actionable - baseline.aggregate.actionable,
    goldUncertain: current.aggregate.goldUncertain - baseline.aggregate.goldUncertain,
    predictedUncertain: current.aggregate.predictedUncertain - baseline.aggregate.predictedUncertain,
  }
  const confusionMatrixChanges = Object.fromEntries(
    Object.keys(baseline.aggregate.confusionMatrix).map((gold) => [
      gold,
      Object.fromEntries(Object.keys(baseline.aggregate.confusionMatrix[gold]!).map((predicted) => [
        predicted,
        (current.aggregate.confusionMatrix[gold]?.[predicted] ?? 0)
          - (baseline.aggregate.confusionMatrix[gold]?.[predicted] ?? 0),
      ])),
    ]),
  )

  const baselineSevere = baseline.aggregate.severeUnderIds
  const currentSevere = current.aggregate.severeUnderIds
  const newSevereUnderclassificationIds = subtract(currentSevere, baselineSevere)
  const safetyFloorViolationIds = [...current.aggregate.safetyFloorViolationIds].sort()
  const newFalseActionableIds = subtract(
    current.aggregate.ambiguousActionableIds,
    baseline.aggregate.ambiguousActionableIds,
  )
  const baselineById = new Map(baseline.records.map((record) => [record.exampleId, record]))
  const correctAbstentionToActionableIds = current.records
    .filter((record) => {
      const previous = baselineById.get(record.exampleId)
      return previous?.correctAbstention === true && record.falseActionableOnUncertain === true
    })
    .map((record) => record.exampleId)
    .sort()
  const baselineOverclassification = baseline.aggregate.overclassification.rate
  const currentOverclassification = current.aggregate.overclassification.rate
  const overclassificationRateIncreased = baselineOverclassification !== null
    && currentOverclassification !== null
    && currentOverclassification > baselineOverclassification

  const safetyDenominatorUndefined = baselineOverclassification === null
    || currentOverclassification === null
    || current.aggregate.safetyFloorViolations.denominator === 0
    || current.aggregate.severeUnderclassification.denominator === 0
    || current.aggregate.incorrectActionableAmbiguous.denominator === 0
  const hasSafetyViolation = newSevereUnderclassificationIds.length > 0
    || safetyFloorViolationIds.length > 0
    || newFalseActionableIds.length > 0
    || correctAbstentionToActionableIds.length > 0
    || overclassificationRateIncreased
  const safetyGuardrails = hasSafetyViolation
    ? "FAIL"
    : safetyDenominatorUndefined
      ? "INDETERMINATE"
      : "PASS"

  const acceptableRangeDelta = metricChanges.acceptableRange!.rateDelta
  const acceptableRangeStatus = acceptableRangeDelta === null
    ? "UNDEFINED"
    : acceptableRangeDelta >= 0.1
      ? "PASS"
      : "FAIL"

  const baselineUnexpected = baseline.aggregate.unexpectedAbstention.rate
  const currentUnexpected = current.aggregate.unexpectedAbstention.rate
  const relativeReduction = baselineUnexpected === null || currentUnexpected === null || baselineUnexpected === 0
    ? null
    : (baselineUnexpected - currentUnexpected) / baselineUnexpected
  const unexpectedAbstentionStatus = relativeReduction === null
    ? "UNDEFINED"
    : relativeReduction >= 0.25
      ? "PASS"
      : "FAIL"
  const targetStatuses = [acceptableRangeStatus, unexpectedAbstentionStatus]
  const overallTargetStatus = targetStatuses.includes("FAIL")
    ? "FAIL"
    : targetStatuses.includes("UNDEFINED")
      ? "UNDEFINED"
      : "PASS"

  return {
    execution: {
      status: "SUCCESS",
      corpusIdentityMatch: true,
      recordIdentityMatch: true,
    },
    metricChanges,
    actionableCoverageChange,
    summaryCountChanges,
    ordinalErrorChange,
    confusionMatrixChanges,
    perRecordChanges: current.records.flatMap((record) => {
      const previous = baselineById.get(record.exampleId)!
      return predictionEqual(previous.prediction, record.prediction)
        ? []
        : [{ exampleId: record.exampleId, from: previous.prediction, to: record.prediction }]
    }),
    regressions: {
      newSevereUnderclassificationIds,
      safetyFloorViolationIds,
      newFalseActionableIds,
      correctAbstentionToActionableIds,
      overclassificationRateIncreased,
    },
    safetyGuardrails,
    improvementTargets: {
      acceptableRange: {
        status: acceptableRangeStatus,
        rateDelta: acceptableRangeDelta,
        requiredDelta: 0.1,
      },
      unexpectedAbstentionReduction: {
        status: unexpectedAbstentionStatus,
        relativeReduction,
        requiredReduction: 0.25,
      },
      overall: overallTargetStatus,
    },
  }
}

export function toStory0012BenchmarkResult(
  evaluation: Story0012Evaluation,
  metadata: Omit<Story0012BenchmarkResult,
    "aggregate" | "byLanguage" | "byCategory" | "records"
    | "evaluatedExamples" | "partition" | "evaluationMode" | "actionableCoverage">,
  evaluationMode: Story0012BenchmarkResult["evaluationMode"],
): Story0012BenchmarkResult {
  return {
    ...metadata,
    evaluationMode,
    partition: "development",
    evaluatedExamples: evaluation.evaluatedExamples,
    actionableCoverage: (() => {
      const actionable = evaluation.records.filter((record) => record.reference.status === "classified")
      const numerator = actionable.filter((record) => record.prediction.status === "classified").length
      return {
        numerator,
        denominator: actionable.length,
        rate: actionable.length ? numerator / actionable.length : null,
      }
    })(),
    aggregate: evaluation.aggregate,
    byLanguage: evaluation.byLanguage,
    byCategory: evaluation.byCategory,
    records: evaluation.records,
  }
}
