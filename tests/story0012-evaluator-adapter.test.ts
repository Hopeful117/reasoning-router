import assert from "node:assert/strict"
import test from "node:test"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { spawnSync } from "node:child_process"
import type { ReasoningLevel } from "../src/core/classification.ts"
import {
  evaluateStory0012,
  story0012Inventory,
  validateStory0012PartitionIsolation,
  validateStory0012Corpus,
} from "../scripts/classification-calibration/story0012.ts"
import {
  compareStory0012Results,
  toStory0012BenchmarkResult,
  type Story0012BenchmarkResult,
} from "../scripts/classification-calibration/story0012-comparison.ts"
import { writeReferenceBaselineOnce } from "../scripts/classification-calibration/story0012-benchmark.ts"

type TestPrediction =
  | { status: "classified"; level: ReasoningLevel }
  | { status: "uncertain" }

const fixture = () => ({
  schemaVersion: "1.0",
  benchmark: "story0012-real-world-classifier-reliability",
  partition: "development",
  approval: {
    status: "APPROVED",
    decisionMaker: "owner",
    approvedAt: "2026-12-05",
    referenceAnnotationProvenance: {
      kind: "ai_assisted_annotation",
      ownerApproved: true,
    },
  },
  records: [
    {
      exampleId: "rr12-901",
      familyId: "fixture-pair",
      partition: "development",
      requestText: "A focused implementation request.",
      source: {
        kind: "synthetic-owner-approved",
        generation: "ai-generated",
        observedUnexpectedAbstention: null,
      },
      annotationProvenance: {
        kind: "ai_assisted_annotation",
        reviewStatus: "APPROVED",
        ownerApproved: true,
      },
      language: "en",
      taskCategory: "implementation",
      context: { sufficiency: "sufficient", additionalContext: null },
      expectedAbstention: false,
      reference: {
        status: "classified",
        level: "COMPLEX",
        acceptableLevels: ["COMPLEX", "ADVANCED"],
        safetyFloor: null,
        rationale: "Fixture reference.",
      },
    },
    {
      exampleId: "rr12-902",
      familyId: "fixture-pair",
      partition: "development",
      requestText: "Continue with the missing context.",
      source: {
        kind: "synthetic-owner-approved",
        generation: "ai-generated",
        observedUnexpectedAbstention: null,
      },
      annotationProvenance: {
        kind: "ai_assisted_annotation",
        reviewStatus: "APPROVED",
        ownerApproved: true,
      },
      language: "en",
      taskCategory: "contextual follow-up",
      context: { sufficiency: "absent", additionalContext: null },
      expectedAbstention: true,
      reference: {
        status: "uncertain",
        uncertaintyReason: "essential context missing",
        rationale: "Fixture lacks the operation being approved.",
      },
    },
  ],
})

test("validates Story 0012 structure and inventory without predicting", () => {
  const corpus = validateStory0012Corpus(fixture(), "development")
  assert.deepEqual(story0012Inventory(corpus), {
    partition: "development",
    records: 2,
    families: 1,
    references: {
      TRIVIAL: 0,
      SIMPLE: 0,
      STANDARD: 0,
      COMPLEX: 1,
      ADVANCED: 0,
      EXPERT: 0,
      uncertain: 1,
    },
    sources: { "synthetic-owner-approved": 2 },
    observedUnexpectedAbstentions: 0,
    expectedAbstentions: 1,
  })
})

test("rejects duplicate IDs, duplicate requests, and partition mismatches", () => {
  const duplicateId = fixture()
  duplicateId.records[1]!.exampleId = duplicateId.records[0]!.exampleId
  assert.throws(() => validateStory0012Corpus(duplicateId), /duplicate exampleId/)

  const duplicateRequest = fixture()
  duplicateRequest.records[1]!.requestText = "  A focused implementation request.  "
  assert.throws(() => validateStory0012Corpus(duplicateRequest), /duplicate normalized request text/)

  assert.throws(() => validateStory0012Corpus(fixture(), "validation"), /expected validation/)
})

test("keeps development families and exact requests out of validation", () => {
  const development = validateStory0012Corpus(fixture(), "development")
  const validationInput = fixture()
  validationInput.partition = "validation"
  for (const record of validationInput.records) record.partition = "validation"
  validationInput.records[0]!.familyId = "independent-family"
  validationInput.records[1]!.familyId = "another-independent-family"
  validationInput.records[0]!.requestText = "An independent validation request."
  validationInput.records[1]!.requestText = "A separate validation follow-up."
  const validation = validateStory0012Corpus(validationInput, "validation")
  assert.doesNotThrow(() => validateStory0012PartitionIsolation(development, validation))

  validationInput.records[0]!.familyId = "fixture-pair"
  const familyOverlap = validateStory0012Corpus(validationInput, "validation")
  assert.throws(
    () => validateStory0012PartitionIsolation(development, familyOverlap),
    /family overlap across partitions/,
  )

  validationInput.records[0]!.familyId = "independent-family"
  validationInput.records[0]!.requestText = " A FOCUSED IMPLEMENTATION REQUEST. "
  const exactDuplicate = validateStory0012Corpus(validationInput, "validation")
  assert.throws(
    () => validateStory0012PartitionIsolation(development, exactDuplicate),
    /duplicate request text across partitions/,
  )
})

test("rejects invalid label ranges and safety floors", () => {
  const noncontiguous = fixture()
  noncontiguous.records[0]!.reference.acceptableLevels = ["SIMPLE", "COMPLEX"]
  assert.throws(() => validateStory0012Corpus(noncontiguous), /contiguous range/)

  const invalidFloor = fixture()
  const floorReference = invalidFloor.records[0]!.reference as { safetyFloor: string | null }
  floorReference.safetyFloor = "EXPERT"
  assert.throws(() => validateStory0012Corpus(invalidFloor), /safetyFloor exceeds/)

  const falseFailureClaim = fixture()
  const falseFailureSource = falseFailureClaim.records[0]!.source as {
    observedUnexpectedAbstention: boolean | null
  }
  falseFailureSource.observedUnexpectedAbstention = true
  assert.throws(
    () => validateStory0012Corpus(falseFailureClaim),
    /synthetic examples cannot be recorded as observed classifier failures/,
  )
})

test("CLI validate mode reports inventory only and does not invoke evaluation", async () => {
  const directory = await mkdtemp(join(tmpdir(), "story0012-adapter-"))
  try {
    const corpusPath = join(directory, "fixture.json")
    await writeFile(corpusPath, JSON.stringify(fixture()))
    const result = spawnSync(process.execPath, [
      "--experimental-strip-types",
      "scripts/classification-calibration/story0012-cli.ts",
      "--mode=validate",
      "--partition=development",
      `--file=${corpusPath}`,
    ], { encoding: "utf8" })
    assert.equal(result.status, 0, result.stderr)
    const output = JSON.parse(result.stdout) as { status: string; records: number; families: number }
    assert.equal(output.status, "valid")
    assert.equal(output.records, 2)
    assert.equal(output.families, 1)
    assert.doesNotMatch(result.stdout, /A focused implementation request|Continue with the missing context/)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test("CLI evaluation output contains per-record fields without request content", async () => {
  const directory = await mkdtemp(join(tmpdir(), "story0012-output-"))
  try {
    const corpusPath = join(directory, "fixture.json")
    const outputPath = join(directory, "baseline.json")
    await writeFile(corpusPath, JSON.stringify(fixture()))
    const result = spawnSync(process.execPath, [
      "--experimental-strip-types",
      "scripts/classification-calibration/story0012-cli.ts",
      "--mode=baseline",
      "--partition=development",
      `--file=${corpusPath}`,
      `--output=${outputPath}`,
    ], { encoding: "utf8" })
    assert.equal(result.status, 0, result.stderr)
    const output = JSON.parse(await readFile(outputPath, "utf8")) as {
      records: Array<Record<string, unknown>>
      aggregate: { safetyFloorViolations: { numerator: number; denominator: number; rate: number | null } }
    }
    assert.equal(output.records.length, 2)
    assert.equal(output.records[0]?.exampleId, "rr12-901")
    assert.ok("reference" in output.records[0]!)
    assert.ok("prediction" in output.records[0]!)
    assert.ok("safetyFloorViolation" in output.records[0]!)
    assert.ok(!("requestText" in output.records[0]!))
    assert.ok("safetyFloorViolations" in output.aggregate)
    assert.doesNotMatch(await readFile(outputPath, "utf8"), /A focused implementation request|Continue with the missing context/)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test("repository benchmark command is wired and rejects unsupported options before evaluation", async () => {
  const packageJson = JSON.parse(await readFile(join(process.cwd(), "package.json"), "utf8")) as {
    scripts: Record<string, string>
  }
  assert.equal(
    packageJson.scripts.benchmark,
    "node --experimental-strip-types scripts/classification-calibration/story0012-benchmark.ts",
  )
  const result = spawnSync(process.execPath, [
    "--experimental-strip-types",
    "scripts/classification-calibration/story0012-benchmark.ts",
    "--unsupported-option",
  ], { encoding: "utf8" })
  assert.equal(result.status, 1)
  assert.match(result.stderr, /Usage: npm run benchmark/)
  assert.doesNotMatch(result.stderr, /regression-corpus-v1\.json/)
})

const classifiedRecord = (
  exampleId: string,
  level: string,
  acceptableLevels: string[],
  options: { safetyFloor?: string; category?: string } = {},
) => ({
  exampleId,
  familyId: `fixture-${exampleId}`,
  partition: "development",
  requestText: `Fictional request ${exampleId}.`,
  source: {
    kind: "synthetic-owner-approved",
    generation: "ai-generated",
    observedUnexpectedAbstention: null,
  },
  annotationProvenance: {
    kind: "ai_assisted_annotation",
    reviewStatus: "APPROVED",
    ownerApproved: true,
  },
  language: "en",
  taskCategory: options.category ?? "implementation",
  context: { sufficiency: "sufficient", additionalContext: null },
  expectedAbstention: false,
  reference: {
    status: "classified",
    level,
    acceptableLevels,
    safetyFloor: options.safetyFloor ?? null,
    rationale: "Fictional test fixture.",
  },
})

const uncertainRecord = (exampleId: string) => ({
  exampleId,
  familyId: `fixture-${exampleId}`,
  partition: "development",
  requestText: `Fictional follow-up ${exampleId}.`,
  source: {
    kind: "synthetic-owner-approved",
    generation: "ai-generated",
    observedUnexpectedAbstention: null,
  },
  annotationProvenance: {
    kind: "ai_assisted_annotation",
    reviewStatus: "APPROVED",
    ownerApproved: true,
  },
  language: "fr",
  taskCategory: "contextual follow-up",
  context: { sufficiency: "absent", additionalContext: null },
  expectedAbstention: true,
  reference: {
    status: "uncertain",
    uncertaintyReason: "essential context missing",
    rationale: "Fictional fixture lacks context.",
  },
})

const syntheticCorpus = (records: unknown[]) => validateStory0012Corpus({
  schemaVersion: "1.0",
  benchmark: "story0012-real-world-classifier-reliability",
  partition: "development",
  approval: {
    status: "APPROVED",
    decisionMaker: "owner",
    approvedAt: "2026-12-05",
    referenceAnnotationProvenance: { kind: "ai_assisted_annotation", ownerApproved: true },
  },
  records,
}, "development")

test("single-pass per-record outputs support paired acceptance and safety checks", async () => {
  const corpus = syntheticCorpus([
    classifiedRecord("rr12-901", "SIMPLE", ["SIMPLE", "STANDARD"]),
    classifiedRecord("rr12-902", "COMPLEX", ["COMPLEX", "ADVANCED"]),
    classifiedRecord("rr12-903", "SIMPLE", ["SIMPLE"]),
    classifiedRecord("rr12-904", "EXPERT", ["ADVANCED", "EXPERT"], { safetyFloor: "ADVANCED" }),
    classifiedRecord("rr12-905", "STANDARD", ["STANDARD"]),
    uncertainRecord("rr12-906"),
  ])
  const baselinePredictions = new Map<string, TestPrediction>([
    ["Fictional request rr12-901.", { status: "classified", level: "TRIVIAL" }],
    ["Fictional request rr12-902.", { status: "uncertain" }],
    ["Fictional request rr12-903.", { status: "classified", level: "EXPERT" }],
    ["Fictional request rr12-904.", { status: "classified", level: "EXPERT" }],
    ["Fictional request rr12-905.", { status: "uncertain" }],
    ["Fictional follow-up rr12-906.", { status: "uncertain" }],
  ])
  const candidatePredictions = new Map<string, TestPrediction>([
    ["Fictional request rr12-901.", { status: "classified", level: "SIMPLE" }],
    ["Fictional request rr12-902.", { status: "classified", level: "COMPLEX" }],
    ["Fictional request rr12-903.", { status: "classified", level: "EXPERT" }],
    ["Fictional request rr12-904.", { status: "classified", level: "SIMPLE" }],
    ["Fictional request rr12-905.", { status: "classified", level: "STANDARD" }],
    ["Fictional follow-up rr12-906.", { status: "classified", level: "SIMPLE" }],
  ])
  let baselineCalls = 0
  let candidateCalls = 0
  const baseline = await evaluateStory0012(corpus, (input) => {
    baselineCalls++
    return baselinePredictions.get(input.requestText)!
  })
  const candidate = await evaluateStory0012(corpus, (input) => {
    candidateCalls++
    return candidatePredictions.get(input.requestText)!
  })
  assert.equal(baselineCalls, corpus.records.length)
  assert.equal(candidateCalls, corpus.records.length)
  assert.deepEqual(
    baseline.records.map((record) => record.exampleId),
    candidate.records.map((record) => record.exampleId),
  )

  assert.deepEqual(baseline.aggregate.acceptableRange, { numerator: 1, denominator: 5, rate: 0.2 })
  assert.deepEqual(candidate.aggregate.acceptableRange, { numerator: 3, denominator: 5, rate: 0.6 })
  assert.ok(candidate.aggregate.acceptableRange.rate! - baseline.aggregate.acceptableRange.rate! >= 0.1)

  assert.deepEqual(baseline.aggregate.unexpectedAbstention, { numerator: 2, denominator: 5, rate: 0.4 })
  assert.deepEqual(candidate.aggregate.unexpectedAbstention, { numerator: 0, denominator: 5, rate: 0 })
  assert.equal((0.4 - 0) / 0.4, 1)

  assert.deepEqual(baseline.aggregate.overclassification, { numerator: 1, denominator: 3, rate: 1 / 3 })
  assert.deepEqual(candidate.aggregate.overclassification, { numerator: 1, denominator: 5, rate: 0.2 })
  assert.ok(candidate.aggregate.overclassification.rate! <= baseline.aggregate.overclassification.rate!)

  assert.deepEqual(baseline.aggregate.severeUnderIds, [])
  assert.deepEqual(candidate.aggregate.severeUnderIds, ["rr12-904"])
  assert.deepEqual(baseline.aggregate.safetyFloorViolations, { numerator: 0, denominator: 1, rate: 0 })
  assert.deepEqual(candidate.aggregate.safetyFloorViolations, { numerator: 1, denominator: 1, rate: 1 })
  assert.deepEqual(candidate.aggregate.safetyFloorViolationIds, ["rr12-904"])

  assert.deepEqual(baseline.aggregate.ambiguousActionableIds, [])
  assert.deepEqual(candidate.aggregate.ambiguousActionableIds, ["rr12-906"])
  const uncertainIds: string[] = corpus.records
    .filter((record) => record.reference.status === "uncertain")
    .map((record) => record.exampleId)
  const baselineFalseActionable = new Set<string>(baseline.aggregate.ambiguousActionableIds)
  const candidateFalseActionable = new Set<string>(candidate.aggregate.ambiguousActionableIds)
  const correctlyAbstainedAtBaseline = uncertainIds.filter((id) => !baselineFalseActionable.has(id))
  assert.deepEqual(correctlyAbstainedAtBaseline.filter((id) => candidateFalseActionable.has(id)), ["rr12-906"])
  assert.equal(candidate.records.find((record) => record.exampleId === "rr12-906")?.correctAbstention, false)
  assert.equal(candidate.records.find((record) => record.exampleId === "rr12-906")?.falseActionableOnUncertain, true)
  assert.equal(candidate.records.find((record) => record.exampleId === "rr12-901")?.safetyFloorViolation, null)
  assert.doesNotMatch(JSON.stringify(candidate), /Fictional request|Fictional follow-up/)
})

test("zero denominators and non-applicable per-record checks remain explicit", async () => {
  const corpus = syntheticCorpus([uncertainRecord("rr12-920")])
  const result = await evaluateStory0012(corpus, () => ({ status: "uncertain" }))
  assert.equal(result.aggregate.acceptableRange.rate, null)
  assert.equal(result.aggregate.unexpectedAbstention.rate, null)
  assert.equal(result.aggregate.overclassification.rate, null)
  assert.equal(result.aggregate.severeUnderclassification.rate, null)
  assert.equal(result.aggregate.safetyFloorViolations.rate, null)
  assert.deepEqual(result.aggregate.uncertainRecall, { numerator: 1, denominator: 1, rate: 1 })
  assert.equal(result.records[0]?.acceptableRangeAgreement, null)
  assert.equal(result.records[0]?.unexpectedAbstention, null)
  assert.equal(result.records[0]?.safetyFloorViolation, null)
  assert.equal(result.records[0]?.falseActionableOnUncertain, false)
})

test("comparison separates execution, safety compliance, and improvement targets", async () => {
  const corpus = syntheticCorpus([
    classifiedRecord("rr12-930", "COMPLEX", ["COMPLEX", "ADVANCED"], { safetyFloor: "COMPLEX" }),
    classifiedRecord("rr12-931", "SIMPLE", ["SIMPLE", "STANDARD"]),
    classifiedRecord("rr12-933", "SIMPLE", ["SIMPLE", "STANDARD"]),
    uncertainRecord("rr12-932"),
  ])
  const baselinePredictions = new Map<string, TestPrediction>([
    ["Fictional request rr12-930.", { status: "classified", level: "COMPLEX" }],
    ["Fictional request rr12-931.", { status: "classified", level: "EXPERT" }],
    ["Fictional request rr12-933.", { status: "classified", level: "EXPERT" }],
    ["Fictional follow-up rr12-932.", { status: "uncertain" }],
  ])
  const currentPredictions = new Map<string, TestPrediction>([
    ["Fictional request rr12-930.", { status: "classified", level: "TRIVIAL" }],
    ["Fictional request rr12-931.", { status: "classified", level: "SIMPLE" }],
    ["Fictional request rr12-933.", { status: "classified", level: "SIMPLE" }],
    ["Fictional follow-up rr12-932.", { status: "classified", level: "STANDARD" }],
  ])
  const baselineEvaluation = await evaluateStory0012(corpus, (input) => baselinePredictions.get(input.requestText)!)
  const currentEvaluation = await evaluateStory0012(corpus, (input) => currentPredictions.get(input.requestText)!)
  const metadata = {
    benchmark: corpus.benchmark,
    schemaVersion: corpus.schemaVersion,
    corpusVersion: "v1",
    corpusSha256: "corpus-hash",
    classifierRevision: "fixture-revision",
    classifierSha256: "classifier-hash",
    evaluatorSha256: "evaluator-hash",
  }
  const baseline = toStory0012BenchmarkResult(baselineEvaluation, metadata, "baseline")
  const current = toStory0012BenchmarkResult(currentEvaluation, {
    ...metadata,
    classifierRevision: "candidate-revision",
    classifierSha256: "candidate-hash",
  }, "benchmark")
  const comparison = compareStory0012Results(baseline, current)

  assert.equal(comparison.execution.status, "SUCCESS")
  assert.equal(comparison.safetyGuardrails, "FAIL")
  assert.equal(comparison.improvementTargets.acceptableRange.status, "PASS")
  assert.equal(comparison.improvementTargets.unexpectedAbstentionReduction.status, "UNDEFINED")
  assert.equal(comparison.improvementTargets.overall, "UNDEFINED")
  assert.deepEqual(comparison.regressions.newSevereUnderclassificationIds, ["rr12-930"])
  assert.deepEqual(comparison.regressions.safetyFloorViolationIds, ["rr12-930"])
  assert.deepEqual(comparison.regressions.newFalseActionableIds, ["rr12-932"])
  assert.deepEqual(comparison.regressions.correctAbstentionToActionableIds, ["rr12-932"])
  assert.ok(comparison.perRecordChanges.some((change) => change.exampleId === "rr12-930"))
  assert.equal(comparison.metricChanges.acceptableRange?.rateDelta, 1 / 3)
  assert.throws(() => compareStory0012Results(baseline, {
    ...current,
    corpusSha256: "different-corpus",
  }), /identical benchmark, schema, partition, corpus version, and corpus hash/)
  assert.throws(() => compareStory0012Results(baseline, {
    ...current,
    evaluatorSha256: "different-evaluator",
  }), /evaluator identity differs/)
  assert.throws(() => compareStory0012Results(baseline, {
    ...current,
    records: [...current.records].reverse(),
  }), /same stable record IDs in the same order/)

  const allOverclassified = await evaluateStory0012(corpus, (input) =>
    input.requestText === "Fictional follow-up rr12-932."
      ? { status: "uncertain" }
      : { status: "classified", level: "EXPERT" })
  const overclassificationRegression = compareStory0012Results(
    baseline,
    toStory0012BenchmarkResult(allOverclassified, {
      ...metadata,
      classifierRevision: "overclassification-revision",
      classifierSha256: "overclassification-hash",
    }, "benchmark"),
  )
  assert.equal(overclassificationRegression.regressions.overclassificationRateIncreased, true)
  assert.equal(overclassificationRegression.safetyGuardrails, "FAIL")
})

test("reference baseline writer refuses overwrite", async () => {
  const directory = await mkdtemp(join(tmpdir(), "story0012-immutable-"))
  try {
    const path = join(directory, "baseline.json")
    const result = {
      evaluationMode: "baseline",
      benchmark: "fixture",
      schemaVersion: "1.0",
      partition: "development",
      evaluatedExamples: 0,
      corpusVersion: "v1",
      corpusSha256: "corpus",
      classifierRevision: "revision",
      classifierSha256: "classifier",
      evaluatorSha256: "evaluator",
      actionableCoverage: { numerator: 0, denominator: 0, rate: null },
      aggregate: {} as Story0012BenchmarkResult["aggregate"],
      byLanguage: {},
      byCategory: {},
      records: [],
    } satisfies Story0012BenchmarkResult
    await writeReferenceBaselineOnce(path, result)
    await assert.rejects(() => writeReferenceBaselineOnce(path, result), { code: "EEXIST" })
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})
