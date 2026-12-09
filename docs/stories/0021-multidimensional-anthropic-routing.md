# Engineering Story 0021 — Multidimensional Anthropic Routing

**Status:** GATE 1 APPROVED 2026-12-09 (decisions D1–D9 as recommended; Section 11). GATE 2 AUTHORIZED 2026-12-09: implemented and validated (Section 12). ACCEPTED by the owner 2026-12-09, including the AC1 clarification (Section 13). MERGED to `main` 2026-12-09 via PR #42 (merge commit `7eaf0f0`). RELEASED in Claude Desktop plugin 0.4.0 on 2026-12-09.
**Initiative:** Task Intelligence & Routing Quality (owner-approved roadmap, 2026-12-09, step 2)
**Platforms:** Claude Desktop (Anthropic provider policy and its Desktop adapter wiring). OpenCode unchanged.
**Reference revision:** `origin/main` `ea250db`. Reference classifier and assessment: Stories 0019 and 0020, released in Claude Desktop plugin 0.3.2. Reference policy: Stories 0013 and 0014.
**Depends on:** [ADR 0001](../decisions/0001-claude-desktop-second-platform.md), [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md) decision 5, [Story 0014](0014-anthropic-model-effort-routing.md), [Story 0019](0019-reasoning-demand-quality.md), [Story 0020](0020-level-projection-corrections.md)

## 1. Objective and authorization boundary

The owner-approved roadmap (2026-12-09) has four steps:

1. Story 0019 Shared Reasoning Demand.
2. **Multidimensional Anthropic Routing (this Story).**
3. Multidimensional OpenAI Routing.
4. Routing Effectiveness & Semantic Assessment.

The goal is reliable task completion with efficient total resource use, not systematically the cheapest or the strongest profile.

Claude Desktop AUTO and ADVISOR currently derive both model and effort from one value, the six-level projection, through a fixed table (`ANTHROPIC_LEVEL_TO_PROFILE`). The level mixes three things the shared assessment now reports separately:

- deliberation (`reasoningDemand`);
- breadth (`scope`);
- consequences (`risks`).

This Story migrates the Anthropic policy to those dimensions, as ADR 0002 decision 5 foresees. Model and effort are then chosen independently: effort from deliberation, and the model from capability need.

Authorized now: investigation, design, and this proposal. Not authorized:

- implementation;
- commits, pushes, and merges;
- installation and releases;
- provider requests.

The Story stops at Gate 1.

## 2. Scope, non-goals, and deferred work

**In scope:**

- **Recommendation function.** A new Anthropic recommendation function that takes the shared `TaskAssessment` (Section 4), in `src/core/anthropic-profile-policy.ts`.
- **Effort-only fallback.** The fallback on native Opus 5.5 follows the same effort rule (D5).
- **Desktop adapter.** It passes the assessment it already computes, instead of only the classification projection.
- **Diagnostics.** The reasoning demand is added to the turn summary, the band detail, and `/reasoning-router status` (D7).
- **Tests and qualification.** Policy invariant tests, updated adapter tests, and qualification scenarios.

**Unchanged:**

- **Shared assessment.** The shared assessment and `classify()`, with no change to levels, dimensions, or schema.
- **Turn rules.** Every Story 0014 guard and lifecycle rule:
  - the owner allowlist (`userConfig`, all targets off by default);
  - the model-switch context guard, the server-tool guard, and unavailability latches;
  - the mid-turn native-model-change and fallback stops;
  - the step-0 pin;
  - the never-Fable and never-`max` rules;
  - preservation of an explicit native `max`;
  - attachments and `ultrathink` abstentions.
- **Modes.** MANUAL, ADVISOR, and AUTO semantics.
- **The model catalog**, its exact IDs, and supported efforts.
- **OpenCode.** OpenCode AUTO effort mapping, OpenAI ADVISOR, and every OpenCode file.

**Non-goals:**

- **Multidimensional OpenAI routing.** It is the next roadmap Story.
- **Model availability.** No new model, no automatic discovery of model availability, and no substitution of a non-enabled target by another one.
- **No intra-turn re-selection.** There is no per-step routing.
- **No calibration.** No calibration campaign, owner labeling, measurement of provider quality, cost, or latency, and no paid inference.
- **Assessment unchanged.** No change to the assessment's semantics: defects found there are recorded for a separate Story.

**Deferred:**

- **Escalation when Sonnet is off.** Escalating to the next enabled stronger model when the recommended target is not enabled. Today a non-enabled target falls back to effort-only on native Opus 5.5 or preserves.
- **Effectiveness measurement.** Opt-in, prompt-free measurement is roadmap step 4.

## 3. Current state (repository evidence)

- **Recommendation path.** `turn-correlation.ts` calls `assessWithProjection()` and keeps only `classification`. It then calls `recommendAnthropicProfile(classification)`.
  - The model and effort come from `ANTHROPIC_LEVEL_TO_PROFILE`.
  - The effort-only fallback comes from Story 0013's `ANTHROPIC_LEVEL_TO_EFFORT`, which is level-based.
- **Effort labels are already model-relative.**
  - SIMPLE is Haiku 5.5 / `medium` (Haiku's documented default) in the profile table, but `low` on native Opus 5.5 in the effort-only table.
  - STANDARD is Sonnet 5.5 / `medium`, below Sonnet's documented default `high`.
- **Corpus evidence.** On the non-held-out corpora (V1.2 calibration 140 and Story 0012 20; 115 classified), the level and the dimensions disagree in a few places:
  - 7 COMPLEX records have **moderate** demand: their COMPLEX comes from breadth or one constraint, not deliberation, yet they get effort `high`;
  - 2 STANDARD records have **high** demand (an open decision to determine), yet they get `medium`;
  - 1 COMPLEX record has **very_high** demand (rigor), yet it is capped at Sonnet;
  - every ADVANCED and EXPERT record has at least one engaged risk, and no non-ADVANCED/EXPERT record does.

  So engaged risk is what currently selects Opus.
- **Breadth and effort.** Breadth currently raises effort through the level. Effort applies to every step of a turn, so on long multi-component tool loops a level raised by breadth multiplies per-step deliberation that the task may not need.
- **Owner configuration.** The owner's configuration (Haiku 5.5 and Opus 5.5 enabled, Sonnet off, native Opus 5.5) makes Sonnet-target turns fall back to effort-only on Opus. So for the owner, most visible changes are Opus effort changes.

## 4. Design

### 4.1 Policy input

The policy reads, from one `TaskAssessment`:

- `status`;
- `reasoningDemand`;
- `taskType`;
- `scope`;
- `risks`;
- `confidence`;
- the `level` projection, for the `xhigh` gate only (D4).

`status: "uncertain"` or a malformed assessment abstains, exactly as today (`UNCERTAIN`, `INVALID_CLASSIFICATION`). The policy module may import task-assessment types: ADR 0002 forbids only the reverse direction.

### 4.2 Model: capability need (D2)

Take the strongest of three requirements:

1. **Deliberation base:**
   - `minimal` or `low` → Haiku 5.5;
   - `moderate` or `high` → Sonnet 5.5;
   - `very_high` → Opus 5.5.
2. **Execution floor:** Sonnet 5.5 when `taskType` is `implement` or `debug` (workspace-changing agentic work), or when `scope` is `multicomponent`. Haiku 5.5's reliability in Claude Code agentic tool loops is unmeasured (Story 0014 Section 5). A failed or redone turn costs more than the cheaper model saves.
3. **Consequence floor:** Opus 5.5 when any risk is engaged (security, data loss, correctness, concurrency, distributed). This reproduces today's Opus selection exactly (Section 3), now stated as a rule about consequences instead of a level.

### 4.3 Effort: deliberation, model-relative (D3)

| Reasoning demand | Haiku 5.5 | Sonnet 5.5 | Opus 5.5 (profile and effort-only) |
|---|---|---|---|
| `minimal` | `low` | `low` | `low` |
| `low` | `medium` | `low` | `low` |
| `moderate` | — | `medium` | `medium` |
| `high` | — | `high` | `high` |
| `very_high` | — | — | `high`; `xhigh` only under D4 |

- **Breadth and risk never change effort.** They select the model.
- **Haiku `low` → `medium`.** This keeps today's SIMPLE behavior on Haiku, Haiku's documented default.
- **Other cells.** Every other cell keeps today's value wherever demand and level agree.
- **Never `max`.** Every effort is supported by its model.

### 4.4 `xhigh` gate (D4)

`xhigh` requires `very_high` demand **and** the EXPERT projection with HIGH confidence. That is today's gate, so this Story adds no new `xhigh` exposure. The high end has no reference coverage. One calibration record shows why the gate matters: a long French CI-debugging brief has `very_high` demand from a rigor driver at HIGH confidence, and would otherwise reach `xhigh`.

### 4.5 Effort-only fallback (D5)

When a guard blocks a model change, or the target equals the native model, the effort-only path on native Opus 5.5 uses the Opus column of Section 4.3. That replaces the Story 0013 level table, so the two paths cannot disagree. Every other native model still preserves, as in Story 0014 D8.

### 4.6 Module changes (D6)

- **`anthropic-profile-policy.ts`.** It gains the dimension-based recommendation (Sections 4.2–4.5), with the same output type as today's `recommendAnthropicProfile` (profile, fallback effort, level, confidence). `decideAnthropicProfile` and every guard stay unchanged.
- **Retired tables.** `ANTHROPIC_LEVEL_TO_PROFILE`, `ANTHROPIC_LEVEL_TO_EFFORT`, and the level-based recommendation functions are removed with their tests. `decideAnthropicEffort` and the catalog stay. Rollback is the previous plugin version, not a hidden switch.
- **`turn-correlation.ts`.** It passes `assessment` to the policy and records `reasoningDemand` in the turn summary.
- **Display (D7).**
  - The band detail and `/reasoning-router status` show the demand next to the level, for example `COMPLEX · HIGH · demand moderate → Sonnet 5.5 / medium`.
  - No driver text or prompt-derived content is shown.

### 4.7 Design-time measurement (prototype, not committed)

The candidate was prototyped as a throwaway script against the non-held-out corpora and the Story 0019 and 0020 task families. Nothing was committed or kept.

**Corpora (115 classified records):**

| Outcome | Records |
|---|---|
| Unchanged | 103 |
| COMPLEX with moderate demand: Sonnet `high` → `medium` (Opus effort-only `high` → `medium`) | 7 |
| STANDARD with high demand (open decision): Sonnet `medium` → `high` (Opus effort-only `medium` → `high`) | 2 |
| Mechanical rename continuation: Sonnet `medium` → `low` (Opus effort-only `medium` → `low`) | 1 |
| COMPLEX with very_high demand (rigor): Sonnet `high` → Opus `high` | 1 |
| TRIVIAL fact with low demand: Haiku `low` → `medium` (Opus effort-only unchanged, `low`) | 1 |

No model is lowered, no new `xhigh` is reached, and status and abstention are identical.

**Task families (25 classified):**

| Request | Today | Proposed |
|---|---|---|
| Fix the typo in the README. | Sonnet / `medium` | Sonnet / `low` |
| Rename getUser to fetchUser across all 40 files in the repository. | Sonnet / `medium` | Sonnet / `low` |
| Rename the auth module's config keys to snake_case. | Sonnet / `medium` | Sonnet / `low` |
| Compare Postgres and DynamoDB for our ingestion pipeline. | Sonnet / `high` | Sonnet / `medium` |
| Add an authentication check to the export endpoint. | Opus / `high` | Opus / `medium` |
| Write a script that deletes the legacy tables. | Opus / `high` | Opus / `medium` |
| Prove that this lock-free queue is linearizable. | Sonnet / `high` | Opus / `high` |
| Formally verify the lease protocol's mutual exclusion. | Sonnet / `high` | Opus / `high` |
| Quelle commande Linux affiche l'espace disque disponible ? | Haiku / `low` | Haiku / `medium` |

The other 16 are unchanged. Examples:

- `Thanks!`: Haiku / `low`.
- Security audit: Opus / `high`.
- Race-condition fix: Opus / `high`.
- The distributed-lease audit: Opus / `high`, because its MEDIUM confidence keeps it from `xhigh`.

**Qualification prompts:**

| Prompt | Today | Proposed |
|---|---|---|
| `README_PROMPT` | Haiku / `medium` | Haiku / `medium` |
| `ADVANCED_PROMPT` | Opus / `high` | Opus / `high` |
| `COMPLEX_PROMPT` (refactor across services with migrations and rollback; moderate demand) | Sonnet / `high` | Sonnet / `medium` |

## 5. Architecture review (ADR 0002 decision 8)

| Item | Assessment |
|---|---|
| Shared responsibilities | None changed. The assessment is consumed as is |
| Provider-specific responsibilities | The Anthropic mapping from dimensions to model and effort, in the Anthropic policy module only. Model IDs and effort values stay there |
| Platform-specific responsibilities | The Desktop adapter passes the assessment it already computes and displays the demand |
| Required native capabilities | None new. Same `turn.step` model and effort rewrite as Story 0014 |
| Behavior when unavailable | Unchanged fail-open: uncertain or invalid assessment, guard blocks, and errors preserve or fall back exactly as in Story 0014 |
| Compatibility for existing users | MANUAL: unchanged. ADVISOR shows the new recommendation. AUTO applies it within the same allowlist and guards. No configuration change. Reaching Desktop users requires a plugin release (D8) |

## 6. Impact by policy

| Policy | Impact |
|---|---|
| OpenCode AUTO effort | None |
| OpenAI ADVISOR | None |
| Claude effort-only (native Opus 5.5) | Effort follows demand: lower for moderate-demand broad work and mechanical edits; higher for open-decision explanations |
| Claude profile | Same model selection except rigor tasks (Sonnet → Opus); effort as above |

## 7. Acceptance criteria

1. **AC1 — Independent selection.**
   - Effort is a function of reasoning demand and the selected model only.
   - The model is a function of demand, task type, scope, and engaged risks.
   - Property tests show that breadth alone and engaged risk alone never change effort, and that higher demand never lowers model or effort, everything else equal.
2. **AC2 — Safety rules.**
   - Only catalog IDs; never Fable, never `max`.
   - Every selected effort is supported by its model.
   - An engaged risk always selects Opus 5.5.
   - `xhigh` only under D4.
   - Uncertain or invalid input abstains.
   - Every Story 0014 guard, latch, pin, and fallback test passes unchanged.
3. **AC3 — Design reproduced.** Every Section 4.7 outcome holds as a regression test: the task families, the qualification prompts, and the corpus change counts.
4. **AC4 — Fallback consistency.** The effort-only effort on native Opus 5.5 equals the Opus profile effort for every assessed input.
5. **AC5 — Boundaries.**
   - No change to the assessment, `classify()`, OpenCode files, or the OpenAI policies.
   - The import-boundary test passes.
   - Projection equivalence holds.
   - No new dependency or `userConfig` field.
6. **AC6 — Corpus regression.**
   - Every per-record model or effort change on the V1.2 calibration and Story 0012 corpora is listed and attributed to a Section 4 rule.
   - The held-out partition is run once after implementation as a regression check and never used for tuning.
7. **AC7 — Repository checks.** All of these pass:
   - `npm test`;
   - typecheck;
   - build;
   - `npm run benchmark`;
   - `npm run qualify:claude` on 2.1.330 and 2.1.335, with scenarios updated for the new expectations, one added scenario showing breadth with effort `low`, and negative controls kept meaningful;
   - `git diff --check`.
8. **AC8 — Documentation.**
   - The Story records the measured impact.
   - Architecture, roadmap, README, and changelog describe the behavior change without accuracy or savings claims.

## 8. Validation plan

```sh
npm test
npm run typecheck
npm run build
npm run benchmark
CLAUDE_BIN=<2.1.330 and 2.1.335 binaries> npm run qualify:claude
git diff --check
```

- **Corpus comparison.** A per-record comparison against `main` of the recommended profile and fallback effort. Its output goes outside tracked data and is deleted.
- **No paid inference.** Qualification uses the existing fake-API harness, with a dummy key.
- **No OpenCode runtime.** OpenCode is not launched: its files are unchanged.
- **Desktop check.** It is owner-led, after a separately authorized release.

## 9. Risks

- **Lower effort on broad or risky work.** This is the main behavior change. Two cases:
  - multi-component work with moderate demand goes from Sonnet `high` to `medium` (Opus effort-only likewise);
  - risky moderate-demand implementation goes from Opus `high` to `medium`.

  It follows the approved semantics: breadth and consequences select the model, and deliberation selects effort. But a turn that needed more deliberation could take longer or fail. Mitigations:
  - the model floors keep Sonnet or Opus;
  - D3 options (b) and (c) are available if the owner prefers effort floors;
  - users keep MANUAL, `ultrathink`, and an explicit native `max`.
- **Assessment errors now matter more.** Demand is an uncalibrated hypothesis (Story 0019). Its errors now affect effort directly, where before the level masked some of them. The corpus changes are few and attributable (Section 4.7).
- **Haiku effort raise.** One trivial fact question goes from Haiku `low` to `medium`. The cost is small, and it matches Haiku's documented default.
- **Owner configuration.** With Sonnet off, the profile changes surface as effort-only changes on native Opus 5.5.
- **Cache effects are unmeasured.** A provider-side effort change keeps the per-message form of Story 0014 Section 9. The model-switch frequency is unchanged except for rigor tasks.

## 10. Owner decisions requested at Gate 1

| # | Decision | Options | Recommended |
|---|---|---|---|
| D1 | Policy input | (a) assessment dimensions (Section 4.1); (b) keep level for the model and use demand for effort only; (c) no change | (a) |
| D2 | Model rule | (a) demand base, Sonnet floor for implement, debug, and multicomponent work, Opus floor for any engaged risk; (b) as (a), but allow Haiku for mechanical implement edits; (c) as (a), with the Sonnet floor also for multistep scope | (a) |
| D3 | Effort rule | (a) model-relative demand table (Section 4.3); breadth and risk never change effort; (b) as (a), but an engaged security or data-loss risk floors effort at `high`; (c) as (a), but multicomponent scope floors effort at `high` | (a) |
| D4 | `xhigh` gate | (a) unchanged: very_high demand with EXPERT and HIGH confidence; (b) very_high demand with HIGH confidence | (a) |
| D5 | Effort-only fallback | (a) the Opus column of Section 4.3; (b) keep the Story 0013 level table | (a) |
| D6 | Level tables | (a) remove the level-based tables and functions, with rollback through the previous plugin version; (b) keep them as a selectable legacy option | (a) |
| D7 | Diagnostics | (a) show the demand enum in the turn summary, band detail, and status, with no driver text; (b) no display change | (a) |
| D8 | Release | (a) no release in this Story; a Claude Desktop plugin release (proposed 0.4.0, a routing behavior change) is authorized separately after acceptance | (a) |
| D9 | Scope | Scope (Section 2), design (Section 4), and acceptance criteria (Section 7) as written | Approve |

## 11. Gate 1 owner approval — 2026-12-09

The owner approved Gate 1 with every recommended option:

- **D1 (a):** the Anthropic policy consumes assessment dimensions (Section 4.1).
- **D2 (a):** model from the demand base, with a Sonnet floor for implement, debug, and multicomponent work and an Opus floor for any engaged risk.
- **D3 (a):** effort from the model-relative demand table (Section 4.3); breadth and risk never change effort.
- **D4 (a):** `xhigh` unchanged: very_high demand with EXPERT and HIGH confidence.
- **D5 (a):** the effort-only fallback on native Opus 5.5 uses the Opus column of Section 4.3.
- **D6 (a):** the level-based tables and functions are removed; rollback is through the previous plugin version.
- **D7 (a):** the demand enum is shown in the turn summary, band detail, and status, with no driver text.
- **D8 (a):** no release in this Story; a Claude Desktop plugin release (proposed 0.4.0) is authorized separately after acceptance.
- **D9:** scope (Section 2), design (Section 4), and acceptance criteria (Section 7) are approved as written.

Gate 1 approval does not authorize implementation. Gate 2 requires separate owner authorization.

## 12. Gate 2 implementation and validation — 2026-12-09

The owner authorized Gate 2 on 2026-12-09.

**Changes.**
- `src/core/anthropic-profile-policy.ts`:
  - `recommendAnthropicProfile` now takes the shared `TaskAssessment` and validates it at the policy boundary;
  - `ANTHROPIC_DEMAND_BASE_MODEL` and `ANTHROPIC_DEMAND_EFFORT` implement Sections 4.2–4.5;
  - the recommendation also reports `reasoningDemand`;
  - `ANTHROPIC_LEVEL_TO_PROFILE` is removed (D6);
  - `decideAnthropicProfile` and every guard are unchanged.
- `src/core/anthropic-effort-policy.ts`: `ANTHROPIC_LEVEL_TO_EFFORT` and `recommendAnthropicEffort` are removed (D6). The effort vocabulary, the exact target, and `decideAnthropicEffort` stay.
- `src/adapters/claude-desktop/turn-correlation.ts`: it calls `assessTask()` and passes the assessment to the policy. The turn summary gains `reasoningDemand` (D7).
- `src/adapters/claude-desktop/mode-commands.ts`: the band and status show `demand <value>` next to the level (D7).
- No change to `classify()`, the assessment, OpenCode files, the OpenAI policies, dependencies, or `userConfig`.

**Tests.**
- New `tests/core/anthropic-dimension-policy.test.ts`:
  - property tests over the full dimension grid (5 demands × 10 task types × 3 scopes × 5 risk sets × 2 confidences × 6 levels) for AC1, AC2, and AC4;
  - malformed-input abstention;
  - the Section 4.7 task families and qualification prompts, with French–English pairs;
  - approval inheritance;
  - the corpus change counts against a frozen copy of the Story 0014 table (AC3).
- Existing tests changed:
  - the two Anthropic policy test files drop their level-table tests (D6), and the guard tests use representative assessments with the same profiles;
  - the Desktop lifecycle tests and the engine-level mod tests use a high-demand COMPLEX fixture ("Implement offline sync for the payment module; decide how to resolve conflicting edits between devices.") instead of `COMPLEX_PROMPT`, whose target is now `medium`, so they still exercise an override against native `medium`;
  - the summary-key test adds `reasoningDemand`;
  - one display assertion is added.
- `scripts/claude-desktop/qualify.mjs`:
  - the COMPLEX scenario now expects Sonnet 5.5 / `medium` and the demand in status;
  - a new scenario routes a mechanical rename across many files to Sonnet 5.5 / `low`.

  Both fail under the Story 0014 mapping.

**Measured impact.** Recommended profiles and effort-only efforts were compared per record against `origin/main` (`ea250db`).

| Corpus | Records | Profile changes | Abstention changes | `classify()` changes |
|---|---|---|---|---|
| V1.2 calibration | 140 | 5: 3 Sonnet `high` → `medium`; 2 Sonnet `medium` → `high` | 0 | 0 |
| Story 0012 regression | 20 | 7: 4 Sonnet `high` → `medium`; 1 Sonnet `medium` → `low`; 1 Sonnet → Opus (`high`); 1 Haiku `low` → `medium` | 0 | 0 |
| V1.2 held-out (run once, regression only) | 60 | 5: 3 Sonnet `high` → `medium`; 2 Opus `high` → `medium` | 0 | 0 |

- **Design reproduced.** The 12 non-held-out changes are exactly the Section 4.7 measurement.
- **Held-out effort reductions.** The held-out changes are all effort reductions on moderate-demand tasks, including 2 with an engaged risk that stay on Opus 5.5 (D3).
- **No model lowered.** No model is lowered and no new `xhigh` is reached anywhere.
- **Effort-only on native Opus 5.5.** Each Sonnet or Opus change above is mirrored on native Opus 5.5 effort-only. The Haiku change leaves the Opus effort at `low`.

**Validation.**
- `npm test`: 236/236 pass. `npm run typecheck` and `npm run build` pass.
- `npm run benchmark`: no new severe under-classification, safety-floor violation, false actionable, or correct-abstention-to-actionable, and no over-classification rate increase. The classifier is unchanged.
- `npm run qualify:claude`: passed on Claude Code 2.1.330 and 2.1.335, including both Story 0021 scenarios. It uses a local fake API and a dummy key, so there was no paid inference.
- `git diff --check`: clean.

**Not validated.**
- The Desktop app runtime and band rendering. The band needs an owner check after a release.
- OpenCode: not launched; its files are unchanged.
- Provider behavior.
- Routing quality, latency, cost, and cache effects.

**AC1 wording (for owner acknowledgment).** AC1 says breadth alone and engaged risk alone never change effort. The approved Section 4.3 table has one exception:

- a low-demand task selected for Haiku 5.5 gets `medium`;
- the same task lifted to Sonnet or Opus 5.5 by a floor gets `low`, that model's own label.

The tests check the exact property instead:

- effort is a function of demand and the selected model only;
- Sonnet and Opus share every demand they both serve, so moving between them never changes effort.

Breadth and risk therefore change effort only by changing the model, and only when leaving Haiku. Example: `Rename getUser to fetchUser across all 40 files` is Sonnet `low`, while a low-demand single-file transform is Haiku `medium`.

**Validation harness note.** Story 0012 records carry an annotation-only `context` object (`sufficiency`), not conversation messages. The comparison passes message context only. The Story 0020 comparison gave both sides the same input, so its result stands.

## 13. Owner acceptance — 2026-12-09

The owner accepted Story 0021 on 2026-12-09 on the evidence in Section 12. This includes the AC1 clarification: effort is a function of reasoning demand and the selected model only, so breadth and risk change effort only through the model choice, and only when the selection leaves Haiku 5.5.

Acceptance does not authorize delivery (commit, push, pull request, merge), branch deletion, or the plugin release; each needs separate owner authorization.

### Delivery

With owner authorization, the work was committed on `story/0021-multidimensional-anthropic-routing` as `2008bcb`. PR #42 passed its `validate` CI check, and the owner approved the merge. It was merged into `main` on 2026-12-09 with merge commit `7eaf0f0`.

No package, installation, or release is part of this delivery (D8). The installed Claude Desktop plugin 0.3.2 does not include this routing until a separately authorized release (proposed 0.4.0). Branch deletion was not authorized, so `story/0021-multidimensional-anthropic-routing` was retained.

### Release

On 2026-12-09 the owner authorized Claude Desktop plugin 0.4.0 (D8).

- **Version bump.** PR #44 was merged as `e8742c9`.
- **Build and qualification.** The artifact was built from a clean clone of `main` at `e8742c9` (`npm ci && npm run build:claude`). On that exact build, `npm run qualify:claude` passed on Claude Code 2.1.330 and 2.1.335, including both Story 0021 scenarios. Hash of `hooks/register.js`: `ae120275de09cc83011b5a612132622bdc298c81aa2696c15e87f11d25e78a8a`.
- **Installation.** It was installed locally as a new read-only version folder, with 0.3.2 kept for rollback. The owner checked it in Desktop.
- **Publication.** Tag `claude-desktop-v0.4.0` (on `e8742c9`) and a GitHub release, marked Latest.

The evidence boundary is unchanged from Section 12. With owner authorization, the merged Story 0021 delivery branches were deleted before the release.
