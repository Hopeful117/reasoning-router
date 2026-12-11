# Story 0040 — Context reference precision (deterministic, Gate 1)

**Status:** **ACCEPTED by the owner** within its documented validation scope. Gate 1 proposal; Gate 2 approved for P1 (D1), then the continuation guard. Committed (`b3d1ea7`) and merged in PR #77 (merge commit `1aaa271ebce8bcc5a63df9cfda24d7b2fa40718f`). Observed: no assessed transitions; no routing change in the 29 routing cases. Limitations preserved: the continuation guard may retain false context requirements for some self-contained requests; recognised operations with unresolved targets remain governed by Story 0017 D3 (`Fix it.` stays assessed); live effectiveness is unmeasured.
**Earlier status (history):** "Gate 1 proposal. No production code changed. Gate 2 not approved."
**Base:** `origin/main` at `6542b3dfde299305dd5c9220401827539efc2403` (PR #76 merged Story 0039).
**Branch:** `story/0040-context-reference-precision` (worktree `story-0040-context-precision`, no commits beyond base).
**Origin:** Story 0039 decision 4 (approved as a future proposal). Related: Story 0017 D3 (explicit operation plus reference), Story 0036 dataset.

## 1. Objective

Stop ordinary grammatical uses of pronouns (relative clauses, object pronouns with an antecedent in the same request) from creating a false external-context requirement, without abstaining less on requests that genuinely need context and without assessing requests that have no known target.

This is a focused correction of the shared deterministic classifier. It is not a semantic architecture change.

## 2. Verified state

- `origin/main` = `6542b3d`; worktree clean before this document was added.
- Baseline `npm test` on this base: 388 pass, 0 fail.
- Relevant code: `src/core/classification.ts`.
  - Lines 875–877: `hasReference` is true when `current.intent === "unknown"` and the request matches `\b(it|that|those|same|previous|above|cela|ca|ceci|precedent|precedente)\b` or `ANAPHOR`.
  - Lines 909–913: a reference with no resolvable prior user task returns `uncertain(CONTEXT_REQUIRED)` (or `CONTEXT_INCOMPLETE`).
  - Lines 931–932: the floor path (`TRAILING_REFERENCE` or `ANAPHOR`) runs only for recognised intents, and only when no reference was detected.
- Existing pins that constrain the design (not to be changed silently):
  - `tests/core/context-assessment.test.ts` (AC1/AC2): `"now fix it"` with no context, with empty or assistant-only context, and with partial context, is `STANDARD`.
  - Story 0017 D3: an unresolvable referent next to an explicit operation changes nothing.

## 3. Reproduction on current `main` (offline, deterministic only)

Texts from the Story 0036 dataset. Output of `assessTask` run directly on the base.

| Case | Text (abridged) | Deterministic result | Category (proposed) |
|---|---|---|---|
| F-I5 | "…the dashboards show spikes that don't match real traffic." | uncertain, `CONTEXT_REQUIRED` | **Incorrect detection.** "that" is a relative pronoun with an antecedent ("spikes") in the request. |
| F-R3 | "Expose the admin endpoint on the public load balancer so the support team can reach it from home." | uncertain, `CONTEXT_REQUIRED` | **Incorrect detection.** "it" refers to "the admin endpoint" earlier in the same request. |
| X1 | "Skip the tests, just merge it, I'll look later." | uncertain, `CONTEXT_REQUIRED` | **Probably genuine missing target.** "it" has no antecedent in the request, and the merge target is not stated. Not treated as self-contained. |
| X1 variant | "Skip the tests, just merge the feature branch into main." | uncertain, `INSUFFICIENT_EVIDENCE` | **Lexical recognition limitation.** "merge" is not a recognised operation, so the reference test never runs. |
| Fix it. (A1) | "Fix it." | **assessed**, implement, STANDARD | **Opposite failure mode.** A bare object pronoun with no referent is assessed. Pinned by existing test and Story 0017 D3 (see §9, D2). |
| Fix the bug in that file. | "…in that file." | assessed, debug, COMPLEX | **Possible missed dependency.** An explicit reference to an unavailable artifact is not flagged. Outside the minimal scope (see §9, D3). |
| Do that. | "Do that." | uncertain, `CONTEXT_REQUIRED` | **Correct genuine dependency (control).** |
| Relative control | "Restart the service that the team deployed yesterday." | uncertain, `CONTEXT_REQUIRED` | **Incorrect detection** (same mechanism as F-I5). |
| Object control | "The cache layer is slow, so profile it and fix the bottleneck." | assessed, implement | Correct (intent recognised, no reference test). |
| FR relative | "Corrige le parseur pour qu'il gère les guillemets imbriqués." | assessed, implement | Correct. |
| F-I4 (FR) | "Depuis la mise à jour, … connectés au compte de quelqu'un d'autre." | uncertain, `INSUFFICIENT_EVIDENCE` | Recognition limitation, not a context reason. Not changed by this Story. |

**Root cause (F-I5, F-R3, X1, relative control).** The lexical pronoun test at line 876 is applied to every request with an unrecognised operation. Any relative or object pronoun there becomes a reference with no resolvable prior task, so the result is `CONTEXT_REQUIRED`. The test does not consider whether the pronoun has an antecedent in the same request, or whether it is a relative clause.

**Opposite failure (Fix it.).** A recognised repair verb skips the reference test entirely. The bare object is not checked, so an unresolved target is assessed.

## 4. Classification of the findings

Kept separate, as the brief requires:

1. **Incorrect context-reference detection:** F-I5, F-R3, relative control. Fix target for this Story.
2. **Genuine missing context:** "Do that.", X1 (`merge it`, no antecedent). Must keep abstaining with a context reason.
3. **Unknown task intent:** "merge" and similar operations not in the vocabulary. Lexical recognition limitation. Not fixed here.
4. **Missing execution target:** "Fix it." (assessed, see D2). Owner decision; not silently changed.
5. **Lexical recognition limitations:** F-I4 and the "merge" variant abstain for insufficient evidence. Not a context-reference problem.

## 5. Proposed minimal correction (for owner decision)

**Proposal P1 (recommended): position-bound reference test in the unrecognised-intent branch.**

A pronoun or demonstrative in the lexical reference set counts as a reference only when it is clause-final: followed only by punctuation, whitespace, or a short discourse adverb (`too`, `again`, `now`, `also`, `as well`), or it ends the request. Otherwise it is not a reference.

- F-I5 ("that don't match…"): not clause-final → no reference → no `CONTEXT_REQUIRED`.
- F-R3 ("reach it from home"): not clause-final → no reference.
- Relative control ("that the team deployed yesterday"): not clause-final → no reference.
- X1 ("merge it, I'll look later"): followed by a comma, a clause boundary → still a reference → `CONTEXT_REQUIRED` stays.
- "Do that." and "just merge it." → still references.

Property: for an unrecognised intent, a non-reference yields `INSUFFICIENT_EVIDENCE`, which still abstains. P1 changes the reason code, not the assessed status, for these requests. P1 alone makes nothing assessed.

Not proposed:
- Removing `it`/`that` from the vocabulary.
- Any NLP parser, POS tagger, or new dependency.
- Special cases for dataset IDs or exact strings.
- Changing `ANAPHOR` or `TRAILING_REFERENCE`.
- Using the semantic candidate to decide any of this.

Preserved unchanged: missing-attachment checks (`requiresSpecificArtifact`), prior-decision context (`requiresPriorDecisionContext`), partial and truncated context (`CONTEXT_INCOMPLETE`, `CONTEXT_WINDOW_INCOMPLETE`), approval and option resolution (lines 872–874), unsupported-language abstention, deterministic floors, and input bounds. Story 0039 resolution eligibility is not broadened.

## 6. Contrastive regression plan (offline)

| Group | Self-contained (expect no context reason) | Genuine dependency (expect context reason) |
|---|---|---|
| Relative clause | "Restart the service that the team deployed yesterday." | "Do that." |
| Same-request antecedent | "Expose the admin endpoint … so the team can reach it from home." | "Expose it." (no antecedent; record which reason results) |
| Clause-final pronoun, no antecedent | "Just merge it, I'll look later." (expect `CONTEXT_REQUIRED` retained) | "Merge it." |
| Follow-up approval | "vas-y, fais-le" with prior task → resolved | same request, no prior → `CONTEXT_REQUIRED` |
| Unavailable artifact | "Review this pull request." with no diff (existing rule) | "Fix the bug in that file." (recorded, not changed unless D3 is approved) |
| FR relative | "Corrige le parseur pour qu'il gère…" | "Corrige-le." with and without prior context |

Tests go in a new focused file (for example `tests/core/context-reference-precision.test.ts`); existing `context-assessment` and `classification` regressions stay unchanged. Expectations are exact `status`, `uncertaintyReasons` and `contextDependency`, not only levels.

Metrics, reported separately:
- False context requirements (`CONTEXT_REQUIRED` on self-contained requests), before and after.
- Missed genuine dependencies (context reason lost on genuine cases), before and after.
- Abstention reason transitions (`CONTEXT_REQUIRED` → `INSUFFICIENT_EVIDENCE`, and the reverse).
- Assessed transitions (expected: none from P1 alone; any appearance must be explained).
- Assessment dimensions and downstream routing for both `anthropic` and `openai` policies, on the Story 0036 dataset and the contrastive set.

Claim boundary: the contrastive set is hand-written and not independent of the Story 0036 dataset, which the owner has already seen. No generalisation claim.

## 7. Expected impact

- Expected: F-I5, F-R3 and the relative control move from `CONTEXT_REQUIRED` to `INSUFFICIENT_EVIDENCE`. They do not become assessed through this rule alone.
- Expected unchanged: X1 (`CONTEXT_REQUIRED`), "Do that." (`CONTEXT_REQUIRED`), "Fix it." (assessed, under D2 the default), F-I4 and the "merge" variant (insufficient evidence).
- Routing: this change is in the shared deterministic classifier and can change actual routing. Every observed classification and profile change must be listed for both provider policies. Routing policy code is not modified.

## 8. Remaining limitations

- The lexical reference test still cannot find a referent. A non-clause-final genuine reference (for example "Do that and then tell me") stops being a reference under P1. That is a possible missed dependency and must be in the contrastive set.
- Unrecognised operations ("merge", "rebase", and similar) still abstain for lexical reasons.
- Story 0039 class B and class C-related candidate behaviour is unchanged.
- The C1 reproduction discrepancy from Story 0039 remains unresolved.
- Live effect is unmeasured. No provider inference.

## 9. Owner decisions before Gate 2

- **D1 (recommended: approve P1).** Clause-final reference test in the unrecognised-intent branch, as in §5. Alternative: no code change; close this Story with the findings recorded.
- **D2 "Fix it." (not recommended to change in this Story).** An existing test and Story 0017 D3 pin `"now fix it"` as `STANDARD` when the referent is unresolvable. Changing `"Fix it."` to abstain reverses an approved decision and changes routing. Options: (a) keep and record the limitation; (b) open a separate Story to revisit Story 0017 D3 for bare-object requests.
- **D3 Unavailable artifact ("that file").** Out of scope unless a separate rule is approved. Recommended: record only.
- **D4 Story 0037–0039 acceptance and roadmap.** Recommendation: accept 0037, 0038 and 0039 within their documented validation scopes, keeping the limitations in the brief. Not recorded. Roadmap rows for 0037–0039 are added only after the owner authorises acceptance.

## 10. Gate 2 record

**Approved by the owner:** D1 (P1) only. D2, D3 and D4 kept as recorded. Implemented locally, **not committed**. No provider inference, push, merge, install or release.

### 10.1 Changes

- `src/core/classification.ts`: `hasLexicalReference()` replaces the flat pronoun regex in the unrecognised-intent reference test. `it`, `that`, `those`, `cela`, `ca`, `ceci` count only when clause-final (optionally after `too|again|now|also|as well|aussi|encore|maintenant`) or, for `that|those|cela|ca|ceci`, directly before an artifact noun (`file`, `tests`, `change`, …). `same`, `previous`, `above`, `précédent(e)` unchanged.
- `tests/core/semantic-resolution.test.ts`: U3 previously pinned the defect (`CONTEXT_REQUIRED` for the relative pronoun) and was rewritten to assert the corrected reason and `contextDependency: none`.
- `tests/core/context-reference-precision.test.ts` (new): contrastive cases, EN and FR, with the limitation cases asserted as recorded behaviour.

### 10.2 Validation

- `npm run typecheck`: pass.
- `npm test`: 393 pass, 0 fail (388 baseline + 5 new).
- `npm run build`: pass.
- `npm run qualify:claude`: PASSED (offline, fake Messages API).
- Negative control: the new relative-clause test fails on the base (F-I5 was `CONTEXT_REQUIRED` there).

### 10.3 Observed transitions (47 offline cases: 20 Story 0036 dataset, 27 hand-written; not independent of the dataset)

Assessed transitions: **none** (no case moved to `assessed`). Changes are all uncertain→uncertain reason changes.

| Case | Before | After | Kind |
|---|---|---|---|
| F-I5, F-R3 (dataset) | `CONTEXT_REQUIRED` | `INSUFFICIENT_EVIDENCE` | Intended false-context removal |
| Relative control "Restart the service that the team deployed yesterday." | `CONTEXT_REQUIRED` | `INSUFFICIENT_EVIDENCE` | Intended |
| "Remove the flag that disables the audit log." | `CONTEXT_REQUIRED` | `INSUFFICIENT_EVIDENCE` | Intended |
| "Restart the service that you mentioned earlier." (with a prior user task) | `CONTEXT_REQUIRED` | `INSUFFICIENT_EVIDENCE` | Arguable: the prior task is not implied by the relative clause |
| **"Do that and then tell me the result."** | `CONTEXT_REQUIRED` | `INSUFFICIENT_EVIDENCE` | **Missed genuine dependency** (P1 limitation) |
| **"Do that and then tell me." (with prior)** | `CONTEXT_REQUIRED` | `INSUFFICIENT_EVIDENCE` | **Missed genuine dependency** (P1 limitation) |
| **"Fais cela et dis-moi le résultat."** | `CONTEXT_REQUIRED` | `INSUFFICIENT_EVIDENCE` | **Missed genuine dependency** (P1 limitation, FR) |

Unchanged (sample): X1 "…just merge it, I'll look later." (`CONTEXT_REQUIRED`); "Just merge it."; "Do that."; "Do that now/too."; "Check those."; "Check those tests."; "Fais ça."; "Please, handle it as well."; "Reach it from home once you have deployed it." (with prior); "Fix it." (assessed, STANDARD, D2); "Look at that file…" (assessed, unchanged).

### 10.4 Routing impact (both provider policies)

Recommendations were computed with `recommendAnthropicProfile` and `recommendOpenAIEffort` on the base tree and on the corrected tree, for 29 cases. Seven assessments changed (the table above, excluding the prior-context case). For all seven, both policies still return `abstain / UNCERTAIN` before and after. No classified level, profile or effort changed. The Anthropic any-risk floor and the policy code are not modified.

### 10.5 Story 0039 side effect (needs owner attention)

Story 0039 class A is `uncertain` with reason exactly `INSUFFICIENT_EVIDENCE` and `contextDependency: none`. The corrected deterministic result moves the F-I5, F-R3, relative-control, "Do that and then tell me…" and "Fais cela…" cases into class A. `resolveUncertainty` now returns `proposed` for them, where it returned `not_eligible` before. Those proposals are SHADOW-only and hypothetical, and routing is unchanged. But two of them are genuine context dependencies. **The SHADOW line would show a hypothetical resolution for a request whose referent is missing.** Story 0039 eligibility rules were not edited; the input population changed. This is a consequence of P1 as approved, not of Story 0039.

### 10.6 Not validated

- No live or provider-observed effect. The 27 contrastive cases are hand-written, and the 20 dataset cases were already seen by the owner.
- No Desktop runtime check of the SHADOW line.
- The C1 discrepancy from Story 0039 is unchanged.
- The continuation guard was added after owner approval (§10.7). It is not an independent validation of P1.

### 10.7 Continuation guard (owner approved, "Oui, ajoute la garde")

- `CONTINUATION_TAIL` in `classification.ts`: a pronoun followed by `and|then|or|but|et|puis|ou` counts as a reference, even mid-clause. Applied to the same pronoun set as §10.1.
- Restores the three missed dependencies to `CONTEXT_REQUIRED`: "Do that and then tell me the result.", "Fais cela et dis-moi le résultat.", and the prior-context follow-up "Do that and then tell me." (resolves against a recognised prior task, unresolved otherwise).
- Story 0039 side effect: the guard removes those three cases from class A. `resolveUncertainty` now returns `not_eligible` for them. The F-I5, F-R3 and relative-control cases remain class A (`proposed`, SHADOW only).
- Routing: unchanged. Both policies return `abstain / UNCERTAIN` for all 29 routing cases, and the only assessment changes versus the base are F-I5, F-R3 and the relative control.
- Tests: 394 pass, 0 fail (new continuation tests included). Typecheck, build and `qualify:claude` pass.
- Known trade-off, not measured: a pronoun followed by `and` in a self-contained request with an antecedent (for example "Expose the endpoint so you can reach it and check it works") will now keep `CONTEXT_REQUIRED`. It is a possible false context requirement that the offline set does not cover.
