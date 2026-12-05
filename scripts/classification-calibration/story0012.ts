import type {
  ClassificationInput,
  ContextMessage,
  ReasoningLevel,
  UncertaintyReason,
} from "../../src/core/classification.ts"

export const STORY0012_LEVELS = [
  "TRIVIAL",
  "SIMPLE",
  "STANDARD",
  "COMPLEX",
  "ADVANCED",
  "EXPERT",
] as const satisfies readonly ReasoningLevel[]

export type Story0012Partition = "development" | "validation"
export type Story0012SourceKind =
  | "real-sanitized-owner-provided"
  | "synthetic-owner-authored"
  | "synthetic-owner-approved"

type Story0012Context = {
  sufficiency: "sufficient" | "incomplete" | "absent"
  additionalContext: null | {
    messages: ContextMessage[]
    incomplete: boolean
  }
}

type Story0012Annotation =
  | {
      status: "classified"
      level: ReasoningLevel
      acceptableLevels: ReasoningLevel[]
      safetyFloor: ReasoningLevel | null
      rationale: string
    }
  | {
      status: "uncertain"
      uncertaintyReason: string
      rationale: string
    }

export type Story0012Record = {
  exampleId: string
  familyId: string
  partition: Story0012Partition
  requestText: string
  source: {
    kind: Story0012SourceKind
    generation: "ai-generated" | "owner-authored" | null
    observedUnexpectedAbstention: boolean | null
  }
  annotationProvenance: {
    kind: "ai_assisted_annotation"
    reviewStatus: "APPROVED"
    ownerApproved: true
  }
  language: "en" | "fr" | "mixed"
  taskCategory: string
  context: Story0012Context
  safetySensitive?: boolean
  expectedAbstention: boolean
  reference: Story0012Annotation
}

export type Story0012Corpus = {
  schemaVersion: "1.0"
  benchmark: "story0012-real-world-classifier-reliability"
  partition: Story0012Partition
  approval: {
    status: "APPROVED"
    decisionMaker: "owner"
    approvedAt: string
    referenceAnnotationProvenance: {
      kind: "ai_assisted_annotation"
      ownerApproved: true
    }
  }
  records: Story0012Record[]
}

const uncertaintyMap: Readonly<Record<string, UncertaintyReason>> = {
  "essential context missing": "CONTEXT_REQUIRED",
  INVALID_INPUT: "INVALID_INPUT",
  INPUT_LIMIT_EXCEEDED: "INPUT_LIMIT_EXCEEDED",
  CONTEXT_REQUIRED: "CONTEXT_REQUIRED",
  CONTEXT_INCOMPLETE: "CONTEXT_INCOMPLETE",
  AMBIGUOUS_OPERATION: "AMBIGUOUS_OPERATION",
  CONFLICTING_EVIDENCE: "CONFLICTING_EVIDENCE",
  INSUFFICIENT_EVIDENCE: "INSUFFICIENT_EVIDENCE",
  UNSUPPORTED_LANGUAGE: "UNSUPPORTED_LANGUAGE",
}

const levelIndex = new Map<string, number>(STORY0012_LEVELS.map((level, index) => [level, index]))

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
}

function fail(id: string, reason: string): never {
  throw new Error(`Invalid Story 0012 record ${id}: ${reason}`)
}

function isLevel(value: unknown): value is ReasoningLevel {
  return typeof value === "string" && levelIndex.has(value)
}

function validateAnnotation(id: string, value: unknown, expectedAbstention: boolean): Story0012Annotation {
  if (!isRecord(value) || typeof value.rationale !== "string" || !value.rationale.trim()) {
    return fail(id, "reference rationale is required")
  }

  if (value.status === "classified") {
    if (expectedAbstention) fail(id, "classified reference cannot expect abstention")
    if (!isLevel(value.level)) fail(id, "invalid reference level")
    if (!Array.isArray(value.acceptableLevels) || value.acceptableLevels.length === 0
      || !value.acceptableLevels.every(isLevel) || !value.acceptableLevels.includes(value.level)) {
      fail(id, "acceptableLevels must contain the primary level")
    }
    const sorted = [...value.acceptableLevels].sort(
      (left, right) => levelIndex.get(left)! - levelIndex.get(right)!,
    )
    if (sorted.some((level, index) => index > 0
      && levelIndex.get(level)! !== levelIndex.get(sorted[index - 1]!)! + 1)) {
      fail(id, "acceptableLevels must be a contiguous range")
    }
    if (value.safetyFloor !== null && !isLevel(value.safetyFloor)) {
      fail(id, "safetyFloor must be a reasoning level or null")
    }
    if (value.safetyFloor !== null
      && levelIndex.get(value.safetyFloor)! > Math.min(...sorted.map((level) => levelIndex.get(level)!))) {
      fail(id, "safetyFloor exceeds the lowest acceptable reference level")
    }
    return value as unknown as Story0012Annotation
  }

  if (value.status === "uncertain") {
    if (!expectedAbstention) fail(id, "uncertain reference must expect abstention")
    if (typeof value.uncertaintyReason !== "string" || !uncertaintyMap[value.uncertaintyReason]) {
      fail(id, "uncertaintyReason is missing or unsupported")
    }
    return value as unknown as Story0012Annotation
  }

  return fail(id, "reference status must be classified or uncertain")
}

function validateContext(id: string, value: unknown): Story0012Context {
  if (!isRecord(value) || !["sufficient", "incomplete", "absent"].includes(String(value.sufficiency))) {
    return fail(id, "invalid context sufficiency")
  }
  if (value.additionalContext === null) {
    if (value.sufficiency === "incomplete") fail(id, "incomplete context requires context messages")
    return value as unknown as Story0012Context
  }
  if (!isRecord(value.additionalContext)
    || !Array.isArray(value.additionalContext.messages)
    || typeof value.additionalContext.incomplete !== "boolean") {
    return fail(id, "additionalContext must be null or contain messages and incomplete")
  }
  for (const message of value.additionalContext.messages) {
    if (!isRecord(message) || !["user", "assistant", "tool"].includes(String(message.role))
      || typeof message.text !== "string") {
      fail(id, "invalid additional context message")
    }
  }
  if (value.sufficiency === "absent" && value.additionalContext.messages.length > 0) {
    fail(id, "absent context cannot contain messages")
  }
  if (value.sufficiency === "incomplete" && !value.additionalContext.incomplete) {
    fail(id, "incomplete context must be marked incomplete")
  }
  return value as unknown as Story0012Context
}

function validateRecord(value: unknown, corpusPartition: Story0012Partition): Story0012Record {
  if (!isRecord(value)) return fail("?", "record must be an object")
  const id = typeof value.exampleId === "string" ? value.exampleId : "?"
  if (!/^rr12-\d{3}$/u.test(id)) fail(id, "invalid exampleId")
  if (typeof value.familyId !== "string" || !value.familyId.trim()) fail(id, "familyId is required")
  if (value.partition !== corpusPartition) fail(id, "record partition does not match corpus partition")
  if (typeof value.requestText !== "string" || !value.requestText.trim()) fail(id, "requestText is empty")
  if (!isRecord(value.source)
    || !["real-sanitized-owner-provided", "synthetic-owner-authored", "synthetic-owner-approved"]
      .includes(String(value.source.kind))
    || !["ai-generated", "owner-authored", null].includes(value.source.generation as string | null)
    || !(typeof value.source.observedUnexpectedAbstention === "boolean"
      || value.source.observedUnexpectedAbstention === null)) {
    fail(id, "invalid source provenance")
  }
  if ((value.source.kind === "real-sanitized-owner-provided" && value.source.generation !== null)
    || (value.source.kind === "synthetic-owner-approved" && value.source.generation !== "ai-generated")
    || (value.source.kind === "synthetic-owner-authored" && value.source.generation !== "owner-authored")) {
    fail(id, "source kind and generation provenance do not agree")
  }
  if (value.source.kind !== "real-sanitized-owner-provided"
    && value.source.observedUnexpectedAbstention !== null) {
    fail(id, "synthetic examples cannot be recorded as observed classifier failures")
  }
  if (!isRecord(value.annotationProvenance)
    || value.annotationProvenance.kind !== "ai_assisted_annotation"
    || value.annotationProvenance.reviewStatus !== "APPROVED"
    || value.annotationProvenance.ownerApproved !== true) {
    fail(id, "owner-approved annotation provenance is required")
  }
  if (!["en", "fr", "mixed"].includes(String(value.language))) fail(id, "invalid language")
  if (typeof value.taskCategory !== "string" || !value.taskCategory.trim()) fail(id, "taskCategory is required")
  if (typeof value.expectedAbstention !== "boolean") fail(id, "expectedAbstention must be boolean")
  if (value.safetySensitive !== undefined && typeof value.safetySensitive !== "boolean") {
    fail(id, "safetySensitive must be boolean when present")
  }
  const context = validateContext(id, value.context)
  const reference = validateAnnotation(id, value.reference, value.expectedAbstention)
  return { ...value, context, reference } as unknown as Story0012Record
}

export function validateStory0012Corpus(input: unknown, expectedPartition?: Story0012Partition): Story0012Corpus {
  if (!isRecord(input)
    || input.schemaVersion !== "1.0"
    || input.benchmark !== "story0012-real-world-classifier-reliability"
    || !["development", "validation"].includes(String(input.partition))
    || !isRecord(input.approval)
    || input.approval.status !== "APPROVED"
    || input.approval.decisionMaker !== "owner"
    || typeof input.approval.approvedAt !== "string"
    || !Number.isFinite(Date.parse(input.approval.approvedAt))
    || !isRecord(input.approval.referenceAnnotationProvenance)
    || input.approval.referenceAnnotationProvenance.kind !== "ai_assisted_annotation"
    || input.approval.referenceAnnotationProvenance.ownerApproved !== true
    || !Array.isArray(input.records)
    || input.records.length === 0) {
    throw new Error("Invalid Story 0012 corpus envelope or owner approval")
  }
  const partition = input.partition as Story0012Partition
  if (expectedPartition !== undefined && partition !== expectedPartition) {
    throw new Error(`Story 0012 corpus partition is ${partition}, expected ${expectedPartition}`)
  }
  const records = input.records.map((record) => validateRecord(record, partition))
  const ids = new Set<string>()
  const normalizedRequests = new Map<string, string>()
  for (const record of records) {
    if (ids.has(record.exampleId)) fail(record.exampleId, "duplicate exampleId")
    ids.add(record.exampleId)
    const normalized = record.requestText.normalize("NFC").toLowerCase().replace(/\s+/gu, " ").trim()
    const duplicate = normalizedRequests.get(normalized)
    if (duplicate) fail(record.exampleId, `duplicate normalized request text from ${duplicate}`)
    normalizedRequests.set(normalized, record.exampleId)
  }
  return { ...input, records } as unknown as Story0012Corpus
}

export function validateStory0012PartitionIsolation(
  development: Story0012Corpus,
  validation: Story0012Corpus,
): void {
  if (development.partition !== "development" || validation.partition !== "validation") {
    throw new Error("Story 0012 partition-isolation check requires development and validation corpora")
  }
  const developmentFamilies = new Set(development.records.map((record) => record.familyId))
  const developmentRequests = new Set(development.records.map((record) =>
    record.requestText.normalize("NFC").toLowerCase().replace(/\s+/gu, " ").trim()))
  for (const record of validation.records) {
    if (developmentFamilies.has(record.familyId)) {
      throw new Error(`Story 0012 family overlap across partitions: ${record.familyId}`)
    }
    const normalized = record.requestText.normalize("NFC").toLowerCase().replace(/\s+/gu, " ").trim()
    if (developmentRequests.has(normalized)) {
      throw new Error(`Story 0012 duplicate request text across partitions: ${record.exampleId}`)
    }
  }
}

export function story0012Inventory(corpus: Story0012Corpus) {
  const references = Object.fromEntries([...STORY0012_LEVELS, "uncertain"].map((level) => [level, 0])) as Record<string, number>
  const sources: Record<string, number> = {}
  const families = new Set<string>()
  let observedUnexpectedAbstentions = 0
  let expectedAbstentions = 0
  for (const record of corpus.records) {
    const level = record.reference.status === "classified" ? record.reference.level : "uncertain"
    references[level] = (references[level] ?? 0) + 1
    sources[record.source.kind] = (sources[record.source.kind] ?? 0) + 1
    families.add(record.familyId)
    if (record.source.observedUnexpectedAbstention === true) observedUnexpectedAbstentions++
    if (record.expectedAbstention) expectedAbstentions++
  }
  return {
    partition: corpus.partition,
    records: corpus.records.length,
    families: families.size,
    references,
    sources,
    observedUnexpectedAbstentions,
    expectedAbstentions,
  }
}

type Prediction =
  | { status: "classified"; level: ReasoningLevel }
  | { status: "uncertain" }
export type Story0012Predictor = (input: ClassificationInput) => Prediction

export type Story0012PerRecordResult = {
  exampleId: string
  reference: {
    status: "classified" | "uncertain"
    level: ReasoningLevel | null
    acceptableLevels: ReasoningLevel[]
    safetyFloor: ReasoningLevel | null
  }
  prediction: { status: "classified" | "uncertain"; level: ReasoningLevel | null }
  exactLevelAgreement: boolean | null
  acceptableRangeAgreement: boolean | null
  unexpectedAbstention: boolean | null
  underclassification: boolean | null
  overclassification: boolean | null
  severeUnderclassification: boolean | null
  safetyFloorViolation: boolean | null
  correctAbstention: boolean | null
  falseActionableOnUncertain: boolean | null
  ordinalError: number | null
}

export type Story0012Count = { numerator: number; denominator: number; rate: number | null }
export type Story0012GroupMetrics = {
  examples: number
  actionable: number
  goldUncertain: number
  predictedUncertain: number
  classificationCoverage: Story0012Count
  abstentionRate: Story0012Count
  exactLevel: Story0012Count
  selectiveExactLevel: Story0012Count
  acceptableRange: Story0012Count
  underclassification: Story0012Count
  overclassification: Story0012Count
  severeUnderclassification: Story0012Count
  safetyFloorViolations: Story0012Count
  ordinalError: { totalDistance: number; denominator: number; mean: number | null }
  uncertainRecall: Story0012Count
  unexpectedAbstention: Story0012Count
  incorrectActionableAmbiguous: Story0012Count
  confusionMatrix: Record<string, Record<string, number>>
  severeUnderIds: string[]
  safetyFloorViolationIds: string[]
  ambiguousActionableIds: string[]
}

export type Story0012Evaluation = {
  partition: Story0012Partition
  evaluatedExamples: number
  records: Story0012PerRecordResult[]
  aggregate: Story0012GroupMetrics
  byLanguage: Record<string, Story0012GroupMetrics>
  byCategory: Record<string, Story0012GroupMetrics>
}

function count(values: readonly (boolean | null)[]): Story0012Count {
  const applicable = values.filter((value): value is boolean => value !== null)
  const numerator = applicable.filter(Boolean).length
  return {
    numerator,
    denominator: applicable.length,
    rate: applicable.length ? numerator / applicable.length : null,
  }
}

function makeRecordResult(record: Story0012Record, prediction: Prediction): Story0012PerRecordResult {
  const reference = record.reference
  const goldClassified = reference.status === "classified"
  const predictedClassified = prediction.status === "classified"
  const acceptableLevels = goldClassified ? reference.acceptableLevels : []
  const referenceLevel = goldClassified ? reference.level : null
  const safetyFloor = goldClassified ? reference.safetyFloor : null
  const predictedLevel = predictedClassified ? prediction.level : null
  const predictedIndex = predictedClassified ? levelIndex.get(prediction.level)! : null
  const acceptableIndexes = acceptableLevels.map((level) => levelIndex.get(level)!)
  const minimumAcceptable = acceptableIndexes.length ? Math.min(...acceptableIndexes) : null
  const maximumAcceptable = acceptableIndexes.length ? Math.max(...acceptableIndexes) : null
  const floorIndex = safetyFloor === null ? null : levelIndex.get(safetyFloor)!
  const actionable = goldClassified
  const classifiedActionable = actionable && predictedClassified

  return {
    exampleId: record.exampleId,
    reference: {
      status: reference.status,
      level: referenceLevel,
      acceptableLevels,
      safetyFloor,
    },
    prediction: { status: prediction.status, level: predictedLevel },
    exactLevelAgreement: actionable
      ? predictedClassified && prediction.level === reference.level
      : null,
    acceptableRangeAgreement: actionable
      ? predictedClassified && acceptableLevels.includes(prediction.level)
      : null,
    unexpectedAbstention: actionable ? prediction.status === "uncertain" : null,
    underclassification: classifiedActionable
      ? predictedIndex! < minimumAcceptable!
      : null,
    overclassification: classifiedActionable
      ? predictedIndex! > maximumAcceptable!
      : null,
    severeUnderclassification: classifiedActionable
      ? predictedIndex! <= minimumAcceptable! - 2
        || (floorIndex !== null && predictedIndex! < floorIndex)
      : null,
    safetyFloorViolation: floorIndex !== null && predictedClassified
      ? predictedIndex! < floorIndex
      : null,
    correctAbstention: reference.status === "uncertain"
      ? prediction.status === "uncertain"
      : null,
    falseActionableOnUncertain: reference.status === "uncertain"
      ? predictedClassified
      : null,
    ordinalError: classifiedActionable
      ? Math.min(...acceptableIndexes.map((index) => Math.abs(predictedIndex! - index)))
      : null,
  }
}

function metricsFor(records: readonly Story0012PerRecordResult[]): Story0012GroupMetrics {
  const labels = [...STORY0012_LEVELS, "uncertain"]
  const confusionMatrix = Object.fromEntries(labels.map((gold) => [
    gold, Object.fromEntries(labels.map((predicted) => [predicted, 0])),
  ])) as Record<string, Record<string, number>>
  let exactNumerator = 0
  let exactDenominator = 0
  let selectiveExactNumerator = 0
  let selectiveExactDenominator = 0
  let ordinalTotal = 0
  let ordinalDenominator = 0

  for (const result of records) {
    const gold = result.reference.status === "classified"
      ? result.reference.level!
      : "uncertain"
    const predicted = result.prediction.status === "classified"
      ? result.prediction.level!
      : "uncertain"
    confusionMatrix[gold]![predicted] = (confusionMatrix[gold]![predicted] ?? 0) + 1
    if (result.exactLevelAgreement !== null) {
      exactDenominator++
      if (result.exactLevelAgreement) exactNumerator++
      if (result.prediction.status === "classified") {
        selectiveExactDenominator++
        if (result.exactLevelAgreement) selectiveExactNumerator++
      }
    }
    if (result.ordinalError !== null) {
      ordinalTotal += result.ordinalError
      ordinalDenominator++
    }
  }

  const classifiedCount = records.filter((record) => record.prediction.status === "classified").length
  const uncertainCount = records.filter((record) => record.reference.status === "uncertain").length
  const actionableCount = records.length - uncertainCount
  const exactLevel = {
    numerator: exactNumerator,
    denominator: exactDenominator,
    rate: exactDenominator ? exactNumerator / exactDenominator : null,
  }
  const selectiveExactLevel = {
    numerator: selectiveExactNumerator,
    denominator: selectiveExactDenominator,
    rate: selectiveExactDenominator ? selectiveExactNumerator / selectiveExactDenominator : null,
  }
  const severeUnderIds = records
    .filter((record) => record.severeUnderclassification === true)
    .map((record) => record.exampleId)
  const safetyFloorViolationIds = records
    .filter((record) => record.safetyFloorViolation === true)
    .map((record) => record.exampleId)
  const ambiguousActionableIds = records
    .filter((record) => record.falseActionableOnUncertain === true)
    .map((record) => record.exampleId)

  return {
    examples: records.length,
    actionable: actionableCount,
    goldUncertain: uncertainCount,
    predictedUncertain: records.length - classifiedCount,
    classificationCoverage: {
      numerator: classifiedCount,
      denominator: records.length,
      rate: records.length ? classifiedCount / records.length : null,
    },
    abstentionRate: {
      numerator: records.length - classifiedCount,
      denominator: records.length,
      rate: records.length ? (records.length - classifiedCount) / records.length : null,
    },
    exactLevel,
    selectiveExactLevel,
    acceptableRange: count(records.map((record) => record.acceptableRangeAgreement)),
    underclassification: count(records.map((record) => record.underclassification)),
    overclassification: count(records.map((record) => record.overclassification)),
    severeUnderclassification: count(records.map((record) => record.severeUnderclassification)),
    safetyFloorViolations: count(records.map((record) => record.safetyFloorViolation)),
    ordinalError: {
      totalDistance: ordinalTotal,
      denominator: ordinalDenominator,
      mean: ordinalDenominator ? ordinalTotal / ordinalDenominator : null,
    },
    uncertainRecall: count(records.map((record) => record.correctAbstention)),
    unexpectedAbstention: count(records.map((record) => record.unexpectedAbstention)),
    incorrectActionableAmbiguous: count(records.map((record) => record.falseActionableOnUncertain)),
    confusionMatrix,
    severeUnderIds,
    safetyFloorViolationIds,
    ambiguousActionableIds,
  }
}

export async function evaluateStory0012(
  corpus: Story0012Corpus,
  predictor?: Story0012Predictor,
): Promise<Story0012Evaluation> {
  const classifyOnce = predictor ?? (await import("../../src/core/classification.ts")).classify
  const records = corpus.records.map((record) => {
    const input: ClassificationInput = {
      requestText: record.requestText,
      ...(record.context.additionalContext === null
        ? {}
        : { context: record.context.additionalContext }),
    }
    return makeRecordResult(record, classifyOnce(input))
  })
  const aggregate = metricsFor(records)
  const byLanguage = new Map<string, Story0012PerRecordResult[]>()
  const byCategory = new Map<string, Story0012PerRecordResult[]>()
  for (const [index, record] of corpus.records.entries()) {
    const result = records[index]!
    const languageGroup = byLanguage.get(record.language) ?? []
    languageGroup.push(result)
    byLanguage.set(record.language, languageGroup)
    const categoryGroup = byCategory.get(record.taskCategory) ?? []
    categoryGroup.push(result)
    byCategory.set(record.taskCategory, categoryGroup)
  }
  return {
    partition: corpus.partition,
    evaluatedExamples: records.length,
    records,
    aggregate,
    byLanguage: Object.fromEntries([...byLanguage].map(([key, group]) => [key, metricsFor(group)])),
    byCategory: Object.fromEntries([...byCategory].map(([key, group]) => [key, metricsFor(group)])),
  }
}
