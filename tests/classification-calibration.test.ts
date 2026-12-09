import assert from "node:assert/strict"
import test from "node:test"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { spawnSync } from "node:child_process"
import {
  artifactHashes,
  evaluate,
  evaluateCandidateFile,
  thresholdResults,
  validateFamilyIsolation,
  validateBenchmarkAcceptance,
  validateRecords,
  verifyCandidateBenchmarkInputs,
  verifyFrozenArtifacts,
  verifyHistoricalBaseline,
  type CalibrationRecord,
} from "../scripts/classification-calibration/evaluator.ts"

const record = (
  exampleId: string,
  requestText: string,
  expected: CalibrationRecord["referenceAnnotation"]["annotation"],
  overrides: Partial<CalibrationRecord> = {},
): CalibrationRecord => ({
  schemaVersion: "1.2",
  exampleId,
  requestText,
  language: "en",
  taskCategory: "implementation",
  tags: [],
  familyId: `fam-${exampleId.slice(-3)}`,
  partition: "calibration",
  annotationReviewStatus: "unreviewed_ai_assisted_reference",
  referenceAnnotation: {
    provenance: {
      kind: "ai_assisted_engineering_reference",
      model: "test fixture only",
      runId: `${exampleId}-reference`,
      contextDescription: "Synthetic evaluator test fixture; not a corpus annotation.",
      createdAt: "2026-12-04",
      limitations: "Fixture only; no human validation.",
    },
    annotation: expected,
  },
  ...overrides,
})

test("computes exact/range agreement, abstention, uncertainty, and confusion separately", () => {
  const records = [
    record("rr7-001", "Add a null check to this one function.", {
      status: "classified", level: "STANDARD", rationale: "Fixture label.",
    }),
    record("rr7-002", "Fix this stack trace in the parser and add a regression test.", {
      status: "classified", level: "ADVANCED", rationale: "Fixture label.",
    }),
    record("rr7-003", "Do the same.", {
      status: "uncertain", uncertaintyReasons: ["CONTEXT_REQUIRED"], rationale: "Fixture label.",
    }),
  ]
  const result = evaluate(records, "calibration")
  const m = result.aggregate
  assert.equal(result.evaluatedExamples, 3)
  assert.deepEqual(m.exactLevel, { numerator: 1, denominator: 2, rate: 0.5 })
  assert.deepEqual(m.selectiveExactLevel, { numerator: 1, denominator: 2, rate: 0.5 })
  assert.deepEqual(m.acceptableRange, { numerator: 1, denominator: 2, rate: 0.5 })
  assert.deepEqual(m.underclassification, { numerator: 1, denominator: 2, rate: 0.5 })
  assert.deepEqual(m.overclassification, { numerator: 0, denominator: 2, rate: 0 })
  assert.deepEqual(m.ordinalError, { totalDistance: 1, denominator: 2, mean: 0.5 })
  assert.equal(m.severeUnderclassification.numerator, 0)
  assert.deepEqual(m.uncertainRecall, { numerator: 1, denominator: 1, rate: 1 })
  assert.deepEqual(m.unexpectedAbstention, { numerator: 0, denominator: 2, rate: 0 })
  assert.deepEqual(m.incorrectActionableAmbiguous, { numerator: 0, denominator: 1, rate: 0 })
  assert.deepEqual(m.classificationCoverage, { numerator: 2, denominator: 3, rate: 2 / 3 })
  assert.deepEqual(m.abstentionRate, { numerator: 1, denominator: 3, rate: 1 / 3 })
  assert.equal(m.confusionMatrix.STANDARD?.STANDARD, 1)
  assert.equal(m.confusionMatrix.ADVANCED?.COMPLEX, 1)
  assert.equal(m.confusionMatrix.uncertain?.uncertain, 1)
  assert.equal(Object.keys(m.confusionMatrix).length, 7)
  assert.equal(thresholdResults(result).exactLevelAgreement?.pass, false)
})

test("uses inclusive acceptable-range boundaries for under and overclassification", () => {
  const records = [
    record("rr7-011", "Explain the operation of this function.", {
      status: "classified", level: "COMPLEX",
      acceptableLevels: ["COMPLEX", "ADVANCED"], rationale: "Fixture range.",
    }),
    // Story 0020 D8: explicit criteria keep this an over-classification after the L2 correction.
    record("rr7-012", "Please compare two ways to organize this module, considering cost and compatibility.", {
      status: "classified", level: "SIMPLE",
      acceptableLevels: ["SIMPLE", "STANDARD"], rationale: "Fixture range.",
    }),
  ]
  const result = evaluate(records, "calibration").aggregate
  assert.deepEqual(result.acceptableRange, { numerator: 0, denominator: 2, rate: 0 })
  assert.equal(result.underclassification.numerator, 1)
  assert.equal(result.overclassification.numerator, 1)
  assert.equal(result.ordinalError.denominator, 2)
})

test("counts safety-floor violations and severe underclassification by stable ID", () => {
  const highRisk = record("rr7-021", "Audit this authentication flow for privilege escalation.", {
    status: "classified", level: "EXPERT", safetyFloor: "EXPERT", rationale: "Metric-boundary fixture only.",
  })
  const result = evaluate([highRisk], "calibration").aggregate
  assert.deepEqual(result.severeUnderIds, ["rr7-021"])
  assert.equal(result.severeUnderclassification.numerator, 1)
  assert.equal(result.severeUnderclassification.denominator, 1)
})

test("reports zero-denominator metrics as null instead of passing them", () => {
  const onlyUncertain = record("rr7-031", "Do the same.", {
    status: "uncertain", uncertaintyReasons: ["CONTEXT_REQUIRED"], rationale: "Fixture label.",
  })
  const result = evaluate([onlyUncertain], "calibration").aggregate
  assert.equal(result.exactLevel.rate, null)
  assert.equal(result.acceptableRange.rate, null)
  assert.equal(result.ordinalError.mean, null)
  assert.equal(result.unexpectedAbstention.rate, null)
  assert.equal(result.uncertainRecall.rate, 1)
  assert.equal(thresholdResults(evaluate([onlyUncertain], "calibration")).severeUnderclassification?.pass, null)
  assert.equal(thresholdResults(evaluate([onlyUncertain], "calibration")).severeUnderclassification?.observed, null)
})

test("requires truthful reference provenance and preserves family isolation", () => {
  const sample = record("rr7-041", "Explain this function.", {
    status: "classified", level: "STANDARD", rationale: "Fixture label.",
  })
  assert.equal(validateRecords([sample]).length, 1)
  assert.throws(() => validateRecords([{ ...sample, annotationReviewStatus: "pending_owner_review" }]), /invalid annotation review disposition/)
  assert.throws(() => validateRecords([{
    ...sample,
    referenceAnnotation: {
      ...sample.referenceAnnotation,
      provenance: { ...sample.referenceAnnotation.provenance, limitations: "" },
    },
  }]), /truthful reference-annotation provenance/)
  assert.throws(() => validateRecords([{
    ...sample,
    referenceAnnotation: {
      ...sample.referenceAnnotation,
      annotation: { status: "uncertain", uncertaintyReasons: [], rationale: "Invalid fixture." },
    },
  }]), /invalid uncertain annotation/)
  assert.throws(() => validateFamilyIsolation([
    sample,
    { ...sample, exampleId: "rr7-042", partition: "held-out" },
  ]), /crosses calibration partitions/)
  assert.throws(() => validateFamilyIsolation([
    sample,
    { ...sample, exampleId: "rr7-042", familyId: "fam-042", partition: "held-out" },
  ]), /Exact duplicate request text/)
})

test("separates provisional benchmark acceptance from per-annotation review disposition", () => {
  const accepted = record("rr7-071", "Explain the approval boundary.", {
    status: "classified", level: "STANDARD", rationale: "Fixture label.",
  }, { annotationReviewStatus: "owner_accepted_chatgpt_assisted_reference" })
  const amended = record("rr7-072", "Assess the staged change.", {
    status: "classified", level: "ADVANCED",
    acceptableLevels: ["COMPLEX", "ADVANCED"], rationale: "Fixture label.",
  }, { annotationReviewStatus: "owner_amended_chatgpt_assisted_reference" })
  const unreviewed = record("rr7-073", "Translate this sentence.", {
    status: "classified", level: "SIMPLE", rationale: "Fixture label.",
  })
  const approval = {
    schemaVersion: "1.2",
    benchmarkAcceptance: {
      status: "provisionally_accepted_for_development",
      decisionMaker: "owner",
      reviewAssistance: "ChatGPT-assisted owner review; not independent human validation.",
      limitations: ["Synthetic benchmark fixture."],
      notAnAssertion: "Benchmark acceptance is not individual review or approval of all records.",
    },
    reviewDecisionProvenance: "Owner-provided decisions; no fabricated human review.",
    decisions: [
      { exampleId: "rr7-071", decision: "ACCEPT" },
      {
        exampleId: "rr7-072",
        decision: "AMEND",
        amendment: {
          preserve: { level: "ADVANCED", acceptableLevels: ["COMPLEX", "ADVANCED"] },
          remove: ["safetyFloor"],
        },
      },
    ],
  }
  assert.doesNotThrow(() => validateBenchmarkAcceptance([accepted, amended, unreviewed], approval))
  assert.throws(() => validateBenchmarkAcceptance([accepted, amended, unreviewed], {
    ...approval,
    benchmarkAcceptance: { ...approval.benchmarkAcceptance, status: "pending" },
  }), /owner benchmark-acceptance decision/)
  assert.throws(() => validateBenchmarkAcceptance([accepted, amended, unreviewed], {
    ...approval,
    decisions: [...approval.decisions, { exampleId: "rr7-073", decision: "ACCEPT" }],
  }), /Unreviewed annotation rr7-073 has an owner decision/)
})

test("rejects a safety floor above the minimum acceptable reference level", () => {
  const inconsistent = record("rr7-074", "Assess this rollout.", {
    status: "classified",
    level: "ADVANCED",
    acceptableLevels: ["COMPLEX", "ADVANCED"],
    safetyFloor: "ADVANCED",
    rationale: "Fixture inconsistency.",
  })
  assert.throws(() => validateRecords([inconsistent]), /safetyFloor exceeds the minimum acceptable reference level/)
})

test("aggregates deterministic language/category strata without exposing request text", () => {
  const samples = [
    record("rr7-051", "Format this short text.", {
      status: "classified", level: "SIMPLE", rationale: "Fixture label.",
    }, { language: "en", taskCategory: "mechanical_transform" }),
    record("rr7-052", "Traduis cette phrase.", {
      status: "classified", level: "SIMPLE", rationale: "Fixture label.",
    }, { language: "fr", taskCategory: "mechanical_transform" }),
  ]
  const first = evaluate(samples, "calibration")
  const second = evaluate(samples, "calibration")
  assert.deepEqual(first, second)
  assert.equal(first.byLanguage.en!.examples, 1)
  assert.equal(first.byLanguage.fr!.examples, 1)
  assert.equal(first.byCategory.mechanical_transform!.examples, 2)
  assert.equal(JSON.stringify(first).includes("Traduis cette phrase"), false)
})

test("requires explicit partition data and does not silently evaluate empty inputs", () => {
  const sample = record("rr7-061", "Explain this function.", {
    status: "classified", level: "STANDARD", rationale: "Fixture label.",
  })
  assert.throws(() => evaluate([sample], "held-out"), /No records in held-out/)
  assert.throws(() => validateRecords([]), /has no records/)
})

test("records content hashes for frozen evaluation artifacts", async () => {
  const hashes = await artifactHashes(
    "data/classification-calibration/v1/reference-corpus-v1.2.json",
    "data/classification-calibration/v1/reference-review-decisions-v1.2.json",
  )
  for (const hash of Object.values(hashes)) assert.match(hash, /^[a-f0-9]{64}$/)
  assert.ok(hashes.classifierRevision)
  assert.ok(hashes.metricDefinitionsAndThresholds)
  assert.ok(hashes.partitionMembership)
  assert.ok(hashes.referenceAnnotations)
  assert.ok(hashes.storyAndThresholds)
})

test("freeze verification permits Story lifecycle edits but rejects evaluation-input changes", async () => {
  const corpusPath = "data/classification-calibration/v1/reference-corpus-v1.2.json"
  const approvalPath = "data/classification-calibration/v1/reference-review-decisions-v1.2.json"
  const actual = await artifactHashes(corpusPath, approvalPath)
  const freezePath = "data/classification-calibration/v1/benchmark-freeze-v1.2.json"
  const frozen = JSON.parse(await readFile(freezePath, "utf8")) as {
    hashes: Record<string, string>
  }
  const testDirectory = await mkdtemp(join(tmpdir(), "story-0007-freeze-test-"))
  const temporaryFreezePath = join(testDirectory, "freeze.json")
  try {
    // Historical baseline mode remains strict and rejects changed code revisions.
    await assert.rejects(
      () => verifyFrozenArtifacts(corpusPath, approvalPath, freezePath),
      /Frozen benchmark artifact hash mismatch/,
    )

    await writeFile(temporaryFreezePath, JSON.stringify({ ...frozen, hashes: {
      ...actual,
    } }))
    await assert.doesNotReject(() => verifyFrozenArtifacts(corpusPath, approvalPath, temporaryFreezePath))

    const changedCorpus = { ...actual, corpus: "f".repeat(64) }
    await writeFile(temporaryFreezePath, JSON.stringify({ ...frozen, hashes: changedCorpus }))
    await assert.rejects(
      () => verifyFrozenArtifacts(corpusPath, approvalPath, temporaryFreezePath),
      /Frozen benchmark artifact hash mismatch/,
    )
    const changedEvaluator = { ...frozen, hashes: {
      ...frozen.hashes,
      evaluatorRevision: "f".repeat(64),
    } }
    await writeFile(temporaryFreezePath, JSON.stringify(changedEvaluator))
    await assert.rejects(
      () => verifyFrozenArtifacts(corpusPath, approvalPath, temporaryFreezePath),
      /Frozen benchmark artifact hash mismatch/,
    )
  } finally {
    await rm(testDirectory, { recursive: true, force: true })
  }
})

test("candidate evaluation accepts changed code revisions and verifies historical evidence", async () => {
  const corpusPath = "data/classification-calibration/v1/reference-corpus-v1.2.json"
  const approvalPath = "data/classification-calibration/v1/reference-review-decisions-v1.2.json"
  const freezePath = "data/classification-calibration/v1/benchmark-freeze-v1.2.json"
  const result = await evaluateCandidateFile(corpusPath, approvalPath, freezePath)
  assert.equal(result.evaluation.partition, "calibration")
  assert.equal(result.evaluation.evaluatedExamples, 140)
  assert.equal(result.benchmarkIdentity, "7ba251f8e10dc7129addebfb0e3a99456a5591d6ac8a799d1490a122bf26a5e9")
  assert.notEqual(result.candidateRevisions.classifier, result.baselineRevisions.classifier)
  assert.notEqual(result.candidateRevisions.evaluator, result.baselineRevisions.evaluator)
  assert.notEqual(result.candidateRevisions.cli, result.baselineRevisions.cli)
  await assert.doesNotReject(() => verifyHistoricalBaseline(corpusPath, approvalPath, freezePath))
})

test("candidate evaluation rejects immutable benchmark tampering", async () => {
  const corpusPath = "data/classification-calibration/v1/reference-corpus-v1.2.json"
  const approvalPath = "data/classification-calibration/v1/reference-review-decisions-v1.2.json"
  const freezePath = "data/classification-calibration/v1/benchmark-freeze-v1.2.json"
  const directory = await mkdtemp(join(tmpdir(), "story-0008-candidate-"))
  const changedCorpusPath = join(directory, "corpus.json")
  try {
    const records = JSON.parse(await readFile(corpusPath, "utf8")) as CalibrationRecord[]
    records[0]!.tags.push("tampered")
    await writeFile(changedCorpusPath, JSON.stringify(records))
    await assert.rejects(
      () => verifyCandidateBenchmarkInputs(changedCorpusPath, approvalPath, freezePath),
      /Frozen benchmark input hash mismatch: corpus/,
    )
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
})

test("CLI rejects held-out candidate evaluation before opening benchmark input", () => {
  const result = spawnSync(process.execPath, [
    "--experimental-strip-types",
    "scripts/classification-calibration/cli.ts",
    "--mode=candidate",
    "--partition=held-out",
    "--file=/definitely/not/read.json",
    "--approval-file=/definitely/not/read.json",
    "--freeze-file=/definitely/not/read.json",
    "--output=/tmp/story-0008-must-not-be-created.json",
  ], { encoding: "utf8" })
  assert.equal(result.status, 2)
  assert.match(result.stderr, /partition=calibration/)
  assert.doesNotMatch(result.stderr, /ENOENT/)
})
