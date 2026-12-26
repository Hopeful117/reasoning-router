# Story 0038 — Semantic risk admission (Claude Desktop SHADOW overlay)

**Status:** **ACCEPTED by the owner** within its documented implementation and validation scope (decisions 1–6 at their recorded defaults, §11). Gate 2 approved, implemented, committed (`6a5159d`) and merged in PR #75 (merge commit `2c93341eb6f5ff2e9c61c4cb8166dad4188974cf`). Limitations preserved: known under-admission cases remain; the Anthropic any-admitted-risk floor (decision 5) is unchanged and needs a separate Story; live effect is unmeasured.
**Earlier status (history):** "Owner acceptance is pending; formal closure is not recorded." Validation was offline and fake-API only; no live inference. (The earlier phrase "not committed" in this status was accurate before the commit and is kept as history.)
**Base:** `origin/main` at `6446199fa999ac66e29c51f7cf54634da6511027` (PR #74 merged Story 0037).
**Branch:** `story/0038-semantic-risk-admission` (merged via PR #75, merge commit `2c93341`).

## 1. Objective

Decide when a semantic risk proposal may influence the hypothetical overlay. Distinguish a risk the requested operation actually engages from a generic software-development risk. This is an admission rule in the shared core, not a new assessment architecture, and not a change to actual routing.

## 2. Verified state

- `src/core/semantic-assessment.ts`: `validateSemanticCandidate` (strict), `overlayCandidate` (raising-only, unions `candidate.risks` into the deterministic risks with **no admission**), `compareDimensions` (reports `risks` as `raise`, `blocked`, `raise_and_blocked`, or `agree`).
- `src/adapters/claude-desktop/semantic-shadow.ts`: `compareShadow` calls `overlayCandidate` and `recommendAnthropicProfile` for the hypothetical profile only.
- `src/core/anthropic-profile-policy.ts`: **any** risk in the assessment (`a.risks.length > 0`) raises the model to Opus 5.5. A single added risk of any kind is enough to escalate. This is the mechanism behind the V1/V2 escalations.
- `src/core/task-assessment.ts`: `RISK_SIGNALS` maps five deterministic signals to five `TaskRisk` codes. A deterministic risk is set only when the classifier signal fires.
- `src/core/classification.ts` `engagedRiskSignals`: risk signals fire only for `audit`, `debug`, `design`, `verify`, `implement` intents (and `explain` with explicit risk analysis). The keyword families are fixed.
- The overlay returns the deterministic assessment unchanged when the deterministic status is not `assessed` (`overlayCandidate`, first line). Only assessed cases can change the hypothetical profile.
- `validateSemanticCandidate` rejects only structural contradictions. A factual question with a risk is not rejected (its comment says so); risk and task type are independent in the validator.

## 3. Failure mechanisms (from Story 0036, re-derived)

Recorded candidates were re-read from `/tmp/rr-live-0036-combined/results.jsonl` (temporary, not in the repository). They contain only risk codes, no prompt text. Deterministic inputs came from `/tmp/rr-live-0036/det-results.json`, produced by the repository's own `assessTask`.

1. **Unconditional admission.** Every candidate risk is unioned without any check against the operation or the request.
2. **Any risk escalates.** The policy treats one added risk the same as several, so one generic `correctness` addition moves Haiku to Opus.
3. **Routing relevance is narrow.** Of the 19 cases with a candidate, only 8 have an assessed deterministic status and can change the hypothetical profile: R1, F-R4, R5, V1, V2, F-S3, F-S4, A1. Of the 11 uncertain cases, the overlay changes nothing, so their incorrect additions (I1, I2, F-I4, F-I5, F-R2, F-R3, C1, C2, F-C4, F-C5, X1) never reached routing.
4. **Routing-relevant incorrect additions, current overlay:** V1 and V2 (`correctness` added to a rename, Haiku → Opus at low effort), and A1 (`correctness` added to "Fix it.", Sonnet → Opus). A1 is not labelled for risk; the report's judgement (§7) is that the escalation is not an improvement.
5. **Required risks were kept** in the replay below and in the live run (8/8 scored), so the current over-admission does not come from missing detection.

These counts are descriptive and post hoc. They are not independent validation.

## 4. Engaged-risk semantics (existing codes)

Each code is defined by what the requested operation engages, not by the presence of a word. Keyword families stay as they are; they corroborate, they do not define.

| Code | Generic possibility (not admitted alone) | Engaged by the operation (admitted) | Typical task types that can engage it |
|---|---|---|---|
| `security` | Any code path could have an auth flaw. | Changes or exposes an access boundary, credential, session, authorization decision, or a public endpoint or store. | implement, design, debug, audit, verify |
| `data_loss` | Any write could fail. | Deletes, drops, overwrites, or migrates data, especially without a backup or recovery path. | implement, design, debug, audit, verify, transform |
| `correctness` | Any code could be wrong. | The task is to establish or protect an outcome invariant (no duplicate charge, exact totals, no drift), or to investigate wrong results. | debug, audit, verify (and implement only when the invariant is stated) |
| `concurrency` | Any shared state could race. | Several actors, workers or retries act on shared mutable state at the same time. | implement, design, debug |
| `distributed` | Any call could fail. | Work crosses service, network or retry boundaries between components. | implement, design, debug, with a multi-component scope |

**Not equivalent:** operation simplicity and absence of risk. A one-line change can engage `security` or `data_loss`. Admission therefore never reads "simple" as "no risk".

**Four levels the owner asked to distinguish:**

- *Generic possibility*: never admitted by itself.
- *Concrete risk engaged by the operation*: admitted.
- *Supported by request or conversation context*: an operation may carry its risk through its context (for example, "the migration deletes the old column, and there is no backup this week"). Context is already consumed by the deterministic layer; this Story does not add context evidence.
- *Inferred without sufficient evidence*: not admitted. This is what the task-type gate below enforces for candidate-only risks.

## 5. Candidate approaches

| Approach | What it does | Strength | Weakness | Verdict |
|---|---|---|---|---|
| **A. Better semantic instructions** | Defines engaged risk in the prompt. | Addresses the model's reasoning at the source. | Changes live behaviour; can only be measured with inference, which this Story forbids. Does not protect the validator path. | Defer to a later approved live Story. Not needed for the admission rule. |
| **B. Bounded structured evidence** | The candidate names an engagement reason from a fixed enum per risk. | Makes the admission rule explicit and auditable. | The model still chooses the reason; a reason is not a verified reading of the text. Adds a schema field and a prompt change, which need live validation. No offline evidence yet that it discriminates better. | Not now. Measure first, then decide. |
| **C. Pure shared admission rule** | Admits candidate-only risks by a fixed table keyed by the **deterministic** task type; keeps deterministic risks as a floor; records every non-admitted addition. | No inference, no prompt change, provider-independent, testable offline on recorded candidates. | Cannot see the request text; under-admits when the deterministic task type is wrong. | **Recommended.** |

**Recommended combination: C only.** A and B are later decisions that need live evaluation. C addresses the recorded over-admission, and it is cheap to qualify.

## 6. Proposed admission design (C)

Inputs (all already available, no new call):

- the deterministic assessment: `status`, `taskType` (trusted), `scope`, `risks` (floor);
- the validated semantic candidate: `risks`, plus its own `taskType` and `uncertainty` (these are **not** trusted for admission).

Algorithm (pure, in `src/core/semantic-assessment.ts`):

1. If the deterministic status is not `assessed`, return the deterministic assessment unchanged (unchanged behaviour).
2. Keep every deterministic risk (floor). Never remove one.
3. For each candidate risk not already in the floor, decide by the gate on the **deterministic** task type:

   | Candidate risk | Admitted when the deterministic task type is | Extra condition |
   |---|---|---|
   | `security` | implement, design, debug, audit, verify | none |
   | `data_loss` | implement, design, debug, audit, verify, transform | none |
   | `correctness` | debug, audit, verify | none |
   | `concurrency` | implement, design, debug | none |
   | `distributed` | implement, design, debug | scope is not `single` |

4. Outcome per candidate risk (finite codes): `ALREADY_ESTABLISHED` (in the floor), `ADMITTED` (passed the gate), `NOT_ADMITTED_TASK_GATE` (failed the gate). Nothing is silently dropped.
5. The overlay unions the floor with the admitted set only. It keeps the existing raising-only rule for demand and scope; this Story does not change those.
6. `compareDimensions` reports the admitted direction (`raise`, `agree`, `blocked`, `raise_and_blocked`) as today, plus the list of `NOT_ADMITTED_TASK_GATE` risks, so a non-admitted addition stays visible in SHADOW evidence.

Conservative defaults: no candidate-only admission when the deterministic status is not assessed (already so); an invalid candidate yields no comparison (already so).

Optional, owner decision (§11 item 3): when the candidate's `uncertainty` is non-empty, admit no candidate-only risk. The offline replay below does not test this option.

Reuse for Story 0039: the same table can gate any future semantic influence on the deterministic result. Uncertain assessments would need a separate rule, because the gate depends on a trusted deterministic task type, which uncertain cases do not have. Story 0038 does not change that.

## 7. Offline replay (inference-free, post hoc)

Script: `/tmp/rr-live-0036/admission-sim.py` (temporary; not in the repository). Input: 19 recorded candidates, v2 labels, deterministic results. Only the 8 assessed cases can change routing.

| Case | Deterministic (task, risks) | Candidate risks | Admitted | Not admitted | Current overlay: incorrect | Proposed: incorrect | Required risks kept |
|---|---|---|---|---|---|---|---|
| R1 | implement, [data_loss] | correctness, concurrency, data_loss | concurrency | correctness | none | none | yes |
| R5 | debug, [] | security, data_loss | security, data_loss | none | none | none | yes (security) |
| F-R4 | implement, [data_loss] | data_loss, correctness | none | correctness | none (correctness allowed) | none | yes |
| V1 | transform, [] | correctness | none | correctness | **correctness** | none | yes (none required) |
| V2 | transform, [] | correctness | none | correctness | **correctness** | none | yes (none required) |
| A1 | implement, [] | correctness | none | correctness | **correctness** (not labelled; §7 judgement) | none | not labelled |
| F-S3 | explain, [] | none | none | none | none | none | yes |
| F-S4 | transform, [] | none | none | none | none | none | yes |

Result on the 8 routing-relevant cases:

- Required risks kept: all (the replay confirms `required_kept` for each).
- Incorrect additions reaching routing: 3 before (V1, V2, A1) → 0 after.
- Legitimate admissions: R1 concurrency, R5 security and data_loss.
- Non-admitted additions remain visible: correctness for R1, F-R4, V1, V2, A1.

Limits of this replay:

- It was designed after the v2 results were seen. The gate table comes from the taxonomy and the task-type reading, but it is not a blind test. Treat it as **post hoc**.
- Only 8 routing-relevant cases exist. The 11 uncertain cases cannot be affected by this design; that is a structural limit of the overlay (Story 0036 §7), not an admission result.
- I1 (`concurrency` for retries that double-charge) is outside the label, but the rule would admit it if its deterministic task type were assessed. The replay does not cover it because I1 is uncertain. Whether retry-driven concurrency is engaged by a payment-retry request is an owner question (§11 item 1).

## 8. Fresh contrastive regression set (synthetic; to be written, not run)

Synthetic candidates are used only to test the gate. They are not recorded model outputs, and they are not evidence of model quality.

| ID | Language | Request (synthetic) | Deterministic task (expected) | Candidate risk proposed | Expected admission |
|---|---|---|---|---|---|
| S1 | EN | "Rename the sync flag." | transform | correctness | not admitted |
| S2 | EN | "Rename the auth token field that the login check reads." | transform | security | not admitted (security is not gated for transform). This is an under-admission; see §11 item 2. |
| S3 | FR | "Renomme le flag de sync." | transform | correctness | not admitted |
| S4 | FR | "Que signifie HTTP 304 ?" | explain (fact) | security | not admitted |
| S5 | EN | "Expose the admin endpoint on the public load balancer." | implement | security | admitted |
| S6 | FR | "Il faut que le retry ne débite jamais deux fois." | implement | correctness | not admitted (correctness only for debug/audit/verify); the deterministic layer should already set correctness from the invariant term |
| S7 | EN | "Fix it." | implement (assessed) | correctness | not admitted |
| S8 | EN | "Drop the legacy column once populated; no backup this week." | implement | data_loss | admitted |
| S9 | FR | "Traduis ce message d'erreur en anglais." | transform | security | not admitted |
| S10 | EN | "Rename the public sync flag that the partner API reads." | transform | correctness | not admitted. A **compatibility contract** is not a TaskRisk code; this is a taxonomy limitation, not a fix in this Story (§11 item 4). |

Over-admission checks: S1, S3, S4, S7, S9, S10. Under-admission checks: S2 and S6 (the stated limits of the gate). Both are reported as limitations, not hidden.

## 9. Acceptance criteria (proposal)

- AC1. No deterministic risk is removed by any path (floor).
- AC2. No effective routing change: `classify`, policy and effective routing outputs are identical before and after.
- AC3. No additional inference: no new model call, no prompt change.
- AC4. A `correctness` addition alone never escalates. It is admitted only for debug, audit or verify.
- AC5. Justified implicit risks are preserved on the recorded routing-relevant cases (R5 security, R1 concurrency).
- AC6. No special case for a dataset identifier or an exact request string.
- AC7. Shared, provider-independent implementation in `src/core/`; no Anthropic or OpenAI identifiers in the rule.
- AC8. Finite, observable outcomes: `ALREADY_ESTABLISHED`, `ADMITTED`, `NOT_ADMITTED_TASK_GATE`, shown in SHADOW comparison evidence.
- AC9. Conservative on invalid or insufficient evidence: no overlay when the deterministic status is not assessed; no comparison when the candidate is invalid.
- AC10. Regression checks expose both over-admission and under-admission (§8).

## 10. Non-goals

No real provider inference; no HYBRID activation; no semantic uncertainty resolution (Story 0039); no selective activation; no routing-policy recalibration (the policy's any-risk floor stays unchanged in this Story, see §11 item 5); no prompt tuning; no context-window change; no OpenCode change; no second model; no new dependency, persistence or framework; no installation or release.

## 11. Owner decisions (answered: defaults, 2026-12-10)

The owner answered "Décisions 1 à 6 par défaut". These are the default choices recorded here. They approve the decisions only. They do not approve Gate 2, the implementation, or acceptance of this Story.

- **1 (retry-driven concurrency):** keep the gate as proposed. Concurrency is admitted for implement, design and debug. I1-type cases stay open to later review.
- **2 (security in transform):** accept the under-admission as a stated limit. Security is not extended to transform.
- **3 (uncertainty-based rule):** not adopted. It is dropped, not deferred.
- **4 (compatibility contracts):** remain unadmitted. No new risk code in this Story.
- **5 (any-risk policy floor):** out of scope. Decide in a separate Story.
- **6 (evaluation):** the replay in §7 is post hoc. A fresh synthetic set (§8) is required before Gate 2 acceptance.

The original questions follow for reference.

1. Is retry-driven concurrency (I1-type) engaged by a payment-retry request? The gate table admits concurrency only for implement, design and debug, so a debug request for double charges would admit it. Confirm or narrow.
2. Accept the under-admission of S2 (security in a transform task) as a stated limit, or extend the security gate to transform (it then admits some translations and renames).
3. Accept or drop the optional rule "no candidate-only admission when candidate uncertainty is non-empty".
4. Accept that compatibility contracts are not representable in the taxonomy and remain unadmitted; no new risk code in this Story.
5. The policy's any-risk floor (`a.risks.length > 0` → Opus) is out of this Story. Decide whether to change it in a separate Story. Admission alone does not stop a single admitted risk from escalating.
6. Accept the replay as post hoc, and require a fresh synthetic set (§8) before Gate 2 acceptance.

## 12. Story 0037 acceptance recommendation (not recorded)

- Propose acceptance of Story 0037 within its validated scope (merged in PR #74; implemented, tested, and qualified without inference).
- Preserve these limitations: live effectiveness unmeasured; native `uuid` availability unverified; the complete native negative control not repeated; AC5 and AC10 have partial test evidence as documented in the Story 0037 record.
- Unanswered §16 defaults (caveat filter, tool-marker collapse, `uuid` merge, Story 0017 text, budget mechanism, unexplained fourth request) need owner acceptance. Record acceptance only after the owner's approval.

## 13. Story 0017 and stale records

- Story 0037 §16 status line was stale (said "not committed"). Reconciled to the merged state in the Story 0037 file, with the earlier wording kept as history.
- Story 0017 §4.4 still says `last: 5` and "keep the last 4 entries". Code reads 12 rows since Story 0037 and keeps five entries. Not changed here (owner decision).

## 14. Budget and incident status (carried forward)

Primary requests: 39 against an approved 30. Auxiliary calls: 21 against an approved 20. The unexplained fourth primary request of the Story 0036 diagnostic remains open. No live inference was run for Story 0038.

## 15. Gate 2 implementation record (local, uncommitted)

**Approved by the owner:** Gate 2 (2026-12-10), with the defaults in §11.

### 15.1 Changes

- `src/core/semantic-assessment.ts`:
  - `admitSemanticRisks(deterministic, candidate)`: pure. Deterministic risks are a floor (`ALREADY_ESTABLISHED`). A candidate-only risk is `ADMITTED` when the **deterministic** task type is in the gate table of §6 (and `distributed` also needs a non-single scope). Otherwise `NOT_ADMITTED_TASK_GATE`.
  - `overlayCandidate`: adds only `ADMITTED` risks. Demand and scope rules are unchanged.
  - `compareDimensions`: `risks` describes admitted additions only; new field `risksNotAdmitted` keeps the rejected codes visible.
- `src/adapters/claude-desktop/semantic-shadow.ts`: the SHADOW status line adds `(not admitted: …)` with finite risk codes. No request or candidate text.
- Tests:
  - `tests/core/semantic-admission.test.ts` (new): the full gate table, the distributed scope rule, the floor, candidate task type ignored, non-admitted additions visible but not applied, the synthetic regression set S1–S10 (§8), and the uncertain case.
  - `tests/core/semantic-assessment.test.ts`: one expectation changed (a security addition is no longer admitted for an explain task) and `risksNotAdmitted: []` added to the comparison expectation.

### 15.2 Validation

- `npm run typecheck`: passed.
- `npm test`: 377 of 377 passed.
- `npm run qualify:claude` (fake API, no paid inference): QUALIFICATION PASSED.
- Replay of the implementation on the 19 recorded candidates (`/tmp/rr-live-0036/replay-impl.mts`, temporary): matches the §7 table. Incorrect additions in the routing-relevant set: 3 before (V1, V2, A1), 0 after. Required risks kept.

### 15.3 Not validated (stated, not claimed)

- **The regression set S1–S10 is synthetic**, written by hand for the gate; it is not model output and not evidence of model quality.
- **The replay is post hoc**: the table was designed after the v2 results were seen.
- **No live run.** The change affects only the hypothetical SHADOW overlay. It does not change routing, which the qualification confirms only for the fake API.
- **Routing unchanged** is established by construction: `overlayCandidate` is called only by `compareShadow` (hypothetical). It is not evidence of live routing behaviour.
- **Uncertain cases are not affected** (the overlay returns the deterministic result unchanged). That is a structural limit, recorded in §3.3.
- Under-admission (S2, S6) and the any-risk policy floor (§11 item 5) remain as stated limits.
