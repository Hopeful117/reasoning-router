# Story 0039 — Semantic uncertainty resolution (SHADOW, Gate 1)

**Status:** **ACCEPTED by the owner** within its documented implementation and validation scope. Gate 2 approved and implemented (§14); committed (`c476ad5`) and merged in PR #76 (merge commit `6542b3dfde299305dd5c9220401827539efc2403`). Resolution is class A only, produces hypothetical proposals with unverified risks and no profile, and carries no routing effect. Class B remains excluded. The C1 reproduction discrepancy remains unresolved.
**Earlier status (history):** "Gate 2 approved by the owner and implemented locally (§14), not committed. Owner acceptance is pending." No provider inference, commit, push, merge, install or release.
**Base:** `origin/main` at `2c93341eb6f5ff2e9c61c4cb8166dad4188974cf` (PR #75 merged Story 0038).
**Branch:** `story/0039-semantic-uncertainty-resolution` (merged via PR #76, merge commit `6542b3d`).

## 1. Objective

Let a validated semantic candidate resolve some deterministic abstentions, in SHADOW only, when the available evidence is sufficient. Never resolve a case whose uncertainty is about missing information or ambiguity, and never let a resolution lower or replace a safety floor.

## 2. Verified state

- `src/core/classification.ts`: `UncertaintyReason` is `EMPTY_REQUEST`, `INVALID_INPUT`, `INPUT_LIMIT_EXCEEDED`, `CONTEXT_REQUIRED`, `CONTEXT_INCOMPLETE`, `AMBIGUOUS_OPERATION`, `CONFLICTING_EVIDENCE`, `INSUFFICIENT_EVIDENCE`, `UNSUPPORTED_LANGUAGE`. Abstention is emitted by `uncertain(...)` at the points listed in §3.
- `src/core/semantic-assessment.ts`: `overlayCandidate` returns the deterministic assessment unchanged unless its status is `assessed` (Story 0035 raising-only overlay). `admitSemanticRisks` (Story 0038) admits a candidate-only risk only from a trusted deterministic task type.
- `src/adapters/claude-desktop/semantic-shadow.ts`: `compareShadow` is called only for assessed deterministic results. An uncertain result is reported as `not compared`.
- `src/core/anthropic-profile-policy.ts`: `recommendAnthropicProfile` requires an assessed result with `level` and `confidence`. A profile cannot be computed from an uncertain or partial result.
- The semantic candidate contract (`SemanticCandidate`) carries `taskType`, `reasoningDemand`, `scope`, `risks`, and `uncertainty` (`AMBIGUOUS_OPERATION`, `INSUFFICIENT_EVIDENCE`). It has no confidence field and no free text.

## 3. Actual abstention reasons (observed, offline)

Measured by running the repository's `assessTask` on the 20 Story 0036 requests (`/tmp/rr-live-0036/abstention.mts`, temporary, no inference). For cases with prior turns, the conversation was supplied as `provided` context in alternating roles. This approximates the adapter's window; it is not a reconstruction of the live window. The reason for each uncertain case is taken from `uncertaintyReasons`.

| Class | Reason | Cases (Story 0036 dataset) | Evidence available | Resolvable by this Story? |
|---|---|---|---|---|
| A. Recognition limitation, self-contained request | `INSUFFICIENT_EVIDENCE` (no prior context needed) | I1, I2 (FR), F-I4 (FR), F-R2 (FR) | Full request text; no reference | **Yes, candidate-eligible** (subject to §5) |
| B. Recognition limitation with provided context | `INSUFFICIENT_EVIDENCE` (conversation `provided`, reference not recognised) | C2 (FR), F-C4, F-C5 (FR) | Conversation provided and complete | **Only with the candidate's own grounding**; blocked when the candidate declares ambiguity |
| C. False context requirement (lexical) | `CONTEXT_REQUIRED` on a self-contained request | F-I5, F-R3, X1 | Full request text; no reference | **No.** See §4: the cause is a deterministic lexical false positive, not missing information |
| D. Genuinely missing or ambiguous | `CONTEXT_REQUIRED`, `CONTEXT_INCOMPLETE`, `AMBIGUOUS_OPERATION`, `CONFLICTING_EVIDENCE`, `INVALID_INPUT`, `INPUT_LIMIT_EXCEEDED`, `EMPTY_REQUEST`, `UNSUPPORTED_LANGUAGE` | None in the recorded set | Missing or unreliable | **Never** |

Notes:
- Class C is the largest finding. Three of the eleven recorded uncertain cases abstain because the deterministic anaphor test (`\b(it|that|those|same|previous|above|…)\b` with an unknown intent, in `classification.ts` near the reference check) matches the words "that" and "it" as references. In "dashboards show spikes that don't match real traffic", "that" is a relative pronoun. In "so the support team can reach it from home" and "just merge it", "it" is an object pronoun. None of these requests has a referent to find.
- C1 is a discrepancy to report. The recorded deterministic status for C1 is `uncertain` (`det-results.json`), but this replay with the conversation supplied in alternating roles gives `assessed` (implement). The campaign's exact input is not reconstructed, so C1 is excluded from the class counts above. Do not treat either result as authoritative until the input is reproduced.

## 4. What is not a resolution case

- **Class C (lexical false context requirement).** A candidate cannot prove that a referent is absent, and resolving the abstention would hide the cause. The fix is a deterministic change to the reference test (a relative or object pronoun is not an anaphor without an antecedent need). It needs its own Story with deterministic tests and no inference. It is not part of 0039.
- **Class D (missing, ambiguous, conflicting).** These are the safety-relevant abstentions. Resolving them would fabricate the operation, the context, or the target. They stay abstentions.

## 5. Proposed resolution rule (candidate-eligible, class A and B only)

A resolution is proposed only when **all** of these hold:

1. The deterministic status is `uncertain`, and its reasons are exactly `INSUFFICIENT_EVIDENCE` (no `CONTEXT_*`, `AMBIGUOUS_OPERATION`, `CONFLICTING_EVIDENCE`, input or language reason).
2. The deterministic result carries no `CONTEXT_REFERENCE` signal that is unresolved. A class B case is eligible only when its conversation is `provided` and not partial.
3. The candidate is valid under the existing validator (`validateSemanticCandidate`).
4. The candidate's `taskType` is not `unknown`.
5. The candidate's `uncertainty` does **not** include `AMBIGUOUS_OPERATION`. An `INSUFFICIENT_EVIDENCE` declaration alone does not block (§6, observation O2).

The proposal is reported as a **resolution proposal**, with the candidate's `taskType`, `reasoningDemand`, `scope`, and the finite codes of any risks. It is not a profile. No Anthropic profile is computed, because no `level` or `confidence` is available from the deterministic side.

## 6. Observations from recorded candidates (offline, post hoc)

Candidates from `/tmp/rr-live-0036-combined/results.jsonl`, labels from `labels-v2.json`, same eligibility checks. Temporary script, not in the repository.

- **O1. The eligibility rule is decisive.** Of the eleven recorded uncertain cases (C1 excluded, §3), the reason rule excludes three (class C) and leaves seven (classes A and B). The ambiguity rule then blocks three of those seven (C2, F-C4, F-C5). Four remain: I1, I2, F-I4, F-R2.
- **O2. The candidate's own `INSUFFICIENT_EVIDENCE` declaration is universal among these seven.** All seven declare it, including cases whose task and demand are correct (F-I4, F-R2). Blocking on any uncertainty would resolve nothing. This is why §5 item 5 blocks only on `AMBIGUOUS_OPERATION`.
- **O3. Resolution outcomes under §5 on the recorded data:**
  - F-I4: task, demand and scope all match the v2 labels. Resolution correct.
  - F-R2: task, demand and scope all match. Resolution correct.
  - I1: task matches; scope is `multicomponent`, the label allows single or multistep. Over-scoped resolution.
  - I2: task matches; demand is `moderate`, the label allows only other demand levels. Wrong demand resolution.
  - C2, F-C4, F-C5: blocked by the candidate's `AMBIGUOUS_OPERATION`. F-C5's labels would have accepted the resolution, so this is a conservative miss.
- **O4. Required risks are not carried by a resolution.** F-I4 requires `security`. A resolution of F-I4 is correct on task, demand and scope, but it has no verified risk: the deterministic floor is empty, and Story 0038 cannot admit a risk from an untrusted task type (§7). A profile computed from this resolution would not escalate for security. This is why no profile is proposed (§5).

Summary of the recorded replay: two correct resolutions (F-I4, F-R2), two resolutions with a wrong dimension (I1 scope, I2 demand), three conservative blocks (C2, F-C4, F-C5), and three cases excluded for a lexical context requirement (F-I5, F-R3, X1). These counts are post hoc. The labels were set before this rule was written, but the rule was written after the v2 results were seen.

## 7. Story 0038 applied where there is no trusted task type

Story 0038 admits a candidate-only risk only when the **deterministic** task type engages it. An uncertain result has no trusted task type (`taskType` is `unknown`). This Story does not treat the candidate's task type as a trusted replacement:

- The candidate's `taskType` may be shown as a hypothetical field. It may not be used to admit a risk.
- Every candidate-only risk on a resolution is reported as `NOT_ADMITTED_NO_TRUSTED_TASK` (a new finite code, distinct from `NOT_ADMITTED_TASK_GATE`). It is never applied.
- The resolution therefore has an empty verified risk set. It is labelled `risks: unverified`, and the comparison shows the candidate's codes next to that label.

## 8. Safety invariants (proposal)

- **I1.** No effective routing change. `classify`, the policy, and effective routing are unchanged.
- **I2.** No semantic call beyond the existing one. No second inference, no new model.
- **I3.** No removal of a deterministic risk or safety floor. An uncertain result has none, so none can be removed.
- **I4.** No resolution from the candidate's declared confidence alone. The rule uses reasons, signals, validity, and the candidate's ambiguity declaration. The candidate has no confidence field.
- **I5.** No fabricated context. A resolution is never computed when context is missing, incomplete, partial, or unresolved.
- **I6.** An invalid candidate is never promoted. Only the existing validator's `ok: true` result is considered.
- **I7.** A resolution never produces a profile while its risk set is unverified (§7).
- **I8.** MANUAL never reads or resolves. ADVISOR and AUTO behave as now. Turn pinning and subagent behaviour are unchanged. Native resource limits and OFF-by-default semantic inference are unchanged.
- **I9.** The Anthropic and OpenAI policies are unchanged.
- **I10.** Every outcome is a finite code. Nothing from the request text or the candidate's free text is shown.

## 9. Minimal design

1. In `src/core/`, a pure function `resolveUncertainty(deterministic, candidate)`. It returns `not_eligible(reason)`, `blocked(AMBIGUOUS_OPERATION)`, or `proposed(taskType, reasoningDemand, scope, riskOutcomes)`. It uses only the existing types.
2. Reuse `admitSemanticRisks`' outcome codes. Add one code, `NOT_ADMITTED_NO_TRUSTED_TASK`, used only by this function.
3. In `src/adapters/claude-desktop/semantic-shadow.ts`, the SHADOW path calls the function only when the deterministic status is `uncertain`. It reports the result in the existing SHADOW status line, as a separate `resolution:` clause with finite codes.
4. No change to `overlayCandidate`, `compareDimensions`, `recommendAnthropicProfile`, or the policy.

No new framework, orchestration layer, dependency, service, or database.

## 10. Evaluation and regression plan (no inference)

Fresh synthetic requests, English and French, used to test the rule. Candidates are invented for the rule, not recorded output.

| ID | Language | Request (synthetic) | Expected |
|---|---|---|---|
| U1 | EN | "Our customers are charged twice when a request is retried. Look at the payment flow." (self-contained, unrecognised verb) | resolution proposed, task not unknown, risks unverified |
| U2 | FR | "Les clients sont débités deux fois quand la requête est relancée, regarde le flux de paiement." | resolution proposed |
| U3 | EN | "Pages got slow after the last deploy, and the dashboards show spikes that don't match traffic." (class C) | not eligible: CONTEXT_REQUIRED (no resolution; deterministic defect noted) |
| U4 | FR | "Renomme le flag de sync." with a deterministic uncertain status and a candidate `AMBIGUOUS_OPERATION` | blocked: AMBIGUOUS_OPERATION |
| U5 | EN | "Fix it." (class D) | not eligible: AMBIGUOUS_OPERATION or unresolved; no resolution |
| U6 | EN | follow-up "and the old one?" with a prior turn, but the conversation is partial | not eligible: partial context |
| U7 | FR | "vas-y, fais-le" with a complete prior turn and a candidate with `INSUFFICIENT_EVIDENCE` only | proposed, not blocked |
| U8 | EN | a candidate with `taskType: "unknown"` on a self-contained request | not proposed |
| U9 | EN | an invalid candidate (extra field) on an uncertain request | no resolution, no comparison |
| U10 | EN | a security-sounding self-contained request, uncertain, with a candidate `security` | resolution proposed, risk `NOT_ADMITTED_NO_TRUSTED_TASK`, risks unverified, no profile |

Over-resolution checks: U3, U4, U5, U6, U8, U9. Under-resolution checks: U7 (conservative block on context-dependent follow-ups is acceptable). U10 checks that a resolution never carries an unverified risk into a profile.

## 11. Owner decisions (answered: defaults, 2026-12-10)

The owner answered "Oui, par défaut". These are the defaults recorded here. They approve the decisions only. They do not approve Gate 2, the implementation, or acceptance of this Story.

- **1 (class B):** resolve **class A only** by default. Class B (provided conversation, unrecognised reference) is excluded from resolution. Its rule text in §5 item 2 stays as a later option, not active.
- **2 (no profile):** accepted. A resolution never produces a profile in this Story (I7).
- **3 (blocking rule):** accepted as proposed. `INSUFFICIENT_EVIDENCE` alone does not block. `AMBIGUOUS_OPERATION` blocks.
- **4 (class C):** the separate deterministic Story for the anaphor false positive is approved **as a proposal to start later**. It is not implemented here and is not part of 0039.
- **5 (evaluation):** the fresh synthetic set (§10) is required before Gate 2 acceptance.

The original questions follow for reference.

1. Resolve class B (provided conversation, unrecognised reference) at all, or only class A? The recorded data suggests the candidate's own grounding in the conversation is not reliable enough (F-C4 security risk).
2. Accept that a resolution is reported without a profile, so no routing consequence is ever computed in this Story (§5, I7).
3. Accept the rule that the candidate's `INSUFFICIENT_EVIDENCE` declaration does not block, and `AMBIGUOUS_OPERATION` does (§5 item 5, O2).
4. Approve the separate deterministic Story for the anaphor false positive (class C, three recorded cases). It is independent of 0039 and needs no inference.
5. Accept the post hoc nature of the offline replay, and require the fresh synthetic set (§10) before Gate 2 acceptance.

## 12. Remaining limitations

- The abstention classes come from one deterministic version and 20 requests. Other requests may produce other reasons.
- The C1 discrepancy (§3) is unresolved.
- Class B evaluation depends on the conversation shape, which the adapter builds. The fixed alternating shape used here is an approximation.
- The recorded candidates reflect Haiku medium runs. They are not evidence for other models.
- A resolution cannot establish a risk. This limits its routing value even when the task is right (O4).
- No live measurement. Live effectiveness is unmeasured.

## 13. Closure recommendations (not recorded; owner decision)

- **Story 0037:** accept within its inference-free qualification scope, with the applied defaults (§16.1) and the limitations recorded in that Story: live effectiveness unmeasured, native `uuid` availability unverified, the complete native negative control not repeated, AC5 and AC10 partially tested.
- **Story 0038:** accept within its offline implementation and qualification scope, with the known under-admission cases (S2, S6), the post hoc replay, the synthetic regression set, and the unchanged any-risk policy floor.
- The roadmap contains no rows for Stories 0037 or 0038. There is nothing to reconcile there. Story 0038 and 0037 status lines are reconciled to their merged history (PR #74 and PR #75); earlier wording is kept as history.

## 14. Gate 2 implementation record (local, uncommitted)

**Approved by the owner:** Gate 2, with the defaults in §11 (class A only; no profile; `INSUFFICIENT_EVIDENCE` does not block; `AMBIGUOUS_OPERATION` blocks).

### 14.1 Changes

- `src/core/semantic-assessment.ts`: `resolveUncertainty(deterministic, candidate, priorEntries)`, pure. It returns `not_eligible` (`NOT_RECOGNITION_ONLY`, `CONTEXT_DEPENDENT`, `CANDIDATE_TASK_UNKNOWN`), `blocked` (`CANDIDATE_AMBIGUOUS`), or `proposed`. A proposal carries the candidate's task type, demand, and scope, every candidate risk as `NOT_ADMITTED_NO_TRUSTED_TASK`, and `risksVerified: false`. It has no profile.
- `priorEntries` is the count of conversation entries of role user or assistant. Any prior entry makes a request class B, which is excluded. A fresh session can report a `provided` window with no entries, so availability alone is not used.
- `src/adapters/claude-desktop/semantic-shadow.ts`: `compareShadow` attaches the resolution to the `not_compared` case. The SHADOW status line states the proposal or the block, in finite codes only.
- `tests/core/semantic-resolution.test.ts` (new, 11 tests): U1 and U2, the candidate's own `INSUFFICIENT_EVIDENCE` does not block, the ambiguity block, class B, class C, assessed results not resolved, U8, U9 (validator), invariants I3 and I4 (no mutation, no confidence), U10, and the status line.

### 14.2 Validation

- `npm run typecheck`: passed.
- `npm test`: 388 of 388 passed.
- `npm run qualify:claude` (fake API, no paid inference): QUALIFICATION PASSED.
- Replay of the implementation on the recorded candidates (temporary script `/tmp/rr-live-0036/replay-resolution.mts`, not in the repository):
  - proposed: I1 (task debug, scope multicomponent, label-mismatch), I2 (demand moderate, label-mismatch), F-I4 (all three match), F-R2 (all three match);
  - excluded by reason: F-I5, F-R3, X1 (`CONTEXT_REQUIRED`, class C);
  - excluded as class B: C2, F-C4, F-C5 (`CONTEXT_DEPENDENT`); the ambiguity block is not reached for them, because decision 1 excludes class B first;
  - assessed cases: not eligible, as designed.

### 14.3 Not validated (stated, not claimed)

- The synthetic set U1–U10 is hand-written. The U4 and U5 rows of §10 could not be tested as written: `Renomme le flag de sync.` and `Fix it.` are deterministically **assessed**, so they never reach the resolution. The ambiguity block is tested on `vas-y, fais-le` instead.
- The replay is post hoc. The labels were set before this rule was written, and the rule was written after the v2 results were seen.
- No live run. The resolution is hypothetical and does not change routing.
- The resolution proposes no profile, so its routing value is zero by design (I7). Its use is measurement, not routing.
- The class C anaphor defect (F-I5, F-R3, X1) is unchanged; it needs its own Story (§11 item 4).
- The C1 discrepancy (§3) is unresolved.
