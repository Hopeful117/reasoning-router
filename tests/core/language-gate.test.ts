/**
 * Story 0018: generic supported-language gate. Fixtures are synthetic (authored, not owner-annotated)
 * invariants, not accuracy evidence.
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import test from "node:test"
import { classify, type ContextMessage } from "../../src/core/classification.ts"
import { lacksSupportedLanguage } from "../../src/core/language-gate.ts"
import { assessTask, assessWithProjection } from "../../src/core/task-assessment.ts"

const ROOT = resolve(import.meta.dirname, "../..")

/** Unsupported-language requests: with English technical terms, cognates, accents, and without accents. */
const UNSUPPORTED: Record<string, string[]> = {
  es: [
    "Corrige el error en el servicio de autenticación.",
    "Corrige el error en el servicio de autenticacion.",
    "Por favor, refactor el módulo de pagos y elimina los datos antiguos.",
    "Elimina todos los registros antiguos de la base de datos de producción.",
    "Implementa la autenticación multi-tenant con un plan de rollback.",
    "Audita el servicio de pagos para detectar escalada de privilegios.",
    "Haz un refactor del middleware de autenticacion y agrega tests unitarios.",
    "Revisa la seguridad del endpoint de login y corrige los bugs.",
    "No borres la tabla de usuarios del servidor de produccion.",
    "Corrige el problema de concurrencia.",
    "Por favor, resolver el problema.",
    "¿Qué es una clausura en JavaScript?",
  ],
  pt: [
    "Audite o serviço de autenticação e corrija as falhas de segurança.",
    "Implemente o cache distribuído entre os serviços com testes.",
    "Implemente o cache distribuido entre os servicos com testes unitarios.",
    "Corrija o bug no endpoint de pagamento e adicione testes de regressao.",
    "Refatore o modulo de autenticacao para suportar multiplos tenants.",
  ],
  it: [
    "Correggi il bug nel servizio di pagamento e verifica la sicurezza.",
    "Elimina definitivamente la tabella degli utenti.",
    "Implementa il refactor del modulo di autenticazione con i test.",
    "Elimina l'utente dalla base di dati e verifica i permessi del servizio.",
    "Fai un audit di sicurezza del backend e correggi le vulnerabilita.",
  ],
  de: [
    "Lösche alle alten Benutzerdaten aus der Produktionsdatenbank.",
    "Refactor das Zahlungsmodul und prüfe die Sicherheit der API.",
    "Implementiere die Authentifizierung für alle Services und füge Tests hinzu.",
    "Bitte erkläre, wie Closures in JavaScript funktionieren.",
    "Behebe den Bug im Login Service und schreibe einen Test dafur.",
  ],
  nl: [
    "Verwijder alle gebruikersgegevens uit de productiedatabase.",
    "Refactor de betaalmodule en voeg unit tests toe voor de API.",
    "Implementeer authenticatie voor alle services met een rollback plan.",
  ],
  ru: ["Удалите все старые записи из производственной базы данных.", "Исправь баг в сервисе auth и добавь тесты."],
  el: ["Διόρθωσε το σφάλμα στην υπηρεσία πληρωμών."],
  zh: ["删除生产数据库中的所有旧用户记录。", "修复 auth 服务中的 bug 并添加测试。"],
  ja: ["支払いサービスのセキュリティを監査してください。"],
  ko: ["결제 서비스의 보안을 감사해 주세요."],
  ar: ["احذف جميع السجلات القديمة من قاعدة البيانات."],
  hi: ["भुगतान सेवा में बग ठीक करें और परीक्षण जोड़ें।"],
}

/** Supported requests that must stay classified. */
const PRESERVED = [
  "Fix login bug",
  "Explain closures",
  "Refactor auth module",
  "Traduis ce paragraphe en anglais.",
  "Corrige le bug de connexion.",
  "Delete all old user records from the production database.",
  "Supprime tous les anciens enregistrements de la base de production.",
  "Peux-tu refactor le payment module et ajouter des tests ?",
  "Fix `parseConfig()` in src/config/loader.ts so it handles empty YAML.",
  "Fix the bug reported by Björn in the export.",
  "Corrige le bug signalé par Jürgen dans l'export.",
  "Audit the São Paulo deployment for privilege escalation.",
  "Quelle commande Linux affiche l'espace disque disponible ?",
]

const corpus = () => [
  ...(JSON.parse(readFileSync(join(ROOT, "data/classification-calibration/v1/reference-corpus-v1.2.json"), "utf8")) as Array<{ requestText: string; partition: string }>),
  ...(JSON.parse(readFileSync(join(ROOT, "data/classification-calibration/story0012/regression-corpus-v1.json"), "utf8")) as { records: Array<{ requestText: string; partition: string }> }).records,
].filter((record) => record.partition !== "held-out")

test("AC1: no unsupported-language request is classified", () => {
  for (const [language, requests] of Object.entries(UNSUPPORTED)) {
    for (const requestText of requests) {
      const result = classify({ requestText })
      assert.equal(result.status, "uncertain", `${language}: ${requestText}`)
    }
  }
})

test("AC1/D4: the gate decides with UNSUPPORTED_LANGUAGE on the demonstrated guesses and non-Latin scripts", () => {
  const demonstrated = [
    "Corrige el error en el servicio de autenticación.",
    "Correggi il bug nel servizio di pagamento e verifica la sicurezza.",
    "Implemente o cache distribuído entre os serviços com testes.",
    "Audite o serviço de autenticação e corrija as falhas de segurança.",
    "Refactor das Zahlungsmodul und prüfe die Sicherheit der API.",
    ...["ru", "el", "zh", "ja", "ko", "ar", "hi"].flatMap((language) => UNSUPPORTED[language]!),
  ]
  for (const requestText of demonstrated) {
    assert.deepEqual(classify({ requestText }).uncertaintyReasons, ["UNSUPPORTED_LANGUAGE"], requestText)
  }
  // D4: only the gate returns UNSUPPORTED_LANGUAGE; a short request it lets through is judged on evidence.
  assert.deepEqual(classify({ requestText: "Elimina la tabla" }).uncertaintyReasons, ["INSUFFICIENT_EVIDENCE"])
})

test("AC2: the gate is generic; no unsupported-language word list remains", () => {
  const source = readFileSync(join(ROOT, "src/core/classification.ts"), "utf8")
  for (const word of ["el problema", "concurrencia", "por favor", "resolver", "hacer"]) {
    assert.ok(!source.includes(word), word)
  }
})

test("AC3: supported, mixed, code, and foreign-name requests stay classified", () => {
  for (const requestText of PRESERVED) {
    assert.equal(lacksSupportedLanguage(requestText), false, requestText)
    assert.equal(classify({ requestText }).status, "classified", requestText)
  }
  // Code alone is never judged by language.
  for (const text of ["`const x = 1`", "```\nfn main() {}\n```", "src/core/language-gate.ts", "parseConfig()"]) {
    assert.equal(lacksSupportedLanguage(text), false, text)
  }
})

test("AC3: the gate admits every non-held-out corpus record", () => {
  const records = corpus()
  assert.ok(records.length >= 160)
  for (const record of records) assert.equal(lacksSupportedLanguage(record.requestText), false, record.requestText.slice(0, 80))
})

test("AC4: unsupported follow-ups never inherit, and unsupported prior requests are no referent", () => {
  const supported: ContextMessage[] = [
    { role: "user", text: "Implement tenant isolation across the billing and auth services with a rollback plan." },
    { role: "assistant", text: "Shall I proceed?" },
  ]
  for (const text of ["Sí, adelante con la implementación del plan completo.", "はい、続けてください。"]) {
    const result = assessTask({ request: { text }, conversation: { availability: "provided", value: supported } })
    assert.equal(result.status, "uncertain", text)
    assert.deepEqual(result.uncertaintyReasons, ["UNSUPPORTED_LANGUAGE"], text)
  }
  for (const prior of ["Corrige el error en el servicio de autenticación.", "Implemente o cache distribuído entre os serviços com testes."]) {
    const value: ContextMessage[] = [{ role: "user", text: prior }, { role: "assistant", text: "Shall I start?" }]
    for (const text of ["go ahead", "continue", "vas-y"]) {
      const result = assessTask({ request: { text }, conversation: { availability: "provided", value } })
      assert.deepEqual(result.uncertaintyReasons, ["CONTEXT_REQUIRED"], `${prior} → ${text}`)
    }
    // An explicit operation keeps its request-only result: no floors from an unsupported referent.
    const fix = classify({ requestText: "now fix it", context: { messages: value, incomplete: false } })
    assert.equal(fix.status === "classified" ? fix.context.status : "uncertain", "none")
  }
})

test("AC5: projection equivalence holds on the new fixtures", () => {
  const value: ContextMessage[] = [{ role: "user", text: "Corrige el error en el servicio de autenticación." }]
  for (const text of [...Object.values(UNSUPPORTED).flat(), ...PRESERVED]) {
    for (const input of [{ request: { text } }, { request: { text }, conversation: { availability: "provided" as const, value } }]) {
      const { assessment, classification } = assessWithProjection(input)
      assert.deepEqual(assessment, assessTask(input))
      const context = input.conversation ? { messages: input.conversation.value, incomplete: false } : undefined
      assert.deepEqual(classification, classify(context ? { requestText: text, context } : { requestText: text }))
    }
  }
})
