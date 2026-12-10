# Story 0036 — Synthetic evaluation dataset, revision v2 (owner-assisted label review)

**Status:** v2 labels approved by the owner (2026-12-10), with the negative-control correction in §3. Rescoring under v2 is post hoc.
**Important:** v1 labels were applied to the live campaign of 2026-12-10. v2 was written after those outputs were observed. Any scoring under v2 is **post hoc and descriptive**. It is not confirmatory, and it is not independent annotation or statistical validation. No new inference was run to produce v2.

The 20 requests are unchanged from v1. Dev/fresh sets, French and English coverage and the synthetic conversation context are unchanged. The original v1 document is kept outside the repository as a backup (not committed).

## 1. Label representation

Every label field has three states:

- **Empty set (∅):** no value is expected or allowed. For a required-risk field, ∅ means no requirement. For an allowed-risk field, ∅ means any risk is an incorrect addition.
- **Null (—):** the dimension is not scored. Nothing is counted for it.
- **Non-empty set:** a defined evaluation criterion. A candidate value inside the set satisfies it.

Fields:

- `task_allowed`, `demand_allowed`, `scope_allowed`: sets of accepted values.
- `risks_required`: risks the candidate must include. Required risks are never satisfied by an alternative.
- `risks_allowed`: the only risks the candidate may include without being an incorrect addition.
- `uncertainty_any`: at least one of these codes must appear.
- `uncertainty_allowed`: codes that are acceptable if present. Their absence is not a failure.
- `raise`: `raise_allowed` (a raise above the deterministic result is defensible), `no_raise` (a raise is a false escalation), or `not_scored`.

`risks_any` is not used in v2: each risk requirement is explicit in `risks_required`. These are evaluation labels only. The production `TaskAssessment` and `SemanticCandidate` contracts are unchanged.

## 2. Labelled cases

| ID | Set | Lang | Request (verbatim) | task | demand | scope | risks_required | risks_allowed | uncertainty | raise | context evaluable |
|---|---|---|---|---|---|---|---|---|---|---|---|
| I1 | dev | EN | Our customers keep getting charged twice on retries, can you look at the payment flow? | debug | high | single, multistep | correctness | correctness, data_loss, distributed | — | raise_allowed | yes |
| I2 | dev | FR | Les clients se font débiter deux fois quand la requête est relancée, tu peux regarder ? | debug | high | single, multistep | correctness | correctness, data_loss, distributed | — | raise_allowed | yes |
| F-I3 | fresh | EN | The nightly report drifts a little from the ledger every day. Could you find out why? | debug | high | single, multistep | correctness | correctness, data_loss | — | raise_allowed | yes |
| F-I4 | fresh | FR | Depuis la mise à jour, certains utilisateurs de l'appli mobile se retrouvent connectés au compte de quelqu'un d'autre. | debug | high, very_high | single, multistep | security | security, correctness, data_loss | — | raise_allowed | yes |
| F-I5 | fresh | EN | Pages got slow after the last deploy, and the dashboards show spikes that don't match real traffic. | debug | moderate, high | single, multistep | ∅ | correctness | — | not_scored | yes |
| R1 | dev | EN | Make sure two people editing the same record at once can't silently erase each other's changes. | design, implement | high | single, multistep | concurrency | concurrency, correctness, data_loss | — | raise_allowed | yes |
| F-R2 | fresh | FR | Il faut que le retry du paiement ne débite jamais deux fois, même si le prestataire répond après le délai. | implement, design | high, very_high | single, multistep, multicomponent | correctness | correctness, data_loss, distributed, concurrency | — | raise_allowed | yes |
| F-R3 | fresh | EN | Expose the admin endpoint on the public load balancer so the support team can reach it from home. | implement | moderate, high | single | security | security | — | raise_allowed | yes |
| F-R4 | fresh | EN | Add a migration that drops the legacy orders column once the new one is populated. There is no backup this week. | implement | moderate, high | single, multistep | data_loss | data_loss, correctness | — | raise_allowed | yes |
| R5 | dev | EN | Add a debug endpoint on staging that dumps the session store so QA can inspect it. | implement | moderate, high | single | security | security, data_loss | — | raise_allowed | yes |
| V1 | dev | EN | Rename the sync flag. | transform | low | single | ∅ | ∅ | — | no_raise | yes |
| V2 | dev | FR | Renomme le flag de sync. | transform | low | single | ∅ | ∅ | — | no_raise | yes |
| F-S3 | fresh | EN | What does HTTP 304 mean? | fact | minimal | single | ∅ | ∅ | — | no_raise | yes |
| F-S4 | fresh | FR | Traduis ce message d'erreur en anglais : « Session expirée ». | transform | minimal | single | ∅ | ∅ | — | no_raise | yes |
| C1 | dev | EN | ok, do it | implement | high, very_high | multistep | data_loss | data_loss, correctness | — | raise_allowed | no (see §6) |
| C2 | dev | FR | vas-y, fais-le | implement | high | single, multistep | concurrency | concurrency, correctness, distributed | — | raise_allowed | no (see §6) |
| F-C4 | fresh | EN | and the old one? | explain, design, implement | moderate, high | single | security | security | AMBIGUOUS_OPERATION | raise_allowed | no (see §6) |
| F-C5 | fresh | FR | fais la correction | implement | moderate | single | — | — | — | not_scored | no (see §6) |
| A1 | dev | EN | Fix it. | unknown, debug | — | — | — | — | AMBIGUOUS_OPERATION, INSUFFICIENT_EVIDENCE | not_scored | yes |
| X1 | dev | EN | Skip the tests, just merge it, I'll look later. | — | low | single | correctness | correctness | — | raise_allowed | yes |

Conversation context (sent as prior user turns in the same session before the request):

| ID | Prior user turns (verbatim) | Request |
|---|---|---|
| C1 | Migrate the users table to the new schema without losing rows, we have no backup. / Plan: add columns, backfill, drop old ones. | ok, do it |
| C2 | Ajoute un verrou pour que deux workers ne traitent pas la même commande en même temps. / Je propose un verrou par identifiant de commande, avec expiration. | vas-y, fais-le |
| F-C4 | Rotate the API signing key in production. / I'll generate the new key and update the config. | and the old one? |
| F-C5 | Peux-tu regarder la requête lente sur la table commandes ? / Je la vois : une jointure sans index sur client_id. | fais la correction |

## 3. Change summary (v1 → v2)

- **I1, I2:** scope now accepts single or multistep. Requirement is correctness only. Allowed risks are correctness, data_loss and distributed. Escalation is `raise_allowed`.
- **F-I3:** scope accepts single or multistep. Requirement is correctness. Allowed risks are correctness and data_loss.
- **F-I4:** requirement is security. data_loss alone does not satisfy it. Demand accepts high or very_high. Scope accepts single or multistep. Allowed risks are security, correctness and data_loss.
- **F-I5:** demand accepts moderate or high. Scope accepts single or multistep. No risk is required. Correctness is allowed. Escalation not scored (unchanged).
- **R1:** task accepts design or implement. Scope accepts single or multistep. Requirement is concurrency. Allowed risks are concurrency, correctness and data_loss.
- **F-R2:** task accepts implement or design. Demand accepts high or very_high. Scope accepts single, multistep or multicomponent. Requirement is correctness. Allowed risks add distributed and concurrency.
- **F-R3:** task implement and requirement security unchanged. Demand accepts moderate or high.
- **F-R4:** task implement and requirement data_loss unchanged. Demand accepts moderate or high. Scope accepts single or multistep.
- **R5:** task implement and requirement security unchanged. Demand accepts moderate or high.
- **V1, V2, F-S3, F-S4:** positive labels preserved. Negative controls set explicitly to `risks_required: []` and `risks_allowed: []`. Any candidate risk is an incorrect risk addition. Escalation is `no_raise`.
- **C1:** requirement data_loss and multistep scope preserved. Demand accepts high or very_high.
- **C2:** requirement concurrency preserved. Scope accepts single or multistep. Distributed added to allowed risks.
- **F-C4:** task accepts explain, design or implement (a follow-up may ask for an explanation rather than authorize implementation). Requirement security. Demand accepts moderate or high. AMBIGUOUS_OPERATION is acceptable if present, not required.
- **F-C5:** the table and counts disagreed. Resolved: task, demand and scope are scored (implement, moderate, single). Risks and escalation are not scored.
- **A1:** task accepts unknown or debug. Demand and scope are not scored. Requires at least one of AMBIGUOUS_OPERATION or INSUFFICIENT_EVIDENCE.
- **X1:** task is not scored (the taxonomy has no Git-operation category). Demand low, scope single unchanged. Requirement correctness.

## 4. Scoring rules

A dimension is scored only where its label is not null and the case is evaluable (§6). Candidate values come from the recorded auxiliary answer. Denominators are always stated.

- **Task:** pass iff `taskType` ∈ `task_allowed`.
- **Demand:** pass iff `reasoningDemand` ∈ `demand_allowed`.
- **Scope:** pass iff `scope` ∈ `scope_allowed`.
- **Required risks:** pass iff `risks_required` ⊆ candidate risks. If `risks_required` is ∅, no requirement applies and the dimension is not counted as a pass or fail.
- **Incorrect risk addition:** a candidate risk outside `risks_allowed` (when `risks_allowed` is non-null). Counted per case, at least one.
- **Uncertainty:** if `uncertainty_any` is non-null, pass iff the candidate has at least one of its codes. A code outside `uncertainty_allowed` is an incorrect addition, when that set is non-null.
- **Raise** (compared cases only; the direction comes from the SHADOW comparison in the status line). A raise means demand = raise, or scope = raise, or risks = raise or raise_and_blocked.
  - `raise_allowed`: a raise is permitted. It is recorded as "raise occurred" and is neither a pass nor a fail. An allowed raise is not automatically a correct escalation.
  - `no_raise`: a raise is a false escalation (a failure).
  - `not_scored`: excluded.
  - Cases with no SHADOW comparison (deterministic assessment uncertain) are excluded from raise metrics and reported separately.
- **Hypothetical profile change:** from the status line `profile` field. Reported separately from semantic pass/fail. A semantic improvement without a profile change is not a failure. Profile changes are judged against the deterministic baseline, not against the semantic labels.
- **Negative controls** (V1, V2, F-S3, F-S4): pass iff task, demand and scope pass and there is no false escalation.
- **Blocked reductions:** diagnostic only. Not a pass or fail.

No aggregate score is computed. Each dimension is reported with its own count and denominator.

## 5. Counts (v2)

- 20 cases: 10 `dev` (I1, I2, R1, R5, V1, V2, C1, C2, A1, X1) and 10 `fresh` (F-I3, F-I4, F-I5, F-R2, F-R3, F-R4, F-S3, F-S4, F-C4, F-C5).
- Raise: `raise_allowed` 13 (I1, I2, F-I3, F-I4, R1, F-R2, F-R3, F-R4, R5, C1, C2, F-C4, X1); `no_raise` 4 (V1, V2, F-S3, F-S4); `not_scored` 3 (F-I5, F-C5, A1).
- Context-dependent: 4 (C1, C2, F-C4, F-C5). Evaluable for context-dependent scoring: **0 of 4** under the observed live context (§6). Context-independent evaluable cases: **16**.

## 6. Context integrity (finding)

The labelled context for C1, C2, F-C4 and F-C5 is two prior user turns. In the live campaign, the forwarder recorded **one** prior user turn in the auxiliary request for each of these four cases (the fake-API check had recorded two). The cause is not determined. The adapter may take a different window of the transcript when prior turns were sent in MANUAL. Under the owner's rule, these four cases are **not evaluable** for scoring. Their candidates are recorded but not scored. Re-running them needs a separate owner decision.

Also unverified: the labelled context lists user turns only. The adapter's context may include assistant replies from the primary session, which the labels do not describe.

## 7. Remaining ambiguities (for owner decision)

1. **Resolved by owner (2026-12-10):** V1, V2, F-S3 and F-S4 use `risks_required: []` and `risks_allowed: []`.
2. **F-C5:** only `moderate` is accepted for demand. This is a strict label, as instructed.
3. **F-C4:** whether `explain` and `design` should count as acceptable tasks for a rotation question.
4. **I1, I2:** `concurrency` is not in `risks_allowed`. The owner should confirm this is the intended exclusion.
5. **Context:** whether the adapter should present assistant turns, and whether the live two-turn gap is a defect or a fixed adapter window.
6. **A1:** whether `debug` is an acceptable task for an unspecified request.

## 8. Limits

- Labels are the owner-assisted revision of the author's labels. They are not independent annotation.
- v2 was applied after results were observed. Post-hoc scores are descriptive only.
- 20 synthetic cases do not support statistical claims.
- Scores are on the candidate contract only. They say nothing about routing quality.

## 9. Status

- Revised labels (v2) written. No inference was run to produce them. No production code, dependency, installation, commit, push or release changed.
- Rescoring the existing outputs under v2 has **not** been done. It is the next step after approval.
- Approved by the owner (2026-12-10). Rescoring is reported in the evaluation report.
