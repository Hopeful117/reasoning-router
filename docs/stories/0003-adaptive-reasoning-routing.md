# Story 0003 — Adaptive Reasoning Routing

**Status:** ACCEPTED WITH DOCUMENTED LIMITATIONS — Gate 1 APPROVED; Gate 2 APPROVED; implementation COMPLETED; runtime validation COMPLETED WITH LIMITED EVIDENCE; targeted corrective investigation COMPLETED; final owner acceptance ACCEPTED WITH DOCUMENTED LIMITATIONS; GitHub integration AUTHORIZED
**Depends on:** Story 0001 — PARTIAL PASS — ACCEPTED; Story 0002 — ACCEPTED WITH DOCUMENTED LIMITATIONS

## Objective

Connect the deterministic, provider-independent classification result from Story 0002 to the native OpenCode request-scoped reasoning override mechanism established by Story 0001. For eligible requests, translate a supported classification into an effort supported by the selected provider/model and apply it without changing provider or model identity. Fail open: uncertain, unsupported, invalid, unavailable, or failed routing preserves the original selected effort.

Gate 1 and Gate 2 are APPROVED, and implementation is complete. The owner authorizes the controlled owner-led runtime validation and temporary activation of the prepared diagnostic wrapper. Only the owner sends the defined provider requests; autonomous provider requests by the implementing agent are NOT AUTHORIZED. Permanent plugin installation remains NOT AUTHORIZED. Final Story acceptance remains pending.

## Capability evidence and mapping

The current repository identifies the owner's verified route as OpenAI-direct `openai / gpt-6-luna`. Story 0001 observed native `session.context` hook entry and request-option mutation on that route. For this investigation, the installed versions were verified as OpenCode `2.4.2`, `@opencode/plugin` `2.4.0`, and `@opencode/ai` `2.4.0`. Pinned OpenCode host source was inspected at commit `fc31a485317970bcf6be7b431a9830aaef875731`.

The approved capability source is `packages/core/src/models-dev/snapshot.txt` in the pinned host model catalog at `anomalyco/opencode` commit `fc31a485317970bcf6be7b431a9830aaef875731`, specifically its exact `openai / gpt-6-luna` chat entry. It declares reasoning support for `none`, `low`, `medium`, `high`, `xhigh`, and `max`. The inspected host/SDK versions are OpenCode `2.4.2`, `@opencode/plugin` `2.4.0`, and `@opencode/ai` `2.4.0`. Source-supported request-path evidence is in `packages/ai/src/protocols/openai-responses.ts`; the installed SDK contract is `@opencode/plugin` `2.4.0`'s `dist/promise/session.d.ts` (`SessionContext`/`SessionRequestMessage`).

The owner accepts this catalog declaration as sufficient source-level evidence to implement this exact initial route. Evidence boundaries remain distinct: catalog-declared capability and source-supported request path support implementation and eligibility for later controlled validation; they do not establish runtime hook mutation for adaptive routing, captured outgoing serialization, provider acceptance, or actual reasoning behavior. Do not generalize to aliases, other routes/endpoints/providers, or host versions.

| Classification | Candidate effort | Evidence status |
|---|---|---|
| `TRIVIAL` | `none` | Enabled in source for exact route; catalog-declared; runtime/provider behavior unverified |
| `SIMPLE` | `low` | Enabled in source for exact route; catalog-declared; runtime/provider behavior unverified |
| `STANDARD` | `medium` | Enabled in source for exact route; catalog-declared; runtime/provider behavior unverified |
| `COMPLEX` | `high` | Enabled in source for exact route; catalog-declared; runtime/provider behavior unverified |
| `ADVANCED` | `xhigh` | Enabled in source for exact route; catalog-declared; runtime/provider behavior unverified |
| `EXPERT` | `max` | Enabled in source for exact route; catalog-declared; runtime/provider behavior unverified |

Continue to distinguish (1) catalog declaration, (2) source-supported request path, (3) runtime hook mutation, (4) outgoing serialization, (5) provider acceptance, and (6) actual reasoning behavior. No runtime/provider claim is made by this implementation.

## Proposed functional scope

- Add an explicit capability-backed mapping for the exact provider/model/version evidence above; unknown/unsupported capabilities preserve original options.
- Initially consider only the exact owner-verified `openai / gpt-6-luna` route. Keep provider and model IDs unchanged.
- Connect eligible primary model requests to the classifier and Story 0001's request-scoped native override hook.
- Apply an override only when input is valid, classification is `classified`, the selected route is supported, and an approved capability mapping exists.
- Preserve the exact original effort when classification is uncertain, input/capability/mapping is unsupported or unavailable, or any routing operation fails.
- Add no LLM inference, network dependency, persistent prompt storage, provider switch, or global configuration mutation.
- Use the approved conservative no-cache eligibility rules below. Per-turn reuse is deferred and is not a blocking acceptance criterion.

## Component responsibilities

- **Core classifier (`src/core/`):** remains provider-independent and supplies the Story 0002 result. It does not learn provider capabilities or mutate OpenCode request options.
- **Capability/mapping policy:** owns the exact reviewed route evidence and level-to-effort translation. Unknown or unsupported capability means no mapping.
- **OpenCode adapter (`src/adapters/opencode/`):** extracts only eligible user-originated request facts, invokes routing, and mutates only the request-scoped reasoning effort. It preserves model/provider identity and catches failures to fail open.
- **Lifecycle boundary:** no cache or hook-to-hook transfer. Ambiguous turns, assistant/tool continuations, and auxiliary callbacks preserve original options.

## User-turn lifecycle proposal and blocker

The approved design defers per-turn reuse and has no cache, persistent annotation, prompt-derived identifier, or hook-to-hook transfer. Pinned host source assigns each admitted user message a stable ID; SDK `SessionContext` exposes message IDs but no top-level current `messageID` or request `kind`. The adapter's eligible shape is a primary `session.context` preparation containing exactly one message, which must be a user message with a nonempty ID and nonempty text-only content. It does not infer that the latest message in a multi-message transcript is current. Any extra message, absent ID, non-user role, non-text content, or malformed field makes the callback ineligible. However, the inspected source does not establish that an existing-conversation follow-up can never be represented by a one-message array (for example, across history/compaction paths); reliably excluding all follow-ups is therefore unproven. Source shows subsequent Code Mode/tool work can lead to another primary request with a fuller transcript; that continuation will preserve effort when it is multi-message. Initial and later calls in one turn may therefore receive different efforts; consistency is not claimed.

Implemented eligibility boundary:

1. Only the primary `session.context` hook is registered. The hook source path represents primary model request preparation; no compaction/title/generate hook is registered.
2. Eligible only when `messages` contains exactly one message, role is `user`, its ID is a nonempty string, and content consists solely of valid text parts. Empty, malformed, multimodal, duplicate/ambiguous, assistant/tool, or multi-message transcripts are ineligible.
3. No assumption based on “latest transcript message”; one-message-only is required. Do not classify assistant/tool output or continuation content.
4. Do not cache; do not write prompt metadata; no session key or lifecycle infrastructure.

Persistent prompt/message routing metadata is not authorized. No session-only cache key is acceptable.

## Privacy and safety constraints

- Do not send requests to another model or external classification service.
- Do not persist raw prompts, full transcripts, prompt-derived identifiers, or routing metadata. No cache is implemented.
- Do not log prompts, tool output, credentials, headers, or private file contents.
- Do not change permissions, tools, prompts, governance, provider/model identity, or global OpenCode configuration.
- Preserve all request options exactly on every uncertain, unsupported, invalid, ineligible, exceptional, or unproven path, including leaving absent effort absent.
- No hidden fallback to a lower effort; fail-open means leave the original request unchanged.

## Proposed acceptance criteria

1. A documented capability record ties every enabled mapping value to exact provider, model, host/SDK version, and evidence boundary; no generalization is made.
2. The six classifier levels remain provider-independent. The exact route mapping is explicit and deterministic.
3. For each eligible classified level with verified support, only request-scoped effort changes; provider and model identity and all unrelated request options remain unchanged. Preserve original options exactly, including an absent effort (do not materialize a default).
4. `uncertain`, malformed/invalid input, unsupported model/provider, missing/stale capability evidence, unmapped levels, ineligible callbacks, and thrown routing errors preserve original options exactly.
5. No additional model inference, network access, persistent prompt storage, or global configuration mutation is introduced.
6. No per-turn reuse/cache is required. Assistant/tool output is never reclassified as new user intent; only the exactly-one-user-message primary request is eligible.
7. The implementation does not guess based on session ID, transcript recency, or ambiguous metadata. Initial and subsequent Code Mode calls can receive different efforts.
8. Tests cover every mapping, fail-open paths, exact options (including absent effort), route identity, eligible and ambiguous callbacks, bounded extraction, assistant/tool exclusion, and conservative continuation handling.
9. Focused integration tests exercise the real hook contract with deterministic fixtures and no paid inference. Runtime validation is separately approved and distinguishes hook mutation, serialized request, provider acceptance, and observed behavior.
10. Documentation and reports distinguish synthetic/test evidence, source/type evidence, runtime evidence, serialized request evidence, and provider acceptance. No calibration or benefit claim is made without separate evidence.

## Validation strategy

- **Unit:** capability lookup and mapping table; exact preservation on uncertain/unsupported/error paths; effort-only mutation; deterministic classification-to-policy behavior.
- **Lifecycle unit/integration:** source-supported one-message primary eligibility and preservation for multi-message, assistant/tool, auxiliary, Code Mode/ambiguous continuation callbacks. No cache lifecycle tests apply.
- **Adapter integration:** register and invoke the native `session.context` hook with controlled inputs; verify selected model/provider and request options.
- **Runtime:** preparation, temporary activation, and the defined owner-led requests are now authorized; autonomous requests remain unauthorized. Follow the current run status below.
- **Regression:** run Story 0001 adapter tests and all Story 0002 classifier tests unchanged, plus `npm test`, `npm run typecheck`, `npm run build`, and `git diff --check`.

## Known risks and limitations

- The six mappings are source-enabled for the exact route based on catalog declaration; adaptive runtime mutation, outgoing serialization, provider acceptance, and actual reasoning behavior have not been demonstrated.
- Story 0001 proved hook execution and option mutation only; serialization, provider acceptance, actual reasoning behavior, and complete Code Mode compatibility remain outstanding.
- `session.context` lacks top-level turn identity and request kind. The exactly-one-user-message restriction is structural but does not prove that an existing-conversation follow-up can never have that shape. Later multi-message Code Mode continuations preserve effort; per-turn consistency is not established.
- Compaction, concurrency/queued input, forks/subagents, auxiliary requests, retries, and lifecycle cleanup may make reuse unsafe or disproportionate.
- Story 0002 remains a compact heuristic with uncalibrated confidence; routing correctness and real-world classification quality are not established.
- A fail-open path can preserve an effort even when adaptive routing is unavailable; this is intentional safety behavior, not routing success.

## Non-goals

- Production `AUTO`/`MANUAL` controls, GUI/TUI, additional providers/models, telemetry, persistent routing history, prompt rewriting, adaptive escalation, and general classifier calibration.
- Any change to provider/model selection, permissions, tool execution, governance, or global OpenCode configuration.
- Plugin installation/activation and active OpenCode configuration changes remain unauthorized.

## Gate decisions and Gate 2 package

### Gate 1 — APPROVED

- The bounded scope and exact initial route `openai / gpt-6-luna` are approved.
- Mapping is approved: `TRIVIAL→none`, `SIMPLE→low`, `STANDARD→medium`, `COMPLEX→high`, `ADVANCED→xhigh`, `EXPERT→max`.
- The owner accepts the pinned model catalog as sufficient source-level capability evidence for implementation on the exact route/version only.
- Per-turn reuse is an objective, not a hard prerequisite. If identity/lifecycle cannot be established, route only callbacks provably eligible for the current user turn; preserve effort otherwise.
- Privacy constraints stand: no prompt persistence, raw prompt logging, or persistent routing metadata.
- Runtime/provider experiments are not authorized. AUTO/MANUAL controls, UI, other providers/models, telemetry, calibration, dynamic escalation, additional inference, persistent caches/metadata, and classifier changes remain out of scope.

### Gate 2 — APPROVED; implementation AUTHORIZED

The owner approved the capability evidence, mapping, and conservative no-cache design, and authorized production implementation within this Story. Runtime experiment execution remains gated; later owner approval authorizes preparation only. The exact package/source and evidence boundaries are documented above.

Lifecycle finding: `session.context` has message IDs but no top-level current-turn ID or request kind. Therefore no reuse is implemented; only an exactly-one-user-message primary callback is eligible. Continuations and ambiguous callbacks preserve effort.

Implementation and source-supported synthetic validation are in scope. Fixtures are not runtime observations. Runtime validation, when later authorized, must report hook execution, classification, mapping, mutation, serialization, provider acceptance, and behavior independently.

Limitations: Context7 returned “Monthly quota exceeded”; DevLog project resolution was unavailable in the preparation context, so current repository and pinned source/package evidence were used. No end-to-end provider acceptance or actual reasoning behavior has been tested.

### Owner implementation review and runtime decisions

The following decision log preserves the owner approvals and experiment authorization as recorded at the time. The current disposition is the accepted status at the top of this Story and the final owner acceptance below.

- Implementation: **COMPLETED**.
- Owner implementation review: **APPROVED**.
- Final Story acceptance: **PENDING**.
- Runtime validation: **AUTHORIZED**.
- Temporary plugin activation: **AUTHORIZED**.
- Owner-led provider requests for the defined experiment: **AUTHORIZED**.
- Autonomous provider requests by the implementing agent: **NOT AUTHORIZED**.
- Permanent plugin installation: **NOT AUTHORIZED**.
- Final Story acceptance: **PENDING**.
- Runtime validation: **COMPLETED WITH LIMITED EVIDENCE**.
- Targeted corrective investigation: **COMPLETED**.
- Production code changes: **NOT YET AUTHORIZED**.
- Additional runtime experiments: **NOT AUTHORIZED**.
- Preserve the approved exact-route and no-cache behavior. No lifecycle redesign, multi-message eligibility, or runtime qualification infrastructure is in scope.
- Final owner acceptance: **ACCEPTED WITH DOCUMENTED LIMITATIONS** for closure of this technical increment, not as final OpenCode V1 acceptance.
- GitHub integration: **AUTHORIZED**.

## Implementation completion and controlled runtime preparation

### Implemented behavior and validation

- `src/core/routing-policy.ts` provides the exact route/version capability record, deterministic six-level table, and discriminated `override`/`preserve` decision with finite reason codes.
- `src/adapters/opencode/reasoning-override.ts` replaces the Story 0001 fixed-high override. It registers only `session.context`, checks the host runtime version, extracts only a sole identified text-only user message, runs the existing classifier, and mutates only `reasoningEffort` for an authorized non-no-op override.
- All other routes, versions, classifications, invalid/oversized inputs, unknown efforts, unidentified or multi-message turns, assistant/tool continuations, and exceptions preserve options. An absent effort remains absent on preservation paths. No cache, persistence, telemetry, or prompt logging is introduced.
- Deterministic tests cover all six levels, uncertainty, exact route/version, no-op, up/down changes, unsupported capability/effort, malformed and oversized requests, eligibility boundaries, option/model preservation, hook registration, and fail-open behavior. Story 0002 classifier regression tests remain unchanged.
- Local synthetic demonstration: `TRIVIAL` (`max→none`), `SIMPLE` (`max→low`), `STANDARD` (`max→medium`), `COMPLEX` (`max→high`), `ADVANCED` (`max→xhigh`), `EXPERT` (`low→max`), and `uncertain` (`max→max`, `PRESERVE_UNCERTAIN`). These demonstrate local classifier/policy behavior only.
- Validation: `npm test`, `npm run typecheck`, `npm run build`, and `git diff --check` passed.

### Focused implementation preflight

- All six mappings in `src/core/routing-policy.ts` match the pinned catalog declaration for exact `openai / gpt-6-luna`, host `2.4.2`, and plugin SDK `2.4.0`; the host-version and provider/model guards remain enforced.
- The fixed `high` PoC fallback is removed. Preservation decisions do not write request options, including for uncertain and ineligible requests; no unrelated options are mutated.
- Pinned host source at commit `fc31a485317970bcf6be7b431a9830aaef875731` confirms primary request preparation passes identified user messages into `session.context`; the adapter still requires exactly one identified text-only user message. Story 0002 documents the source boundary. No latest-message inference is used.
- No persistent storage, telemetry, cache, or prompt logging was introduced. The optional runtime-preparation wrapper is outside the repository.

### Confirmed local classifier outputs

These were checked against the existing `classify` implementation; no provider request or runtime hook was involved:

| Case | Prompt | Local result |
|---|---|---|
| A | Owner-designated standalone factual request (raw prompt intentionally omitted) | `classified / SIMPLE` |
| B | Owner-designated multi-boundary debugging request (raw prompt intentionally omitted) | `classified / ADVANCED` |
| C | Owner-designated context-dependent follow-up (raw prompt intentionally omitted) | `uncertain / CONTEXT_REQUIRED` |

For Case C, the single message is structurally eligible but has no prior context; the routing decision should preserve the original effort with `PRESERVE_UNCERTAIN`.

### Temporary local diagnostics — activated for authorized experiment; now removed

A local wrapper staged outside the repository delegates setup to the actual production plugin and wraps its registered `session.context` callback. It records only setup/registration/disposal, hook entry, route/version match booleans, eligibility, classification/status/level, allowlisted original/mapped/resulting efforts, decision/reason, and whether mutation was observed. It omits prompts, transcript content, message/session IDs, tool output, bodies, credentials, headers, private files, and raw exception messages. Individual records are capped at 2 KiB, the file at 64 KiB/250 records, directory mode is `0700`, file mode is `0600`, and every diagnostic operation is best-effort and catches write failures.

A synthetic smoke check confirmed the wrapper delegates the production callback, records sanitized decisions, and still routes when the diagnostics sink is made unwritable. This is not a Desktop/runtime observation. During the authorized Desktop run, the wrapper recorded 216 bounded records (52,144 bytes, within the 64 KiB/250-record limits) with mode `0600`. Only aggregated, sanitized findings are retained in this Story; no raw diagnostic record is retained.

### Temporary activation, coexistence, rollback, and disposal — COMPLETED

Pinned host source `packages/core/src/config/plugin/source.ts` and `packages/plugin/src/host.ts` at commit `fc31a485317970bcf6be7b431a9830aaef875731` establish the local loading mechanism: a configured absolute **directory** in the top-level `plugins` array is resolved as a local package; without package exports, its root `index.ts` is the server entrypoint. `Host.resolve` returned the prepared wrapper's root `index.ts` as `server`. A single-file config entry is rejected.

The owner's active Desktop profile contained the existing versioned DevLog Companion entry. Its package exports resolve GUI and TUI parts and no server entrypoint, so static evidence showed no competing `session.context` hook. Preserve the Companion entry and all other configuration. No profile-specific path is retained in this public Story.

For this authorized run:

1. Verify the temporary wrapper directory and `index.ts`; confirm no diagnostic output exists. Back up only the active Desktop profile to a unique owner-controlled backup before editing.
2. Add only the exact temporary plugin **directory** as a second entry in the existing top-level `plugins` array, after the DevLog Companion entry. Inspect the JSONC diff; do not alter other entries or configuration.
3. Start/reload Desktop only with owner authorization. Before any inference, require `plugin_setup`, `plugin_setup_complete`, and successful `hook_registration` records. If absent, stop before provider requests.
4. For rollback, remove only the exact temporary directory entry (or restore the backup only if no unrelated changes occurred), verify the Companion entry and all unrelated settings remain unchanged, and use only an owner-authorized normal shutdown/reload to unload it. `plugin_disposal` is recorded by the wrapper cleanup; absence means disposal is NOT CONFIRMED.
5. Retain the configuration backup and bounded diagnostic output for owner review. After review, remove only the exact temporary `events.jsonl`, `index.ts`, and `diagnostics.ts`, then remove the now-empty temporary directory.

**Activation and rollback evidence:** the owner profile was changed only to append the prepared directory after DevLog Companion, then the owner performed a Desktop reload. Seven setup records reported host `2.4.2`; all seven had successful `context` registration and setup completion. The wrapper observed 94 hook entries/decisions. Ninety were `INELIGIBLE_MESSAGE_COUNT` and preserved absent effort without mutation. Three decisions were eligible and classified (`SIMPLE` twice, `ADVANCED` once); one eligible request was uncertain. All matched provider/model/host. The diagnostic wrapper had no request/session identifiers, so callbacks cannot be attributed exactly to prompts or cases. The owner-controlled configuration backup remains outside the repository; no raw diagnostic records or diagnostic files are retained here.

The exact temporary entry was removed. The active config compares byte-for-byte with the preserved backup, and the existing Companion entry/order remains intact. Seven `plugin_disposal` records are present, including four recorded after rollback; disposal is **CONFIRMED**. The dedicated wrapper directory and bounded diagnostic output were then removed. The backup is intentionally preserved. Permanent installation did not occur.

For Case A, after the owner indicated the manually sent prompt completed, 10 new records contained 5 hook entries/decisions. Four were ineligible multi-message callbacks and preserved absent hook effort. One eligible callback classified `SIMPLE`, mapped to `low`, and reported `override / OVERRIDE_MAPPED_LEVEL`, with resulting hook option `low`. Its original hook `reasoningEffort` was absent. Pinned source shows this hook boundary precedes downstream provider-option resolution, so absence is not evidence of a failed Desktop-effort precondition. The callback is consistent with Case A by timing but cannot be exactly attributed. Mark the observed hook mutation **PARTIAL / UNATTRIBUTED**; effective outgoing effort, provider acceptance, and actual reasoning behavior are **NOT EVALUATED**.

For Case B, 54 new records contained 27 hook entries/decisions. Twenty-six were ineligible multi-message callbacks; one eligible callback classified `ADVANCED`, mapped to `xhigh`, and reported `override / OVERRIDE_MAPPED_LEVEL`, resulting in hook option `xhigh`. Its original hook `reasoningEffort` was absent, which does not establish the effective provider effort before the hook. This is consistent with Case B by timing but cannot be exactly attributed. Mark the observed hook mutation **PARTIAL / UNATTRIBUTED**. Effective outgoing effort, provider acceptance, and actual reasoning behavior remain **NOT EVALUATED**. The extra callbacks remain unattributed and are not assigned to Case B.

For Case C, 26 new records contained 13 hook entries/decisions. Twelve were ineligible multi-message callbacks. One eligible callback reported `uncertain`, `preserve / PRESERVE_UNCERTAIN`, and absent hook effort before and after, with no hook-option mutation. This is consistent with Case C by timing but cannot be exactly attributed. The preflight classifier check returned `CONTEXT_REQUIRED`, but the runtime diagnostic records only the uncertain status, not its subreason; runtime `CONTEXT_REQUIRED` is **NOT EVALUATED**. Effective provider effort, serialization, provider acceptance, and actual reasoning behavior are **NOT EVALUATED**.

For Case D, 22 records arrived after the owner reported sending the designated existing-conversation follow-up: ten ineligible multi-message callbacks and one eligible `SIMPLE → low` override (all before/after hook efforts absent). With no identifiers, the eligible callback cannot be attributed to the follow-up. Even if attributed, the source/runtime evidence does not establish whether that follow-up was supplied as a one-message or multi-message array. Case D is **NOT EVALUATED**, and reliable exclusion of subsequent ordinary conversation turns is unproven. No implementation change is authorized. Code Mode cannot be distinguished in these sanitized records and is **NOT EVALUATED**.

### Corrective source investigation — hook option semantics and Case D

Pinned source at `fc31a485317970bcf6be7b431a9830aaef875731` clarifies that the runtime's absent `reasoningEffort` at `session.context` is not evidence that the owner's Desktop selection was ignored or that a precondition failed. In `packages/core/src/session/model-request.ts` (lines 290–305), primary hook options are initialized with `maxTokens`; `session.context` is shaped before those options are divided into generation fields and provider options (lines 316–351) and passed to `ai.request`. Thus the hook observes/mutates request-scoped hook options, not necessarily the eventual effective provider options. The experiment's expected `medium→low/xhigh` transition and unchanged-`medium` preservation were not observable at this hook boundary; describe them as **NOT EVALUATED**, not as a failed precondition.

The downstream option path is model/provider-specific. `packages/ai/src/providers/openai-options.ts` lines 40–56 only adds the `"medium"` default for model IDs matching `gpt-5` (excluding chat/pro); that is not evidence of a default for `gpt-6-luna`. `withOpenAIOptions` merges provider defaults with model `providerOptions` (lines 58–65), while `packages/ai/src/protocols/open-responses.ts` lines 839–865 serializes resolved options, including `reasoning.effort` when present. The pinned `gpt-6-luna` catalog entry declares its supported effort values but does not establish which effort this run's effective request would use. Variant/model options and the complete selected route's effective option merge were not established in this investigation. Therefore do not infer either that the request had no effort or that it had `medium`; outgoing serialization and provider acceptance remain **NOT EVALUATED**.

The source reviewed here does not justify the blanket lifecycle statement that an exactly-one-user-message callback can occur only for a conversation's first user request. The hook receives the message array supplied by primary request preparation, and the adapter's exact-one-message guard remains a valid structural boundary; however, this investigation did not prove that every existing-conversation follow-up must arrive as a multi-message array under all history/compaction paths. Nor can the unattributed eligible runtime callback be assigned to Case D. Case D's runtime outcome remains **NOT EVALUATED**; the general claim that ordinary follow-ups are reliably excluded is **UNPROVEN**. No eligibility broadening or implementation change is authorized.

### Owner-led experiment — COMPLETED WITH LIMITATIONS

The owner manually sent each prompt in the requested session arrangement. Desktop route/effort selections were confirmed by the owner. The hook's `reasoningEffort` was absent for every observed decision; pinned host source shows this hook boundary precedes downstream provider-option resolution, so this absence does not validate or invalidate the selected effective effort.

Target the `openai / gpt-6-luna` route on host `2.4.2`, with the owner selecting initial effort `medium` in Desktop:

1. **Case A:** Owner-designated standalone factual request; expected `SIMPLE`, mapped hook option `low`. Raw prompt omitted from this public record.
2. **Case B:** Owner-designated multi-boundary debugging request; expected `ADVANCED`, mapped hook option `xhigh`. Raw prompt omitted from this public record.
3. **Case C:** Owner-designated context-dependent follow-up; expected `uncertain / CONTEXT_REQUIRED`, no hook-option mutation. Effective provider effort is not established by this hook observation. Raw prompt omitted from this public record.
4. **Case D:** In an existing conversation, send one follow-up. If the hook transcript contains multiple messages, expect `INELIGIBLE_MESSAGE_COUNT` and unchanged effort. This characterizes the known limitation; it is not a reason to broaden eligibility.
5. **Optional Code Mode:** If continuations occur naturally, inspect their sanitized decisions only; do not trigger tools solely for diagnostics and do not claim per-turn consistency.

The evidence record must distinguish setup/registration, native hook execution, eligibility, classification, mapping/decision, mutation, outgoing serialization, provider acceptance, and actual reasoning behavior. The prepared diagnostics cover only setup through mutation. Do not intercept TLS or inspect credentials/bodies. If outgoing serialization cannot be observed safely in the normal Desktop workflow, report it as **NOT EVALUATED**. A successful UI response does not prove provider acceptance or honored reasoning behavior.

### Runtime evidence assessment

| Evidence stage | Assessment | Evidence / limitation |
|---|---|---|
| Plugin setup and native `session.context` registration | **PASS** | 7 setup/completion records and 7 successful registrations; host `2.4.2`. |
| Native hook execution | **PASS** | 94 hook entries and corresponding decisions; all observed entries matched the target provider/model/host. Exact callback-to-prompt attribution is unavailable. |
| Request eligibility | **PARTIAL** | 90 ineligible multi-message decisions and 4 eligible decisions. Per-case attribution is unavailable; Case D is inconclusive and reliable follow-up exclusion is unproven. |
| Classification and mapping | **PARTIAL** | Observed two `SIMPLE → low`, one `ADVANCED → xhigh`, and one uncertain/preserve decisions. Consistent with A–C by timing, but not exact attribution. |
| Adaptive request-option mutation/preservation | **PASS, limited** | Three overrides (two to `low`, one to `xhigh`) and one uncertain preservation were observed at the hook boundary. `reasoningEffort` was absent in each hook record; that does not establish the eventual effective provider option. |
| Outgoing request serialization | **NOT EVALUATED** | No safe serialization observation was available. |
| Provider acceptance per case | **NOT EVALUATED** | Owner reported UI completion, but the sanitized callback records cannot associate responses with decisions or establish the transmitted effort. |
| Actual reasoning behavior | **NOT EVALUATED** | UI completion does not prove the provider honored the effort. |
| Code Mode continuation behavior | **NOT EVALUATED** | No Code Mode-specific marker is present; no extra tool requests were generated for evidence. |
| Rollback and plugin disposal | **PASS** | Temporary entry removed; active config equals preserved backup; 7 disposal records including 4 after rollback. Exact wrapper directory and output removed. |

Implementation and the authorized controlled runtime experiment are complete with documented limitations. The owner accepts this technical increment for closure, not as final OpenCode V1 acceptance. All six candidate mappings are supported by the pinned model catalog and synthetic tests. Native plugin registration/hook execution and adaptive hook-option mutation/preservation were observed in Desktop. The hook runs before downstream provider-option resolution; an absent `reasoningEffort` at `session.context` does not establish that the Desktop-selected variant was absent. Effective outgoing effort and final option precedence remain unevaluated; outgoing serialization, provider acceptance, and actual reasoning behavior remain unverified. Case D is inconclusive; reliable identification/exclusion of existing-conversation follow-ups is not established. Code Mode continuation behavior remains unevaluated, and per-turn reuse remains deferred. Do not introduce production changes solely to correct the earlier experiment's invalid precondition. Temporary diagnostics and their output were removed; the active OpenCode configuration was restored byte-for-byte to its preserved pre-experiment backup, which remains outside the public repository. No raw prompts or diagnostic artifacts are retained in this Story.
