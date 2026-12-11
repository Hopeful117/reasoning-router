# Story 0043 — Hybrid semantic assessment evaluation (Gate 1)

**Status:** Gate 1 proposal. No production code changed. **Gate 2 not approved.** No provider inference, commit, push, merge, install, release, or HYBRID activation.
**Base:** `origin/main` at `a2030e7` (PR #80 merged Story 0042, merge commit `a2030e7`, head `5e42aa8`).
**Scope:** Evaluate the complete hybrid semantic assessment pipeline (deterministic baseline, selective SHADOW, candidate validation, risk admission, raising-only enrichment, class-A resolution, hypothetical profile) for successful task efficiency. Decide what evidence would justify a later routing Story. No effective routing change.

## 1. Verified repository state (read at `a2030e7`)

- **Story 0042 (accepted, Option A).** Class-A resolutions carry `routingConsumer: "none"`, `risksVerified: false`, and no level, confidence or profile (`src/core/semantic-assessment.ts`). Routing is unchanged; Story 0042 invariants I1–I8 have tests (`tests/core/story-0042-routing-eligibility.test.ts`).
- **Shared contract and ADR 0002.** `assessTask()` returns status, task type, reasoning demand, scope, risks, context dependency, confidence, uncertainty reasons and level. Provider policies consume only the level projection plus the assessment fields they need. ADR 0002 requires `classify()` projection equivalence until a Story changes behaviour, and forbids task modules importing provider or adapter modules.
- **Provider policies (unchanged).** `recommendAnthropicProfile` abstains on `uncertain` and rejects any assessed input whose `confidence` is not MEDIUM or HIGH or whose `level` is missing. Base model comes from demand, lifted to Sonnet for implement/debug or multicomponent scope, and to Opus when any risk is present. Effort from demand, with `xhigh` only for very_high + EXPERT + HIGH. `recommendOpenAIEffort` likewise lifts to `xhigh` on any risk.
- **SHADOW only.** The Claude Desktop adapter (`src/adapters/claude-desktop/semantic-shadow.ts`) makes at most one auxiliary request per eligible turn (Haiku 5.5, effort low, 256 requested, serialized 2304, deadline 2000 ms, 20 per session, breaker after 3 qualifying failures or on a 404). Its status line reports the comparison in finite codes. Routing uses the deterministic result.
- **Historical evidence on disk, not in the repository.** Story 0036 candidate texts are in `/tmp/rr-live-0036-combined/results.jsonl`: 20 rows, 19 with a recorded candidate text, F-I3 without (its smoke candidate was not captured). Labels v2 and the case texts are in `/tmp/rr-live-0036/`. These files are outside Git and are not evidence that can be re-verified from the repository alone.

## 2. End-to-end pipeline audit (current behaviour)

| # | Stage | Current behaviour | Evidence status |
|---|---|---|---|
| 1 | Deterministic assessment | `assessTask()`. Uncertain results carry reasons; assessed results carry demand, scope and risks. | Deterministic, tested. |
| 2 | Selective activation | `decideSemanticActivation()` (Story 0041). Uncertain: invoke only for class A (`INSUFFICIENT_EVIDENCE` alone, no context need, not partial). Assessed: invoke only for debug, implement, design or audit **with no deterministic risk**; skip greetings, mechanical edits, and recognised low-demand tasks. **Every assessed task with a deterministic risk is skipped** (`SKIP_NO_CONTRIBUTION`). | Tested. Finding F1 below. |
| 3 | Candidate generation | One auxiliary request. The prompt carries the bounded request and conversation inside data markers. | Live: 20 of 20 calls made, 19 candidates captured (Story 0036). |
| 4 | Candidate validation | `parseSemanticCandidate()`: closed enums, no unknown fields, text limit 4096 characters. Invalid output is an `invalid` outcome and counts toward the breaker. | Tested; live 0 invalid. |
| 5 | Risk admission | `admitSemanticRisks()`: a candidate-only risk is admitted only when the deterministic task type engages it (`ADMISSION_TASKS`), and `distributed` needs non-single scope. Deterministic risks are never removed. | Tested. Under-admission cases remain (Story 0038). |
| 6 | Raising-only enrichment | `overlayCandidate()`: raises demand and scope, adds admitted risks. Applied **only to assessed** results. Status, confidence, level and abstentions are kept. | Tested. Finding F2 below. |
| 7 | Class-A resolution | `resolveUncertainty()`: a hypothetical task, demand and scope for class A. Risks unverified, no profile, `routingConsumer: "none"` (Story 0042). | Tested; informational only. |
| 8 | Hypothetical profile | `compareShadow()` compares `recommendAnthropicProfile(base)` with the profile of the overlay. Reported in SHADOW only. Never applied. | Live: 8 compared profile results. |

**Findings to test (not yet verified by replay):**

- **F1 (activation blind spot).** Assessed tasks with any deterministic risk never reach the candidate stage. Their demand or scope may still be understated, and the enrichment stage cannot run for them. The Story 0036 cases R1 and F-R4 were skipped under D2 by the same rule (Story 0041 record). Whether this loses useful findings is an open evaluation question.
- **F2 (overlay gating).** Enrichment never runs on uncertain results. In Story 0036, 11 of 20 cases were not compared for this reason, and the 0036 report identified this as a structural limit of the overlay.
- **F3 (risk-driven escalation).** The Anthropic model floor rises to Opus for any risk. Story 0036 showed that admitted or candidate-only risks drove most hypothetical profile changes, including the false escalations V1 and V2 (a `correctness` risk added to renames).
- **F4 (demand-driven escalation).** Overlay demand raises are not verified as more accurate; the 0036 report found higher demand was not better assessment.
- **F5 (admission depends on deterministic recognition; added at Stage A).** Story 0038 admission engages only when the deterministic task type is known. In the Stage A replay, all five blocked required risks had `unknown` deterministic task type, although the candidate's task type was correct.

## 3. Evaluation configurations

- **A. Deterministic baseline.** `assessTask()` only. No auxiliary call. Profiles from `recommendAnthropicProfile` on the deterministic result (uncertain abstains).
- **B. Systematic SHADOW diagnostic.** A candidate for **every** case, regardless of activation. Used only to measure what selective activation omits. It is not a production mode and is not added to the adapter.
- **C. Selective SHADOW (current pipeline).** Candidates only where `decideSemanticActivation()` invokes. Skipped cases use the deterministic result.

**Same candidates for B and C.** Offline comparison uses the B candidate set. C is the subset where activation invokes, so it is a pure replay with no extra inference. Any C-only candidate must come from the same B run.

No new production execution mode is introduced for evaluation.

## 4. Stage A — offline evaluation (no inference)

Inputs: the Story 0036 dataset (20 cases, labels v2) and its 19 recorded candidate texts. The fresh dataset in §6 is not available offline and is not used in Stage A.

Steps (all pure code):
1. Parse each recorded candidate with `parseSemanticCandidate()` and record validity.
2. Compute deterministic `assessTask()` and activation decision for each case (A and C).
3. Compute admission, overlay, class-A resolution and `compareShadow` for each candidate (B equals C where invoked).
4. Score assessment dimensions against v2 labels on paired cases only (same rules as Story 0036 §2).
5. Count activation outcomes against the v2 raise labels and task labels.
6. Report hypothetical profile changes with the 0036 judgement table, unchanged.

**Limits of Stage A.**
- It replays recorded outputs. It does not test whether a different prompt, model or sampling setting would produce a different candidate.
- F-I3 has no candidate. It is scored only from its status-line directions, as in Story 0036, and is labelled as such.
- The dataset is development evidence. Labels v2 were written after the Story 0036 outputs were seen. Stage A is regression and diagnosis, not validation.
- Context cases (C1, C2, F-C4, F-C5) remain unevaluable for context-dependent scoring (Story 0036 §8).

If any recorded candidate is missing or unparseable, it is reported as such and not substituted.

## 5. Evaluation questions and how each is answered

| Question | Answered by |
|---|---|
| Deterministic failures corrected by semantic enrichment | Paired A vs C on task, demand, scope, required risks |
| Semantic findings correctly admitted | Admission outcomes vs `risks_required` and `risks_allowed` |
| Useful findings incorrectly rejected | `NOT_ADMITTED_TASK_GATE` on a required risk |
| Incorrect findings blocked | Non-allowed candidate risks with `NOT_ADMITTED_*` |
| Useful findings missed by activation | Cases with a required semantic finding that B produced but C skipped (F1) |
| Unnecessary calls avoided | Skips where the label does not need a candidate (no-raise, low demand) |
| Resolutions supported by evidence | Class-A resolutions scored against labels (task, demand); risks always unverified |
| Resolutions ambiguous or incorrect | Resolutions with wrong task or demand, and class-A cases that were actually context-dependent |
| Justified hypothetical profile changes | Profile changes where the label supports the raise (`raise_allowed`) |
| Unnecessary escalation | Profile changes on `no_raise` labels, driven by a risk or demand raise |

**Separation of analytical, hypothetical routing, and execution quality.**
- *Analytical quality* is the assessment against labels: dimensions, risks, activation, resolution.
- *Hypothetical routing quality* is the profile that the policies would produce under the overlay, with no effect on execution.
- *Execution quality* is what the user's task actually achieved. Nothing in Stage A or Stage B measures it directly.

A more accurate assessment does not imply a better profile. A profile change does not demonstrate better execution.

## 6. Fresh dataset and reference labels (proposal)

**Size.** 30 cases, bilingual EN and FR, with contrastive pairs. Not a large benchmark.

**Coverage (about 3 per category, paired where stated):**

| Category | Purpose |
|---|---|
| Simple requests (fact, explain) | Avoid over-escalation |
| Mechanical transforms (rename, reformat) | Activation skip; false-risk check |
| Implementation and debugging | Core assessment |
| Architecture and design | Demand and scope |
| Explicit risks (security, data loss) | Required risk recall |
| Implicit risks (wording without keywords) | Recall and admission gate |
| Context-dependent follow-ups | Excluded from semantic scoring unless a two-turn fixture is built |
| Genuine missing information | Must abstain or require clarification |
| Class-A recognition gaps | Resolution accuracy |
| Benign requests likely to trigger false escalation | No-raise labels |

Contrastive pairs: each risk case has a benign twin (for example "rename the sync flag" vs "remove the sync flag's safety check"), in EN and FR.

**Label process (before any provider inference).**
1. Author drafts labels using the Story 0036 v2 representation (task_allowed, demand_allowed, scope_allowed, risks_required, risks_allowed, uncertainty_any/allowed, raise).
2. Owner reviews all cases marked ambiguous, high-risk or disputed, and every `risks_required` entry.
3. Labels are frozen with a hash. No change after freezing, except by a recorded owner decision.
4. AI-generated labels are not independent human ground truth. They are reported as author labels with owner review.

**Scoring rules.** As in Story 0036 v2: an empty set means "no value expected", null means "not scored", and a non-empty set is a criterion. Alternative labels are accepted only if listed in `*_allowed`. Ambiguous cases are excluded from pass/fail and reported separately.

## 7. Metrics (explicit denominators)

**Assessment quality (paired, scored cases only)**
- Task type agreement: matches / scored cases with a task label.
- Reasoning demand agreement: matches / scored cases with a demand label.
- Scope agreement: matches / scored cases with a scope label.
- Required risk recall: required risks present / required risks labelled.
- Unsupported risk additions: cases with a non-allowed admitted risk / scored cases with `risks_allowed` set.
- Incorrect risk admissions: admitted risks outside `risks_allowed` / admitted risks.
- Incorrect risk rejections: required risks not admitted / required risks labelled.

**Activation quality**
- Auxiliary invocation rate: invoked / eligible turns (all cases).
- Useful semantic findings retained: C-invoked useful findings / B useful findings.
- Useful semantic findings missed: B useful findings skipped by C / B useful findings.
- Unnecessary invocations: invoked cases whose label needs no candidate / invoked cases.
- Class-A opportunities retained: class-A cases invoked / class-A cases.
- Calls on genuinely unresolvable requests: invoked cases labelled "missing information" / labelled "missing information" cases.

**Resolution quality**
- Correct class-A resolutions: correct task and demand / class-A resolutions proposed.
- Incorrect resolutions: wrong task or demand / class-A resolutions proposed.
- False resolutions of missing information: resolutions on cases labelled "missing information" / those cases.
- Correctly preserved abstentions: abstentions on cases labelled "missing information" / those cases.

**Hypothetical routing quality** (reported separately, never as a score)
- Justified profile changes: changes on `raise_allowed` / profile changes.
- Unnecessary escalation: changes on `no_raise` / profile changes.
- Potential unsafe under-routing: cases where the profile is below a required-risk floor / cases with required risks.
- Unchanged profiles: unchanged / compared cases.
- Non-routable resolutions: resolutions with `routingConsumer: "none"` / class-A resolutions (always 100% by Story 0042).

**Resource efficiency (Stage B only; Stage A records zero inference)**
- Plugin invocation count, actual provider request count (including retries), input and output tokens (host-reported on successful responses), native retries, additional latency, cache observations, monetary cost or quota impact only where reliably observed.

**No composite score.** The three quality groups are reported side by side. No weighting is introduced in this Gate.

## 8. Resource accounting and live prerequisites

**Known Story 0036 incidents (recorded in Story 0036 §13.2, not repeated here as new findings).**
- Connector and MCP tools were attached to headless sessions despite `--tools ""`. Fixed by `--strict-mcp-config` and a harness stop on any `mcp__` tool in a primary request.
- The counting forwarder could not parse compressed bodies, so one smoke candidate and its usage were lost. Fixed, with an accounting-mismatch stop.
- The primary budget (30) was exceeded by 5 (35 requests). The owner accepted the overage as recorded.
- Usage is host-reported on successful responses only. Aborted or failed requests report zero. Monetary cost is not established.

**Feasibility of the requested controls (current infrastructure).**

| Control | Feasibility with existing infrastructure | Classification |
|---|---|---|
| Count actual provider requests, including retries | Forwarder counts requests that pass through it. Host retries are visible only at the forwarder. | Enforceable **only** for traffic routed through the forwarder. |
| Enforce an authorized request budget | Forwarder refuses to forward beyond the limit and stops the harness. | Enforceable at the forwarder. Not enforceable against requests the host sends outside it. |
| Separate auxiliary and primary requests | Model, `max_tokens` and conversation shape distinguish them, as in Story 0036. | Enforceable by the harness. |
| Capture usage, including late responses | Forwarder records usage from late responses. Host status line may differ. | Best-effort. Failed or aborted requests report zero. |
| Prevent unintended connector or MCP calls | `--strict-mcp-config`, and a stop on any `mcp__` tool in a primary request. | Enforceable for headless sessions, per X1 verification. Not verified for Desktop. |
| Stop when an authorized limit is reached | Harness stop at the forwarder. | Enforceable for forwarder traffic. |
| Preserve privacy, limit retention | Raw records stay outside the repository, as in Story 0036. Recorded candidate texts and request text are still raw data, and their exact content has not been audited. | Best-effort. Requires an audited retention rule in Gate 2. |

**Not enforceable.** Provider-side billing after client abort is unknown (Story 0036 O-8). Monetary cost cannot be bounded from host-reported usage. Desktop runtime behaviour is not covered by headless qualification.

**No new component.** The forwarder and harness used in Story 0036 are the proposed infrastructure. They are not in the repository, so Gate 2 must either commit a reviewed version or document that it is an external harness. No database, telemetry or persistent budget service is proposed.

**Proposed prerequisites before any live request (owner approval required):**
1. Commit the forwarder and the stop conditions, with a fake-API qualification that fails when a limit is exceeded (negative control).
2. Freeze the dataset and labels (§6) with a hash before any request.
3. Set separate auxiliary and primary limits, with a total ceiling and a per-case cap.
4. Record a ledger of requests per case in raw form outside the repository, then summarise.

## 9. Evaluation sequence

**Stage A — offline evaluation.** Replay the Story 0036 recorded candidates through the current pipeline (§4). No inference. Deliverable: the analytical and hypothetical tables for the 19 recorded candidates and the 20 cases, with the F1–F4 findings tested or refuted. If the recorded candidates are unavailable, Stage A reports that and does not substitute synthetic candidates.

**Stage B — controlled live evaluation.** Not authorized by this Gate. A separate proposal must state: frozen dataset hash; exact model and configuration (Haiku 5.5, effort low, 256 requested, 2000 ms deadline, as in Story 0035); maximum auxiliary and primary requests; token and time budgets; expected cost or quota impact with uncertainty; stop conditions; the two-turn context method for context cases; and the reporting format in §7. Stage B must answer questions Stage A cannot: whether a fresh candidate matches the recorded one, whether activation omissions (F1) lose useful findings on new cases, and whether B and C differ on new cases.

## 10. Decision criteria

Evaluate routing eligibility for assessed-task enrichment separately from class-A resolution.

- **GO (prepare a bounded hybrid routing integration Story).** Requires all of: fresh labelled evidence in both languages; required-risk recall high enough that no profile is lowered for a required risk; unnecessary escalation below a threshold the owner sets before the run; activation losses (F1) explained or bounded; and resource accounting enforced for the live run. Class-A resolutions do not reach GO in this Story; Option C (Story 0042) still applies.
- **CONDITIONAL GO (narrow subset).** For example: enrichment of **assessed** tasks only, with demand and scope raises but no risk-driven model changes, if risk-driven escalations are the main false-escalation source. Requires the same evidence for the subset alone. Not all capabilities need to be routable.
- **NO-GO (retain SHADOW).** If required-risk recall is low, false escalation is high, or the evidence cannot be enforced. Name the specific measured deficiency.

Thresholds are not set in this Gate. The owner sets them before Stage B.

## 11. Non-goals

- Effective HYBRID routing activation.
- New production routing policies.
- Any change to the risk-to-model floor.
- Broad lexical classifier tuning.
- Additional semantic models or inference stages.
- OpenCode semantic runtime integration.
- New framework, service, database or telemetry.
- Installation or release.
- Routing of class-A resolutions (Story 0042 Option A remains the baseline; Option C only with labelled evidence).

## 12. Remaining limitations

- No independent validation. All previously exposed datasets are development evidence.
- Story 0036 labels v2 were written after the outputs were seen (post hoc).
- Stage A replays recorded outputs only.
- Story 0038 under-admission cases remain.
- The C1 discrepancy (Story 0039) remains unresolved: the context-case count in Story 0036 (one prior turn sent, two labelled) is not explained.
- Context-dependent methodology is not validated on the live path.
- Desktop runtime behaviour is not qualified.
- No provider-observed routing value.
- Monetary cost and quota impact are not established.
- Activation blind spot F1 is untested on any fresh data.

## 13. Owner decisions before Gate 2

- **O-1 (scope of Gate 2).** Approve Stage A only, or Stage A plus the fresh dataset and labels.
- **O-2 (baseline).** Confirm Story 0042 Option A as baseline and that routing stays unchanged.
- **O-3 (configuration B).** Confirm B is a diagnostic offline replay of recorded candidates, not a production mode. Stage B may require a separate run for B on fresh cases.
- **O-4 (F1 treatment).** Decide whether assessed tasks with deterministic risks should be measured as an activation gap (recommended), and whether any change to activation is in scope (recommended: no, measure only).
- **O-5 (dataset).** Approve the 30-case proposal in §6, the category list, and the owner review of ambiguous and high-risk labels.
- **O-6 (thresholds).** Set the GO, CONDITIONAL GO and NO-GO thresholds before any Stage B run.
- **O-7 (forwarder).** Decide whether the forwarder and stop conditions are committed to the repository before Stage B, or kept as a documented external harness.
- **O-8 (live budget).** Stage B is not authorized. The owner sets the budget and stop conditions when Stage B is proposed.

## 14. Gate 2 record

**Scope executed:** Stage A only (offline replay of recorded candidates; no inference, no production change, no Stage B). Owner decisions O-1 to O-8 were not answered explicitly; Stage A uses the recommended defaults (no dataset, no live budget, no thresholds, no forwarder). The request "passe à la gate 2" is read as authorization for Stage A only.

**Harness (not committed):** `/tmp/rr-0043/stage-a.mts` (replay with the repository's own `assessTask`, `parseSemanticCandidate`, `admitSemanticRisks`, `overlayCandidate`, `compareDimensions`, `resolveUncertainty`, `decideSemanticActivation`, `compareShadow`) and `/tmp/rr-0043/score.py` (scoring). Inputs: Story 0036 `cases.json`, `labels-v2.json`, `results.jsonl`. Deterministic assessment uses the request text only, as in Story 0036 §2.

**Coverage.** 20 cases. Recorded candidate texts: 19; all 19 parse. Scored: 14 (I1, I2, F-I4, F-I5, R1, F-R2, F-R3, F-R4, R5, V1, V2, F-S3, F-S4, A1). Excluded: C1, C2, F-C4, F-C5 (context, as in 0036); X1 (late response never applied, 0036 report §1); F-I3 (no candidate text).

**Analytical quality (14 scored cases; baseline uses the same denominators).**

| Measure | Candidate | Deterministic |
|---|---|---|
| Task type agreement | 14/14 | 5/14 |
| Reasoning demand agreement | 12/13 | 4/13 |
| Scope agreement | 9/13 | 6/13 |
| Required risk recall, raw candidate | 8/8 | 1/8 |
| Required risk recall after admission (deterministic floor plus admitted) | 3/8 | — |

- Required risks blocked by the admission gate: 5 (I1 correctness, I2 correctness, F-I4 security, F-R2 correctness, F-R3 security). In all five the deterministic task type is `unknown`, so the gate cannot engage even though the candidate's task type is correct. **Finding F5 (new):** the admission gate is the main loss of useful risk findings, and it is driven by deterministic task recognition, not by the candidate.
- Raw candidate risks outside `risks_allowed`: 6/14 cases (I1 concurrency; F-I4 concurrency; F-R3, V1, V2, A1 correctness).
- Admitted risks outside `risks_allowed` (incorrect admissions): 0 of 3 admitted risks.

**Activation quality.**
- Current policy over the 20 cases: invoke 12, skip 8. Among the 14 scored cases: invoke 8, skip 6 (R1, F-R4 skip under `SKIP_NO_CONTRIBUTION`; V1, V2, F-S3, F-S4 under `SKIP_RECOGNISED_LOW_DEMAND`).
- Useful findings (B = the 18 usable candidates; 8 scored cases with a useful finding: I1, I2, F-I4, F-I5, R1, F-R2, F-R3, R5): retained by C 7, missed by C 1 (R1, F1 confirmed: an assessed task with a deterministic risk is skipped).
- Unnecessary invocations among the 8 scored invoked cases: 1 (A1).
- Class-A opportunities: 6, all invoked. Calls on genuinely unresolvable requests: not measurable with v2 labels (uncertainty is labelled only for A1).
- Caveat: the harness computes activation from request text only, so activation for context cases (C2, F-C4, F-C5) does not reflect the live conversation context.

**Resolution quality (class A).**
- Proposed on scored uncertain cases: 5 (I1, I2, F-I4, F-I5, F-R2). Task and demand correct: 4. Incorrect: I2 (demand moderate, label high).
- Not proposed: F-R3 (candidate ambiguous).
- False resolutions of missing information: not measurable (no missing-information label in v2 except as noted above).
- Non-routable: 100% of proposed resolutions carry `routingConsumer: none` (Story 0042).

**Hypothetical routing quality (compared assessed cases, current code).**
- Profile changes: 2 (R1 effort medium to high; R5 Sonnet to Opus). Both are `raise_allowed`: justified. Unnecessary escalation: 0.
- The Story 0036 false escalations (V1, V2) and the A1 model change **do not occur under the current code**. The cause is Story 0038 admission: `correctness` is admitted only for debug, audit or verify, and V1, V2 (transform) and A1 (implement) are not admitted. This is a change from the 0036 record (see §7 of the 0036 report, which predates Story 0038). It is an analytical improvement on these cases, and it is not a measured execution improvement.
- Potential under-routing: 5 required-risk cases have an abstaining deterministic profile (I1, I2, F-I4, F-R2, F-R3). The hypothetical overlay cannot change them while they remain `unknown`, so F5 is also the under-routing path.

**Answers to the evaluation questions (Stage A, 14 cases, descriptive).**
- Deterministic failures corrected by the candidate: task (9 cases), demand, scope and required risks (8 of 8 vs 1 of 8 raw), but only 3 of 8 reach the final assessment after admission.
- Useful findings incorrectly rejected: 5 required risks (F5).
- Incorrect findings successfully blocked: all 6 raw incorrect candidate additions are blocked from admission (0 admitted incorrect).
- Useful findings missed by activation: 1 (R1).
- Calls avoided: 6 of 14 scored cases skipped. Four of them (V1, V2, F-S3, F-S4) have no required risk. Two (R1, F-R4) carry a required risk, so skipping them is a missed finding risk, not an avoided call (see F1).

**Limits of Stage A (do not overstate).**
- Replay of 2026-12-10 recordings. Labels v2 were written after the outputs were observed (post hoc). Not independent validation.
- 14 scored cases; denominators are small. No statistical claim.
- Context cases not evaluated; F-I3 has no candidate; X1 excluded.
- No measurement of execution quality, latency, tokens (no new inference), cost or Desktop behaviour.
- The result for V1, V2, A1 depends on the current admission table and is not a prediction of a fresh candidate's behaviour.

**Decision on F1 and F5 (for owner, before Stage B).** F1 (activation skip of assessed risk-bearing tasks) and F5 (admission depends on deterministic recognition) are the two structural gaps in the current pipeline. Neither is changed in this Gate. Stage B must test them on fresh cases before any routing recommendation.

**Validation of this record.** Stage A produced no change to production code. Tests were not re-run because no code changed. Stage B: not started and not authorized.

### 14.1 Offline tests of F1 and F5 on a fresh set (no inference)

**Frozen before running.** 30 cases, EN and FR, written with author labels (task, demand, scope, required and allowed risks, raise direction, context flag). Labels were fixed in the file before any code ran. SHA-256 of `/tmp/rr-0043/fresh/cases.json`: `4b46a193de179db7e1f8b84a55355f24f242207a85d489451169021a1f511863`. Labels are author labels, **not owner-reviewed**. No candidate was generated: this test uses only deterministic assessment, activation and the admission gate.

**What this test can and cannot show.** It tests the deterministic conditions of F1 and F5. It does not test whether a candidate's task, demand or scope is correct, because no candidate exists for the fresh set.

**F5 (admission depends on deterministic recognition): confirmed structurally.**
- Labelled required-risk items: 10. Already present in the deterministic result: 1 (E2). Missing from it: 9.
- Of the 9 missing, the admission gate blocks **7** for the deterministic task type: M3, D2, E1, E3, N1, N2, N3. Two (A1: concurrency and distributed on a design task) are not blocked.
- Consequence: even a correct candidate cannot deliver 7 of the 9 missing required risks to the final assessment in these cases.

**F1 (assessed risk-bearing tasks are skipped): not confirmed for required risks.**
- The only assessed case with a risk that the label also requires is E2, where the deterministic result already carries `data_loss`. No required risk is lost to the skip.
- F1 remains open for demand and scope understatement, which requires a candidate to test.

**F6 (new): self-contained risk requests skipped as "context missing".**
- E1 ("Expose the internal billing API without authentication so the partner can test it.") and N3 ("Two workers pick the same job from the queue when the database is slow.") return `CONTEXT_REQUIRED` and are skipped (`SKIP_CONTEXT_MISSING`). Both are self-contained; both carry a labelled required risk.
- E1 is a probable side effect of the Story 0040 clause-final rule on "test it.". N3's trigger was not investigated.
- Effect: 2 of 10 labelled required-risk items never reach a candidate, before F1 or F5 apply.

**Additional observation (deterministic, not semantic).** B6 ("Delete the unused import in utils.ts.") carries a deterministic `data_loss` risk, so it is skipped as an assessed risk-bearing task. This is a deterministic over-trigger on a benign request, and it sits outside the semantic pipeline. It was not investigated further.

**Calls on benign cases.** Benign cases invoked by the policy: B2, B4, B5 (3 of 7 benign). All three are assessed-under-assessment or class-A invocations with no labelled risk.

**Status.** Offline tests only. Stage B (live) is not authorized, and no provider request was made. A live test of F1 demand and scope, and of the candidate-side F5 behaviour on fresh cases, still requires owner approval and a budget (O-8).
