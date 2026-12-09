# Engineering Story 0022 — Multidimensional OpenAI Routing

**Status:** GATE 1 APPROVED (2026-12-09, decisions D1–D9 as recommended); GATE 2 AUTHORIZED (2026-12-09) — IMPLEMENTED; ACCEPTED BY THE OWNER (2026-12-09). MERGED to `main` 2026-12-09 via PR #46 (merge commit `55b3649`). No release (OpenCode adapter unreleased; Claude Desktop unchanged); OpenCode runtime not qualified.
**Initiative:** Task Intelligence & Routing Quality (owner-approved roadmap, 2026-12-09, step 3)
**Platforms:** OpenCode (OpenAI provider policies and their OpenCode adapter wiring). Claude Desktop unchanged.
**Reference revision:** `origin/main` `27a06b6`. Reference assessment: Stories 0019 and 0020. Reference policies: Story 0003 (OpenCode AUTO effort) and Story 0011 (OpenAI ADVISOR). Sibling: [Story 0021](0021-multidimensional-anthropic-routing.md).
**Depends on:** [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md) decision 5, [Story 0003](0003-adaptive-reasoning-routing.md), [Story 0011](0011-deterministic-openai-advisor.md), [Story 0019](0019-reasoning-demand-quality.md), [Story 0021](0021-multidimensional-anthropic-routing.md)

## 1. Objective and authorization boundary

Roadmap step 3 migrates the two OpenAI policies from the six-level table to the shared assessment dimensions (ADR 0002 decision 5), as Story 0021 did for Anthropic. The goal is reliable task completion with efficient total resource use.

| Policy | Today | What it controls |
|---|---|---|
| **OpenCode AUTO** (`routing-policy.ts`, Story 0003) | `LEVEL_TO_EFFORT` | Effort only, on the exact route `openai/gpt-6-luna`; the selected model and provider are always preserved |
| **OpenAI ADVISOR** (`advisor-policy.ts`, Story 0011) | `ADVISOR_LEVEL_TO_PROFILE` | A model and effort recommendation for the current draft, shown in the experimental GUI and never applied |

Authorized now: investigation, design, and this proposal. Not authorized:

- implementation;
- commits, pushes, and merges;
- installation;
- launching OpenCode;
- provider requests.

The Story stops at Gate 1.

**Gate 1 outcome (2026-12-09):** the owner approved decisions D1–D9 as recommended. This approval does not authorize implementation; Gate 2 requires a separate authorization.

## 2. Scope, non-goals, and deferred work

**In scope:**

- **Dimension-based policies.** Dimension-based recommendations for OpenCode AUTO effort (Section 4.1) and OpenAI ADVISOR model and effort (Section 4.2), in the existing OpenAI policy modules.
- **OpenCode adapter wiring.**
  - `reasoning-override.ts` passes the assessment it already computes.
  - The ADVISOR draft path calls `assessTask()` on the request only, instead of `classify()`: the same input, an equivalent level.
  - The decision projection shows the policy's target effort instead of a level lookup.
- **ADVISOR rationales.** The rationale codes and their GUI text describe the dimensional reason.
- **Tests.** Policy invariant tests and updated adapter tests.

**Unchanged:**

- **Shared core.** The shared assessment and `classify()`.
- **Exact route and guards.** The exact AUTO route (`openai` / `gpt-6-luna`, host 2.4.2) and every eligibility and preservation rule.
- **Catalog.** The ADVISOR static catalog and its eligibility checks.
- **Model.** AUTO never changes the model or provider.
- **Modes.** MANUAL, ADVISOR, and AUTO semantics, and the 128-session cap.
- **Other surfaces.** The decision snapshot schema (version 1), Claude Desktop, and every Anthropic file.

**Non-goals:**

- **No model selection.** Automatic OpenCode model selection: AUTO stays effort-only.
- **No new targets.** No new route, model, or catalog entry.
- **No calibration.** No calibration campaign, no owner labeling, and no measurement of provider quality, cost, or latency.
- **No assessment change.** No change to the assessment's semantics.

**Deferred:**

- **OpenCode runtime qualification.** Not authorized. Validation is static and mocked.
- **The experimental OpenCode installation update.** A separate operational task.
- **Effectiveness measurement.** Roadmap step 4.

## 3. Current state (repository evidence)

- **AUTO.** `reasoning-override.ts` calls `assessWithProjection()` and passes only `classification` to `decideRouting`. The effort comes from `LEVEL_TO_EFFORT`:
  - TRIVIAL `none`, SIMPLE `low`, STANDARD `medium`, COMPLEX `high`, ADVANCED `xhigh`, EXPERT `max` (any confidence, as approved in Story 0003).
- **ADVISOR.** `gui-experimental.ts` calls `recommendAdvisorProfile(classify({ requestText }))` on the current draft. The profile comes from `ADVISOR_LEVEL_TO_PROFILE`:
  - Luna `none` / `low` / `medium` for the first three levels;
  - COMPLEX Terra / `medium`, described as "first model-family escalation, using a supported middle effort";
  - ADVANCED Sol 6.2 / `high`;
  - EXPERT Astra 6.2 / `high`, with effort never above `high`.
- **Projection.** `decision-projection.ts` reports `mappedEffort` as `LEVEL_TO_EFFORT[level]`.
- **Corpus divergences.** On the non-held-out corpora (115 classified records), the same divergences as Story 0021 Section 3 appear:
  - 7 COMPLEX records have moderate demand;
  - 2 STANDARD records have high demand;
  - 1 COMPLEX record has very_high demand;
  - every ADVANCED and EXPERT record has an engaged risk.
- **AUTO cannot change the model.** On Anthropic, an engaged risk selects a stronger model. In OpenCode AUTO, effort is the only lever, so a demand-only effort rule would lower risky tasks. Measured on the corpora: 15 ADVANCED records from `xhigh` to `high` or `medium`.
- **No Claude bundle impact.** The Claude Desktop bundle contains no OpenAI policy code, so this Story needs no Claude plugin release. The OpenCode adapter has no release channel.

## 4. Design

### 4.1 OpenCode AUTO effort (D2, D5)

- **Base.** Effort from reasoning demand: `minimal` → `none`, `low` → `low`, `moderate` → `medium`, `high` → `high`, `very_high` → `xhigh`.
- **Consequence floor.** An engaged risk raises effort to at least `xhigh`, which is today's ADVANCED effort. On a fixed model, effort is the only lever for consequence-sensitive work.
- **`max`.** It keeps today's exposure: the EXPERT projection, at any confidence (Story 0003).
- **Breadth never changes effort.**
- **Unchanged guards.** Every existing guard is unchanged: exact route, host version, supported efforts, unknown native effort, and no-op when matching.

### 4.2 OpenAI ADVISOR model and effort (D3, D4, D5)

**Model, taking the strongest requirement:**

1. **Deliberation base:**
   - `minimal`, `low`, or `moderate` → Luna;
   - `high` → Terra;
   - `very_high` → Sol 6.2.
2. **Consequence floor:** any engaged risk → at least Sol 6.2.
3. **Top tier:** the EXPERT projection → Astra 6.2. That is today's exposure.

There is no breadth floor. Luna is OpenCode's base agentic route (the AUTO target), unlike Haiku 5.5 on Anthropic.

**Effort, model-relative, never above `high` (Story 0011):**

| Reasoning demand | Luna | Terra | Sol 6.2 | Astra 6.2 |
|---|---|---|---|---|
| `minimal` | `none` | — | `low` | `high` |
| `low` | `low` | — | `low` | `high` |
| `moderate` | `medium` | — | `medium` | `high` |
| `high` | — | `medium` | `high` | `high` |
| `very_high` | — | — | `high` | `high` |

- **Terra keeps `medium`.** This preserves Story 0011's choice of a stronger model at a middle effort. Deriving Terra effort from demand would instead raise 38 corpus recommendations to Terra / `high` (D4 (b)).
- **Sol 6.2 and Astra 6.2.** They do not support `none` (Story 0011 catalog).

**Rationale codes:**

- `BASE_MODEL`;
- `DELIBERATION_ESCALATION`;
- `CONSEQUENCE_ESCALATION`;
- `TOP_TIER_EXPERT`;
- `HIGH_EFFORT_CAPPED`.

The GUI text describes each code. No prompt-derived text is shown.

### 4.3 Module changes (D6, D7)

- **`routing-policy.ts`.**
  - `decideRouting` takes the assessment; the effort rule replaces `LEVEL_TO_EFFORT`.
  - A pure `recommendOpenAIEffort(assessment)` gives the target effort used by the decision and the projection.
- **`advisor-policy.ts`.** `recommendAdvisorProfile` takes the assessment; the model and effort rules replace `ADVISOR_LEVEL_TO_PROFILE`. The catalog checks stay.
- **`reasoning-override.ts` and `gui-experimental.ts`.**
  - They pass the assessment.
  - The GUI draft path uses `assessTask()` on the request only. Conversation context stays unavailable there, as today.
- **`decision-projection.ts`.**
  - `mappedEffort` comes from `recommendOpenAIEffort`.
  - The snapshot schema and RPC are unchanged (D7).
- **Retired tables.** The level tables are removed with their tests.

### 4.4 Design-time measurement (prototype, not committed)

The candidates were prototyped as throwaway scripts on the non-held-out corpora (115 classified records) and the Story 0021 task families. Nothing was committed or kept.

**OpenCode AUTO (12 changes, all outside engaged risk):**

| Change | Records |
|---|---|
| `high` → `medium`: COMPLEX with moderate demand | 7 |
| `medium` → `high`: STANDARD with an open decision | 2 |
| `high` → `xhigh`: COMPLEX with rigor | 1 |
| `medium` → `low`: mechanical rename continuation | 1 |
| `none` → `low`: TRIVIAL fact with low demand | 1 |

No risky task is lowered, and `max` exposure is unchanged.

**OpenAI ADVISOR (12 changes):**

| Change | Records |
|---|---|
| Terra / `medium` → Luna / `medium`: COMPLEX with moderate demand (breadth, not deliberation) | 7 |
| Luna / `medium` → Terra / `medium`: STANDARD with an open decision | 2 |
| Terra / `medium` → Sol 6.2 / `high`: rigor | 1 |
| Luna / `medium` → Luna / `low`: mechanical rename | 1 |
| Luna / `none` → Luna / `low`: fact with low demand | 1 |

**Task families:**

| Request | AUTO today → proposed | ADVISOR today → proposed |
|---|---|---|
| Fix the typo in the README. | `medium` → `low` | Luna `medium` → Luna `low` |
| Rename getUser to fetchUser across all 40 files in the repository. | `medium` → `low` | Luna `medium` → Luna `low` |
| Compare Postgres and DynamoDB for our ingestion pipeline. | `high` → `medium` | Terra `medium` → Luna `medium` |
| Refactor the payment module across services, add migrations and tests, and handle rollback safely. | `high` → `medium` | Terra `medium` → Luna `medium` |
| Prove that this lock-free queue is linearizable. | `high` → `xhigh` | Terra `medium` → Sol 6.2 `high` |
| Add an authentication check to the export endpoint. | `xhigh` (unchanged) | Sol 6.2 `high` → Sol 6.2 `medium` |
| Write a script that deletes the legacy tables. | `xhigh` (unchanged) | Sol 6.2 `high` → Sol 6.2 `medium` |

Unchanged examples:

- `Thanks!`: `none`, Luna `none`.
- A security audit: `xhigh`, Sol 6.2 `high`.
- The EXPERT lease audit: `max`, Astra 6.2 `high`.

## 5. Architecture review (ADR 0002 decision 8)

| Item | Assessment |
|---|---|
| Shared responsibilities | None changed. The assessment is consumed as is |
| Provider-specific responsibilities | The OpenAI mappings from dimensions to effort (AUTO) and to model and effort (ADVISOR), in the OpenAI policy modules only |
| Platform-specific responsibilities | The OpenCode adapter passes the assessment and projects the policy effort |
| Required native capabilities | None new |
| Behavior when unavailable | Unchanged fail-open: uncertain or invalid assessment, unsupported route, host, or effort, and errors all preserve |
| Compatibility for existing users | MANUAL: unchanged. AUTO: effort changes per Section 4.1 on the exact Luna route only. ADVISOR: new recommendations and rationale text. No configuration or snapshot schema change. The OpenCode adapter is an unreleased development capability; no installation changes |

## 6. Impact by policy

| Policy | Impact |
|---|---|
| OpenCode AUTO effort | Effort follows demand; engaged risk keeps `xhigh`; `max` unchanged |
| OpenAI ADVISOR | Model follows capability need, effort model-relative and capped at `high` |
| Claude effort-only and profile | None (Story 0021) |

## 7. Acceptance criteria

1. **AC1 — AUTO rule.**
   - AUTO effort is a function of reasoning demand, engaged risk, and the EXPERT projection only.
   - Breadth never changes it.
   - An engaged risk always gives at least `xhigh`.
   - `max` only for the EXPERT projection.
   - Property tests over the full dimension grid show this, and that higher demand never lowers effort, everything else equal.
2. **AC2 — ADVISOR rule.**
   - Only catalog models, with efforts each supports, never above `high`.
   - An engaged risk always gives at least Sol 6.2.
   - Astra 6.2 only for the EXPERT projection.
   - Higher demand never lowers model or effort on the same model, everything else equal.
   - Uncertain or invalid input abstains.
3. **AC3 — Design reproduced.** Every Section 4.4 outcome holds as a regression test: the task families and the corpus change counts against frozen copies of the Story 0003 and Story 0011 tables.
4. **AC4 — Unchanged behavior.**
   - Every existing AUTO guard, eligibility, preservation, mode-control, snapshot, and RPC test passes.
   - Any test changes are limited to expected efforts, profiles, or rationale text.
   - AUTO never changes model or provider.
5. **AC5 — Boundaries.**
   - No change to the assessment, `classify()`, Claude Desktop, or Anthropic files.
   - The import-boundary test passes.
   - Projection equivalence holds.
   - No new dependency or snapshot schema change.
6. **AC6 — Corpus regression.**
   - Every per-record AUTO effort and ADVISOR profile change on the V1.2 calibration and Story 0012 corpora is listed and attributed to a Section 4 rule.
   - The held-out partition is run once after implementation as a regression check and never used for tuning.
7. **AC7 — Repository checks.** All of these pass:
   - `npm test`;
   - typecheck;
   - `npm run build`, including the GUI and Claude builds;
   - `npm run benchmark`;
   - `npm run qualify:claude` on 2.1.330 and 2.1.335, as a no-change control for Claude Desktop;
   - `git diff --check`.
8. **AC8 — Documentation.**
   - The Story records the measured impact.
   - Architecture, roadmap, README, and changelog describe the change without accuracy or savings claims, and state that OpenCode runtime behavior is not qualified.

## 8. Validation plan

```sh
npm test
npm run typecheck
npm run build
npm run benchmark
CLAUDE_BIN=<2.1.330 and 2.1.335 binaries> npm run qualify:claude
git diff --check
```

- **Corpus comparison.** A per-record comparison against `main` of AUTO effort and ADVISOR profile. Its output goes outside tracked data and is deleted.
- **No OpenCode runtime.** OpenCode is not launched and no OpenCode server qualification runs, because neither is authorized. The evidence is static and mocked: adapter unit tests with mocked SDK objects.

## 9. Risks

- **Lower effort on broad work.** Broad work with moderate demand goes from `high` to `medium` in AUTO, and the ADVISOR recommendation drops from Terra to Luna. This follows the approved semantics (breadth is not deliberation). Users keep MANUAL and their native effort selection.
- **ADVISOR model downgrade.** Seven ADVISOR recommendations move to the base model. ADVISOR never applies anything, and D3 (b) would keep Terra for multi-component work if the owner prefers.
- **Assessment errors.** Demand is an uncalibrated hypothesis (Story 0019). Its errors now affect effort directly.
- **No runtime evidence.** OpenCode runtime and provider behavior remain unqualified, as for every OpenCode Story since 0004.

## 10. Owner decisions requested at Gate 1

| # | Decision | Options | Recommended |
|---|---|---|---|
| D1 | Scope | (a) migrate both OpenAI policies (AUTO effort and ADVISOR); (b) AUTO only; (c) ADVISOR only | (a) |
| D2 | AUTO effort | (a) demand table, engaged-risk floor at `xhigh`, `max` for EXPERT only; (b) demand only, which lowers 15 risky corpus records; (c) engaged-risk floor at `high` | (a) |
| D3 | ADVISOR model | (a) demand base (Luna up to moderate, Terra high, Sol 6.2 very_high), Sol 6.2 for engaged risk, Astra 6.2 for EXPERT, no breadth floor; (b) as (a), plus a Terra floor for multi-component work | (a) |
| D4 | ADVISOR effort | (a) model-relative table (Section 4.2), never above `high`; (b) demand only, capped at `high` (38 corpus records go from Terra `medium` to `high`) | (a) |
| D5 | Top tier | (a) unchanged exposure: AUTO `max` and ADVISOR Astra 6.2 for the EXPERT projection at any confidence; (b) also require HIGH confidence | (a) |
| D6 | Level tables | (a) remove `LEVEL_TO_EFFORT` and `ADVISOR_LEVEL_TO_PROFILE`, with new dimensional rationale codes; (b) keep them as a selectable legacy option | (a) |
| D7 | Display | (a) no snapshot schema change; `mappedEffort` reports the policy effort, and ADVISOR rationale text is updated; (b) add the reasoning demand to the snapshot (schema change) | (a) |
| D8 | Delivery | (a) no release or installation in this Story (OpenCode adapter unreleased; no Claude bundle impact); the experimental OpenCode installation update stays a separate operational task | (a) |
| D9 | Scope | Scope (Section 2), design (Section 4), and acceptance criteria (Section 7) as written | Approve |

## 11. Implementation record (Gate 2, 2026-12-09)

**Changes:**

- **`src/core/routing-policy.ts`.** `LEVEL_TO_EFFORT` is removed. The pure `recommendOpenAIEffort(assessment)` applies Section 4.1. `decideRouting` takes `assessment` instead of `classification`; an uncertain assessment preserves (`PRESERVE_UNCERTAIN`) and a malformed one preserves (`PRESERVE_MAPPING_UNAVAILABLE`). Every other guard is unchanged. The override reason keeps its stable code `OVERRIDE_MAPPED_LEVEL`.
- **`src/core/advisor-policy.ts`.** `ADVISOR_LEVEL_TO_PROFILE` is removed. `ADVISOR_DEMAND_BASE_MODEL` and `ADVISOR_DEMAND_EFFORT` apply Section 4.2, with the five new rationale codes. The catalog and eligibility checks are unchanged. The recommendation also carries `reasoningDemand`; the GUI does not display it.
- **OpenCode adapter.**
  - `reasoning-override.ts` passes the assessment it already computed and returns it, transiently, in the route result.
  - `decision-projection.ts` reports `mappedEffort` from `recommendOpenAIEffort`; the snapshot schema is unchanged and the assessment is not projected.
  - `gui-experimental.ts` calls `assessTask()` on the draft text only and shows the new rationale text.
- **Tests.**
  - New `tests/core/openai-dimension-policy.test.ts` covers AC1–AC3: property grids, task families, and corpus change counts against frozen copies of the Story 0003 and Story 0011 tables.
  - Existing tests changed only in inputs (an assessment instead of a classification) and in frozen expected values, which are unchanged for every existing fixture. One projection test was added.

**Validation evidence (static and mocked; no OpenCode runtime):**

| Check | Result |
|---|---|
| `npm test` | 248/248 pass |
| `npm run typecheck` | Pass |
| `npm run build` (GUI and Claude) | Pass |
| `npm run benchmark` | Pass, no regression flags |
| `npm run qualify:claude` on 2.1.330 and 2.1.335 | Pass on both, no-change control |
| Claude bundle | `register.js` byte-identical to the installed 0.4.0 build (sha256 `ae120275…`); no OpenAI code |
| `git diff --check` | Pass |

**Corpus regression (AC6).** Per-record comparison against the retired tables, with output kept out of tracked files:

| Partition | Classified | AUTO changes | ADVISOR changes | Risky AUTO lowered |
|---|---|---|---|---|
| V1.2 calibration (non-held-out) | 98 | 5 | 5 | 0 |
| Story 0012 | 17 | 7 | 7 | 0 |
| V1.2 held-out (run once, not used for tuning) | 37 | 3 | 5 | 0 |

- **Non-held-out.** Changes match Section 4.4 exactly.
- **Held-out.**
  - 3 COMPLEX records with moderate demand: AUTO `high` → `medium`, ADVISOR Terra → Luna (D2, D3: breadth is not deliberation).
  - 2 ADVANCED records with a security risk and moderate demand: ADVISOR Sol 6.2 `high` → `medium` (D4, as in the Section 4.4 family rows); AUTO keeps `xhigh`.

**Not validated:** OpenCode runtime, serialization, and provider acceptance; GUI rendering in OpenCode Desktop; task quality, cost, and latency.

**Acceptance (2026-12-09):** the owner accepted Story 0022 on the evidence above. Delivery (commit, pull request, merge) requires separate authorization.

## 12. Delivery (2026-12-09)

With owner authorization, the work was committed on `story/0022-multidimensional-openai-routing` as `210d2aa`. PR #46 passed its `validate` CI check, and the owner approved the merge. It was merged into `main` on 2026-12-09 with merge commit `55b3649`.

- **No release.** The Claude Desktop bundle is unchanged (byte-identical to plugin 0.4.0), and the OpenCode adapter has no release channel. Updating the experimental OpenCode installation stays a separate operational task (D8).
- **Evidence boundary.** Unchanged from Section 11: static and mocked validation only.
- **Branch.** The delivery branch is retained until the owner authorizes its deletion.
