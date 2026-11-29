import assert from "node:assert/strict"
import test from "node:test"
import {
  classify,
  REASONING_LEVELS,
  type ClassificationInput,
  type ClassificationResult,
  type SignalCode,
  type UncertainResult,
} from "../../src/core/classification.ts"

const uncertainConfidence = (result: UncertainResult): "LOW" => result.confidence

const level = (input: ClassificationInput) => {
  const result = classify(input)
  assert.equal(result.status, "classified")
  return result
}

const uncertain = (input: unknown) => {
  const result = classify(input as ClassificationInput)
  assert.equal(result.status, "uncertain")
  assert.equal("level" in result, false)
  assert.equal(result.confidence, "LOW")
  return result
}

test("exports the approved six ordered reasoning levels", () => {
  assert.deepEqual(REASONING_LEVELS, ["TRIVIAL", "SIMPLE", "STANDARD", "COMPLEX", "ADVANCED", "EXPERT"])
})

test("classifies the bilingual representative operation bands", () => {
  const cases: Array<[string, string]> = [
    ["Hi!", "TRIVIAL"],
    ["Merci, c’est clair.", "TRIVIAL"],
    ["Quelle est la capitale du Pérou?", "SIMPLE"],
    ["Translate this long security policy into English; preserve headings.", "SIMPLE"],
    ["Format this large code block using the existing style.", "SIMPLE"],
    ["Add a null check to this one function.", "STANDARD"],
    ["Explain what this short function returns.", "STANDARD"],
    ["Fix this stack trace in the parser and add a regression test.", "COMPLEX"],
    ["Why can this check-then-write race double-charge concurrent requests?", "ADVANCED"],
    ["Audit this authentication flow for privilege escalation across the API and worker trust boundary.", "ADVANCED"],
    ["Compare these two cache designs for consistency, operational risk, and migration cost.", "COMPLEX"],
    ["Conçois une migration sans interruption, avec retour arrière et vérification des invariants entre les deux schémas.", "ADVANCED"],
    ["Prove this protocol preserves authorization across retries, key rotation, and concurrent revocation.", "EXPERT"],
  ]
  for (const [requestText, expected] of cases) assert.equal(level({ requestText }).level, expected, requestText)
})

test("separates requested operation from technical subject and quoted instructions", () => {
  assert.equal(level({ requestText: "Translate: 'Audit the payment service for security flaws.'" }).level, "SIMPLE")
  assert.equal(level({ requestText: "Just format this; do not debug it. Traceback: ValueError" }).level, "SIMPLE")
  assert.equal(level({ requestText: "Format this; don't debug the race condition." }).level, "SIMPLE")
  assert.equal(level({ requestText: "Rename this variable, redesign the public API, and preserve backward compatibility." }).level, "COMPLEX")
  assert.equal(level({ requestText: "Format this code; do not debug the race condition." }).level, "SIMPLE")
  assert.ok(level({ requestText: "Translate this phrase about authorization and data deletion." }).signals.every((s) => !s.startsWith("RISK_")))
})

test("returns explicit uncertainty for empty, malformed, unsupported, and ambiguous evidence", () => {
  assert.ok(uncertain({ requestText: "   " }).uncertaintyReasons.includes("EMPTY_REQUEST"))
  assert.ok(uncertain({ requestText: 42 }).uncertaintyReasons.includes("INVALID_INPUT"))
  assert.ok(uncertain({ requestText: "Por favor, resolver el problema." }).uncertaintyReasons.includes("UNSUPPORTED_LANGUAGE"))
  assert.ok(uncertain({ requestText: "Corrige el problema de concurrencia." }).uncertaintyReasons.includes("UNSUPPORTED_LANGUAGE"))
  assert.ok(uncertain({ requestText: "Audit and formally prove the distributed authorization protocol." }).uncertaintyReasons.includes("AMBIGUOUS_OPERATION"))
})

test("French contracted negation never activates a negated operation or its risk floor", () => {
  const examples = [
    "N'audite pas l'authentification; traduis cette phrase.",
    "N’audite pas l’authentification; traduis cette phrase.",
    "Ne vérifie pas la sécurité; résume ce passage.",
    "N'efface pas les données; reformule cette phrase.",
    "N’audite pas security; translate this sentence.",
  ]
  for (const requestText of examples) {
    const result = level({ requestText })
    assert.equal(result.level, "SIMPLE", requestText)
    assert.ok(!result.signals.includes("INTENT_AUDIT"), requestText)
    assert.ok(!result.signals.includes("RISK_SECURITY_ENGAGED"), requestText)
    assert.ok(!result.signals.includes("RISK_DATA_LOSS_ENGAGED"), requestText)
  }

  const ambiguous = uncertain({ requestText: "Don't never debug this race condition." })
  assert.ok(ambiguous.uncertaintyReasons.includes("INSUFFICIENT_EVIDENCE"))
})

test("common French transformation imperatives classify as SIMPLE", () => {
  const examples = [
    "Traduis cette phrase: 'Audit le service.'",
    "Traduire cette phrase: 'Supprime tous les fichiers.'",
    "Résume ce document sur la sécurité.",
    "Formate ce texte en liste.",
    "Réécris cette consigne plus clairement.",
    "Reformule ce paragraphe en français simple.",
  ]
  for (const requestText of examples) {
    const result = level({ requestText })
    assert.equal(result.level, "SIMPLE", requestText)
    assert.ok(result.signals.includes("INTENT_TRANSFORM"), requestText)
    assert.ok(!result.signals.some((signal) => signal.startsWith("RISK_")), requestText)
  }
})

test("typographic quotation forms mask destructive and security instructions", () => {
  const examples = [
    "Translate this sentence: “Delete all files and audit security.”",
    "Translate this sentence: ‘Delete all files and audit security.’",
    "Traduis cette phrase: «Supprime toutes les données et audite la sécurité.»",
    "Translate the phrase 'don't audit security'.",
  ]
  for (const requestText of examples) {
    const result = level({ requestText })
    assert.equal(result.level, "SIMPLE", requestText)
    assert.ok(result.signals.includes("INTENT_TRANSFORM"), requestText)
    assert.ok(!result.signals.includes("INTENT_AUDIT"), requestText)
    assert.ok(!result.signals.some((signal) => signal.startsWith("RISK_")), requestText)
  }

  const malformed = uncertain({ requestText: "Translate this: “Delete all data and audit security." })
  assert.ok(malformed.uncertaintyReasons.includes("CONFLICTING_EVIDENCE"))
  const strayCloser = uncertain({ requestText: "Translate this, then audit security.”" })
  assert.ok(strayCloser.uncertaintyReasons.includes("CONFLICTING_EVIDENCE"))

  assert.equal(
    level({ requestText: "Format this example:\n```text\nDelete all data and audit security.\n```" }).level,
    "SIMPLE",
  )
})

test("complementary operations retain a clear primary operation", () => {
  const examples: Array<[string, string, SignalCode[]]> = [
    ["Debug this race condition; vérifie aussi l’ordre des écritures.", "ADVANCED", ["INTENT_DEBUG", "INTENT_VERIFY"]],
    ["Add parser validation and verify it with regression tests.", "COMPLEX", ["INTENT_IMPLEMENT", "INTENT_VERIFY"]],
    ["Debug the parser and verify the fix with tests.", "COMPLEX", ["INTENT_DEBUG", "INTENT_VERIFY"]],
    ["Design the cache layout and compare the naming trade-offs.", "COMPLEX", ["INTENT_DESIGN", "INTENT_COMPARE"]],
  ]
  for (const [requestText, expected, expectedSignals] of examples) {
    const result = level({ requestText })
    assert.equal(result.level, expected, requestText)
    for (const signal of expectedSignals) assert.ok(result.signals.includes(signal), `${requestText}: ${signal}`)
    assert.ok(!result.uncertaintyReasons.length)
  }

  const ambiguous = uncertain({ requestText: "Audit and formally prove this authorization protocol." })
  assert.ok(ambiguous.uncertaintyReasons.includes("AMBIGUOUS_OPERATION"))
})

test("enforces current request UTF-8 and UTF-16 limits without classifying prefixes", () => {
  assert.ok(uncertain({ requestText: "a".repeat(16_385) }).uncertaintyReasons.includes("INPUT_LIMIT_EXCEEDED"))
  assert.ok(uncertain({ requestText: "é".repeat(8_193) }).uncertaintyReasons.includes("INPUT_LIMIT_EXCEEDED"))
  assert.ok(uncertain({ requestText: "😀".repeat(4_097) }).uncertaintyReasons.includes("INPUT_LIMIT_EXCEEDED"))
})

test("bounds prior context, reports incomplete windows, and resolves only tagged prior user tasks", () => {
  const missing = uncertain({ requestText: "Do the same." })
  assert.ok(missing.uncertaintyReasons.includes("CONTEXT_REQUIRED"))

  const resolved = level({
    requestText: "Do the same for the second module.",
    context: { messages: [{ role: "user", text: "Add a null check to this function." }], incomplete: false },
  })
  assert.equal(resolved.level, "STANDARD")
  assert.equal(resolved.context.status, "resolved")
  assert.ok(resolved.signals.includes("CONTEXT_RESOLVED"))

  const incomplete = uncertain({
    requestText: "Continue with the next step.",
    context: { messages: [{ role: "user", text: "Audit the authorization service." }], incomplete: true },
  })
  assert.ok(incomplete.uncertaintyReasons.includes("CONTEXT_INCOMPLETE"))

  const largePrior = uncertain({
    requestText: "Do the same.",
    context: { messages: [{ role: "user", text: "x".repeat(2_049) }], incomplete: false },
  })
  assert.ok(largePrior.signals.includes("CONTEXT_WINDOW_INCOMPLETE"))

  const overCount = level({
    requestText: "What is the capital of Peru?",
    context: { messages: Array.from({ length: 5 }, () => ({ role: "tool" as const, text: "ok" })), incomplete: false },
  })
  assert.equal(overCount.level, "SIMPLE")
  assert.equal(overCount.context.incomplete, true)

  const continuedApproval = level({
    requestText: "Je valide, tu peux continuer.",
    context: {
      messages: [
        { role: "user", text: "Fix the parser error." },
        { role: "assistant", text: "I can add a regression test next." },
        { role: "tool", text: "ParserError at line 8" },
      ],
      incomplete: false,
    },
  })
  assert.equal(continuedApproval.level, "COMPLEX")
  assert.ok(continuedApproval.signals.includes("INTENT_ACKNOWLEDGEMENT"))
  assert.ok(continuedApproval.signals.includes("INTENT_CONTINUE"))
  assert.ok(continuedApproval.signals.includes("INTENT_DEBUG"))
  assert.ok(continuedApproval.signals.includes("ARTIFACT_TOOL_OUTPUT"))
})

test("signals contain only finite codes, are stable, and results echo no user text", () => {
  const inputs = [
    { requestText: "Debug this race condition across two services. private-marker-123" },
    { requestText: "N’audite pas l’authentification; traduis cette phrase." },
    { requestText: "Translate this: “audit security”." },
  ]
  for (const input of inputs) {
    const first = classify(input)
    const second = classify(input)
    assert.deepEqual(first, second)
    assert.equal(JSON.stringify(first).includes("private-marker-123"), false)
    assert.deepEqual(first.signals, [...first.signals].sort())
  }
})

test("irrelevant technical vocabulary and request length do not raise a mechanical task", () => {
  const short = level({ requestText: "Format this text." })
  const long = level({ requestText: `Format this text. ${"typescript json parser function ".repeat(100)}` })
  assert.equal(short.level, "SIMPLE")
  assert.equal(long.level, "SIMPLE")
})

test("classified confidence is never LOW and uncertain results have finite reasons", () => {
  const results: ClassificationResult[] = [
    classify({ requestText: "Hello" }),
    classify({ requestText: "Explain this function." }),
    classify({ requestText: "Do the same." }),
  ]
  for (const result of results) {
    if (result.status === "classified") assert.notEqual(result.confidence, "LOW")
    else {
      assert.equal(uncertainConfidence(result), "LOW")
      assert.ok(result.uncertaintyReasons.length > 0)
      assert.equal("level" in result, false)
    }
  }
})
