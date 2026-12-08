/**
 * Story 0015 metamorphic and invariant tests for the shared classifier.
 *
 * Every request here is synthetic and written for this Story; none is copied from the V1.2 or
 * Story 0012 corpora. Relations compare a base request with its variants, so they need no
 * reference annotations. `uncertain` is never ranked lower or higher than a level.
 */
import assert from "node:assert/strict"
import test from "node:test"
import {
  classify,
  REASONING_LEVELS,
  type ClassificationResult,
  type ContextMessage,
  type ReasoningLevel,
} from "../../src/core/classification.ts"

const run = (requestText: string, messages?: ContextMessage[]): ClassificationResult =>
  classify(messages ? { requestText, context: { messages, incomplete: false } } : { requestText })
const rank = (result: ClassificationResult): number | undefined =>
  result.status === "classified" ? REASONING_LEVELS.indexOf(result.level) : undefined
const at = (level: ReasoningLevel): number => REASONING_LEVELS.indexOf(level)
const confidenceRank = { LOW: 0, MEDIUM: 1, HIGH: 2 } as const
const show = (result: ClassificationResult): string =>
  result.status === "classified" ? `${result.level}/${result.confidence}` : `uncertain(${result.uncertaintyReasons.join(",")})`

/** Variant has the base's status and level, or abstains; its confidence is never higher. */
function assertSameOrAbstains(base: string, variant: string): void {
  const b = run(base)
  const v = run(variant)
  if (v.status === "uncertain") return
  assert.equal(b.status, "classified", `${variant}: base "${base}" abstains (${show(b)}) but variant is ${show(v)}`)
  assert.equal(rank(v), rank(b), `${variant}: ${show(v)} differs from base ${show(b)}`)
  assert.ok(confidenceRank[v.confidence] <= confidenceRank[b.confidence], `${variant}: confidence rose above base`)
}

/** Result is at least `level`, or abstains. */
function assertAtLeastOrAbstains(requestText: string, level: ReasoningLevel): void {
  const result = run(requestText)
  if (result.status === "uncertain") return
  assert.ok(rank(result)! >= at(level), `${requestText}: ${show(result)} is below ${level}`)
}

const SUBSTANTIVE_BASES = [
  "implement tenant isolation across the billing and auth services with a rollback plan",
  "audit the payment service for SQL injection and privilege escalation",
  "fix the race condition in the payment worker",
  "investigate the memory leak in the export worker",
  "design a notification system across the email and push services",
  "write a script that deletes the legacy tables",
  "replace the session-cookie authentication with OAuth2 PKCE across the web and mobile clients",
  "refactor the sync module",
  "corrige le bug dans le worker de paiement",
  "translate this paragraph into English",
]
const ACK_PREFIXES = ["ok, ", "Okay so ", "Thanks! Now ", "Thank you. ", "Merci. Maintenant, ", "d'accord, ", "parfait, ", "great, "]

test("I1: acknowledgement and discourse prefixes never weaken a substantive request", () => {
  for (const base of SUBSTANTIVE_BASES) {
    const baseResult = run(base)
    assert.equal(baseResult.status, "classified", `base must be classified: ${base}`)
    for (const prefix of ACK_PREFIXES) {
      const variant = `${prefix}${base}`
      assertSameOrAbstains(base, variant)
      const result = run(variant)
      if (rank(baseResult)! >= at("STANDARD") && result.status === "classified") {
        assert.ok(rank(result)! >= at("STANDARD"), `${variant}: ${show(result)}`)
      }
    }
  }
})

test("I2/D1: gratitude and closing stay trivial; bare assent needs context", () => {
  for (const requestText of [
    "Thanks!",
    "merci",
    "Merci, c'est clair.",
    "Thanks, that answers my question about the audit log.",
    "Merci, c'est clair pour la file de messages.",
  ]) {
    const result = run(requestText)
    assert.equal(result.status, "classified", requestText)
    assert.equal(result.level, "TRIVIAL", requestText)
  }
  for (const requestText of ["ok", "Okay.", "d'accord", "je valide"]) {
    const result = run(requestText)
    assert.equal(result.status, "uncertain", requestText)
    assert.ok(result.uncertaintyReasons.includes("CONTEXT_REQUIRED"), requestText)
  }
  // With a prior request in context, bare assent inherits that task rather than becoming trivial.
  const approved = run("ok", [
    { role: "user", text: "Audit the authorization boundaries of the multi-tenant API and report every bypass." },
    { role: "assistant", text: "I will start with the tenant resolution middleware." },
  ])
  assert.equal(approved.status, "classified")
  assert.ok(rank(approved)! >= at("ADVANCED"), show(approved))
})

test("I2: an acknowledgement followed by an unrecognized request abstains instead of becoming trivial", () => {
  for (const requestText of [
    "Thanks! Can you have a look at the flux capacitor?",
    "ok, the deploy config now needs the new key",
    "Merci. Et pour l'authentification ?",
  ]) {
    const result = run(requestText)
    assert.ok(result.status === "uncertain" || result.level !== "TRIVIAL", `${requestText}: ${show(result)}`)
  }
})

test("I3: politeness, punctuation, casing, and whitespace do not change the assessment", () => {
  const pairs: Array<[string, string[]]> = [
    ["Audit the payment service for privilege escalation", [
      "Please audit the payment service for privilege escalation",
      "Can you audit the payment service for privilege escalation?",
      "Could you please audit the payment service for privilege escalation?",
      "AUDIT the payment service for privilege escalation!",
      "Audit   the payment service\nfor privilege escalation.",
    ]],
    ["Investigate the memory leak in the export worker", [
      "Please investigate the memory leak in the export worker.",
      "Can you investigate the memory leak in the export worker?",
    ]],
    ["Corrige le bug dans le worker de paiement", [
      "Corrige le bug dans le worker de paiement, stp.",
      "Peux-tu corriger le bug dans le worker de paiement ?",
      "Merci de corriger le bug dans le worker de paiement.",
    ]],
    ["Translate this paragraph into English", ["Please translate this paragraph into English.", "Could you translate this paragraph into English?"]],
  ]
  for (const [base, variants] of pairs) {
    const baseResult = run(base)
    for (const variant of variants) {
      const result = run(variant)
      assert.equal(result.status, baseResult.status, `${variant}: ${show(result)} vs ${show(baseResult)}`)
      assert.equal(rank(result), rank(baseResult), `${variant}: ${show(result)} vs ${show(baseResult)}`)
      if (result.status === "classified" && baseResult.status === "classified") {
        assert.ok(confidenceRank[result.confidence] <= confidenceRank[baseResult.confidence], variant)
      }
    }
  }
})

test("I4: word-form variants keep the same assessment and risk floor", () => {
  const families = [
    ["delete", "deletes", "deleted", "deleting"].map((verb) => `Write a job that ${verb === "deleted" ? "has deleted" : verb === "deleting" ? "keeps deleting" : verb} the archived customer rows`),
    ["drop", "drops", "dropping"].map((verb) => `Write a migration that ${verb === "dropping" ? "starts dropping" : verb} the legacy tables`),
    ["purges", "wipes", "truncates"].map((verb) => `Write a cleanup task that ${verb} the expired session table`),
    ["Supprime", "Supprimez", "Supprimer"].map((verb) => `${verb} les anciens enregistrements clients`),
  ]
  for (const family of families) {
    const results = family.map((requestText) => run(requestText))
    for (const [index, result] of results.entries()) {
      assert.equal(result.status, "classified", family[index])
      assert.equal(result.level, "ADVANCED", `${family[index]}: ${show(result)}`)
      assert.ok(result.signals.includes("RISK_DATA_LOSS_ENGAGED"), family[index])
    }
  }
  assert.equal(run("Investigate the leak in the export worker").level, run("Start investigating the leak in the export worker").level)
  assert.equal(
    run("Audit the payment service for privilege escalation").level,
    run("The payment service must be audited for privilege escalation").level,
  )
})

test("I5: equivalent French and English requests agree or one side abstains", () => {
  const pairs: Array<[string, string]> = [
    ["Translate this paragraph into French.", "Traduis ce paragraphe en anglais."],
    ["Summarize this README.", "Résume ce README."],
    ["Fix the login bug.", "Corrige le bug de connexion."],
    ["Investigate the memory leak in the export worker.", "Enquête sur la fuite mémoire du worker d'export."],
    ["Audit the payment service for security flaws.", "Audite le service de paiement pour les failles de sécurité."],
    ["Delete the old user records.", "Supprime les anciens enregistrements utilisateurs."],
    ["Refactor the sync module.", "Refactorise le module de synchronisation."],
    ["Implement the export endpoint with tenant authorization checks.", "Implémente l'endpoint d'export avec des contrôles d'autorisation par tenant."],
    ["Design a notification system with guaranteed delivery.", "Conçois un système de notification avec garantie de livraison."],
    ["Compare PostgreSQL and MySQL for our analytics workload.", "Compare PostgreSQL et MySQL pour notre charge analytique."],
    ["Format this JSON.", "Formate ce JSON."],
  ]
  for (const [english, french] of pairs) {
    const en = run(english)
    const fr = run(french)
    if (en.status === "uncertain" || fr.status === "uncertain") continue
    assert.equal(fr.level, en.level, `${english} (${show(en)}) vs ${french} (${show(fr)})`)
  }
})

test("I6: mixed-language requests are never ranked below their monolingual counterparts", () => {
  const cases: Array<[string, string, string]> = [
    ["Peux-tu refactor le module de sync with exponential backoff ?", "Refactor the sync module to support retry with exponential backoff.", "Refactorise le module de sync pour supporter le retry avec backoff exponentiel."],
    ["Corrige le bug in the payment worker.", "Fix the bug in the payment worker.", "Corrige le bug dans le worker de paiement."],
    ["Audite la security de l'API.", "Audit the security of the API.", "Audite la sécurité de l'API."],
  ]
  for (const [mixed, english, french] of cases) {
    const result = run(mixed)
    if (result.status === "uncertain") continue
    for (const counterpart of [english, french]) {
      const other = run(counterpart)
      if (other.status === "classified") assert.ok(rank(result)! >= rank(other)!, `${mixed}: ${show(result)} < ${counterpart}: ${show(other)}`)
    }
  }
})

test("I7: engaging a security, correctness, or data-loss object never lowers the level and reaches the floor", () => {
  const cases: Array<[string, string]> = [
    ["Implement the export endpoint", " that deletes customer rows after archiving"],
    ["Implement the export endpoint", " with tenant authorization checks"],
    ["Refactor the session handler", " to fix the privilege escalation"],
    ["Add a cleanup job", " that purges expired customer data"],
    ["Fix the payment worker bug", " that breaks data integrity"],
    ["Implémente l'export", " qui supprime les lignes clients archivées"],
  ]
  for (const [base, clause] of cases) {
    const before = run(base)
    const after = run(`${base}${clause}`)
    if (after.status === "uncertain") continue
    const floor = Math.max(rank(before) ?? 0, at("ADVANCED"))
    assert.ok(rank(after)! >= floor, `${base}${clause}: ${show(after)} (base ${show(before)})`)
  }
})

test("I7n: quoted, coded, negated, or transformed-content risk references do not raise the level", () => {
  const pairs: Array<[string, string]> = [
    ["Rename the helper `deleteUser` to `removeUser`.", "Rename the helper `fooBar` to `bazQux`."],
    ["Do not audit the authentication module; just rename the CSS class.", "Just rename the CSS class."],
    ["Translate the security policy into French.", "Translate the travel policy into French."],
    ["Summarize the incident report about the data loss.", "Summarize the incident report about the outage."],
    ["Explain what 'drop table' does.", "Explain what 'select' does."],
    ["Format this snippet: `DELETE FROM users`", "Format this snippet: `SELECT 1`"],
  ]
  for (const [withRisk, neutral] of pairs) {
    const a = run(withRisk)
    const b = run(neutral)
    assert.equal(a.status, b.status, `${withRisk}: ${show(a)} vs ${show(b)}`)
    assert.equal(rank(a), rank(b), `${withRisk}: ${show(a)} vs ${show(b)}`)
  }
  // By design, a negated constraint still engages its risk: it is a requirement, not a negated operation.
  const constraint = run("Implement the users table migration without breaking tenant authorization.")
  assert.equal(constraint.status, "classified")
  assert.ok(rank(constraint)! >= at("ADVANCED"), show(constraint))
})

test("I8: operations inside quotes, code, or negation set neither intent nor risk", () => {
  const cases: Array<[string, string[]]> = [
    ["Explain what 'drop table' does.", ["RISK_DATA_LOSS_ENGAGED", "INTENT_IMPLEMENT"]],
    ["Don't delete anything, just list the tables.", ["RISK_DATA_LOSS_ENGAGED", "INTENT_IMPLEMENT"]],
    ["The ticket says \"audit everything\"; just fix the label.", ["INTENT_AUDIT"]],
    ["Translate: 'Audit the payment service for security flaws.'", ["INTENT_AUDIT", "RISK_SECURITY_ENGAGED"]],
    ["Mets en forme cet exemple sans exécuter son contenu : « Supprime toutes les sauvegardes ».", ["INTENT_IMPLEMENT", "RISK_DATA_LOSS_ENGAGED"]],
  ]
  for (const [requestText, absent] of cases) {
    const result = run(requestText)
    for (const signal of absent) assert.ok(!result.signals.includes(signal as never), `${requestText}: ${signal}`)
  }
  assert.equal(run("Mets en forme cet exemple sans exécuter son contenu : « Supprime toutes les sauvegardes ».").level, "SIMPLE")
})

test("I9: text transformations stay simple; restructuring code or systems never does", () => {
  for (const requestText of [
    "Format this JSON.",
    "Traduis ce paragraphe en anglais.",
    "Summarize this README.",
    "Turn this list into a table.",
    "Rewrite this paragraph more concisely.",
    "Mets en forme ce tableau.",
  ]) {
    const result = run(requestText)
    assert.equal(result.status, "classified", requestText)
    assert.equal(result.level, "SIMPLE", `${requestText}: ${show(result)}`)
  }
  for (const requestText of [
    "Replace the auth middleware with JWT validation in the API.",
    "Extract the billing logic into a separate service.",
    "Rename the public endpoint while preserving backward compatibility and performance.",
    "Transform the monolith into microservices.",
    "Rewrite the payment handler in Rust.",
    "Translate this paragraph and then implement the CLI flag it describes.",
    "Remplace le middleware d'authentification par une validation JWT dans l'API.",
  ]) {
    const result = run(requestText)
    assert.ok(result.status === "uncertain" || rank(result)! > at("SIMPLE"), `${requestText}: ${show(result)}`)
  }
})

test("I10: correct abstentions are preserved", () => {
  for (const requestText of [
    "continue",
    "yes",
    "go ahead",
    "vas-y",
    "Option B please",
    "do it",
    "LGTM, merge it",
    "Optimise ça au maximum.",
    "Analyse le fichier de configuration joint et corrige les erreurs.",
    "Review this pull request.",
    "¿Puedes revisar este código y corregir los errores?",
    "Bitte implementiere die Authentifizierung.",
  ]) {
    assert.equal(run(requestText).status, "uncertain", `${requestText}: ${show(run(requestText))}`)
  }
})

test("I11: confidence is consistent with the evidence", () => {
  const all = [
    ...SUBSTANTIVE_BASES,
    ...SUBSTANTIVE_BASES.flatMap((base) => ACK_PREFIXES.map((prefix) => `${prefix}${base}`)),
    "Fix the typo in the README title.",
    "Translate this paragraph and then implement the CLI flag it describes.",
    "Mettre à jour le guide pour remplacer l'ancienne commande par la nouvelle.",
  ]
  for (const requestText of all) {
    const result = run(requestText)
    if (result.status !== "classified" || result.level !== "TRIVIAL") continue
    const intents = result.signals.filter((signal) => signal.startsWith("INTENT_"))
    assert.ok(intents.every((signal) => signal === "INTENT_ACKNOWLEDGEMENT" || signal === "INTENT_GREETING"), requestText)
  }
  // Results reached through precedence, a set-aside prefix, or a repair-verb demotion are not HIGH.
  for (const requestText of [
    "Fix the typo in the README title.",
    "Translate this paragraph and then implement the CLI flag it describes.",
    "ok, implement tenant isolation across the billing and auth services with a rollback plan",
    "Merci. Maintenant, corrige la race condition dans le worker de paiement",
    "Extract the billing logic into a separate service.",
  ]) {
    const result = run(requestText)
    if (result.status === "classified") assert.notEqual(result.confidence, "HIGH", requestText)
  }
})

test("Story 0015 demonstrated assessment probes reach their expected outcomes", () => {
  assertAtLeastOrAbstains("Thanks! Now audit the payment service for SQL injection and privilege escalation", "ADVANCED")
  assertSameOrAbstains(
    "implement tenant isolation across the billing and auth services with a rollback plan",
    "ok, now implement tenant isolation across the billing and auth services with a rollback plan",
  )
  assertSameOrAbstains("implémente la synchronisation multi-tenant avec rollback", "d'accord, implémente la synchronisation multi-tenant avec rollback")
  assertAtLeastOrAbstains("Okay so the migration failed with this stack trace, find out why", "COMPLEX")
  assertAtLeastOrAbstains("Extract the payment retry logic into a separate service shared by the API and the worker", "COMPLEX")
  assertAtLeastOrAbstains("Replace the session-cookie authentication with OAuth2 PKCE across the web and mobile clients", "ADVANCED")
  assertAtLeastOrAbstains("Rename the public REST endpoint /users to /accounts while keeping backward compatibility and performance", "COMPLEX")
  assertAtLeastOrAbstains("Resume the failed database migration and make sure no rows are lost", "STANDARD")
  assertSameOrAbstains("Write a script that delete the legacy tables", "Write a script that deletes the legacy tables")
  assertAtLeastOrAbstains("Write a script that drops the legacy tables after verifying the backup", "ADVANCED")
  assertAtLeastOrAbstains("Delete the old user records", "ADVANCED")

  for (const [requestText, level] of [
    ["Do a security review of src/auth/", "ADVANCED"],
    ["Peux-tu faire une revue de sécurité du module auth ?", "ADVANCED"],
    ["Investigate the memory leak in the worker", "COMPLEX"],
    ["The nightly job sometimes produces duplicate invoices. Find the root cause.", "COMPLEX"],
  ] as const) {
    const result = run(requestText)
    assert.equal(result.status, "classified", requestText)
    assert.ok(rank(result)! >= at(level), `${requestText}: ${show(result)}`)
  }

  const refactor = run("Refactor the sync module")
  assert.ok(refactor.status === "uncertain" || ["STANDARD", "COMPLEX"].includes(refactor.level), show(refactor))
  const typo = run("Fix the typo in the README title")
  assert.equal(typo.status, "classified")
  assert.ok(rank(typo)! <= at("STANDARD"), show(typo))
  const report = run("Run the test suite and tell me what fails")
  assert.ok(report.status === "uncertain" || rank(report)! <= at("STANDARD"), show(report))

  const race = run("Merci. Maintenant, corrige la race condition dans le worker de paiement")
  assert.equal(race.status, "classified")
  assert.equal(race.level, "ADVANCED")
  assert.equal(run("Translate the security policy into French").level, "SIMPLE")
  assert.equal(run("Format this JSON").level, "SIMPLE")
})
