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

test("recognizes elementary questions and bounded text replacement as low effort", () => {
  assert.equal(level({ requestText: "Quelle commande Linux affiche l'espace disque disponible ?" }).level, "TRIVIAL")
  assert.equal(level({ requestText: "Que signifie l'annotation @Service dans Spring Boot ?" }).level, "SIMPLE")
  assert.equal(level({
    requestText: "Update the README to replace the old launch command with `npm start`; do not change other files.",
  }).level, "SIMPLE")
  assert.equal(level({
    requestText: "Mettre à jour le guide pour remplacer uniquement l'ancienne commande par la nouvelle.",
  }).level, "SIMPLE")
})

test("recognizes conditional operational instructions without false ambiguity", () => {
  const approval = level({
    requestText: "Create a branch, verify the files, commit and push the changes, then open a pull request. Do not merge without approval.",
  })
  assert.ok(["STANDARD", "COMPLEX"].includes(approval.level))

  const investigateThenCorrect = level({
    requestText: "Investigate the failing provider-free tests and identify the first causal error. If the cause is within the approved scope, make a minimal correction and rerun the focused tests.",
  })
  assert.ok(["COMPLEX", "ADVANCED"].includes(investigateThenCorrect.level))

  const frenchFollowUp = level({
    requestText: "C'est validé, passe à la suite : renommer la méthode, mettre à jour ses références et exécuter les tests concernés.",
  })
  assert.ok(["SIMPLE", "STANDARD"].includes(frenchFollowUp.level))
})

test("requires explicitly referenced attachments while accepting supplied artifact content", () => {
  const missing = uncertain({ requestText: "Analyse le fichier de configuration joint et corrige les erreurs." })
  assert.ok(missing.uncertaintyReasons.includes("CONTEXT_REQUIRED"))

  const supplied = level({
    requestText: "Analyze the attached configuration and correct its errors:\n```yaml\nserver:\n  port: 8080\n```",
  })
  assert.ok(["STANDARD", "COMPLEX"].includes(supplied.level))

  // Ordinary requests to inspect existing repository code do not imply a missing attachment.
  assert.equal(level({ requestText: "Inspect the existing parser and explain how it handles empty input." }).level, "STANDARD")
})

test("distinguishes multiple verification boundaries from vocabulary-only expert claims", () => {
  const demanding = level({
    requestText: "Verify scheduler ownership invariants across worker crashes, lease expiry, network partitions, and clock divergence; derive counterexamples and fault-injection tests.",
  })
  assert.equal(demanding.level, "EXPERT")

  const vocabularyOnly = level({
    requestText: "Explain the distributed scheduler's security and consistency vocabulary.",
  })
  assert.notEqual(vocabularyOnly.level, "EXPERT")

  const routineCrossModuleVerification = level({
    requestText: "Verify the simple parser across two modules and explain its output.",
  })
  assert.notEqual(routineCrossModuleVerification.level, "EXPERT")

  const failureAnalysis = level({
    requestText: "Assess whether a distributed scheduler preserves exclusive ownership when workers crash, leases expire, and network partitions occur. Reconstruct the state transitions, verify ownership invariants, derive counterexamples, and design fault-injection tests.",
  })
  assert.equal(failureAnalysis.level, "EXPERT")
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

test("engages risk only for consequential analysis and interacting concurrency evidence", () => {
  const assessment = level({
    requestText: "Assess whether changes to authorization can violate data integrity and explain mitigations.",
  })
  assert.equal(assessment.level, "ADVANCED")
  assert.ok(assessment.signals.includes("RISK_SECURITY_ENGAGED"))
  assert.ok(assessment.signals.includes("RISK_CORRECTNESS_CRITICAL"))

  const definition = level({ requestText: "Explain what authorization means in a web application." })
  assert.equal(definition.level, "SIMPLE")
  assert.ok(!definition.signals.some((signal) => signal.startsWith("RISK_")))

  const translation = level({ requestText: "Translate this sentence about authorization and data deletion." })
  assert.equal(translation.level, "SIMPLE")
  assert.ok(!translation.signals.some((signal) => signal.startsWith("RISK_")))

  const quoted = level({ requestText: "Explain this note: “Exploit the authorization bypass and disclose the data.”" })
  assert.ok(!quoted.signals.some((signal) => signal.startsWith("RISK_")))

  const frenchConcurrency = level({
    requestText: "Conçois une reprise lorsque les doublons et les traitements concurrents interagissent.",
  })
  assert.equal(frenchConcurrency.level, "ADVANCED")
  assert.ok(frenchConcurrency.signals.includes("RISK_CONCURRENCY"))

  const mixedConcurrency = level({
    requestText: "Design recovery when retries, duplicate delivery, and workers interact.",
  })
  assert.equal(mixedConcurrency.level, "ADVANCED")
  assert.ok(mixedConcurrency.signals.includes("RISK_CONCURRENCY"))
  assert.ok(mixedConcurrency.signals.includes("RISK_DISTRIBUTED_SYSTEM"))

  const isolatedRetry = level({ requestText: "Design one bounded retry for a single request." })
  assert.equal(isolatedRetry.level, "COMPLEX")
  assert.ok(!isolatedRetry.signals.includes("RISK_CONCURRENCY"))
})

test("recognizes the requested operation rather than subject vocabulary", () => {
  const cases: Array<[string, string, SignalCode]> = [
    ["Fix a stale result in the audit history handler and add a regression test.", "COMPLEX", "INTENT_DEBUG"],
    ["Audit this history for authorization bypasses.", "ADVANCED", "INTENT_AUDIT"],
    ["Trace the failure path in the payment retry worker.", "COMPLEX", "INTENT_DEBUG"],
    ["Analyse le chemin d'échec du traitement des factures.", "COMPLEX", "INTENT_DEBUG"],
    ["Rewrite these release notes as a concise checklist.", "SIMPLE", "INTENT_TRANSFORM"],
    ["Turn this release note into a concise checklist.", "SIMPLE", "INTENT_TRANSFORM"],
    ["Transforme ces notes en liste de contrôle concise.", "SIMPLE", "INTENT_TRANSFORM"],
  ]
  for (const [requestText, expectedLevel, expectedSignal] of cases) {
    const result = level({ requestText })
    assert.equal(result.level, expectedLevel, requestText)
    assert.ok(result.signals.includes(expectedSignal), requestText)
  }

  const subject = level({ requestText: "Explain why the cache design is stale." })
  assert.equal(subject.level, "STANDARD")
  assert.ok(subject.signals.includes("INTENT_EXPLAIN"))
  assert.ok(!subject.signals.includes("INTENT_DESIGN"))

  const supplementalCheck = level({
    requestText: "Explain the approval boundary and add the smallest useful verification.",
  })
  assert.ok(supplementalCheck.signals.includes("INTENT_EXPLAIN"))
  assert.ok(!supplementalCheck.signals.includes("INTENT_IMPLEMENT"))

  const negated = level({ requestText: "Do not rewrite the sentence; explain what it means." })
  assert.equal(negated.level, "SIMPLE")
  assert.ok(!negated.signals.includes("INTENT_TRANSFORM"))

  const conflict = uncertain({ requestText: "Audit and formally prove this authorization protocol." })
  assert.ok(conflict.uncertaintyReasons.includes("AMBIGUOUS_OPERATION"))
})

test("calibrates bounded explanations and separates preservation from interacting constraints", () => {
  const definitions = [
    "Explain the meaning of tenant isolation in one or two sentences.",
    "Explain briefly what account import means.",
    "Explique en une ou deux phrases ce que signifie search indexing.",
  ]
  for (const requestText of definitions) assert.equal(level({ requestText }).level, "SIMPLE", requestText)

  const causalExplanation = level({
    requestText: "Explain how authorization can fail across the API and worker, and recommend mitigations.",
  })
  assert.equal(causalExplanation.level, "ADVANCED")
  assert.ok(causalExplanation.signals.includes("RISK_SECURITY_ENGAGED"))

  const singlePreservation = level({
    requestText: "Add a small validation step without changing the public response.",
  })
  assert.equal(singlePreservation.level, "STANDARD")
  assert.ok(!singlePreservation.signals.includes("CONSTRAINT_INTERACTION"))

  const conditionalFailure = level({
    requestText: "Implement a bounded retry while preserving the current behavior if the dependency fails.",
  })
  assert.equal(conditionalFailure.level, "STANDARD")
  assert.ok(!conditionalFailure.signals.includes("INTENT_DEBUG"))
  assert.equal(level({ requestText: "Diagnose why the dependency fails after a timeout." }).level, "COMPLEX")

  const interactingPreservation = level({
    requestText: "Add a parser option while preserving the public response and backward compatibility.",
  })
  assert.equal(interactingPreservation.level, "COMPLEX")
  assert.ok(interactingPreservation.signals.includes("CONSTRAINT_INTERACTION"))

  const boundedApproval = level({
    requestText: "The proposal says “approved”; determine whether that text authorizes changes to tenant isolation, and explain the boundary.",
  })
  assert.equal(boundedApproval.level, "STANDARD")
  assert.ok(!boundedApproval.signals.includes("SCOPE_MULTISTEP"))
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

test("requires usable evidence for artifact-dependent reviews but not conceptual Git questions", () => {
  const missing = uncertain({ requestText: "Review the proposed Git change for tenant isolation and identify risky side effects." })
  assert.ok(missing.uncertaintyReasons.includes("CONTEXT_REQUIRED"))
  assert.equal(missing.context.status, "unresolved")

  const incomplete = uncertain({
    requestText: "Review the proposed Git change for tenant isolation.",
    context: { messages: [], incomplete: true },
  })
  assert.ok(incomplete.uncertaintyReasons.includes("CONTEXT_INCOMPLETE"))

  const inRequest = level({
    requestText: "Audit this diff for authorization:\n```diff\n- allowTenant(id)\n+ authorizeTenant(user, id)\n```",
  })
  assert.equal(inRequest.level, "ADVANCED")

  const inContext = level({
    requestText: "Audit the proposed Git change for authorization.",
    context: {
      messages: [{ role: "user", text: "diff --git a/auth.ts b/auth.ts\n- allowTenant(id)\n+ authorizeTenant(user, id)" }],
      incomplete: false,
    },
  })
  assert.equal(inContext.level, "ADVANCED")
  assert.equal(inContext.context.status, "resolved")

  // Story 0017 D5: tool content is flagged, never read, so a tool-only artifact does not resolve.
  const toolOnlyArtifact = uncertain({
    requestText: "Audit the proposed Git change for authorization.",
    context: {
      messages: [{ role: "tool", text: "diff --git a/auth.ts b/auth.ts\n- allowTenant(id)\n+ authorizeTenant(user, id)" }],
      incomplete: false,
    },
  })
  assert.ok(toolOnlyArtifact.uncertaintyReasons.includes("CONTEXT_REQUIRED"))

  const truncatedArtifact = uncertain({
    requestText: "Audit the proposed Git change for authorization.",
    context: {
      messages: [{ role: "tool", text: "diff --git a/auth.ts b/auth.ts\n- allowTenant(id)\n+ authorizeTenant(user, id)" }],
      incomplete: true,
    },
  })
  assert.ok(truncatedArtifact.uncertaintyReasons.includes("CONTEXT_INCOMPLETE"))

  const missingStory = uncertain({
    requestText: "Review this proposed Story and identify missing approval gates.",
  })
  assert.ok(missingStory.uncertaintyReasons.includes("CONTEXT_REQUIRED"))

  const storyText = "Scope: add tenant authorization checks. Acceptance criteria: requests from another tenant are rejected and covered by a regression test."
  const reviewedStory = level({
    requestText: "Review this proposed Story and identify missing approval gates.",
    context: { messages: [{ role: "user", text: storyText }], incomplete: false },
  })
  assert.equal(reviewedStory.context.status, "resolved")
  // Story 0017 D5: the same Story text in tool output is not read.
  assert.ok(uncertain({
    requestText: "Review this proposed Story and identify missing approval gates.",
    context: { messages: [{ role: "tool", text: storyText }], incomplete: false },
  }).uncertaintyReasons.includes("CONTEXT_REQUIRED"))

  const missingApprovedStep = uncertain({
    requestText: "J'approuve la prochaine étape limitée pour payment retries; résume ce qui changerait avant toute modification.",
  })
  assert.ok(missingApprovedStep.uncertaintyReasons.includes("CONTEXT_REQUIRED"))
  const contextualApprovedStep = level({
    requestText: "J'approuve la prochaine étape limitée pour payment retries; résume ce qui changerait avant toute modification.",
    context: {
      messages: [{
        role: "assistant",
        text: "The next step is to add bounded idempotency around the payment retry handler and preserve the existing response.",
      }],
      incomplete: false,
    },
  })
  assert.equal(contextualApprovedStep.context.status, "resolved")

  assert.equal(level({ requestText: "Explain what a pull request summary should contain." }).level, "STANDARD")
  assert.equal(level({ requestText: "Explain what a Git diff is." }).level, "STANDARD")
  assert.equal(level({ requestText: "Summarize this PR: changes: added tenant authorization checks and removed the bypass." }).level, "SIMPLE")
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
