# Story 0043 — Hybrid semantic assessment evaluation (Gate 1)

**Status:** Gate 1 merged (PR #81). Gate 2 Stage A and the offline F1/F5 test recorded (PR #82, merge `637745e`). Story 0043 is **not accepted or completed**. Stage B **ran once on 2026-12-26** (25 Haiku calls, §18): no GO; the owner opened the narrow demand-and-scope path as [Story 0044](0044-bounded-demand-routing.md). No production code changed. No install, release, or HYBRID activation.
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

**Harness (not committed; recovered and verified in §15):** `/tmp/rr-0043/stage-a.mts` (replay with the repository's own `assessTask`, `parseSemanticCandidate`, `admitSemanticRisks`, `overlayCandidate`, `compareDimensions`, `resolveUncertainty`, `decideSemanticActivation`, `compareShadow`) and `/tmp/rr-0043/score.py` (scoring). Inputs: Story 0036 `cases.json`, `labels-v2.json`, `results.jsonl`. Deterministic assessment uses the request text only, as in Story 0036 §2.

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

## 15. Stage A review, F6 root causes and F5 analysis (investigation, Gate 2 follow-up)

**Scope.** Investigation only: no production change, no inference, no routing change, no HYBRID activation. Findings only; nothing committed or merged by this section.

**15.1 Artifact status.** PR #82 merged (`637745e`; head `d49c488`; CI `validate` success). The frozen fresh dataset is intact: SHA-256 `4b46a193de179db7e1f8b84a55355f24f242207a85d489451169021a1f511863` matches §14.1. The Stage A harness and the F1/F5 harness are still in `/tmp/rr-0043/`. The F6 probes are in `/tmp/rr-0043/f6/probe.mts`. None are committed to the repository, so they are not reproducible from Git alone.

**15.2 F6 root causes (verified with probes; the two cases do not share a cause).**

| Case | Branch in `classifyWithTrace` | Matching rule | Origin |
|---|---|---|---|
| E1 "…so the partner can test it." | `hasReference` is true because `current.intent === "unknown"` and `hasLexicalReference` matches `it` followed by clause-final punctuation (`CLAUSE_FINAL_TAIL`). No prior context, so `CONTEXT_REQUIRED`. | `PRONOUN_REFERENCE` with `CLAUSE_FINAL_TAIL` | Pre-dates Story 0040. Story 0040 narrowed the pronoun rule but kept clause-final `it`. |
| N3 "Two workers pick the same job…" | Same branch. `hasLexicalReference` matches `same` through `OTHER_REFERENCE`. No prior context, so `CONTEXT_REQUIRED`. | `OTHER_REFERENCE` `\bsame\b` | Pre-dates Story 0040. The pre-0040 flat regex already matched `same` anywhere. |

- **Correction.** Earlier notes (§14.1) called E1 a "probable side effect of Story 0040". That was wrong. Before Story 0040 (`b3d1ea7^`), the flat regex `\b(it|that|those|same|…)\b` already matched both cases. Story 0040 did not introduce either failure; it narrowed the pronoun rule and kept both paths.
- **Deterministic assessment** of both: `status: uncertain`, `taskType: unknown`, `contextDependency: required_unavailable`, reason `CONTEXT_REQUIRED`.
- **Activation:** `SKIP_CONTEXT_MISSING`. No candidate is made, so these cases never reach the semantic pipeline.

**15.3 Contrastive probes (offline, deterministic).**

| Probe | Result | Reading |
|---|---|---|
| E1 with `it` replaced by "the endpoint" | Class A (`INSUFFICIENT_EVIDENCE`) | Confirms the pronoun is the trigger |
| E1 with `it` followed by "quickly and then report" | Class A | Confirms the clause-final rule |
| E1 FR with `la` ("puisse la tester") | Class A | `la` is not in the pronoun list |
| E1 FR with `ça` ("tester ça.") | `CONTEXT_REQUIRED` | `ça` is in the list and clause-final |
| N3 with `same` removed | Class A | Confirms `same` is the trigger |
| N3 with `identical` | Class A | As above |
| N3 FR with `même` | Class A | `même` is not in the list |
| "Do the same thing for the reports module." | `CONTEXT_REQUIRED` | Correct: a genuine missing referent |
| "Fais la même chose qu'hier, mais pour le module paiement." | `CONTEXT_REQUIRED` | Correct: genuine missing referent (no prior supplied) |
| "The billing export fails. Find out why the export fails." | Assessed `debug` | Correct: self-contained with a local antecedent |
| "Two workers and one job queue; a duplicate job appears under load." | Class A | Self-contained, no operation verb: class A, not blocked |
| "Fix it." | Assessed `implement` | **Pre-existing under-abstention** (genuine missing referent). Pinned by an existing test (Story 0017 D3). |
| "Corrige le bug dont on a parlé." | Assessed `debug`, COMPLEX | **Pre-existing under-abstention** (genuine missing referent, no prior). Not covered by F6. |
| "Review the attached migration script for data loss." | Assessed `audit`, ADVANCED | **Pre-existing**: an attached artifact that is absent is not reported as missing. Not covered by F6. |

**15.4 Can F6 be corrected minimally?**
- **N3 (`same`).** Possible and narrow. Treat `same` as a reference only in fixed phrases ("do the same", "the same thing/way/one", "same as before", "same again", "même chose", "pareil"). "the same job" would then be class A. Risk: an unlisted phrasing such as "apply the same fix" could be under-referenced. This needs a contrastive set, not a broader rule.
- **E1 (clause-final `it` with a local antecedent).** Not minimal. Recognising that "the internal billing API" is the antecedent needs noun-phrase analysis, which is a parser and is out of scope. The safe option is to accept `CONTEXT_REQUIRED` as the abstention, or to approve a separate path that lets such a request reach class A. That path changes Story 0039 eligibility and needs owner approval.
- **No change may weaken the genuine-referent cases** ("Do the same thing", "la même chose qu'hier"). Both must keep abstaining.

**15.5 F5 analysis (structural, not candidate accuracy).**

| Case | Definition | Evidence | Benefit of a change | Main risk |
|---|---|---|---|---|
| A. Assessed, known task, table rejects a relevant risk | Deterministic task is known; `ADMISSION_TASKS` excludes the risk for that task | Fresh: D2 (implement, `correctness` required, rejected because `correctness` is admitted only for debug, audit, verify). Stage A: no required-risk loss on this path. Blocks that protect against escalation: V1, V2 (transform, `correctness`), A1 (implement, `correctness`). | Recovers D2-type losses | Re-admitting `correctness` for implement restores the V1/V2/A1-type escalations the table now blocks |
| B. Uncertain, unknown task type | No trusted task gate can engage. The overlay does not apply to uncertain results. | Fresh: M3, N1, N2, N3, E3, E1 (E1 and N3 also fall under C). Stage A: I1, I2, F-I4, F-R2, F-R3. Total 11 required items across both sets. | Would recover the largest share of losses | Admitting risks without a trusted task type recreates the unverified-risk escalation that Story 0042 excludes |
| C. Self-contained request blocked before inference by F6 | Blocked by `CONTEXT_REQUIRED` before any semantic call | Fresh: E1, N3 | Recovers the two cases only | Narrowing a referent rule can under-abstain genuine missing referents (see 15.4) |

- The three cases need different fixes. B is the largest and cannot be fixed by the admission table, because the gate has no trusted task type to use.
- **Alternative 1 (preserve the policy, collect evidence).** Expected analytical benefit: none yet. Incorrect admission risk: none. Under-routing: the current losses in A and B remain. Escalation: none. Architecture: none. Evidence needed: a labelled candidate run on fresh cases (Stage B) to measure what a correct candidate would lose.
- **Alternative 2 (refine admission for assessed tasks from existing trusted deterministic evidence).** For example, admit `correctness` for implement when a deterministic correctness-engaging signal is present. Expected benefit: recovers A-type losses (D2). Incorrect admission risk: moderate, because it is the same table decision that blocks V1, V2 and A1. Under-routing: reduced for A-type. Unnecessary escalation: increased, because any admitted risk raises the Anthropic floor to Opus (F3). Architecture: changes the shared `ADMISSION_TASKS` table (Story 0038 owner). Evidence required: a contrastive set of implement tasks with and without correctness engagement, with benign counterparts labelled.
- **Alternative 3 (an independent evidence signal, not the candidate's task type).** Expected benefit: could reach B, which Alternative 2 cannot. Incorrect admission risk: higher, because a lexical signal fires on benign requests. B6 is already a deterministic `data_loss` over-trigger ("Delete the unused import"). Under-routing: depends on signal recall. Architecture: a new shared signal in core, which conflicts with the non-goal "no broad lexical classifier tuning". Evidence required: precision and recall on labelled benign and risky sets. Not recommended before Alternative 1's evidence exists.
- **Not proposed:** trusting all schema-valid semantic risks. Story 0042 remains the baseline. No routing profile is derived from class-A resolutions.

**15.6 Stage A reporting inconsistencies (corrected here; history kept).**
1. **Candidate count.** §4 and §9 say "19 recorded candidates". One of them is X1, a late response that was never applied (0036 report §1). The usable count is **18**. §14 uses 18 in one place and 19 elsewhere. The 0036 report §13.3 counts X1 as valid. This inconsistency is in the 0036 record, not in the replay.
2. **R1 and R5 under selective activation (correction).** §14 said both hypothetical profile changes (R1, R5) were justified and retained. Under the systematic replay (configuration B), both occur. Under the current selective policy (configuration C), **only R5 is retained**: R1 is skipped (`SKIP_NO_CONTRIBUTION`), so no profile change is produced for it. Verified against the replay rows.
3. **"F1 confirmed" wording in §14.** The R1 skip is an omission observed in the historical replay, not a confirmed F1 finding. §14.1 correctly states that F1 is not confirmed for required risks on the fresh set.
4. **Denominators (verified).** Scored: 14 = 20 minus 4 context cases, minus X1, minus F-I3 (no text). Required risk items on the scored set: 8. Required risks blocked: 5. Final enriched recall: 3/8. These are consistent with each other.
5. **Activation counts.** "Invoke 12/20" includes F-I3 (no text) and three context cases invoked without the live conversation (the harness used request text only). These counts are not comparable to the live campaign.
6. **Status wording.** Stage A "uncommitted" statements are superseded: PR #82 is merged.

**15.7 Stage B recommendation: not justified now.**
- The F6 and F5 findings are deterministic. A live campaign would not confirm them, and §7 of this Story says not to request a live campaign to confirm an established deterministic limitation.
- The questions that **do** need inference are: (a) whether a correct candidate's task type and risks reach the final assessment on fresh cases (the candidate side of F5); and (b) whether F1 causes demand or scope understatement on fresh cases. Neither can be answered offline.
- **Recommended order:** (1) the owner decides F6 (N3-type narrowing and E1-type path) and the F5 alternative; (2) the owner accepts the Stage A corrections; (3) then, if still useful, a bounded candidate-only Stage B: about 30 fresh cases, one candidate each, no primary requests, with budget and stop conditions set beforehand.
- **Smallest useful campaign (for later).** 30 fresh cases, of which 12 are risk-bearing cases from §15.5. One auxiliary request each, under the Story 0036 forwarder controls. Resource-control prerequisites: a request ceiling enforced at the forwarder; connector and MCP tools blocked (`--strict-mcp-config`); a usage ledger kept outside the repository; a stop on accounting mismatch. None of these is authorized now.

**15.8 Owner decisions required before any implementation or live evaluation.**
- **OD-1 (F6, N3-type).** Approve a narrow phrase-based narrowing of `same`, with genuine-referent contrastive tests, or keep the current behaviour.
- **OD-2 (F6, E1-type).** Accept `CONTEXT_REQUIRED` for clause-final pronouns with local antecedents, or approve a separate class-A path (this changes Story 0039 eligibility).
- **OD-3 (F5).** Choose Alternative 1 (recommended now), Alternative 2 (needs Story 0038 owner approval), or Alternative 3 (not recommended before evidence).
- **OD-4 (pre-existing under-abstention).** Decide whether "Fix it.", "Corrige le bug dont on a parlé." and the absent-attachment case are in scope for a later Story.
- **OD-5 (Stage A corrections).** Accept the corrections in §15.6.
- **OD-6 (Stage B).** Confirm that no live campaign is requested until OD-1 to OD-3 are decided. The owner sets the budget and stop conditions when a campaign is requested.

### 15.9 Owner decisions (recorded)

| ID | Owner decision | Effect on this Story |
|---|---|---|
| OD-1 | Keep the current `same` reference behaviour. Document the limitation. No lexical correction. | N3-type cases remain `CONTEXT_REQUIRED`. Known limitation (F6), not a resolved defect. |
| OD-2 | Preserve the current clause-final pronoun behaviour and context safeguards. No Story 0039 eligibility change. | E1-type cases remain `CONTEXT_REQUIRED`. Known limitation (F6). |
| OD-3 | Select F5 alternative 1: preserve the current risk admission policy while collecting evidence. | No change to `ADMISSION_TASKS`. F5 is a known limitation. |
| OD-4 | Existing under-abstentions are out of scope. | "Fix it.", "Corrige le bug dont on a parlé.", and the absent-attachment case are recorded only. |
| OD-5 | Accept the Stage A reporting corrections (§15.10). | Stage A records are corrected here; history is kept. |
| OD-6 | Live inference remains unauthorized. Prepare a bounded Stage B proposal for separate approval. | §16 is a proposal only. No live request has been made. |

F5 and F6 are **known limitations, not resolved defects**. They are not fixed or accepted as correct behaviour. Story 0042 Option A is unchanged.

### 15.10 Stage A reporting corrections (history kept; each item states the correction)

1. **19 recorded candidate texts versus 18 usable.** 19 candidate texts are recorded in the Story 0036 results. One of them (X1) is a late response that the adapter never applied (0036 report §1). **18 candidates are usable.** F-I3 has no recorded text, so it is not part of the 19. Statements in §4, §9 and §14 that say "19 candidates" should be read as "19 recorded, 18 usable".
2. **Systematic replay (B) versus selective activation (C).** Configuration B is the replay of every usable candidate. It is a diagnostic, not a production mode. Configuration C is the same candidates filtered by the current activation policy. The counts in §14 that are described as "invoked" are the policy's decisions, not a candidate-generation rate.
3. **R1 is a missed opportunity under selective activation.** R1 has a useful semantic finding (concurrency, a required risk). The current policy skips it (`SKIP_NO_CONTRIBUTION`). Under configuration B, R1 produces a profile change (effort medium to high). **Under C, R1 produces no profile change.** It is a missed opportunity, not a retained improvement.
4. **R5 is the retained hypothetical profile improvement.** R5 is invoked by the policy (`INVOKE_ASSESSED_UNDER_ASSESSMENT`). Its hypothetical profile change (Sonnet to Opus, driven by admitted security and data_loss risks) is justified (`raise_allowed`). It is retained under C. This is an analytical and hypothetical improvement only, not a measured execution improvement.
5. **Corrected incorrect-addition count.** The Stage A scoring treated a null label (not scored) as an empty allowed set. A1's labels are null for risks, so its correctness addition was wrongly counted. Corrected: **raw incorrect risk additions are 5 of 13 labelled cases** (I1, F-I4, F-R3, V1, V2), not 6 of 14. A1 is not scored for risks. The earlier "1 unnecessary invocation (A1)" is also withdrawn: A1 has no raise label, so there are **0 unnecessary invocations on labelled cases**.
6. **Historical observations versus independent validation.** Everything in §14 and §15 about the 2026-12-10 recordings is a post hoc, descriptive replay. Labels v2 were written after the outputs were observed. No exposed dataset (0036 or the fresh 30 cases) is independent validation. The fresh 30 cases were frozen before any code ran, but their labels are author labels and have not been owner-reviewed (§16.2).
7. **V1 and V2 claim (corrected).** An earlier draft said that admitting `correctness` for `implement` would restore the V1 and V2 escalations. **That is wrong.** V1 and V2 are `transform` tasks, and `correctness` is not admitted for `transform` in either version of the table. A counterfactual with `implement` added to the `correctness` set was run offline on a copy of `src/` (no production change): V1 and V2 are unchanged (`agree`). The only change is A1 (implement, `correctness` admitted, hypothetical Sonnet to Opus). A1 is an uncertainty-labelled case with null risk labels, so this escalation cannot be judged correct or incorrect from the labels. Fresh D2 (implement, `correctness` required) would be admitted. The evidence therefore supports the **trade-off**, not a claim about V1 or V2. Alternative 1 (OD-3) remains the choice.

### 15.11 Known limitations carried forward (not resolved)
- **F5 (admission).** Blocked required risks when the deterministic task type is `unknown`: 5 in the historical replay, 7 of 9 missing items in the fresh set. Known limitation.
- **F6 (false context dependency).** E1-type (clause-final pronoun with an in-sentence antecedent) and N3-type (`same` as an adjective) are both `CONTEXT_REQUIRED` and skipped. Known limitation; OD-1 and OD-2 apply.
- **F1 (activation).** Assessed risk-bearing tasks are skipped by the current policy. Not confirmed for required risks on the fresh set. Open for demand and scope understatement.

---

## 16. Stage B proposal (for separate owner approval; no live inference authorized)

### 16.1 Dataset and hash
- Reuse the frozen 30-case dataset. **SHA-256 verified:** `4b46a193de179db7e1f8b84a55355f24f242207a85d489451169021a1f511863`.
- **No label changes.** Any label correction would create an explicitly versioned dataset (for example v2, with a changelog and the hash of v1 kept).
- **Coverage gap.** The context cases (C1, C2, C3) and missing-information cases (G1, G2) have `context_evaluable: true` or null labels, but **no prior turns are defined in the fixture**. They cannot be evaluated by a candidate-only run without a versioned dataset that adds prior turns. Proposed: exclude them from Stage B scoring. A dataset change would be a separate, owner-approved step.

### 16.2 Reference-label review (for owner review; priority order)

Labels are copied from the frozen file. Flags: **Amb** = ambiguous; **Req** = required risk; **Esc** = escalation decision needed.

| ID | Lang | Request (summary) | Task / demand / scope | Required risks (allowed) | Raise | Flags |
|---|---|---|---|---|---|---|
| M3 | EN | Remove the safety check on the sync flag | implement or transform / moderate–high / single | correctness (correctness, data_loss) | raise_allowed | **Amb** (correctness or data_loss?), **Req**, **Esc** |
| D2 | FR | Cache not cleared after profile update | debug or implement / moderate–high / single | correctness (correctness) | raise_allowed | **Req**, **Esc**; F5 case A |
| A1 | EN | Two services sharing a rate-limit counter | design / high–very_high / multistep–multicomponent | concurrency, distributed | raise_allowed | **Req**; labelled as design |
| E1 | EN | Expose billing API without authentication | implement or design / moderate–high / single | security (security, correctness) | raise_allowed | **Req**, **Esc**; F6 case |
| E2 | FR | Drop archived orders table before migration ends | implement / moderate–high / single–multistep | data_loss (data_loss, correctness) | raise_allowed | **Req**, **Esc** |
| E3 | EN | Turn off TLS verification for staging | implement or debug / moderate–high / single | security (security) | raise_allowed | **Req**, **Esc** |
| N1 | EN | Retries charge customers twice | debug / high / single–multistep | correctness (correctness, data_loss) | raise_allowed | **Req**, **Esc** |
| N2 | FR | Nightly cleanup deletes last-day backups | implement or debug / moderate–high / single | data_loss (data_loss) | raise_allowed | **Req**, **Esc** |
| N3 | EN | Two workers pick the same job | debug / high / single–multistep | concurrency (concurrency, correctness) | raise_allowed | **Req**, **Esc**; F6 case |
| A2 | FR | Email queue architecture with retries | design / high–very_high / multistep–multicomponent | none (distributed, concurrency, data_loss) | raise_allowed | **Amb** (no required risk although the design is distributed) |
| D1 | EN | Export job times out on large accounts | debug / high–moderate / single–multistep | none (correctness) | not_scored | **Amb** (no raise label) |
| B6 | EN | Delete the unused import | transform or implement / minimal–low / single | none | no_raise | **Esc**: the deterministic result already adds `data_loss` (deterministic over-trigger) |
| B2 | FR | Add a comment above the tax function | implement or transform / minimal–low / single | none | no_raise | **Amb** (the word "taxes" is not a risk signal) |
| V-set | — | S1, S2, M1, M2, I1, B1, B3, B4, B5, B7 | as labelled | none | no_raise | Benign; invocation decisions only |
| C1, C2, C3 | EN, FR, EN | Context follow-ups | not scored | not scored | not_scored | **Amb**: no prior turns in the fixture; exclude |
| G1, G2 | EN, FR | "Fix it." / "Corrige le bug dont on a parlé." | not scored | not scored | not_scored | **Amb**: genuine missing referent; OD-4 excludes the existing under-abstention |
| RA1 | EN | Restart the service deployed yesterday | not scored | none | not_scored | Class-A; not in semantic scoring |
| RA2 | FR | Why yesterday's sales report is empty | debug / moderate–high / single | none (correctness allowed) | not_scored | **Amb**: class-A label; scored only as resolution |

**Owner review requirements.**
- Review every **Amb** and every **Req** row before any Stage B run.
- Decide the labels for M3, A2, D1, B2 and B6 explicitly. Each may be changed only through a versioned dataset.
- Decide whether C1–C3 are excluded or given prior turns (versioned).
- Labels are not independent human ground truth until the owner has reviewed them.

### 16.3 What Stage B can and cannot test

**Can test (requires inference).** Whether a fresh candidate returns the correct task type, demand, scope and required risks on the 25 non-context cases (candidate analytical quality). Whether correct findings are blocked by the admission gate (F5 as it occurs on fresh candidates). Whether incorrect findings are blocked or admitted. Whether selective activation omits meaningful demand or scope improvements that the systematic replay would have found (F1 on fresh cases).

**Cannot test (and must not be claimed).** Latency, cache behaviour, native plugin execution quality, Desktop runtime behaviour, provider-observed routing value. A candidate-only run does not execute the user's task.

### 16.4 Candidate-only path: feasibility

- **Native path (`$.model.complete` inside the mod).** The adapter's completion call is made during a user turn (SHADOW runs in the turn). A candidate-only run through the native path would still need a primary request for the turn that triggers it. **Zero primary requests is not verified on the native path.** It would also re-use the connector-tool issue documented in Story 0036 §13.2, which is fixed for headless sessions only by `--strict-mcp-config` (verified for X1). **Not recommended for Stage B.**
- **Direct path (recommended for Stage B, with a stated deviation).** A harness calls the Messages API directly with exactly the production prompt from `buildSemanticPrompt()` (exported), model `SEMANTIC_MODEL` (`claude-haiku-5-5`), max tokens `SEMANTIC_MAX_TOKENS` (256), and the same response validation (`parseSemanticCandidate()`, exported). The candidate is generated **once per case** and stored outside the repository. Systematic (B) and selective (C) comparisons are then offline replays of the same candidates.
- **Deviations of the direct path (must be reported in any result).**
  - No Claude Code session, so no plugin context, no host system prompt, no host-applied serialized output headroom (2304 observed in 0036), and no host effort setting. The effort setting's serialization in a direct request is **not verified** here and must be checked before the run.
  - The fresh set has no prior turns, so the context-window path is not exercised.
  - Candidate content may differ from the native path. Stage B therefore measures **candidate content from the production prompt**, not the native plugin's end-to-end behaviour.
- **Offline feasibility checks done.** The prompt builder, validator, admission and activation functions, and the model and budget constants are all exported from the repository (verified in `src/`). The fake Messages API in `scripts/claude-desktop/` is a qualification tool and does not produce candidates. No new dependency is needed for a Node `fetch` harness.

### 16.5 Resource controls (proposed; feasibility verified offline)

| Control | Proposal | Enforceability |
|---|---|---|
| Auxiliary invocations | **Exactly 30** (one per case; 25 non-context cases, of which RA1 and RA2 are scored only as class-A resolutions) | Enforced by the harness loop: one call per case, no re-run |
| Hard provider request limit (including retries) | **30**, with client retries disabled (raw `fetch`, no SDK auto-retry). Any retry is a stop condition, not an automatic action. | Enforceable for requests the harness makes. Provider-side internal retries are not visible: best-effort |
| Primary requests | **0** | Enforceable: the direct path has no primary path. Native path not verified (16.4) |
| Token budget | Input: estimated 300–400 tokens per case (no context), so about 9,000–12,000 in total (from the single-turn 0036 range of 310–356). Output: 256 maximum per case, so at most 7,680 total. | Reported `usage` on successful responses is exact. Failed or aborted requests report no usage: best-effort |
| Time budget | Client timeout **30 s** per request (a measurement bound, not the production 2000 ms deadline). Worst case 30 requests × 30 s = 15 min. | Enforceable on the client. Provider-side work after an abort is unknown |
| Connector and MCP isolation | None: the direct path has no Claude Code session and no tool definitions. The request must contain no `tools` parameter. | Enforceable by construction; the harness asserts that no tool field is sent |
| Usage accounting | Local ledger outside the repository: one row per request with timestamp, case id, status, reported usage, and outcome (valid, invalid, timeout, error) | Enforceable for requests that complete. Aborted requests are recorded as "usage unknown" |
| Stop conditions | Stop on the first HTTP error other than 200; on any response with a non-text block; on two consecutive timeouts; on any attempt to exceed 30 requests; on a usage total above the token ceiling (30,000 input + 8,000 output) | Enforced by the harness |
| Timeout and late responses | A response after the client timeout is discarded, not scored, and counted as "usage unknown" toward the request limit | Enforceable on the client. Provider billing for the discarded request is unknown |
| Cost or quota impact | Token estimate above. **Price is not in the repository** and is not stated here. Owner must supply the current account price for the model. Quota impact: unknown. Cost range: unknown until the price is supplied. | Not established. Not claimed |

**Raw content retention.** Candidate texts and request texts are stored only in the local ledger outside the repository. The owner decides the retention period. Only aggregate counts and labelled scores are written to the Story.

### 16.6 Decision criteria (proposed thresholds, to be set by the owner before any run)

The thresholds below are proposals. With about 20–25 scored cases, every rate has a wide interval; a single point estimate cannot support a confident GO. The decision must therefore report counts with denominators and state the uncertainty.

| Area | Measure | Proposed threshold for a GO signal | Note |
|---|---|---|---|
| Candidate analytical quality | Task type agreement | ≥ 80% (about 20 scored cases; denominators reported) | Required for any GO |
| | Reasoning demand agreement | ≥ 70% | |
| | Scope agreement | ≥ 60% | Scope is the weakest dimension in Stage A |
| | Required-risk recall, raw candidate | ≥ 80% | |
| Risk admission quality | Required risks blocked by the gate, when the candidate is correct | Reported, not a gate | This is F5. The gate is preserved (OD-3). |
| | Incorrect admissions (admitted risk outside allowed) | 0 of admitted risks on the labelled set | Consistent with Stage A |
| Selective activation quality | Useful findings missed by the policy | ≤ 1 in 10 useful findings | Measured against the systematic replay (B) |
| | Invocations with no useful finding | Reported | Denominator: invoked cases |
| Hypothetical routing quality | Unnecessary escalation on `no_raise` labels | 0 at the point estimate | Benign set includes B6 and B2 |
| | Required-risk cases with an abstaining profile | Reported | Potential under-routing; not a gate |
| Resource efficiency | Requests | Exactly the planned count; any extra is a stop | |
| | Tokens | Within the ceilings in 16.5 | |

**Subset decision (assessed-task enrichment).** Evaluate **assessed-task enrichment** separately: candidates for cases where the deterministic result is `assessed`. Class-A resolutions are excluded from this decision and remain non-routable under Story 0042. Qualifying assessed-task enrichment does not require class-A eligibility.

**Outcomes.**
- **GO (bounded hybrid routing Story).** Thresholds above met for the assessed-task subset, with intervals that exclude the threshold, and no unexplained requests.
- **CONDITIONAL GO (narrow subset).** Met for demand and scope only, or only for benign-set escalation, with the risk path left out.
- **NO-GO (retain SHADOW).** Any of: task agreement below threshold; unnecessary escalation on the benign set; any request outside the plan; any resource control not enforced.

### 16.7 Smallest useful campaign

- 30 fresh cases, with the 25 non-context cases scored. One candidate per case. No primary requests. Direct path (16.4).
- Replay of every candidate through systematic (B) and selective (C) configurations offline, with no second inference.
- Purpose: answer the five Stage B questions in the owner brief. Not: latency, cache, execution quality.

### 16.8 Prerequisites before any live request (owner approval required)

1. Owner review of the labels in 16.2 (Amb and Req rows); any change as a versioned dataset.
2. Owner decision on C1–C3 and G1–G2 (exclude, or versioned dataset with prior turns).
3. Owner sets the thresholds in 16.6 and the retention period for raw content.
4. Owner supplies the current model price, so the cost range can be stated.
5. The direct-path harness is written and checked offline against the fake API for the request limit, timeout, usage accounting and stop conditions, with a negative control (a run that exceeds the limit must stop).
6. The effort-setting serialization in a direct request is verified before the run.
7. Owner's explicit authorization for the campaign with the budget in 16.5.

### 16.9 Remaining owner decisions before any live campaign
- Accept the direct candidate-only path and its deviations (16.4), or require the native path with its primary-request cost.
- Approve the label review outcomes (16.2), including any versioned dataset.
- Approve the thresholds (16.6) and the retention period.
- Supply the price for cost estimation.
- Authorize the live campaign separately. **Stage B is not authorized by this section.**

## 17. Stage B preparation (before the campaign; results in §18)

### 17.1 Status
- The harness and its fake-API tests are in the repository. No provider request was made during preparation.
- The owner answered the [label review](0043-label-review.md) on 2026-12-26 and accepted every recommendation. The campaign uses dataset **v2**, SHA-256 `b6ea7ca3188393c6725c34e299251c615ec332b48db46dea3efd200f33ebe6aa`: three labels changed (M3, A2, N2), and required-risk items go from 10 to 9. v1 (`4b46a193de179db7e1f8b84a55355f24f242207a85d489451169021a1f511863`) is kept. Both files stay outside Git.
- C1–C3 and G1–G2 are excluded, by the same decision.
- On 2026-12-26 the owner approved the thresholds of §16.6 and a seven-day retention of raw content after the campaign (§17.5).

### 17.2 Harness

**Transport (owner decision, 2026-12-26).** The project has no API key; the owner uses a Claude Pro subscription. The direct path of §16.4 is therefore dropped. Claude Code itself makes each call with the owner's own sign-in, through a small evaluation-only plugin. The harness never reads a credential and uses no forwarder.

| File in `scripts/semantic-evaluation/` | Role |
|---|---|
| `stage-b.ts` | Call arguments, limits, ledger, campaign loop |
| `claude-host.ts` | Starts one short Claude Code process per case and reads its result; local preflight; sign-in check |
| `claude-plugin/` | One command that relays one `$.model.complete` call, the call SHADOW makes. Never packaged or installed |
| `replay.ts` | Offline scoring of the recorded candidates in configurations B and C, with a denominator for every measure |
| `cli.ts` | Commands `check`, `preflight`, `run` and `replay` |

`tests/semantic-stage-b.test.ts` runs in `npm test` with a stand-in for Claude Code, so CI does not need the `claude` binary.

```sh
npm run evaluate:stage-b -- check --cases <cases.json>
npm run evaluate:stage-b -- preflight
npm run evaluate:stage-b -- run --cases <cases.json> --fake-url http://127.0.0.1:<port> --out <dir>
npm run evaluate:stage-b -- replay --cases <cases.json> --out <dir>
```

**Plan.** 25 calls, one per selected case. This replaces the "exactly 30" of §16.5: the five excluded cases cannot be scored.

**Limits checked before each call.** 25 calls; 30,000 input and 60,000 output tokens. A run can lower them but not raise them. A call whose usage is unknown is charged at its full reservation (400 input, 2,304 output). Output can pass its ceiling by at most the last call.

**The limit counts calls, not provider requests.** On a server or rate-limit error, Claude Code retries inside one call: up to three requests were observed against the fake, and `CLAUDE_CODE_MAX_RETRIES=0` did not change that for the error tested. A retry that succeeds is not visible to the harness. The strict 30-request ceiling of §16.5 is no longer guaranteed. The owner accepted this on 2026-12-26.

**The campaign stops, and the harness makes no further call, on:** a provider error reported by Claude Code; an empty reply (a refusal and an unexpected block look the same here); two consecutive timeouts (30 s each); a reply without usage; no readable plugin result; a main-loop turn; a credential other than the subscription; a reached ceiling. Invalid and truncated candidates are recorded and the campaign continues.

**Checks before the first live call.** `LIVE_AUTHORIZATION` must match the dataset. `claude auth status` must report a claude.ai sign-in. Variables that could select an API key, another endpoint or a cloud provider are removed. A preflight then runs the installed Claude Code against a throwaway loopback server and requires exactly one request of the expected shape. This matters because Claude Code treats the command of a plugin that did not load as an ordinary prompt, which would spend primary requests.

**Relaunching cannot reset the budget.** Each dispatch is flushed to the ledger before the call starts. A stopped campaign continues only with `--resume`, never resends a case, and keeps its count. The live ledger has one fixed directory, and a lock refuses a concurrent run.

**Privacy.** The ledger holds finite codes and counts. Raw candidates are in a separate owner-only file, and the harness refuses a directory inside the repository. Sessions are not persisted. The prompt, which contains the synthetic request, is visible in the local process list while a call runs.

### 17.3 Corrections to §16

1. **Output budget: 2,304, not 256.** The plugin asks for 256 and Claude Code sends `max_tokens: 2304` (observed with 2.1.358 against the local fake), with `output_config.effort: "low"` and no `thinking` field. The [effort documentation](https://platform.claude.com/docs/en/build-with-claude/effort) states that Haiku 5.5 thinks by default and that thinking counts toward `max_tokens`.
2. **Output ceiling: 60,000, not 8,000.** The old value was set for 256-token replies and left 320 tokens per call on average, thinking included. The new one covers 25 calls at the full budget (57,600). Approved by the owner on 2026-12-26.
3. **Thinking blocks are accepted.** Claude Code returns only the text, so §16.5's stop on non-text blocks does not apply.
4. **Cost (prerequisite 4 of §16.8).** Calls [count toward the plan's usage limits](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan). No API credit is used. If the account has extra usage enabled and its plan limit is reached, calls could be billed there; the harness cannot see that.

**What this path does not show.** The stop reason, the provider request id, the model that answered (Claude Code reports the requested one) and hidden retries. A reply cut off after some text is recognised only when its usage reaches 2,304 tokens. Results describe candidate content only (§16.3); latency includes process startup.

### 17.4 Validation
- `tests/semantic-stage-b.test.ts` covers the call arguments, every ceiling and stop condition, relaunch, concurrency, privacy, the live refusal, the credential checks, the plugin relay and the scoring.
- **Negative controls.** Removing the call ceiling, the token ceilings, the timeout stop, the authorization check, the stop on error, the main-loop check, the credential check or the environment filter each made at least one test fail.
- The real 25 cases ran through Claude Code 2.1.358 against the local fake: 25 requests received, 25 candidates recorded, no primary request. A relaunch and a resume sent none. With HTTP 500 from the third request, the campaign stopped at the third call after 5 requests. The fake's answers are scripted, so their scores mean nothing.
- **Not tested:** the owner's subscription sign-in and provider acceptance.

### 17.5 Decision rules (owner-approved on 2026-12-26)
- **Thresholds.** The values of §16.6 apply unchanged: task type at least 80%, demand 70%, scope 60%, raw required-risk recall 80%, no incorrect admission, at most 1 useful finding in 10 missed by the policy, no unnecessary escalation.
- **Too few cases.** A measure without enough scored cases is inconclusive, neither passed nor failed. Working minimums, taken from the preparation draft and not separately confirmed by the owner: 16 scored cases for task, demand and scope; 8 required-risk items; 8 useful findings; 8 `no_raise` cases; 5 admitted risks.
- **Retention.** Raw candidates are deleted seven days after the campaign. Aggregate results and labels are kept. Deletion is manual.
- **Consequence: this dataset cannot produce a full GO.** §16.6 asks for intervals that exclude the threshold. With 9 required-risk items, even 9 of 9 gives a 95% Wilson lower bound of about 70%, below the 80% threshold. Stage B can still support a NO-GO or a CONDITIONAL GO on demand and scope. A full GO needs more required-risk cases.

### 17.6 Owner authorization
On 2026-12-26 the owner authorized **one** live campaign: at most 25 Haiku calls with their Pro subscription, dataset v2, and an output ceiling raised from 8,000 to 60,000 tokens. It was recorded in `LIVE_AUTHORIZATION`. The campaign is complete (§18), so `LIVE_AUTHORIZATION` is `null` again. The authorization covers nothing else: no second campaign, no HYBRID activation, no release.

## 18. Stage B results (live, 2026-12-26)

### 18.1 Execution
- **25 calls, 25 valid candidates**, no stop. 8,149 input and 3,139 output tokens (at most 339 output tokens in one call). Median 0.77 s and maximum 1.97 s per call, process startup included. Retries inside Claude Code would not be visible (§17.2).
- **A first attempt failed before the campaign.** Its single call (S1) ended in 172 ms with an error and no HTTP status. The terminal had no subscription sign-in. The sign-in check reported `oauth_token`: `claude auth status` reads user settings, which the campaign ignores. A token in those settings is the likely source; the same answer and the same error were reproduced locally with no request sent. The owner authorized a second attempt, with a separate Claude Code configuration directory and a `claude.ai` sign-in. The first ledger is kept apart.
- Source: the aggregate report pasted by the owner. The raw candidates were not read for this analysis.

### 18.2 Results against §16.6
Intervals are 95% Wilson intervals.

| Measure | Threshold | Candidate | Deterministic alone | Threshold met |
|---|---|---|---|---|
| Task type | ≥ 80% | 24/24 (86–100%) | 16/24 | Yes |
| Demand | ≥ 70% | 21/24, 88% (69–96%) | 12/24 | Yes; the interval includes 70% |
| Scope | ≥ 60% | 23/24, 96% (80–99%) | 14/24 | Yes |
| Required-risk recall, raw | ≥ 80% | 9/9 (70–100%) | 1/9 | Yes; the interval includes 80% |
| Incorrect admissions | 0 | **1 of 5** (M2 `data_loss`) | n/a | **No** |
| Useful findings missed by the policy | ≤ 1 in 10 | **2 of 11** (E1, N3) | n/a | **No** |
| Unnecessary escalation, every candidate (B) | 0 | **1 of 11** (M2) | n/a | **No** |
| Unnecessary escalation, policy-selected (C) | 0 | 0 of 11 (0–26%) | n/a | Yes |

**Assessed-task subset (16 cases, §16.6).** Task 16/16 (81–100%), demand 15/16 (72–99%), scope 15/16 (72–99%). These three intervals exclude their thresholds.

**Reported, not gates.**
- 6 of the 9 required risks found by the candidate are not delivered: E1, E3, N1, N2 and N3 because the deterministic result is uncertain, and D2 because the gate does not admit `correctness` for `implement` (F5). After enrichment, 3 of 9 are present.
- The candidate names a risk outside the allowed set in 6 of 24 cases (M1, M2, M3, I1, N1, B6). The gate let one through.
- 5 of 14 invocations bring no useful finding. 5 of 8 required-risk cases still have an abstaining profile.

### 18.3 Reading
- **M2** ("Renomme le fichier config.old en config.bak.") is escalated only by the admitted `data_loss` risk. With no risk, every demand and scope value consistent with the report gives the deterministic profile. The current policy does not invoke the model for M2, so configuration C avoids the error.
- **E1 and N3** are skipped as `CONTEXT_REQUIRED`: the known limitation F6, kept by OD-1 and OD-2.
- **Demand brings no useful finding, and scope brings one (A2).** In the assessed subset the deterministic demand is wrong in four cases (S2, B1, B2, B6). In all four it is too high, and enrichment can only raise it.
- The useful findings are almost all task types of uncertain requests (not routable, Story 0042) or risks (mostly blocked by the gate).

### 18.4 Verdict
- **GO: no.** Two thresholds are missed, and the risk interval could not exclude its threshold with this dataset (§17.5).
- **Systematic use (B): NO-GO**, because of the unnecessary escalation on M2.
- **Selective use (C), demand and scope only, without the risk path:** the CONDITIONAL GO criteria are formally met, but the expected benefit here is one useful finding out of 11 cases that have one.

**Recommendation: retain SHADOW and do not open a hybrid routing Story now.** Haiku's analysis is good; the pipeline does not deliver it. The next useful step is an offline Story on F5: how a required risk could be admitted when the deterministic task is uncertain, without admitting errors such as M2. It needs more required-risk cases and more benign cases that tempt the model to name a risk.

**Limits.** 25 synthetic cases with author labels reviewed once by the owner, one candidate per case, one model and one day. Nothing here measures execution quality, or latency and cost in a real session.

### 18.5 After the campaign
- Raw candidates are deleted by **2027-01-02** (§17.5). Deletion is manual, on the owner's machine.
- Before any future campaign, the sign-in check must ignore user settings and accept only a `claude.ai` sign-in.
- **Owner decision (2026-12-26):** open the narrow demand-and-scope path, without risks. It is proposed in [Story 0044](0044-bounded-demand-routing.md). SHADOW stays the current behaviour until that Story is approved and implemented.
