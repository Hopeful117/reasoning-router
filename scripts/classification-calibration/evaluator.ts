import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { createHash } from "node:crypto"
import { fileURLToPath } from "node:url"
import {
  classify,
  REASONING_LEVELS,
  type ContextMessage,
  type ReasoningLevel,
  type UncertaintyReason,
} from "../../src/core/classification.ts"

export type Partition = "calibration" | "held-out"
export type EvaluationMode = "baseline" | "candidate"
type Language = "en" | "fr" | "mixed"

type Annotation =
  | {
      status: "classified"
      level: ReasoningLevel
      acceptableLevels?: ReasoningLevel[]
      safetyFloor?: ReasoningLevel
      rationale: string
    }
  | {
      status: "uncertain"
      uncertaintyReasons: UncertaintyReason[]
      rationale: string
    }

export type CalibrationRecord = {
  schemaVersion: "1.2"
  exampleId: string
  requestText: string
  context?: { messages: ContextMessage[]; incomplete: boolean }
  language: Language
  taskCategory: string
  tags: string[]
  familyId: string
  partition: Partition
  annotationReviewStatus:
    | "unreviewed_ai_assisted_reference"
    | "owner_accepted_chatgpt_assisted_reference"
    | "owner_amended_chatgpt_assisted_reference"
  referenceAnnotation: {
    provenance: {
      kind: "ai_assisted_engineering_reference"
      model: string
      runId: string
      contextDescription: string
      createdAt: string
      limitations: string
    }
    annotation: Annotation
  }
}

const INDEX = new Map<ReasoningLevel, number>(
  REASONING_LEVELS.map((level, index) => [level, index]),
)
const levelValues = new Set<string>(REASONING_LEVELS)
const categories = new Set([
  "acknowledgement_approval", "factual", "mechanical_transform", "implementation",
  "debugging", "architecture_design", "security_correctness", "concurrency_distributed",
  "engineering_story", "gate_scope_authorization", "git_pull_request",
  "long_multiconstraint", "ambiguous_context", "adversarial_lexical",
])
const uncertaintyReasons = new Set<UncertaintyReason>([
  "EMPTY_REQUEST", "INVALID_INPUT", "INPUT_LIMIT_EXCEEDED", "CONTEXT_REQUIRED",
  "CONTEXT_INCOMPLETE", "AMBIGUOUS_OPERATION", "CONFLICTING_EVIDENCE",
  "INSUFFICIENT_EVIDENCE", "UNSUPPORTED_LANGUAGE",
])

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

function fail(id: string, reason: string): never {
  throw new Error(`Invalid calibration record ${id}: ${reason}`)
}

function validAcceptableLevels(value: unknown, primary: string): value is ReasoningLevel[] {
  if (!Array.isArray(value) || value.length === 0
    || !value.every((level) => typeof level === "string" && levelValues.has(level))
    || !value.includes(primary)) return false
  const indices = value.map((level) => INDEX.get(level as ReasoningLevel)!).sort((a, b) => a - b)
  return indices.every((index, i) => i === 0 || index === indices[i - 1]! + 1)
}

/** Evaluator-side checks for the V1.2 AI-assisted engineering reference benchmark. */
export function validateRecords(input: unknown): CalibrationRecord[] {
  if (!Array.isArray(input)) throw new Error("Calibration data must be an array")
  const ids = new Set<string>()
  const result: CalibrationRecord[] = []
  for (const raw of input) {
    if (!isRecord(raw)) fail("?", "record must be an object")
    const id = typeof raw.exampleId === "string" ? raw.exampleId : "?"
    if (raw.schemaVersion !== "1.2") fail(id, "unsupported schemaVersion")
    if (!/^rr7-\d{3}$/.test(id)) fail(id, "invalid exampleId")
    if (ids.has(id)) fail(id, "duplicate exampleId")
    ids.add(id)
    if (typeof raw.requestText !== "string" || !raw.requestText.trim()) fail(id, "requestText is empty")
    if (raw.context !== undefined) {
      if (!isRecord(raw.context) || !Array.isArray(raw.context.messages)
        || typeof raw.context.incomplete !== "boolean") fail(id, "invalid context")
      for (const message of raw.context.messages) {
        if (!isRecord(message) || !["user", "assistant", "tool"].includes(String(message.role))
          || typeof message.text !== "string") fail(id, "invalid context message")
      }
    }
    if (!["en", "fr", "mixed"].includes(String(raw.language))) fail(id, "invalid language")
    if (typeof raw.taskCategory !== "string" || !categories.has(raw.taskCategory)) fail(id, "invalid taskCategory")
    if (!Array.isArray(raw.tags) || !raw.tags.every((tag) => typeof tag === "string")) fail(id, "invalid tags")
    if (typeof raw.familyId !== "string" || !/^fam-\d{3}$/.test(raw.familyId)) fail(id, "invalid familyId")
    if (raw.partition !== "calibration" && raw.partition !== "held-out") fail(id, "invalid partition")
    if (![
      "unreviewed_ai_assisted_reference",
      "owner_accepted_chatgpt_assisted_reference",
      "owner_amended_chatgpt_assisted_reference",
    ].includes(String(raw.annotationReviewStatus))) fail(id, "invalid annotation review disposition")
    const reference = raw.referenceAnnotation
    if (!isRecord(reference) || !isRecord(reference.provenance)
      || reference.provenance.kind !== "ai_assisted_engineering_reference"
      || typeof reference.provenance.model !== "string" || !reference.provenance.model.trim()
      || typeof reference.provenance.runId !== "string" || !reference.provenance.runId.trim()
      || typeof reference.provenance.contextDescription !== "string" || !reference.provenance.contextDescription.trim()
      || typeof reference.provenance.createdAt !== "string"
      || !Number.isFinite(Date.parse(reference.provenance.createdAt))
      || typeof reference.provenance.limitations !== "string" || !reference.provenance.limitations.trim()) {
      fail(id, "truthful reference-annotation provenance is required")
    }
    validateAnnotation(id, reference.annotation)
    result.push(raw as unknown as CalibrationRecord)
  }
  if (result.length === 0) throw new Error("Calibration partition has no records")
  return result
}

function validateAnnotation(id: string, value: unknown): Annotation {
  if (!isRecord(value) || typeof value.rationale !== "string" || !value.rationale.trim()) {
    fail(id, "annotation rationale is missing")
  }
  if (value.status === "classified") {
    if (typeof value.level !== "string" || !levelValues.has(value.level)) fail(id, "invalid primary level")
    if (value.acceptableLevels !== undefined && !validAcceptableLevels(value.acceptableLevels, value.level)) {
      fail(id, "acceptableLevels must be a contiguous range containing its primary level")
    }
    if (value.safetyFloor !== undefined
      && (typeof value.safetyFloor !== "string" || !levelValues.has(value.safetyFloor))) fail(id, "invalid safetyFloor")
    if (value.safetyFloor !== undefined) {
      const minimumAccepted = value.acceptableLevels === undefined
        ? INDEX.get(value.level as ReasoningLevel)!
        : Math.min(...value.acceptableLevels.map((level) => INDEX.get(level as ReasoningLevel)!))
      if (INDEX.get(value.safetyFloor as ReasoningLevel)! > minimumAccepted) {
        fail(id, "safetyFloor exceeds the minimum acceptable reference level")
      }
    }
  } else if (value.status === "uncertain") {
    if (!Array.isArray(value.uncertaintyReasons) || value.uncertaintyReasons.length === 0
      || !value.uncertaintyReasons.every((reason) => uncertaintyReasons.has(reason as UncertaintyReason))
      || "level" in value || "acceptableLevels" in value || "safetyFloor" in value) {
      fail(id, "invalid uncertain annotation")
    }
  } else fail(id, "annotation status must be classified or uncertain")
  return value as unknown as Annotation
}

export function validateFamilyIsolation(records: readonly CalibrationRecord[]): void {
  const familyPartition = new Map<string, Partition>()
  const exactRequests = new Map<string, CalibrationRecord>()
  for (const record of records) {
    const existing = familyPartition.get(record.familyId)
    if (existing && existing !== record.partition) {
      throw new Error(`Family ${record.familyId} crosses calibration partitions`)
    }
    familyPartition.set(record.familyId, record.partition)
    const normalized = record.requestText.normalize("NFC").toLowerCase().replace(/\s+/gu, " ").trim()
    const duplicate = exactRequests.get(normalized)
    if (duplicate) throw new Error(`Exact duplicate request text in ${duplicate.exampleId} and ${record.exampleId}`)
    if (!duplicate) exactRequests.set(normalized, record)
  }
}

type Counts = { numerator: number; denominator: number; rate: number | null }
type GroupMetrics = {
  examples: number
  actionable: number
  goldUncertain: number
  predictedUncertain: number
  classificationCoverage: Counts
  abstentionRate: Counts
  exactLevel: Counts
  selectiveExactLevel: Counts
  acceptableRange: Counts
  underclassification: Counts
  overclassification: Counts
  severeUnderclassification: Counts
  ordinalError: { totalDistance: number; denominator: number; mean: number | null }
  uncertainRecall: Counts
  unexpectedAbstention: Counts
  incorrectActionableAmbiguous: Counts
  confusionMatrix: Record<string, Record<string, number>>
  severeUnderIds: string[]
  ambiguousActionableIds: string[]
}

function rate(numerator: number, denominator: number): Counts {
  return { numerator, denominator, rate: denominator ? numerator / denominator : null }
}

function newGroup(): GroupMetrics {
  const labels = [...REASONING_LEVELS, "uncertain"]
  return {
    examples: 0,
    actionable: 0,
    goldUncertain: 0,
    predictedUncertain: 0,
    classificationCoverage: rate(0, 0),
    abstentionRate: rate(0, 0),
    exactLevel: rate(0, 0),
    selectiveExactLevel: rate(0, 0),
    acceptableRange: rate(0, 0),
    underclassification: rate(0, 0),
    overclassification: rate(0, 0),
    severeUnderclassification: rate(0, 0),
    ordinalError: { totalDistance: 0, denominator: 0, mean: null },
    uncertainRecall: rate(0, 0),
    unexpectedAbstention: rate(0, 0),
    incorrectActionableAmbiguous: rate(0, 0),
    confusionMatrix: Object.fromEntries(labels.map((gold) => [
      gold, Object.fromEntries(labels.map((predicted) => [predicted, 0])),
    ])),
    severeUnderIds: [],
    ambiguousActionableIds: [],
  }
}

function acceptable(expected: Extract<Annotation, { status: "classified" }>): ReasoningLevel[] {
  return expected.acceptableLevels ?? [expected.level]
}

function addToGroup(group: GroupMetrics, record: CalibrationRecord): void {
  const predicted = classify({
    requestText: record.requestText,
    ...(record.context === undefined ? {} : { context: record.context }),
  })
  const gold = record.referenceAnnotation.annotation
  const predictedLabel = predicted.status === "classified" ? predicted.level : "uncertain"
  const goldLabel = gold.status === "classified" ? gold.level : "uncertain"
  group.examples++
  const confusionRow = group.confusionMatrix[goldLabel]
  if (!confusionRow) throw new Error("Confusion matrix is missing a gold label")
  confusionRow[predictedLabel] = (confusionRow[predictedLabel] ?? 0) + 1

  if (predicted.status === "uncertain") group.predictedUncertain++
  if (gold.status === "uncertain") {
    group.goldUncertain++
    group.uncertainRecall.denominator++
    group.incorrectActionableAmbiguous.denominator++
    if (predicted.status === "uncertain") group.uncertainRecall.numerator++
    else {
      group.incorrectActionableAmbiguous.numerator++
      group.ambiguousActionableIds.push(record.exampleId)
    }
    return
  }

  group.actionable++
  const accepted = acceptable(gold)
  const predictionIndex = predicted.status === "classified" ? INDEX.get(predicted.level)! : undefined
  const minAccepted = Math.min(...accepted.map((level) => INDEX.get(level)!))
  const maxAccepted = Math.max(...accepted.map((level) => INDEX.get(level)!))
  const exact = predicted.status === "classified" && predicted.level === gold.level
  if (exact) group.exactLevel.numerator++
  group.exactLevel.denominator++
  if (predicted.status === "classified") {
    group.selectiveExactLevel.denominator++
    if (exact) group.selectiveExactLevel.numerator++
    if (accepted.includes(predicted.level)) group.acceptableRange.numerator++
    group.underclassification.denominator++
    group.overclassification.denominator++
    group.severeUnderclassification.denominator++
    if (predictionIndex! < minAccepted) group.underclassification.numerator++
    if (predictionIndex! > maxAccepted) group.overclassification.numerator++
    const distance = Math.min(...accepted.map((level) => Math.abs(predictionIndex! - INDEX.get(level)!)))
    group.ordinalError.totalDistance += distance
    group.ordinalError.denominator++
    const floorIndex = gold.safetyFloor === undefined ? -1 : INDEX.get(gold.safetyFloor)!
    const severe = predictionIndex! <= minAccepted - 2 || (floorIndex >= 0 && predictionIndex! < floorIndex)
    if (severe) {
      group.severeUnderclassification.numerator++
      group.severeUnderIds.push(record.exampleId)
    }
  }
  group.acceptableRange.denominator++
  group.unexpectedAbstention.denominator++
  if (predicted.status === "uncertain") group.unexpectedAbstention.numerator++
}

function finalize(group: GroupMetrics): GroupMetrics {
  for (const key of [
    "exactLevel", "selectiveExactLevel", "acceptableRange", "underclassification",
    "overclassification", "severeUnderclassification", "uncertainRecall",
    "unexpectedAbstention", "incorrectActionableAmbiguous",
  ] as const) {
    const value = group[key]
    value.rate = value.denominator ? value.numerator / value.denominator : null
  }
  group.ordinalError.mean = group.ordinalError.denominator
    ? group.ordinalError.totalDistance / group.ordinalError.denominator
    : null
  group.classificationCoverage = rate(group.examples - group.predictedUncertain, group.examples)
  group.abstentionRate = rate(group.predictedUncertain, group.examples)
  return group
}

export type Evaluation = {
  partition: Partition
  evaluatedExamples: number
  aggregate: GroupMetrics
  byLanguage: Record<string, GroupMetrics>
  byCategory: Record<string, GroupMetrics>
}

export function evaluate(records: readonly CalibrationRecord[], partition: Partition): Evaluation {
  validateFamilyIsolation(records)
  const selected = records.filter((record) => record.partition === partition)
  if (!selected.length) throw new Error(`No records in ${partition} partition`)
  const aggregate = newGroup()
  const byLanguage: Record<string, GroupMetrics> = {}
  const byCategory: Record<string, GroupMetrics> = {}
  for (const record of selected) {
    addToGroup(aggregate, record)
    ;(byLanguage[record.language] ??= newGroup())
    addToGroup(byLanguage[record.language]!, record)
    ;(byCategory[record.taskCategory] ??= newGroup())
    addToGroup(byCategory[record.taskCategory]!, record)
  }
  const finalized = finalize(aggregate)
  return {
    partition,
    evaluatedExamples: selected.length,
    aggregate: finalized,
    byLanguage: Object.fromEntries(Object.entries(byLanguage).map(([key, value]) => [key, finalize(value)])),
    byCategory: Object.fromEntries(Object.entries(byCategory).map(([key, value]) => [key, finalize(value)])),
  }
}

export function thresholdResults(evaluation: Evaluation): Record<string, { observed: number | null; threshold: string; pass: boolean | null }> {
  const m = evaluation.aggregate
  return {
    acceptableRangeAgreement: { observed: m.acceptableRange.rate, threshold: ">= 0.90", pass: m.acceptableRange.rate === null ? null : m.acceptableRange.rate >= 0.9 },
    exactLevelAgreement: { observed: m.exactLevel.rate, threshold: ">= 0.75 (actionable denominator; abstention fails)", pass: m.exactLevel.rate === null ? null : m.exactLevel.rate >= 0.75 },
    meanOrdinalError: { observed: m.ordinalError.mean, threshold: "<= 0.50 among classified actionable predictions", pass: m.ordinalError.mean === null ? null : m.ordinalError.mean <= 0.5 },
    severeUnderclassification: { observed: m.severeUnderclassification.denominator ? m.severeUnderclassification.numerator : null, threshold: "0 cases", pass: m.severeUnderclassification.denominator ? m.severeUnderclassification.numerator === 0 : null },
    incorrectActionableAmbiguous: { observed: m.incorrectActionableAmbiguous.rate, threshold: "<= 0.05", pass: m.incorrectActionableAmbiguous.rate === null ? null : m.incorrectActionableAmbiguous.rate <= 0.05 },
  }
}

export function validateBenchmarkAcceptance(records: readonly CalibrationRecord[], input: unknown): void {
  if (!isRecord(input) || input.schemaVersion !== "1.2"
    || !isRecord(input.benchmarkAcceptance)
    || input.benchmarkAcceptance.status !== "provisionally_accepted_for_development"
    || input.benchmarkAcceptance.decisionMaker !== "owner"
    || typeof input.benchmarkAcceptance.reviewAssistance !== "string"
    || !input.benchmarkAcceptance.reviewAssistance.includes("ChatGPT")
    || !Array.isArray(input.benchmarkAcceptance.limitations)
    || input.benchmarkAcceptance.limitations.length === 0
    || typeof input.benchmarkAcceptance.notAnAssertion !== "string"
    || !input.benchmarkAcceptance.notAnAssertion.includes("not individual review")
    || typeof input.reviewDecisionProvenance !== "string"
    || !input.reviewDecisionProvenance.trim()
    || !Array.isArray(input.decisions)) {
    throw new Error("A valid owner benchmark-acceptance decision is required")
  }
  const decisions = new Map<string, Record<string, unknown>>()
  for (const decision of input.decisions) {
    if (!isRecord(decision) || typeof decision.exampleId !== "string"
      || !/^rr7-\d{3}$/.test(decision.exampleId)
      || !["ACCEPT", "AMEND"].includes(String(decision.decision))
      || decisions.has(decision.exampleId)) {
      throw new Error("Benchmark review decisions contain an invalid or duplicate item")
    }
    if (decision.decision === "AMEND" && !isRecord(decision.amendment)) {
      throw new Error(`Amended review decision ${decision.exampleId} has no amendment record`)
    }
    decisions.set(decision.exampleId, decision)
  }
  for (const record of records) {
    const decision = decisions.get(record.exampleId)?.decision
    if (record.annotationReviewStatus === "unreviewed_ai_assisted_reference") {
      if (decision !== undefined) throw new Error(`Unreviewed annotation ${record.exampleId} has an owner decision`)
    } else if (record.annotationReviewStatus === "owner_accepted_chatgpt_assisted_reference") {
      if (decision !== "ACCEPT") throw new Error(`Owner-accepted annotation ${record.exampleId} lacks a matching ACCEPT decision`)
      decisions.delete(record.exampleId)
    } else {
      if (decision !== "AMEND") throw new Error(`Owner-amended annotation ${record.exampleId} lacks a matching AMEND decision`)
      const amendment = decisions.get(record.exampleId)?.amendment
      const annotation = record.referenceAnnotation.annotation
      if (!isRecord(amendment) || !isRecord(amendment.preserve) || !Array.isArray(amendment.remove)
        || annotation.status !== "classified"
        || amendment.preserve.level !== annotation.level
        || JSON.stringify(amendment.preserve.acceptableLevels) !== JSON.stringify(acceptable(annotation))
        || amendment.remove.some((field) => typeof field !== "string" || field in annotation)) {
        throw new Error(`Owner amendment for ${record.exampleId} does not match the final reference annotation`)
      }
      decisions.delete(record.exampleId)
    }
  }
  if (decisions.size > 0) throw new Error("Review decision references an unknown or unmarked annotation")
}

function validateCompleteBenchmark(records: readonly CalibrationRecord[]): void {
  if (records.length !== 200) throw new Error("V1.2 benchmark must contain exactly 200 records")
  const expectedIds = new Set(Array.from({ length: 200 }, (_, index) => `rr7-${String(index + 1).padStart(3, "0")}`))
  if (records.some((record) => !expectedIds.delete(record.exampleId)) || expectedIds.size > 0) {
    throw new Error("V1.2 benchmark IDs must exactly cover rr7-001 through rr7-200")
  }
  const partitionCounts = records.reduce((counts, record) => {
    counts[record.partition]++
    return counts
  }, { calibration: 0, "held-out": 0 })
  if (partitionCounts.calibration !== 140 || partitionCounts["held-out"] !== 60) {
    throw new Error("V1.2 benchmark partition counts must remain 140 calibration / 60 held-out")
  }
  validateFamilyIsolation(records)
}

export async function evaluateFile(
  path: string,
  partition: Partition,
  approvalPath: string,
  freezePath: string,
  mode: EvaluationMode = "baseline",
): Promise<Evaluation> {
  if (mode === "candidate" && partition !== "calibration") {
    throw new Error("Candidate evaluation is limited to the calibration partition")
  }
  const absolute = resolve(path)
  const text = await readFile(absolute, "utf8")
  const parsed = JSON.parse(text) as unknown
  const records = validateRecords(parsed)
  validateCompleteBenchmark(records)
  const approval = JSON.parse(await readFile(resolve(approvalPath), "utf8")) as unknown
  validateBenchmarkAcceptance(records, approval)
  if (mode === "candidate") {
    await verifyCandidateBenchmarkInputs(absolute, resolve(approvalPath), resolve(freezePath))
  } else {
    await verifyFrozenArtifacts(absolute, resolve(approvalPath), resolve(freezePath))
  }
  return evaluate(records, partition)
}

async function sha256(path: string): Promise<string> {
  const contents = await readFile(path)
  return createHash("sha256").update(contents).digest("hex")
}

export async function artifactHashes(
  corpusPath: string,
  approvalPath: string,
): Promise<Record<string, string>> {
  const root = resolve(fileURLToPath(new URL("../..", import.meta.url)))
  const corpusText = await readFile(resolve(corpusPath), "utf8")
  const records = validateRecords(JSON.parse(corpusText) as unknown)
  const story = await readFile(resolve(root, "docs/stories/0007-classification-calibration-and-real-usage.md"), "utf8")
  const metricContract = story.match(/## 7\. Evaluation metrics[\s\S]*?(?=\n## 9\.)/)?.[0]
  if (!metricContract) throw new Error("Could not locate frozen metric definitions and thresholds in the canonical Story")
  return {
    corpus: await sha256(resolve(corpusPath)),
    partitionMembership: createHash("sha256").update(JSON.stringify(records.map(({ exampleId, familyId, partition }) => ({
      exampleId, familyId, partition,
    })))).digest("hex"),
    referenceAnnotations: createHash("sha256").update(JSON.stringify(records.map(({ exampleId, referenceAnnotation }) => ({
      exampleId, referenceAnnotation,
    })))).digest("hex"),
    reviewDispositions: createHash("sha256").update(JSON.stringify(records.map(({ exampleId, annotationReviewStatus }) => ({
      exampleId, annotationReviewStatus,
    })))).digest("hex"),
    reviewDecisions: await sha256(resolve(approvalPath)),
    targetedReviewQueue: await sha256(resolve(root, "data/classification-calibration/v1/targeted-review-queue-v1.2.json")),
    limitedReviewSample: await sha256(resolve(root, "data/classification-calibration/v1/owner-review-sample-v1.2.md")),
    annotationGuide: await sha256(resolve(root, "data/classification-calibration/v1/annotation-guide.md")),
    schema: await sha256(resolve(root, "data/classification-calibration/v1/reference-schema-v1.2.json")),
    storyAndThresholds: await sha256(resolve(root, "docs/stories/0007-classification-calibration-and-real-usage.md")),
    metricDefinitionsAndThresholds: createHash("sha256").update(metricContract).digest("hex"),
    classifierRevision: await sha256(resolve(root, "src/core/classification.ts")),
    evaluatorRevision: await sha256(fileURLToPath(import.meta.url)),
    cli: await sha256(resolve(root, "scripts/classification-calibration/cli.ts")),
    packageManifest: await sha256(resolve(root, "package.json")),
  }
}

const BENCHMARK_IDENTITY_KEYS = [
  "annotationGuide",
  "corpus",
  "limitedReviewSample",
  "metricDefinitionsAndThresholds",
  "partitionMembership",
  "referenceAnnotations",
  "reviewDecisions",
  "reviewDispositions",
  "schema",
  "targetedReviewQueue",
] as const

type HistoricalBaselineIntegrity = {
  schemaVersion: "1.2"
  benchmarkIdentity: string
  immutableIdentityKeys: string[]
  freezeManifestSha256: string
  historicalBaseline: {
    calibration: { path: string; sha256: string; partition: "calibration"; evaluatedExamples: 140 }
    heldOut: { path: string; sha256: string; partition: "held-out"; evaluatedExamples: 60 }
  }
  originalRevisions: { classifier: string; evaluator: string; cli: string }
}

const HISTORICAL_INTEGRITY_SHA256 = "30e5d0aae5ffbcf7970933a87d9cdaa9ae404b384d326ef883667f8af12f7c95"

function benchmarkIdentity(hashes: Record<string, string>): string {
  const identity = Object.fromEntries(
    [...BENCHMARK_IDENTITY_KEYS].map((key) => [key, hashes[key]]),
  )
  return createHash("sha256").update(JSON.stringify(identity)).digest("hex")
}

async function historicalBaselineIntegrityPath(): Promise<string> {
  const root = resolve(fileURLToPath(new URL("../..", import.meta.url)))
  return resolve(root, "data/classification-calibration/v1/historical-baseline-integrity-v1.2.json")
}

async function readHistoricalBaselineIntegrity(): Promise<HistoricalBaselineIntegrity> {
  const contents = await readFile(await historicalBaselineIntegrityPath(), "utf8")
  if (createHash("sha256").update(contents).digest("hex") !== HISTORICAL_INTEGRITY_SHA256) {
    throw new Error("Historical baseline integrity record changed")
  }
  const integrity = JSON.parse(contents) as unknown
  if (!isRecord(integrity) || integrity.schemaVersion !== "1.2"
    || typeof integrity.benchmarkIdentity !== "string"
    || !Array.isArray(integrity.immutableIdentityKeys)
    || typeof integrity.freezeManifestSha256 !== "string"
    || !isRecord(integrity.historicalBaseline)
    || !isRecord(integrity.originalRevisions)) {
    throw new Error("Historical baseline integrity record is invalid")
  }
  return integrity as unknown as HistoricalBaselineIntegrity
}

/**
 * Confirms the immutable V1.2 inputs and the byte-preserved historical results.
 * It reads only baseline artifact hashes and partition metadata from the output
 * JSON; it does not inspect held-out examples or recompute held-out metrics.
 */
export async function verifyHistoricalBaseline(
  corpusPath: string,
  approvalPath: string,
  freezePath: string,
): Promise<{ benchmarkIdentity: string; hashes: Record<string, string> }> {
  const freeze = JSON.parse(await readFile(resolve(freezePath), "utf8")) as unknown
  if (!isRecord(freeze) || freeze.schemaVersion !== "1.2" || freeze.status !== "FROZEN"
    || !isRecord(freeze.hashes)) throw new Error("A valid V1.2 benchmark freeze manifest is required")
  const frozenHashes = freeze.hashes
  const integrity = await readHistoricalBaselineIntegrity()
  const root = resolve(fileURLToPath(new URL("../..", import.meta.url)))
  const freezeSha = await sha256(resolve(freezePath))
  if (freezeSha !== integrity.freezeManifestSha256) {
    throw new Error("Historical freeze manifest changed")
  }
  const actual = await artifactHashes(corpusPath, approvalPath)
  const immutableKeys = [...BENCHMARK_IDENTITY_KEYS]
  if (JSON.stringify([...integrity.immutableIdentityKeys].sort())
    !== JSON.stringify([...immutableKeys].sort())) {
    throw new Error("Historical benchmark identity keys changed")
  }
  for (const key of immutableKeys) {
    if (typeof frozenHashes[key] !== "string" || frozenHashes[key] !== actual[key]) {
      throw new Error(`Frozen benchmark input hash mismatch: ${key}`)
    }
  }
  if (benchmarkIdentity(actual) !== integrity.benchmarkIdentity) {
    throw new Error("Historical benchmark identity mismatch")
  }

  const expectedRevisions = {
    classifier: frozenHashes.classifierRevision,
    evaluator: frozenHashes.evaluatorRevision,
    cli: frozenHashes.cli,
  }
  if (JSON.stringify(expectedRevisions) !== JSON.stringify(integrity.originalRevisions)) {
    throw new Error("Historical baseline revision evidence differs from the original freeze")
  }
  const baselineEntries = [
    integrity.historicalBaseline.calibration,
    integrity.historicalBaseline.heldOut,
  ]
  for (const entry of baselineEntries) {
    const outputPath = resolve(root, "data/classification-calibration/v1", entry.path)
    if (await sha256(outputPath) !== entry.sha256) {
      throw new Error(`Historical ${entry.partition} baseline output changed`)
    }
    const output = JSON.parse(await readFile(outputPath, "utf8")) as unknown
    if (!isRecord(output) || output.partition !== entry.partition
      || output.evaluatedExamples !== entry.evaluatedExamples
      || !isRecord(output.artifactHashes)
      || JSON.stringify(output.artifactHashes) !== JSON.stringify(frozenHashes)) {
      throw new Error(`Historical ${entry.partition} baseline revision evidence is invalid`)
    }
  }
  return { benchmarkIdentity: integrity.benchmarkIdentity, hashes: actual }
}

/**
 * Candidate mode ignores only the intentionally changed code revisions.
 * Every immutable benchmark/provenance/metric hash remains compared to V1.2.
 */
export async function verifyCandidateBenchmarkInputs(
  corpusPath: string,
  approvalPath: string,
  freezePath: string,
): Promise<{
  benchmarkIdentity: string
  hashes: Record<string, string>
  baselineRevisions: HistoricalBaselineIntegrity["originalRevisions"]
}> {
  const historical = await verifyHistoricalBaseline(corpusPath, approvalPath, freezePath)
  const integrity = await readHistoricalBaselineIntegrity()
  return { ...historical, baselineRevisions: integrity.originalRevisions }
}

export async function evaluateCandidateFile(
  corpusPath: string,
  approvalPath: string,
  freezePath: string,
): Promise<{
  evaluation: Evaluation
  benchmarkIdentity: string
  baselineRevisions: HistoricalBaselineIntegrity["originalRevisions"]
  candidateRevisions: { classifier: string; evaluator: string; cli: string }
}> {
  const absolute = resolve(corpusPath)
  const records = validateRecords(JSON.parse(await readFile(absolute, "utf8")) as unknown)
  validateCompleteBenchmark(records)
  const approval = JSON.parse(await readFile(resolve(approvalPath), "utf8")) as unknown
  validateBenchmarkAcceptance(records, approval)
  const verification = await verifyCandidateBenchmarkInputs(absolute, resolve(approvalPath), resolve(freezePath))
  return {
    evaluation: evaluate(records, "calibration"),
    benchmarkIdentity: verification.benchmarkIdentity,
    baselineRevisions: verification.baselineRevisions,
    candidateRevisions: {
      classifier: verification.hashes.classifierRevision!,
      evaluator: verification.hashes.evaluatorRevision!,
      cli: verification.hashes.cli!,
    },
  }
}

export async function verifyFrozenArtifacts(
  corpusPath: string,
  approvalPath: string,
  freezePath: string,
): Promise<Record<string, string>> {
  const freeze = JSON.parse(await readFile(freezePath, "utf8")) as unknown
  if (!isRecord(freeze) || freeze.schemaVersion !== "1.2" || freeze.status !== "FROZEN"
    || !isRecord(freeze.hashes)) throw new Error("A valid V1.2 benchmark freeze manifest is required")
  const frozenHashes = freeze.hashes
  const actual = await artifactHashes(corpusPath, approvalPath)
  const expectedKeys = Object.keys(actual).sort()
  const frozenKeys = Object.keys(frozenHashes).sort()
  const lifecycleCompatibility = JSON.parse(await readFile(resolve(
    fileURLToPath(new URL("../..", import.meta.url)),
    "data/classification-calibration/v1/benchmark-freeze-lifecycle-compat-v1.2.json",
  ), "utf8")) as unknown
  const compatibleEvaluatorRevision = isRecord(lifecycleCompatibility)
    && lifecycleCompatibility.schemaVersion === "1.2"
    && lifecycleCompatibility.reason === "freeze_verification_lifecycle_correction"
    && lifecycleCompatibility.originalEvaluatorRevision === frozenHashes.evaluatorRevision
    && lifecycleCompatibility.correctedEvaluatorRevision === actual.evaluatorRevision
  const mismatches = expectedKeys.filter((key) => {
    if (key === "storyAndThresholds") return false
    if (key === "evaluatorRevision" && compatibleEvaluatorRevision) return false
    return frozenHashes[key] !== actual[key]
  })
  // The complete Story hash is retained as historical evidence. Lifecycle
  // edits are allowed, while the independent metric-contract hash remains
  // strict. The evaluator exception is pinned to one recorded verifier-only
  // correction; subsequent evaluator changes do not match that revision.
  if (JSON.stringify(expectedKeys) !== JSON.stringify(frozenKeys)
    || mismatches.length > 0) {
    throw new Error("Frozen benchmark artifact hash mismatch; evaluation refused")
  }
  return actual
}
