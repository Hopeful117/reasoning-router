/**
 * Story 0020: level-projection corrections L1–L7. Fixtures are authored regression probes, not
 * owner-annotated labels.
 */
import assert from "node:assert/strict"
import test from "node:test"
import { classify, type ClassificationResult, type ContextMessage } from "../../src/core/classification.ts"

const level = (text: string, messages?: ContextMessage[]): string => {
  const result: ClassificationResult = classify(messages ? { requestText: text, context: { messages, incomplete: false } } : { requestText: text })
  return result.status === "classified" ? result.level : `uncertain:${result.uncertaintyReasons.join(",")}`
}
const risks = (text: string) => classify({ requestText: text }).signals.filter((signal) => signal.startsWith("RISK_"))
const prior = (text: string): ContextMessage[] => [{ role: "user", text }, { role: "assistant", text: "Shall I proceed?" }]

test("L1/D1: mechanical code edits are STANDARD whatever their breadth, in both languages", () => {
  const cases = [
    "Rename getUser to fetchUser across all 40 files in the repository.",
    "Renomme getUser en fetchUser dans tous les fichiers du dépôt.",
    "Rename getUser to fetchUser.",
    "Rename `parse_config` to `load_config` across all modules and services.",
    "Renomme la méthode `findAccount` en `findAccountById`, mets à jour ses références et exécute les tests unitaires concernés.",
    "Fix the typo in the README across all modules.",
  ]
  for (const text of cases) assert.equal(level(text), "STANDARD", text)
  // Breadth is still reported as scope.
  assert.ok(classify({ requestText: cases[0]! }).signals.includes("SCOPE_MULTICOMPONENT"))
  // A text rename stays a text transformation.
  assert.equal(level("Rename the section titles in this document."), "SIMPLE")
})

test("L3/D3: mechanical-only edits engage no incidental risk", () => {
  for (const text of ["Rename the auth module's config keys to snake_case.", "Renomme les clés de configuration du module d'authentification en snake_case."]) {
    assert.deepEqual(risks(text), [], text)
    assert.equal(level(text), "STANDARD", text)
  }
})

test("AC2/AC4: anything beyond a mechanical edit keeps its risk and level", () => {
  const cases: Array<[string, string, string]> = [
    ["Update the auth module to enforce token expiry.", "ADVANCED", "RISK_SECURITY_ENGAGED"],
    ["Rename the users table and delete the old backup.", "ADVANCED", "RISK_DATA_LOSS_ENGAGED"],
    ["Rename the public API endpoint while keeping backward compatibility and a rollback plan.", "COMPLEX", ""],
    ["Rename the auth token field and update the permission checks.", "ADVANCED", "RISK_SECURITY_ENGAGED"],
    ["Rename the lock helper and fix the race condition in the worker.", "ADVANCED", "RISK_CONCURRENCY"],
    ["Audit the renamed auth module for privilege escalation.", "ADVANCED", "RISK_SECURITY_ENGAGED"],
  ]
  for (const [text, expected, risk] of cases) {
    assert.equal(level(text), expected, text)
    if (risk) assert.ok(risks(text).includes(risk as never), `${text}: ${risk}`)
  }
})

test("L2/D2: a comparison is COMPLEX only with criteria, constraints, or components", () => {
  for (const text of ["Compare Python lists and tuples.", "Compare les listes et les tuples Python."]) assert.equal(level(text), "STANDARD", text)
  for (const text of [
    "Compare Postgres and DynamoDB for our ingestion pipeline.",
    "Compare Postgres et DynamoDB pour notre pipeline d'ingestion.",
    "Compare two designs for invoice reconciliation, considering migration, rollback, operational cost, and compatibility with existing clients.",
    "What are the pros and cons of REST versus gRPC?",
    "Compare the retry strategies of the auth and billing services.",
  ]) assert.equal(level(text), "COMPLEX", text)
})

test("L4/D4 + L7/D7: migrate verbs are operations; French rollback wording is a constraint", () => {
  assert.equal(level("Migrate the users table to the new schema with no downtime and a rollback plan."), "COMPLEX")
  assert.equal(level("Migre la table users vers le nouveau schéma sans interruption avec un plan de retour arrière."), "COMPLEX")
  assert.equal(level("Migrate the logging config to YAML."), "STANDARD")
  // The noun is not an operation.
  assert.equal(level("Explain configuration migration."), "STANDARD")
  assert.equal(level("Turn these release notes about configuration migration into a concise checklist."), "uncertain:INSUFFICIENT_EVIDENCE")
})

test("L5/D5: an approval or continuation projects at least the level it continues", () => {
  const expert = "Audit the distributed lease protocol across services for race conditions and concurrency; reconstruct failure scenarios with counterexamples."
  assert.equal(level(expert), "EXPERT")
  for (const followUp of ["continue", "go ahead", "vas-y"]) assert.equal(level(followUp, prior(expert)), "EXPERT", followUp)
  assert.equal(classify({ requestText: "continue", context: { messages: prior(expert), incomplete: false } }).confidence, "MEDIUM")
  // Ordinary tasks are unchanged, and missing or partial context still abstains.
  assert.equal(level("go ahead", prior("Fix the typo in the README.")), "STANDARD")
  assert.equal(level("go ahead"), "uncertain:CONTEXT_REQUIRED")
  assert.equal(classify({ requestText: "continue", context: { messages: prior(expert), incomplete: true } }).status, "uncertain")
})

test("L6/D6: providing a proof is verification; a proof of concept is not", () => {
  for (const text of [
    "Provide a formal proof that this lock-free queue is linearizable.",
    "Fournis une preuve formelle que cette file sans verrou est linéarisable.",
    "Write a rigorous proof that the scheduler never starves a worker.",
  ]) {
    const result = classify({ requestText: text })
    assert.equal(result.status, "classified", text)
    assert.ok(result.signals.includes("INTENT_VERIFY"), text)
  }
  assert.ok(!classify({ requestText: "Write a proof of concept for the export endpoint." }).signals.includes("INTENT_VERIFY"))
  assert.ok(!classify({ requestText: "Écris une preuve de concept pour l'endpoint d'export." }).signals.includes("INTENT_VERIFY"))
})

test("AC3: French and English pairs agree on status and level", () => {
  const pairs: Array<[string, string]> = [
    ["Rename getUser to fetchUser across all 40 files in the repository.", "Renomme getUser en fetchUser dans tous les fichiers du dépôt."],
    ["Compare Python lists and tuples.", "Compare les listes et les tuples Python."],
    ["Migrate the users table to the new schema with no downtime and a rollback plan.", "Migre la table users vers le nouveau schéma sans interruption avec un plan de retour arrière."],
    ["Provide a formal proof that this lock-free queue is linearizable.", "Fournis une preuve formelle que cette file sans verrou est linéarisable."],
    ["Rename the auth module's config keys to snake_case.", "Renomme les clés de configuration du module d'authentification en snake_case."],
  ]
  for (const [english, french] of pairs) assert.equal(level(french), level(english), `${french} / ${english}`)
})
