/**
 * Story 0016: shared task assessment contract, context availability, dimensions, and projection
 * equivalence with `classify()`. The equivalence harness compares two implementations on the same
 * inputs and computes no quality metric (decision D6).
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import test from "node:test"
import { classify, type ClassificationInput, type ContextMessage } from "../../src/core/classification.ts"
import { assessTask, type TaskAssessment, type TaskAssessmentInput } from "../../src/core/task-assessment.ts"

const ROOT = resolve(import.meta.dirname, "../..")
const request = (text: string): TaskAssessmentInput => ({ request: { text } })

function assertEquivalent(input: TaskAssessmentInput, legacy: ClassificationInput, label: string): void {
  const assessment = assessTask(input)
  const result = classify(legacy)
  assert.equal(assessment.status === "assessed" ? "classified" : "uncertain", result.status, label)
  assert.equal(assessment.level, result.status === "classified" ? result.level : undefined, label)
  assert.equal(assessment.confidence, result.confidence, label)
  assert.deepEqual(assessment.uncertaintyReasons, result.uncertaintyReasons, label)
  assert.deepEqual(assessment.signals, result.signals, label)
}

/** Double-quoted string literals of a test source: every classifier unit-test input is one of them. */
function stringLiterals(path: string): string[] {
  const source = readFileSync(join(ROOT, path), "utf8")
  const literals = new Set<string>()
  for (const match of source.matchAll(/"((?:[^"\\\n]|\\.)*)"/gu)) {
    try {
      const value = JSON.parse(`"${match[1]}"`) as string
      if (value.trim().length >= 2) literals.add(value)
    } catch {
      // Not a JSON-compatible literal; such strings are not classifier inputs.
    }
  }
  return [...literals]
}

function corpusTexts(): string[] {
  const v12 = JSON.parse(readFileSync(join(ROOT, "data/classification-calibration/v1/reference-corpus-v1.2.json"), "utf8")) as Array<{ requestText: string }>
  const story0012 = JSON.parse(readFileSync(join(ROOT, "data/classification-calibration/story0012/regression-corpus-v1.json"), "utf8")) as { records: Array<{ requestText: string }> }
  return [...v12.map((record) => record.requestText), ...story0012.records.map((record) => record.requestText)]
}

test("contract: versioned, text-free, with explicit input defaults", () => {
  const text = "Audit the payment service for SQL injection and privilege escalation"
  const assessment = assessTask(request(text))
  assert.equal(assessment.schemaVersion, 1)
  assert.equal(assessment.status, "assessed")
  assert.deepEqual(assessment.inputs, { conversation: "unavailable", turn: "unknown", attachments: "unknown" })
  const serialized = JSON.stringify(assessment).toLowerCase()
  for (const word of ["payment", "injection", "escalation"]) assert.ok(!serialized.includes(word), word)
})

test("projection equivalence over unit-test, invariant, and corpus inputs (identity only)", () => {
  const texts = new Set<string>([
    ...stringLiterals("tests/core/classification.test.ts"),
    ...stringLiterals("tests/core/classification-invariants.test.ts"),
    ...corpusTexts(),
  ])
  assert.ok(texts.size > 400, `expected a broad input set, got ${texts.size}`)
  for (const text of texts) assertEquivalent(request(text), { requestText: text }, text.slice(0, 80))
})

test("projection equivalence with provided and partial conversation context", () => {
  const priors = corpusTexts().slice(0, 40)
  const followUps = ["continue", "ok", "do it", "why?", "Merci", "Analyse le fichier de configuration joint et corrige les erreurs."]
  let compared = 0
  for (const prior of priors) {
    const messages: ContextMessage[] = [
      { role: "user", text: prior.slice(0, 1500) },
      { role: "assistant", text: "Understood; starting with the first step." },
    ]
    for (const followUp of followUps) {
      assertEquivalent(
        { request: { text: followUp }, conversation: { availability: "provided", value: messages } },
        { requestText: followUp, context: { messages, incomplete: false } },
        `provided: ${followUp}`,
      )
      assertEquivalent(
        { request: { text: followUp }, conversation: { availability: "partial", reason: "truncated", value: messages } },
        { requestText: followUp, context: { messages, incomplete: true } },
        `partial: ${followUp}`,
      )
      compared += 2
    }
  }
  assert.equal(compared, 480)
})

test("context availability: unavailable is never resolved; partial and provided are reported", () => {
  const prior: ContextMessage[] = [{ role: "user", text: "Audit the authorization boundaries of the multi-tenant API." }]
  const unavailable = assessTask(request("continue"))
  assert.equal(unavailable.status, "uncertain")
  assert.equal(unavailable.contextDependency, "required_unavailable")
  assert.deepEqual(unavailable.uncertaintyReasons, ["CONTEXT_REQUIRED"])

  const explicit = assessTask({ request: { text: "continue" }, conversation: { availability: "unavailable" } })
  assert.equal(explicit.contextDependency, "required_unavailable")

  const provided = assessTask({ request: { text: "continue" }, conversation: { availability: "provided", value: prior } })
  assert.equal(provided.status, "assessed")
  assert.equal(provided.contextDependency, "resolved")
  assert.equal(provided.inputs.conversation, "provided")

  const partial = assessTask({ request: { text: "continue" }, conversation: { availability: "partial", reason: "compacted", value: prior } })
  assert.equal(partial.status, "uncertain")
  assert.equal(partial.contextDependency, "required_partial")
  assert.deepEqual(partial.uncertaintyReasons, ["CONTEXT_INCOMPLETE"])

  const insufficient = assessTask({ request: { text: "continue" }, conversation: { availability: "provided", value: [] } })
  assert.equal(insufficient.contextDependency, "required_unresolved")

  const standalonePartial = assessTask({ request: { text: "Fix the login bug" }, conversation: { availability: "partial", reason: "budget", value: prior } })
  assert.equal(standalonePartial.status, "assessed")
  assert.ok(standalonePartial.confidenceLimiters.includes("context_partial"))
  assert.equal(standalonePartial.inputs.conversation, "partial")
})

test("invalid layers and input bounds behave as in classify()", () => {
  const invalid: unknown[] = [
    undefined,
    null,
    {},
    { request: "text" },
    { request: { text: 42 } },
    { request: { text: "Fix the login bug" }, conversation: { availability: "provided" } },
    { request: { text: "Fix the login bug" }, conversation: { availability: "partial", value: [] } },
    { request: { text: "Fix the login bug" }, conversation: { availability: "maybe", value: [] } },
    { request: { text: "Fix the login bug" }, turn: { kind: "first" } },
    { request: { text: "Fix the login bug" }, attachments: "some" },
    { request: { text: "Fix the login bug" }, activeTask: { availability: "provided" } },
    { request: { text: "Fix the login bug" }, execution: "unavailable" },
  ]
  for (const input of invalid) {
    const assessment = assessTask(input)
    assert.equal(assessment.status, "uncertain", JSON.stringify(input))
    assert.deepEqual(assessment.uncertaintyReasons, ["INVALID_INPUT"], JSON.stringify(input))
    assert.equal(assessment.level, undefined)
  }
  assertEquivalent(request("a".repeat(16_385)), { requestText: "a".repeat(16_385) }, "request bound")
  assert.deepEqual(assessTask(request("a".repeat(16_385))).uncertaintyReasons, ["INPUT_LIMIT_EXCEEDED"])
  const oversized: ContextMessage[] = [{ role: "user", text: "x".repeat(4_097) }]
  assertEquivalent(
    { request: { text: "continue" }, conversation: { availability: "provided", value: oversized } },
    { requestText: "continue", context: { messages: oversized, incomplete: false } },
    "context bound",
  )
  assertEquivalent(
    { request: { text: "continue" }, conversation: { availability: "provided", value: [{ role: "system", text: "x" }] as never } },
    { requestText: "continue", context: { messages: [{ role: "system", text: "x" }] as never, incomplete: false } },
    "invalid message",
  )
})

test("turn, attachment, and reserved layers are reported but do not change the assessment (D3)", () => {
  const base = assessTask(request("Delete the old user records"))
  const layered = assessTask({
    request: { text: "Delete the old user records" },
    turn: { kind: "continuation" },
    attachments: "present",
    activeTask: { availability: "unavailable" },
    execution: { availability: "unavailable" },
  })
  assert.deepEqual({ ...layered, inputs: base.inputs }, base)
  assert.deepEqual(layered.inputs, { conversation: "unavailable", turn: "continuation", attachments: "present" })
})

test("dimensions: task type, scope, risks, and reasoning demand", () => {
  const cases: Array<[string, Partial<TaskAssessment>]> = [
    ["Merci", { taskType: "acknowledgement", reasoningDemand: "minimal", level: "TRIVIAL" }],
    ["Hi!", { taskType: "greeting", reasoningDemand: "minimal" }],
    ["Quelle commande Linux affiche l'espace disque disponible ?", { taskType: "fact", reasoningDemand: "low" }],
    ["Format this JSON.", { taskType: "transform", reasoningDemand: "low", scope: "single" }],
    ["Explain the meaning of tenant isolation in one or two sentences.", { taskType: "explain", reasoningDemand: "low" }],
    ["Refactor the sync module", { taskType: "implement", reasoningDemand: "moderate", scope: "single", risks: [] }],
    ["Write a script that deletes the legacy tables", { taskType: "implement", reasoningDemand: "moderate", risks: ["data_loss"], level: "ADVANCED" }],
    ["Investigate the memory leak in the export worker", { taskType: "debug", reasoningDemand: "high" }],
    [
      "implement tenant isolation across the billing and auth services with a rollback plan",
      // Story 0019 W2: interacting constraints (isolation plus rollback) need deliberation.
      { taskType: "implement", reasoningDemand: "high", scope: "multicomponent", risks: ["security"] },
    ],
    ["Audit the payment service for privilege escalation", { taskType: "audit", reasoningDemand: "high", risks: ["security"] }],
    [
      "Verify scheduler ownership invariants across worker crashes, lease expiry, network partitions, and clock divergence; derive counterexamples and fault-injection tests.",
      { taskType: "verify", reasoningDemand: "very_high", level: "EXPERT" },
    ],
    ["Fix the race condition in the payment worker", { risks: ["concurrency"] }],
  ]
  for (const [text, expected] of cases) {
    const assessment = assessTask(request(text))
    for (const [key, value] of Object.entries(expected)) {
      assert.deepEqual(assessment[key as keyof TaskAssessment], value, `${text}: ${key}`)
    }
  }
  const uncertain = assessTask(request("Audit and formally prove this authorization protocol."))
  assert.equal(uncertain.status, "uncertain")
  assert.equal(uncertain.taskType, "unknown")
  assert.equal(uncertain.reasoningDemand, undefined)
})

test("confidence limiters name each Story 0015 confidence cap", () => {
  const cases: Array<[string, string]> = [
    ["Fix the typo in the README title.", "repair_demotion"],
    ["Translate this paragraph and then implement the CLI flag it describes.", "precedence"],
    ["ok, implement tenant isolation across the billing and auth services with a rollback plan", "acknowledgement_prefix"],
    ["Mettre à jour le guide pour remplacer l'ancienne commande par la nouvelle.", "document_edit"],
    ["Extract the billing logic into a separate service.", "restructuring"],
  ]
  for (const [text, limiter] of cases) {
    const assessment = assessTask(request(text))
    assert.equal(assessment.status, "assessed", text)
    assert.ok(assessment.confidenceLimiters.includes(limiter as never), `${text}: ${assessment.confidenceLimiters.join(",")}`)
    assert.notEqual(assessment.confidence, "HIGH", text)
  }
  assert.deepEqual(assessTask(request("Audit the payment service for privilege escalation")).confidenceLimiters, [])
  assert.deepEqual(assessTask(request("continue")).confidenceLimiters, [])
})
