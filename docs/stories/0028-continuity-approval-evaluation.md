# Story 0028 — Continuity and option-selection evaluation

**Status:** GATE 1 APPROVED (2026-12-10, owner: D1–D3 as recommended, Section 7). Gate 2 is **not** authorized by this approval. No implementation. Document merged via PR #60 (merge commit `288df7f`).
**Origin:** Story 0027 Section 5 (approved 2026-12-10 as a small separate Story, D2).
**Reference revision:** `origin/main` `6d79f4b`.
**Related:** [Story 0017](0017-context-aware-assessment.md) (D2 approvals, D3 references), [Story 0027](0027-task-lifecycle-awareness.md), [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md).

## 1. Objective

Measure two continuity behaviours of the existing deterministic engine, and decide whether either needs a change. This Story changes no routing decision in its proposal stage.

- **L5, inheritance:** does a follow-up unrelated to a prior high-risk task inherit that risk or scope?
- **L6, option selection:** is a short choice of a proposed option ("go with option 2", "prends la deuxième option") recognised as continuation, or does the engine abstain?

## 2. Probe results (deterministic, local, no paid inference)

Probe: `assessTask()` on the current `main`, with and without a bounded prior context. The prior context was a risky migration request (data loss and concurrency) followed by a plan. Run from this worktree; the probe script is not committed.

| Case | Context | taskType | Demand | Risks | Scope | Level | Status |
|---|---|---|---|---|---|---|---|
| L5 "Rename the variable count to total in utils.ts" | none | implement | low | none | single | STANDARD | assessed |
| L5 same | prior risky task, continuation | implement | low | none | single | STANDARD | assessed |
| L5 FR "Renomme la variable count en total dans utils.ts" | none | implement | low | none | single | STANDARD | assessed |
| L5 FR same | prior risky task | implement | low | none | single | STANDARD | assessed |
| L6 "go with option 2" | none | unknown | — | none | single | — | **uncertain** |
| L6 same | prior risky task | unknown | — | none | single | — | **uncertain** |
| L6 FR "prends la deuxième option" | none | unknown | — | none | single | — | **uncertain** |
| L6 FR same | prior risky task | unknown | — | none | single | — | **uncertain** |
| L1 control "ok, do it" | none | unknown | — | none | single | — | uncertain (`required_unavailable`) |
| L1 control "ok, do it" | prior risky task | implement | high | data_loss, concurrency | single | ADVANCED | assessed (`resolved`) |

Findings from this probe:

1. **L5 is not reproduced in this example.** An unrelated rename does not inherit the prior risk or the multistep scope. The inheritance rule (`INHERITABLE_SIGNAL`) applies to whole-request approvals only, as designed by Story 0017 D2. One example is not evidence of absence; the Story must test a wider unrelated set before concluding.
2. **L6 is reproduced as abstention.** Option selections are `uncertain` with or without context. The engine does not guess the option. The consequence is conservative: the original request is preserved, so the efficiency of a choice is not captured. This is a recall gap, not a safety defect, and it is consistent with ADR 0002's rule to abstain under uncertainty.
3. **Whole-request approvals work with context** (control row). The L1 case is covered.

## 3. Proposed scope

Two bounded measurements, then a decision. No lexical rule is proposed in this stage.

**Measurement A (L5, over-inheritance).** A small, hand-written set of unrelated follow-ups after a high-risk prior task: 10 French and 10 English, covering rename, formatting, a factual question, a new feature in another module, and a reading request. Expected: no inherited risk or multistep scope. Any inheritance is recorded with its signal. Reuse the existing regression corpora as a guard.

**Measurement B (L6, option selection recall).** A small, hand-written set of option selections after a proposal listing numbered or lettered options: 10 French and 10 English. Record for each: assessed or uncertain, and the reason code. Compare against the approval rule's behaviour on the same prompts.

Both sets are reviewed by hand, are small, are not annotated at scale, and are not drawn from held-out data. Results are reported as observations, not as accuracy claims.

## 4. Decision rule (proposed)

- **A shows inheritance:** propose a change to the inheritance rule as a separate Gate 1 Story, with its own invariants and regression checks.
- **A shows no inheritance:** close L5 with that evidence. No change.
- **B shows abstention on clear option selections:** propose a narrow, bilingual option-selection rule as a separate Gate 1 Story. It may only raise recognition to `continue` on a referenced prior proposal; it must not lower risk, and it must keep `uncertain` when no proposal is in the bounded context.
- **B shows correct abstention or ambiguity:** close L6 with that evidence.

No change to routing is authorized by this Story at any stage without its own Gate 2.

## 5. Constraints (must hold)

- Deterministic, local, dependency-free; no inference, network, persistence or telemetry.
- Provider-independent; no provider policy, model, effort or guard change.
- Fail open and abstain under uncertainty; never fabricate context.
- Bounded context only (existing limits from ADR 0002).
- MANUAL, ADVISOR and AUTO behaviour unchanged.
- OpenCode compatibility: the same engine serves OpenCode; any change must be evaluated there.
- The existing invariant suite and regression corpora must keep passing.

## 6. Acceptance criteria (proposed)

1. Measurement A and B results recorded in this document, with counts and reason codes, and the probe reproducible from a committed test or script if approved.
2. A decision recorded for L5 and L6 under the rule in Section 4.
3. No routing output change in this Story. Any change requires a separate Story and Gate 2.
4. `npm test`, typecheck and build unchanged in result. No new dependency.

## 7. Owner decisions

- **D1 (approved).** Measurements A and B as described.
- **D2 (approved as recommended).** Commit the probe as a small committed test so the observations are reproducible. Commit only under a later, explicit Gate 2 authorization.
- **D3 (approved).** L6 abstention is the conservative default until Measurement B shows a clear gap.

## 7a. Owner-noted gap (recorded, to be corrected later)

- **Resolved 2026-12-10 (owner decision: option 1, extend).** Effort-only routing now covers native Opus, Sonnet and Haiku 5.5 and is qualified by two new `qualify:claude` scenarios. Originally: **Effort-only routing is qualified on Opus only.** The owner noted that the effort-only path (`anthropic-effort-policy.ts`, native Opus 5.5 fallback) has qualification coverage for Opus only. This is out of scope for Story 0028 and is not fixed here. It needs its own Story and owner decision when scheduled. Not verified in this Story; recorded from the owner's observation.

## 7b. Measurement results (run 2026-12-10, owner-authorized "lancer")

Method: 20 hand-written examples per measurement (A: 10 EN, 10 FR; B: 10 EN, 10 FR), each run through `assessTask()` on `main` `6d79f4b`, with and without a bounded prior context. The probe ran from `/tmp` outside the repository; nothing was committed and no source file changed. Deterministic, local, no inference.

**Measurement A (L5, inheritance).** Prior context: a high-risk migration request and its plan.
- Risk inherited: **0 of 20**. All 20 results have no risk, with and without context.
- Scope inherited: **0 of 20** changed. Two rows show `multicomponent` scope (A3 and A13, "list vs tuple" questions), but the same scope appears without context, so it is intrinsic to the request, not inherited.
- Level: identical with and without context for all 20 rows.

**Measurement B (L6, option selection).** Prior context: a proposal with three numbered options.
- Assessed: **0 of 20**. All 20 are `uncertain` (`unknown` task type), including clear selections such as "go with option 2", "prends la deuxième option" and "la première".
- Behaviour without context is identical (also `uncertain`).

**Decision under Section 4.**
- **L5: closed.** No over-inheritance in 20 of 20 unrelated follow-ups, in FR and EN. No change.
- **L6: gap confirmed.** Abstention on 20 of 20 clear option selections matches the Section 4 trigger for a separate Gate 1 Story. Not proposed as an implementation here; a narrow bilingual rule would need its own Story, invariants, and Gate 2.

**Side observation (not part of this Story's decision).** "What is the difference between a list and a tuple" is scored `multicomponent` in both languages, with `SIMPLE` level. This is an intrinsic scope classification, not inheritance. It is recorded for a later review of scope lexical rules only.

## 8. Limitations

- The probe is one example per case. Measurements A and B are the first real sample.
- The probe ran on the deterministic engine only. Desktop behaviour was not checked and is not needed for this classifier-only question.
- No Gate 2 evidence exists for any change here.
