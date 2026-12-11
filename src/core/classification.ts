import { lacksSupportedLanguage } from "./language-gate.ts"

export const REASONING_LEVELS = [
  "TRIVIAL",
  "SIMPLE",
  "STANDARD",
  "COMPLEX",
  "ADVANCED",
  "EXPERT",
] as const

export type ReasoningLevel = (typeof REASONING_LEVELS)[number]

export type SignalCode =
  | "INTENT_GREETING" | "INTENT_ACKNOWLEDGEMENT" | "INTENT_FACT" | "INTENT_TRANSFORM"
  | "INTENT_EXPLAIN" | "INTENT_IMPLEMENT" | "INTENT_DEBUG" | "INTENT_DESIGN"
  | "INTENT_AUDIT" | "INTENT_COMPARE" | "INTENT_VERIFY" | "INTENT_CONTINUE"
  | "SCOPE_SINGLE" | "SCOPE_MULTISTEP" | "SCOPE_MULTICOMPONENT" | "DEPENDENCY_CHAIN"
  | "CONSTRAINT_INTERACTION" | "TRADEOFF_REQUIRED" | "ARTIFACT_CODE"
  | "ARTIFACT_STACK_TRACE" | "ARTIFACT_SCHEMA_OR_CONFIG" | "ARTIFACT_DOCUMENT"
  | "ARTIFACT_FORMAL_OR_MATH" | "ARTIFACT_QUOTED_OR_EXAMPLE" | "ARTIFACT_TOOL_OUTPUT"
  | "RISK_SECURITY_ENGAGED" | "RISK_DATA_LOSS_ENGAGED" | "RISK_CORRECTNESS_CRITICAL"
  | "RISK_CONCURRENCY" | "RISK_DISTRIBUTED_SYSTEM" | "PRECISION_EDGE_CASES"
  | "CONTEXT_REFERENCE" | "CONTEXT_RESOLVED" | "CONTEXT_WINDOW_INCOMPLETE"
  | "OPERATION_NEGATED_OR_QUOTED" | "SIGNALS_CONFLICT"

export type UncertaintyReason =
  | "EMPTY_REQUEST" | "INVALID_INPUT" | "INPUT_LIMIT_EXCEEDED"
  | "CONTEXT_REQUIRED" | "CONTEXT_INCOMPLETE" | "AMBIGUOUS_OPERATION"
  | "CONFLICTING_EVIDENCE" | "INSUFFICIENT_EVIDENCE" | "UNSUPPORTED_LANGUAGE"

export type ContextMessage = { role: "user" | "assistant" | "tool"; text: string }
export type ClassificationInput = {
  requestText: string
  context?: { messages: readonly ContextMessage[]; incomplete: boolean }
}
export type ContextDependency = {
  status: "none" | "resolved" | "unresolved"
  messagesConsulted: number
  incomplete: boolean
}
type Base = {
  confidence: "LOW" | "MEDIUM" | "HIGH"
  signals: readonly SignalCode[]
  context: ContextDependency
}
export type ClassifiedResult = Base & {
  status: "classified"
  level: ReasoningLevel
  confidence: "MEDIUM" | "HIGH"
  uncertaintyReasons: readonly []
}
export type UncertainResult = Base & {
  status: "uncertain"
  level?: never
  confidence: "LOW"
  uncertaintyReasons: readonly [UncertaintyReason, ...UncertaintyReason[]]
}
export type ClassificationResult = ClassifiedResult | UncertainResult
/** Story 0016: reasons a classified result is capped below HIGH confidence (Story 0015 C6). */
export type ConfidenceLimiter =
  | "precedence" | "acknowledgement_prefix" | "repair_demotion" | "document_edit" | "restructuring"

const MAX_REQUEST_UNITS = 16_384
const MAX_REQUEST_BYTES = 16 * 1024
const MAX_CONTEXT_MESSAGES = 4
const MAX_MESSAGE_UNITS = 4_096
const MAX_MESSAGE_BYTES = 2 * 1024
const MAX_CONTEXT_BYTES = 8 * 1024
const encoder = new TextEncoder()

type Intent =
  | "greeting" | "ack" | "fact" | "transform" | "explain" | "implement"
  | "debug" | "design" | "audit" | "compare" | "verify" | "continue" | "unknown"
type Evidence = {
  intent: Intent
  signals: Set<SignalCode>
  text: string
  artifact: boolean
  ambiguousOperation: boolean
  /** Story 0015 C6: why confidence is capped (precedence, a set-aside prefix, or a reclassification). */
  limiters: Set<ConfidenceLimiter>
  /** Story 0019 D2: deliberation features; they feed reasoning demand only, never the level. */
  features: Set<DeliberationFeature>
  /** Story 0020 L1/L3: a bounded mechanical code or text edit with no other operation or constraint. */
  mechanicalOnly: boolean
}

/** Story 0020 D1/D3: closed French–English mechanical edit operations and their routine companions. */
const MECHANICAL_OP = /\b(?:renam\w*|renomm\w*|fix (?:the |a |all )?typos?|corrige\w* (?:la |les )?fautes? de frappe|reformat\w*|sort (?:the )?imports|trier les imports|move (?:the )?files?|deplac\w* (?:le |les )?fichiers?|bump (?:the )?version)\b/gu
const MECHANICAL_COMPANION = /\b(?:update|mettre a jour|met a jour|mets a jour)\s+(?:(?:its|their|the|all|every|ses|leurs|les|toutes les)\s+)?(?:references?|usages?|callsites?|call sites|imports?|appels?)\b|\b(?:run|execute|executer|lance|lancer|relance\w*)\s+(?:(?:the|its|les|ses)\s+)?(?:\w+\s+)?tests?\b/gu
/** A code identifier in the original text: backticked, camelCase, or snake_case. */
const CODE_IDENTIFIER = /`[^`\n]+`|\b[a-z]+[A-Z][A-Za-z0-9]*\b|\b[a-z0-9]+_[a-z0-9_]+\b/u

/** Story 0019 D2: closed French–English deliberation features (fixed at Gate 1; Gate 2 may only remove forms). */
export type DeliberationFeature = "mechanical" | "unresolved_decision" | "rigor"
const DELIBERATION_FEATURES: ReadonlyArray<[DeliberationFeature, RegExp]> = [
  ["mechanical", /\b(?:renam\w*|renomm\w*|typos?|coquilles?|fautes? de frappe|reformat\w*|formatting|indent\w*|bump (?:the )?version|sort (?:the )?imports|trier les imports|move (?:the )?files?|deplac\w* (?:le |les )?fichiers?)\b/u],
  ["unresolved_decision", /\b(?:decide|choose|determine (?:how|which|whether|the best)|how (?:to|should we|do we) (?:resolve|handle|reconcile)|which approach|open questions?|unresolved|decider|choisir|choisis|determiner (?:comment|quel\w*)|comment (?:resoudre|gerer|reconcilier)|quelle approche|questions? ouvertes?)\b/u],
  ["rigor", /\b(?:prove|proof(?! of concept)|formally verify|formal (?:verification|proof)|linearizab\w*|show that\b.{0,60}\b(?:always|never|holds)|prouve\w*|preuve(?! de concept)|demontr\w*|verifi\w* formellement|verification formelle|linearisab\w*)\b/u],
]

const add = (set: Set<SignalCode>, ...codes: SignalCode[]) => codes.forEach((c) => set.add(c))
const bytes = (text: string) => encoder.encode(text).byteLength
const QUOTE_PAIRS: Readonly<Record<string, string>> = {
  '"': '"',
  "'": "'",
  "“": "”",
  "‘": "’",
  "«": "»",
}

function uncertain(
  reasons: UncertaintyReason[],
  signals: Set<SignalCode>,
  context: ContextDependency,
): UncertainResult {
  const unique = [...new Set(reasons)]
  return {
    status: "uncertain",
    confidence: "LOW",
    signals: [...signals].sort(),
    context,
    uncertaintyReasons: (unique.length ? unique : ["INSUFFICIENT_EVIDENCE"]) as [UncertaintyReason, ...UncertaintyReason[]],
  }
}

function normalize(text: string): string {
  return text.normalize("NFC").toLowerCase().replace(/[\u2018\u2019]/gu, "'").replace(/\p{White_Space}+/gu, " ").trim()
}

/** Masks quoted/code/block-quoted material without returning or retaining it. */
function instructionText(text: string, signals: Set<SignalCode>): string {
  const out = text.split("")
  let inFence = false
  let quoteEnd = ""
  let inlineTicks = 0
  let lineStart = true
  let blockQuote = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (lineStart) {
      let j = i
      while (text[j] === " " || text[j] === "\t") j++
      blockQuote = text[j] === ">"
      if (blockQuote) add(signals, "ARTIFACT_QUOTED_OR_EXAMPLE")
      lineStart = false
    }
    const newline = ch === "\n"
    if (newline) {
      lineStart = true
      inlineTicks = 0
      if (!inFence) blockQuote = false
    }
    if (inFence && ch === "`" && (i === 0 || text[i - 1] === "\n")) {
      let count = 1
      while (text[i + count] === "`") count++
      if (count >= 3) {
        inFence = false
        for (let k = i; k < i + count; k++) out[k] = " "
        i += count - 1
        continue
      }
    }
    if (inFence || blockQuote) {
      if (ch !== "\n") out[i] = " "
      continue
    }
    if (ch === "`") {
      let count = 1
      while (text[i + count] === "`") count++
      if (count >= 3) inFence = !inFence
      else inlineTicks = inlineTicks ? 0 : count
      add(signals, "ARTIFACT_CODE")
      for (let k = i; k < i + count; k++) out[k] = " "
      i += count - 1
      continue
    }
    if (inlineTicks) {
      if (ch === "`") inlineTicks = 0
      if (ch !== "\n") out[i] = " "
      continue
    }
    if (quoteEnd) {
      const apostropheInsideWord = (ch === "'" || ch === "’") && i > 0 && i + 1 < text.length
        && /[\p{L}\p{N}]/u.test(text[i - 1]!) && /[\p{L}\p{N}]/u.test(text[i + 1]!)
      if (ch === quoteEnd && !apostropheInsideWord) quoteEnd = ""
      if (ch !== "\n") out[i] = " "
      continue
    }
    const inWordApostrophe = (ch === "'" || ch === "’" || ch === "‘") && i > 0 && i + 1 < text.length
      && /[\p{L}\p{N}]/u.test(text[i - 1]!) && /[\p{L}\p{N}]/u.test(text[i + 1]!)
    if (QUOTE_PAIRS[ch] && !inWordApostrophe) {
      quoteEnd = QUOTE_PAIRS[ch]!
      add(signals, "ARTIFACT_QUOTED_OR_EXAMPLE", "OPERATION_NEGATED_OR_QUOTED")
      out[i] = " "
    } else if ((ch === "”" || ch === "’" || ch === "»") && !inWordApostrophe) {
      add(signals, "SIGNALS_CONFLICT")
      out[i] = " "
    }
  }
  if (quoteEnd || inlineTicks) add(signals, "SIGNALS_CONFLICT")
  return out.join("")
}

function hasInteractingConstraints(text: string): boolean {
  const constraints = [
    /\b(?:backward compatibility|compatibility)\b/u,
    /\b(?:public response|existing behavior|existing behaviour)\b/u,
    /\b(?:rollback|roll back|recovery plan|retour arriere|plan de reprise)\b/u,
    /\b(?:no downtime|without downtime|availability|service continuity|sans interruption|disponibilite|continuite du service)\b/u,
    /\b(?:authorization|tenant isolation|data integrity|consistency)\b/u,
    /\b(?:performance|latency|resource limit|cost)\b/u,
  ]
  const distinct = constraints.filter((pattern) => pattern.test(text)).length
  return distinct >= 2
    || /\b(?:trade-?off|simultaneously|at the same time|interdependent constraints?)\b/u.test(text)
}

function isBoundedDefinition(text: string): boolean {
  return /\b(?:meaning of|ce que signifie|what .{1,60} means|what .{1,60} mean|briefly explain|explain briefly|explain in (?:one|two|one or two) sentences|en une ou deux phrases)\b/u.test(text)
}

/**
 * Story 0015 C3: bounded inflections of an English word list, matched on lower-case,
 * accent-stripped text. It covers verbal -s/-es/-ed/-d/-ing and short-stem consonant doubling only;
 * nominal forms are listed explicitly where a lexicon needs them.
 */
function englishForms(words: readonly string[]): string {
  const forms = new Set<string>()
  for (const word of words) {
    forms.add(word)
    forms.add(`${word}s`)
    if (/(?:s|x|z|ch|sh)$/u.test(word)) forms.add(`${word}es`)
    if (word.endsWith("e")) {
      const stem = word.slice(0, -1)
      forms.add(`${word}d`).add(`${stem}ing`)
    } else if (/[^aeiou]y$/u.test(word)) {
      const stem = word.slice(0, -1)
      forms.add(`${stem}ies`).add(`${stem}ied`).add(`${word}ing`)
    } else {
      forms.add(`${word}ed`).add(`${word}ing`)
      if (word.length <= 5 && /[^aeiou][aeiou][bcdfgklmnprtvz]$/u.test(word)) {
        const last = word.at(-1)!
        forms.add(`${word}${last}ed`).add(`${word}${last}ing`)
      }
    }
  }
  return `(?:${[...forms].sort((a, b) => b.length - a.length).join("|")})`
}

/** Story 0015 C3: bounded present, imperative, and participle forms of French `-er` verbs (accents stripped). */
function frenchForms(infinitives: readonly string[]): string {
  const forms = new Set<string>()
  for (const verb of infinitives) {
    const stem = verb.slice(0, -2)
    for (const suffix of ["er", "e", "es", "ent", "ez", "ons", "ee", "ees", "ant"]) forms.add(`${stem}${suffix}`)
  }
  return `(?:${[...forms].sort((a, b) => b.length - a.length).join("|")})`
}

const DESTRUCTIVE_VERBS = `(?:${englishForms(["delete", "drop", "erase", "purge", "wipe", "truncate"])}|${frenchForms(["supprimer", "effacer", "purger"])})`
const DATA_LOSS_TERMS = `(?:${DESTRUCTIVE_VERBS}|deletions?|truncation|erasure|data loss|irreversible|perte de donnees)`
const SECURITY_TERMS = String.raw`(?:security|authentication|privileges?|auth|securite|authentification)`
const SECURITY_RE = new RegExp(String.raw`\b${SECURITY_TERMS}\b`, "u")
const DATA_LOSS_RE = new RegExp(String.raw`\b${DATA_LOSS_TERMS}\b`, "u")
/** Terms whose presence keeps an acknowledgement-led message from counting as acknowledgement-only. */
const RISK_TERMS = new RegExp(String.raw`\b(?:${SECURITY_TERMS}|authorization|autorisation|${DATA_LOSS_TERMS}|invariants?|correctness|integrity|integrite|consistency|coherence|race condition|concurren\p{L}*)\b`, "u")

/** Story 0015 C1: leading acknowledgement, politeness, and discourse markers set aside before intent detection. */
const ACK_LEAD = /^(?:thanks|thank you|merci|d'accord|c'est clair|je valide|ok|okay)\b/u
const GRATITUDE_OR_CLOSING = /\b(?:thanks|thank you|merci|c'est clair)\b/u
const DISCOURSE_PREFIX = new RegExp(
  String.raw`^\s*(?:(?:thanks|thank you|merci)\s+(?:for|pour)\b[^.!?;\n]*|thanks|thank you|merci(?! de\b)(?: beaucoup| bien)?|okay|ok|d'accord|c'est clair|je valide|parfait|great|cool|super|alright|all right|so|now|then|alors|maintenant|donc|ensuite|bien|tres bien)(?=$|[\s,.!;:])[\s,.!;:]*`,
  "u",
)
const REQUEST_MARKER = /\b(?:please|can you|could you|would you|peux-tu|pouvez-vous|pourrais-tu|pourriez-vous|merci de|stp|s'il te plait|s'il vous plait)\b/u

/**
 * Story 0017 D2: whole-request approvals of a proposed next step. They form a continuation of the
 * prior task: never an acknowledgement, and never resolvable without conversation context.
 */
const APPROVAL_ONLY = /^(?:(?:yes|yeah|yep|sure|oui|ouais)[\s,.!;:]*)?(?:(?:please|s'il te plait|s'il vous plait|stp)[\s,.!;:]*)?(?:go ahead|go for it|go on|proceed|do it|let's do it|lets do it|let's go|make it so|yes|yeah|yep|sure|oui|ouais|vas-y|vas y|allez-y|allez y|fais-le|fais le|faites-le|faites le|lance|lance-toi|lancez|procede|procedez|on y va|c'est parti|go)(?:[\s,.!;:]+(?:please|now|then|maintenant|stp|s'il te plait|s'il vous plait))?[\s,.!;:]*$/u
/** Story 0017: anaphoric references to steps or items of the prior task. */
const ANAPHOR = /\b(?:the (?:first|second|third|next|last|final|remaining|other|following|previous) (?:steps?|ones?|items?|parts?|points?|tasks?|phases?)|the rest|la suite|le reste|(?:la |l')(?:premiere|deuxieme|seconde|troisieme|prochaine|derniere) (?:etapes?|partie|tache|phase)|les (?:etapes|taches) (?:suivantes|restantes))\b/u
/**
 * Story 0040 P1: lexical reference words for an unrecognised operation. A pronoun or demonstrative in
 * the first group counts only when clause-final, or a demonstrative directly followed by a noun.
 * Relative or object pronouns mid-clause ("the dashboards show spikes that don't match", "reach it from
 * home") have an antecedent in the request, so they are not references. The other words keep their
 * prior behaviour.
 */
const PRONOUN_REFERENCE = /\b(it|that|those|cela|ca|ceci)\b/gu
const OTHER_REFERENCE = /\b(?:same|previous|above|precedent|precedente)\b/u
const CLAUSE_FINAL_TAIL = /^(?:\s+(?:too|again|now|also|as well|aussi|encore|maintenant))?\s*(?:[.!?,;:]|$)/u
const DEMONSTRATIVE_NOUN_TAIL = /^\s+(?:file|files|fichier|fichiers|change|changes|changement|changements|pr|pull request|branch|function|fonction|endpoint|bug|code|tests?|error|erreur|patch|diff|story|module|script|service|config|feature|issue)\b/u
/** Story 0040 guard: a pronoun that starts a further action ("do that and then…") still points at a referent. */
const CONTINUATION_TAIL = /^\s+(?:and|then|or|but|et|puis|ou)\b/u
function hasLexicalReference(text: string): boolean {
  if (OTHER_REFERENCE.test(text)) return true
  for (const match of text.matchAll(PRONOUN_REFERENCE)) {
    const tail = text.slice(match.index + match[0].length)
    if (CLAUSE_FINAL_TAIL.test(tail) || CONTINUATION_TAIL.test(tail)) return true
    if (match[1] !== "it" && DEMONSTRATIVE_NOUN_TAIL.test(tail)) return true
  }
  return false
}
/** Story 0017 D3: a request-final pronoun object, or a French imperative clitic, pointing at the prior task. */
const TRAILING_REFERENCE = /(?:\b(?:it|that|them|those|this)(?:\s+(?:too|as well|again|now|also))?\s*[.!?]*$|-(?:le|la|les)\b)/u
/** Signals a resolved prior user task contributes to a follow-up (inheritance) or a reference (floors). */
const INHERITABLE_SIGNAL = (s: SignalCode) => s.startsWith("RISK_") || s === "SCOPE_MULTISTEP"
  || s === "SCOPE_MULTICOMPONENT" || s === "CONSTRAINT_INTERACTION" || s === "DEPENDENCY_CHAIN"
  || s === "TRADEOFF_REQUIRED"

/**
 * Story 0029 D1: a short choice of a numbered option that the nearest prior assistant message
 * proposed. Stage 1 recognises option numbers and ordinals only; content matching is deferred (D2).
 */
const SELECTION_VERB = String.raw`(?:(?:go with|go for|pick|choose|take|i'?ll take|i'?d take|i would take|i would go with|i'?d go with|i'?ll go with|let'?s go with|let'?s take|go|je prends|je choisis|je vais prendre|je vais avec|j'irai avec|prends|prendre|choisis|choisir|vas-y avec|allez-y avec|on prend|on part sur|ok pour|ok avec)\s+)?`
const SELECTION_ARTICLE = String.raw`(?:(?:the|l'|la|le|les)\s*)?`
const SELECTION_NUMBER = String.raw`(?:(?:option|numero|number|n°|no\.?)\s*)?\(?([1-9])\)?`
const SELECTION_ORDINAL = String.raw`(first|premiere?|second(?:e)?|deuxieme|third|troisieme|fourth|quatrieme|fifth|cinquieme)`
const SELECTION_NOUN = String.raw`(?:\s+(?:one|option|choice|solution))?`
const SELECTION_SUFFIX = String.raw`(?:\s+(?:me convient|me va|sounds right|works|works for me|ca marche|please|stp|s'il te plait|thanks|merci))?`
const SELECTION_RE = new RegExp(
  String.raw`^${SELECTION_VERB}${SELECTION_ARTICLE}(?:${SELECTION_NUMBER}|${SELECTION_ORDINAL})${SELECTION_NOUN}${SELECTION_SUFFIX}[.!]?$`,
  "u",
)
const ORDINAL_VALUE: Record<string, number> = {
  first: 1, premier: 1, premiere: 1, second: 2, seconde: 2, deuxieme: 2, third: 3, troisieme: 3,
  fourth: 4, quatrieme: 4, fifth: 5, cinquieme: 5,
}
const SELECTION_MAX_WORDS = 8

/** The option number a short selection names, or `undefined` when the request is not a selection. */
function selectedOptionNumber(request: string): number | undefined {
  if (request.trim().split(/\s+/u).length > SELECTION_MAX_WORDS) return undefined
  const folded = normalize(request).replace(/[,;:]/gu, " ").replace(/\s+/gu, " ").trim()
    .normalize("NFD").replace(/\p{M}/gu, "")
  const match = SELECTION_RE.exec(folded)
  if (!match) return undefined
  return match[1] !== undefined ? Number(match[1]) : ORDINAL_VALUE[match[2]!]
}

/** The number of options an assistant message enumerates as 1..n (n ≥ 2), or 0. */
function enumeratedOptionCount(text: string): number {
  const folded = text.normalize("NFD").replace(/\p{M}/gu, "")
  const found = new Set<number>()
  for (const match of folded.matchAll(/\((\d)\)|(?:^|\n)\s*(\d)[.)]\s/gu)) found.add(Number(match[1] ?? match[2]))
  let count = 0
  while (found.has(count + 1)) count++
  return count >= 2 ? count : 0
}

/**
 * Story 0030 D1/D2: a short request that names the action the prior assistant message proposed
 * ("proceed with the proposed correction", "apply the proposed fix", "applique la correction
 * proposée", "on part sur cette approche"). Narrow on purpose: a proposal noun and a proposal word or
 * deictic determiner, optionally after an approval verb, in a request of at most 10 words.
 */
const PROPOSAL_NOUN = String.raw`(?:correction|fix|approach|solution|approche|plan|option|change|modification|patch|version|proposition|idee)`
const PROPOSAL_ADJ = String.raw`(?:proposed|proposee?|suggested|suggeree?|recommended|recommandee?)`
const PROPOSAL_REFERENCE_RE = new RegExp(String.raw`\b(?:(?:the|la|le|les|this|that|cette|cet|ce)\s+)?${PROPOSAL_ADJ}\s+${PROPOSAL_NOUN}\b|\b(?:la|le|cette|cet|ce)\s+${PROPOSAL_NOUN}\s+${PROPOSAL_ADJ}\b|\b(?:proceed with|proceed|apply|go ahead with|go with|let'?s go with|we go with|i'?ll go with|on part sur|applique|appliquer|proc[eé]der avec|vas-y avec|prends|je prends|on prend)\s+(?:the|this|that|cette|cet|ce|la|le)\s+${PROPOSAL_NOUN}\b`, "u")
/** The nearest assistant message proposes something (a proposal word, not merely a question). */
const ASSISTANT_PROPOSES_RE = /\b(?:propose|proposes|proposed|suggest|suggests|suggested|recommend|recommends|recommended|je propose|je suggere|je recommande|proposition|suggestion|recommandation)\b/u
const PROPOSAL_MAX_WORDS = 10

/** Story 0030 D1/D2: the request names the proposed action of the nearest assistant message. */
function isProposalReference(request: string, consulted: readonly ContextMessage[]): boolean {
  if (request.trim().split(/\s+/u).length > PROPOSAL_MAX_WORDS) return false
  const folded = normalize(request).replace(/[,;:]/gu, " ").replace(/\s+/gu, " ").trim()
    .normalize("NFD").replace(/\p{M}/gu, "")
  if (!PROPOSAL_REFERENCE_RE.test(folded)) return false
  const nearestAssistant = [...consulted].reverse().find((m) => m.role === "assistant")
  if (!nearestAssistant) return false
  const assistant = nearestAssistant.text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
  return ASSISTANT_PROPOSES_RE.test(assistant) || enumeratedOptionCount(nearestAssistant.text) > 0
}

/** Story 0029 D1: the request selects an option the nearest assistant message enumerated. */
function isOptionSelection(request: string, consulted: readonly ContextMessage[]): boolean {
  const selected = selectedOptionNumber(request)
  if (selected === undefined) return false
  const nearestAssistant = [...consulted].reverse().find((m) => m.role === "assistant")
  if (!nearestAssistant) return false
  const offered = enumeratedOptionCount(nearestAssistant.text)
  return offered > 0 && selected <= offered
}

function stripDiscourse(text: string): string {
  let current = text
  for (let i = 0; i < 5; i++) {
    const next = current.replace(DISCOURSE_PREFIX, "")
    if (next === current) break
    current = next
  }
  return current
}

/** Story 0015 C4: request frames in which audit and design verbs denote a requested operation. */
const REQUEST_FRAME = String.raw`(?:^|[;.!?:]\s*|\b(?:please|also|then|and|et|puis|veuillez)\s+|\b(?:can|could|would|will) you\s+(?:please\s+)?|\bi (?:need|want) you to\s+|\b(?:peux|pourrais)-tu\s+|\b(?:pouvez|pourriez)-vous\s+|\bmerci de\s+|\bje (?:veux|voudrais) que tu\s+)`
const AUDIT_VERB = String.raw`(?:audit(?:er|e)?|review security|security review|revue de securite|controle de securite|review|inspect(?:er)?|relis(?:ez|ent)?|relire|assess|evaluate|look over|go over|passe(?:r|z)? en revue)`
const AUDIT_NOUN_FRAME = String.raw`\b(?:do|perform|run|conduct|carry out|faire|fais|faites|effectuer|effectue|realiser|realise|mener)\s+(?:(?:a|an|the|une|un|la|le|l')\s*)?(?:(?:full|quick|thorough|complete|detailed|security|code|rapide|approfondie|detaillee)\s+)*(?:review|audit|revue)\b`
const AUDIT_PASSIVE_FRAME = String.raw`\b(?:needs?|must|should|has to|have to|doit|doivent)\s+(?:to\s+)?(?:be|etre)\s+(?:audited|reviewed|inspected|audite\w*|revu\w*)\b`

/** Story 0015 C2: representation-preserving text operations; they never engage risk. */
const TEXT_TRANSFORM = String.raw`(?:translate|traduire|traduis|traduit|traduisez|format|formater|formate|formatez|reformat|summari[sz]e|resumer|resumez|synthesize|synthesise|reformuler|reformule|reformulez|paraphraser|paraphrase|mets en forme|mettre en forme)`
/** Story 0015 C2: restructuring verbs; implement-class when they act on code or systems. */
const GENERIC_TRANSFORM = String.raw`(?:rewrite|turn (?:this )?.{1,40} into|transform|transformer|transforme|transformez|reecrire|reecris|reecrivez|replace|remplacer|remplace|remplacez|rename|renommer|renomme|renommez|extract|extraire|extrais|extrayez)`
const GENERIC_TRANSFORM_RE = new RegExp(String.raw`\b${GENERIC_TRANSFORM}\b`, "u")
const CODE_OBJECT = /\b(?:middleware|services?|microservices?|modules?|endpoints?|functions?|class(?:es)?|components?|apis?|handlers?|controllers?|monolith|codebase|code|schemas?|databases?|database tables?|columns?|pipelines?|methods?|variables?|helpers?|interfaces?|logic|libraries|library|packages?|authentication|auth|fonctions?|methodes?|classes?|composants?|logique|base de donnees|colonnes?)\b/u
const TEXT_OBJECT = /\b(?:paragraphs?|sentences?|text|wording|titles?|phrases?|emails?|messages?|paragraphes?|textes?|courriels?|lettres?|notes?|guides?|manuals?|manuels?|wikis?)\b/u

const IMPLEMENT_CORE = String.raw`(?:implement|add|create|build|write|prepare|migrate|migrates|migrated|migrating|ajoute|ajouter|implemente|cree|ecris|produire|produis|creer|preparer|migrer|migre|migrez|lancer|executer|relancer|pousser|ouvrir|effectuer|refactor\w*|refactoris\w*|restructur\w*|${DESTRUCTIVE_VERBS})`
const IMPLEMENT_CORE_RE = new RegExp(String.raw`\b${IMPLEMENT_CORE}\b`, "u")
const IMPLEMENT_EDIT = String.raw`(?:change|update|modify|modifier|mettre a jour)`
const IMPLEMENT_EDIT_RE = new RegExp(String.raw`\b${IMPLEMENT_EDIT}\b`, "u")
/** Story 0015 C5: repair verbs; debugging only together with a defect symptom or a diagnostic operation. */
const REPAIR = String.raw`(?:fix|fixe|corrige|corriger|corrigez|repair|repare|reparer|correct(?:s|ed)?(?=\s+(?:the|this|that|these|those|a|an|my|our|it|all)\b))`
const REPAIR_RE = new RegExp(String.raw`\b${REPAIR}`, "u")
const DIAGNOSTIC = String.raw`(?:debug|debugger|diagnose|diagnostiquer|diagnostic|why does|why can|pourquoi|trace (?:the )?(?:failure|error|stack|execution)|tracer? (?:le )?(?:chemin|parcours)|analy[sz]e|analyser|distinguer|differentiate|investigat\w*|troubleshoot\w*|find (?:out )?why|root[- ]cause|cause racine|enquete\w*|enqueter|trouve\w* pourquoi)`
/** Defect descriptors that indicate debugging only as the object of a repair verb. */
const REPAIR_TARGET_RE = /\b(?:stale|wrong|incorrect(?:ly)?)\b/u
const SYMPTOM = String.raw`(?:bugs?|errors?|erreurs?|fails?|failing|failed|failures?|crash\w*|exceptions?|regressions?|broken|flaky|leaks?|leaking|doesn't work|does not work|ne fonctionne pas|ne marche pas|echoue\w*|echec\w*|plante\w*)`
const DIAGNOSTIC_RE = new RegExp(String.raw`\b${DIAGNOSTIC}\b`, "u")
const SYMPTOM_RE = new RegExp(String.raw`\b${SYMPTOM}\b`, "u")
const DEBUG_RE = new RegExp(String.raw`\b(?:${DIAGNOSTIC}|${SYMPTOM})\b`, "u")
/** Symptom words that name a capability or a report target rather than a defect (Story 0015 C5). */
const SYMPTOM_MODIFIERS = [
  /\b(?:errors?|exceptions?|failures?|regressions?|crash(?:es)?)\s+(?:handling|handlers?|messages?|codes?|logging|logs?|pages?|states?|reporting|reports?|types?|classes?|tests?|boundar\w*|recovery|rates?|scenarios?|modes?|injection)\b/gu,
  /\b(?:gestion des erreurs|messages? d'erreur|codes? d'erreur|pages? d'erreur|tests? de (?:non-)?regression)\b/gu,
  /\b(?:tell me|let me know|report|show me|list|dis-moi|indique-moi|liste)\s+(?:what|which|ce qui|quels?|quelles?)\b[^.;!?]{0,60}/gu,
]

const rules: Array<[Intent, RegExp, SignalCode]> = [
  ["greeting", /^(hi|hello|hey|bonjour|salut|coucou)\b[!. ]*$/u, "INTENT_GREETING"],
  ["continue", /\b(continue|do the same|same fix|next step|carry on|poursuis|fais pareil|meme chose|etape suivante|corrige egalement|je valide.*contin\w*|ok.*continue|approved.*continue|you have my approval.*continue)\b/u, "INTENT_CONTINUE"],
  ["transform", new RegExp(String.raw`\b(?:${TEXT_TRANSFORM}|${GENERIC_TRANSFORM})\b`, "u"), "INTENT_TRANSFORM"],
  ["audit", new RegExp(String.raw`${REQUEST_FRAME}${AUDIT_VERB}\b|${AUDIT_NOUN_FRAME}|${AUDIT_PASSIVE_FRAME}`, "u"), "INTENT_AUDIT"],
  ["verify", /\b(prove|formally verify|verify|validate|establish .*invariant|(?:provide|give|write|produce|construct|fournis|fournir|donne|donner|redige|rediger|ecris)\s+(?:(?:a|an|the|une|la)\s+)?(?:(?:formal|rigorous|formelle|rigoureuse)\s+)?(?:proof|preuve)(?!\s+(?:of|de)\s+concept)|prouve|verifie|verifier|verifiez|verifions|demontrer|demontre|demontrez|confirm|confirms|confirmed|confirmer|confirme|confirmez|vérifier|vérifie)\b/u, "INTENT_VERIFY"],
  ["design", new RegExp(String.raw`${REQUEST_FRAME}(?:design|architect|concois|concevoir)\b|\bredesign\b|\bpropose\b.{0,60}\barchitecture\b`, "u"), "INTENT_DESIGN"],
  ["compare", /\b(compare|comparer|versus|trade-?offs?|compromis)\b/u, "INTENT_COMPARE"],
  ["implement", new RegExp(String.raw`\b(?:${IMPLEMENT_CORE}|${IMPLEMENT_EDIT})\b|\b${REPAIR}`, "u"), "INTENT_IMPLEMENT"],
  ["explain", /\b(explain|describe|what does|how does|expliqu\w*|decris|qu'est-ce que|comment fonctionne|que signifie|qu'est-ce qui signifie)\b/u, "INTENT_EXPLAIN"],
  ["fact", /\b(what is|who is|where is|when did|capital|quelle est|quel est|qui est|combien|quelle commande|quel commande|define|definition)\b/u, "INTENT_FACT"],
]
/** Story 0015 S0: when only non-strong operations compete, the more substantive one wins. */
const PRECEDENCE: readonly Intent[] = ["continue", "implement", "explain", "transform", "fact", "greeting"]

const NEGATABLE_OPERATIONS =
  String.raw`(?:audit(?:er|e)?|review|inspect(?:er)?|debug(?:ger)?|diagnose|diagnostiquer|investigate|trace|tracer|analy[sz]e|analyser|fixe?|corrige|verifie|verify|prove|prouve|design|concevoir|concois|implement(?:er|e)?|refactor|delete|supprimer|effacer|drop|erase|purge|wipe|truncate|translate|traduire|traduis|rewrite|rename|replace|extract|transform(?:er|e|ez)?|formater|formate|resumer|reecrire|reformuler|paraphraser|${DESTRUCTIVE_VERBS})`
const NEGATION_PATTERNS = [
  new RegExp(String.raw`\b(?:do not|don't|never|not)\s+${NEGATABLE_OPERATIONS}(?:\s+[\p{L}\p{N}'-]+){0,6}`, "gu"),
  new RegExp(String.raw`\bne\s+(?:pas|jamais)\s+${NEGATABLE_OPERATIONS}(?:\s+[\p{L}\p{N}'-]+){0,5}`, "gu"),
  new RegExp(String.raw`\bne\s+${NEGATABLE_OPERATIONS}(?:\s+[\p{L}\p{N}'-]+){0,5}\s+(?:pas|jamais)\b`, "gu"),
  new RegExp(String.raw`\bn'${NEGATABLE_OPERATIONS}(?:\s+[\p{L}\p{N}'-]+){0,5}\s+(?:pas|jamais)\b`, "gu"),
  // Story 0015: "without executing" / "sans exécuter" negates running an instruction. Only execution
  // verbs qualify: "without deleting data" or "without breaking authorization" stay risk-bearing constraints.
  new RegExp(String.raw`\b(?:without|sans)\s+(?:executing|running|applying|launching|executer|lancer|appliquer)(?:\s+[\p{L}\p{N}'-]+){0,5}`, "gu"),
]
const NEGATION_MARKERS = /\b(?:do not|don't|never|not|ne|pas|jamais)\b|\bn'/u

function evidence(text: string, role: ContextMessage["role"] | "current"): Evidence {
  const signals = new Set<SignalCode>()
  if (role === "tool") add(signals, "ARTIFACT_TOOL_OUTPUT")
  const active = instructionText(text, signals)
  const normalized = normalize(active)
  const lookup = normalized.normalize("NFD").replace(/\p{M}/gu, "")
  if (/\b(traceback|stack trace|exception|uncaught)\b/u.test(lookup)) add(signals, "ARTIFACT_STACK_TRACE")
  if (/\b(json|yaml|schema|config|configuration|sql|toml)\b/u.test(lookup)) add(signals, "ARTIFACT_SCHEMA_OR_CONFIG")
  if (/\b(function|class|code|snippet|parser|function|code)\b/u.test(lookup)) add(signals, "ARTIFACT_CODE")
  if (/\b(document|documentation|docs|policy|contract|readme|changelog)\b/u.test(lookup)) add(signals, "ARTIFACT_DOCUMENT")
  if (/\b(proof|theorem|invariant|formal|mathematical|equation)\b/u.test(lookup)) add(signals, "ARTIFACT_FORMAL_OR_MATH")

  // Story 0015 C1: intent is read from the request after any leading acknowledgement or discourse markers.
  const ackLed = ACK_LEAD.test(lookup)
  const body = stripDiscourse(lookup)
  const intentLookup = NEGATION_PATTERNS.reduce((text, pattern) => text.replace(pattern, " "), body)
  const unresolvedNegation = /\b(?:do not|don't)\s+(?:never|not)\b|\b(?:never|not)\s+(?:do not|don't)\b/u.test(intentLookup)
  if (intentLookup !== body || NEGATION_MARKERS.test(lookup)) add(signals, "OPERATION_NEGATED_OR_QUOTED")
  if (unresolvedNegation) add(signals, "SIGNALS_CONFLICT")
  const operationLookup = intentLookup
    .replace(/\b(?:if|when|unless|si|lorsque)\b[^.;!?]{0,100}\b(?:fail\w*|error|echec|echou\w*|unavailable)\b/gu, " ")
    .replace(
      /\b(?:please\s+)?(?:include|add|ajoute|ajouter|inclure)\b.{0,80}\b(?:smallest|minimum|minimal|useful|verification)\b[\s\S]*$/u,
      " ",
    )
  const found = rules.filter(([, re]) => re.test(operationLookup))
  // Story 0015 C2: only accented French forms of "résumer" summarize; English "resume" does not.
  if (!found.some(([i]) => i === "transform")
    && /\brésum(?:e|es|ez|é)\b/u.test(stripDiscourse(normalized))) {
    found.push(rules.find(([i]) => i === "transform")!)
  }
  // Story 0015 C5: debugging needs a diagnostic operation or a defect symptom, not a repair verb alone.
  const debugLookup = SYMPTOM_MODIFIERS.reduce((text, pattern) => text.replace(pattern, " "), operationLookup)
  // A symptom alone is a problem statement: it is the debugging operation only when no other
  // strong operation (audit, verify, design, compare) names what to do about the subject.
  const symptom = SYMPTOM_RE.test(debugLookup)
  const otherStrong = found.some(([i]) => ["audit", "verify", "design", "compare"].includes(i))
  const debugFound = DIAGNOSTIC_RE.test(debugLookup)
    || (symptom && (REPAIR_RE.test(operationLookup) || !otherStrong))
    || (REPAIR_RE.test(operationLookup) && REPAIR_TARGET_RE.test(debugLookup))
  if (debugFound) {
    // A repair verb acting on a symptom is the debugging operation itself, not a second operation.
    const repairOnly = !IMPLEMENT_CORE_RE.test(operationLookup) && !IMPLEMENT_EDIT_RE.test(operationLookup)
    const implementIndex = found.findIndex(([i]) => i === "implement")
    if (repairOnly && implementIndex >= 0) found.splice(implementIndex, 1)
    found.push(["debug", DEBUG_RE, "INTENT_DEBUG"])
  }
  const limiters = new Set<ConfidenceLimiter>()
  if (REPAIR_RE.test(operationLookup) && !debugFound) limiters.add("repair_demotion")
  let intent: Intent = found[0]?.[0] ?? "unknown"
  const approvalToContinue = /\b(je valide.*contin\w*|ok.*continue|approved.*continue|you have my approval.*continue)\b/u.test(lookup)
    || (found.length === 0 && APPROVAL_ONLY.test(body))
  if (approvalToContinue) intent = "continue"
  let ambiguousOperation = false
  if (found.length > 1) {
    const primary = found.map(([i]) => i)
    const strong = primary.filter((i) => ["audit", "verify", "debug", "design", "compare"].includes(i))
    if (approvalToContinue) intent = "continue"
    else if (primary.includes("audit") && /^\s*assess\b/u.test(intentLookup)) intent = "audit"
    else if (primary.includes("audit") && primary.includes("explain")
      && /^\s*(?:inspect|review)\b/u.test(intentLookup)
      && /\bexplain how\b/u.test(intentLookup)) intent = "explain"
    else if (strong.includes("audit") && strong.includes("verify") && /^\s*review\b/u.test(intentLookup)
      && !/\bformally prove\b/u.test(intentLookup)) intent = "audit"
    else if (strong.includes("audit") && strong.includes("verify")) {
      ambiguousOperation = true
      add(signals, "SIGNALS_CONFLICT")
    }
    else if (strong.includes("debug") && strong.includes("verify")) intent = "debug"
    else if (primary.includes("implement") && primary.includes("verify")) intent = "implement"
    else if (strong.includes("design") && strong.includes("compare")
      && /^\s*(?:design|architect|redesign|concois|concevoir)\b/u.test(intentLookup)) intent = "design"
    else if (strong.includes("compare")) intent = "compare"
    else if (strong.length === 1) intent = strong[0]!
    else if (new Set(primary).size > 1 && strong.length > 1) {
      ambiguousOperation = true
      add(signals, "SIGNALS_CONFLICT")
    }
    else {
      // Story 0015 S0: rule order no longer decides; the more substantive operation wins.
      intent = PRECEDENCE.find((candidate) => primary.includes(candidate)) ?? primary[0]!
      limiters.add("precedence")
    }
  }

  // Story 0015 C1/D1: an acknowledgement is the intent only when nothing substantive follows it.
  if (ackLed && !approvalToContinue) {
    const remainder = body.replace(/[\s,.!;:]+/gu, " ").trim()
    if (found.length > 0) limiters.add("acknowledgement_prefix")
    else if (!remainder) intent = GRATITUDE_OR_CLOSING.test(lookup) ? "ack" : "continue"
    else if (![...signals].some((s) => s.startsWith("ARTIFACT_"))
      && !RISK_TERMS.test(body) && !active.includes("?") && !REQUEST_MARKER.test(body)) intent = "ack"
    else intent = "unknown"
    add(signals, "INTENT_ACKNOWLEDGEMENT")
  }

  const distinctOperations = new Set(found
    .map(([operation]) => operation)
    .filter((operation) => !["fact", "ack", "greeting", "continue", "unknown"].includes(operation)))
  const operationMentions = operationLookup.match(
    /\b(?:implement|add|change|create|build|write|update|modify|prepare|replace|verify|validate|confirm|review|audit|diagnose|fix|analy[sz]e|inspect|renam\w*|execute|implementer|ajouter|modifier|creer|preparer|remplacer|verifie|verifier|verifiez|confirmer|confirme|examiner|corriger|analyser|renommer|executer)\b/gu,
  )?.length ?? 0
  if (/\b(then|also|plus|puis|ensuite|ainsi que|egalement|aussi)\b/u.test(operationLookup)
    || distinctOperations.size > 1 || operationMentions >= 2) add(signals, "SCOPE_MULTISTEP")
  if (/\b(across|between|multiple|both|services|subsystems|modules|workers|api and worker|entre|plusieurs|deux services|composants|failure scenarios?|shared (?:by|between|across)|partagee? (?:par|entre)|(?:separate|new|dedicated) (?:micro)?service|(?:micro)?service (?:separe|dedie|distinct))\b/u.test(intentLookup)) add(signals, "SCOPE_MULTICOMPONENT")
  if (/\b(after|before|then|until|once|retry|following|apres|avant|jusqu'a|retries?)\b/u.test(intentLookup)) add(signals, "DEPENDENCY_CHAIN")
  if (hasInteractingConstraints(intentLookup)) add(signals, "CONSTRAINT_INTERACTION")

  // Story 0015 C2: editing a document's text is a text transformation; restructuring code or systems is implementation.
  const substantiveScope = signals.has("SCOPE_MULTICOMPONENT") || signals.has("CONSTRAINT_INTERACTION")
  const textObject = signals.has("ARTIFACT_DOCUMENT") || TEXT_OBJECT.test(operationLookup)
  const codeObject = CODE_OBJECT.test(operationLookup)
  if (intent === "implement" && found.some(([i]) => i === "transform") && textObject && !codeObject
    && !substantiveScope && !RISK_TERMS.test(operationLookup)
    && !IMPLEMENT_CORE_RE.test(operationLookup) && !REPAIR_RE.test(operationLookup)
    && IMPLEMENT_EDIT_RE.test(operationLookup)) {
    intent = "transform"
    limiters.add("document_edit")
  }
  const residual = operationLookup.replace(MECHANICAL_OP, " ").replace(MECHANICAL_COMPANION, " ")
  const mechanicalOnly = (intent === "implement" || intent === "transform")
    && new RegExp(MECHANICAL_OP.source, "u").test(operationLookup)
    && !IMPLEMENT_CORE_RE.test(residual) && !IMPLEMENT_EDIT_RE.test(residual) && !REPAIR_RE.test(residual)
    && !signals.has("CONSTRAINT_INTERACTION")
    && found.every(([i]) => i === "implement" || i === "transform")
  // Story 0020 L1: a mechanical edit of code is implementation in both languages, whatever its breadth.
  if (intent === "transform" && mechanicalOnly && (codeObject || CODE_IDENTIFIER.test(text))) {
    intent = "implement"
    limiters.add("restructuring")
  }
  if (intent === "transform" && GENERIC_TRANSFORM_RE.test(operationLookup)
    && (codeObject || ((substantiveScope || RISK_TERMS.test(operationLookup)) && !textObject))) {
    intent = "implement"
    limiters.add("restructuring")
  }

  const intentSignal: Partial<Record<Intent, SignalCode>> = {
    greeting: "INTENT_GREETING", ack: "INTENT_ACKNOWLEDGEMENT", fact: "INTENT_FACT",
    transform: "INTENT_TRANSFORM", explain: "INTENT_EXPLAIN", implement: "INTENT_IMPLEMENT",
    debug: "INTENT_DEBUG", design: "INTENT_DESIGN", audit: "INTENT_AUDIT",
    compare: "INTENT_COMPARE", verify: "INTENT_VERIFY", continue: "INTENT_CONTINUE",
  }
  for (const [, , code] of found) add(signals, code)
  if (intentSignal[intent]) add(signals, intentSignal[intent]!)
  if (approvalToContinue) add(signals, "INTENT_ACKNOWLEDGEMENT")
  // Story 0020 L2: a comparison weighs trade-offs only when criteria or trade-off wording are explicit.
  if (/\b(cost|trade-?off|compromis|compare .*for|compar\w* .*pour|considering|en tenant compte|pros and cons|avantages et inconvenients|which (?:is|one is) (?:better|best)|lequel est (?:le )?meilleur|when to use|quand utiliser)\b/u.test(intentLookup)) add(signals, "TRADEOFF_REQUIRED")
  if (!signals.has("SCOPE_MULTISTEP") && !signals.has("SCOPE_MULTICOMPONENT")) add(signals, "SCOPE_SINGLE")

  // Story 0020 L3: in a mechanical-only edit, risk terms name the edited object; destructive verbs are never mechanical.
  if (!mechanicalOnly) add(signals, ...engagedRiskSignals(intent, intentLookup))
  const artifact = [...signals].some((s) => s.startsWith("ARTIFACT_"))
  const features = new Set(DELIBERATION_FEATURES.filter(([, re]) => re.test(operationLookup)).map(([feature]) => feature))
  return { intent, signals, text: intentLookup, artifact, ambiguousOperation, limiters, features, mechanicalOnly }
}

function engagedRiskSignals(intent: Intent, text: string): SignalCode[] {
  const explicitRiskAnalysis = /\b(?:assess|evaluat\w*|evalue\w*|analy[sz]e|analyser|identify|mitigat\w*|mitiger|viol\w*|breach|exploit|vulnerabilit\w*|threat|break|fail\w*)\b/u.test(text)
  const engages = ["audit", "debug", "design", "verify", "implement"].includes(intent)
    || (intent === "explain" && explicitRiskAnalysis)
  if (!engages) return []

  const result: SignalCode[] = []
  const approvalBoundaryOnly = /\b(?:without|sans)\s+(?:human\s+)?(?:authorization|approval|permission|autorisation|approbation)\b/u.test(text)
    || /\b(?:authorization|approval|permission|autorisation|approbation)\s+to\s+(?:merge|deploy|modify|change|commit|push|fusionner|deployer|modifier)\b/u.test(text)
    || /\b(?:autorisation|authorization)\s+(?:humaine|human)\b/u.test(text)
  if (SECURITY_RE.test(text)
    || (/\b(?:authorization|autorisation)\b/u.test(text) && !approvalBoundaryOnly)) {
    result.push("RISK_SECURITY_ENGAGED")
  }
  if (DATA_LOSS_RE.test(text)) {
    result.push("RISK_DATA_LOSS_ENGAGED")
  }
  if (/\b(invariants?|correctness|double-charge|double charge|consistency|integrity|coherence|integrite)\b/u.test(text)) {
    result.push("RISK_CORRECTNESS_CRITICAL")
  }

  const explicitConcurrency = /\b(race condition|concurren\p{L}*|atomic|check-then-write|exclusive (?:execution|ownership)|leases? expir\w*)\b/u.test(text)
  const retryDuplicateInteraction = /\b(?:retries?|tentatives)\b/u.test(text)
    && /\b(?:duplicates?|doublons?|duplicate delivery)\b/u.test(text)
    && /\b(?:workers?|processing|traitements?|delivery|livraison)\b/u.test(text)
    && /\b(?:interact\w*|interag\w*|between|entre)\b/u.test(text)
  if (explicitConcurrency || retryDuplicateInteraction) result.push("RISK_CONCURRENCY")
  if (/\b(distributed|service-to-service|microservice|network partitions?|lease expir\w*|distributed system|retries across|distribue|inter-services)\b/u.test(text)
    || retryDuplicateInteraction) result.push("RISK_DISTRIBUTED_SYSTEM")
  if (/\b(edge cases?|corner cases?|precision|boundary conditions|cas limites)\b/u.test(text)) {
    result.push("PRECISION_EDGE_CASES")
  }
  return result
}

function requiresSpecificArtifact(text: string): boolean {
  const request = normalize(instructionText(text, new Set())).normalize("NFD").replace(/\p{M}/gu, "")
  return /\b(?:review|inspect|assess|evaluate|analyze|analyse|relis|examiner)\b.{0,100}\b(?:proposed (?:git )?change|changement (?:git )?(?:propose)?|this change|the change|pull request|pr|diff|patch|merge request)\b/u.test(request)
    || /\b(?:review|inspect|assess|evaluate|analyze|analyse|relis|examiner)\b.{0,80}\b(?:(?:proposed|proposee|this|the|la|le|cette|ce)\s+)?(?:engineering\s+)?story\b/u.test(request)
    || /\b(?:review|inspect|assess|evaluate|analyze|analyse|relis|examiner)\b.{0,70}\bstory\b.{0,30}\b(?:proposed|proposee)\b/u.test(request)
    || /\b(?:audit|auditer)\s+(?:(?:this|the|proposed|current|ce|cette|le|la)\s+)?(?:proposed\s+)?(?:git\s+)?(?:change|diff|patch|pull request|pr)\b/u.test(request)
    || /\b(?:prepare|draft|write)\b.{0,80}\b(?:pull request|pr)\b.{0,60}\b(?:summary|description|resume)\b/u.test(request)
    || /\b(?:prepare|draft|write)\b.{0,80}\b(?:summary|description|resume)\b.{0,50}\b(?:for|of|de)\b.{0,30}\b(?:pull request|pr)\b/u.test(request)
    || /\b(?:summari[sz]e|resumer|preparer|relire|analy[sz]e|analyser|analyse|corriger|corrige|examiner|inspecter)\b.{0,80}\b(?:attached|provided|enclosed|joint|jointe|ci-joint|ci-jointe|attached\s+file|fichier\s+(?:joint|jointe))\b/u.test(request)
    || /\b(?:summari[sz]e|resumer|preparer|relire)\b.{0,60}\b(?:this|the|proposed|current|ce|cette|la|le)\s+(?:pull request|pr|change|diff)\b/u.test(request)
}

function requiresPriorDecisionContext(text: string): boolean {
  const request = normalize(instructionText(text, new Set())).normalize("NFD").replace(/\p{M}/gu, "")
  return /\b(?:approve|approves|approved|j'approuve|je valide)\b.{0,100}\b(?:next|prochaine|suivante)\s+(?:(?:limited|bounded|limitee)\s+)?(?:step|etape)\b(?:\s+(?:limited|bounded|limitee))?/u.test(request)
    && /\b(?:summari[sz]e|resumer|what would change|ce qui changerait|before changing|avant toute modification)\b/u.test(request)
}

function hasPriorStepDetails(messages: readonly ContextMessage[]): boolean {
  return messages.some((message) => message.role !== "tool"
    && message.text.length >= 30
    && /\b(?:step|etape|change|modification|implement|add|update|fix|migrate|proposal|proposition)\b/u.test(
      normalize(instructionText(message.text, new Set())).normalize("NFD").replace(/\p{M}/gu, ""),
    ))
}

function containsArtifactPayload(text: string): boolean {
  return /(?:^|\n)\s*(?:diff --git\b|@@\s|---\s+\S|\+\+\+\s+\S|(?:\+|-)\s+\S)/u.test(text)
    || /```(?:[a-z+#.-]+)?\s*\n[\s\S]{20,}?```/iu.test(text)
    || /\b(?:changed|added|removed|replaced|modifié|ajouté|supprimé|remplacé)\b.{0,80}\b(?:from|to|par|avec|pour)\b.{10,}/iu.test(text)
    || /\b(?:changes?|modifications?|changements?)\s*:\s*[\p{L}\p{N}][\s\S]{20,}/iu.test(text)
    || /\b(?:acceptance criteria|scope|non-goals|constraints|criteres d'acceptation|portee)\s*:\s*[\p{L}\p{N}][\s\S]{20,}/iu.test(text)
}

function levelFor(e: Evidence): { level?: ReasoningLevel; reason?: UncertaintyReason; confidence: "MEDIUM" | "HIGH" } {
  const s = e.signals
  if (e.ambiguousOperation) return { reason: "AMBIGUOUS_OPERATION", confidence: "MEDIUM" }
  if (s.has("SIGNALS_CONFLICT")) return { reason: "CONFLICTING_EVIDENCE", confidence: "MEDIUM" }
  if (e.intent === "unknown") return { reason: "INSUFFICIENT_EVIDENCE", confidence: "MEDIUM" }
  if (e.intent === "greeting" || e.intent === "ack") return { level: "TRIVIAL", confidence: "HIGH" }
  if (e.intent === "fact" && /\b(?:quelle commande|which command|what command)\b/u.test(e.text)) {
    return { level: "TRIVIAL", confidence: "HIGH" }
  }
  if (e.intent === "fact") return { level: "SIMPLE", confidence: "HIGH" }
  if (e.intent === "transform") {
    // Story 0015 C2: a text transformation spanning components or interacting constraints is not SIMPLE.
    if (s.has("SCOPE_MULTICOMPONENT") || s.has("CONSTRAINT_INTERACTION")) return { level: "STANDARD", confidence: "MEDIUM" }
    return { level: "SIMPLE", confidence: e.artifact ? "MEDIUM" : "HIGH" }
  }
  if (e.intent === "explain" && (isBoundedDefinition(e.text) || /\bque signifie\b/u.test(e.text))) {
    return { level: "SIMPLE", confidence: "HIGH" }
  }
  if (e.intent === "explain" && /^\s*(?:inspect|review)\b[\s\S]{0,80}\bexplain how\b/u.test(e.text)
    && !s.has("RISK_SECURITY_ENGAGED") && !s.has("RISK_DATA_LOSS_ENGAGED")
    && !s.has("RISK_CORRECTNESS_CRITICAL")) {
    return { level: "STANDARD", confidence: "HIGH" }
  }
  if (e.intent === "implement"
    && /\b(?:rename|renam\w*|renommer)\b[\s\S]{0,100}\b(?:references?|usages?|callsites?|references?)\b[\s\S]{0,100}\b(?:unit tests?|tests?)\b/u.test(e.text)
    && !s.has("SCOPE_MULTICOMPONENT") && !s.has("CONSTRAINT_INTERACTION")) {
    return { level: "STANDARD", confidence: "HIGH" }
  }
  // Story 0020 L1/D1: bounded coding work, whatever its breadth.
  if (e.intent === "implement" && e.mechanicalOnly) return { level: "STANDARD", confidence: "HIGH" }
  if (e.intent === "explain" || e.intent === "implement") {
    let level: ReasoningLevel = "STANDARD"
    if (s.has("SCOPE_MULTISTEP") || s.has("SCOPE_MULTICOMPONENT") || s.has("CONSTRAINT_INTERACTION")) level = "COMPLEX"
    if (s.has("RISK_SECURITY_ENGAGED") || s.has("RISK_DATA_LOSS_ENGAGED") || s.has("RISK_CORRECTNESS_CRITICAL")) level = "ADVANCED"
    if (s.has("RISK_CONCURRENCY") || s.has("RISK_DISTRIBUTED_SYSTEM")) level = "ADVANCED"
    return { level, confidence: level === "STANDARD" && !e.artifact ? "MEDIUM" : "HIGH" }
  }
  if (e.intent === "debug" || e.intent === "design") {
    let level: ReasoningLevel = "COMPLEX"
    if (s.has("RISK_SECURITY_ENGAGED") || s.has("RISK_DATA_LOSS_ENGAGED") || s.has("RISK_CORRECTNESS_CRITICAL")
      || s.has("RISK_CONCURRENCY") || s.has("RISK_DISTRIBUTED_SYSTEM")) level = "ADVANCED"
    if (s.has("SCOPE_MULTICOMPONENT") || s.has("SCOPE_MULTISTEP") || s.has("CONSTRAINT_INTERACTION")) {
      level = level === "ADVANCED" ? "ADVANCED" : "COMPLEX"
    }
    return { level, confidence: level === "ADVANCED" && !s.has("SCOPE_MULTICOMPONENT") ? "MEDIUM" : "HIGH" }
  }
  if (e.intent === "audit") {
    const expertAudit = s.has("RISK_CONCURRENCY") && s.has("RISK_DISTRIBUTED_SYSTEM")
      && s.has("SCOPE_MULTICOMPONENT")
      && /\b(?:reconstruct|counterexamples?|reproducible tests?|fault-injection|failure scenario)\b/u.test(e.text)
    if (expertAudit) return { level: "EXPERT", confidence: "MEDIUM" }
    return {
      level: s.has("RISK_SECURITY_ENGAGED") || s.has("RISK_DATA_LOSS_ENGAGED") || s.has("RISK_CORRECTNESS_CRITICAL") ? "ADVANCED" : "COMPLEX",
      confidence: s.has("SCOPE_MULTICOMPONENT") ? "HIGH" : "MEDIUM",
    }
  }
  if (e.intent === "compare") return {
    level: s.has("TRADEOFF_REQUIRED") || s.has("CONSTRAINT_INTERACTION") || s.has("SCOPE_MULTICOMPONENT") ? "COMPLEX" : "STANDARD",
    confidence: "HIGH",
  }
  if (e.intent === "verify") {
    const rigorous = /\b(prove|formally verify|formal proof|invariants?|prouve|verifie formellement|demontrer)\b/u.test(e.text)
    const boundaries = [s.has("RISK_SECURITY_ENGAGED"), s.has("RISK_CONCURRENCY"), s.has("RISK_DISTRIBUTED_SYSTEM"), s.has("CONSTRAINT_INTERACTION"), s.has("SCOPE_MULTICOMPONENT")].filter(Boolean).length
    if (rigorous && boundaries >= 2) return { level: "EXPERT", confidence: "MEDIUM" }
    return { level: boundaries > 0 ? "ADVANCED" : "COMPLEX", confidence: "MEDIUM" }
  }
  return { reason: "INSUFFICIENT_EVIDENCE", confidence: "MEDIUM" }
}

/**
 * Story 0016: the classification together with the evidence the task assessment derives its
 * dimensions from. Internal to task understanding (`task-assessment.ts`); adapters and provider
 * policies use `classify()` or `assessTask()`.
 */
export type ClassificationAnalysis = {
  result: ClassificationResult
  /** The resolved operation family; a context-resolved continuation carries the inherited one. */
  operation: "greeting" | "acknowledgement" | "fact" | "transform" | "explain" | "implement" | "debug"
    | "design" | "audit" | "compare" | "verify" | "unknown"
  limiters: readonly ConfidenceLimiter[]
  /** Story 0019 D2: deliberation features of the request (empty when uncertain). */
  features: readonly DeliberationFeature[]
  /**
   * Story 0019 D4: for an approval or continuation resolved to a prior user request, that request's
   * own request-only analysis. It lives only for this assessment, like the context it comes from.
   */
  referent?: ClassificationAnalysis
}

const OPERATIONS: Readonly<Record<Intent, ClassificationAnalysis["operation"]>> = {
  greeting: "greeting", ack: "acknowledgement", fact: "fact", transform: "transform", explain: "explain",
  implement: "implement", debug: "debug", design: "design", audit: "audit", compare: "compare",
  verify: "verify", continue: "unknown", unknown: "unknown",
}

/** @internal Story 0016 shared analysis; `classify()` returns exactly its `result`. */
export function analyzeClassification(input: ClassificationInput): ClassificationAnalysis {
  const trace: Trace = {}
  const result = classifyWithTrace(input, trace)
  const evidence = trace.evidence
  const classified = result.status === "classified" && evidence !== undefined
  return {
    result,
    operation: evidence && !evidence.ambiguousOperation ? OPERATIONS[evidence.intent] : "unknown",
    limiters: classified ? [...evidence.limiters].sort() : [],
    features: classified ? [...evidence.features].sort() : [],
    // Request-only, so the recursion stops at one level.
    ...(classified && trace.referentText !== undefined ? { referent: analyzeClassification({ requestText: trace.referentText }) } : {}),
  }
}

export function classify(input: ClassificationInput): ClassificationResult {
  return classifyWithTrace(input, {})
}

/** The nearest prior user message's evidence; Story 0018: a message without a supported-language frame is no referent. */
function priorUserEvidence(consulted: readonly ContextMessage[]): Evidence | undefined {
  const priorUser = [...consulted].reverse().find((m) => m.role === "user")
  return priorUser && !lacksSupportedLanguage(priorUser.text) ? evidence(priorUser.text, "user") : undefined
}

/** Internal analysis trace; `referentText` is set only when a reference resolved to a prior user request. */
type Trace = { evidence?: Evidence; referentText?: string }

function classifyWithTrace(input: ClassificationInput, trace: Trace): ClassificationResult {
  const emptyContext: ContextDependency = { status: "none", messagesConsulted: 0, incomplete: false }
  if (!input || typeof input !== "object" || typeof (input as ClassificationInput).requestText !== "string") {
    return uncertain(["INVALID_INPUT"], new Set(), emptyContext)
  }
  const request = input.requestText
  if (request.length > MAX_REQUEST_UNITS || bytes(request) > MAX_REQUEST_BYTES) {
    return uncertain(["INPUT_LIMIT_EXCEEDED"], new Set(), emptyContext)
  }
  if (!normalize(request)) return uncertain(["EMPTY_REQUEST"], new Set(), emptyContext)
  const contextInput = input.context
  let incomplete = false
  let consulted: ContextMessage[] = []
  const signals = new Set<SignalCode>()
  if (contextInput !== undefined) {
    if (!contextInput || typeof contextInput !== "object" || !Array.isArray(contextInput.messages)
      || typeof contextInput.incomplete !== "boolean") {
      return uncertain(["INVALID_INPUT"], signals, { status: "none", messagesConsulted: 0, incomplete: true })
    }
    // Story 0017 D4: history older than the window is not incompleteness; a declared-partial window is.
    incomplete = contextInput.incomplete
    const tail = contextInput.messages.slice(-MAX_CONTEXT_MESSAGES)
    let total = 0
    for (const message of tail) {
      if (!message || typeof message !== "object" || !["user", "assistant", "tool"].includes(message.role)
        || typeof message.text !== "string") {
        incomplete = true
        continue
      }
      // Story 0017 D5: tool activity is flagged, never read.
      if (message.role === "tool") {
        consulted.push({ role: "tool", text: "" })
        continue
      }
      if (message.text.length > MAX_MESSAGE_UNITS || bytes(message.text) > MAX_MESSAGE_BYTES) {
        incomplete = true
        continue
      }
      const size = bytes(message.text)
      if (total + size > MAX_CONTEXT_BYTES) {
        incomplete = true
        continue
      }
      total += size
      consulted.push(message)
    }
    // The referent (nearest prior user message) lies outside a window that dropped older history.
    if (contextInput.messages.length > MAX_CONTEXT_MESSAGES && !consulted.some((m) => m.role === "user")) {
      incomplete = true
    }
  }
  if (incomplete) add(signals, "CONTEXT_WINDOW_INCOMPLETE")
  // Story 0018: a request without a supported-language frame abstains before any interpretation.
  if (lacksSupportedLanguage(request)) {
    return uncertain(["UNSUPPORTED_LANGUAGE"], signals, { status: "none", messagesConsulted: consulted.length, incomplete })
  }
  const current = evidence(request, "current")
  trace.evidence = current
  current.signals.forEach((s) => signals.add(s))
  const artifactInRequest = containsArtifactPayload(request)
  const artifactInContext = consulted.some((message) => containsArtifactPayload(message.text))
  const requiresArtifact = requiresSpecificArtifact(request)
  const artifactContextResolved = requiresArtifact && !artifactInRequest && artifactInContext && !incomplete
  const priorStepContextResolved = requiresPriorDecisionContext(request)
    && hasPriorStepDetails(consulted)
    && !incomplete
  if (requiresArtifact && !artifactInRequest && (!artifactInContext || incomplete)) {
    add(signals, "CONTEXT_REFERENCE")
    return uncertain([incomplete ? "CONTEXT_INCOMPLETE" : "CONTEXT_REQUIRED"], signals, {
      status: "unresolved",
      messagesConsulted: consulted.length,
      incomplete,
    })
  }
  if (requiresPriorDecisionContext(request) && !priorStepContextResolved) {
    add(signals, "CONTEXT_REFERENCE")
    return uncertain([incomplete ? "CONTEXT_INCOMPLETE" : "CONTEXT_REQUIRED"], signals, {
      status: "unresolved",
      messagesConsulted: consulted.length,
      incomplete,
    })
  }
  // Story 0029 D1: a short choice of an option the prior assistant message enumerated is a reference.
  const optionReference = !incomplete && (isOptionSelection(request, consulted) || isProposalReference(request, consulted))
  const hasReference = current.intent === "continue" || optionReference
    || (current.intent === "unknown"
      && (hasLexicalReference(current.text)
        || ANAPHOR.test(current.text)))
  let resolved = false
  if (hasReference) {
    add(signals, "CONTEXT_REFERENCE")
    const priorEvidence = priorUserEvidence(consulted)
    if (priorEvidence && priorEvidence.intent !== "unknown" && !incomplete) {
      resolved = true
      add(signals, "CONTEXT_RESOLVED")
      // Story 0019 D4: the resolved request's own analysis supplies the follow-up's reasoning demand.
      trace.referentText = [...consulted].reverse().find((m) => m.role === "user")!.text
      // Follow-up operation inherits only the prior user's task category.
      if (current.intent === "continue" || current.intent === "unknown") current.intent = priorEvidence.intent
      const inheritedIntentSignal: Partial<Record<Intent, SignalCode>> = {
        fact: "INTENT_FACT", transform: "INTENT_TRANSFORM", explain: "INTENT_EXPLAIN",
        implement: "INTENT_IMPLEMENT", debug: "INTENT_DEBUG", design: "INTENT_DESIGN",
        audit: "INTENT_AUDIT", compare: "INTENT_COMPARE", verify: "INTENT_VERIFY",
      }
      const inherited = inheritedIntentSignal[priorEvidence.intent]
      if (inherited) {
        add(signals, inherited)
        current.signals.add(inherited)
      }
      for (const s of priorEvidence.signals) {
        if (INHERITABLE_SIGNAL(s)) {
          signals.add(s)
          current.signals.add(s)
        }
      }
      if (consulted.some((m) => m.role === "tool")) {
        add(signals, "ARTIFACT_TOOL_OUTPUT")
        current.signals.add("ARTIFACT_TOOL_OUTPUT")
      }
    } else {
      return uncertain([incomplete ? "CONTEXT_INCOMPLETE" : "CONTEXT_REQUIRED"], signals, {
        status: "unresolved", messagesConsulted: consulted.length, incomplete,
      })
    }
  }
  if (incomplete && hasReference && !resolved) return uncertain(["CONTEXT_INCOMPLETE"], signals, {
    status: "unresolved", messagesConsulted: consulted.length, incomplete,
  })

  // References to negated or quoted operations must not treat those terms as intent.
  if (current.intent === "unknown") {
    return uncertain(["INSUFFICIENT_EVIDENCE"], signals, {
      status: hasReference ? (resolved ? "resolved" : "unresolved") : "none",
      messagesConsulted: consulted.length, incomplete,
    })
  }
  let decision = levelFor(current)
  // Story 0017 D3: an explicit operation that points at the prior task keeps its own operation and
  // takes the resolved referent's risk and scope as floors. It never lowers the request-only result,
  // and an unresolvable referent changes nothing.
  let floorResolved = false
  if (!hasReference && !decision.reason && !["ack", "greeting", "continue", "unknown"].includes(current.intent)
    && !incomplete && (TRAILING_REFERENCE.test(current.text) || ANAPHOR.test(current.text))) {
    const priorEvidence = priorUserEvidence(consulted)
    const floors = priorEvidence && priorEvidence.intent !== "unknown"
      ? [...priorEvidence.signals].filter((s) => INHERITABLE_SIGNAL(s) && !current.signals.has(s))
      : []
    if (floors.length > 0) {
      const floored: Evidence = { ...current, signals: new Set([...current.signals, ...floors]) }
      const raised = levelFor(floored)
      if (raised.level && REASONING_LEVELS.indexOf(raised.level) >= REASONING_LEVELS.indexOf(decision.level!)) {
        decision = raised
        floors.forEach((s) => { signals.add(s); current.signals.add(s) })
        add(signals, "CONTEXT_REFERENCE", "CONTEXT_RESOLVED")
        floorResolved = true
      }
    }
  }
  const context: ContextDependency = {
    status: hasReference || artifactContextResolved || priorStepContextResolved || floorResolved ? "resolved" : "none",
    messagesConsulted: consulted.length,
    incomplete,
  }
  // Story 0020 L5/D5: an approval or continuation projects at least the level of the request it continues.
  if (resolved && trace.referentText !== undefined && decision.level) {
    const referent = classifyWithTrace({ requestText: trace.referentText }, {})
    if (referent.status === "classified" && REASONING_LEVELS.indexOf(referent.level) > REASONING_LEVELS.indexOf(decision.level)) {
      decision = { level: referent.level, confidence: referent.confidence }
    }
  }
  if (decision.reason) return uncertain([decision.reason], signals, context)
  return {
    status: "classified",
    level: decision.level!,
    confidence: current.limiters.size > 0 ? "MEDIUM" : decision.confidence,
    signals: [...signals].sort(),
    context,
    uncertaintyReasons: [],
  }
}
