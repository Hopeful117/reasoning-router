# Story 0006 — Conversation and Turn Awareness

**Status:** ACCEPTED — NARROW FUNCTIONAL SCOPE — OPENCODE V1 / RUNTIME QUALIFICATION NOT IMPLIED
**Depends on:** Story 0002 — ACCEPTED; Story 0003 — ACCEPTED WITH DOCUMENTED LIMITATIONS; Story 0004 — ACCEPTED WITH DOCUMENTED LIMITATIONS; Story 0005 — SUSPENDED, RUNTIME QUALIFICATION BLOCKED

## Revised Gate 2 owner approval — implementation authorized

The owner approved the revised Gate 2 recommendation for the narrow Architecture B scope: native `session.prompt` identity observation; a bounded volatile session/message identity registry; exact correlation in the existing primary `session.context` hook; context-time classification of only the matched stored text-user message; unchanged classifier, policy, route guards, and AUTO/MANUAL semantics. No decision cache, prior conversation context, persistent metadata, dependency, qualification infrastructure, or broader lifecycle framework is authorized.

The original transcript-only NO-GO remains valid within its original scope. The approved objective is limited to ordinary self-contained text prompts in existing conversations and their identifiable ordinary retries and tool/Code Mode continuations. Ambiguous or unsupported paths preserve incoming options. Story 0005 remains suspended. Implementation was authorized within this boundary; final owner acceptance is recorded above.

This approval supersedes the earlier “implementation not authorized” and “conditional proposal only” language below wherever those statements describe the pre-approval status. Earlier Gate 2 findings remain historical evidence for the original transcript-only design.

## Authorized implementation record

**Branch:** `story/0006-conversation-and-turn-awareness`

**Baseline:** `28847ff8ee73e3ab1b6d9f3604893c13c7e43480`

**Implementation disposition:** sequential-conversation correction implemented, validated, and accepted by the owner within the scope recorded below.

### Final owner acceptance — narrow functional scope

The owner reviewed the sequential-conversation correction, complete identity-registry source, production changes, cumulative adapter regression, and reported validation results, and **ACCEPTED Story 0006 within its documented narrow functional scope**. The sequential-conversation regression is resolved for the tested ordinary path. The constant-sized per-session registry and conservative single-pending-admission policy are approved. This acceptance does not qualify OpenCode V1 or release readiness and does not authorize implementation or investigation beyond the recorded scope.

Accepted behavior includes native prompt admission observation; positive admission-to-transcript correlation; ordinary sequential cumulative conversations; deterministic classification of the matched stored user message; synthetic ordinary continuation behavior; constant-sized identity state; conservative blocking of overlapping unresolved admissions; explicit lifecycle reset; and the existing mode, route, privacy, and dependency safeguards. The 20-turn cumulative adapter test remains a permanent regression test.

Residual limitations remain explicit:

- There is no universal current-turn attribution guarantee. Transcript membership alone does not establish universal execution identity.
- The previous-active guard is not a complete historical admission registry; re-observation of older historical identities is not comprehensively detected.
- Advanced queue, steering, compaction, fork, and transformed-history behavior remains unqualified. Context-dependent follow-ups remain outside accepted scope.
- Synthetic continuation tests do not establish actual Code Mode runtime behavior. The existing server integration validates Story 0004 mode control, not Story 0006 correlation.
- Provider serialization and native UI qualification remain unresolved release requirements.

Do not reopen implementation or architectural investigation to address these limitations without a new owner decision. Story 0005 remains suspended and untouched.

### Owner review decision — sequential conversation correction authorized

At that review stage, the owner determined that retaining successfully resolved historical IDs in the same retired set as unresolved candidates caused ordinary cumulative conversations to block and imposed a four-message lifetime ceiling. Architecture B remained approved and Story 0006 was not yet accepted. The authorized correction was to bound unresolved admissions rather than successful turns, preserve duplicate detection and fail-open ambiguity behavior, remove the untracked fallback, and keep AUTO-to-AUTO idempotent. No stronger ordering assumption, new upstream investigation, runtime qualification, or broader architecture change was authorized.

**Correction policy:** allow at most one unresolved pending admission per session. A second distinct pending admission blocks the session immediately, before any candidate can be promoted. A uniquely correlated single pending candidate becomes active; the prior active ID becomes a single bounded previous-active marker used only to reject its re-observation as a new candidate. Previous-active/history IDs appearing in cumulative transcripts do not block and cannot themselves authorize routing. Successful sequential turns replace the active/previous markers, so retained state does not grow with conversation length. Sticky ambiguity/overflow still requires explicit lifecycle reset.

The previous-active marker is constant-size and is replaced on each successful turn. Older resolved IDs are not retained; historical-only callbacks fail because their ID is neither active nor pending. Existing pinned-source evidence says already admitted/reconciled message IDs return before the prompt hook, so they are not observed again as fresh candidates on that path. This is bounded source evidence, not a universal host-version or current-turn guarantee.

### Owner review decision — corrections authorized

The owner accepted the earlier **CHANGES REQUIRED** review at that stage. Architecture B remained approved, but Story 0006 had not yet been accepted. The confirmed gap was that a retired candidate ID could appear alongside the current active ID while the registry still selected the active message. The then-authorized corrections were to retain bounded retired identity state and fail open on its reappearance, remove the untracked single-message routing fallback, and reject duplicate message IDs across the supplied transcript. The later sequential-conversation correction superseded the retired-ID policy. These corrections preserve the deterministic classifier, route guards, mode semantics, privacy boundary, and no-cache/no-prior-context design. No new upstream investigation or runtime qualification was authorized.

### Corrective implementation record

The prior four-identity active/pending/retired policy has been replaced because successful historical turns accumulated against a fixed lifetime cap and caused ordinary cumulative transcripts to fail open. The corrected registry retains one active ID, at most one previous-active admission guard, at most one unresolved pending ID, and a sticky block flag per session. A second distinct pending admission blocks immediately; it is not promoted or discarded. Previous-active/history IDs in cumulative transcripts are ignored for current-turn selection and cannot independently authorize routing. Successful promotions replace active/previous markers, so state does not grow with sequential conversation length.

Ambiguity and overflow remain sticky until explicit lifecycle reset; a new admission cannot clear them. MANUAL-to-AUTO initializes fresh state, AUTO-to-AUTO leaves state untouched, AUTO-to-MANUAL clears state, and session/plugin lifecycle cleanup resets it. There is no untracked single-message fallback. All AUTO routing requires positive prompt-ID correlation; duplicate IDs across the transcript block before routing.

### Identity registry and fallback precedence

`TurnIdentityRegistry` is process-local and stores only session/message IDs plus lifecycle state. Each session holds an optional active ID, an optional previous-active ID used only to reject its re-observation, at most one pending ID, and a blocked flag. The bound is **one unresolved pending candidate per session**, plus the constant-size active/previous markers; the registry holds at most 128 sessions. Resolved turns do not accumulate. A second distinct pending ID blocks the session; no unresolved admission is silently evicted.

Admission observations are accepted only in explicit AUTO and only for native-shaped `ses…` and `msg_…` IDs. An ID becomes active only when that exact pending ID appears once as ordinary text-user content in the primary context transcript. A unique pending ID promotes; the old active ID becomes the previous-active guard, and older historical IDs are not retained. If a distinct second ID is observed while one is pending, the session blocks before either candidate can promote. Duplicate string IDs anywhere in the supplied transcript and unsupported content at active/pending IDs also block. Historical user IDs remaining in cumulative transcripts do not block by themselves and cannot become active without a current pending admission. The block is sticky until explicit lifecycle reset.

Fallback precedence is explicit: MANUAL or invalid mode returns without reading request/model/options; in AUTO, exact provider/model/version and request structure are checked before registry resolution; only `matched` routes the exact correlated text-user message through the existing `routeRequest` policy. `untracked`, pending, blocked, missing, invalidated, duplicate, or overflow state preserves options. There is no single-message hook fallback. Context-time classification is repeated on retries/continuations; no decision cache exists.

MANUAL-to-AUTO creates an empty registry entry; AUTO-to-AUTO is idempotent and preserves active/pending state; AUTO-to-MANUAL clears all identity state. Session deletion removes mode and identity state. Command collision/control failure disables modes and clears registry state. Plugin cleanup disposes both hooks, aborts the event subscription, and clears volatile state. Plugin reload starts with the existing MANUAL default.

### Implemented support and evidence boundary

The adapter registers only `session.prompt` and the existing primary `session.context` hook. The prompt hook does not read or modify the mutable prompt, metadata, or delivery. The context hook extracts only the exact correlated user's ordinary text parts and supplies no prior conversation context to the unchanged classifier. Existing route guards, six-level mapping, classifier bounds, and option-only mutation remain unchanged.

Deterministic tests cover a 20-turn cumulative adapter conversation with repeated continuations, prior-history behavior, alternating simple/complex classifications, overlapping admissions, ambiguity/reset behavior, transcript-wide duplicate IDs, missing/transformed identities, pending/session capacity, AUTO idempotency, lifecycle cleanup, session isolation, and observable option preservation. Synthetic retry/tool/Code Mode fixtures validate adapter logic only; they are not actual host/runtime qualification. Pinned-source findings justify the design path for OpenCode 2.4.2 / SDK 2.4.0, not a universal host guarantee.

Context-dependent follow-ups remain unsupported when their meaning depends on prior messages. Overlapping admissions, duplicate identifiers, missing active identity, unsupported matching content, and overflow preserve options. Queue/steer and compaction/fork/transformed-history paths are not universally identifiable by this hook contract; routing remains conditional on positive correlation and does not claim universal current-turn attribution. No prior-context classification, persistent metadata, decision cache, new dependency, provider request, external inference, Desktop/TUI change, or qualification infrastructure was added. Story 0005 remains suspended; provider serialization and native UI qualification remain unresolved.

### Validation and owner-review disposition

- `npm test`: **PASS**, 51 tests. The adapter cumulative-conversation regression completed 20 consecutive alternating SIMPLE/COMPLEX turns, each with two same-text continuation callbacks and no mode reset.
- `npm run typecheck`: **PASS**.
- `npm run build`: **PASS** (`tsc --noEmit`).
- `npm run test:integration:server`: **PASS**, existing Story 0004 server proof completed both repetitions. It validates AUTO/MANUAL command behavior and volatile reset only; it does **not** exercise or qualify Story 0006 prompt-ID correlation or continuation behavior.
- `git diff --check` and separate untracked Story whitespace check: **PASS**.
- No provider qualification, Desktop/TUI automation, permanent plugin installation, prompt inference, or external provider request was performed.

The owner accepted the narrow functional scope after reviewing the correction and evidence. Acceptance is not runtime qualification, provider serialization evidence, native UI qualification, or OpenCode V1 release approval.

## Objective

Extend Reasoning Router's conservative fresh-session eligibility to ordinary multi-message conversations and relevant follow-ups, while keeping a stable reasoning decision within an identifiable user turn. Repeated primary context-hook calls during retries and Code Mode continuations should not silently reclassify that same turn. A new identifiable user turn may be classified afresh.

Preserve predictable fail-open behavior. If the current user turn cannot be identified confidently, the request is auxiliary, context is insufficient, state is unavailable, or a bound is exceeded, preserve the incoming reasoning options. Do not guess based only on session identity or transcript recency.

Gate 1 was approved by the owner. The original Gate 2 NO-GO is accepted for the proposed transcript-only identity and decision-reuse architecture, but is not a definitive feasibility conclusion for the feature. A bounded source/SDK review of native prompt-admission and message-metadata alternatives is recorded at the end of this Story. It authorizes no implementation, runtime experiment, provider request, UI work, or Git integration.

## Gate 1 owner approval and Gate 2 preparation authorization

The owner reviewed the complete Gate 1 proposal and **approved Gate 1** with the refinements below. This authorizes source investigation and preparation of a Gate 2 implementation plan only. **Implementation is not authorized.**

Approved direction:

- Classify per identifiable user turn; support ordinary multi-message conversations and bounded relevant prior context.
- Use `(sessionID, userMessageID)` only as a candidate identity, never as a proven universal turn identifier.
- Reuse a stable decision across primary retries and tool/Code Mode continuations; classify new identifiable user turns afresh.
- Prefer process-local bounded volatile state, one current-turn decision per explicitly AUTO session, conditional on lifecycle evidence, using Story 0004's existing 128-session AUTO capacity.
- Preserve conservative fail-open behavior, existing classifier/mapping/production guards, and AUTO/MANUAL semantics.
- Retain the proposed roadmap sequence.

Gate 2 preparation must establish source-backed supported and unsupported transcript shapes and identity reliability; decision-cache semantics including uncertain/PRESERVE results; mode/guard reevaluation on every callback; one-entry-per-session lifecycle and concurrency safety; bounded context extraction; the smallest implementation and deterministic validation matrix; estimated effort and stop conditions. Prefer transcript-derived identity over an admission registry or persistent metadata. Ambiguous shapes preserve incoming options. If reliable identity cannot be established for a path, exclude that path from routing.

Story 0005 remains **SUSPENDED — RUNTIME QUALIFICATION BLOCKED**. Do not resume its investigation. No Story 0006 implementation, production code change, dependency, provider request, qualification infrastructure, persistent state, classifier/mapping change, UI work, commit, or push is authorized.

## Gate 2 source investigation and implementation-plan proposal

**Evidence boundary:** pinned OpenCode source `anomalyco/opencode` commit `fc31a485317970bcf6be7b431a9830aaef875731`, installed `@opencode/plugin` 2.4.0 and `@opencode/client` 2.4.0 declarations, and current repository code. These are source/type findings, not runtime qualification. DevLog project lookup previously returned `ENTITY_NOT_FOUND`; no DevLog context is available. Story 0005 was not investigated.

### Current-turn identity findings

The installed plugin contract defines `SessionContext` as a `SessionRequest` with `sessionID`, `model`, `system`, `messages`, and `options`, plus agent/tools. It has **no current message ID, turn ID, delivery, or request-kind field**. Each request message is a model `Message` and may carry stored metadata. The context hook therefore exposes a transcript snapshot, not an explicit turn boundary.

Pinned source confirms:

- `packages/core/src/session/runner/llm.ts`: each primary step calls `context.request.primary`; retries refresh context and prepare that primary request again without delivering new input (`runStep`, retry loop). Tool continuations cause further steps. This establishes repeated callbacks, but not a callback-to-turn identifier.
- `packages/core/src/session/model-request.ts`: `baseTranscript` lowers stored session history through `toLLMMessages`; primary, compaction, generate, and title select distinct hook names. The plugin's `"context"` registration remains limited to primary requests by this host path; the SDK request shape itself does not attest `kind`.
- `packages/core/src/session/runner/to-llm-message.ts`: stored user messages retain their IDs when lowered, but empty user messages can disappear; attachments are content parts; synthetic, skill, shell, location, and completed compaction records may also be lowered as user-role messages. Assistant tool calls/results can be represented as additional messages, sometimes separately from the assistant message. Thus role alone does not mean “user turn,” and a transformed transcript is not a one-to-one copy of stored history.
- `packages/core/src/session/session.ts` and `packages/core/src/session/inbox.ts`: prompt IDs may be supplied or generated; inbox reconciliation/promotion supports queued and steered delivery. `llm.ts` promotes inputs at execution boundaries. The delivery field is not present on `SessionRequestMessage`; hooks cannot reliably distinguish queue from steer from transcript shape alone.
- `packages/core/src/session/history.ts` and `projector.ts`: compaction can replay native windows, summaries, and retained recent text; forked history is projected across a boundary. These transformations do not preserve a proven one-to-one current-turn marker in the hook transcript.
- `packages/core/src/session/run-coordinator.ts`: execution is serialized per session key while different sessions execute concurrently. This is not a plugin-hook contract that excludes overlapping/late callback invocations or proves cache mutation ordering.

### Supported and unsupported transcript shapes

| Shape | Gate 2 disposition | Source-backed reason |
|---|---|---|
| Exactly one non-empty, text-only user-role message with one non-empty ID, in the existing narrow initial path | **Supported only for existing fresh-session behavior** | Current adapter explicitly requires a single identified text-only user message. This does not establish a general multi-turn identity rule. |
| Ordinary conversation with prior messages and a trailing user message | **Unsupported for routing in this plan** | No explicit current-turn field; a trailing user message could be newly admitted, queued/promoted, transformed history, or another user-role record. Last-message recency is not proof. |
| User message followed by assistant/tool messages (tool/Code Mode continuation or retry) | **Unsupported for decision lookup/reuse** | Stable message IDs often survive lowering, but no host guarantee identifies which prior user message drives this callback; retries may refresh history and transforms may change it. |
| Multiple user-role messages, repeated/duplicate IDs, absent IDs, or empty/dropped messages | **Unsupported; preserve options** | No unambiguous mapping from role/order to current turn; lowering may omit content and does not validate uniqueness for plugin consumers. |
| Queue, steer, or multiple promoted inputs | **Unsupported; preserve options** | Inbox promotion/delivery is not exposed in the context payload. Source shows promotion at boundaries, but not a hook-visible turn token. |
| Compaction/native replay/summary/recent-context checkpoint | **Unsupported; preserve options** | Compaction may replace or re-expand transcript content and cannot prove that a message ID is the current admitted turn. |
| Fork/subagent transcript | **Unsupported; preserve options** | Fork projection reuses history up to a boundary; session identity differs and no inherited turn annotation is a safe routing key. |
| Non-text/multimodal, synthetic, skill, shell, location, or other lowered user-role messages | **Unsupported as current user intent** | Lowering may map these to user-role messages; they are not necessarily new human user turns. |
| Auxiliary title, compaction, or generate work | **Excluded** | Host calls separate hook names; retain context-only registration and do not infer request kind from session ID. |

Consequently, source evidence does **not** justify extending routing to ordinary multi-message conversations or safely reusing decisions on continuations. The owner-approved candidate `(sessionID, userMessageID)` remains a candidate only. No ordinary multi-message shape qualifies until a hook-visible current-turn signal or an equally strong pinned contract is established. Ambiguous paths preserve the entire incoming options object unchanged.

### Proposed decision and reuse semantics

Keep these concepts distinct:

1. **Turn identity:** candidate `(sessionID, userMessageID)` derived only from a uniquely attributable current human user message. This source investigation cannot reliably derive it for multi-message requests.
2. **Classification result:** the unchanged classifier's classified or uncertain result for that turn and its bounded context snapshot.
3. **Cached decision:** a compact value such as `{ turnKey, result: "override" | "preserve", effort? }`. Cache uncertain/PRESERVE outcomes too, so added assistant/tool output cannot trigger repeated classification for an already identified turn. Do not cache malformed, ambiguous, or unidentified requests as valid turns.
4. **Application eligibility:** independently reevaluated on **every** callback. Read current mode, verify exact provider/model/version guards and request structure, then either apply the cached override or preserve. A cache hit never authorizes routing by itself and never bypasses MANUAL or production guards. If current model/guard state is not eligible, ignore the entry and do not mutate options.

If a later approved implementation establishes identity: create a decision once for a validated turn; reuse only for an exact session+message key while AUTO and the callback remains independently eligible; replace on a new proven turn; invalidate on MANUAL, session deletion, plugin disposal/reload, or any mismatch/error; ignore (do not promote or overwrite) a callback whose key is not the active entry. An uncertain classifier result is a cached PRESERVE decision. Ambiguous identity is not cached.

### Volatile state, ordering, and lifecycle

The existing `AutoSessionModes` owns a process-local set capped at 128 AUTO sessions and exposes synchronous mode reads/transitions. A future decision store should be owned by the same adapter setup lifecycle and keyed by session ID, with one entry only while that session is explicitly AUTO. Do not change the 128-session admission policy or evict another session to admit state. At capacity, missing state, or exceptions: preserve.

One entry per session is **not yet proven safe as a reuse mechanism**: the pinned host serializes session drain execution but does not contractually serialize plugin callback completion, prevent a late old callback, or expose a turn sequence. Exact-key matching prevents applying one turn's entry to another, but an older callback could replace a newer entry and cause reclassification. A bounded multi-entry map would reduce this symptom but cannot safely order arbitrarily late callbacks and would exceed the approved one-entry direction. Therefore do not implement reuse until a hook-visible identity plus ordering/snapshot semantics are proven; otherwise retain no-cache fail-open behavior and return for owner decision if scope must change.

Mode and decision state should be mutated synchronously in one event-loop turn with no `await` between reading mode, validating/cache access, and applying the decision. MANUAL transition deletes the session's decision before returning; AUTO reactivation starts with no decision. `session.deleted` removes both mode membership and decision. Plugin cleanup disposes the hook/subscription and clears both stores. Already-running callbacks use snapshot semantics: each callback reads mode and decision once at entry; a later transition cannot retroactively undo a completed callback, but callbacks that observe MANUAL or missing state preserve. This is consistent with the existing mode boundary; it is not evidence that concurrent callbacks are ordered.

### Context extraction strategy

If identity becomes supportable, use the identified current user's text as the sole classification request. Context must only clarify a reference in that request; it must not supply independent escalation. Candidate prior roles follow the existing classifier contract (`user`, `assistant`, `tool`), selected chronologically from the smallest relevant recent window, with explicit `incomplete: true` whenever potentially relevant history is omitted or transformed. Exclude system instructions, attachments/media, tool arguments, credentials, and unrelated session state. Do not flatten a non-text message into text. Apply existing bounds (4 messages; 2 KiB UTF-8/4,096 UTF-16 units per message; 8 KiB aggregate; current request 16 KiB UTF-8/16,384 UTF-16); oversized or incomplete required context yields classifier uncertainty and therefore PRESERVE. Cache only the compact result/effort, never text or transcript fragments. No classifier, bounds, or mapping changes are proposed.

The present host transcript does not reliably distinguish human user messages from all user-role projections or establish relevance/completeness after compaction. Therefore this extraction strategy is a plan for a future supported identity contract, not authorization to infer current turns from the current payload.

### Smallest implementation plan (conditional; not authorized)

No implementation is authorized. If a later owner-approved Gate 2 establishes the missing identity/lifecycle contract, the smallest likely change is:

- `src/adapters/opencode/reasoning-override.ts`: replace single-message-only extraction with a pure bounded transcript extractor; split guard evaluation from classification/cache application; keep context-only hook registration and no-write preserve branches.
- `src/adapters/opencode/mode-control.ts`: expose a synchronous transition callback or colocate per-session decision ownership so MANUAL/delete/disable/cleanup invalidate decisions atomically with AUTO state. Avoid separate stores that can drift.
- `src/core/classification.ts`, `src/core/routing-policy.ts`: **no changes**; reuse existing contracts and policy.
- Tests in existing adapter/core test locations: pure transcript-shape and decision-state sequence tests using pinned SDK-shaped fixtures. Add no dependency and no general conversation abstraction.

Decision record proposal: `{ userMessageID: string; outcome: "override" | "preserve"; effort?: ReasoningEffort }`. Session ID is the map key. No raw text, result signals, or transcript is retained. State is at most one entry per AUTO session and never beyond the existing 128-session capacity.

### Deterministic validation matrix (future implementation only)

| Scenario | Expected assertion |
|---|---|
| Existing single fresh user request, eligible route | Existing mapping and exact option-only mutation remain unchanged |
| Ordinary multi-message and context-dependent follow-up | Route only if future identity contract proves current human message; otherwise exact preserve |
| Context-independent simple request after complex history | Current request remains primary; irrelevant history cannot escalate |
| Same-turn repeated callback / retry / ordinary tool and Code Mode continuation fixtures | One classification result reused only for proven identical key; fixtures are synthetic and do not qualify runtime |
| Uncertain classifier result then more assistant/tool text | Cached PRESERVE for identified turn; no reclassification |
| New identifiable user turn | Fresh classification and replacement only under proven ordering |
| Late older callback after new turn; concurrent same-session callbacks | No stale overwrite/application; if ordering cannot be proved, preserve and mark unsupported |
| Two concurrent sessions | No cross-session key/state mixing |
| Provider/model/version changes and malformed request | Guards reevaluated each callback; cached decision cannot bypass; preserve unrelated options |
| MANUAL, AUTO→MANUAL→AUTO | MANUAL does no extraction/classification/write; clear decision; reactivation starts empty |
| Session deletion, plugin disposal/reload | Mode and decision state cleared; no persistent state |
| Capacity exhaustion (128 AUTO sessions), decision-store error | No eviction; preserve |
| Missing/duplicate IDs; multiple user-role messages | No valid cache entry; exact preserve |
| Queue/steer/promoted messages, compaction/native replay, fork/subagent | Unsupported absent positive identity proof; exact preserve |
| Auxiliary title/compaction/generate hooks | No routing registration or mutation |
| Text/context bounds, oversized and incomplete context | Existing bounds enforced; uncertainty or preserve; no truncation that appears complete |
| Privacy and unrelated options | No prompt/context retained or logged; every non-reasoning option remains byte-for-byte/value-identical |

Validation evidence must distinguish synthetic unit/sequence fixtures, source-confirmed contract behavior, and actual runtime behavior. No runtime validation is authorized here. Existing passing server qualification may be cited as prior evidence only; do not rerun or expand qualification infrastructure.

### Effort, risks, stop conditions, and recommendation

**Estimated implementation effort if identity is later proven:** 1–2 engineering days for extraction/state integration and sequence tests, plus review. This excludes runtime qualification and any host/API change.

**Stop conditions:** no uniquely attributable current human message ID; no proof that an identity survives the supported retry/continuation path; uncertain stale-callback ordering; mode/cache drift; any need for persistent metadata, admission registry, wider guards, classifier/mapping changes, external inference, provider prompts, new dependencies, or qualification infrastructure. Stop and return to owner rather than infer or expand scope.

**Remaining risks/unknowns:** no explicit `currentMessageID` or request kind in the installed context contract; transcript projection is lossy and may synthesize user-role content; delivery is hidden; compaction/fork rewrite history; source does not prove callback completion ordering. Runtime behavior remains unqualified.

**Gate 2 recommendation: NO-GO for implementation under the current hook contract.** Gate 1 is approved and preparation is complete, but ordinary multi-message current-turn identity and safe decision reuse cannot be source-backed from the available payload. The current safe behavior remains the existing narrow fresh-session path with all other shapes preserved. To proceed, obtain a future approved host-visible identity/order contract or ask the owner to revise scope to preserve-only multi-message behavior; neither change is authorized by this report.

## Gate 2 owner review requested

Review the source-backed supported/unsupported shapes, reuse and lifecycle proposal, implementation/validation plan, and **NO-GO** recommendation. No production code was changed. Do not begin implementation until a new explicit owner decision resolves the identity/lifecycle blocker and authorizes implementation.

## Owner decision — bounded architectural reconsideration

The owner acknowledges the Gate 2 investigation and accepts its **NO-GO only for the proposed transcript-only current-turn identity and per-turn decision-reuse architecture**. This is not a definitive feasibility conclusion for Conversation and Turn Awareness.

The owner authorizes one bounded, source-and-SDK-contract-only reconsideration of native OpenCode integration alternatives:

- **A. Transcript-only routing:** assess whether an independently useful ordinary-conversation subset can be supported without decision caching or unsupported current-turn assumptions; do not repeat the completed investigation.
- **B. Prompt-admission classification with a volatile decision registry:** assess admitted-prompt classification, session/message association, correlation to later primary callbacks, admission failure/deduplication, queue/steer, retry/continuation, bounds/cleanup, and ambiguous correlation. Do not assume the latest admitted prompt is executing.
- **C. Native prompt metadata:** assess `session.prompt.metadata` persistence, ownership/visibility, provider/model exposure, current-turn correlation, retries/continuations, compaction/forks, plugin interaction, MANUAL/guards, and privacy. Metadata persistence is authorized for evaluation only, not implementation; consider only compact technical outcomes, never prompt-derived content or fingerprints.

Evaluate ordinary new prompts in existing conversations separately from retries/tool/Code Mode continuations and advanced queue/steer/compaction/fork/concurrency cases. Determine whether ordinary routing can stand independently of complete continuation support, and whether unsupported cases can actually be excluded safely by the available contract.

The reconsideration is limited to one focused review (maximum two engineering hours), reusing the pinned OpenCode source and existing findings. No runtime experiments, provider requests, qualification work, implementation, dependencies, Story 0005 work, Desktop/TUI work, upstream changes, or guard/classifier changes are authorized. Update this Story with evidence, alternatives, conditions, and a final recommendation. Implementation remains unauthorized.

## Current behavior and preserved boundaries

The current adapter registers only the OpenCode `session.context` hook. In AUTO it accepts exactly one identified, text-only user message, classifies that message, and applies the existing route policy. A multi-message request, assistant/tool message, missing message ID, non-text part, malformed request, or oversized current text is preserved. It does not use prior conversation context or cache a per-turn decision.

The existing classifier already accepts optional tagged prior context and applies strict bounds: at most four prior messages, 2 KiB UTF-8 and 4,096 UTF-16 units per message, 8 KiB aggregate prior context, and a 16 KiB UTF-8 / 16,384 UTF-16 current request. Missing required context returns uncertainty. Story 0006 should integrate with those existing contracts, not broaden the classifier or alter its six-level policy.

Preserve:

- Exact provider/model/version guards and the existing level-to-effort mapping.
- AUTO/MANUAL semantics: MANUAL is the default, bypasses classification and performs no option writes; only explicit AUTO enables routing; any unsafe or unavailable path preserves the request.
- Provider/model identity and every unrelated request option.
- No additional inference, telemetry, prompt logging, persistent routing history, or production network behavior.
- Story 0005's suspended and unresolved provider-qualification status. Provider serialization and native UI qualification remain unresolved release requirements.

## Gate 1 baseline source and contract evidence

This section records the evidence available when Gate 1 was prepared; the Gate 2 source findings and disposition above supersede its unresolved questions. **Evidence boundary:** current repository implementation, installed `@opencode/plugin` 2.4.0 and `@opencode/client` 2.4.0 declarations, and pinned OpenCode 2.4.2 source at `anomalyco/opencode` commit `fc31a485317970bcf6be7b431a9830aaef875731`. These are source/type findings; Story 0006 has not been runtime-qualified.

### Source-confirmed mechanisms

- **Prompt admission has a stable message identity:** the installed Client SDK's `SessionPromptInput` accepts optional `id`; the plugin SDK's prompt-hook payload (`SessionPrompt`) has required `messageID`, session ID, prompt, metadata, and delivery. Pinned `packages/core/src/session/prompt.ts` calls the prompt hook before constructing the inbox item and persists the returned metadata on the admitted user payload. This identifies an admitted message, not necessarily the message currently driving every later context callback.
- **Context request does not identify a current turn directly:** installed `SessionContext` extends a `SessionRequest` containing `sessionID`, model, system, messages, and options; it has no top-level `messageID`, turn ID, request kind, or delivery. Request messages may include stored message metadata. The actual primary context request transcript is built from persisted session messages in `packages/core/src/session/model-request.ts` (`baseTranscript`), where message IDs and stored metadata are exposed to hooks when the converted LLM message retains the corresponding ID.
- **Hook domains distinguish primary from auxiliary paths:** pinned `model-request.ts` routes `primary` requests through the `"context"` hook; compaction, generate, and title use separate `"compaction"`, `"generate"`, and `"title"` hooks. `SessionContext` itself has no `kind`, so an implementation must continue registering only `"context"` and must not infer that arbitrary model work is primary from session ID or message shape.
- **The same primary user turn can cause multiple context hooks:** pinned `packages/core/src/session/runner/llm.ts` prepares each primary model request through `context.request.primary`. Tool continuations can start another step. Code Mode is executed as a tool; the script execution is not itself a context callback, but a later primary model request can trigger another context callback with the transcript again.
- **Retries can repeat preparation without new user input:** `runStep` retries by refreshing context and preparing the primary request again. The retry path does not admit a new user message. A deterministic per-turn decision therefore needs reuse keyed to the identified user message, or a conservative no-route fallback when that identity is missing/ambiguous.
- **Host lifecycle and plugin cleanup exist:** `session.deleted` is a durable event and current Story 0004 mode state removes deleted sessions. Plugin setup cleanup disposes registrations, aborts event subscriptions, and clears volatile AUTO state. No inspected hook provides a definitive callback that a user turn can never resume; `experimental.idle` is not a safe turn-finalization signal.
- **Concurrency and history transformations are material:** hooks are process-wide and can be called across sessions concurrently. Steering/queue delivery can change inbox contents at step boundaries; multiple admitted user messages may be promoted in one run. Compaction can rewrite the active transcript, and fork/subagent history semantics do not establish safe inheritance of any routing annotation.
- **Auxiliary requests are intentionally separated by the host:** title, compaction, and generate use different hook names. Preserve the current context-only registration; do not broaden the adapter to those hook domains.

### Unresolved questions

- The context hook has no explicit current `messageID` or stable turn ID. A stable ID exists on admitted user messages and often on request messages, but source inspection alone does not prove that the last user message in every context transcript is the unique current turn, particularly with queued/promoted inputs, retries, compaction, steering, or forks.
- The prompt-hook `messageID` is available before admission, but prompt preparation can be retried/reconciled and admission may fail or be deduplicated. Correlating prompt-hook observations with later context calls via a volatile pending map would require lifecycle and concurrency proof; it is not assumed safe by this proposal.
- Whether converted message IDs remain present for every supported text/multimodal/history shape is not a general runtime guarantee established here.
- Whether a Code Mode or ordinary tool continuation always carries the same identifiable user message ID after compaction/recovery needs focused tests against the pinned source contract and, if Gate 2 later authorizes it, bounded runtime validation.

## Proposed design for Gate 2 consideration

Prefer deriving a candidate current user-turn key from the stable ID on the current user message already present in the primary context request, rather than adding prompt metadata or a separate admission registry. Treat `(sessionID, userMessageID)` as a candidate identity, not a proven universal turn ID.

1. Run routing only in the existing `session.context` hook and only in explicit AUTO mode.
2. Find the current user message only when the transcript makes it unambiguous. Do not classify the last assistant/tool message, do not treat tool arguments or tool output as new user intent, and do not guess from session ID alone.
3. Build the current request from that user message and provide only the smallest relevant prior user/assistant/tool text allowed by Story 0002's existing bounds. Exclude system instructions, attachments/media, tool arguments, credentials, and unrelated session state. Mark incomplete context rather than silently truncating it; if a reference depends on missing context, let the existing classifier return uncertainty and preserve effort.
4. Reuse a classification/routing decision for repeated primary callbacks with the same unambiguous `(sessionID, userMessageID)` so retries and Code Mode continuations remain stable. Store only a bounded decision record (for example, the classification level and selected effort); never retain prompt text, transcript fragments, tool output, or a prompt-derived identifier.
5. A different unambiguous user message ID starts a new user turn and is classified using its own text plus bounded relevant context. If the candidate ID is absent, changes unexpectedly, is duplicated/ambiguous, or context was transformed so the turn cannot be tied safely, preserve options without routing.
6. Keep state process-local and bounded. The simplest candidate is at most one current-turn decision per explicitly AUTO session, bounded by Story 0004's existing 128-session AUTO limit; replace on a new turn, clear on MANUAL transition and `session.deleted`, and clear on plugin disposal/reload. At capacity or after a state error, fail open rather than evicting an in-flight turn's decision. Gate 2 must verify that cache state and mode state cannot drift and that in-flight callbacks have defined snapshot semantics.
7. Do not use `session.prompt.metadata` as the default transfer channel: the host stores it on the user message, making it durable conversation metadata. Do not persist a routing ledger, create a database, or add an external cache.

This design is intentionally conditional. If the pinned contract cannot establish that a candidate user message ID refers to the current turn on the paths in scope, the safe result is to preserve the request on those paths; do not manufacture a stronger identity. An explicit admission-to-context correlation may be considered only if later evidence proves it necessary, bounded, race-safe, and non-persistent, and must return for owner review if it changes the approved design materially.

## Proposed scope and acceptance criteria

Proposed scope:

- Extend adapter extraction to ordinary multi-message transcripts and bounded relevant prior context.
- Add volatile per-user-message decision reuse for repeated primary context callbacks, subject to verified current-turn identity and state bounds.
- Preserve conservative handling for ambiguous queue/steer, compaction, fork/subagent, and unsupported content shapes.
- Add tests for lifecycle, turn isolation, retry/continuation reuse, privacy bounds, and failure paths.

Gate 1 approval is requested for the objective, the candidate `(sessionID, userMessageID)` identity and its explicit uncertainty boundary, the one-decision-per-AUTO-session volatile state direction, and the proposed fail-open behavior. No implementation begins before separate Gate 2 approval.

Proposed acceptance criteria for later Gate 2:

1. A supported current user message is identified without relying solely on transcript recency or session ID; ambiguous/missing identity preserves the incoming request exactly.
2. Ordinary multi-message conversations provide only bounded, relevant prior text to the unchanged classifier. Irrelevant, quoted, assistant, or tool content does not become new user intent.
3. Repeated primary context hooks for the same identified user message reuse one deterministic decision, including retries and Code Mode/tool continuations where identity is preserved.
4. A new identified user message gets a fresh classification. Cross-session messages and decisions never mix.
5. Auxiliary title, compaction, and generate requests remain excluded. MANUAL bypasses extraction/classification/cache and leaves options untouched.
6. State is volatile, bounded, and contains no raw user text. MANUAL transition, session deletion, plugin disposal, and reload clean the associated decision state. Capacity/error conditions fail open.
7. Compaction, queued/promoted turns, steering, forks, missing IDs, malformed/multimodal inputs, and stale/ambiguous context have explicit no-route behavior and tests.
8. Existing classifier rules/bounds, exact-route guards, mapping, and AUTO/MANUAL semantics remain unchanged unless a separately reviewed change is approved.
9. Synthetic tests and source/runtime evidence are reported separately. Runtime validation, if needed, requires later authorization and must not use provider prompts or external inference under this proposal.

## Risks, privacy, and validation

- A wrong current-turn association can reuse an earlier effort or route a follow-up based on the wrong task. Unknown identity must mean no override.
- A one-entry-per-session cache is only sufficient if turns are serialized or old-turn callbacks cannot resume after a new turn replaces the entry. This needs evidence; if not true, propose a bounded alternative and seek approval.
- A stable message ID is opaque host metadata, not user content, but it still must remain process-local, unlogged, and short-lived.
- Conversation context increases privacy exposure. Pass only the minimal bounded text needed by the classifier; do not retain or log it. Context extraction must not include system prompts, attachments, tool arguments, credentials, or full history.
- AUTO/MANUAL changes affect future hook executions; already-running callbacks cannot be retroactively changed. Preserve this existing boundary.
- Unit tests should cover sequence traces (same turn/retry, Code Mode continuation, new turn, deletion, mode transitions, cache capacity, errors, and two sessions), not only isolated helper calls. Existing full test/typecheck/build suite remains required for later implementation.
- No provider serialization, model behavior, latency, token savings, or classification accuracy is established by this Story's source investigation.

## Roadmap proposal

1. **Story 0005 — Controlled Provider Qualification:** suspended; runtime qualification blocked by unresolved isolated provider/model availability. Not accepted as complete or passed.
2. **Story 0006 — Conversation and Turn Awareness:** Gate 1 approved; the original transcript-only Gate 2 NO-GO is accepted within its scope; a bounded architectural reconsideration is authorized and recorded below. Implementation remains unauthorized pending owner review.
3. **Story 0007 — Classification Calibration and Real Usage:** future calibration and real-usage evaluation, with a separately reviewed privacy-cleared evaluation method.
4. **Deferred Native UI and Provider Qualification:** native UI qualification and provider serialization remain unresolved release requirements. Story 0005 suspension does not waive provider qualification.
5. **OpenCode V1:** future product/release milestone after required safety and qualification gates.
6. **Future Claude Code Adapter:** separate future adapter; no cross-platform implementation is included here.

Provider serialization and native UI qualification remain unresolved release requirements; the roadmap does not imply either has passed.

## Gate 1 owner decision — recorded

The owner approved the objective, candidate `(sessionID, userMessageID)` identity with its uncertainty boundary, bounded volatile decision reuse direction, conservative ambiguity behavior, and roadmap sequence. Gate 2 preparation was authorized, but implementation was not. See the Gate 2 owner review request above: the current source contract does not prove identity and lifecycle conditions sufficient for implementation, so the recommendation is NO-GO pending a new owner decision.

## Gate 2 architectural reconsideration — native admission and message metadata

**Review date:** 2026-12-03
**Authorization:** one focused source and SDK contract review, maximum two engineering hours. No runtime experiments were performed. Story 0005 was not investigated. Implementation remains unauthorized.

### Scope of the original NO-GO

The original Gate 2 NO-GO remains valid for **deriving current-turn identity solely from transcript role/order and applying a one-entry-per-session cached decision without a host-visible turn signal**. It is not evidence that every native integration path fails. The alternative review below reuses those transcript transformation, retry, queue, and lifecycle findings; it does not repeat them.

### Evidence boundary and authority

**Pinned evidence (primary):** OpenCode source previously pinned for this project to `anomalyco/opencode` commit `fc31a485317970bcf6be7b431a9830aaef875731` (OpenCode 2.4.2), the installed `@opencode/plugin` 2.4.0 and `@opencode/client` 2.4.0 declaration files, and current Reasoning Router source.

**Current external documentation (corroborative only):** Context7 resolved `/anomalyco/opencode` but explicitly did not have indexed documentation for version 2.4.2 and served current documentation instead. Its descriptions of prompt-admission hooks, message metadata, and primary context callbacks are not treated as pinned-version proof; where relevant, the pinned source/declarations above are the basis for findings.

### Established findings

1. **Prompt admission provides an exact native identity.** Installed `packages/plugin/dist/promise/session.d.ts` defines `SessionPrompt` with readonly `sessionID` and `messageID`, mutable `prompt`, shared `metadata`, and `delivery`. `packages/client/dist/promise/generated/types.d.ts` defines optional caller-supplied prompt `id`, `metadata`, and `delivery`. In pinned `packages/core/src/session/prompt.ts:34-53`, OpenCode invokes the prompt hook with the session/message IDs and a mutable prompt draft; delivery defaults to `"steer"`. `packages/core/src/session/session.ts:158-189` reconciles an existing ID before preparation, otherwise prepares the prompt, admits it, wakes execution, and returns the admission.
2. **The hook is admission-time, not proof of successful or unique admission.** The hook runs before `admission.admit`; preparation/admission can fail. Existing/reconciled IDs return before invoking the hook. Concurrent new preparations can both reach hooks before the admission race resolves. The inbox admission path reconciles by session, ID, and type, and first successful admission wins. Therefore a prompt-hook observation alone must be treated as a *candidate*, not proof that the message was admitted or is executing. A later context transcript containing the exact ID is positive evidence that the corresponding message was promoted into history.
3. **The primary context transcript retains ordinary text-user message IDs.** Pinned `packages/core/src/session/runner/to-llm-message.ts:277-279` creates user messages with `id: message.id`. `packages/core/src/session/model-request.ts:127-133` carries stored metadata onto the lowered message only when its ID still matches the stored message ID. The installed `SessionRequestMessage` type exposes a message ID and optional read-only metadata, but `SessionContext` itself has no current-message or turn ID.
4. **Runner ordering helps correlate one ordinary admission.** In `packages/core/src/session/runner/llm.ts:197-212`, the runner prepares session context, promotes inbox input, and only then loads history for the `Ready` context; `runStep` sends that loaded history through the primary context request (`:260-287`). Thus a prompt ID absent from the model-request transcript is not yet a delivered transcript message; a newly promoted ID is present before that primary hook. This is stronger than “latest admission is current,” which remains an invalid assumption.
5. **The same user message remains available on ordinary retries and steps.** `runStep` refreshes context for retry attempts (`llm.ts:250-258`, `:344-351`) and makes subsequent primary requests in the step loop (`:220-228`). Those paths re-read history and lower it for the primary hook. The same stored user message ID is retained when it is represented as ordinary text. This supports a source-backed ID correlation on the ordinary runner path, not a universal host promise for transformed history.
6. **Same-session runner work is serialized in the pinned implementation.** `packages/core/src/session/run-coordinator.ts:6-17` specifies one execution per key and a doorbell for work arriving during it. The runner awaits each primary request preparation before proceeding. This materially supports sequential handling of ordinary callbacks in this pinned path. It does not establish that arbitrary plugin code or all future host entry points are globally serialized; different sessions run concurrently, and prompt-admission callbacks can race.
7. **Promotion can create ambiguous batches.** `packages/core/src/session/inbox.ts:575-590` promotes all pending steers in a batch; on an input boundary it can promote a queued item and pending steers. A positive message ID is therefore not sufficient if several candidate admissions become visible together. The adapter would need to detect multiple candidate IDs and preserve, not pick the latest.
8. **Native message metadata is associated with a message, persisted, and kept from the provider.** `prompt.ts:81-90` places hook-returned metadata on the user payload; the inbox persists it, and `packages/core/src/session/projector.ts:1026-1052` writes delivered user payload metadata to the durable message record. `model-request.ts:127-133` exposes that metadata on the corresponding message to hooks; `:337-347` strips message metadata before constructing the provider request. The installed SDK declaration explicitly says request-message metadata is read-only and not sent to the model.
9. **Metadata is not an owned or authenticated namespace.** It is a generic `Record<string, unknown>` shared by the prompt input and hook event; the Client SDK also permits caller-supplied metadata. A key naming convention avoids accidental collisions but does not prove who wrote a value. Other plugins receive the same mutable prompt event, and a later hook could change metadata or prompt content. Consumers must validate schema and cannot treat a namespaced value alone as proof that Reasoning Router generated it.
10. **Metadata can be transformed with history.** The earlier Gate 2 findings remain applicable: compaction can replace or replay transcript windows, and forks project message history. The pinned projector copies ordinary stored message data while remapping message IDs (`projector.ts:224-255`); therefore metadata can be inherited by a fork even though the fork has a different session and message identities. Metadata visibility does not by itself prove active-turn identity.

### Architecture comparison

| Architecture | What the source supports | Supported subset | Unsupported/unsafe subset | Assessment |
|---|---|---|---|---|
| **A. Transcript-only routing** | Existing `session.context` receives a transcript; ordinary text user IDs are preserved, but there is no explicit active-turn field. | Existing one-message fresh-session path only. | Ordinary prior-history conversations cannot be selected safely from role/order alone. Retries and continuations do not add an identity signal. | Original NO-GO stands. Removing the decision cache does not solve the missing association. |
| **B. Prompt admission plus volatile ID registry** | `session.prompt` supplies exact `(sessionID, messageID)` before admission; primary context later carries matching message IDs for ordinary text prompts. Runner promotion precedes history loading. | A bounded, text-only prompt admitted through the native prompt path, whose exact ID is found in the primary transcript, with exactly one newly correlated candidate at the boundary. It can be supported in a session that already has prior conversation history. | Hook observation without later transcript match; admission failure/reconciliation; multiple candidate IDs promoted together; unsupported transformed content; missing IDs; stale/overflowed registry; ambiguous queue/steer or fork/compaction cases. These must preserve. | **Promising minimal path.** Prompt admission improves identity; a volatile registry avoids durable metadata. Prefer context-time classification of the exact matched stored user text, not admission-time classification of a mutable draft. |
| **C. Native prompt metadata** | Hook metadata is stored with the admitted user message, visible read-only in a matching context message, and stripped before provider dispatch. | Carries compact per-message technical information through ordinary history when the message remains represented with the same ID. | Does not identify which of several annotated messages drives a callback; can be caller-supplied/modified by other plugins; can be inherited/transformed by compaction/fork; persists beyond the active turn and plugin lifetime. | Solves **message association**, not **active-turn selection**. Not recommended as the sole authority or initial design; implementation is not authorized. |

#### A. Transcript-only routing

The exact-ID and runner-order findings do not make a transcript-only adapter sufficient: without a record that a message was observed at native prompt admission, the context hook cannot distinguish a real newly admitted user prompt from a synthetic or transformed user-role entry, nor know which historical user message it should classify. The existing narrow fresh-session rule remains the only approved transcript-only subset. Context-independent classification alone does not cure that identity gap.

#### B. Prompt admission and volatile registry

**Supported interpretation:** registration in `session.prompt` can establish that a specific `(sessionID, messageID)` was observed as a human prompt candidate. It should store only bounded technical identity/state, not prompt text, a fingerprint, or transcript content. At `session.context`, the adapter must find that exact ID in the ordinary text-user messages. Absence means not yet promoted, failed admission, transformed-away, or otherwise unavailable: preserve. More than one newly correlated candidate in the relevant boundary is ambiguous: preserve. Do not select by “latest prompt admitted.”

For the smallest feature subset, classification can remain in `session.context`: classify only the exact correlated current user message's own text, not prior history, assistant/tool output, system text, or attachments. This avoids classifying a mutable pre-admission draft that a later plugin could change. Since the same stored message text and ID are re-read on ordinary retries/tool steps, deterministic current-message-only classification can be repeated without caching the decision. Exact provider/model/version and current AUTO mode are reevaluated at each callback. The registry is an identity/candidate registry, not a raw-prompt store or decision cache.

This supports ordinary self-contained user requests in an existing conversation without requiring complete context-dependent decision reuse. It does **not** make pronoun/reference-dependent follow-ups classifiable: with no prior context, uncertain/incomplete classification must preserve. Adding bounded prior context can change the classifier input between callbacks; stable per-turn behavior for that expanded case requires an explicit snapshot/decision reuse design or another approved mechanism.

The registry must distinguish a pending candidate from the active matched ID. A candidate is not active merely because `session.prompt` ran; it becomes eligible only when its exact ID appears in a primary transcript after promotion. While a new prompt remains pending, the prior active ID may remain the only eligible one. If several pending IDs appear together, clear/disable the ambiguous candidate set and preserve. Bound candidates and sessions; on overflow, admission/setup errors, missing IDs, or state uncertainty, fail open. MANUAL must bypass classification and candidate creation, and MANUAL transitions must clear candidate/active state; `session.deleted` and plugin disposal clear it as well. A prompt that fails before admission may leave a stale ID until bounded cleanup/capacity handling; stale IDs never authorize routing unless the same exact ID appears in the transcript.

**Admission-time classification assessment:** it is mechanically possible to classify `event.prompt.text` and store a compact result against its message ID. However, the prompt is a mutable draft, admission can fail or reconcile to an existing message, model/provider resolution has not occurred, and another prompt hook may modify the draft after this plugin runs. Consequently, admission-time classification is not established as classification of the final admitted text. It also cannot apply the exact route guard there. The recommended minimal path uses prompt admission for identity only and performs classification plus route eligibility in context.

#### C. Native message metadata

Metadata offers a useful native per-message channel: a compact version/outcome can travel with the admitted message, context hooks can read it when the exact underlying message survives lowering, and the provider does not receive it. It does not identify which stored message is the active input to the current callback; the whole available transcript may contain multiple such records.

Metadata also changes the privacy and lifecycle boundary. Values are durably stored with the message and may be visible to plugins/client surfaces that expose stored messages. Namespacing is cooperative, not access control: clients can submit metadata, other plugins share the hook event, and later hooks may change it. MANUAL cannot safely rely on “no metadata exists” unless it can reject untrusted preexisting values without violating the approved MANUAL no-write behavior. Forking can copy metadata while changing IDs; compaction may omit or replay the associated message. A metadata-only outcome therefore risks stale or spoofed routing and is not sufficient. A volatile registry could authorize metadata, but then the registry—not metadata alone—provides trust and current-candidate control. No metadata persistence is authorized for implementation.

### Scenario feasibility

| Scenario | Source-based result for the minimal B subset |
|---|---|
| Ordinary new text prompt in an existing conversation | **Conditionally feasible.** Prompt hook gives session/message identity; runner promotes before loading primary history; matching text-user ID is available. Require a unique exact candidate match. |
| Ordinary follow-up whose intent is clear from its own text | **Conditionally feasible.** Classify the associated current message only; no prior transcript context is needed. Ambiguous classifier outcomes preserve. |
| Context-dependent follow-up (for example, “do that”) | **Not supported by the no-cache minimal subset.** Relevant prior context would be required; context can evolve across steps. A bounded context snapshot and reuse mechanism needs separate design/approval. |
| Ordinary retry | **Source-supported for the pinned runner path.** The same user message remains in refreshed history. Re-running the deterministic classifier against only that message avoids decision-cache requirements. |
| Ordinary tool/Code Mode continuation | **Source-supported for the pinned runner path, conditionally.** Continuation issues another primary request with session history; the associated user message remains the identity anchor. Assistant/tool additions are ignored by current-message-only classification. Compaction or missing/mismatched IDs fail open. |
| One queued or steered candidate | **Conditionally feasible when exact candidate ID appears in the post-promotion primary transcript.** Do not infer activity from admission or the `delivery` field alone. |
| Several queued/steered candidates promoted together | **Unsupported for this subset.** Pinned inbox code can promote multiple steers (and a queued input plus steers); candidate multiplicity is ambiguous, so preserve. |
| Compaction/native replay, fork/subagent, transformed or missing message | **Unsupported unless the same exact candidate ID and ordinary text message are positively present and unambiguous.** Otherwise preserve. |
| Cross-session concurrent prompts | **Supported only with session-scoped keys.** Never share candidate IDs/state across sessions. |
| Auxiliary title/compaction/generate work | **Excluded.** Keep registering only `session.context`; do not add auxiliary hook domains. |

These are pinned-source contract interpretations, not runtime-qualification results. The promise that one ordinary run follows this path is source-backed for the pinned runner; behavior in other OpenCode versions or future execution paths remains unknown.

### Smallest viable proposal (not implementation authorization)

**Recommended candidate:** Architecture B, narrowed to prompt-ID correlation with context-time, current-message-only classification:

- Register `session.prompt` only to observe candidate session/message IDs while the session is explicitly AUTO; do not retain prompt text or metadata.
- In the existing `session.context` hook, apply only when the exact candidate user-message ID is present once in an ordinary text-user message and the candidate state is unambiguous. Reevaluate MANUAL and exact provider/model/version guards on every callback.
- Classify only that message's text with the unchanged classifier/mapping. Do not use prior conversation context in this increment. Repeating deterministic classification over the same stored message supports ordinary retries and tool/Code Mode steps without caching a decision.
- Keep bounded active/pending candidate state per AUTO session; reject/clear on ambiguity or capacity. Never evict another session. Clear on MANUAL, session deletion, plugin disposal/reload; stale failed-admission IDs cannot authorize anything without a matching context message.
- Preserve exact options on every unsupported/error path. No `session.prompt.metadata` writes, database, new dependency, classifier/mapping/guard changes, auxiliary hook registration, or provider call.
- Scope explicitly excludes routing context-dependent follow-ups, multiple-candidate promotions, and compaction/fork cases unless later owner-approved evidence supports them.

**Boundary:** this is a source-backed design candidate only. It changes the previously proposed adapter lifecycle enough to require owner approval of the revised Story scope before implementation. Admission-time classification with stored decision results, prior-context classification/reuse, or metadata persistence would each require additional approval and distinct validation.

### Effort, blockers, and reconsideration conditions

**Estimated effort:** approximately **1–2 engineering days** for the narrow registry, context extraction, sequence tests, and review. This excludes runtime qualification. Adding bounded relevant context plus stable snapshot/reuse is a separate **1–2 day** increment and is not included in the estimate or authorization.

**Remaining blockers/unknowns:**

- No runtime test establishes that the complete plugin callback order and context transcript behave exactly as the pinned source analysis predicts.
- Prompt admission is pre-admission; failed and duplicate admissions require fail-open handling and bounded stale-candidate capacity.
- Several pending prompts can be promoted together; the minimal subset must detect ambiguity without guessing.
- Current-message-only classification cannot resolve context-dependent follow-ups.
- Source support is pinned to OpenCode 2.4.2/SDK 2.4.0, not a general future-version guarantee.
- Metadata's persistence, mutability, and caller/plugin visibility make it unsuitable as the sole trust or currentness signal.

Reconsider or expand the scope only if an owner-approved decision accepts the narrow support boundary, or if later source evidence establishes a typed current-message/turn signal, reliable admission-to-context correlation for the additional shapes, and safe ordering/lifecycle semantics. In particular:

1. **For narrow ordinary routing:** approve Architecture B, text-only current-message classification without prior context, and explicit fail-open behavior for multiple candidates and transformed histories.
2. **For context-dependent follow-ups:** separately approve bounded prior-context selection and a stable decision/snapshot strategy; do not infer that deterministic classification over a changing transcript is stable.
3. **For admission-time outcomes or metadata:** separately resolve final-prompt mutation/order, admission failure/deduplication, metadata provenance and MANUAL behavior, and persistence/fork/compaction handling before implementation.
4. **For queue/steer/concurrency expansion:** establish a positive contract for which candidate(s) are active in a primary request; source shows batching, so “latest admitted” is insufficient.

### Final reconsideration recommendation (historical, before owner approval)

**CONDITIONAL GO for a narrowly scoped Architecture B design; NO implementation authorization.** Ordinary new, self-contained text prompts in an existing conversation appear source-supportable independently of complete prior-context decision reuse: admission supplies a stable message identity, the pinned runner promotes before loading primary history, and the context message retains that identity. The bounded current-message-only approach can reclassify the same text deterministically across ordinary retries and tool/Code Mode steps. It cannot safely claim context-dependent follow-ups or ambiguous multi-prompt batches.

The original transcript-only NO-GO remains accepted. Architecture C alone does not solve active-turn selection and introduces durable metadata concerns. Before implementation, the owner must explicitly approve the revised Architecture B scope and its unsupported cases. Story 0005 remains suspended. No code, metadata persistence, runtime experiment, provider request, dependency, qualification infrastructure, commit, or push was performed for this reconsideration.
