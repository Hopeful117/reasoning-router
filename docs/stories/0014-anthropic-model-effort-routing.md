# Engineering Story 0014 — Anthropic Model & Effort Routing

**Status:** GATE 1 APPROVED 2026-12-08 (recommended options D1–D9). GATE 2 AUTHORIZED 2026-12-08; implementation complete and qualified on the headless SDK path (Section 18). MERGED into `main` with owner authorization on 2026-12-08 ([PR #15](https://github.com/Hopeful117/reasoning-router/pull/15)). Installed locally (0.2.0) with owner authorization; Haiku 5.5 routing observed live in Desktop (Section 19). **Released** as the project's first package, Claude Desktop plugin 0.2.0, by owner declaration on 2026-12-08 (Section 20).
**Primary platform:** Claude Desktop, Code tab (Claude Code mods)
**Reference runtime:** Claude Desktop 6.28899.6, embedded Claude Code 2.1.330, Agent SDK 0.3.330. No runtime upgrade.
**Reference revision:** `origin/main` `94d6b0dd7d710be15df883049bbfebb8dfd475c8`
**Current mod:** `reasoning-router@reasoning-router-standalone` 0.1.3 (Story 0013), installed as a standalone versioned artifact outside all worktrees
**Depends on:** [ADR 0001](../decisions/0001-claude-desktop-second-platform.md) decision 8, [Story 0013](0013-claude-desktop-native-adapter-foundation.md), Story 0012 regression baseline

## 1. Objective and authorization boundary

Story 0014 evolves Claude Desktop AUTO from effort-only routing to combined model and effort routing. It keeps MANUAL as the default, keeps ADVISOR observational, and preserves the native profile whenever eligibility, capability, entitlement, or classification is uncertain.

The product objective is successful task completion with efficient total resource consumption. It is neither the lowest cost per request nor the most capable model.

On 2026-12-08 the owner authorized investigation, design, and preparation of this Story only. No implementation, installation, provider request, dependency change, commit, push, or merge is part of it. It stops at Gate 1.

## 2. Scope and non-goals

**In scope:**
- a small Anthropic model catalog and profile policy in core;
- a combined `model` and `effort` rewrite on eligible main-loop steps through the native `turn.step` contract;
- capability, entitlement, and cache guards;
- band and status text extensions;
- additions to the existing tests and qualification.

**Non-goals:**
- Fable or Mythos as targets, and `max` effort in automatic policy;
- dynamic per-step profile selection;
- remote model discovery or provider requests;
- a persistent store, telemetry database, or cache-optimization engine;
- any classifier change: the Story 0012 corpus and immutable baseline are untouched;
- OpenCode changes, a generic provider abstraction, or a UI redesign;
- claims of quality, latency, cost, or token savings.

## 3. Current implementation assessment

The Story 0013 implementation is reused as-is. Only the decision payload changes, from an effort to a profile.

| Area | Current state (0.1.3) | Change needed for 0014 |
|---|---|---|
| Classifier `src/core/classification.ts` | Shared and deterministic, protected by the regression gate | None |
| `src/core/anthropic-effort-policy.ts` | Exact `claude-opus-5-5`, level → effort, preservation reasons | Kept as the effort-only fallback; add a sibling profile policy (Section 11) |
| Modes | MANUAL default; ADVISOR after submission; AUTO opt-in; session state | Same semantics, plus a profile in the summary |
| Submission correlation (`TurnCorrelator.admit`/`startTurn`) | Single digest slot, queued or in-flight, 60 s TTL; ambiguity blocks | None |
| Native turn identity | `turnId` from `turn.start`; subagents excluded by `agentId` | None |
| Turn lifecycle | One record per main-loop turn; cleared on completion, abandonment, and `session.end` | Pin the profile at step 0; track the native model and the answering model |
| Model eligibility | Exact `e.model === "claude-opus-5-5"`; any mismatch is a sticky `MODEL_CHANGED` | Source must be an exact catalog ID; target must be enabled (Section 7) |
| Native effort safeguards | Unknown or numeric effort preserves; native `max` preserves; `ultrathink` abstains | Unchanged, applied to the whole profile |
| Native UI | `AbovePrompt` band and the `/reasoning-router` command | Show the native, recommended, and requested profile |
| Packaging | Vite library build → `dist/claude-desktop`; standalone versioned install | Version 0.2.0; add `userConfig` to `plugin.json` |
| Engine-level tests (`claude plugin test`) | 6 tests | Add profile cases (Section 12) |
| Headless qualification and fake API | 10 scenarios asserting serialized `output_config.effort` and `model` | Add scenarios; small fake-API extensions (header record, scripted 404, scripted usage) |
| `npm run qualify:claude` | Reference local regression mechanism | Same command |

The smallest change is to replace `{ effort }` with `{ model, effort }` in the step decision and pin it per turn. Correlation, the lifecycle, the UI, and qualification all stay.

## 4. Anthropic model capability inventory

**Evidence labels:**
- **D:** official Anthropic documentation, read through the Claude API reference bundled with Claude Code 2.1.330 (model table cached 2026-11-03), checked 2026-12-08.
- **L1:** the installed 2.1.330 mod API declarations.
- **L4-local:** request bodies that Claude Code 2.1.330 serialized to the local fake Messages API on 2026-12-08, with no inference.
- **O:** owner observation.

| | Haiku 5.5 | Sonnet 5.5 | Opus 5.5 | Fable 5.2 (excluded) |
|---|---|---|---|---|
| Exact ID (D) | `claude-haiku-5-5` | `claude-sonnet-5-5` | `claude-opus-5-5` | `claude-fable-5-2` |
| Claude Code alias → serialized ID (L4-local) | `haiku` → `claude-haiku-5-5` | `sonnet` → `claude-sonnet-5-5` | `opus` → `claude-opus-5-5` | Not probed |
| Effort levels (D) | `low`…`max`, default `medium` | `low`…`max`, default `high`; levels recalibrated from Sonnet 5 | `low`…`max`, default `medium` | `low`…`max` |
| Effort sent by Claude Code (L4-local) | Yes, top-level and per message | Yes, same | Yes, same | — |
| Thinking (D) | Adaptive, on by default | Adaptive; `disabled` is a 400 | Adaptive, always on | Always on |
| Context window (D) | 1M | 1M | 1M | 1M |
| List price per MTok, input / output (D) | $0.10 / $0.50 for prompts ≤ 100K; $0.50 / $2.50 beyond | $2 / $10 | $4 / $20 | $8 / $40 |
| Cache read (D) | About 0.1× input | $0.10 (0.05×) | $0.20 (0.05×) | $0.20 |
| Cache write (D) | 1.25× input (5 min), 2× (1 h) | Same | Same | Same |
| Tools and betas in Claude Code (L4-local) | Same 12 tools, thinking config, and beta set as Opus | Same | Baseline | — |
| Prior-turn thinking blocks readable by (D) | Not determined here | Opus 5.5 (Claude API, Vertex), Fable/Mythos 5.2 | Fable/Mythos 5.2 only | No earlier model |
| Refusal fallback (D) | None server-side | `fallbacks: "default"` | Server-side fallbacks | Server-side fallbacks |
| Desktop availability / account entitlement | **Unknown** | **Unknown** | **O:** in use in the owner's Desktop | **Unknown** |

**Availability and entitlement.**
- Documentation establishes API capability, not availability in Claude Desktop, the owner's plan, or the organization.
- The runtime knows of blocked models: under L1, `$.model.complete` rejects "a blocked model", and `availableModels` is a Claude Code setting.
- The mod API exposes no model catalog and no entitlement query.
- This Story therefore assumes no availability. It takes availability from an owner declaration (Section 7, D4).

**Runtime contract findings (L1).**
- `turn.step` input carries `model` "as the engine resolved it for this step (the session's, a fallback's)". `next({ ...e, model })` "names another, by an alias (`haiku`) or a full id".
- `effort` is rewritable. "A rewrite lasts one step", and effort is "absent on a model without effort".
- `TurnStepResult.usage.model` reports "which model answered". `stopReason` and `usage` are `null` when the request failed before a response.
- API error kinds: `rate_limit`, `overloaded`, and `server_error` "may clear on their own". `authentication_failed`, `billing_error`, `invalid_request`, and `model_not_found` "will not".
- `turn.complete` reason `refusal` means "refused with no fallback model to retry on".
- The native `PreModelSwitch` and `PostModelSwitch` hooks report `context_tokens`, `prompt_cache_warm` ("a switch then forfeits it"), `cache_ttl`, and `estimated_cache_write_usd`. The engine itself treats a model switch as forfeiting the warm cache. These hooks fire for session model switches, not for per-step rewrites.
- The `$.model.fork` remarks say that where a model does not take effort per message, a different level "writes the whole conversation again" into the cache.

**Local serialization findings (L4-local).** Native sessions against the fake API, with no plugin unless stated:
- The `opus`, `sonnet`, and `haiku` aliases resolve to the exact 5.5 IDs.
- All three send adaptive thinking (`display: "updates"`), the same 12 tools, and the same beta set, including `per-turn-control-2026-07-01` and `effort-2025-11-24`.
- Effort is serialized twice: as top-level `output_config.effort`, and in a per-message system message carrying `output_config`.
- With the 0.1.3 mod in AUTO (an effort `low` turn, then a `high` turn), Claude Code kept the earlier per-message effort message and appended an effort-only system message (`content: []`, `output_config.effort: "high"`). That is the documented cache-preserving form. It also changed top-level `output_config.effort`. The provider-side cache effect of that combination is not established (L5).
- In the isolated configuration, the `sonnet` alias was sent at effort `medium`, not the API's documented default `high`. Claude Code applies its own default.

## 5. Proposed model and effort mapping

This is the owner's candidate, with identifiers and capabilities verified against Section 4. Every target effort is supported by its model. It remains an **uncalibrated policy hypothesis**: Sonnet 5.5 levels are recalibrated, and Haiku 5.5's behavior in Claude Code agentic loops is unmeasured.

| Level | Target profile | Note |
|---|---|---|
| `TRIVIAL` | `claude-haiku-5-5` / `low` | |
| `SIMPLE` | `claude-haiku-5-5` / `medium` | Haiku 5.5's documented default |
| `STANDARD` | `claude-sonnet-5-5` / `medium` | Below Sonnet's documented default `high` |
| `COMPLEX` | `claude-sonnet-5-5` / `high` | |
| `ADVANCED` | `claude-opus-5-5` / `high` | |
| `EXPERT` | `claude-opus-5-5` / `xhigh` with `HIGH` confidence; `high` with `MEDIUM` | Same confidence cap as Story 0013. Never `max`. |
| `uncertain` | Preserve native model and effort | |

**Change from the owner's candidate:** EXPERT at `MEDIUM` confidence maps to `high` rather than `xhigh`. This is consistent with the accepted Story 0013 policy and with the classifier's limited high-end evidence.

**Excluded:** Fable 5.2 and `max`. Fable costs twice Opus 5.5's list price, and the documentation advises `high` as its starting point. No evidence justifies either for automatic routing.

**Effort-only fallback.** When a guard blocks a model change (Section 6) and the native model is exactly `claude-opus-5-5`, AUTO applies the accepted Story 0013 effort mapping on the native model. That is the only effort-only path already qualified. For any other native model, a blocked model change preserves the native profile.

## 6. Eligibility, guards, and fallback

The profile is decided once, at step 0 of an eligible main-loop turn. The Story 0013 conditions still apply first: positive correlation, qualified origin, main loop, and no abstention.

| Case | Outcome |
|---|---|
| MANUAL | Nothing classified; pass |
| ADVISOR | Recommend the profile and show what AUTO would do; pass |
| Uncertain or invalid classification | Preserve the native profile |
| Ambiguous or missing correlation, unqualified origin, meta, command, delivered prompt, changed text, continuation | Preserve (Story 0013) |
| Attachments (`NON_TEXT_CONTENT`), `ultrathink` (`EXPLICIT_EFFORT_REQUEST`) | Preserve |
| Subagent or auxiliary request (`agentId` present, or no record for `turnId`) | Pass unchanged |
| Native model not an exact catalog ID (Fable, Mythos, older or unknown IDs, `[1m]`-style variants) | Preserve the native profile (D7) |
| Native effort absent or numeric | Preserve (`NATIVE_EFFORT_UNKNOWN`) |
| Native effort `max` | Preserve (explicit user choice, Story 0013 D1) |
| Target model not enabled in the owner allowlist (unknown entitlement) | Effort-only fallback if native is `claude-opus-5-5`; otherwise preserve |
| Target model latched unavailable this session | Same as not enabled |
| Context estimate unknown, or above the model-switch limit (D3) | No model change: effort-only fallback if native is Opus 5.5; otherwise preserve |
| Server-side tool use (for example the advisor) observed on a main-loop step this session | No model change for the session, because advisor pairing rules are model-specific; effort-only fallback where qualified |
| Target equals the native model | Effort-only decision on that model if it is Opus 5.5; otherwise preserve (only Opus effort is qualified) |
| Target profile equals the native profile | No-op (`ALREADY_MATCHING`) |

**Runtime fallback.**
- **Native model changes mid-turn.** If `e.model` at step k differs from step 0 (a user pick or an engine fallback), stop overriding for the rest of the turn (`NATIVE_MODEL_CHANGED`).
- **Answering model differs from the requested model.** If `usage.model` shows an engine or server fallback, stop overriding for the rest of the turn (`FALLBACK_OBSERVED`).
- **Routed step fails.** If a routed step fails with no response (`stopReason` and `usage` null), or the turn ends `error` or `refusal` after a model rewrite, latch that target unavailable for the session. Later turns use the fallback rows above. By default the failed turn itself is not silently retried (D5). A Haiku 5.5 refusal has no server-side fallback, so it ends the turn `refusal` and latches.
- **Never substituted:** a model outside the catalog, a model the owner has not enabled, or a model the engine blocks.
- **Never bypassed:** native account, organization, permission, and `availableModels` restrictions. Qualification must show that the engine's own refusal is not worked around (Section 12).

**Context estimate.** This is the engine's own `context_tokens` formula applied to the last main-loop step the mod observed: input + cache read + cache creation + output tokens. It is held as one number per process, never as content. It is reset on `session.end` and on module reload, where it becomes unknown.

## 7. Entitlement source: owner allowlist

Availability cannot be discovered without a provider request. Instead, the owner declares which targets the account can use, meaning the models visible in the Desktop model picker.

The recommended mechanism is the native plugin `userConfig` (D4). Claude Code stores the fields under `pluginConfigs`, a change reloads the module, and the test kit supplies the fields to tests. The fields are:
- `enableHaiku55`, `enableSonnet55`, `enableOpus55`: booleans, default `false`;
- `modelSwitchContextLimit`: an integer token count, defaulting to the D3 value.

With every target disabled, 0.2.0 behaves exactly like 0.1.3: effort-only on native Opus 5.5. This is plugin configuration, not model configuration. It never changes the native session model and is not "persistent global model configuration".

## 8. Turn lifecycle and mode semantics

- **MANUAL** is the default: no classification, no mutation.
- **ADVISOR** runs after submission. It shows the level, confidence, recommended profile, and the decision AUTO would take with its reason. It never mutates.
- **AUTO** is an explicit session-scoped opt-in. At step 0 the decision is pinned for the turn as one of:
  - `PROFILE`: model and effort;
  - `EFFORT_ONLY`: native Opus 5.5;
  - `PRESERVE`, with a reason.

  Every later main-loop step of the same `turnId` reapplies the pinned values, because a rewrite lasts one step. There is no per-step re-selection.
- **Native model change or fallback mid-turn:** stop overriding (Section 6).
- **Mode change during an active turn (D6).** Recommended: **(a)** the pinned profile completes the turn, and the new mode applies from the next turn. This matches the existing command text "Applies from the next turn". It also avoids a mid-loop model switch, which would drop the turn's thinking blocks (Opus 5.5 blocks are unreadable by Sonnet or Haiku 5.5) and forfeit the cache inside a tool loop. Option **(b)** keeps Story 0013's behavior: leaving AUTO preserves the remaining steps, which reverts to the native model mid-turn.
- **Interruption and cleanup:** unchanged.
  - `turn.complete` (`aborted`, `error`, `refusal`, `answer`) finalizes and deletes the record.
  - A new main-loop turn evicts an abandoned record.
  - `session.end` clears the slot, records, latches, and context estimate, and resets the mode to MANUAL.

## 9. Cache and efficiency assessment

**Documented rules (D).**
- Caches are model-scoped. A model switch has no cache-preserving form: the new model writes the conversation again.
- The documentation recommends keeping the main loop on one model, and measuring "the most capable model at lower effort" before building a multi-model cascade.
- A top-level `effort` change invalidates the messages cache. The per-message effort system message avoids that on Opus, Sonnet, and Haiku 5.5 with thinking on.
- On a switch, the API drops prior-turn thinking blocks the new model cannot read (unbilled), and the messages cache changes from that point.

**Arithmetic on list prices (not measurement).** The cost of re-caching a context of C = 60K tokens. That is roughly the per-step context seen live in Story 0013 Section 22: 118,768 cache-read tokens over 2 steps.

| Event | 5-min TTL | 1-h TTL |
|---|---|---|
| Stay on a warm Opus 5.5 cache (read) | $0.012 | $0.012 |
| Switch to Haiku 5.5 (≤ 100K prompt) | $0.0075 | $0.012 |
| Switch to Sonnet 5.5 | $0.15 | $0.24 |
| Return to Opus 5.5 after its entry lapsed | $0.30 | $0.48 |

Output costs $0.02 per 1K tokens on Opus, $0.01 on Sonnet, and $0.0005 on Haiku.

At this size:
- a switch to Haiku costs about the same input as staying on Opus, and saves most of the output cost;
- a switch from Opus to Sonnet costs about $0.14 more input for that turn. It is recovered only after about 14K output tokens, plus a later return to Opus if Opus's entry lapsed.

Desktop subscription usage limits may not follow API prices. That is unknown.

**Conclusion.** The evidence justifies a minimal **model-switch guard** (D3): change model only when the context estimate is known and at or below a limit. The recommended default is **100,000 tokens**, Haiku 5.5's documented price-tier boundary.

The evidence also supports enabling the Haiku and Opus targets first, and Sonnet only by explicit owner choice (D1). Sonnet's 2× price difference from Opus 5.5 is the one most easily outweighed by cache rewrites.

This bears on Story 0013 too. Effort changes are serialized in the per-message form (L4-local), but whether the provider keeps the messages cache despite the accompanying top-level change is unverified.

**Observation during normal use.** Proportionate, with no persistence and no extra inference:
- Each turn summary adds:
  - the decision kind (`PROFILE`, `EFFORT_ONLY`, or `PRESERVE`);
  - the native and requested model and effort, and the answering model;
  - a context-estimate bucket;
  - per-turn cache read and creation sums, already observed in 0.1.3.
- Volatile session counters in `$.state`: turns with a model change, and cache-creation tokens on turns with and without a model or effort change.
- `/reasoning-router status` shows them, so the owner can compare them during ordinary use.
- A fake API cannot establish provider cache behavior, so these counters are the only cache evidence, and they are not proof of savings.

## 10. Native interface

The existing `AbovePrompt` band and `/reasoning-router` command stay, with no redesign.

- **Band detail** (one line, truncated):
  - `COMPLEX · HIGH → Sonnet 5.5 / high · requested (native Opus 5.5 / medium) · answered claude-sonnet-5-5`
  - `effort only: Opus 5.5 / high (model switch blocked: context)`
  - `preserved: <reason>`
  - ADVISOR: `after submission · recommends Haiku 5.5 / low (not applied) · AUTO would: switch | effort only | preserve`
- **Status** adds lines for: native profile, recommended profile, requested override, answering model, decision reason, enabled targets, model-switch limit, and the session counters.
- **Wording rules:**
  - "Native model" always means the Desktop picker's session model; "requested" is the per-request override.
  - No text calls a requested effort the effective provider effort.
  - The answering model is shown only when `usage.model` reported it.

## 11. Minimal implementation plan (for Gate 2, not authorized)

1. **New `src/core/anthropic-profile-policy.ts`** (pure):
   - `ANTHROPIC_MODEL_CATALOG`: exact records for the three 5.5 IDs, with supported efforts and an evidence note;
   - `ANTHROPIC_LEVEL_TO_PROFILE`;
   - `recommendAnthropicProfile(classification)`;
   - `decideAnthropicProfile({ recommendation, nativeModel, nativeEffort, enabledTargets, latched, contextEstimate, contextLimit, serverToolSeen })`, which returns `PROFILE`, `EFFORT_ONLY` (delegating to the unchanged `decideAnthropicEffort`), or `PRESERVE` with a reason.
2. **`src/adapters/claude-desktop/turn-correlation.ts`:**
   - pin the decision at step 0 and track the step-0 native model;
   - detect a native model change and an answering-model mismatch;
   - hold the session latch set, context estimate, and counters (numbers only);
   - extend `TurnSummary`.
3. **`register.ts`:** `turn.step` rewrites `{ model, effort }`, or effort only. It reads `options` from `userConfig` and observes `usage.model` and `serverToolUses`.
4. **`mode-commands.ts`, `band.ts`:** the Section 10 text.
5. **Packaging:** in `packaging/claude-desktop/…/plugin.json`, version `0.2.0` and the `userConfig` fields. In `types/index.d.ts`, the new state shape.
6. **Tests:** policy table and guard unit tests; correlation and lifecycle tests; mod tests; qualification scenarios (Section 12).
7. **Docs:** architecture, README, roadmap, and AGENTS.md ("Claude Desktop AUTO is effort-only" becomes profile routing under Story 0014).
8. **Installation:** later, by the same standalone versioned procedure (a new `0.2.0/` directory). It needs its own authorization.

There is no new dependency. `classification.ts`, the OpenCode code, the regression corpus, and the baseline are unchanged.

## 12. Qualification plan

This reuses `npm run qualify:claude`, the engine test kit, and the local fake API. There is no new harness and no paid request.

**Fake API extensions (small):**
- record the `anthropic-beta` header (authorization headers are never recorded);
- optionally answer 404 `not_found_error` for a configured model;
- optionally report scripted usage (a large cache read, a different answering model).

**Engine-level mod test additions:**
- all six mapping rows plus `uncertain`, through the wired hooks, checking the model and effort the engine receives;
- a subagent step left untouched;
- a native model change at step k preserves the rest of the turn;
- a `usage.model` mismatch preserves the rest of the turn;
- allowlist off gives effort-only on Opus and preserves on other models (using `test(name, { options }, body)`);
- a context estimate above the limit, or unknown, gives no model change;
- a mode change mid-turn behaves per D6;
- after a failed routed step the target is latched, and the next turn is not model-routed.

**Headless scenario additions** (the existing ten are retained):

| Scenario | Assertion |
|---|---|
| AUTO profile on a tool turn | Every request serialized `model: claude-haiku-5-5`, `effort: low` |
| Rewrite equivalence | A rewritten request's thinking config, tool list, effort placement, and beta header equal those of a native `--model claude-haiku-5-5` session |
| Each enabled mapping row (3 representative prompts) | Serialized model and effort match the table |
| MANUAL and ADVISOR | Native model and effort on every request |
| Uncertain, `ultrathink`, native `max`, non-catalog native model | Native profile serialized |
| Target disabled | Effort-only on Opus (`model` unchanged) |
| Target unavailable (fake 404) | Turn outcome recorded; next turn not model-routed |
| Engine restriction (`availableModels` in the isolated settings excludes the target) | The engine's refusal stands; no other model is substituted; the fail-open outcome is recorded. *Amended by observation (Section 18): the engine itself substitutes the session model; the mod never requests the target and latches it.* |
| Context guard (scripted usage above the limit) | Next turn has no model change |
| Interruption, `/clear` | Record finalized `aborted`; MANUAL after `/clear` |
| Commands | No Messages request |

**Negative controls:**
- **New:** remove the model rewrite and keep effort. The profile scenario must fail on `model`.
- **Retained:** effort rewrite disabled, and the 0.1.2 lifecycle. Both must still fail.

**Evidence boundary.** This establishes the engine hook chain and local serialization. It does not establish Desktop app behavior, account entitlement, provider acceptance of the rewritten model, provider cache behavior, or task-completion quality.

## 13. Acceptance criteria (proposed)

1. `classification.ts`, the Story 0012 corpus, the immutable baseline, and the benchmark are unchanged and pass. OpenCode code and tests are unchanged and pass.
2. The core profile policy is pure, imports no platform types, and covers six levels plus `uncertain` using exact catalog IDs only.
3. MANUAL is the default and never classifies or mutates. ADVISOR never mutates. Both are shown by identical `next` arguments and native serialized profiles.
4. AUTO rewrites model and effort only when every Section 6 condition holds. It pins the profile at step 0 and reapplies it on every eligible main-loop step of the turn.
5. Every Section 6 preserve and fallback row has a test. No unqualified or unenabled model is ever requested. Engine and organization restrictions are never bypassed.
6. With every target disabled, behavior equals 0.1.3 (effort-only on native Opus 5.5), as shown by the existing scenarios.
7. A native model change, an answering-model mismatch, the failure latch, and a mode change all behave per Section 6 and D6.
8. The model-switch guard holds: no model change when the context estimate is unknown or above the configured limit.
9. No raw prompt, digest after consumption, or transcript content is retained. The context estimate and counters are numbers only, and volatile.
10. The band and status distinguish the native, recommended, and requested profiles and the answering model. They never present a requested effort as provider-effective.
11. `npm test`, typecheck, build, benchmark, and `npm run qualify:claude` pass. The new negative control fails, and both retained negative controls fail.
12. Claims stay within the Section 12 evidence boundary.

## 14. Risks and limitations

- **Entitlement:** an enabled target may still be unavailable (plan, organization, region). The latch limits the damage to one failed turn, and D5 could remove even that.
- **Haiku 5.5 quality** inside Claude Code agentic loops is unmeasured. A TRIVIAL or SIMPLE misclassification sends real work to Haiku, and the classifier is not production-qualified (Stories 0007/0008).
- **Thinking continuity:** switching model between turns drops prior-turn thinking blocks the new model cannot read.
- **Cache:** switching forfeits the model-scoped cache. The guard limits this but does not measure it. Subscription usage limits may not follow list prices.
- **Fast mode:** whether a fast-mode session's `speed` survives a rewrite to Haiku or Sonnet is unknown. Implementation must check the contract and preserve the native profile if fast mode is detectable; otherwise it records the risk.
- **First turn after start or reload:** the context estimate is unknown, so that turn never switches model.
- **Early-access mod API:** the contract may change. The adapter stays pinned to 2.1.330 and fails open.
- **Compaction and auxiliary requests** are not main-loop `turn.step` calls and are not routed. Qualification cannot trigger compaction.

## 15. ADR assessment

[ADR 0001](../decisions/0001-claude-desktop-second-platform.md) decision 8 already permits model selection "as a request-scoped AUTO parameter". It requires separate authorization (this Story) and "its own capability and cost evidence" (Sections 4 and 9). Decision 7 covers exact-target qualification and fail-open behavior.

**No new ADR is required.** At implementation:
- add a dated decision-record line to ADR 0001 stating that Story 0014 exercises decision 8, with an owner allowlist and a model-switch guard;
- amend the AGENTS.md bullet "Claude Desktop AUTO is effort-only".

If the owner treats the `userConfig` allowlist as a significant architectural choice, a short ADR 0002 can record it instead.

## 16. Owner decisions requested at Gate 1

| # | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | Mapping and initially enabled targets | (a) Section 5 table, all three targets enabled by default; (b) Section 5 table, targets off by default and enabled by the owner; (c) Haiku tier only | **(b)**: the owner enables Haiku and Opus first, and Sonnet only by explicit choice (Section 9) |
| D2 | Direction | (a) bidirectional within the enabled targets; (b) never above the native model's tier | **(a)**, consistent with Story 0013 D1; the allowlist bounds cost escalation |
| D3 | Model-switch guard | (a) none; (b) a context limit L, with no switch when the estimate is unknown; (c) switch only on a session's first turn | **(b)**, with L = 100,000 tokens, configurable |
| D4 | Entitlement source | (a) `userConfig` allowlist; (b) `/reasoning-router allow <model>` stored in `$.store`; (c) assume documented availability | **(a)**; (c) is rejected as unverifiable |
| D5 | Unavailable target | (a) session latch only; (b) latch plus one native retry inside the step when no chunk was yielded | **(a)** now; (b) only if qualification proves a second `next` is safe and the failure is detectable before any output |
| D6 | Mode change mid-turn | (a) the pinned profile completes the turn; (b) revert to native for the remaining steps (0.1.3 behavior) | **(a)** |
| D7 | Eligible native source models | (a) the three 5.5 catalog IDs only; (b) also route away from Fable/Mythos | **(a)**: a native Fable choice is preserved |
| D8 | Effort-only fallback scope | (a) native Opus 5.5 only (already qualified); (b) also qualify Sonnet and Haiku effort-only | **(a)** |
| D9 | Version and delivery | 0.2.0 on a Story branch; installation under a separate operational authorization | As stated |

## 17. Gate status

- **Gate 1:** approved by the owner on 2026-12-08, with the recommended option for every decision:
  - D1 (b): targets off by default; the owner enables Haiku and Opus first, Sonnet by explicit choice;
  - D2 (a): bidirectional within enabled targets;
  - D3 (b): model-switch context limit of 100,000 tokens, configurable, no switch when the estimate is unknown;
  - D4 (a): `userConfig` allowlist;
  - D5 (a): session latch only;
  - D6 (a): the pinned profile completes the turn;
  - D7 (a): the three 5.5 catalog IDs only as native sources;
  - D8 (a): effort-only fallback on native Opus 5.5 only;
  - D9: version 0.2.0, with installation under a separate operational authorization.
- **Gate 2 (implementation):** authorized by the owner on 2026-12-08. Implementation complete; validation in Section 18.
- **Delivery:** committed and merged into `main` with owner authorization on 2026-12-08 ([PR #15](https://github.com/Hopeful117/reasoning-router/pull/15), merge commit `236da14`; CI `validate` passed).
- **Section 18 deviations 1 and 2:** accepted by the owner on 2026-12-08. An answering-model mismatch latches the target. The residual risk is accepted: at most one request with the native model and the profile effort, before the latch.
- **Installation of 0.2.0:** authorized and performed on 2026-12-08 (Section 19). The 0.1.3 artifact is kept read-only for rollback.

## 18. Gate 2 implementation and evidence record

**Changed files.**
- **Core (pure):** `src/core/anthropic-profile-policy.ts` (new). It holds the catalog of the three 5.5 IDs, the Section 5 table, `recommendAnthropicProfile`, and `decideAnthropicProfile`. The effort-only fallback delegates to the unchanged `decideAnthropicEffort`.
- **Adapter:**
  - `src/adapters/claude-desktop/routing-config.ts` (new): `userConfig` → `RoutingConfig`. A target is enabled only for the value `true`. A limit outside 0–1,000,000 or not an integer falls back to 100,000.
  - `turn-correlation.ts`: decision pinned at step 0, latch, context estimate, server-tool flag, session counters.
  - `register.ts`: reads `options` and rewrites `{ model, effort }` or effort only.
  - `mode-commands.ts`: status and band text (the band reuses `describeSummary`, so `band.ts` is unchanged).
- **Packaging:** `plugin.json` 0.2.0 with the four `userConfig` fields; `types/index.d.ts`.
- **Tests:**
  - `tests/core/anthropic-profile-policy.test.ts` and `tests/claude-desktop-profile-routing.test.ts` (new);
  - correlation, effort-step, and register tests updated;
  - 4 new engine mod tests;
  - fake API extended (beta header, 404 for configured models, scripted usage and answering model);
  - 9 new headless scenarios.
- **Unchanged:** `classification.ts`, the Story 0012 corpus and baseline, OpenCode code. No dependency was added.

**Deviations and interpretations for owner review.**
1. **An answering-model mismatch also latches the target (D5 interpretation).** The plan latched only on `error`/`refusal`. Qualification showed that an `availableModels` restriction ends the turn `answer`, with the session model answering. Without a latch, every later turn would request the target again. AUTO now latches a profile target whenever `usage.model` differs from it. An effort-only turn that sees a different model stops but latches nothing.
2. **`availableModels` behavior differs from the Section 12 expectation.** On 2.1.330, a user-level `availableModels: ["opus"]` makes the engine replace a mod's `haiku` rewrite with the session model, keeping the rewritten effort. No request named the target, so the restriction is not bypassed. But the first routed step goes out as *native model + profile effort* (`claude-opus-5-5`/`low` in the scenario). On native Opus 5.5 that is a qualified effort; on a native Haiku or Sonnet session it would be one unqualified effort-only request before the latch. Residual risk, accepted by the owner on 2026-12-08 together with deviation 1.
3. **No separate no-response latch.** A routed turn that fails without a response ends `error` and is latched at `turn.complete`. An interruption (also null usage) ends `aborted` and does not latch. A provider 404 on the target was observed to end the turn `error` after the engine's own retry; both requests named the target.
4. **Fast mode is not detectable.** `turn.step` in 2.1.330 exposes no speed or fast-mode field, so a fast-mode session cannot be preserved. Section 14's risk stands, unmitigated.
5. **Context estimate** is shown as a number at decision time, not a bucket.
6. **Mapping rows are split by test level.** All six levels, `uncertain`, allowlist-off on non-Opus natives, and the context guards are covered by repository tests through the real `register` wiring. The engine mod tests cover the Haiku profile, allowlist off, fallback with a mid-turn mode change (D6), and the error latch.

**Validation (2026-12-08, Claude Code 2.1.330).**

| Check | Result |
|---|---|
| `npm test` | 162/162 pass |
| `npm run typecheck`, `npm run build` | Clean |
| `npm run benchmark` | No regressions; historical artifacts unchanged |
| `npm run qualify:claude` | `QUALIFICATION PASSED`: validate PASS, mod tests 10/10, 19/19 scenarios (10 retained, 9 new) |
| `git diff --check` and untracked whitespace | Clean |

**New headless scenarios** (local fake API, isolated config, dummy key):

| Scenario | Observed |
|---|---|
| AUTO tool turn (README) with all targets on | Every request `claude-haiku-5-5`/`medium`. Thinking config, `output_config`, tool list, and beta set equal a native `--model claude-haiku-5-5` session's. Status steps match requests. |
| COMPLEX prompt | `claude-sonnet-5-5`/`high` |
| ADVANCED prompt from a native Haiku 5.5 session | `claude-opus-5-5`/`high`; the MANUAL turn before stayed on Haiku |
| Haiku not enabled | Effort-only `claude-opus-5-5`/`low`, "target not enabled" |
| No warm-up turn | Effort-only, "context unknown" |
| Scripted cache read of 150,000 tokens | Effort-only, "context above limit" |
| Scripted answering model `claude-sonnet-5-5` | First request Haiku, then native `claude-opus-5-5`/`medium`; "stopped: answering model differed" |
| Fake 404 for Haiku | Routed turn ends in error; next turn effort-only, "target unavailable this session", "unavailable targets Haiku 5.5" |
| `availableModels: ["opus"]` | No request names Haiku; routed and next turns `claude-opus-5-5`/`low`; target latched |

Retained scenarios were updated for the new text. The unsupported-model scenario now uses the non-catalog `claude-opus-5`, because Sonnet 5.5 is a catalog model.

**Negative controls** (sabotaged copies of the built artifact, staged outside the repository, run with `RR_PLUGIN_DIR`):
- **Model rewrite removed, effort kept (new):** mod tests 7/10. 5 scenarios fail on `model`: the profile, Sonnet, Opus-upgrade, fallback, and 404 scenarios. The qualification fails as required. The `availableModels` scenario still passes there, because it cannot tell a missing rewrite from an engine substitution. The profile scenarios carry that check.
- **Effort rewrite removed (retained):** mod tests 5/10, 9 scenarios fail, including the Story 0013 AUTO scenario (`medium,medium`).
- **0.1.2 admission lifecycle (retained):** mod tests 4/10. Every correlation-dependent scenario fails.

**Evidence boundary.**
- **Established:** the engine hook chain (mod tests), and the model and effort the headless SDK path serializes against a local fake API, on 2.1.330.
- **Not established:**
  - Desktop app runtime and rendering;
  - account entitlement to each target;
  - provider acceptance of a rewritten model;
  - provider cache behavior and cost;
  - Haiku 5.5 task quality inside agentic loops.
- The session counters are observations, not proof of savings.
- Section 19 records later owner-led Desktop observations that narrow this boundary for Haiku 5.5.

**Remaining owner-led steps:**
- ~~commit, PR, and merge~~: done 2026-12-08 (PR #15);
- ~~installation of 0.2.0~~: done 2026-12-08 (Section 19).

After installation, the targets stay off until the owner enables them in the plugin's configuration.

## 19. Installation and Desktop observations (2026-12-08)

**Installation (owner-authorized).**
- Built from `main` at `e14f8fd` with `npm ci && npm run build:claude`. `npm run qualify:claude` passed on that exact build before staging.
- Staged as a new read-only versioned directory in the standalone local marketplace, with a provenance file holding the file hashes. The marketplace source was switched from 0.1.3 to 0.2.0, then `claude plugin update` ran. The 0.1.3 artifact is kept read-only for rollback.
- `claude plugin validate` passed on the installed directory.
- With no plugin configuration, the owner checked `/reasoning-router status` in Desktop: all targets off.
- At the owner's request, Haiku 5.5 and Opus 5.5 were then enabled in the plugin's `userConfig`, and Sonnet 5.5 stayed off. Desktop status showed `Haiku 5.5 on, Sonnet 5.5 off, Opus 5.5 on`. The options of an installed plugin are read under the key `<name>@<marketplace>`.

**Observed live AUTO turns** (owner-run, Claude Code 2.1.330 in the Desktop Code tab, native session model `claude-opus-5-5`; values from `/reasoning-router status`, prompt-free):

| Turn | Decision shown | Observation |
|---|---|---|
| `hi` in a long session | TRIVIAL · HIGH → recommends Haiku 5.5 / low; **effort only: Opus 5.5 / low (model switch blocked: context above limit)** | Context estimate 229,858 tokens at decision; answering model `claude-opus-5-5`; correlated queued; ended answer |
| First turn of a new session | preserved: uncertain classification | Answering model `claude-opus-5-5`; correlated queued; cache written 23,800 tokens |
| `hi`, next turn of that session | TRIVIAL · HIGH → **Haiku 5.5 / low requested (native Opus 5.5 / medium)**, 2/2 steps overridden | Context estimate 58,425 tokens at decision; **answering model `claude-haiku-5-5`**; cache read 59,781 / written 60,668 tokens over 2 steps; correlated queued; ended answer; unavailable targets none |

**What this establishes.**
- **Desktop runtime:**
  - the 0.2.0 mod loads and reads its options;
  - turns correlate inside the app (`correlated queued`), and the queued correlation of the Story 0013 Section 5 amendment works there;
  - the D3 context guard and the uncertain-classification preserve act on real turns;
  - the pinned profile is reapplied on every step of a turn.
- **For Haiku 5.5:**
  - **account entitlement** for this owner's account;
  - **provider acceptance** of the rewritten model. The answering model comes from the API's `usage.model`, so the provider reports it, not the router.
- **Cache:** the model-switch turn wrote about 60.7K cache tokens, roughly the whole conversation, as Section 9 expected for a model-scoped cache.
- **Origin:** the last probe in that session recorded origin `composer`. Story 0013 had observed `sdk`. Both origins are qualified, so this needs no change.

**Still not established.**
- The provider-applied effort: `low` is requested and serialized, and provider-side reasoning depth is unverified.
- Haiku 5.5 task quality on real work, and the net cost or quota effect of switching.
- Opus 5.5 as a target from another native model, and Sonnet 5.5 in any form.
- The fast-mode interaction.
- Behavior on Claude Code versions other than 2.1.330.
- Single observations only; no measurement.

## 20. First package release (2026-12-08)

The owner declared 0.2.0 the project's first published package.

- **Artifact:** the plugin built from `main` at `e14f8fd` and qualified on that build (Section 19). Later commits change documentation only.
- **Distribution:** built from this repository and installed through a local directory marketplace (README, "Installing the Claude Desktop plugin"). Not published to npm or to a public plugin marketplace. With owner authorization, the annotated tag `claude-desktop-v0.2.0` was created on `e14f8fd` and a [GitHub release](https://github.com/Hopeful117/reasoning-router/releases/tag/claude-desktop-v0.2.0) was published on 2026-12-08, without attached assets.
- **Evidence boundary:** unchanged from Sections 18 and 19. The release is not a claim of provider-applied effort, quality, cache or cost effects, or support beyond Claude Code 2.1.330.
- **Known issue:** the bundled `marketplace.json` entry still describes AUTO as effort-only; `plugin.json` is correct. Fixed in plugin 0.2.1 (metadata only).

**Plugin 0.2.1 (2026-12-08).** Built from `main` at `56820cc` and qualified on that build. Only `plugin.json` (version) and the marketplace description differ from 0.2.0; the mod code, hooks, and types are byte-identical. Installed as a new read-only versioned directory in the standalone local marketplace (0.2.0 kept for rollback) and checked by the owner in Desktop with `/reasoning-router status`, without inference. Tagged `claude-desktop-v0.2.1` with a [GitHub release](https://github.com/Hopeful117/reasoning-router/releases/tag/claude-desktop-v0.2.1).

