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

function hasInteractingConstraints(text: string): boolean {
  const constraints = [
    /\b(?:backward compatibility|compatibility)\b/u,
    /\b(?:public response|existing behavior|existing behaviour)\b/u,
    /\b(?:rollback|roll back|recovery plan)\b/u,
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

const rules: Array<[Intent, RegExp, SignalCode]> = [
  ["greeting", /^(hi|hello|hey|bonjour|salut|coucou)\b[!. ]*$/u, "INTENT_GREETING"],
  ["ack", /^(thanks|thank you|merci|d'accord|c'est clair|je valide|ok|okay)\b.*$/u, "INTENT_ACKNOWLEDGEMENT"],
  ["continue", /\b(continue|do the same|same fix|next step|carry on|poursuis|fais pareil|meme chose|etape suivante|corrige egalement|je valide.*contin\w*|ok.*continue|approved.*continue|you have my approval.*continue)\b/u, "INTENT_CONTINUE"],
  ["transform", /\b(translate|traduire|traduis|traduit|traduisez|format|formater|formate|formatez|reformat|rewrite|turn (?:this )?.{1,40} into|transform|transformer|transforme|transformez|summari[sz]e|resume|resumer|resumes|resumez|synthesize|synthesise|extract|rename|reecrire|reecris|reecrivez|reformuler|reformule|reformulez|paraphraser|paraphrase|mets en forme|mettre en forme|replace|remplacer|remplace|remplacez)\b/u, "INTENT_TRANSFORM"],
  ["audit", /(?:^|[;.!?:]\s*|\b(?:please|also|then|and|et|puis|veuillez)\s+)(?:audit(?:er|e)?\b|review security|security review|revue de securite|controle de securite|review|inspect(?:er)?|relis(?:ez|ent)?|relire|assess|evaluate)\b/u, "INTENT_AUDIT"],
  ["verify", /\b(prove|formally verify|verify|validate|establish .*invariant|prouve|verifie|verifier|verifiez|verifions|demontrer|demontre|demontrez|confirm|confirms|confirmed|confirmer|confirme|confirmez|vérifier|vérifie)\b/u, "INTENT_VERIFY"],
  ["debug", /\b(debug|debugger|diagnose|diagnostiquer|diagnostic|fix|fixe|corrige|correct|corrects|corrected|bug|error|fails?|failing|doesn't work|ne fonctionne pas|erreur|echoue|echec|why does|why can|pourquoi|trace (?:the )?(?:failure|error|stack|execution)|tracer? (?:le )?(?:chemin|parcours)|analy[sz]e\b|analyser|distinguer|differentiate)\b/u, "INTENT_DEBUG"],
  ["design", /(?:^|[;.!?:]\s*|\b(?:please|also|then|and|et|puis|veuillez)\s+)(?:design|architect|concois|concevoir)\b|\bredesign\b|\bpropose\b.{0,60}\barchitecture\b/u, "INTENT_DESIGN"],
  ["compare", /\b(compare|comparer|versus|trade-?offs?|compromis)\b/u, "INTENT_COMPARE"],
  ["implement", /\b(implement|add|change|create|build|write|update|modify|prepare|ajoute|ajouter|implemente|modifier|cree|ecris|corrige|produire|produis|creer|preparer|mettre a jour|renommer|renomme|lancer|executer|relancer|pousser|ouvrir|effectuer)\b/u, "INTENT_IMPLEMENT"],
  ["explain", /\b(explain|describe|what does|how does|expliqu\w*|decris|qu'est-ce que|comment fonctionne|que signifie|qu'est-ce qui signifie)\b/u, "INTENT_EXPLAIN"],
  ["fact", /\b(what is|who is|where is|when did|capital|quelle est|quel est|qui est|combien|quelle commande|quel commande|define|definition)\b/u, "INTENT_FACT"],
 ]

const NEGATABLE_OPERATIONS =
  String.raw`(?:audit(?:er|e)?|review|inspect(?:er)?|debug(?:ger)?|diagnose|diagnostiquer|trace|tracer|analy[sz]e|analyser|fixe?|corrige|verifie|verify|prove|prouve|design|concevoir|concois|implement(?:er|e)?|delete|supprimer|effacer|drop|erase|translate|traduire|traduis|rewrite|transform(?:er|e|ez)?|formater|formate|resumer|reecrire|reformuler|paraphraser)`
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
  const unresolvedNegation = /\b(?:do not|don't)\s+(?:never|not)\b|\b(?:never|not)\s+(?:do not|don't)\b/u.test(intentLookup)
  if (intentLookup !== lookup || NEGATION_MARKERS.test(lookup)) add(signals, "OPERATION_NEGATED_OR_QUOTED")
  if (unresolvedNegation) add(signals, "SIGNALS_CONFLICT")
  const operationLookup = intentLookup
    .replace(/\b(?:if|when|unless|si|lorsque)\b[^.;!?]{0,100}\b(?:fail\w*|error|echec|echou\w*|unavailable)\b/gu, " ")
    .replace(
      /\b(?:please\s+)?(?:include|add|ajoute|ajouter|inclure)\b.{0,80}\b(?:smallest|minimum|minimal|useful|verification)\b[\s\S]*$/u,
      " ",
    )
  const found = rules.filter(([, re]) => re.test(operationLookup))
  let intent: Intent = found[0]?.[0] ?? "unknown"
  const approvalToContinue = /\b(je valide.*contin\w*|ok.*continue|approved.*continue|you have my approval.*continue)\b/u.test(lookup)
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
  const distinctOperations = new Set(found
    .map(([operation]) => operation)
    .filter((operation) => !["fact", "ack", "greeting", "continue", "unknown"].includes(operation)))
  const operationMentions = operationLookup.match(
    /\b(?:implement|add|change|create|build|write|update|modify|prepare|replace|verify|validate|confirm|review|audit|diagnose|fix|analy[sz]e|inspect|renam\w*|execute|implementer|ajouter|modifier|creer|preparer|remplacer|verifie|verifier|verifiez|confirmer|confirme|examiner|corriger|analyser|renommer|executer)\b/gu,
  )?.length ?? 0
  if (/\b(then|also|plus|puis|ensuite|ainsi que|egalement|aussi)\b/u.test(operationLookup)
    || distinctOperations.size > 1 || operationMentions >= 2) add(signals, "SCOPE_MULTISTEP")
  if (/\b(across|between|multiple|both|services|subsystems|modules|workers|api and worker|entre|plusieurs|deux services|composants|failure scenarios?)\b/u.test(intentLookup)) add(signals, "SCOPE_MULTICOMPONENT")
  if (/\b(after|before|then|until|once|retry|following|apres|avant|jusqu'a|retries?)\b/u.test(intentLookup)) add(signals, "DEPENDENCY_CHAIN")
  if (hasInteractingConstraints(intentLookup)) add(signals, "CONSTRAINT_INTERACTION")
  if (intent === "compare" || /\b(cost|trade-?off|compromis|compare .*for)\b/u.test(intentLookup)) add(signals, "TRADEOFF_REQUIRED")
  if (!signals.has("SCOPE_MULTISTEP") && !signals.has("SCOPE_MULTICOMPONENT")) add(signals, "SCOPE_SINGLE")

  add(signals, ...engagedRiskSignals(intent, intentLookup))
  const artifact = [...signals].some((s) => s.startsWith("ARTIFACT_"))
  return { intent, signals, text: intentLookup, artifact, ambiguousOperation }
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
  if (/\b(security|authentication|privilege|auth|securite|authentification)\b/u.test(text)
    || (/\b(?:authorization|autorisation)\b/u.test(text) && !approvalBoundaryOnly)) {
    result.push("RISK_SECURITY_ENGAGED")
  }
  if (/\b(delete|drop|erase|data loss|irreversible|supprimer|effacer|perte de donnees)\b/u.test(text)) {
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
  if (e.intent === "transform") return { level: "SIMPLE", confidence: e.artifact ? "MEDIUM" : "HIGH" }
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
    const unsupported = /\b(el problema|concurrencia|por favor|hacer|resolver|problema)\b/u.test(current.text)
    return uncertain([unsupported ? "UNSUPPORTED_LANGUAGE" : "INSUFFICIENT_EVIDENCE"], signals, {
      status: hasReference ? (resolved ? "resolved" : "unresolved") : "none",
      messagesConsulted: consulted.length, incomplete,
    })
  }
  const decision = levelFor(current)
  const context: ContextDependency = {
    status: hasReference || artifactContextResolved || priorStepContextResolved ? "resolved" : "none",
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
