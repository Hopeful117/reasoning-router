# Story 0002 — Deterministic Reasoning Classification Engine

**Status:** Gate 1 proposal — not approved for implementation
**Depends on:** Story 0001 — PARTIAL PASS — ACCEPTED

## Objective

Introduce a small local deterministic classifier that estimates the reasoning requirements of an incoming user request. The result is provider-independent. Provider/model capability checks and mapping an estimate to a provider-specific effort remain separate, later responsibilities.

The classifier must not call another model, send request text to an external service, persist raw request text, or modify the selected provider/model.

## Proposed scope

- A pure classification function over a narrow normalized input contract.
- A finite ordered set of reasoning requirement levels, proposed as `LOW`, `MODERATE`, `HIGH`, and `UNCERTAIN`.
- Explainable, deterministic complexity signals with bounded input processing.
- Explicit ambiguity, missing-context, and fallback representation.
- Focused unit tests; no provider mapping or production `AUTO`/`MANUAL` controls.
- A bounded investigation of OpenCode prompt/context hook lifecycle and turn identity, sufficient to select an integration point without claiming unverified behavior.

## Proposed input contract

The core should accept only data needed to estimate task complexity:

- Current user request text, transient in memory only.
- Optional bounded conversation context for references whose meaning depends on earlier turns; context inclusion must be explicit and size-limited.
- Optional lightweight structural facts derived locally, such as whether the request contains code/error snippets or explicit multi-step/decomposition language.

It should not accept SDK objects, provider/model identifiers, credentials, tool definitions, full session records, or arbitrary serialized message histories. An adapter may normalize allowed text into this contract. Raw text must not be logged or persisted.

## Candidate deterministic signals

Signals are heuristic indicators, not claims about correctness:

- Explicit task operations: explain, summarize, transform, debug, design, compare, plan, implement, verify.
- Cross-cutting/dependency cues: multiple requested deliverables, constraints, alternatives, interactions, or sequencing.
- Technical artifact cues: code, stack traces, error codes, schemas, mathematical notation, or structured configuration.
- Risk/precision cues: security, data loss, irreversible changes, correctness-critical constraints, or explicit edge cases.
- Context-dependence cues: pronouns/deictic phrases, “continue”, “that change”, or other references requiring prior-turn content.

Avoid language detection or large NLP dependencies in this first engine unless separately justified. Use bounded, case-normalized lexical/structural features and document known language limitations. Do not treat request length as a direct complexity score.

## Proposed levels and result

Proposed levels:

- `LOW`: a narrow, self-contained, mechanically simple request.
- `MODERATE`: ordinary multi-step work or modest interpretation.
- `HIGH`: interacting constraints, non-trivial debugging/design, significant technical reasoning, or elevated correctness risk.
- `UNCERTAIN`: insufficient, conflicting, or context-dependent evidence to classify conservatively.

Proposed result fields:

```ts
type ClassificationResult = {
  level: "LOW" | "MODERATE" | "HIGH" | "UNCERTAIN"
  confidence: "LOW" | "MEDIUM" | "HIGH"
  signals: readonly ClassificationSignal[]
  requiresContext: boolean
}
```

`ClassificationSignal` should be a finite enum/code, not an excerpt of user text. Confidence is a deterministic indication of signal agreement/coverage, not calibrated probability. The final exact signal vocabulary and threshold policy require owner approval before implementation.

## Ambiguity and conservative behavior

- Empty, truncated, unsupported-language, or context-dependent requests should not be falsely precise.
- Conflicting signals should lower confidence and may yield `UNCERTAIN`.
- Missing required prior-turn context should set `requiresContext` and yield `UNCERTAIN` or the approved conservative level.
- Classifier exceptions or invalid normalized input must not abort the host request. The adapter should preserve existing request options on failure.
- This Story does not map `UNCERTAIN` or any other level to a provider effort. The later policy/mapping stage must define its own safe fallback.

## Edge cases to cover

- **Short but technically complex:** e.g. a compact concurrency/security failure report with a specific race or invariant; classify from semantic/structural risk signals, not length.
- **Long but mechanically simple:** e.g. a long list of independent formatting substitutions; avoid assigning high complexity merely due to token/character count.
- **Context-dependent follow-up:** e.g. “apply the same fix to the second module”; determine whether the current-turn input is sufficient or requires prior context, and do not silently classify it as low.
- Mixed instructions with contradictory complexity signals.
- Empty/whitespace-only and very large input (bounded runtime and memory).
- Equivalent normalized inputs produce identical results.

## OpenCode hook/lifecycle investigation

The installed `@opencode/plugin` 2.4.0 declarations expose:

- `session.prompt`, with `sessionID`, `messageID`, mutable prompt input, optional metadata, and delivery information.
- `session.context`, with `sessionID`, selected model, system/messages/options, and agent; it is called on primary request preparation, including repeated primary agent-loop calls according to inspected OpenCode v2.4.2 source.

The Story 0001 owner-led test confirmed `session.context` execution and request-option mutation, but did not establish per-turn identity reuse or full Code Mode lifecycle compatibility. Context is per model request, so classifying there naïvely may repeat the work on continuations. The prompt hook has a turn-associated `messageID`, but this proposal does not assume it runs early enough, carries the right text/context, or can safely transfer an annotation to later context callbacks.

Before choosing integration behavior, implementation planning must verify against the exact supported host/SDK source:

1. Ordering and multiplicity of `session.prompt` versus primary `session.context` for a normal turn, retries, continuations, and tool/Code Mode calls.
2. Whether a stable user-turn identifier is exposed in both hooks, and how it behaves for concurrent requests, subagents, retries, and resumed sessions.
3. Whether prompt metadata is intended for plugin-owned transient annotations and whether it is observable in subsequent context invocations.
4. Whether state keyed by `(sessionID, turnID)` can be bounded and cleaned without cross-turn leakage or races.

Candidate approach, pending that evidence: classify once at prompt admission, retain only the compact result keyed by stable session/turn identity, and reuse it in primary context continuations. If no supported, reliable transfer/identity exists, do not invent a lifecycle abstraction; either classify each primary context call from its own available input or stop and request an owner decision about the product behavior. No choice is made in this proposal.

## Proposed acceptance criteria

1. The classifier is a pure, deterministic, provider-independent function with no additional inference, network, persistence, or new runtime dependency.
2. Inputs are bounded and validated at the calling boundary; raw request text is never logged or persisted.
3. Results use the approved finite levels, explicit confidence/ambiguity representation, and finite explanatory signal codes.
4. Short technically complex requests can rank above long mechanically simple requests in focused examples.
5. Context-dependent requests are not silently treated as self-contained; missing context produces the approved conservative/uncertain result.
6. Empty, malformed, oversized, and conflicting inputs produce deterministic safe results and do not throw across the adapter boundary.
7. Tests cover every signal family, thresholds, ambiguity, determinism, short/complex, long/mechanical, context-dependent follow-ups, and bounds.
8. Provider/model identity and provider-specific effort mapping are outside the classifier contract.
9. If per-turn reuse is included, the exact host lifecycle, stable identity, concurrency behavior, cleanup, and continuation reuse are supported by source evidence and focused tests; otherwise the Story explicitly leaves reuse out and documents the chosen behavior.
10. README, architecture, roadmap, changelog, and this Story accurately distinguish classification from provider mapping and runtime routing.

## Non-goals

- Provider-specific effort mapping, capability catalogs, or actual request mutation changes.
- Additional LLM inference, external classifier/service, database, GUI/TUI, new provider/platform, or production `AUTO`/`MANUAL` controls.
- Prompt rewriting, permission/tool changes, or session-wide persistent state.
- Broad language understanding or claims of calibrated confidence.
- Full OpenCode Code Mode runtime compatibility proof.

## Decisions requested at Gate 1

1. Approve or revise the proposed level vocabulary and whether `UNCERTAIN` is a level or a separate status.
2. Approve the candidate signal families and whether bounded prior-turn context may be passed transiently to the classifier.
3. Decide whether per-turn result reuse is a required acceptance criterion or an optional follow-up dependent on lifecycle evidence.
4. Approve the conservative fallback semantics for missing/ambiguous context.
5. Approve the exact input size/context bounds and supported-language expectations during Gate 2 planning.

No implementation is authorized by this proposal.
