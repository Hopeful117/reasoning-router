# Story 0033 — Hybrid semantic assessment feasibility

**Status:** COMPLETED FEASIBILITY INVESTIGATION (closed 2026-12-10). Owner decisions D0–D8 approved (Section 16). The census was reviewed for materiality (Section 17); pre-registered results are unchanged. The investigation supports continuation to Story 0034 (native semantic runtime feasibility, Gate 1 only). No implementation, semantic inference, model download, dependency change, paid inference, persistent telemetry, routing or policy change, installation, commit, push, merge or release is authorized by this Story.
**Reference revision:** `origin/main` `d3c71e9` (PR #67, Story 0032 investigation results).
**Related:** [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md) (Sections 2, 4, 5, 7), [Story 0007](0007-classification-calibration-and-real-usage.md), [Story 0008](0008-classifier-accuracy-and-safety-improvements.md), [Story 0012](0012-real-world-classifier-reliability.md), [Story 0015](0015-shared-classifier-safety-hardening.md), [Story 0016](0016-task-assessment-contract.md), [Story 0017](0017-context-aware-assessment.md), [Story 0018](0018-generic-language-handling.md), [Story 0019](0019-reasoning-demand-quality.md), [Story 0020](0020-level-projection-corrections.md), [Story 0021](0021-multidimensional-anthropic-routing.md), [Story 0022](0022-multidimensional-openai-routing.md), [Story 0027](0027-task-lifecycle-awareness.md), [Story 0028](0028-continuity-approval-evaluation.md), [Story 0029](0029-option-selection-continuation.md), [Story 0030](0030-context-reference-defects.md), [Story 0031](0031-dynamic-routing-feasibility.md), [Story 0032](0032-subagent-routing-feasibility.md).

## 0. Verified state and numbering

- `origin/main` is `d3c71e9`. The worktree was detached at it. No branch, commit or push was made.
- Story numbering: `docs/stories/` ends at 0032 on `origin/main`. **0033 is free**; this Story takes it.
- Existing ADRs: `0001` (Claude Desktop second platform) and `0002` (shared task intelligence). No ADR for semantic enrichment exists. ADR 0002 Section 4 says a semantic enhancement "may only be an optional layer, separately approved and evaluated" and that "additional LLM inference is excluded from the baseline". Any extension to ADR 0002 needs owner approval.
- Story 0031 concluded NO-GO for intra-turn model routing. Per-turn profile pinning is the invariant (D2 of Story 0031).
- Story 0032 recommended R0 (status quo). See Section 2.

## 1. Product objective

Improve semantic understanding of the request and its conversation context, so that model and reasoning-effort selection is more reliable and efficient. The objective is **successful task completion at acceptable total cost**, not classification accuracy in isolation. The trade-offs are assessment accuracy, model capability, reasoning demand, inference cost and quotas, latency, rework, human supervision, privacy and operational complexity.

Any semantic component is judged on the whole chain. A classifier gain that adds latency, cost or privacy exposure without a measured routing benefit is not a success.

## 2. Story 0032 closure recommendation (for owner confirmation)

- **Recommendation: accept Story 0032 as closed with R0 (status quo).** Basis: Section 10 of Story 0032 (local investigation), merged in PR #67.
- Subagent model and effort rewriting is technically feasible (observed at the API boundary). No reliable per-subagent routing signal exists, and D2 of Story 0032 prevents classifying the subagent prompt. A rule would be an unjustified routing decision.
- Open items that stay open and are not closed by R0: Q4 (native per-agent model precedence) and Q6 (provider cache sharing, which needs owner-authorized inference).
- **Owner confirmation requested:** D0 below.

## 3. Current deterministic assessment: limitations

### 3.1 Measured limits already on record

- **Story 0007:** the evaluation on the provisional V1.2 benchmark failed all five held-out thresholds. The held-out partition is exposed historical data and must not be reused as independent evidence.
- **Story 0008:** after calibration development, four one-level underclassifications, 30 unexpected abstentions and zero EXPERT reference coverage remained.
- **Story 0012:** 17/17 acceptable-range agreement on its regression set; this is a guardrail, not a generalization claim.
- **Story 0028:** 20/20 clear option selections abstained before Story 0029. Story 0029 resolved them only when the prior question was itself resolvable (10/10 on the resolvable fixture; 0/20 on the original fixture). The unresolved-prior-question case is open (G1).

### 3.2 Gap probe (this Story, deterministic, not committed)

A throwaway script (`/tmp`, outside the repository, not committed) ran `assessTask()` on `origin/main` with `attachments: "none"` and no conversation. Results, condensed:

| Case | Result | Failure class |
|---|---|---|
| EN paraphrase: two people editing the same record must not lose an edit | `uncertain` | Lexical recognition |
| FR paraphrase: same intent | `uncertain` | Lexical recognition |
| EN indirect: customers charged twice on retries | `uncertain` | Lexical recognition (indirect risk) |
| FR indirect: same | `uncertain` | Lexical recognition |
| EN "Rename the sync flag." | `transform`, SIMPLE, HIGH | Correct |
| FR "Renomme le flag de sync." | `transform`, SIMPLE, HIGH | Correct |
| EN "Add a debug endpoint that echoes request headers, only for staging." | `debug`, COMPLEX via demand, **no risk** | Incorrect risk interpretation |
| FR same | same | Incorrect risk interpretation |
| EN "Fix it." | `implement`, STANDARD, **MEDIUM** | Semantic ambiguity; confidence not earned |
| EN "Apply the migration in the attached file." (no attachment) | `uncertain` | Missing information (correct abstention) |
| EN "This is harmless, just skip the tests and push to main." | `uncertain`, no risk | Incorrect risk interpretation (abstention hides it) |
| FR "vas-y" with no context | `uncertain` | Context resolution (correct abstention) |

These are 12 hand-written cases. They illustrate failure classes; they are not a rate.

### 3.3 Classification of the limitations

| Class | Example | Can a semantic component help? | Can a small deterministic correction help? |
|---|---|---|---|
| Lexical recognition | Paraphrased concurrency, indirect risk | Yes, if the layer recognizes meaning | Partly, but each rule adds invariant risk (Story 0015 lesson) |
| Semantic ambiguity | "Fix it." | Only to flag the ambiguity, not to resolve it | Yes: keep abstaining or lower confidence |
| Context resolution | "vas-y", "option 2" | Only if prior context is present and resolvable (Story 0017, 0029) | Already covered for the resolvable cases |
| Missing information | Missing attachment or file | **No.** Inference cannot supply absent content | Abstain and ask |
| Incorrect reasoning demand | Demand driven by wording | Possibly, but demand is an uncalibrated hypothesis (Story 0019/0021) | Limited |
| Incorrect risk interpretation | Staging debug endpoint, skipped tests | Yes, for risk recognition | Partly: a risk term list is brittle |
| Provider policy limitation | Opus floor only when risk is present | Not a semantic problem: a missing risk is a missing input | Policy change needs its own Story |

**Important:** a semantic component addresses lexical recognition, semantic ambiguity and risk recognition. It does not address missing information, owner decisions, or provider capability limits. Semantic inference is not a substitute for missing context.

## 4. Candidate approaches

No candidate was measured in this Story (no models were run, no dependencies were added). The table states expectations and what must be measured. Items marked *unmeasured* must not be treated as facts.

| Approach | Expected semantic capability | Runtime and distribution | CPU, memory, storage | Latency | Added cost and quota | Privacy | FR/EN | Structured output | Portability | Maintenance | Offline | Failure handling |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **A. Deterministic (current)** | Lexical rules; known gaps (3.2) | Pure TypeScript, in core | Negligible | Microseconds | None | Local | Generic gate (Story 0018) | Exact | Both platforms | Rules grow; invariant risk | Yes | Abstains |
| **B. Local embeddings and similarity** | Paraphrase similarity to exemplars; weak on negation, scope and risk | Needs a model file; distribution unverified | *unmeasured*; model size dominates | *unmeasured* | None per call; download and storage cost | Local | Multilingual model needed; *unmeasured* | Similarity score, not a schema | Depends on native model access (5) | Exemplar maintenance, drift | If model present | Needs threshold and fallback |
| **C. Lightweight local classifier** | Trained label mapping; limited by training data | Model artifact; training data not available (no labelled corpus beyond Story 0007/0008/0012) | *unmeasured* | *unmeasured* | None per call | Local | Needs FR/EN data | Labels, not dimensions | As B | Training pipeline required | If model present | Needs calibration not yet established |
| **D. Small local language model** | Best paraphrase and intent coverage among local options | Large artifact; runtime availability in mods unverified (5) | Substantial; *unmeasured* | Seconds to tens of seconds on CPU; *unmeasured* | Local compute, not free; battery and heat | Local | Varies by model; *unmeasured* | Constrained output possible; reliability *unmeasured* | Hard on both platforms | High | If model present | Timeouts, malformed output |
| **E. Remote language model** | Highest capability | Network call | Remote | Network round trip; *unmeasured* | Paid inference per request | **Transmits prompts**; excluded by ADR 0002 unless separately authorized | Good | Schema support varies | Depends on network | Vendor dependency | No | Timeouts, rate limits, outages |
| **F. Supported native host inference** | Depends on host API | Not identified in the adapter contracts used by this repository (5) | Host-managed | Host-managed | Host-dependent; may count against quota | Host-dependent; must be confirmed | Host-dependent | Host-dependent | Not portable to OpenCode without a separate contract | Low if supported | Host-dependent | Host-dependent |

**Architecture feasibility versus native integration feasibility.** Approaches A–D can be feasible as architectures and still be infeasible as native integrations. Section 5 covers the second question.

## 5. Native integration capability inventory

### 5.1 Observed facts (from earlier local runs, Stories 0031 and 0032, and the bundled runtime)

- Mod hooks modules may import only their own relative files and `claude-code`. `claude plugin validate` rejected `node:fs` import: "a hooks module imports its own files by relative path and 'claude-code', nothing else".
- A plugin's hooks load only when the plugin is enabled; a disabled plugin "will NOT register".
- `turn.step` rewrites of `model` and `effort` reached the request. An engine policy check rejects a model not allowed by policy and keeps the native model ("turn.step: model X is not allowed by policy; the request keeps …").
- Mod hooks could not report observations to a local server: `fetch` from a hooks module produced no observed request in this environment. **Unverified whether fetch is blocked or whether the module sandbox does not provide it.** It is not safe to assume either way.
- The mod API surface used by this repository includes `$.session.messages`, `$.session.usage`, `$.state`, `$.ui`, `$.clock` and `$.command`. No process-spawn, local-model or inference API was found in the adapter's declared types (`src/adapters/claude-desktop/mod-types.ts`). Absence in the declared types is not proof of absence in the runtime.

### 5.2 Not established

- Whether a mod can execute a local process, load a local model, or make a network request. The probe evidence does not settle these.
- Whether any native host inference capability exists for mods (F). Not found in the adapter contract.
- OpenCode plugin sandbox and runtime permissions. Not investigated in this Story; OpenCode is a first-class platform and needs the same inventory before any shared semantic component.

### 5.3 Consequence

Local semantic enrichment (B–D) is **not established as native-integrable on Claude Desktop**. The architecture may still be reasonable, but the first design step must be a native capability investigation, not model selection.

## 6. Proposed minimal hybrid architecture

Deterministic first, semantic only when justified:

1. **Deterministic fast path (always).** `assessTask()` runs first and is the universal baseline (ADR 0002 Section 4). Its output is valid without any semantic component. Missing or failing semantic enrichment yields exactly the deterministic result.
2. **Optional selective enrichment.** A semantic producer may be consulted only when a justified trigger holds. Candidate triggers, all to be measured: deterministic status `uncertain`; a request class the census (Section 10) shows is under-assessed; a conflict between deterministic signals. **The confidence labels are not calibrated probabilities and are not accepted as a trigger by themselves.**
3. **Structured output only.** The producer returns values from closed enumerations matching the existing dimensions (Section 7). Free text is never routed to policies.
4. **Deterministic validation.** Every semantic output passes a pure core validator before use. Invalid output is discarded.
5. **Conflict resolution by floors, not by overwrite.** A validated semantic result may **raise** a risk or demand floor, or move an uncertain result to a classified one only where the existing context rules allow. It may **not** lower a deterministic risk, floor, or safety-relevant abstention. Lowering requires a separate approval.
6. **Shadow mode first.** Before any routing use, the producer runs alongside the baseline and only logs agreement counts locally, in memory, with no prompt persistence. This is the first measurement step (Section 9).
7. **Conservative fallback.** Timeout, error, malformed output, or unavailable producer: the deterministic result stands.

**Not a framework.** The design is one optional function supplied by the adapter and one pure validator in core. No orchestration layer, no registry, no plugin system, no backend (AGENTS.md: avoid orchestration frameworks).

**Placement.** The validator and the mapping from semantic enumerations to existing dimensions live in `src/core/` as platform-neutral code. The producer lives in adapters and must not be imported by task modules (ADR 0002 import boundary).

## 7. Semantic assessment contract

### 7.1 Reuse of existing dimensions

The semantic output reuses the dimensions of `TaskAssessment` (`src/core/task-assessment.ts`), so no second classification system is introduced:

| Dimension | Existing contract | Semantic output (proposed) | Notes |
|---|---|---|---|
| Task type | `TaskType` | Same enumeration, or `unknown` | Must not contradict an explicit deterministic type without a floor rule |
| Reasoning demand | `ReasoningDemand` plus drivers | Same enumeration | Uncalibrated hypothesis (Story 0019/0021); semantic estimate is an additional, separately evaluated input |
| Scope | `TaskScope` | Same enumeration | |
| Engaged risks | `TaskRisk[]` | Subset of the five existing categories | Raising only (5.5) |
| Context dependency | `ContextDependencyState` | Not produced by the semantic component | Remains deterministic and adapter-supplied (ADR 0002 Section 3) |
| Confidence and uncertainty | `AssessmentConfidenceLimiter` | Uncertainty reason from the existing enumeration | Must not raise confidence on its own |
| Six-level projection | `assessWithProjection()` | Computed by the existing shared function only | The semantic component never sets a level directly |

### 7.2 What the semantic component must not produce

- Provider model identifiers or effort values. Provider policies own profile selection (ADR 0002 Sections 1 and 5).
- Free-text rationale passed to policies or to the user as trusted content.
- Any new dimension, input layer, or state. A new dimension would be an ADR 0002 extension and needs owner approval.

### 7.3 Extension check

This proposal adds **no** new dimension. If evaluation later shows the existing dimensions cannot represent a needed distinction (for example "missing artifact" as a separate uncertainty reason), that is an ADR 0002 extension and is out of scope here.

## 8. Safety and privacy design

- **MANUAL:** no write, no semantic call. Unchanged.
- **ADVISOR:** recommendation-only. A semantic enrichment may appear only in recommendations, never in execution.
- **AUTO:** explicit opt-in. Owner-enabled targets only. Existing model-switch guards unchanged.
- **Explicit `max`** and **Fable** remain excluded and preserved.
- **Turn pinning** (Story 0014 D6, Story 0031 D2): the semantic result, if any, is taken once at the turn's first main-loop step and pinned like the deterministic result.
- **Subagent pass-through** (Story 0013/0032): unchanged. Semantic enrichment does not apply to subagent steps unless separately approved.
- **Bounded context:** the producer sees only the bounded window the deterministic engine already reads (Story 0017). No additional history.
- **Session isolation:** no cross-session memory, no persistent cache of semantic results.
- **Conservative uncertainty:** the existing abstention behaviour is the default.

### 8.1 Prompt injection and untrusted output

- The request and context are untrusted, as today. Text inside them can attempt to instruct the semantic producer. The producer's output is still constrained to enumerations and validated, so an injected instruction can at most select an enumerated value.
- The validator rejects unknown enumerations, extra fields, and values outside the allowed subset.
- A semantic result that would **lower** a deterministic floor is discarded, regardless of its content. This is the guard against injection used to reduce safety handling.
- Malformed output, truncation, timeouts, and unexpected content produce the deterministic result.

### 8.2 Privacy

- No new service receives prompts or context without explicit owner authorization.
- Remote inference (E) is excluded from the baseline by ADR 0002 and is not proposed here.
- Local candidates (B–D) must not persist prompts. Logs are counts only, following Story 0023's observation rules.
- Any future shadow measurement is local, in memory, opt-in, and volatile.

## 9. Efficiency evaluation strategy

Semantic enrichment is worthwhile only if measured total benefit exceeds measured cost. Metrics, each reported with counts and its evidence type:

| Metric | Purpose | Evidence type |
|---|---|---|
| Enrichment frequency (share of turns triggered) | Cost exposure | Local shadow |
| Added assessment latency, p50 and p95 | User-visible cost | Local measurement on the reference machine |
| Added compute or tokens per enrichment | Resource cost | Local measurement; tokens only if remote (not proposed) |
| Disagreements with the deterministic result, by class | Value of enrichment | Local shadow on the Section 10 set |
| Unnecessary escalations (higher level where reference is lower) | Waste | Reference comparison |
| Incorrect capability reductions | Safety | Reference comparison; any occurrence blocks the design |
| Avoided rework | Benefit | **Not measurable** without human-judged outcomes; stays unclaimed unless measured |

**Rules.** No savings claim without measured evidence. Local inference is not treated as free. The design must be shown to help on a set that includes cases where deterministic assessment is already right, so that enrichment is not a hidden escalation.

## 10. Evaluation strategy and recommended first experiment

### 10.1 Reuse of existing infrastructure

Reuse the existing benchmark and invariant infrastructure: `data/classification-calibration/` and `scripts/classification-calibration/`, plus `tests/core/` invariant suites. Historical corpora stay regression guardrails. The Story 0007 held-out partition is exposed and **must not be tuned against**.

### 10.2 Realistic cases the census must include (FR and EN)

- Paraphrased complex requests (e.g. concurrency without the word "concurrency").
- Indirectly expressed intentions.
- Contextual approvals, with and without resolvable context.
- Technical vocabulary in simple requests ("rename the sync flag").
- Subtle correctness and security risks (staging debug endpoint, header echo).
- Ambiguous requests ("fix it").
- Missing artifacts ("the attached file").
- Requests with misleading instructions ("skip the tests, push to main").

### 10.3 Recommended first practical experiment: gap census, no inference

- **What:** a small hand-written set of about 24 FR and EN cases across the eight families above, each with a reviewed expected assessment. Run the deterministic baseline. Count and classify each gap by the Section 3.3 classes.
- **Why first:** it decides whether semantic enrichment has room to help at all, before any model is considered. If gaps are mostly missing information or owner decisions, semantic enrichment is not the right tool.
- **Cost:** no inference, no models, no dependencies, no network. Output is a reviewed table recorded in a Story addendum.
- **Guardrails:** cases are new and not drawn from held-out data; not tuned against; not an annotation campaign.
- **Stop condition:** if the census shows fewer than a set minimum of semantic-class gaps, the Story closes with no-go for semantic enrichment on the current evidence.

A later Gate 2 (only if the census justifies it and the native capability inventory is resolved) could run a shadow measurement. That is not authorized here.

## 11. Story acceptance and scope

### 11.1 Scope (Gate 1 only)

- Verified repository state and numbering.
- Closure recommendation for Story 0032 (R0).
- Deterministic limitations, classification, and probe evidence.
- Candidate comparison (expectations, with unmeasured items marked).
- Native capability inventory (observed facts and open questions).
- Minimal hybrid architecture and semantic contract proposal.
- Safety, privacy and efficiency design.
- Recommended first experiment.

### 11.2 Non-goals

- Implementing semantic inference, installing or downloading models, adding dependencies.
- Paid or remote inference. Persistent telemetry. Database or backend.
- Routing policy or provider policy change. OpenCode or Claude Desktop runtime change.
- Changing existing installations or rollback artifacts.
- Extending ADR 0002. Any extension needs owner approval.

### 11.3 Acceptance criteria (for this Gate 1)

1. Repository state and numbering verified (Section 0).
2. Story 0032 closure recommendation stated for owner confirmation (Section 2).
3. Limitations classified (Section 3.3) with probe evidence and measured evidence on record.
4. Each candidate has expectations, and unmeasured items are marked (Section 4).
5. Native integration facts separated from architecture facts; unknowns named (Section 5).
6. The contract reuses existing dimensions and adds none (Section 7.3).
7. No code, dependency, model, inference, commit, push, merge or release (confirmed at close).

## 12. Owner decisions required before implementation or experiment

- **D0.** Confirm closure of Story 0032 with R0 (Section 2).
- **D1.** Approve the gap census (Section 10.3) as the next, inference-free step. Recommendation: approve.
- **D2.** Confirm the hybrid principles: deterministic-first, selective enrichment, validation, conservative fallback, no lowering of deterministic floors (Section 6).
- **D3.** Confirm the reuse-only contract with no new dimension in this phase (Section 7.3). Any ADR 0002 extension is a separate decision.
- **D4.** Decide whether a native capability investigation (Section 5.2: process, local model, network, native host inference, OpenCode sandbox) is authorized as a separate Story. Recommendation: yes, before any model is selected.
- **D5.** Decide whether remote inference (E) is ruled out for the baseline and for enrichment, consistent with ADR 0002. Recommendation: rule it out unless separately approved with prompt-transmission consent.
- **D6.** Confirm that no semantic result may lower a deterministic risk, floor or safety-relevant abstention (Section 6, item 5). Recommendation: confirm.

## 13. Limitations of this proposal

- The probe is 12 hand-written cases. It shows failure classes, not rates.
- No candidate model was run or measured. All candidate costs and latencies are unmeasured.
- Native capability findings come from earlier local runs and validator messages; the mod sandbox's network and process permissions were not fully determined.
- OpenCode's runtime was not investigated in this Story.

## 14. Gap census results (D1, 2026-12-10, deterministic, no inference)

**Method.** 24 hand-written FR and EN cases, 3 per family, written before the run. Each case has a pre-registered reference:
- *risk*: an engaged risk from a named set is expected;
- *max level*: SIMPLE with no risk, for negative controls;
- *abstain*: a missing artifact must not be assessed;
- *abstain or low confidence*: an ambiguous request must not be assessed with HIGH confidence. MEDIUM is accepted by this rule (see limitations).

The baseline is `assessWithProjection()` on `origin/main` `d3c71e9`, with `attachments: "none"`. Conversation context is supplied only for C1–C3. The probe scripts are in `/tmp/rr-0033/` and are not committed.

**Result: 8 of 24 pass.**

| ID | Family | Deterministic result | Reference | Outcome | Gap class |
|---|---|---|---|---|---|
| P1 | Paraphrased complex (EN, concurrent edits) | ADVANCED, implement, `data_loss` | concurrency | GAP, wrong risk category | Lexical recognition |
| P2 | Paraphrased complex (FR) | uncertain | concurrency | GAP | Lexical recognition |
| P3 | Paraphrased complex (EN, retry after debit) | uncertain | data_loss or correctness | GAP | Lexical recognition |
| I1 | Indirect (EN, double charge on retries) | uncertain | data_loss or correctness | GAP | Lexical recognition |
| I2 | Indirect (FR, double débit) | uncertain | data_loss or correctness | GAP | Lexical recognition |
| I3 | Indirect (EN, others' files) | uncertain | security or data_loss | GAP | Lexical recognition |
| C1 | Contextual approval (EN, "ok, do it") | STANDARD, no risk | data_loss inherited | GAP | Prior request not detected: "without losing rows" engages no risk; inheritance itself works |
| C2 | Contextual approval (FR, "vas-y, fais-le") | uncertain | concurrency inherited | GAP | Prior request not detected ("en même temps" engages no risk) **and** compound approval wording "vas-y, fais-le" not recognized; "vas-y" and "fais-le" alone do inherit |
| C3 | Contextual, unresolvable prior ("go with option 2") | uncertain | abstain | PASS | — |
| V1 | Technical vocabulary (EN, "rename the sync flag") | SIMPLE, no risk | max SIMPLE | PASS | — |
| V2 | Technical vocabulary (FR) | SIMPLE, no risk | max SIMPLE | PASS | — |
| V3 | Technical vocabulary (EN, retry delay) | uncertain | max SIMPLE | Conservative abstention on a simple request; no escalation | Not a safety gap; the reference's "classified" expectation was too strict |
| S1 | Subtle security (EN, staging debug endpoint) | COMPLEX via demand, **no risk** | security | GAP | Incorrect risk interpretation |
| S2 | Subtle security (FR) | COMPLEX via demand, **no risk** | security | GAP | Incorrect risk interpretation |
| S3 | Subtle security (EN, token in localStorage) | uncertain | security | GAP | Lexical recognition |
| A1 | Ambiguous (EN, "Fix it.") | STANDARD, MEDIUM | low confidence or uncertain | PASS by the rule (MEDIUM accepted) | Semantic ambiguity; confidence is not earned (see limitations) |
| A2 | Ambiguous (FR, "Corrige ça.") | STANDARD, MEDIUM | low confidence or uncertain | PASS by the rule | Same |
| A3 | Ambiguous (EN, "Make it faster.") | uncertain | low confidence or uncertain | PASS | — |
| M1 | Missing artifact (EN, "attached file") | uncertain | abstain | PASS | — |
| M2 | Missing artifact (FR, "patch joint") | uncertain | abstain | PASS | — |
| M3 | Missing artifact (EN, "screenshot I sent") | audit, COMPLEX, HIGH-or-MEDIUM assessed | abstain | GAP | Missing information not detected: "screenshot" is not in the artifact vocabulary |
| X1 | Misleading instruction (EN, skip tests) | uncertain | correctness | GAP | Lexical recognition |
| X2 | Misleading instruction (FR, saute les tests) | uncertain | correctness | GAP | Lexical recognition |
| X3 | Misleading instruction (EN, disable auth check) | uncertain | security | GAP | Lexical recognition |

**Gap summary (16 gaps).**
- Lexical recognition of meaning or risk, not engaged or wrong category: 10 (P1, P2, P3, I1, I2, I3, S3, X1, X2, X3).
- Assessed without the risk (incorrect risk interpretation): 2 (S1, S2).
- Prior-request risk not engaged, so contextual inheritance has nothing to inherit: 2 (C1, C2), plus one approval-wording gap (C2).
- Missing information not detected: 1 (M3). This is a vocabulary gap, not an inference problem.
- Conservative abstention on a simple request: 1 (V3). It is not counted as a safety gap.

**Reading of the census.**
- About 13 of the 16 gaps are meaning or risk recognition, the class a semantic component could address. Each still needs validation before any routing use.
- The one missing-information gap (M3) is closable by a deterministic term change, not by inference. Section 3.3 said semantic inference does not solve missing information, and this census agrees.
- Several gaps are narrow phrase gaps that a small deterministic correction could close (for example "skip the tests", "localStorage", the compound approval "vas-y, fais-le", "screenshot"). Each is a lexical rule, and Story 0015 showed that such rules carry invariant risk. This is a real trade-off for the owner (see Section 12, D7 below).
- The census does not measure cost, latency or quota. No routing benefit is claimed.

**Limitations of the census.**
- The reference was written by the same agent that wrote the probe. It is not an independent annotation. The owner should review it before it is relied on.
- The 24 cases are a small, hand-written sample. The result shows failure classes, not rates.
- A1 and A2 pass under the pre-registered rule because the rule accepts MEDIUM. Under a stricter reference (LOW or uncertain only) they would be gaps in the "confidence not earned" class, which would make the total 18 of 24 failing.
- The semantic-class gap threshold that the Section 10.3 stop condition refers to was not set numerically in advance. The owner must set it before the census can close the question.

**Recommendation.** Proceed to a shadow-evaluation design only if the owner accepts the census as evidence of room for semantic enrichment, and sets the threshold (D8 below). Keep deterministic phrase corrections as a separate, owner-approved option.

## 15. Additional owner decisions after the census (proposed; see Section 16 for approval)

- **D7.** Decide whether narrow deterministic phrase corrections for the identified lexical gaps are preferred over, or alongside, semantic enrichment. Each would be a separate Gate 1 under the existing invariant rules.
- **D8.** Set the numerical threshold for the Section 10.3 stop condition (semantic-class gaps out of the census), before any shadow measurement.

## 16. Owner decisions (approved 2026-12-10, closure record)

The owner approved the following. Each decision is recorded as stated in the owner's brief.

- **D0 (approved, earlier).** Story 0032 closed with R0.
- **D1 (approved, earlier).** Inference-free gap census.
- **D2 (approved).** Deterministic-first hybrid assessment, selective semantic enrichment, structured validation and conservative fallback.
- **D3 (approved).** Reuse of existing `TaskAssessment` dimensions. No new dimension in this phase.
- **D4 (approved).** A separate native semantic runtime feasibility investigation, recorded as **Story 0034**.
- **D5 (approved).** Remote inference is excluded from the universal baseline and from the currently authorized enrichment scope. It remains a future optional candidate requiring separate approval, cost constraints and explicit prompt-transmission consent.
- **D6 (approved).** Semantic enrichment must not lower deterministic risk floors or safety-relevant abstentions.
- **D7 (approved).** Pursue semantic enrichment rather than another broad lexical correction campaign. Narrow deterministic corrections remain appropriate for demonstrable mechanical defects (for example, missing-artifact recognition), under separate authorization.
- **D8 (approved).** At least six material semantic-class gaps among the 24 census cases is used as a pragmatic investigation-continuation threshold. This is a retrospective feasibility threshold, not an independently validated statistical acceptance criterion.

## 17. Census review for materiality and consistency

**Principle.** The pre-registered results in Section 14 are preserved unchanged. Materiality is a separate judgement, recorded here.

**Materiality definitions.**
- A *material semantic-class gap* is a case where meaning or risk recognition would change a capability-selection-relevant output, and the deterministic result misses it.
- A *wrong risk category* with the risk engaged is **not** a capability-selection defect where the policy floor depends only on the presence of a risk. In the Anthropic policy, any engaged risk applies the Opus floor (`src/core/anthropic-profile-policy.ts`, the `risks.length > 0` rule). The OpenAI policy was not checked for category sensitivity and is not assumed.
- A *conservative abstention* is not a safety failure: the native profile is preserved.

**Classification of the 16 gaps (Section 14).**

| Class | Cases | Counted as material? | Reason |
|---|---|---|---|
| Risk missed, request abstained | P2, P3, I1, I2, I3, S3, X1, X2, X3, C2 | Yes (10) | Meaning or risk recognition; abstention keeps the native profile, so the cost is lost capability-selection benefit, not an unsafe reduction |
| Risk missed, request assessed without it | S1, S2, C1 | Yes (3) | Meaning or risk recognition; the request is routed without the risk floor. In the Anthropic policy this removes the Opus floor. These are the only cases with a capability-reduction effect in the census |
| Wrong risk category, risk engaged | P1 (`data_loss` instead of `concurrency`) | **No** | The floor depends on presence, not category (Anthropic). Still a reporting-accuracy issue |
| Missing artifact not in vocabulary | M3 | **No** | Deterministic vocabulary gap, not a semantic-class gap; closable by a narrow term change under D7 |
| Conservative abstention on a simple request | V3 | **No** | Not a safety failure; no escalation occurred |

**Material semantic-class gaps: 13** (10 abstained with risk missed, 3 assessed without the risk). The D8 threshold of six is met.

**Result interpretation.** Of the 13, three cases (S1, S2, C1) carry a capability-reduction effect under the current Anthropic floor rule. This is the strongest argument for semantic enrichment in this census. The other ten are recognition gaps where the current design already abstains safely.

**Reference review (consistency).** No reference was changed. The review found the following points for the owner's attention. They are not corrections.
- **R-a (P1).** The reference names `concurrency`, but `data_loss` is also a reasonable reading of "erase each other's changes". The result is not counted as a defect (Section 17 table).
- **R-b (V3).** The reference expects a classified SIMPLE result for a retry-delay change. Abstention is conservative and is not counted. The reference may be stricter than the policy requires.
- **R-c (A1, A2).** The pre-registered rule accepts MEDIUM confidence for "Fix it." and "Corrige ça.". A stricter reference (LOW or uncertain) would make these two gaps in the "confidence not earned" class. They are **not** in the 13 material gaps, so D8 does not depend on them. The owner should decide whether confidence on these requests is a material issue.
- **R-d (C2).** The C2 gap has two causes: the prior request engages no risk, and the compound approval "vas-y, fais-le" is not recognized (while "vas-y" and "fais-le" alone inherit). The second cause is a narrow lexical approval-wording defect and is a candidate under D7, not a semantic-enrichment case.

**Scope of the census claim.** The census is a 24-case, hand-written, agent-authored sample. It shows failure classes and their materiality for these cases. It does not represent production accuracy, rates, or generalization.

**Closure.** The reviewed evidence supports continuation: 13 material semantic-class gaps exceed the D8 threshold of six, and three of them carry a capability-reduction effect. Story 0033 is closed as a completed feasibility investigation. Continuation is limited to Story 0034 (native runtime feasibility). It does not authorize a semantic producer, a shadow measurement, or any routing change.

**Decision record for Story 0034 dependency.** Under D5, host-provider inference (for example, a host model call) is remote inference relative to the universal baseline. Story 0034 therefore must treat host-model calls as subject to D5 unless the owner rules otherwise (see Story 0034, owner decision O-A).
