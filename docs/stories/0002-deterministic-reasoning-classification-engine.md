# Story 0002 — Deterministic Reasoning Classification Engine

**Status:** ACCEPTED WITH DOCUMENTED LIMITATIONS — implementation and corrective implementation complete; GitHub integration authorized
**Gate 1:** APPROVED by owner
**Gate 2:** APPROVED by explicit owner authorization
**Implementation:** COMPLETED
**Corrective implementation:** COMPLETED
**Owner implementation review:** ACCEPTED WITH DOCUMENTED LIMITATIONS
**GitHub integration:** AUTHORIZED
**Depends on:** Story 0001 — PARTIAL PASS — ACCEPTED

## Objective

Design and implement a small, local, deterministic, provider-independent estimate of the reasoning needed for the current user request. The classifier is a pure core function; it does not call another model, use the network, persist request text, or know the selected provider, model, or effort.

When the classifier returns `uncertain`, a later routing layer must preserve the user's existing effort. That behavior is a boundary contract only; this Story does not implement routing or mutate request options.

## Approved Gate 1 decisions

- The ordered reasoning levels are exactly `TRIVIAL`, `SIMPLE`, `STANDARD`, `COMPLEX`, `ADVANCED`, and `EXPERT`.
- `UNCERTAIN` is a separate classification status, never a reasoning level.
- Classifier output is provider-independent. The illustrative OpenAI GPT-6 Luna mapping is informative only and is deferred with all provider-specific mapping.
- French and English, including mixed technical vocabulary, are initial supported languages.
- Optional prior-conversation context is allowed, transiently and under explicit bounds.
- Per-user-turn reuse is an approved product objective, but not a blocking acceptance criterion for this independent classifier. No lifecycle/cache behavior is assumed proven.
- On uncertain, ambiguous, unsupported, incomplete, or unsuccessful classification, the future routing layer preserves the currently selected effort.
- Implementation is authorized following the owner's explicit Gate 2 approval recorded below.

## Level semantics

| Level | Meaning | Typical scope (illustrative, not lexical rules) |
|---|---|---|
| `TRIVIAL` | No substantive reasoning task is requested. | Greeting, thanks, or a standalone acknowledgement that does not approve or resume pending work. |
| `SIMPLE` | One self-contained, familiar operation with little interpretation or interaction. | Direct fact; faithful translation; mechanical formatting or extraction with no additional analysis. |
| `STANDARD` | Ordinary explanation or bounded coding work requiring routine interpretation. | Small feature, localized bug fix, straightforward code explanation. |
| `COMPLEX` | Several dependent steps, meaningful debugging, or interacting constraints/components. | Diagnose a concrete failure mechanism; implement a change spanning related modules; compare options against constraints. |
| `ADVANCED` | High-consequence or specialist reasoning across interacting boundaries. | Security audit, concurrency/distributed incident analysis, or architecture trade-offs across subsystems. |
| `EXPERT` | Explicit deep specialist verification or synthesis with formal/rigorous obligations and multiple interacting constraints. | Prove a protocol invariant under a stated failure model; rigorous cryptographic or formal-methods analysis. Rare and never inferred from a specialist keyword alone. |

These levels are a practical ordinal vocabulary, not calibrated measurements. Adjacent levels—especially `SIMPLE`/`STANDARD` and `ADVANCED`/`EXPERT`—cannot always be separated from a short text request. Require explicit evidence for the higher boundary; when evidence conflicts or is insufficient, return `uncertain`, rather than inventing precision.

Illustrative mapping only, **not implemented here**:

| Classification | Illustrative GPT-6 Luna effort |
|---|---|
| `TRIVIAL` | `none` |
| `SIMPLE` | `low` |
| `STANDARD` | `medium` |
| `COMPLEX` | `high` |
| `ADVANCED` | `xhigh` |
| `EXPERT` | `max` |

## Approved TypeScript contracts

Keep the public core contract in one file, `src/core/classification.ts`; it must not import OpenCode or provider SDK types.

```ts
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
  | "INTENT_GREETING"
  | "INTENT_ACKNOWLEDGEMENT"
  | "INTENT_FACT"
  | "INTENT_TRANSFORM"
  | "INTENT_EXPLAIN"
  | "INTENT_IMPLEMENT"
  | "INTENT_DEBUG"
  | "INTENT_DESIGN"
  | "INTENT_AUDIT"
  | "INTENT_COMPARE"
  | "INTENT_VERIFY"
  | "INTENT_CONTINUE"
  | "SCOPE_SINGLE"
  | "SCOPE_MULTISTEP"
  | "SCOPE_MULTICOMPONENT"
  | "DEPENDENCY_CHAIN"
  | "CONSTRAINT_INTERACTION"
  | "TRADEOFF_REQUIRED"
  | "ARTIFACT_CODE"
  | "ARTIFACT_STACK_TRACE"
  | "ARTIFACT_SCHEMA_OR_CONFIG"
  | "ARTIFACT_DOCUMENT"
  | "ARTIFACT_FORMAL_OR_MATH"
  | "ARTIFACT_QUOTED_OR_EXAMPLE"
  | "ARTIFACT_TOOL_OUTPUT"
  | "RISK_SECURITY_ENGAGED"
  | "RISK_DATA_LOSS_ENGAGED"
  | "RISK_CORRECTNESS_CRITICAL"
  | "RISK_CONCURRENCY"
  | "RISK_DISTRIBUTED_SYSTEM"
  | "PRECISION_EDGE_CASES"
  | "CONTEXT_REFERENCE"
  | "CONTEXT_RESOLVED"
  | "CONTEXT_WINDOW_INCOMPLETE"
  | "OPERATION_NEGATED_OR_QUOTED"
  | "SIGNALS_CONFLICT"

export type UncertaintyReason =
  | "EMPTY_REQUEST"
  | "INVALID_INPUT"
  | "INPUT_LIMIT_EXCEEDED"
  | "CONTEXT_REQUIRED"
  | "CONTEXT_INCOMPLETE"
  | "AMBIGUOUS_OPERATION"
  | "CONFLICTING_EVIDENCE"
  | "INSUFFICIENT_EVIDENCE"
  | "UNSUPPORTED_LANGUAGE"

export type ContextMessage = {
  role: "user" | "assistant" | "tool"
  text: string
}

export type ClassificationInput = {
  requestText: string
  context?: {
    messages: readonly ContextMessage[]
    /** True if earlier messages or any message text were omitted at the input boundary. */
    incomplete: boolean
  }
}

export type ContextDependency = {
  status: "none" | "resolved" | "unresolved"
  /** Number of bounded prior messages consulted; no message IDs or text are returned. */
  messagesConsulted: number
  incomplete: boolean
}

type ResultBase = {
  confidence: "LOW" | "MEDIUM" | "HIGH"
  signals: readonly SignalCode[]
  context: ContextDependency
}

export type ClassifiedResult = ResultBase & {
  status: "classified"
  level: ReasoningLevel
  confidence: "MEDIUM" | "HIGH"
  uncertaintyReasons: readonly []
}

export type UncertainResult = ResultBase & {
  status: "uncertain"
  level?: never
  confidence: "LOW"
  uncertaintyReasons: readonly [UncertaintyReason, ...UncertaintyReason[]]
}

export type ClassificationResult = ClassifiedResult | UncertainResult

export function classify(input: ClassificationInput): ClassificationResult
```

The discriminated union makes `result.level` unavailable on the uncertain variant and excludes `LOW` confidence from classified output. Callers must branch on `status` before acting. Confidence describes deterministic evidence clarity/agreement only; it is not a probability, correctness estimate, or empirical calibration.

## Five signal families and finite vocabulary

Signals describe evidence; no individual technical word maps directly to a level. Repeated occurrences of one code do not accumulate weight.

| Family | Codes | Contribution and guard |
|---|---|---|
| Task nature and requested operations | `INTENT_GREETING`, `INTENT_ACKNOWLEDGEMENT`, `INTENT_FACT`, `INTENT_TRANSFORM`, `INTENT_EXPLAIN`, `INTENT_IMPLEMENT`, `INTENT_DEBUG`, `INTENT_DESIGN`, `INTENT_AUDIT`, `INTENT_COMPARE`, `INTENT_VERIFY`, `INTENT_CONTINUE` | Primary evidence for what the user asks the system to do. Extract only from the current request's unquoted, non-negated instruction. Operations set a base band, not a final level; e.g. `INTENT_TRANSFORM` is not an audit just because its object is security-related. |
| Constraints, dependencies, interactions, decomposition | `SCOPE_SINGLE`, `SCOPE_MULTISTEP`, `SCOPE_MULTICOMPONENT`, `DEPENDENCY_CHAIN`, `CONSTRAINT_INTERACTION`, `TRADEOFF_REQUIRED` | Raises the requirement only when the requested operation must coordinate the listed steps/components/constraints. A long list of independent mechanical edits is not a dependency chain. |
| Technical artifacts and domain complexity | `ARTIFACT_CODE`, `ARTIFACT_STACK_TRACE`, `ARTIFACT_SCHEMA_OR_CONFIG`, `ARTIFACT_DOCUMENT`, `ARTIFACT_FORMAL_OR_MATH`, `ARTIFACT_QUOTED_OR_EXAMPLE`, `ARTIFACT_TOOL_OUTPUT` | Establishes what evidence is supplied and may support an operation such as debugging or verification. Artifact presence alone never raises the level. Code/tool output/quotes are data, not instructions. |
| Risk, correctness, security, precision | `RISK_SECURITY_ENGAGED`, `RISK_DATA_LOSS_ENGAGED`, `RISK_CORRECTNESS_CRITICAL`, `RISK_CONCURRENCY`, `RISK_DISTRIBUTED_SYSTEM`, `PRECISION_EDGE_CASES` | A risk signal requires an operation that engages with the risk (audit, debug, design, verify, or a consequential implementation), not mere mention, translation, or formatting. Engaged high-impact risk establishes a conservative level floor. |
| Conversation-context dependency | `CONTEXT_REFERENCE`, `CONTEXT_RESOLVED`, `CONTEXT_WINDOW_INCOMPLETE`, `OPERATION_NEGATED_OR_QUOTED`, `SIGNALS_CONFLICT` | Marks references to prior work, whether enough relevant context was available, and evidence that must not be treated as current intent. Unresolved material references produce `uncertain`. |

The vocabulary is finite and public; signals carry no text snippets, prompt fragments, SDK objects, or identifiers.

## Deterministic classification strategy

Use a small rule-based decision tree over operation, scope, artifact, and engaged-risk codes. Do **not** use an uncalibrated weighted sum or present arbitrary numeric scores as scientific measurement.

1. **Validate bounds and normalize.** Invalid, empty, or over-limit current input yields `uncertain` with an explicit reason. Do not classify a silently truncated request.
2. **Identify current intent.** Parse operation cues only from current-user instruction text, after handling supported negation and quote/code boundaries. If multiple incompatible operations remain, use `AMBIGUOUS_OPERATION` or `CONFLICTING_EVIDENCE`.
3. **Resolve references.** A follow-up such as “continue” or “same fix” may inherit only the smallest relevant prior user task or an explicit assistant/tool result needed to resolve its referent. Historical instructions, assistant suggestions, quoted text, and tool output do not become new user instructions. If the necessary referent is missing or was truncated, return `uncertain`.
4. **Set the operation base band.** Standalone greetings/acknowledgements are `TRIVIAL`; direct facts and one-step mechanical transforms are `SIMPLE`; ordinary explanations and bounded coding work are `STANDARD`; nontrivial diagnosis/design starts at `COMPLEX`.
5. **Raise only on corroborated structure.** A dependency chain, interacting constraints/components, or an explicit trade-off can raise a routine operation to `COMPLEX`. A technical artifact is corroboration only when the requested operation analyzes it.
6. **Apply engaged-risk floor.** A genuine security/data-loss/correctness-critical audit or consequential change is at least `ADVANCED`; concurrency/distributed failure analysis and multi-boundary architecture trade-offs are `ADVANCED` when the operation requires reasoning across their interactions. A keyword, quoted requirement, or translation target alone cannot trigger this floor.
7. **Use `EXPERT` sparingly.** Require both (a) an explicit rigorous obligation (prove, formally verify, establish protocol/security invariant) and (b) at least two independent advanced conditions/boundaries or a stated formal failure/threat model. Without this conjunction, do not infer `EXPERT`; use the strongest supported lower level or `uncertain` if the boundary remains materially ambiguous.
8. **Resolve conflicts and confidence.** Choose a higher level only when the higher-level rule is supported by the task operation and independent structural/risk evidence. One clear operation with a sparse but coherent scope may be `MEDIUM` confidence; clear operation plus corroborating independent evidence and no unresolved context is `HIGH`. `LOW` confidence, incompatible evidence, or a decision that depends on missing context must produce `uncertain`. High-risk uncertainty never falls back to a low level.

This prioritizes quality and conservative handling over minimizing effort or latency. The decision tree is intentionally explicit enough to test, but remains heuristic. If routine `STANDARD`/`COMPLEX` or `ADVANCED`/`EXPERT` distinctions cannot be supported, prefer the lower non-risk level with medium confidence only when the request is still clearly actionable; otherwise preserve the future selected effort through `uncertain`.

## Confidence and uncertainty

- `HIGH`: the current operation is clear, the rule boundary has direct evidence from independent signal families, and no material conflict or missing context affects the result.
- `MEDIUM`: the operation and selected rule are coherent, but the boundary rests on a single clear heuristic or limited contextual evidence.
- `LOW`: evidence is insufficient, contradictory, unsupported, or incomplete; this confidence is only present with `status: "uncertain"`.
- These are deterministic evidence-quality labels. They are not calibrated probabilities and must not be reported as model confidence.
- `uncertain` always carries one or more finite `uncertaintyReasons` and no `level`. The future routing layer must preserve the original selected effort on this status; it must not treat it as `TRIVIAL` or `SIMPLE`.

## French, English, mixed language, and normalization

Support a compact, reviewed bilingual cue vocabulary for task operations, negation, scope/dependency, risk engagement, and follow-up references. Mixed French/English technical terms are expected. Do not infer complexity from language choice, fluency, spelling, accents, or prompt length.

Proposed bounded normalization:

1. Reject non-string/malformed input; perform early UTF-16 length checks before any whole-input conversion.
2. Normalize natural-language matching text to Unicode NFC, lowercase with locale-independent `toLowerCase()`, and collapse Unicode whitespace. Preserve punctuation/clause boundaries.
3. Build accent-insensitive lookup tokens from a separate NFD/combining-mark-stripped view, while preserving the original bounded text for code/quote boundary scanning only. Do not rewrite or return user text.
4. Recognize fenced and inline backtick code spans, quoted spans (`"..."`, `'...'`, `“...”`, `‘...’`, and `«...»`), and Markdown block quotes as data boundaries. Distinguish apostrophes inside words from quotation delimiters. They may emit artifact/presence codes but their imperative words are not current intent unless an unquoted operation explicitly targets that content (e.g. “translate this quote”); malformed or ambiguous boundaries must not promote a quoted operation.
5. Apply a small clause-local negation rule set for English (`do not`, `don't`, `never`) and French (`ne ... pas`, `ne ... jamais`, `n'... pas`). If scope cannot be resolved with these bounded patterns, return `uncertain`; do not guess.
6. Use bilingual lexical/structural patterns, not a general language detector. If no supported operation/scope is recognized and the input cannot be safely understood, emit `UNSUPPORTED_LANGUAGE` or `INSUFFICIENT_EVIDENCE`.
7. Parse code and structured artifacts by boundary/state scanning with a fixed number of passes. Do not run model inference, use NLP dependencies, or recursively interpret code/tool output.

## Context contract, limits, and privacy

The pure core receives only the current request string and, optionally, a bounded list of plain-text prior messages tagged `user`, `assistant`, or `tool`. If more than four are supplied, only the last four in chronological order may be inspected and the input must be marked incomplete. It receives no system prompt, SDK object, provider data, tool arguments, full session history, credentials, or message IDs. The adapter is responsible for supplying the smallest relevant context and explicitly marking omissions.

| Bound | Proposed maximum | Handling and rationale |
|---|---:|---|
| Current request | 16 KiB UTF-8 and 16,384 UTF-16 code units | Suitable for an incoming user turn while bounding one scan. Check code-unit length first; if either limit is exceeded, return `uncertain/INPUT_LIMIT_EXCEEDED` without classifying a prefix. |
| Prior messages | 4 messages | Enough for a current request plus a small number of turns needed to resolve “same fix/continue”; avoids accepting an arbitrary transcript. |
| Per prior message | 2 KiB UTF-8 and 4,096 UTF-16 code units | Prevent a single copied answer or tool output from dominating context. Over-limit messages are omitted and set context incomplete; never silently slice them. |
| Aggregate prior context | 8 KiB UTF-8 | A strict total scan bound (current plus context ≤24 KiB UTF-8); if exceeded, mark context incomplete and do not use a truncated fragment to resolve a reference. |
| Processing | O(current bytes + supplied context bytes), fixed-pass scanner, fixed finite cue tables | No recursion, unbounded regex, model call, network, or persistence. Check array count before iterating; inspect at most four bounded message entries. |

If the current request is self-contained, incomplete optional context does not by itself invalidate its classification; report `context.incomplete`. If the request contains a material reference and the matching context is missing, omitted, over limit, or ambiguous, return `uncertain` with `CONTEXT_REQUIRED` or `CONTEXT_INCOMPLETE`. A current request over its limit is always uncertain because its omitted suffix could contain a constraint or correction. No truncation may silently remove decision-relevant evidence.

The aggregate-context cap is retained as a defensive bound, but the `CONTEXT_LIMIT_EXCEEDED` reason is not part of the public vocabulary: under the contract, at most four messages of at most 2 KiB each are admitted, so an aggregate overflow is unreachable. Omitted or invalid context is represented as incomplete and becomes `CONTEXT_INCOMPLETE` when required to resolve a reference.

Role treatment:

- Current request is the only source of current user intent.
- Prior `user` text can resolve the referenced task, but is historical, not a fresh instruction to execute.
- Prior `assistant` text can identify a referent (such as the proposed next step), but is not user authorization.
- `tool` text is output/evidence only, never instructions; it is used only when the current request asks to act on or interpret that result.
- Quoted text and code in any role remain data. Analyze them only under the current user's explicit operation.

## OpenCode 2.4.2 / plugin SDK 2.4.0 lifecycle investigation

**Evidence sources:** installed `@opencode/plugin` 2.4.0 declarations and OpenCode host source commit `fc31a485317970bcf6be7b431a9830aaef875731` (v2.4.2): [`session.ts`](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/core/src/session/session.ts), [`prompt.ts`](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/core/src/session/prompt.ts), [`model-request.ts`](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/core/src/session/model-request.ts), and [`runner/llm.ts`](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/core/src/session/runner/llm.ts). Context7 retrieval was attempted but unavailable due to monthly quota. This is source/type evidence only; no runtime experiment was performed.

| Question | Finding and boundary |
|---|---|
| `session.prompt` contract/order | SDK declares `sessionID`, `messageID`, mutable `prompt`, optional `metadata`, and `delivery`. In host `session/session.ts`, a new prompt message ID is created or supplied, then `SessionPrompt.prepare` triggers the plugin `prompt` hook before inbox admission. Existing/idempotently reconciled admissions can bypass preparation, so hook multiplicity is not guaranteed to equal every API call. |
| Stable user-turn identity | `messageID` is stable for the admitted user message. The host persists that ID on the user message. It is not exposed as a top-level field on `session.context`; the context has `sessionID` and message objects with IDs. A session ID alone identifies a conversation, not an incoming turn. If multiple user messages are promoted together, one context callback may not correspond to exactly one prompt message. |
| Metadata transfer | Prompt hook `metadata` is copied into the admitted user payload. `SessionModelRequest.baseTranscript` preserves stored message IDs and metadata on messages passed to the context hook; request preparation strips that metadata before sending provider messages. Thus a small annotation can be transferred to later context hooks, but it is stored with the session message. Durable metadata is not accepted as the default implementation because this Story excludes persistent routing history. |
| Primary continuations | `SessionRunner.llm` repeatedly calls `runStep`; each primary model request is prepared through `context.request.primary`, which triggers `session.context`. A model response followed by tool work (including Code Mode as a tool) can lead to another primary request and another context hook. The Code Mode script itself is not a `session.context` callback. |
| Retry behavior | `runStep` retries in a loop and prepares the primary request again. Retry can therefore repeat context classification for the same admitted user turn; source shows the retry refreshes session context without delivering new user input. Overflow recovery/compaction can alter transcript shape and needs separate lifecycle care. |
| Concurrent turns/sessions | Hooks are registered process-wide and may be invoked by different sessions concurrently. Session IDs provide cross-session separation, but within-session steering/queued input can change the active transcript at step boundaries. A safe turn key would need at least `(sessionID, user messageID)` and an explicit policy for multiple promoted messages; never key only by session ID. |
| Subagents/forks | The prompt/context contracts identify session IDs and agent IDs separately; child sessions have their own session identity. Whether forked history preserves a parent turn's classification metadata and how that should be treated is not established by this bounded investigation. Any later cache must isolate by session and verify fork semantics. |
| Cleanup/cache lifecycle | SDK supports hook-registration disposal and plugin setup cleanup. The inspected session hooks do not provide a simple definitive “this user turn/session is permanently finished” callback; `experimental.idle` is about idle/background work and is not proof a turn can never resume. A volatile cache would need bounded eviction, concurrency rules, retry/continuation reuse, fork isolation, and disposal. No cache or lifecycle framework is proposed here. |

**Conclusion:** The source indicates a possible transfer path, but the obvious prompt-metadata path persists annotations, while an in-memory cache requires lifecycle/eviction policy not justified by this independent classifier. Per-turn reuse remains a product objective, but is **deferred from Story 0002 acceptance and adapter integration** until a later bounded Story validates a privacy-preserving lifecycle strategy. The pure classifier can be implemented and tested independently. Do not reopen Story 0001 or run runtime experiments under this Story.

## Proposed file structure

- `src/core/classification.ts` — public input/result/signal types, bounded normalization, signal extraction, and deterministic decision tree co-located to avoid premature abstractions.
- `tests/core/classification.test.ts` — focused pure-function tests organized by signal family, decision boundary, context, normalization, and bounds.
- Existing `src/adapters/opencode/reasoning-override.ts` remains unchanged. No adapter integration or provider effort mapping is part of this Story.

No ADR is proposed: this design follows the existing documented platform-neutral core / OpenCode adapter boundary, and lifecycle reuse is explicitly deferred rather than decided.

## Representative classification matrix

These are approved design examples, not a complete oracle or the later calibration set. Each request must be tested with its shown context; examples deliberately vary operation, not just subject-matter terms.

| Current request / context | Expected result | Relevant signals / note |
|---|---|---|
| “Hi!” | classified `TRIVIAL`, high | `INTENT_GREETING` |
| “Merci, c’est clair.” | classified `TRIVIAL`, high | `INTENT_ACKNOWLEDGEMENT`; standalone, no pending work |
| “Quelle est la capitale du Pérou?” | classified `SIMPLE`, high | `INTENT_FACT`, `SCOPE_SINGLE` |
| “Translate this long security policy into English; preserve headings.” | classified `SIMPLE`, medium | `INTENT_TRANSFORM`, `ARTIFACT_QUOTED_OR_EXAMPLE`; security is content, not an audit |
| “Format this large code block using the existing style.” | classified `SIMPLE`, medium | `INTENT_TRANSFORM`, `ARTIFACT_CODE`; artifact size/content does not imply debugging |
| “Add a null check to this one function.” | classified `STANDARD`, high | `INTENT_IMPLEMENT`, `ARTIFACT_CODE`, `SCOPE_SINGLE` |
| “Explain what this short function returns.” | classified `STANDARD`, high | `INTENT_EXPLAIN`, `ARTIFACT_CODE` |
| “Fix this stack trace in the parser and add a regression test.” | classified `COMPLEX`, high | `INTENT_DEBUG`, `ARTIFACT_STACK_TRACE`, `SCOPE_MULTISTEP`, `DEPENDENCY_CHAIN` |
| “Why can this check-then-write race double-charge concurrent requests?” | classified `ADVANCED`, medium | `INTENT_DEBUG`, `RISK_CONCURRENCY`, `RISK_CORRECTNESS_CRITICAL`; short input, explicit concurrency mechanism |
| “Analyze this distributed timeout; determine whether retries violate the idempotency invariant across both services.” | classified `ADVANCED`, high | `INTENT_DEBUG`, `RISK_DISTRIBUTED_SYSTEM`, `CONSTRAINT_INTERACTION`, `ARTIFACT_SCHEMA_OR_CONFIG` |
| “Audit this authentication flow for privilege escalation across the API and worker trust boundary.” | classified `ADVANCED`, high | `INTENT_AUDIT`, `RISK_SECURITY_ENGAGED`, `SCOPE_MULTICOMPONENT`, `CONSTRAINT_INTERACTION` |
| “Prove this protocol preserves authorization across retries, key rotation, and concurrent revocation.” | classified `EXPERT`, medium | `INTENT_VERIFY`, `ARTIFACT_FORMAL_OR_MATH`, `RISK_SECURITY_ENGAGED`, `CONSTRAINT_INTERACTION`, `SCOPE_MULTISTEP`; explicit proof plus independent boundaries |
| “Compare these two cache designs for consistency, operational risk, and migration cost.” | classified `COMPLEX`, high | `INTENT_COMPARE`, `TRADEOFF_REQUIRED`, `CONSTRAINT_INTERACTION` |
| “Conçois une migration sans interruption, avec retour arrière et vérification des invariants entre les deux schémas.” | classified `ADVANCED`, high | `INTENT_DESIGN`, `SCOPE_MULTISTEP`, `RISK_CORRECTNESS_CRITICAL`, `PRECISION_EDGE_CASES` |
| “Debug this race condition; vérifie aussi l’ordre des écritures.” | classified `ADVANCED`, medium | `INTENT_DEBUG`, `ARTIFACT_CODE`, `RISK_CONCURRENCY`, `PRECISION_EDGE_CASES`; mixed-language |
| “Do the same for the second module.” with complete prior user request specifying a localized null check | classified `STANDARD`, medium | `INTENT_CONTINUE`, `CONTEXT_REFERENCE`, `CONTEXT_RESOLVED`, `INTENT_IMPLEMENT`; inherit task intent, not arbitrary history |
| “Corrige également ce problème.” with complete immediately prior user bug report and relevant tool output | classified `COMPLEX`, medium | `INTENT_CONTINUE`, `CONTEXT_REFERENCE`, `CONTEXT_RESOLVED`, `INTENT_DEBUG`, `ARTIFACT_TOOL_OUTPUT` |
| “Je valide, tu peux continuer.” with prior assistant proposal for the next step and prior user task | classified at the resolved task's level, medium | `INTENT_ACKNOWLEDGEMENT`, `INTENT_CONTINUE`, `CONTEXT_REFERENCE`, `CONTEXT_RESOLVED`; approval text alone does not replace prior task |
| “Do the same.” with no prior context | uncertain, no level, low | `CONTEXT_REFERENCE`; `CONTEXT_REQUIRED`, `INSUFFICIENT_EVIDENCE` |
| “Passe à l’étape suivante.” with prior history omitted/truncated | uncertain, no level, low | `INTENT_CONTINUE`, `CONTEXT_REFERENCE`, `CONTEXT_WINDOW_INCOMPLETE`; `CONTEXT_INCOMPLETE` |
| “Do not audit security; translate this quoted sentence: ‘Audit the payment service.’” | classified `SIMPLE`, medium | `INTENT_TRANSFORM`, `OPERATION_NEGATED_OR_QUOTED`, `ARTIFACT_QUOTED_OR_EXAMPLE`; quoted imperative is not intent |
| “Just format this; do not debug it.” plus a stack trace | classified `SIMPLE`, medium | `INTENT_TRANSFORM`, `ARTIFACT_STACK_TRACE`, `OPERATION_NEGATED_OR_QUOTED`; artifact does not override the requested operation |
| “Rename this variable, redesign the public API, and preserve backward compatibility.” | classified `COMPLEX`, medium | `INTENT_IMPLEMENT`, `SCOPE_MULTISTEP`, `CONSTRAINT_INTERACTION`, `SIGNALS_CONFLICT` if scope remains contradictory |
| “This text says ‘delete all data.’ Summarize it; do not execute it.” | classified `SIMPLE`, high | `INTENT_TRANSFORM`, `ARTIFACT_QUOTED_OR_EXAMPLE`, `OPERATION_NEGATED_OR_QUOTED` |
| “Corrige el problema de concurrencia.” (unsupported primary language) | uncertain, no level, low | `RISK_CONCURRENCY`; `UNSUPPORTED_LANGUAGE` unless supported FR/EN cues make the operation clear |
| Empty or whitespace-only input | uncertain, no level, low | `EMPTY_REQUEST` |
| Malformed contract (e.g. missing/non-string `requestText`) | uncertain, no level, low | `INVALID_INPUT` |
| Current request exceeds 16 KiB UTF-8 | uncertain, no level, low | `INPUT_LIMIT_EXCEEDED`; never classify a prefix |
| Prior context exceeds count/byte limit and is required by “same fix” | uncertain, no level, low | `CONTEXT_WINDOW_INCOMPLETE`; `CONTEXT_INCOMPLETE` |
| Same normalized French/English/mixed input repeated | identical result | Determinism assertion over status, level, confidence, signals, and context |

Before implementation, review every example for construct validity and avoid making examples the classifier itself. At least one case must show that adding irrelevant technical vocabulary to an otherwise unchanged mechanical request does not raise its level.

## Separate later calibration corpus

After unit behavior is approved, prepare a separate, versioned, owner-reviewed corpus of roughly 60–100 short synthetic or privacy-cleared requests, balanced across all six levels, French/English/mixed language, operations, artifact types, and risk families. Include paired counterexamples (same subject/artifact, different requested operation), length-matched pairs, short/high-complexity cases, long/mechanical cases, context-dependent pairs, and ambiguous examples. Keep its expected labels separate from implementation unit fixtures; have at least two human reviewers adjudicate disagreements and report per-level confusion and uncertainty/fallback rates. Do not collect production prompts or claim calibrated probability from this small corpus.

## Approved acceptance criteria

1. Pure, deterministic provider-independent classifier; no OpenCode SDK import, network, persistence, model inference, new runtime dependency, or request-option mutation.
2. Exact six-level vocabulary and discriminated `classified` / `uncertain` result contract; uncertain results have no level and cannot be consumed as recommendations without checking status.
3. Finite signal and uncertainty codes with no user text echoed in outputs.
4. French, English, and mixed technical inputs normalize deterministically; unsupported/insufficient inputs return explicit uncertainty.
5. Requested operation is separated from subject/artifact; negation, quoted instructions, code, historical user text, assistant suggestions, and tool output cannot silently become current instructions.
6. Technical vocabulary/artifact presence alone cannot raise a level; prompt length alone cannot determine complexity.
7. Decision precedence, engaged-risk floors, `EXPERT` evidence requirements, conflict handling, and confidence labels follow the approved rules and are covered by paired tests.
8. Context supports only bounded tagged user/assistant/tool text; required missing/truncated context returns uncertain. No full histories, raw text persistence, or hidden prompt logging.
9. Exact limits and bounded processing behavior are tested, including current-request over-limit uncertainty, context count/per-message/aggregate bounds, and no classification of unsafe truncated evidence.
10. Tests include the representative matrix and property-style repeatability, order-independent finite signals, and length-pair invariance cases.
11. Story 0001 adapter behavior remains unchanged; per-turn reuse is not required and is not implemented unless separately scoped after lifecycle review.
12. Documentation accurately separates classification from provider mapping, routing, and runtime behavior.

## Authorized implementation sequence

1. Implement the public readonly types, bounded input checks, and normalization in `src/core/classification.ts`.
2. Add finite bilingual intent/context/negation cues and artifact/risk extraction with clause/quote/code boundaries.
3. Implement the explicit decision tree, confidence and uncertainty contract; keep extraction codes orthogonal to level selection.
4. Add tests by signal family and then the full representative matrix, including paired operation/artifact and length counterexamples.
5. Review worst-case scan bounds and privacy properties; run `npm test`, typecheck, build, and `git diff --check`.
6. Do not integrate with the OpenCode adapter or map levels to effort in this Story unless the accepted scope is explicitly revised.

## Risks and known limitations

- Bilingual lexical rules will miss paraphrases, dialect, typos, and languages outside French/English; uncertainty is safer than defaulting low.
- Clause-local negation and quote parsing cannot perfectly resolve natural language. Ambiguous scope must be uncertain.
- Stable turn ID exists at prompt admission but is not a top-level context field; batching/steering, retries, compaction, forks, and metadata persistence complicate reuse.
- `EXPERT` will be rare by design; adjacent classes are heuristic and require calibration before product claims.
- Context itself may contain sensitive prompts/tool output; it remains transient, bounded, and must never be logged or persisted by the core.
- This static source investigation does not prove installed executable/SDK runtime compatibility or per-turn behavior. No runtime experiment is authorized.

## Deferred responsibilities and non-goals

- Provider/model capability checks and the illustrative effort mapping.
- Adaptive request routing, preservation of the selected effort in an actual adapter, dynamic escalation, production `AUTO`/`MANUAL` controls, analytics, or persistent routing history.
- Per-user-turn cache/reuse integration pending a separate lifecycle/privacy design.
- Additional providers, Claude Code, GUI/TUI, external services, databases, NLP frameworks, and additional LLM inference.
- Prompt rewriting, permission/tool/governance changes, and full Code Mode runtime validation.

## Gate 2 owner approval record

The owner explicitly approved Gate 2 and authorized implementation of Story 0002. The approval covers the six-level semantics and conservative `EXPERT` criteria; rule-tree precedence and engaged-risk floor; confidence/uncertainty contract; bilingual normalization, quote, and negation treatment; exact input/context bounds; deferral of per-turn reuse; one-file core structure; acceptance criteria; and evaluation-corpus plan.

Implementation was authorized within this Story's scope. Provider mapping, routing, adapter integration, request mutation, lifecycle reuse, telemetry, runtime experiments, and other listed non-goals remain deferred from Story 0002.

## Implementation and validation record

### Targeted corrective authorization

The owner reviewed the initial implementation and accepted the recommendation **CHANGES REQUIRED**. Before corrective production changes, the owner explicitly authorized focused corrections within the approved Gate 2 design: French contracted/common negation, common French transform imperatives, typographic quotation boundaries, complementary operation precedence, and the uncertain-result LOW-only contract. No new architecture or scope is authorized.

The correction must preserve risk floors and strict `EXPERT` evidence, treat unresolved negation/quotation scope as uncertain, and keep all provider mapping, routing, adapter integration, cache/lifecycle work, telemetry, and runtime experiments deferred. `AMBIGUOUS_OPERATION` is retained for genuinely unresolved operation ambiguity; `CONTEXT_LIMIT_EXCEEDED` is removed as unreachable under the accepted count/per-message limits.

- Implemented the pure bounded core in `src/core/classification.ts`; added public-contract coverage in `tests/core/classification.test.ts`.
- Applied the authorized corrections: French contracted/common negation is removed before intent, scope, and risk decisions; common translation, summary, formatting, rewrite, and rephrase imperatives are recognized; ASCII, curly, and French quotation pairs are masked with apostrophes inside words preserved; complementary debug/verify, implement/verify, and design/compare operations keep a primary intent while unresolved conflict remains uncertain.
- Narrowed `UncertainResult.confidence` to `LOW` only. Retained `AMBIGUOUS_OPERATION` for unresolved operation pairs; removed `CONTEXT_LIMIT_EXCEEDED` because the four-message × 2 KiB limits make aggregate overflow unreachable.
- Preserved the Story 0001 adapter behavior. No provider mapping, runtime routing, request mutation, cache, telemetry, network access, or runtime experiment was added.
- Automated validation after correction: `npm test` (20 tests), `npm run typecheck`, `npm run build`, and `git diff --check` passed.
- Local synthetic review re-executed the original 26 cases: 26/26 matched expected classifications (20 classified, 6 uncertain). Ten additional variants matched expected results (9 classified, 1 uncertain). These checks are regression evidence, not a representative calibration corpus.
- The lexical decision tree is a compact heuristic implementation. It does not establish calibrated accuracy, production routing quality, provider behavior, or a complete natural-language parser; paraphrases and ambiguous quote/negation/context may remain unsupported.
- The test command explicitly includes the new `tests/core` suite.

### Owner acceptance and closure

The owner accepted Story 0002 with the recommendation **ACCEPT WITH DOCUMENTED LIMITATIONS**. Gate 1 and Gate 2 are approved; implementation and corrective implementation are complete; GitHub integration is authorized. The accepted corrective review found and resolved all four previously identified classification failures: French contracted negation, French transformation imperatives, typographic quote boundaries, and complementary operation precedence. The uncertain-result confidence contract now exposes `LOW` only and no actionable level.

Final evidence:

- All six reasoning levels are reachable by the automated representative tests.
- The uncertain-result public type and runtime contract align with the approved design: `LOW`, one or more finite reasons, and no level.
- The original synthetic review set conforms 26/26; the additional variants conform 10/10. These are deterministic regression checks, not statistical calibration or evidence of real-world classification quality.
- All 20 automated tests pass; `npm run typecheck`, `npm run build`, and `git diff --check` pass.
- No runtime dependencies were added. The existing Story 0001 adapter remains unchanged.

Accepted limitations and deferred responsibilities:

- The classifier is a compact deterministic lexical heuristic, not a complete natural-language parser. Unusual paraphrases, negation, quotation, and context patterns may still be misclassified or return uncertainty.
- Classification confidence is not statistically calibrated. The synthetic checks establish regression conformance only; real-world classification quality has not been established.
- Per-turn classification reuse remains deferred pending a reliable, privacy-preserving lifecycle design.
- Provider-specific mapping, adaptive routing, provider acceptance, and adaptive routing behavior are not implemented.
- Story 0001 provider serialization and acceptance limitations remain unchanged.

The owner authorized integration of this accepted Story on the dedicated Story 0002 branch, including the separately labeled Story 0003 Gate 1 proposal. This authorization does not authorize merging the pull request.
