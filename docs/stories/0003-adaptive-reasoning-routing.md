# Story 0003 — Adaptive Reasoning Routing

**Status:** Gate 1 PROPOSAL — not approved; no implementation authorized
**Depends on:** Story 0001 — PARTIAL PASS — ACCEPTED; Story 0002 — ACCEPTED WITH DOCUMENTED LIMITATIONS

## Objective

Connect the deterministic, provider-independent classification result from Story 0002 to the native OpenCode request-scoped reasoning override mechanism established by Story 0001. For eligible requests, translate a supported classification into an effort supported by the selected provider/model and apply it without changing provider or model identity. Fail open: uncertain, unsupported, invalid, unavailable, or failed routing preserves the original selected effort.

This proposal is a Gate 1 artifact only. It authorizes no production implementation, plugin activation, OpenCode configuration change, or runtime experiment.

## Evidence and unresolved mapping

The current repository identifies the owner's verified route as OpenAI-direct `openai / gpt-6-luna`. Story 0001 observed native `session.context` hook entry and request-option mutation on that route. Its adapter defines the effort strings `none`, `low`, `medium`, `high`, `xhigh`, and `max`, but Story 0001 explicitly does not establish serialized provider output or provider acceptance.

The locally installed OpenCode AI package README includes `gpt-6-luna` in a Decision API example, not as evidence of reasoning-effort support for this selected chat/model route. Its general documentation states that supported effort values depend on the selected model. Context7 documentation retrieval was unavailable because the service reported its monthly quota exceeded. Therefore the available evidence does **not** verify the proposed six-level mapping end-to-end. Each value remains provisional and must not be applied unless capability evidence is obtained and the owner approves Gate 2.

| Classification | Candidate effort | Evidence status |
|---|---|---|
| `TRIVIAL` | `none` | Unverified for the selected route |
| `SIMPLE` | `low` | Unverified for the selected route |
| `STANDARD` | `medium` | Observed as an existing option/current value in Story 0001 diagnostics; provider acceptance is unverified |
| `COMPLEX` | `high` | Request-option mutation was observed in Story 0001; provider acceptance is unverified |
| `ADVANCED` | `xhigh` | Unverified for the selected route |
| `EXPERT` | `max` | Unverified for the selected route |

Before implementation, obtain versioned, route-specific model capability evidence for every candidate value, distinguish host option acceptance from serialization and provider acceptance, and record any unsupported values. A missing or inconclusive capability record must result in no mapping for that value and preservation of the existing effort. Do not infer support from an adapter enum, a different endpoint, a model alias, or another provider.

## Proposed functional scope

- Add an explicit capability-aware mapping boundary from Story 0002 levels to effort values, independent of provider/model-specific evidence.
- Initially consider only the exact owner-verified `openai / gpt-6-luna` route. Keep provider and model IDs unchanged.
- Connect eligible primary model requests to the classifier and Story 0001's request-scoped native override hook.
- Apply an override only when input is valid, classification is `classified`, the selected route is supported, and an approved capability mapping exists.
- Preserve the exact original effort when classification is uncertain, input/capability/mapping is unsupported or unavailable, or any routing operation fails.
- Add no LLM inference, network dependency, persistent prompt storage, provider switch, or global configuration mutation.
- Address per-user-turn classification reuse only where turn identity and lifecycle can be established reliably under the constraints below.

## Component responsibilities

- **Core classifier (`src/core/`):** remains provider-independent and supplies the Story 0002 result. It does not learn provider capabilities or mutate OpenCode request options.
- **Capability/mapping policy:** owns explicit, reviewed per-provider/model capability evidence and level-to-effort translation. Unknown, stale, or unsupported capability means no mapping.
- **OpenCode adapter (`src/adapters/opencode/`):** extracts only eligible user-originated request facts, invokes routing, and mutates only the request-scoped reasoning effort. It preserves model/provider identity and catches failures to fail open.
- **Lifecycle/reuse boundary:** owns any volatile classification reuse and must prove turn identity, concurrency isolation, continuation semantics, and bounded cleanup before enabling reuse.

## User-turn lifecycle proposal and blocker

The objective is to reuse one classification across primary model-request continuations for the same user turn, without treating assistant or tool output as fresh intent. Session ID alone is not a turn key. The Story 0002 source investigation found a stable prompt `messageID` at admission, but it is not a top-level `session.context` field; prompt metadata can bridge the hooks only by being stored with the session message. A process-local cache would still require bounded eviction and definitive cleanup semantics. Retries, Code Mode tool continuations, concurrent/queued turns, compaction, subagents/forks, plugin disposal, and hook multiplicity complicate the association.

Proposed smallest safe approach:

1. Before implementation, verify against the exact pinned OpenCode host/SDK version whether each eligible primary `session.context` callback can be associated unambiguously with exactly one admitted user `messageID`, including retries, tool continuations, compaction, and concurrent/queued turns, without persisting an annotation or raw prompt.
2. If proven, use a bounded, process-local cache keyed by `(sessionID, userMessageID)`, containing only the classification result and minimal lifecycle metadata—never prompt text. Define synchronization, maximum entries/age, eviction, invalidation, fork isolation, and plugin-disposal cleanup; if cache state is absent or mismatched, fail open rather than reuse another turn's result.
3. Classify only user-originated request content. Assistant-generated continuation text and tool output may not become new intent. Auxiliary model requests must be excluded unless explicitly proven to belong to the eligible primary turn.
4. If exact association or lifecycle cannot be proven proportionately, do not cache and do not silently reclassify continuation/tool output. The bounded alternative for owner review is to route only callbacks that can be proven to represent the current user turn and preserve the original effort on all other callbacks. If even that cannot be identified, defer routing at that callback until the host exposes a reliable signal.

Persistent prompt/message metadata is not the default alternative: it would introduce durable routing state and a privacy/design decision requiring explicit owner approval. No session-only cache key is acceptable.

## Privacy and safety constraints

- Do not send requests to another model or external classification service.
- Do not persist raw prompts, full transcripts, or prompt-derived identifiers. Any approved cache is in-memory, bounded, and stores only classification outcomes/minimal lifecycle data.
- Do not log prompts, tool output, credentials, headers, or private file contents.
- Do not change permissions, tools, prompts, governance, provider/model identity, or global OpenCode configuration.
- Preserve the user's selected effort on every uncertain, unsupported, invalid, exceptional, or unproven path.
- No hidden fallback to a lower effort; fail-open means leave the original request unchanged.

## Proposed acceptance criteria

1. A documented capability record ties every enabled mapping value to the exact provider, model, host/SDK version, and evidence boundary; unverified values are not routable.
2. The six classifier levels remain provider-independent. Mapping is explicit, deterministic, and unavailable by default for unverified capabilities.
3. For each eligible classified level with verified support, only request-scoped effort changes; provider and model identity and all unrelated request options remain unchanged.
4. `uncertain`, malformed/invalid input, unsupported model/provider, missing/stale capability evidence, unmapped levels, and thrown routing errors preserve the original effort exactly.
5. No additional model inference, network access, persistent prompt storage, or global configuration mutation is introduced.
6. Primary continuations reuse a result only when reliable `(sessionID, userMessageID)` identity and lifecycle semantics are demonstrated. Assistant/tool output is never reclassified as new user intent.
7. If reuse cannot be proven, the implementation follows the bounded alternative explicitly approved at Gate 2; it does not guess based on session ID or transcript text alone.
8. Tests cover mapping support/absence, every level, fail-open paths, model/provider and unrelated-option preservation, concurrent session/turn isolation, retries, Code Mode continuation, compaction, queued turns, subagents/forks, expiry/eviction, and cleanup to the extent the host contract permits.
9. Focused integration tests exercise the real hook contract with deterministic fixtures and no paid inference. Runtime validation is separately approved and distinguishes hook mutation, serialized request, provider acceptance, and observed behavior.
10. Documentation and reports distinguish synthetic/test evidence, source/type evidence, runtime evidence, serialized request evidence, and provider acceptance. No calibration or benefit claim is made without separate evidence.

## Validation strategy

- **Unit:** capability lookup and mapping table; exact preservation on uncertain/unsupported/error paths; effort-only mutation; deterministic classification-to-policy behavior.
- **Lifecycle unit/integration:** stable user-turn identity, continuation reuse, retry idempotence, concurrent sessions/turns, queued/promoted messages, tool/Code Mode outputs, compaction, forks/subagents, bounded eviction, and disposal, using the exact supported host contract.
- **Adapter integration:** register and invoke the native `session.context` hook with controlled inputs; verify selected model/provider and request options.
- **Runtime:** only after owner approval, using the pinned OpenCode version and the verified route. Record hook execution, outgoing serialized request, and provider response separately. Do not claim provider acceptance from hook mutation alone.
- **Regression:** run Story 0001 adapter tests and all Story 0002 classifier tests unchanged, plus `npm test`, `npm run typecheck`, `npm run build`, and `git diff --check`.

## Known risks and limitations

- The six candidate effort mappings are not verified for the selected route; capability evidence is a Gate 2 precondition.
- Story 0001 proved hook execution and option mutation only; serialization, provider acceptance, actual reasoning behavior, and complete Code Mode compatibility remain outstanding.
- Host callbacks may not expose an unambiguous one-user-turn identity at every continuation boundary. Persistence-free reuse could remain blocked.
- Compaction, concurrency/queued input, forks/subagents, auxiliary requests, retries, and lifecycle cleanup may make reuse unsafe or disproportionate.
- Story 0002 remains a compact heuristic with uncalibrated confidence; routing correctness and real-world classification quality are not established.
- A fail-open path can preserve an effort even when adaptive routing is unavailable; this is intentional safety behavior, not routing success.

## Non-goals

- Production `AUTO`/`MANUAL` controls, GUI/TUI, additional providers/models, telemetry, persistent routing history, prompt rewriting, adaptive escalation, and general classifier calibration.
- Any change to provider/model selection, permissions, tool execution, governance, or global OpenCode configuration.
- Story 0003 implementation or plugin activation before explicit Gate 1 and Gate 2 approval.

## Decisions required for Gate 1 owner approval

1. Approve or reject the bounded functional scope and exact initial route (`openai / gpt-6-luna`).
2. Confirm that the candidate mapping is provisional only and that no effort is applied without route/version-specific capability evidence, including serialization/provider acceptance evidence appropriate to the claim.
3. Choose whether the lifecycle proof is a hard prerequisite for all routing or whether the bounded “only route callbacks with proven current-user-turn identity; preserve effort otherwise” alternative is acceptable if reuse cannot be established.
4. Confirm privacy constraints and that no persistent message metadata or raw prompt storage is authorized by this proposal.
5. Approve the proposed acceptance and validation strategy, including the requirement for separate authorization before runtime/provider experiments.
6. Confirm that AUTO/MANUAL controls, GUI/TUI, additional providers, telemetry, and general classifier calibration remain out of scope.
