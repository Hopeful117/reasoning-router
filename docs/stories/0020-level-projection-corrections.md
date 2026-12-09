# Engineering Story 0020 — Level Projection Corrections

**Status:** GATE 1 APPROVED 2026-12-09 (decisions D1–D10 as recommended; Section 11). GATE 2 AUTHORIZED 2026-12-09: implemented and validated (Section 12). ACCEPTED by the owner 2026-12-09 (Section 13). MERGED to `main` 2026-12-09 via PR #38 (merge commit `b52eaf9`). RELEASED in Claude Desktop plugin 0.3.2 on 2026-12-09.
**Initiative:** Task Intelligence & Routing Quality
**Platforms:** Claude Desktop and OpenCode (shared core only; no adapter change)
**Reference revision:** `origin/main` `ad5109b`. Reference classifier: Story 0019 on `main` (Claude Desktop plugin 0.3.1 has the Story 0018 classifier). Reference contract: Story 0016 `assessTask()`, schema version 1.
**Depends on:** [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md), [Story 0015](0015-shared-classifier-safety-hardening.md), [Story 0017](0017-context-aware-assessment.md), [Story 0019](0019-reasoning-demand-quality.md) (D8 set this Story aside)

## 1. Objective and authorization boundary

Story 0019 found six defects in the six-level projection (L1–L6) and, under its decision D8, left them for a separately approved correction. On 2026-12-09 the owner chose to correct them **before** Multidimensional Anthropic Routing, because that routing builds on the same levels and risks.

Story 0020 corrects those defects, plus one parity gap found while designing the corrections (L7), in the shared deterministic analysis.

This is a **behavior change on both platforms**:

- some levels go down (breadth or incidental risk no longer inflates them);
- some go up (approval of an EXPERT task, French parity);
- some requests that used to abstain are now classified.

Section 6 states the impact for every policy.

On 2026-12-09 the owner authorized preparation of this Story only. The following are not authorized:

- implementation, installation, and dependency changes;
- commits, pushes, and merges;
- provider requests.

The Story stops at Gate 1.

## 2. Scope, non-goals, and deferred work

**In scope:**

- **Shared core.** Seven narrowly scoped corrections in `src/core/classification.ts` (Section 4).
- **Evaluation.**
  - A focused regression and invariant suite for each correction.
  - Per-record corpus comparison.
  - A one-time held-out regression check.
  - Projection equivalence.
  - Story 0015 invariants.
  - Story 0019 demand tests.
- **Documentation.** This Story, the roadmap, architecture, README, and changelog.

**Non-goals:**

- New operations, signals, assessment fields, or dimensions.
- Changes to reasoning-demand semantics (Story 0019).
- Changes to provider mappings and guards, adapters, lifecycle, or MANUAL, ADVISOR, and AUTO semantics.
- Scope narrowing (Story 0019 D5).
- Broad lexical calibration. Each correction is bounded to its demonstrated defect.
- Any change to immutable corpora, baselines, or reports. Tuning against the V1.2 held-out partition.
- New dependencies or inference.
- A release. A plugin release needs separate authorization after acceptance (D9).

**Deferred:**

- Multidimensional Anthropic routing: the next roadmap Story.
- Any further level defects found during Gate 2, which are recorded, not fixed.

## 3. Current state (root causes, repository evidence)

| ID | Defect | Request (abridged) and result today | Root cause |
|---|---|---|---|
| L1 | French–English rename parity; breadth inflates a mechanical edit | EN "Rename getUser to fetchUser across all 40 files" → implement **COMPLEX**. FR "Renomme getUser en fetchUser dans tous les fichiers du dépôt" → transform **SIMPLE** | "across" sets `SCOPE_MULTICOMPONENT`, which turns the transform into implement (the restructuring rule) and raises the level to COMPLEX. French has no breadth word, so it stays a text transform. Neither path treats a code rename as a bounded code edit |
| L2 | Every comparison is COMPLEX | "Compare Python lists and tuples" → COMPLEX | `evidence()` sets `TRADEOFF_REQUIRED` whenever the intent is compare, and the compare level rule then always yields COMPLEX |
| L3 | Incidental security counts as engaged | "Rename the auth module's config keys to snake_case" → **ADVANCED**, security engaged | `engagedRiskSignals()` engages any security term for implement intents, even when the term only names the object of a mechanical edit |
| L4 | "Migrate" is not an operation | "Migrate the users table to the new schema with no downtime and a rollback plan" → uncertain (`INSUFFICIENT_EVIDENCE`) | No migrate verb in the implementation lexicon |
| L5 | Approval of an EXPERT task projects lower | "continue" after an EXPERT audit request → **COMPLEX** (the request alone → EXPERT) | The EXPERT patterns read the request text. The follow-up inherits signals and the operation, but not the text-based EXPERT evidence |
| L6 | "Provide a … proof" is not an operation | "Provide a formal proof that this lock-free queue is linearizable" → uncertain (`CONTEXT_REQUIRED`). FR "Fournis une preuve formelle…" → uncertain (`INSUFFICIENT_EVIDENCE`) | The verify rule has the verb "prove" but no noun frame for proof |
| L7 | French rollback wording is not a constraint | EN "Migrate … with no downtime and a rollback plan" → COMPLEX (after L4). FR "… sans interruption avec un plan de retour arrière" → STANDARD | The rollback family in `hasInteractingConstraints()` lists `rollback`, `roll back`, `recovery plan`, but no French form |

L1–L6 were found by Story 0019's probes; L7 was found by the L4 prototype. The non-held-out corpora contain no record that depends on the faulty paths:

- the 7 comparison records name interacting constraints;
- the "migration" records use the noun;
- the one rename record (rr12-009) already projects STANDARD.

## 4. Design

Each correction is bounded to its defect and lives in the shared analysis. The words added are closed French and English forms.

### 4.1 L1 + L3: mechanical-only code edits

A request is **mechanical-only** when all of the following hold:

- its operation is a rename, a typo fix, a reformat, sorting imports, moving files, or a version bump (French and English forms);
- its only companions, if any, are updating references, usages, call sites, or imports, and running the related tests;
- removing those phrases leaves no other implementation, edit, repair, or destructive verb;
- there is no other operation (audit, debug, design, verify, compare, explain);
- there is no `CONSTRAINT_INTERACTION`.

For such a request:

- **Code target → implement.** If it targets code (a code object, or a code identifier: backticked, camelCase, or snake_case), it is an implementation in both languages, which fixes French–English parity.
- **Level STANDARD,** whatever its breadth (D1). The scope signals stay, because scope is breadth (Story 0019).
- **No risk engagement.** Risk terms name the edited object, so no risk is engaged (D3). Destructive verbs are never mechanical, so data-loss engagement is unaffected.

### 4.2 L2: trade-off only with criteria

`TRADEOFF_REQUIRED` is set only by explicit trade-off or evaluation-criteria wording, not by the compare intent itself:

- the existing `cost`, `trade-off`, `compromis`, `compare … for`;
- plus `compar… pour`, `considering`, `en tenant compte`, `pros and cons`, `avantages et inconvénients`, `which is better`, `lequel est le meilleur`, `when to use`, `quand utiliser`.

A comparison without criteria, constraints, or multiple components projects STANDARD under the existing rule (D2).

### 4.3 L4: migrate verbs

Implementation verbs gain `migrate`, `migrates`, `migrated`, `migrating`, `migrer`, `migre`, `migrez`. The noun "migration" is deliberately not added, so "Explain configuration migration" is unchanged (D4).

### 4.4 L5: follow-up level floor

When an approval or continuation resolves to a prior user request (the Story 0017 reference path, the same referent as Story 0019 D4), its level is at least that request's own request-only level. If the follow-up is raised, it takes the referent's confidence.

This only raises the level, never lowers it, so it is consistent with Story 0017's "context never lowers" invariant. Explicit operations with a reference keep the Story 0017 D3 floors (D5).

### 4.5 L6: proof noun frames

The verify operation recognizes `provide`, `give`, `write`, `produce`, `construct`, `fournis`, `fournir`, `donne`, `donner`, `rédige`, `rédiger`, `écris`, followed by an optional article and an optional "formal" or "rigorous", followed by "proof" or "preuve". "Proof of concept" and "preuve de concept" are excluded (D6).

### 4.6 L7: French rollback constraint

The rollback constraint family gains `retour arrière` and `plan de reprise` (D7).

### 4.7 Feasibility evidence (design-time prototype, not committed)

The prototype applied Sections 4.1–4.6 to a temporary copy of the core. Nothing was committed or persisted.

| Probe | Today | Prototype |
|---|---|---|
| L1 EN rename across 40 files | COMPLEX / MEDIUM | STANDARD / MEDIUM |
| L1 FR rename in every file | SIMPLE / HIGH | STANDARD / MEDIUM |
| L1 rename + update references + run tests (rr12-009 style) | STANDARD | STANDARD |
| Rename section titles in a document (text) | SIMPLE | SIMPLE |
| L2 "Compare Python lists and tuples" (EN and FR) | COMPLEX | STANDARD |
| L2 "Compare Postgres and DynamoDB for our ingestion pipeline" | COMPLEX | COMPLEX |
| L3 rename auth config keys | ADVANCED, security engaged | STANDARD, no risk |
| L3 "Update the auth module to enforce token expiry" | ADVANCED, security | ADVANCED, security |
| L3 rename a table and delete the old backup | ADVANCED, data loss | ADVANCED, data loss |
| L4 migrate with no downtime and rollback (EN / FR, with L7) | uncertain / uncertain | COMPLEX / COMPLEX |
| L4 "Explain configuration migration" | STANDARD | STANDARD |
| L5 "continue" after an EXPERT audit | COMPLEX | EXPERT / MEDIUM |
| L5 "go ahead" after a typo fix | STANDARD | STANDARD |
| L6 provide a formal proof (EN / FR) | uncertain / uncertain | COMPLEX / COMPLEX |
| "Write a proof of concept for the export endpoint" | STANDARD | STANDARD |

**Corpora (non-held-out, 160 records):** no level or status change. The held-out partition was not read.

**Existing tests on a copy of the repository:**

- The prototype and the unpatched baseline fail the same 7 tests, all caused by the copy: no built GUI, no `docs/`, no git history.
- One test fails only with the prototype, `tests/classification-calibration.test.ts`. "uses inclusive acceptable-range boundaries" relies on "Please compare two ways to organize this module." projecting COMPLEX, as an over-classification fixture. That is precisely L2. Gate 2 rewords the fixture so it keeps an over-classification, for example by adding criteria (D8).
- Story 0015 invariants, Story 0017 context tests, and Story 0019 demand tests pass.

## 5. Architecture review (ADR 0002 decision 8)

| Item | Assessment |
|---|---|
| Shared responsibilities | All seven corrections, in the shared analysis |
| Provider-specific responsibilities | None. Policies see corrected levels and risks only |
| Platform-specific responsibilities | None |
| Required native capabilities | None beyond Story 0017's context layers (L5) |
| Behavior when unavailable | Unchanged fail-open. L5 needs provided, complete context, exactly like Story 0017 resolution |
| Compatibility for existing users | MANUAL: unchanged. ADVISOR and AUTO: the level changes in Section 6. No configuration change. Reaching Desktop users requires a plugin release |

## 6. Expected impact by policy (to be measured at Gate 2)

| Change | Direction | OpenCode AUTO effort | OpenAI ADVISOR | Claude effort-only (Opus 5.5) | Claude profile |
|---|---|---|---|---|---|
| L1, L3: mechanical-only code edits → STANDARD, no incidental risk | Down (from COMPLEX or ADVANCED); FR up from SIMPLE | Lower effort for broad renames and typo fixes | Lower recommendation | Lower effort | May route to a smaller enabled target instead of Opus or Sonnet |
| L2: comparison without criteria → STANDARD | Down | Lower effort | Lower recommendation | Lower effort | Smaller target possible |
| L4, L6: migrate and proof requests classified | Uncertain → classified | Routed instead of preserved | Recommendation shown | Effort applied | Model and effort may be applied within the allowlist and context guard |
| L5: approval of a task carries at least its level | Up | Higher effort possible | Higher recommendation | Higher effort | Larger target possible |
| L7: French rollback counts as a constraint | Up (French parity) | Higher effort possible | Higher recommendation | Higher effort | Larger target possible |

The downward changes are confined to mechanical-only edits without constraints or risk verbs (L1, L3), and to comparisons without criteria (L2). Safety invariants (Story 0015) and the data-loss engagement of destructive verbs are unchanged. AC4 makes this a stop condition.

## 7. Acceptance criteria

1. **AC1 — Defects corrected.** Every Section 4.7 probe behaves as designed, in French and English, and stays in the test suite as a regression test.
2. **AC2 — Bounded lowering.**
   - A request with a destructive verb, a non-mechanical implementation, edit, or repair verb, an audit, debug, design, or verify operation, or `CONSTRAINT_INTERACTION` is never mechanical-only.
   - A comparison with criteria, constraints, or multiple components keeps COMPLEX.
3. **AC3 — French–English parity.** Paired fixtures for L1, L2, L4, L6, and L7 have the same status and level in both languages.
4. **AC4 — Safety.**
   - Story 0015 invariants pass.
   - Data-loss and non-incidental security engagement are unchanged on all existing test inputs.
   - Story 0017 context invariants pass. Context never lowers a level; L5 only raises.
5. **AC5 — Corpus regression.**
   - Every per-record status or level change on the V1.2 calibration partition and the Story 0012 corpus is listed and attributed to one correction. The prototype shows none.
   - The benchmark guardrails pass.
   - The held-out partition is run once after implementation as a regression check and never used for tuning. Any change there is reported to the owner.
6. **AC6 — Contract.** Projection equivalence holds. Story 0019 demand tests pass. No new `SignalCode`, field, or dependency.
7. **AC7 — Repository checks.** `npm test`, typecheck, build, `npm run benchmark`, `npm run qualify:claude` (2.1.330 and 2.1.335), and `git diff --check` pass. The only changed existing test is the D8 fixture.
8. **AC8 — Documentation.** The Story records measured impact. Architecture, roadmap, README, and changelog state the behavior change for both platforms without accuracy claims.

## 8. Validation plan

```sh
npm test
npm run typecheck
npm run build
npm run benchmark
npm run evaluate:classification -- --mode=candidate --partition=calibration … --output=<outside tracked data>
npm run qualify:claude
git diff --check
```

Qualification uses the existing fake-API harness, with a dummy key and no paid inference. OpenCode server integration launches OpenCode, so it is not authorized and not needed: no adapter changes.

## 9. Risks

- **Under-classification through "mechanical-only".** A rename can hide real work, such as renaming a public API without compatibility. Mitigations:
  - any interacting constraint (compatibility, rollback, availability), any other verb, or any other operation excludes the path;
  - AC2 and AC4 are stop conditions.
- **Over-recognition of comparison criteria.** The criteria list can miss phrasings, in which case the comparison projects STANDARD, which is the corrected default.
- **"Migrate" breadth.** A migration without constraints projects STANDARD; constraints raise it as usual. Migrations that destroy data engage data loss through destructive verbs only.
- **L5 over-inheritance.** This is bounded by Story 0017 resolution: the nearest prior user request in a complete window, provided context only.
- **Attribution.** Seven changes in one Story. Each has its own regression tests, and AC5 attributes every corpus change.

## 10. Owner decisions requested at Gate 1

| ID | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | Mechanical-only code edits (L1) | (a) Implement / STANDARD whatever the breadth, in both languages; scope signals kept; (b) SIMPLE; (c) leave breadth-driven COMPLEX | (a): bounded coding work (annotation guide STANDARD); matches the existing rename rule and the rr12-009 range |
| D2 | Comparison trade-off (L2) | (a) `TRADEOFF_REQUIRED` only from explicit trade-off or criteria wording (closed French–English list); (b) keep it for every comparison | (a) |
| D3 | Incidental risk (L3) | (a) No risk engagement for mechanical-only edits; destructive verbs are never mechanical; (b) keep engagement | (a) |
| D4 | Migrate (L4) | (a) Verb forms only, French and English; (b) also the noun "migration" | (a): the noun appears in explanations and notes that are not migrations |
| D5 | Follow-up level floor (L5) | (a) Resolved approvals and continuations project at least the referent's request-only level, taking its confidence when raised; (b) leave as is | (a) |
| D6 | Proof noun frames (L6) | (a) Closed French–English frames for providing a (formal) proof, excluding proof of concept; (b) leave as is | (a) |
| D7 | French rollback constraint (L7) | (a) Add `retour arrière` and `plan de reprise`; (b) leave as is | (a): a parity gap of the same kind |
| D8 | Calibration test fixture | (a) Reword the over-classification fixture in `classification-calibration.test.ts` so it still exercises an over-classification after L2; (b) keep it and accept L2 unfixed | (a) |
| D9 | Release | (a) No release in this Story; a Claude plugin release (proposed 0.3.2, which also ships Story 0019's assessment field) is authorized separately after acceptance; (b) release within the Story | (a) |
| D10 | Approval of scope (Section 2), design (Section 4), and acceptance criteria (Section 7) | Approve / amend | — |

## 11. Gate 1 owner approval — 2026-12-09

The owner approved Gate 1 with every recommended option:

- **D1 (a):** mechanical-only code edits are implement / STANDARD whatever their breadth, in both languages. Scope signals are kept.
- **D2 (a):** `TRADEOFF_REQUIRED` comes only from explicit trade-off or evaluation-criteria wording (a closed French–English list).
- **D3 (a):** mechanical-only edits engage no risk. Destructive verbs are never mechanical.
- **D4 (a):** migrate verb forms only, in French and English. The noun "migration" is not added.
- **D5 (a):** resolved approvals and continuations project at least the referent's request-only level, taking its confidence when raised.
- **D6 (a):** closed French–English frames for providing a (formal) proof, excluding proof of concept.
- **D7 (a):** `retour arrière` and `plan de reprise` join the rollback constraint family.
- **D8 (a):** the over-classification fixture in `classification-calibration.test.ts` is reworded so it still exercises an over-classification after L2.
- **D9 (a):** no release in this Story. A Claude plugin release (proposed 0.3.2) is authorized separately after acceptance.
- **D10:** scope (Section 2), design (Section 4), and acceptance criteria (Section 7) are approved as written.

Gate 1 approval does not authorize implementation. Gate 2 requires separate owner authorization.

## 12. Gate 2 implementation and validation — 2026-12-09

The owner authorized Gate 2 on 2026-12-09.

**Changes.**
- `src/core/classification.ts` is the only source file changed. It applies L1–L7 as designed in Section 4.
  - The internal (non-exported) `Evidence` type gains `mechanicalOnly`.
  - No `SignalCode`, assessment field, result field, or dependency is added.
- `tests/core/level-corrections.test.ts` is new. It covers:
  - the Section 4.7 probes in French and English (AC1);
  - bounded lowering: destructive verbs, other verbs, constraints, and other operations exclude the mechanical path, and comparisons with criteria, constraints, or components stay COMPLEX (AC2);
  - French–English pairs for L1, L2, L4, L6, and L7 (AC3);
  - L5 only raising, with abstention preserved for missing or partial context (AC4).
- `tests/classification-calibration.test.ts`: the rr7-012 over-classification fixture is reworded with explicit criteria (D8). It is the only changed existing test.

**Measured impact.** Classifications were compared per record against `origin/main` (`ad5109b`).

| Corpus | Records | Status/level changes | Confidence-only changes | Signal changes |
|---|---|---|---|---|
| V1.2 calibration | 140 | 0 | 0 | 0 |
| Story 0012 regression | 20 | 0 | 0 | 0 |
| V1.2 held-out (run once, regression only) | 60 | 0 | 0 | 0 |

The corrections therefore change behavior only on request shapes the corpora do not contain: mechanical code edits, criteria-free comparisons, migrate verbs, proof noun frames, French rollback wording, and approvals of higher-level tasks. Accuracy on real traffic is not measured.

On the 712 distinct string inputs of the existing test files, data-loss and security engagement differ from `main` on exactly one input. That input is the L3 target, "Rename the auth module's config keys to snake_case.", whose incidental security engagement is removed (AC4).

**Validation.**
- `npm test`: 229/229 pass.
- `npm run typecheck` and `npm run build` pass.
- `npm run benchmark`: no new severe under-classification, safety-floor violation, false actionable, or correct-abstention-to-actionable, and no over-classification rate increase.
- `npm run evaluate:classification` (calibration, compared with Story 0008 increment D): completed. The output was written outside tracked data and deleted.
- `npm run qualify:claude`: passed on Claude Code 2.1.330 and 2.1.335. It uses a local fake API and a dummy key, so there was no paid inference.
- `git diff --check`: clean.

**Not validated.**
- The Desktop app runtime.
- OpenCode runtime: not launched, and the adapters are unchanged.
- Provider behavior.
- Routing quality, latency, or cost effects.

**Observation (out of scope, pre-existing on `main`).** A possessive apostrophe such as `services'` is read as a quotation mark (`ARTIFACT_QUOTED_OR_EXAMPLE`, `OPERATION_NEGATED_OR_QUOTED`), so the request abstains. It is recorded for a future Story; no change is made here.

## 13. Owner acceptance — 2026-12-09

The owner accepted Story 0020 on 2026-12-09 on the evidence in Section 12. Acceptance does not authorize delivery (commit, push, pull request, merge), branch deletion, or the plugin release; each needs separate owner authorization.

### Delivery

With owner authorization, the work was committed on `story/0020-level-projection-corrections` as `27ef008`. PR #38 passed its `validate` CI check, and the owner approved the merge. It was merged into `main` on 2026-12-09 with merge commit `b52eaf9`.

No package, installation, or release is part of this delivery (D9). The installed Claude Desktop plugin 0.3.1 does not include these corrections until a separately authorized release (proposed 0.3.2). Branch deletion was not authorized, so `story/0020-level-projection-corrections` was retained.

### Release

On 2026-12-09 the owner authorized Claude Desktop plugin 0.3.2 (D9).

- **Version bump.** PR #40 was merged as `bbd108f`.
- **Build and qualification.** The artifact was built from a clean clone of `main` at `bbd108f` (`npm ci && npm run build:claude`). On that exact build, `npm run qualify:claude` passed on Claude Code 2.1.330 and 2.1.335. Hash of `hooks/register.js`: `7b6e9d6b235d15565b25fb2fc76d899248bd02911b47eca0a31fccf69bfb4fb0`.
- **Installation.** It was installed locally as a new read-only version folder, with 0.3.1 kept for rollback. The owner checked it in Desktop.
- **Publication.** Tag `claude-desktop-v0.3.2` (on `bbd108f`) and a GitHub release, marked Latest.
- **Contents.** The build also contains Story 0019 (PR #36), which is assessment-only and changes no level, model, or effort.

The evidence boundary is unchanged from Section 12. With owner authorization, the merged Story 0020 delivery branches were deleted before the release.
