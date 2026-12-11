# Story 0041 — Selective semantic activation (SHADOW, Gate 1)

**Status:** **ACCEPTED by the owner** within its documented implementation and validation scope. Gate 2 approved with D2 included (D1, D3, D4 at defaults). Committed (`6a1cfa4`) and merged in PR #78 (merge commit `779eae204cf8ba1ac103ba5aae5df70ab6f49d09`). Limitations preserved: R1 and F-R4 are skipped under D2 (admitted `data_loss` risk); no measured call share or savings; no live or provider-observed evidence; no pre-dispatch budget ledger.
**Earlier status (history):** "Gate 1 proposal. No production code changed. Gate 2 not approved."
**Base:** `origin/main` at `1aaa271ebce8bcc5a63df9cfda24d7b2fa40718f` (PR #77 merged Story 0040).
**Branch:** `story/0041-selective-semantic-activation` (in the session worktree; no commits beyond base).

## 1. Objective

Invoke the SHADOW semantic candidate only when it has a reasonable chance of improving understanding for a future routing decision. Skip it for turns where no safe semantic contribution is possible. The shared policy decides *usefulness*; the native adapter keeps deciding *authorization and resources*.

Scope is analytical value only. SHADOW does not route, so no routing benefit is claimed by this Story.

## 2. Verified state

- `origin/main` = `1aaa271`. Story 0040 merged (PR #77, `validate` passed).
- Claude adapter invocation path, read directly:
  - `src/adapters/claude-desktop/register.ts` (~lines 109–110, 243–251): `SemanticShadow` is created once per session. The `shadow` callback is passed only when `semanticShadowFromOptions(options)` is true (SHADOW option, default off). The callback calls `semantic.run(...)` with `$.model.complete`.
  - `src/adapters/claude-desktop/turn-correlation.ts` (`startTurn`, ~lines 282–370): the order is manual-mode return → text and slot checks → digest match → `ELIGIBLE` → attachments abstain (`NON_TEXT_CONTENT`) → ULTRATHINK abstain (`EXPLICIT_EFFORT_REQUEST`) → conversation read (`readConversation`, one bounded `session.messages` read) → `assessTask` → **`input.shadow(...)` (unconditional)** → `recommendAnthropicProfile` (abstain or recommend).
  - `src/adapters/claude-desktop/semantic-shadow.ts` `SemanticShadow.run` (~lines 235–285): ordered gates are duplicate turn → breaker open → in-flight → invocation limit (`SEMANTIC_INVOCATION_LIMIT = 20`), then one call with `SEMANTIC_MODEL = claude-haiku-5-5`, effort `low`, `maxTokens 256`, deadline `2000 ms`. Breaker: 3 qualifying failures, or one `model_unavailable`.
- **Finding:** after `ELIGIBLE`, SHADOW is invoked for every text-only, non-ULTRATHINK, non-attachment main-loop turn in AUTO and ADVISOR, whatever the deterministic status. The deterministic `status`, `uncertaintyReasons` and `contextDependency` are not consulted. Invocation is therefore systematic for eligible turns, up to the session limit of 20.
- The existing dataset-level facts, from the Story 0036 label file (`labels-v2.json`, 20 cases) and the 0036 evaluation report:
  - `raise_allowed` 13 (I1, I2, F-I3, F-I4, R1, F-R2, F-R3, F-R4, R5, C1, C2, F-C4, X1)
  - `no_raise` 4 (V1, V2, F-S3, F-S4)
  - `not_scored` 3 (F-I5, F-C5, A1)
- Deterministic status of the 20 dataset cases, from the Story 0040 harness (`after-guard.json`): 9 assessed (F-I3, R1, F-R4, R5, V1, V2, F-S3, F-S4, A1), C1 assessed with a resolved context, 10 uncertain (I1, I2, F-I4, F-I5, F-R2, F-R3, C2, F-C4, F-C5, X1).
- Budget facts (Story 0036 §13.1–13.2): primary requests exceeded the approved budget by 5 (35 against 30); the owner accepted the overage. Auxiliary usage was 21 against 20. Failed or aborted requests report zero usage, and the plugin has no hard pre-dispatch accounting. Monetary cost and quota impact are not established.
- Documents read in full: this Story's code path and the Story 0036 report sections on budget. Documents read by search only, not in full: ADR 0002, Stories 0035 and 0037–0039. I did not re-read them end to end; any conflict they show is open.

## 3. Shared activation policy (proposal)

A pure function in `src/core/`, provider-independent, with no SDK types. Input: the deterministic `TaskAssessment` only, plus the context availability already in it. Output: a closed decision.

```
ActivationDecision = { kind: "invoke", reason: ActivationReason } | { kind: "skip", reason: SkipReason }
```

No numerical probability, no new dimension. The rules use only existing fields: `status`, `taskType`, `reasoningDemand`, `scope`, `risks`, `uncertaintyReasons`, `contextDependency`, `inputs.conversation`, and `level`/`confidence` (not as a correctness proxy).

### 3.1 Invoke reasons (proposed)

| Code | Rule | Why |
|---|---|---|
| `INVOKE_CLASS_A_RECOGNITION` | `uncertain`, reasons exactly `[INSUFFICIENT_EVIDENCE]`, `contextDependency: none`, and not a partial conversation | This is the Story 0039 class A case. A semantic candidate can propose a resolution. |
| `INVOKE_ASSESSED_UNDER_ASSESSMENT` (**owner decision D2**) | `assessed`, `taskType` in {`debug`, `implement`, `design`, `audit`}, `risks` empty | Debugging and implementation with no admitted risk are where under-assessment was observed (F-I3, R1, F-R4, R5 in the dataset, all `raise_allowed`). This is a conservative, deterministic proxy, not a measured detector. |

### 3.2 Skip reasons (proposed)

| Code | Rule | Source of evidence |
|---|---|---|
| `SKIP_GREETING_OR_ACK` | `taskType` in {`greeting`, `acknowledgement`} | Deterministic recognition; no semantic contribution. |
| `SKIP_RECOGNISED_LOW_DEMAND` | `assessed`, `taskType` in {`fact`, `explain`, `transform`}, `reasoningDemand` low or moderate, `risks` empty | V1, V2, F-S3, F-S4 are `no_raise`. Skipping them avoids false escalations. |
| `SKIP_CONTEXT_MISSING` | `uncertain`, reason `CONTEXT_REQUIRED` (not partial) | The referent is absent. The candidate cannot supply it (Story 0040 invariant). |
| `SKIP_CONTEXT_INCOMPLETE` | `uncertain`, reason `CONTEXT_INCOMPLETE` or `CONTEXT_WINDOW_INCOMPLETE` | Partial context cannot be completed by inference. |
| `SKIP_CLARIFICATION_REQUIRED` | `uncertain`, reason `AMBIGUOUS_OPERATION` | Needs the user; Story 0039 blocks it. |
| `SKIP_INVALID_OR_LIMIT` | `INVALID_INPUT`, `INPUT_LIMIT_EXCEEDED`, `EMPTY_REQUEST` | Bounds and validation failures. |
| `SKIP_UNSUPPORTED_LANGUAGE` | `UNSUPPORTED_LANGUAGE` | Story 0018 abstains before interpretation. |
| `SKIP_NO_CONTRIBUTION` | any other combination not matched above | Default. Conservative: no invocation without a stated reason. |

Note: `CONTEXT_REQUIRED` with `raise_allowed` (X1) is skipped by design. The semantic candidate would have to supply a missing target, which Story 0039 and 0040 forbid. This loses the X1 analytical signal; see D3.

### 3.3 Distinctions kept outside the policy

The adapter reports these separately and before the policy is consulted:
- configuration off (`SHADOW` option), `MANUAL` mode, `NO_ADMISSION` or ineligible turn, attachments, ULTRATHINK;
- resource limit, breaker open, in-flight guard, duplicate turn;
- host or model unavailable.

Policy skips are new outcome codes (`skipped_policy_<REASON>`), counted in the existing bounded counters. No raw requests are stored.

## 4. Minimal design

1. Add `decideSemanticActivation(assessment): ActivationDecision` in `src/core/` (pure, no imports from adapters or providers).
2. In `turn-correlation.ts`, call the shared policy **inside** the existing `shadow` gate, after `assessTask`. On `skip`, record the skip and do not call `input.shadow`. The conversation read is unchanged. No new reads.
3. In `semantic-shadow.ts`, record the policy skip as a counted outcome (`skipped_policy_*`) that does not change `invocations`, `failures` or the breaker. The limit stays at 20 for attempted calls.
4. No change to `decideAnthropic*`, `recommendOpenAIEffort`, Story 0038 admission, Story 0039 eligibility, or effective routing. The policy output is not consumed by any routing path.
5. Panel: the existing SHADOW line may show the counters. No redesign.

## 5. Offline evaluation plan (no inference)

Inputs: the 20 Story 0036 cases (`cases.json`, labels in `labels-v2.json`), the recorded candidates (`results.jsonl`, risk codes only), and a hand-written EN/FR contrastive set of about 24 cases, written before the rule is applied and not claimed as independent.

Report separately, each as a count with its cases listed:
- eligible requests (all, by the existing adapter gate);
- invocations attempted under the policy, and skipped, with reason codes;
- **previously useful semantic findings retained** (`raise_allowed` cases whose deterministic status makes them invocable: I1, I2, F-I3, F-I4, R1, F-R2, F-R3, F-R4, R5, C2, F-C4 by the rules in §3; C1 depends on its resolved status and is to be checked);
- **previously useful findings missed** (X1, and any case skipped whose label is `raise_allowed`);
- false escalations avoided (`no_raise` cases skipped: V1, V2, F-S3, F-S4);
- class-A resolution opportunities retained (Story 0039 proposals still produced);
- genuinely missing-context requests skipped (CONTEXT_REQUIRED, CONTEXT_INCOMPLETE).

Not counted as routing value: a Story 0039 proposal, which produces no profile. Skipping a recorded call is not evidence of token or monetary savings.

Do not optimise only against the 20-case dataset. Hold out the contrastive set when tuning thresholds (there are no numeric thresholds in the proposal, so the risk is in the vocabulary lists; report any vocabulary change).

## 6. Expected trade-offs

- Calls drop for `CONTEXT_REQUIRED`, `CONTEXT_INCOMPLETE`, `AMBIGUOUS_OPERATION`, invalid, unsupported and recognised low-demand turns. Estimated from the deterministic statuses of the 20 dataset cases (not a measured run): about 5 skipped (X1, V1, V2, F-S3, F-S4) and about 15 invoked under D2, or about 9 invoked under class-A-only. Exact counts are to be measured at Gate 2.
- The D2 under-assessment rule invokes on every risk-free debug or implement turn. In real use this may dominate call volume, so it is the main economic decision. Its benefit is unmeasured.
- X1-type cases lose their semantic signal (accepted under D3).

## 7. Acceptance criteria (for Gate 2)

1. The policy is pure: no adapter, SDK or provider imports; exhaustive over `status` and the closed reason sets; `ActivationDecision` is a closed union.
2. Every dataset and contrastive case has exactly one invoke or skip reason; no case reaches the policy with an unclassified input.
3. With SHADOW off or in MANUAL mode, the policy is never consulted and no call is made (existing tests stay green).
4. A skipped turn makes no `$.model.complete` call and does not touch the invocation count, failure count or breaker.
5. Attempted invocations still respect the existing limit (20), breaker, in-flight and duplicate-turn rules, with existing tests unchanged.
6. The effective routing output (`recommendAnthropicProfile` and `recommendOpenAIEffort`) is identical before and after for every offline case.
7. Counters use finite codes only; no request text or candidate text is stored.
8. `npm run typecheck`, `npm test`, `npm run build` and `npm run qualify:claude` pass offline.

## 8. Remaining limitations

- SHADOW is non-mutating; there is no measured routing benefit and no measured efficiency gain.
- Skipping does not prove token or cost savings. Failed-request usage is under-reported by the host.
- The under-assessment rule (D2) is a deterministic proxy. Its precision is unmeasured.
- Live effect is unmeasured. No provider inference is authorised.
- Hard campaign accounting is not implemented: the plugin has no pre-dispatch budget ledger; the Story 0036 primary overage (35 against 30) is recorded and accepted, not prevented.
- Stories 0037–0040 acceptance is pending.

## 9. Resource-control prerequisites for any future live evaluation (not in this Story)

- A pre-dispatch budget ledger outside the plugin that counts plugin invocations, native host requests and retries separately, and stops before the budget is exceeded.
- Reconciliation of forwarder usage against host usage (the 0036 accounting-mismatch stop, to be kept).
- A decision on whether to count failed or aborted requests at their maximum possible usage.
- Owner approval of a budget for each live run, labels frozen before inference.

## 10. Owner decisions before Gate 2

- **D1 (recommended: approve §3.2 skip rules and §3.1 `INVOKE_CLASS_A_RECOGNITION`).**
- **D2 (decide explicitly).** Include `INVOKE_ASSESSED_UNDER_ASSESSMENT` for risk-free `debug|implement|design|audit`. Recommended: include it as a conservative candidate and measure its call share before any live use. Alternative: class A only, which invokes least and retains fewer under-assessment cases.
- **D3 (recommended: skip X1-type cases).** Accept the loss of the X1 semantic signal to keep the no-context-inference invariant.
- **D4 (recommended: skip `AMBIGUOUS_OPERATION`).** Clarification is the user's; the candidate does not replace it.
- **D5.** Accept Stories 0037–0040 within their documented scopes (recommended). Not recorded until you authorise it.
- **D6.** Confirm that policy skips should be visible as new counters in the existing SHADOW line (no panel redesign).

## 11. Gate 2 record

**Approved by the owner:** D2 included ("Oui, D2 inclus"), with D1, D3 and D4 at their recommended defaults. D5 (acceptance of Stories 0037–0040) is **not** recorded. D6 is implemented as counters in the existing SHADOW line (my reading of the default; no panel redesign). Implemented locally, **not committed**. No provider inference, push, merge, install or release.

### 11.1 Changes

- `src/core/semantic-activation.ts` (new, pure, task-understanding module): `decideSemanticActivation(assessment)` returns a closed `invoke | skip` decision with finite reason codes. Imports only `classification.ts` and `task-assessment.ts` types.
- `src/adapters/claude-desktop/semantic-shadow.ts`: `SemanticShadow.run` consults the policy after the duplicate-turn check and before the breaker, in-flight, limit and call gates. A policy skip makes no call, consumes no invocation, does not affect failures or the breaker, and is counted as outcome `skipped_policy` with a finite `policyReason` and per-reason counters (`policySkips`, volatile, cleared on reset). The status line gains one line, `Policy skips (no call made): …`.
- `tests/architecture-boundaries.test.ts`: `semantic-activation.ts` added to the task-understanding set (it must not import provider or adapter modules; the boundary test enforces this).
- `tests/claude-desktop-semantic.test.ts`: fixture text changed from "Refactor the authentication middleware." to "Debug why the nightly report drifts from the ledger.", because the original is now a policy skip (security risk) and the test is about call mechanics, not the policy. Assertions unchanged.
- `scripts/claude-desktop/qualify.mjs`: SHADOW scenarios use prompts the policy invokes (debug or implement, no risk); one new scenario proves a greeting is skipped with no auxiliary request and the primary still dispatched. The greeting uses no fake-API marker, because the marker text is part of the request and changes the deterministic assessment. The scenario name and its checks are unchanged; it passes because its prompts are now invocable.
- `tests/core/semantic-activation.test.ts` (new, 9 tests) and `tests/claude-desktop-activation.test.ts` (new, 4 tests): the policy's EN/FR contrastive cases, totality over uncertainty reasons, and adapter behaviour (skip makes no call; 20+ skips do not exhaust the limit or open the breaker; duplicate turn still single; status line finite codes only).

### 11.2 Policy as implemented (differences from §3 are marked)

- Uncertain, first match: `INVALID_INPUT|INPUT_LIMIT_EXCEEDED|EMPTY_REQUEST` → skip invalid; `UNSUPPORTED_LANGUAGE` → skip; `CONTEXT_INCOMPLETE` → skip; `CONTEXT_REQUIRED` → skip; `AMBIGUOUS_OPERATION` → skip clarification; reasons exactly `[INSUFFICIENT_EVIDENCE]` with `contextDependency: none` and conversation not partial → **invoke class A**; otherwise skip (no contribution).
- Assessed: greeting or acknowledgement → skip; **no admitted risk and `reasoningDemandDrivers` includes `mechanical` → skip `SKIP_MECHANICAL_TRANSFORM`** (new code, added during implementation: "Rename the sync flag" is `implement` and would otherwise invoke); fact/explain/transform with low, minimal or moderate demand and no risk → skip; **no risk and `debug|implement|design|audit` → invoke (D2)**; otherwise skip (no contribution).

### 11.3 Validation

- `npm run typecheck`: pass.
- `npm test`: 407 pass, 0 fail (394 baseline + 13 new).
- `npm run build`: pass.
- `npm run qualify:claude`: PASSED (offline, fake API). Negative control: the new greeting scenario would fail without the policy, because the fake API would receive an auxiliary request.

### 11.4 Offline counts (34 cases: 20 Story 0036 dataset, 14 hand-written; not independent of the dataset)

- Invoke 16, skip 18 in total. Dataset alone: **invoke 13, skip 7** (today's adapter attempts all 20 eligible dataset turns, so the policy removes 7 of 20 attempts; this is an attempted-call count, not a measured saving).
- Dataset by label: `raise_allowed` 13 → invoked **10**, skipped **3** (R1, F-R4, X1). `no_raise` 4 → skipped **4** (V1, V2, F-S3, F-S4). `not_scored` 3 → invoked 3 (F-I5, F-C5, A1).
- Previously useful findings missed: **R1 and F-R4**. Both are assessed `implement` with an admitted deterministic `data_loss` risk. D2 requires no risk, so they are skipped. The label (`raise_allowed`) indicates an additional risk the candidate could raise (for example concurrency). This is a direct consequence of D2 as approved. **Owner attention needed (see 11.6).**
- Missed: X1 (`CONTEXT_REQUIRED`, skipped by design, D3).
- Class-A retained: I1, I2, F-I4, F-R2, F-R3, F-I5, F-C4, F-C5, C2 (all invoked).
- Genuinely missing context skipped: X1, plus the contrastive "Do that", "Do that and then tell me the result", "Fais ça", and "Review this pull request" (no diff).
- Analytical value only. A Story 0039 proposal carries no profile and is not a routing gain.

### 11.5 Routing impact

- Recommendations from `recommendAnthropicProfile` and `recommendOpenAIEffort` were compared on the session's base (`HEAD` = `origin/main` `1aaa271`) and on the corrected tree, for 29 cases. **0 rows differ.** The policy is not consumed by any routing path.

### 11.6 Known limitations and decisions to watch

- **Missed under-assessment:** R1 and F-R4 are skipped because D2 requires no admitted risk. A possible change would invoke for `debug|implement|design|audit` also when the only risk is `data_loss` or `correctness`. Not applied: it would widen the approved D2.
- **Security-engaged tasks** (for example "Refactor the authentication middleware.") are skipped as no contribution. The risk is already engaged deterministically, but the candidate could still add others. Unmeasured.
- **Standalone approvals** ("vas-y, fais-le" with no prior task) are deterministically `INSUFFICIENT_EVIDENCE`, so they invoke under class A. The candidate may flag the ambiguity; no separate skip rule was added.
- **D2 invokes bare-target requests** ("Fix it.", assessed `implement`). The deterministic result is pinned by Story 0017 D3; the candidate may flag the missing target. The call is spent on it.
- `compare` and `verify` are not in the D2 set (for example "Explain the tradeoffs…" is skipped as no contribution).
- The qualification's fake-API marker is part of the request text and changes the deterministic assessment. The scripted scenarios depend on that; it is a test-harness artefact, not a production behaviour.
- Call share in real use is unmeasured. D2 may dominate calls; no live data exists.
- No live or provider-observed effect. No Desktop runtime check of the SHADOW line.
- Budget: the plugin still has no pre-dispatch ledger (§9 prerequisites). Selective activation does not bound provider usage; failed-request usage is under-reported.
- Acceptance of Stories 0037–0040 remains pending (D5).
