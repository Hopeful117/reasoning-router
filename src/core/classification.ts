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
}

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

const rules: Array<[Intent, RegExp, SignalCode]> = [
  ["greeting", /^(hi|hello|hey|bonjour|salut|coucou)\b[!. ]*$/u, "INTENT_GREETING"],
  ["ack", /^(thanks|thank you|merci|d'accord|c'est clair|je valide|ok|okay)\b.*$/u, "INTENT_ACKNOWLEDGEMENT"],
  ["continue", /\b(continue|do the same|same fix|next step|carry on|poursuis|fais pareil|meme chose|etape suivante|corrige egalement|je valide.*contin\w*|ok.*continue|approved.*continue|you have my approval.*continue)\b/u, "INTENT_CONTINUE"],
  ["transform", /\b(translate|traduire|traduis|traduit|traduisez|format|formater|formate|formatez|reformat|summari[sz]e|resume|resumer|resumes|resumez|synthesize|synthesise|extract|rename|reecrire|reecris|reecrivez|reformuler|reformule|reformulez|paraphraser|paraphrase|mets en forme|mettre en forme)\b/u, "INTENT_TRANSFORM"],
  ["audit", /\b(audit|auditer|audite|review security|security review|revue de securite|controle de securite)\b/u, "INTENT_AUDIT"],
  ["verify", /\b(prove|formally verify|verify|validate|establish .*invariant|prouve|verifie|demontrer|demontrer formellement)\b/u, "INTENT_VERIFY"],
  ["debug", /\b(debug|debugger|diagnose|diagnostiquer|fix|fixe|corrige|bug|error|fails?|failing|doesn't work|ne fonctionne pas|erreur|echoue|why does|why can|pourquoi|analyse .*error|analyze .*error|analyser .*erreur)\b/u, "INTENT_DEBUG"],
  ["design", /\b(design|architect|redesign|concois|concevoir|migration|propose .*architecture)\b/u, "INTENT_DESIGN"],
  ["compare", /\b(compare|comparer|versus|trade-?offs?|compromis)\b/u, "INTENT_COMPARE"],
  ["implement", /\b(implement|add|change|create|build|write|update|modify|ajoute|ajouter|implemente|modifier|cree|ecris|corrige)\b/u, "INTENT_IMPLEMENT"],
  ["explain", /\b(explain|describe|what does|how does|expliquer|decris|qu'est-ce que|comment fonctionne)\b/u, "INTENT_EXPLAIN"],
  ["fact", /\b(what is|who is|where is|when did|capital|quelle est|quel est|qui est|combien|define|definition)\b/u, "INTENT_FACT"],
 ]

const NEGATABLE_OPERATIONS =
  String.raw`(?:audit(?:er|e)?|debug(?:ger)?|diagnose|diagnostiquer|fixe?|corrige|verifie|verify|prove|prouve|design|concevoir|concois|implement(?:er|e)?|delete|supprimer|effacer|drop|erase|translate|traduire|traduis|formater|formate|resumer|reecrire|reformuler|paraphraser)`
const OPERATION_WORDS = new RegExp(
  String.raw`\b(?:audit(?:er|e)?|debug(?:ger)?|diagnose|diagnostiquer|fixe?|corrige|verifie|verify|prove|prouve|design|concevoir|concois|implement(?:er|e)?|delete|supprimer|effacer|drop|erase|translate|traduire|traduis|format(?:er|e)?|resumer|reecrire|reformuler|paraphraser)\b`,
  "u",
)
const NEGATION_PATTERNS = [
  new RegExp(String.raw`\b(?:do not|don't|never|not)\s+${NEGATABLE_OPERATIONS}(?:\s+[\p{L}\p{N}'-]+){0,6}`, "gu"),
  new RegExp(String.raw`\bne\s+(?:pas|jamais)\s+${NEGATABLE_OPERATIONS}(?:\s+[\p{L}\p{N}'-]+){0,5}`, "gu"),
  new RegExp(String.raw`\bne\s+${NEGATABLE_OPERATIONS}(?:\s+[\p{L}\p{N}'-]+){0,5}\s+(?:pas|jamais)\b`, "gu"),
  new RegExp(String.raw`\bn'${NEGATABLE_OPERATIONS}(?:\s+[\p{L}\p{N}'-]+){0,5}\s+(?:pas|jamais)\b`, "gu"),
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
  if (/\b(document|policy|contract|README)\b/u.test(lookup)) add(signals, "ARTIFACT_DOCUMENT")
  if (/\b(proof|theorem|invariant|formal|mathematical|equation)\b/u.test(lookup)) add(signals, "ARTIFACT_FORMAL_OR_MATH")

  const intentLookup = NEGATION_PATTERNS.reduce((text, pattern) => text.replace(pattern, " "), lookup)
  const unresolvedNegation = NEGATION_MARKERS.test(intentLookup) && OPERATION_WORDS.test(intentLookup)
  if (intentLookup !== lookup || NEGATION_MARKERS.test(lookup)) add(signals, "OPERATION_NEGATED_OR_QUOTED")
  if (unresolvedNegation) add(signals, "SIGNALS_CONFLICT")
  const found = rules.filter(([, re]) => re.test(intentLookup))
  let intent: Intent = found[0]?.[0] ?? "unknown"
  const approvalToContinue = /\b(je valide.*contin\w*|ok.*continue|approved.*continue|you have my approval.*continue)\b/u.test(lookup)
  if (approvalToContinue) intent = "continue"
  let ambiguousOperation = false
  if (found.length > 1) {
    const primary = found.map(([i]) => i)
    const strong = primary.filter((i) => ["audit", "verify", "debug", "design", "compare"].includes(i))
    if (approvalToContinue) intent = "continue"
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
    else intent = primary[0]!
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
  if (/\b(and|then|also|plus|ainsi que|puis|egalement|et|aussi)\b/u.test(intentLookup)) add(signals, "SCOPE_MULTISTEP")
  if (/\b(across|between|multiple|both|services|subsystems|modules|boundary|api and worker|entre|plusieurs|deux services|composants)\b/u.test(intentLookup)) add(signals, "SCOPE_MULTICOMPONENT")
  if (/\b(after|before|then|until|once|retry|following|apres|avant|jusqu'a|retries?)\b/u.test(intentLookup)) add(signals, "DEPENDENCY_CHAIN")
  if (/\b(preserve|while|without|backward compatibility|under .*constraint|maintain|tout en|sans interruption|retour arriere)\b/u.test(intentLookup)) add(signals, "CONSTRAINT_INTERACTION")
  if (intent === "compare" || /\b(cost|trade-?off|compromis|compare .*for)\b/u.test(intentLookup)) add(signals, "TRADEOFF_REQUIRED")
  if (!signals.has("SCOPE_MULTISTEP") && !signals.has("SCOPE_MULTICOMPONENT")) add(signals, "SCOPE_SINGLE")

  const engages = ["audit", "debug", "design", "verify", "implement"].includes(intent)
  if (engages && /\b(security|authentication|authorization|privilege|auth|securite|authentification|autorisation)\b/u.test(intentLookup)) add(signals, "RISK_SECURITY_ENGAGED")
  if (engages && /\b(delete|drop|erase|data loss|irreversible|supprimer|effacer|perte de donnees)\b/u.test(intentLookup)) add(signals, "RISK_DATA_LOSS_ENGAGED")
  if (engages && /\b(invariants?|correctness|double-charge|double charge|consistency|integrity|coherence|integrite)\b/u.test(intentLookup)) add(signals, "RISK_CORRECTNESS_CRITICAL")
  if (engages && /\b(race condition|concurren|concurrent|atomic|check-then-write)\b/u.test(intentLookup)) add(signals, "RISK_CONCURRENCY")
  if (engages && /\b(distributed|service-to-service|microservice|distributed system|retries across|distribue|inter-services)\b/u.test(intentLookup)) add(signals, "RISK_DISTRIBUTED_SYSTEM")
  if (engages && /\b(edge cases?|corner cases?|precision|boundary conditions|cas limites)\b/u.test(intentLookup)) add(signals, "PRECISION_EDGE_CASES")
  const artifact = [...signals].some((s) => s.startsWith("ARTIFACT_"))
  return { intent, signals, text: intentLookup, artifact, ambiguousOperation }
}

function levelFor(e: Evidence): { level?: ReasoningLevel; reason?: UncertaintyReason; confidence: "MEDIUM" | "HIGH" } {
  const s = e.signals
  if (e.ambiguousOperation) return { reason: "AMBIGUOUS_OPERATION", confidence: "MEDIUM" }
  if (s.has("SIGNALS_CONFLICT")) return { reason: "CONFLICTING_EVIDENCE", confidence: "MEDIUM" }
  if (e.intent === "unknown") return { reason: "INSUFFICIENT_EVIDENCE", confidence: "MEDIUM" }
  if (e.intent === "greeting" || e.intent === "ack") return { level: "TRIVIAL", confidence: "HIGH" }
  if (e.intent === "fact") return { level: "SIMPLE", confidence: "HIGH" }
  if (e.intent === "transform") return { level: "SIMPLE", confidence: e.artifact ? "MEDIUM" : "HIGH" }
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
    return { level, confidence: level === "ADVANCED" && !s.has("SCOPE_MULTICOMPONENT") ? "MEDIUM" : "HIGH" }
  }
  if (e.intent === "audit") return {
    level: s.has("RISK_SECURITY_ENGAGED") || s.has("RISK_DATA_LOSS_ENGAGED") || s.has("RISK_CORRECTNESS_CRITICAL") ? "ADVANCED" : "COMPLEX",
    confidence: s.has("SCOPE_MULTICOMPONENT") ? "HIGH" : "MEDIUM",
  }
  if (e.intent === "compare") return {
    level: s.has("TRADEOFF_REQUIRED") || s.has("CONSTRAINT_INTERACTION") || s.has("SCOPE_MULTICOMPONENT") ? "COMPLEX" : "STANDARD",
    confidence: "HIGH",
  }
  if (e.intent === "verify") {
    const rigorous = /\b(prove|formally verify|formal proof|invariant|prouve|verifie formellement|demontrer)\b/u.test(e.text)
    const boundaries = [s.has("RISK_SECURITY_ENGAGED"), s.has("RISK_CONCURRENCY"), s.has("RISK_DISTRIBUTED_SYSTEM"), s.has("CONSTRAINT_INTERACTION"), s.has("SCOPE_MULTICOMPONENT")].filter(Boolean).length
    if (rigorous && boundaries >= 2) return { level: "EXPERT", confidence: "MEDIUM" }
    return { level: boundaries > 0 ? "ADVANCED" : "COMPLEX", confidence: "MEDIUM" }
  }
  return { reason: "INSUFFICIENT_EVIDENCE", confidence: "MEDIUM" }
}

export function classify(input: ClassificationInput): ClassificationResult {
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
    incomplete = contextInput.incomplete || contextInput.messages.length > MAX_CONTEXT_MESSAGES
    if (incomplete) add(signals, "CONTEXT_WINDOW_INCOMPLETE")
    const tail = contextInput.messages.slice(-MAX_CONTEXT_MESSAGES)
    let total = 0
    for (const message of tail) {
      if (!message || typeof message !== "object" || !["user", "assistant", "tool"].includes(message.role)
        || typeof message.text !== "string") {
        incomplete = true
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
  }
  if (incomplete) add(signals, "CONTEXT_WINDOW_INCOMPLETE")
  const current = evidence(request, "current")
  current.signals.forEach((s) => signals.add(s))
  if (/\b(el problema|concurrencia|por favor|resolver el problema)\b/u.test(current.text)) {
    return uncertain(["UNSUPPORTED_LANGUAGE"], signals, {
      status: "none",
      messagesConsulted: consulted.length,
      incomplete,
    })
  }
  const hasReference = current.intent === "continue"
    || (current.intent === "unknown" && /\b(it|that|those|same|previous|above|cela|ca|ceci|precedent|precedente)\b/u.test(current.text))
  let resolved = false
  if (hasReference) {
    add(signals, "CONTEXT_REFERENCE")
    const priorUser = [...consulted].reverse().find((m) => m.role === "user")
    const priorEvidence = priorUser ? evidence(priorUser.text, "user") : undefined
    if (priorEvidence && priorEvidence.intent !== "unknown" && !incomplete) {
      resolved = true
      add(signals, "CONTEXT_RESOLVED")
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
        if (s.startsWith("RISK_") || s === "SCOPE_MULTISTEP" || s === "SCOPE_MULTICOMPONENT"
          || s === "CONSTRAINT_INTERACTION" || s === "DEPENDENCY_CHAIN" || s === "TRADEOFF_REQUIRED") {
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
    const unsupported = /\b(el|la|que|por favor|hacer|resolver|problema)\b/u.test(current.text)
    return uncertain([unsupported ? "UNSUPPORTED_LANGUAGE" : "INSUFFICIENT_EVIDENCE"], signals, {
      status: hasReference ? (resolved ? "resolved" : "unresolved") : "none",
      messagesConsulted: consulted.length, incomplete,
    })
  }
  const decision = levelFor(current)
  const context: ContextDependency = {
    status: hasReference ? "resolved" : "none",
    messagesConsulted: consulted.length,
    incomplete,
  }
  if (decision.reason) return uncertain([decision.reason], signals, context)
  return {
    status: "classified",
    level: decision.level!,
    confidence: decision.confidence,
    signals: [...signals].sort(),
    context,
    uncertaintyReasons: [],
  }
}
