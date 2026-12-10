# Engineering Story 0024 — Cache-Aware Routing & Model Continuity

**Status:** GATE 1 PROPOSAL (2026-12-10). Owner approved Increment 1 only (2026-12-10, Section 13). Increment 1 implemented, validated locally and MERGED to `main` via PR #51 (merge `4dd0773`, commit `5f9d1a2`); the record below was updated 2026-12-10 from "not committed". Increment 2 is not authorized.
**Initiative:** Routing efficiency after Stories 0021–0023 (Claude Desktop first; OpenCode unchanged).
**Platforms:** Claude Desktop (Anthropic policy and Desktop adapter). The observation contract in Section 4.2 is provider-independent; cache semantics described here are Anthropic-specific and are not carried into `src/core/` generically.
**Reference revision:** `origin/main` `64d1219` (= tag `claude-desktop-v0.5.1`, remote annotated tag object `bfccd95`). Verified 2026-12-10.
**Depends on:** [Story 0014](0014-anthropic-model-effort-routing.md) (guards, profile pinning, cache discussion §9), [Story 0021](0021-multidimensional-anthropic-routing.md) (multidimensional profile policy), [Story 0023](0023-routing-observability.md) (volatile observation, `SessionStats`), [ADR 0001](../decisions/0001-claude-desktop-second-platform.md), [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md).

## 1. Objective and authorization boundary

Routing today decides one profile per turn, from that turn's assessment alone. Each turn's request is an override of the session's native model for that turn; the native model is unchanged between turns (Section 3.2). Consecutive turns can therefore alternate between models, and every model change re-writes the conversation in that model's cache (Story 0014 §9, documented rule that caches are model-scoped).

This Story asks whether Reasoning Router can select profiles over a whole conversation so that efficient, successful task completion improves: model capability, reasoning demand, breadth, engaged risk, context size, model continuity, cache reuse and rework are all inputs. **Task correctness and safety are never traded for cache reuse.** A continuity preference never blocks a necessary escalation, and no model that is insufficient for the task is kept only because it is cached.

**This document is a Gate 1 proposal only.** It authorizes no code, no dependency change, no installation, no paid inference, no commit, push, merge or release. The Gate 2 scope (Section 11) is for the owner to approve or reject.

## 2. Scope, non-goals, and deferred work

**In scope for the proposal:**
- Verified repository and installed-runtime state (Section 3).
- Architecture audit of profile, effort, observation, correlation, pinning and guards (Section 3.2).
- Native and documented cache behaviour, kept separate from runtime evidence and unknowns (Section 3.3).
- Observation sufficiency (Section 4), continuity strategies (Section 5), recommended increment (Section 6), invariants (Section 7), qualification (Section 8).

**Non-goals:**
- No change to `src/core/anthropic-profile-policy.ts`, `src/core/anthropic-effort-policy.ts`, `src/core/routing-observation.ts`, the Desktop adapter, `userConfig`, the catalog, guards, or OpenCode.
- No claim of cost, cache savings or quality effect. Local fake-API qualification cannot establish provider cache behaviour.
- No persistence, telemetry, extra classifier call, or model-catalog or entitlement query.
- No Fable 5.2 routing and no automatic `max`.

**Deferred:** cache-aware cost modelling (Strategy D, Section 5) and any policy that reads cache warmth from a runtime hook the mod cannot see (Section 4.3).

## 3. Current state (repository and installed-runtime evidence)

### 3.1 Verified repository and release state (deliverable 1)

| Item | Evidence | Status |
|---|---|---|
| Worktree | `/home/ludo/projects/reasoning-router/.claude/worktrees/intelligent-galileo-af3a22`, branch `claude/objective-faraday-819e22`, clean before this document | Verified |
| HEAD vs `origin/main` | Both `64d1219533e826df052342da4ce8a7f6a2e1a1c6` after `git fetch origin --tags` | Verified. The sibling hand-over note's base `24fdc05` is stale |
| Release tag `claude-desktop-v0.5.1` | Present on origin (`git ls-remote`): tag object `bfccd95`, peeled commit `64d1219`; an ancestor of `origin/main` | Verified |
| `CHANGELOG.md` | Lists "Claude Desktop plugin 0.5.1 — candidate (not yet released)" and "0.5.0 — release candidate (not yet released)" | **Contradicts the tag.** Documentation is stale or the tag was pushed ahead of the release note. Owner to reconcile (D8) |
| Tag `claude-desktop-v0.5.0` | Not present (`git tag -l 'claude-desktop-v0.5*'` shows only 0.5.1) | Verified absent; 0.5.0 was never tagged locally or on origin |
| Installed plugin `0.5.1` | `~/.local/share/reasoning-router/claude-desktop/0.5.1/reasoning-router`; `PROVENANCE.json` records source `64d1219`, `qualification: npm run qualify:claude PASSED on Claude Code 2.1.335 (28 checks)` | Present. Hashes of `plugin.json`, `hooks.json`, `hooks/register.js`, `types/index.d.ts` match PROVENANCE |
| Installed plugin vs repo `dist/` | Not compared byte-for-byte in this session | Not verified |
| Marketplace | `~/.local/share/reasoning-router/claude-desktop/.claude-plugin/marketplace.json` points to `./0.5.1/reasoning-router` | Present |
| Previous installed versions | `0.1.3` … `0.5.0` directories present, read-only | Preserved, not touched |
| Claude Code runtime | `/home/ludo/.config/Claude/claude-code/2.1.335/e72c0f72b1e3/claude --version` → `2.1.335 (Claude Code)`. `claude` is not on `PATH`. Also present: `~/.bun/install/cache/.../claude-agent-sdk-linux-x64@0.3.301` | Verified 2.1.335. 2.1.330 not re-checked here |

### 3.2 Architecture audit (deliverable 2)

**Relevant code paths.**

| Component | Location | Relevant behaviour |
|---|---|---|
| Recommendation | `recommendAnthropicProfile` (`src/core/anthropic-profile-policy.ts`) | Pure. Model from demand base, floors (implement/debug/multicomponent → Sonnet floor; any risk → Opus floor). Effort from demand on the selected model's scale. Abstains on malformed input or `uncertain`. No cross-turn input |
| Per-turn decision | `decideAnthropicProfile` (same file) | Order: native model must be catalog; native effort must be known; native `max` preserves; if recommended model ≠ native → `modelSwitchBlock` (target not enabled, target unavailable this session, server tool seen, context unknown, context above limit) → profile, else effort-only |
| Effort-only | `effortOnly` (same file) | Only when the native model is Opus 5.5; otherwise `EFFORT_ONLY_UNQUALIFIED`. Effort uses `fallbackEffort` (Opus demand effort, `xhigh` gate) |
| Effort policy | `src/core/anthropic-effort-policy.ts` | Vocabulary; `decideAnthropicEffort` preserves for any model except Opus 5.5, for unknown or `max` effort, or when already matching |
| Pinning and correlation | `TurnCorrelator.step` / `decide` (`src/adapters/claude-desktop/turn-correlation.ts`) | Decision taken at the turn's first main-loop step (`record.pinned`); later steps reapply the pinned values; a change of native model within the turn stops overriding (`MODEL_CHANGED`) |
| Fallback detection | `TurnCorrelator.observe` | Compares the answering model (`usage.model`) with the pinned model (profile) or the native step model (effort-only); on mismatch stops the turn and adds the pinned target to `unavailable` for the session |
| Failed targets | `TurnCorrelator.complete` | A routed model turn that ended `error` or `refusal` adds its requested model to `unavailable` for the session |
| Context estimate | `TurnCorrelator.observe` | Last observed step's `input + cache_read + cache_creation + output`, one number per process; updated from any main-loop step **including MANUAL** (sibling note and 0023 §14.2 confirm this pre-existing behaviour) |
| Server tools | `serverToolSeen` | Set once in the session; cleared only by `reset()` |
| Observation | `routing-observation.ts`, `foldRecordInto` | Per-turn `TurnObservation` → `SessionStats`. Volatile, opt-in |
| Compaction | `register.ts` `session.compact` | Records `compactionObserved()` for the Story 0017 history layer; no cache or routing effect |

**Exact relationship of the models (the question this Story must answer).**

| Term | Where it lives | Lifetime | Semantics |
|---|---|---|---|
| **Native session model** | `input.model` of each `turn.step` (`stepModel`, `nativeModel` in the turn record) | Set by the user in the Desktop session; not changed by the mod | What the session would use with no override. The mod sees it per step |
| **Previously requested model** | `record.requestedModel` of the **prior turn** | Currently **discarded**: `TurnRecord` is deleted at `complete()`. Not stored across turns | Not available to the next decision. Only the session-wide `unavailable` set survives, and only for failed targets |
| **Previously observed answering model** | `record.answeringModel` of the prior turn (`usage.model`) | Discarded with the record. Story 0023 keeps only per-turn booleans (`fallback`, `answeringModelUnavailable`) | Not available to the next decision. Not compared across turns |
| **Recommended model** | `recommendation.profile.model` | Per turn, from its assessment | Policy output; not native |
| **Pinned turn profile** | `record.pinned` (`profile` / `effort-only` / `preserve`) | Turn only | Fixed at the first main-loop step; reapplied to later steps of the same turn |
| **Provider fallback** | Answering model ≠ pinned or native step model | Per step, detected in `observe` | Makes the target `unavailable` for the session; the native model is not changed |

Consequence: **the policy has no memory of the model it chose or observed on the previous turn.** Each turn is decided from the native model and the current assessment. A recommended switch on turn *n* and a recommended native-model profile on turn *n+1* produce an A→B→A alternation whose cache cost the policy cannot see. Story 0014's guard limits the switch by context size, not by what the previous turn did. The only cross-turn inputs today are: the last context estimate, `serverToolSeen`, the session `unavailable` set and the observation counters.

**Other audit findings (repository evidence).**
- `contextEstimate` is `undefined` before the first observed step of a session, so the first turn cannot switch model (`CONTEXT_UNKNOWN`) but can still receive effort-only on native Opus 5.5.
- The context estimate includes output tokens of the previous step; it is an estimate of the next request's prefix, not a measured prefix.
- `serverToolSeen` is never cleared within a session, so one server tool use blocks every later switch.
- `unavailable` is never cleared within a session (including after a fallback that was only transient). This is conservative for safety but can silently remove a target for the whole session.
- `session.end` resets the correlator; `session.start` does not (0023 §14.2, unchanged).

### 3.3 Native and provider capability inventory (deliverable 3)

Evidence labels: **D** documented (the Claude API reference bundled with the installed skill `claude-api`, cached 2026-11-03; live fetch was not performed in this session), **R** installed runtime (Claude Code 2.1.335 strings or declarations, read without executing inference), **L** local fake-API serialization (from Story 0014 §4, not re-run here), **C** repository code, **U** unknown or unverified.

| Topic | Status | Evidence and notes |
|---|---|---|
| Caches are scoped per model; a model switch misses every cache | **D** | Skill reference: "Model switch — Tools No, System No, Messages No" in the invalidation table; "caches are model-scoped" |
| Tool-definition change (add, remove, reorder) invalidates all tiers | **D** | Same table |
| `tool_choice`, images: tools+system kept, messages cache lost | **D** | Same table |
| Thinking or `effort` change invalidates the messages cache (top-level) | **D** | "Thinking and effort changes always invalidate the messages cache" |
| Per-message effort (beta `mid-conversation-output-config-2026-07-01`) avoids messages-cache invalidation for `effort` on listed models (Fable 5.2/5.1, Mythos, Opus 5.5, Opus 5, Sonnet 5.5, Haiku 5.5 with thinking on) | **D** for the rule; **L** for serialization (0014 §4: "per-message effort message kept, effort-only system message appended"); **U** provider cache effect | Claude Code 2.1.330 serialized the cache-preserving form; no measured provider effect exists |
| Dropped or unreadable prior thinking blocks after a switch are unbilled and change the messages cache from that point | **D** | Skill reference, invalidation table, "Dropped thinking blocks" row |
| Cache TTL: 5 min default, 1 h optional (`ttl: "1h"`); reads refresh the timer; lifetime measured from the start of the request that wrote or read the entry | **D** | "A cache read refreshes the entry's timer… measured from the start of the request" |
| Write price 1.25× (5 min) or 2× (1 h); read price ~0.1× (Opus 5.5 and Sonnet 5.5 cache read $0.20 and $0.10 per MTok) | **D** | Skill reference "Economics" and model table. Haiku 5.5 cache-read multiplier stated only as "about 0.1× input" in Story 0014 §4 (not re-read here) |
| Minimum cacheable prefix is model-dependent (512 on newest models) and shorter prefixes silently do not cache | **D** | Skill reference, minimum table |
| Parallel tool calls collapse to one lookback position; > 20 positions of other content can push the previous entry out of the 20-block lookback | **D** | "20-block lookback window" |
| Usage fields: `input_tokens`, `cache_creation_input_tokens` (with `ephemeral_5m` / `ephemeral_1h` breakdown), `cache_read_input_tokens`, `output_tokens`, `model` on the step result | **D** for the API; **R** flat fields verified by the mod (0023 §4.1); the TTL breakdown is runtime-present but not mod-visible in the adapter | 0023 §4.1 |
| Conversation growth | **D** (prefix rule) | Growth appends to messages; the prefix up to the last breakpoint remains a hit if unchanged |
| Compaction effect on the cache | **U** | The skill's compaction reference gives the request shape and the requirement to append `response.content`; it does not document the cache effect of compaction. Mod observes `session.compact`, nothing else |
| Idle gap effect | **D** for the TTL rule; **R** the runtime exposes `prompt_cache_likely_expired` and `seconds_since_last_response` in its `PreModelSwitch` hook schema | The hook is not declared in the repository mod API (`src/adapters/claude-desktop/mod-types.ts` declares `turn.step`, `turn.start`, `turn.complete`, `session.compact`, `prompt.submit`, `ui.render`, `command.run`, `session.start`, `session.end`). Its use by a mod is **U** |
| `PreModelSwitch` / `PostModelSwitch` hooks | **R** exist in the 2.1.335 binary, with `prompt_cache_warm`, `cache_ttl`, `estimated_cache_write_usd`, `context_tokens` | Per 0014 §4 and 0023, they fire for session model switches, **not** per-step rewrites. Not a mod-visible signal in this repository |
| Cache beta flags in the 2.1.335 binary (`prompt-caching-scope-2026-01-05`, `prompt-caching-evict-2026-05-12`, `cache-keepalive-2026-09-03`, `extended-cache-ttl-2025-04-11`) | **R** present as strings only | Not documented as used by Desktop; behaviour **U** |
| Effective provider effort | **U** | Not reported by any surface the mod sees; 0023 §4.1 labels effort as requested only |
| Desktop subscription or usage limits follow API prices | **U** | Story 0014 §9 |
| Account entitlement for each Claude 5.5 target | **Owner declaration only** (`userConfig`) | 0014 §4, 0021 |
| Real Desktop cache behaviour on this machine | **O** (one observation) | Story 0014 §19: a model-switch turn wrote about 60.7K cache tokens over 2 steps; the same session showed cache read 59,781. One session, not a measurement of effect |

**Unavailable information (to be stated in any report):** provider cache state and eviction; 5 min vs 1 h split as mod-visible data; effective effort; cache effect of compaction; cache effect of idle gaps beyond the documented TTL; retry counts; cumulative session usage in the mod.

### 3.4 Observation sufficiency for a cache-aware policy (deliverable 4)

The 0023 contract (`TurnObservation`, `SessionStats`) is sufficient for **descriptive** cache measurement per turn and per session (0023 §4.6). It is not sufficient for a cross-turn **continuity** policy, for these reasons:

| Required for continuity | In 0023 contract? | Gap |
|---|---|---|
| Native model per step | Yes (`TurnSummary.nativeModel`, not aggregated) | Not in `SessionStats` |
| Previous turn's requested model | No | Discarded at `complete()`; must be carried to the next decision |
| Previous turn's observed answering model | No | Only the per-turn `fallback` boolean; the answering model is not kept across turns |
| Model transitions (A→B, B→A, A→B→A) | No | No sequence; 0023 §4.6 proposes it but it needs the previous-model carry above |
| Cache creation on switched vs preserved turns | Partially | `modelChangeCacheCreation` and `turnsModelChange` exist; no "preserved model" baseline, no effort-only split of creation |
| Effort-only change turns | Yes (`turnsEffortOnly`) | Effort-only creation is not split from model-change creation |
| Partial usage | Yes (`turnsPartialUsage`, `turnsWithoutUsage`) | — |
| First turn of a session | No | Needs a first-turn flag (`contextEstimate === undefined` at decision) |
| Compaction | No | `session.compact` is observed by the register but not carried into the turn record |
| Idle gap | No | `$.clock.now()` at `turn.start` exists; the gap since the previous main-loop step is not stored |
| Context size bucket at the turn | Partial | `contextEstimateAtDecision` is in `TurnSummary` only, not in the stats |
| Tool-set or system-prompt change | No | Not observable from the mod except through turn bytes; treat as unknown |

**Verdict.** Ordinary usage can support an observation-first increment. Descriptive cache tables (creation and read by transition class, gap bucket, first-turn flag, compaction flag, context bucket) are feasible with per-step usage that the mod already receives. A continuity policy needs the previous-turn carry and cannot be validated without that evidence.

## 4. Design

### 4.1 Decision inputs (proposed, not implemented)

A continuity decision would combine only inputs the mod observes today:
- the recommendation (demand, floors, risks, scope, level, confidence);
- the native model and effort of the current step;
- the previous turn's requested model and answering model (new carry, Section 4.2);
- the context estimate and its limit (Story 0014 guard, unchanged);
- enabled and unavailable targets, `serverToolSeen`, `max` preservation (unchanged);
- the first-turn flag and the idle-gap bucket (new, descriptive first).

Not inputs: prompt text, provider cache state, cache warmth read from any runtime hook, cost estimates, or any model outside the catalog.

### 4.2 Minimal observation additions (deliverable 3 of the design, observation-first)

Add to the **turn** summary and the **session** statistics, with no routing change:
- `previousTurn`: the previous main-loop turn's requested model, answering model and pinned decision kind (volatile, two enums or catalog IDs, no content);
- `transition`: one of `none`, `preserved`, `switch`, `switch-back` (A→B→A), `unknown`, computed from `previousTurn` and this turn's answering model;
- `firstTurn` boolean and `gapBucket` (`<5m`, `5–60m`, `>60m`, `unknown`) from `$.clock.now()` between main-loop steps;
- `compacted` boolean for the turn (from `session.compact` while the turn is the next main-loop turn);
- cache creation and read sums split by `transition`, with n per cell, and by `gapBucket`.

No new hook, no new persistence, no new inference. The carry is one record, reset with `reset()`.

### 4.3 Hooks the mod cannot use

`PreModelSwitch` exposes cache warmth, but the Desktop mod API declared in this repository does not include it (Section 3.3). Using it would require the owner to approve a new integration after evidence that the hook fires for the needed events. This is not part of the proposed increment.

## 5. Comparison of continuity strategies (deliverable 5)

| Criterion | A. Context-size guard only (today, Story 0014) | B. Retain previously observed model when suitable | C. Asymmetric switching (escalate freely, downgrade needs stronger justification) | D. Deterministic cache-aware decision on observable context and usage |
|---|---|---|---|---|
| Benefit | Prevents large re-writes on a switch; does not reduce churn across turns | Removes A→B→A churn when the previous model is still suitable | Removes churn on downgrades, where the saving is smallest and the cache loss largest; escalation is never delayed | Could in principle weigh rewrite cost against per-turn saving |
| Safety | Unchanged | Risk: retains a model whose capability is insufficient for the current task. Mitigation required: retention only when the previous model is at or above the recommendation for this turn (never below) | Escalation is never blocked; downgrade is blocked only when justified by a stronger rule | Risk of hidden weights; list-price arithmetic is not measured |
| Capability preservation | Full (recommendation applies every turn) | Must be bounded by the recommendation, else it is a capability loss | Preserved for escalation; downgrade is the case that can lose capability, so it needs a rule | Depends on the model, not validated |
| Cache uncertainty | High (unmeasured effect) | High, but the cost of a wrong retention is bounded to a more capable model | High; the downgrade threshold is the uncertain part | Very high: provider state, TTL and compaction are not observable |
| Explainability | Simple | Simple: "kept previous model; still suitable" | Simple two-rule explanation | Hard to explain; needs cost model |
| Complexity | Existing | Needs the previous-turn carry (Section 4.2) | Needs the carry and a downgrade threshold | Needs cost model, TTL model, compaction model |
| Cross-platform portability | Policy is Anthropic-specific | Same | Same | Would need a per-provider cost and cache model; not portable |
| Arbitrary thresholds | Existing 100,000-token limit, justified by Haiku's price tier (0014 D3) | Needs none beyond the recommendation | A downgrade margin would be an arbitrary threshold unless justified by evidence | Many (TTL, gap, rewrite cost) |

**Assessment.**
- **A** is the baseline and is safe, but it does not address the cross-turn churn that the policy causes by design.
- **B** is the most direct efficiency gain, and its only safety risk is retention of an insufficient model. Retaining an expensive model is not assumed efficient: B must never retain a model below the current recommendation, and it must not raise the model above the recommendation for cache reasons.
- **C** is the asymmetric form. Escalation remains immediate, so necessary capability is never delayed by cache. A downgrade (for example Opus → Haiku) is accepted only when a stated rule holds. The rule's threshold is the owner's decision, because nothing in the repository justifies a number.
- **D** is rejected for now. It needs provider cache state, TTL and compaction behaviour that the mod cannot observe, and its only measure is list-price arithmetic. It would also add a cost model to `src/core/` that is Anthropic-specific.

## 6. Recommended minimal policy or observation-first increment (deliverable 6)

**Increment 1 (observation only, recommended first).** Implement Section 4.2: the previous-turn carry, transition classes, first-turn flag, gap bucket, compaction flag, and cache sums split by transition with n per cell. No routing change. Acceptance is descriptive only. Its purpose is to collect ordinary-usage evidence on how often transitions occur and what they cost in cache creation, so the owner can decide whether a continuity rule is worth building.

**Increment 2 (policy, only after Increment 1 evidence and owner approval).** Strategy **B combined with C**, bounded by the recommendation:
1. If the previous turn's requested or observed answering model is catalog-valid, enabled, not unavailable, and **at least as capable as this turn's recommended model**, keep it (retention). Never retain a model below the recommendation, never retain a model not enabled, and never retain when a necessary escalation is needed.
2. If the recommendation is a downgrade from the previous model, apply the downgrade only when the owner-approved rule holds (for example: the turn is not in a multi-step or risky scope, and the context is above the switch limit or the previous turn was a downgrade too). The rule and its numbers are an owner decision (D3).
3. Escalations are never delayed or blocked by continuity.
4. Every decision records a reason code (`RETAINED_PREVIOUS`, `ESCALATED`, `DOWNGRADE_JUSTIFIED`, `DOWNGRADE_NOT_JUSTIFIED`, plus the existing Story 0014 block reasons).

Strategy D is excluded from both increments.

## 7. Safety invariants

These are binding for any increment of this Story.

1. **MANUAL:** no state write, no override, no statistics, no new carry. Observation of the context estimate remains the pre-existing behaviour and is not extended.
2. **ADVISOR:** recommendation only; no model or effort is changed; any continuity output is displayed text.
3. **AUTO:** explicit opt-in per session as today; request-scoped; exact targets only; never persistent global configuration.
4. **Owner-enabled targets:** a continuity retention or downgrade targets only models in `enabledTargets`. The native model is never changed to a model that is not enabled.
5. **Unsupported-model preservation:** a native model outside the catalog (for example Fable 5.2, or a dated or `[1m]` variant) is preserved and never retained, downgraded or recommended.
6. **Uncertainty handling:** unknown context, unknown previous model, unknown answering model, unknown gap, or missing usage each block continuity action and fall back to the Story 0014 decision. Missing usage is counted as unavailable, never as zero (0023 contract).
7. **Explicit `max` preservation:** a native `max` effort is preserved; continuity never changes effort to or from `max`.
8. **`xhigh` gate:** unchanged (Story 0021 D4). Continuity never lifts `xhigh` above its gate.
9. **Server-tool restriction:** `serverToolSeen` blocks every model change as it does today. Retention on a server-tool turn is not allowed.
10. **Context safety limit:** the Story 0014 limit (100,000) continues to block switches above it. Retention must not keep a model whose switch is blocked by the limit; the limit is respected in both directions.
11. **Stable profile within a turn:** the pinned decision for a turn is taken once at the first main-loop step. Continuity is decided at that point and never re-decided mid-turn.
12. **Provider fallback:** an answering model different from the requested one stops the turn and marks the target unavailable for the session, as today. The retained or previous model is not used as a fallback target without the same check.
13. **Necessary capability escalation wins:** a continuity preference never blocks an escalation the recommendation requires. No insufficient model is kept only for cache.
14. **Fail open:** any error in continuity logic preserves the original request.
15. **Privacy:** statistics and the carry hold model IDs, enum codes and numbers only; no prompt, tool or credential content.
16. **OpenCode unchanged.**

## 8. Evaluation and qualification plan (deliverable 8)

**Existing unit tests reused:** `tests/core/anthropic-profile-policy.test.ts`, `tests/core/anthropic-effort-policy.test.ts`, `tests/core/routing-observation.test.ts`, `tests/claude-desktop-profile-routing.test.ts`, `tests/claude-desktop-effort-step.test.ts`, `tests/claude-desktop-correlation.test.ts`, `tests/claude-desktop-observation.test.ts`, `tests/claude-desktop-context.test.ts`, `tests/architecture-boundaries.test.ts`, and the full `npm test` (which also builds the GUI). `npm run qualify:claude` builds the Claude bundle and runs `scripts/claude-desktop/qualify.mjs` against a local fake Messages API with an isolated config and dummy key (no paid inference; loopback is configuration, not network isolation).

**New focused tests proposed (Gate 2 only):**

| Scenario | Expected behaviour | Layer |
|---|---|---|
| Consecutive compatible tasks (same recommended model as previous) | Keep the same model; transition `none` or `preserved`; no switch | Core unit + correlation |
| Necessary escalation after a cheap turn | Escalate immediately; no retention below the recommendation; reason `ESCALATED` | Core unit |
| Optional downgrade after an expensive turn, rule not justified | Retain previous model only if it is ≥ recommendation; otherwise downgrade is not applied | Core unit |
| Optional downgrade, rule justified | Downgrade applied; reason `DOWNGRADE_JUSTIFIED` | Core unit |
| Unknown previous answering model | No retention; Story 0014 decision; transition `unknown` | Correlation |
| Provider fallback on the retained model | Turn stops; target unavailable for session; no further retention on it | Correlation |
| Compaction between turns | Compaction flag set for the next turn; no cache claim; decision follows the context estimate | Correlation |
| Missing usage on previous turn | Counted as unavailable; continuity blocked | Observation |
| Disabled targets | Retention and downgrade never target disabled models | Core unit |
| Server tool seen | No retention, no switch | Core unit |
| Context above limit / unknown | No switch; retention only if the retained model is the native model | Core unit |
| `max` native effort, unsupported native model | Preserved; never retained or downgraded | Core unit |
| MANUAL and ADVISOR | Unchanged: no request change, no carry, no statistics (ADVISOR shows recommendation only) | Correlation + qualify:claude |
| Observation cell counts | Each cache sum reports n; no cell compared with n below the Story's minimum | Observation |
| Scenarios through `npm run qualify:claude` | Serialization of the chosen profile per turn in the fake-API request bodies; no cache claim | Qualification |

**Evidence boundary.** Fake-API qualification establishes decision correctness and request serialization only. It cannot establish provider cache behaviour, savings, quality, or Desktop rendering. Owner-led Desktop checks remain as in Story 0023 §14.6.

## 9. Risks

| Risk | Mitigation |
|---|---|
| Retention keeps a model that is too weak for the task | Retention allowed only if ≥ the current recommendation; escalation never delayed |
| Downgrade rule is arbitrary | The rule and numbers are an owner decision with explicit justification; default is no downgrade rule until evidence |
| Cache effect assumed without measurement | Increment 1 is observation-only; every cache table reports n; no savings claim |
| Carry state grows or leaks content | Carry holds model IDs and enums only; reset on `reset()` and `session.end` |
| Compaction makes context estimate stale | Compaction flag; continuity blocked on compaction turns until evidence |
| Unavailable targets remain unavailable for the whole session | Pre-existing; not changed by this Story; noted for owner |
| Release documentation contradicts tags | Owner decision D8; no release action here |

## 10. Owner decisions requested at Gate 1

- **D1.** Approve Increment 1 (observation-only carry and transition statistics, no routing change) as the Gate 2 scope, or reject this Story entirely.
- **D2.** Confirm that Strategy D (cache-aware cost model) is out of scope.
- **D3.** Decide whether any downgrade rule (Increment 2) is wanted at all, and, if so, the justification it must satisfy. No numeric threshold is proposed here because the repository provides none.
- **D4.** Confirm that retention is allowed only up to the current recommendation (never above it for cache reasons, never below it).
- **D5.** Choose the minimum n for any cache table to be reported in an owner review (suggested: no comparison below n = 20 per cell; the owner sets the real number).
- **D6.** Decide whether the mod should request the `PreModelSwitch` hook (cache warmth, idle gap) as a new integration, or stay with observed usage only.
- **D7.** Confirm that Increment 1 is not bundled into a Claude Desktop release until the owner has run it in ordinary use.
- **D8.** Reconcile the release record: `CHANGELOG.md` says 0.5.0 and 0.5.1 are "not yet released", but tag `claude-desktop-v0.5.1` exists on origin at `64d1219`, the 0.5.0 tag does not exist, and the 0.5.1 plugin is installed. Which is authoritative, and should the CHANGELOG be corrected? (Not changed in this Gate 1 work.)
- **D9.** Confirm that compaction is treated as "unknown cache effect" until the owner has evidence, and that no compaction-specific policy is proposed.

## 11. Gate status

**Gate 1 (this document):** proposal only. Owner approval pending (D1–D9).

**Gate 2:** not authorized. If approved, Gate 2 is limited to Increment 1 (Section 6), with the tests in Section 8, `npm test`, `npm run qualify:claude`, and `npm run build:claude`. No installation, release, commit or push without separate owner authorization.

## 12. Evidence and unverified items

**Verified:** repository HEAD and `origin/main` at `64d1219`; remote tag `claude-desktop-v0.5.1` at `64d1219`; no `claude-desktop-v0.5.0` tag; installed 0.5.1 plugin hashes match its PROVENANCE; Claude Code 2.1.335 runs `--version`; the code paths in Section 3.2 by reading the source.

**Read from the installed runtime without executing inference:** 2.1.335 binary strings for `PreModelSwitch`, `prompt_cache_warm`, `cache_ttl`, `seconds_since_last_response`, `prompt_cache_likely_expired`, and cache beta flags.

**Documented (skill reference, not live-fetched):** cache scope, invalidation tiers, TTL, pricing and minimum-size rules (Section 3.3).

**Not verified:** installed plugin vs repository `dist/` byte equality; Claude Code 2.1.330; provider cache behaviour of effort changes, compaction, idle gaps; Desktop behaviour; account entitlement; any savings; the Haiku 5.5 cache-read multiplier (Story 0014 states it only approximately).

**Not done:** no paid inference, no installation, no dependency change, no implementation, no commit, push, merge or release.

## 13. Gate 2 implementation record: Increment 1 (2026-12-10)

**Owner approval:** "Approve Increment 1" (2026-12-10). Scope: Section 6 Increment 1 only. Observation only; no routing, guard, effort, catalog, `userConfig`, or OpenCode change. Committed and merged to `main` via PR #51 (commit `5f9d1a2`, merge `4dd0773`). Not released as its own version; the code is part of the Claude Desktop 0.6.1 build from `main` (`671d83c`, per its PROVENANCE). Not authorized: Increment 2, any routing change.

### 13.1 Changed files (uncommitted)

| File | Change |
|---|---|
| `src/core/routing-observation.ts` | `TransitionClass`, `GapBucket`, `ClassCell`; optional `transition`, `gap`, `firstTurn`, `compacted` on `TurnObservation`; `transitions`, `gaps`, `firstTurns`, `compactedTurns` on `SessionStats`, folded with n per cell |
| `src/adapters/claude-desktop/turn-correlation.ts` | Answering-model sequence carry (`settleSequence`), first-turn flag, gap from the previous main-loop completion (`gapBucket`), `noteCompaction()`, carry cleared on `reset()`, broken by a manual turn, unknown on an unfinished turn; four optional fields on `TurnSummary` |
| `src/adapters/claude-desktop/register.ts` | `session.compact` (main loop) calls `noteCompaction()`; `turn.complete` passes the clock reading |
| `src/adapters/claude-desktop/mode-commands.ts` | One status line: sequence classes with turns, cache written and n with usage; first turns; compacted turns; gap buckets |
| Tests | New adapter tests (8) in `tests/claude-desktop-observation.test.ts`; new core tests (2) in `tests/core/routing-observation.test.ts`; existing fixtures use `emptySessionStats()`; the summary key-set expectation in `tests/claude-desktop-correlation.test.ts` gains `firstTurn` and `gap` |

### 13.2 Deviations from Section 4.2, stated

- **Transition classes use the answering model only.** The previous requested model is not carried. A requested model that differs from the answer is already counted as `fallback`, and the answer is the observed fact that the cache sees.
- **Gap is measured from the previous main-loop completion,** not from the last step. Cache TTL is measured from the start of the request, so the bucket is an approximation.
- **Manual turns break the sequence and the gap.** A manual turn is not observed, so its answering model is unknown.
- **`none` is the first observed turn of a session;** the first turn also sets `firstTurn`.
- The one-line status addition and the four summary fields are visible only through the status command and the `LATEST` state, not in the band.

### 13.3 Validation

- `npx tsc --noEmit -p .`: pass.
- `node --experimental-strip-types --test tests/*.test.ts tests/core/*.test.ts`: 276 tests, 276 pass, 0 fail (after updating the summary key-set expectation, which failed first).
- `npm run qualify:claude` with `CLAUDE_BIN` set to Claude Code 2.1.335: PASSED (all scenarios listed in the output, fake API, no paid inference). The fake-API scenarios do not exercise the new carry; the new behaviour is covered by unit tests, not by qualification.
- Not run: `npm run build:gui` as part of `npm test`; Desktop runtime; any Desktop observation.

### 13.4 Evidence boundary

The new statistics are descriptive. They make no savings, cost, quality, or cache-effect claim, and n per cell is shown beside every sum. Local tests and the fake API establish that the counts are computed correctly; they do not establish provider cache behaviour.

### 13.5 Open items for the owner

- D5 (minimum n) is still open; the status line shows every n but does not suppress small cells.
- The installed `0.5.1` plugin was not touched. The fresh build differs from it because of these changes, so no release or installation has happened.
- D8 (release record conflict) remains open.
