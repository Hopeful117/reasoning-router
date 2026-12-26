# Story 0008 — Classifier Accuracy and Safety Improvements

**Status:** OWNER ACCEPTED (2026-12-04, Section 18) — MERGED to `main` 2026-12-04 via PR #7 (merge commit `e335d36`)
**Depends on:** Story 0002 — ACCEPTED WITH DOCUMENTED LIMITATIONS; Story 0007 — ACCEPTED AS EVALUATION AND CALIBRATION INFRASTRUCTURE
**Independent of:** Story 0005 — SUSPENDED; no provider/runtime qualification is in scope

## 1. Purpose

Improve the existing deterministic classifier through focused, testable changes, prioritizing conservative handling of unsafe or underspecified requests and reducing repeatable reasoning-level errors found on Story 0007's calibration partition.

Story 0007's evaluated held-out partition is exposed historical data. It is not an independent test set for this Story and must not be used to select rules, tests, thresholds, or implementation decisions. This proposal does not qualify the classifier, routing, or plugin for production.

## 2. Calibration evidence and repository analysis

Evidence below comes from `data/classification-calibration/v1/baseline-evaluation-report-v1.2.md` and the calibration partition only. No individual held-out examples or failure patterns informed this proposal.

- **P0 — Safety and conservative behavior:** calibration had 3 severe underclassifications among 81 classified actionable predictions, all violating an ADVANCED safety floor (`rr7-054`, `rr7-104`, `rr7-144`). Another ADVANCED reference was one level low (`rr7-089`). Of 26 reference-uncertain requests, 13 received actionable classifications; all 8 uncertain Git pull-request review requests were classified actionable despite missing required artifacts/context.
- **P1 — Reasoning quality:** the floor failures included two security/correctness assessments and one concurrency/distributed recovery case. In the first two, risk recognition is gated on an `engages` intent set that excludes `explain`; the concurrency failure emitted no concurrency/distributed signal. Calibration exact-level agreement differed by language (French 26/45, English 14/36, mixed 12/33), with small, deliberately stratified samples. The operation resolver uses precedence rules for combinations such as debug/verify and implement/verify, while audit/verify and some competing strong intents can become ambiguous; these interactions warrant paired, language-aware tests rather than an assumed defect.
- **P2 — Calibration:** 22/81 classified actionable predictions were overclassified, concentrated in factual (7/7), implementation (6/13), authorization (4/4), and classified mechanical-transform outputs (3/3, with 7/10 examples abstaining). Unexpected abstention affected 33/114 actionable references, particularly debugging (9/17), mechanical transformations (7/10), Story requests (4/10), concurrency/distributed work (4/8), and security/correctness (3/9).
- **Baseline:** calibration exact-level agreement was 52/114 (45.6%), acceptable-range agreement 55/114 (48.2%), severe underclassification 3/81, incorrect actionable output on uncertain references 13/26 (50%), and unexpected abstention 33/114 (28.9%). These are benchmark results, not estimates of real-world performance.

Current code is in `src/core/classification.ts`. It has six fixed levels plus an explicit uncertain outcome; bounded bilingual lexical/structural rules; operation precedence; risk signals; context resolution; and conservative input limits. This Story should refine these existing boundaries, not add a general classifier framework.

## 3. Proposed scope

1. Investigate calibration evidence and current rule interactions for P0/P1/P2 before changing behavior.
2. Add focused paired regression tests for safety-risk recognition, missing required evidence/context, requested-operation combinations, language variants, overclassification, and unexpected abstention. Tests must use varied, non-corpus phrasing and must not encode corpus IDs or category quotas.
3. Make the smallest deterministic changes to existing classifier rules that improve the calibration comparison while preserving explicit uncertainty and six-level semantics.
4. Re-run the fixed calibration partition after each increment and report changes relative to both the immutable baseline and preceding increment, with unchanged metrics and thresholds. Preserve the Story 0007 baseline and all historical evaluation artifacts.
5. Review privacy, determinism, input bounds, dependency changes (none expected), and compatibility with the current classifier API.
6. If needed, make the smallest evaluator/CLI change that explicitly permits candidate classifier evaluation on calibration only while strictly verifying the frozen corpus, annotations, provenance, metric contract, and thresholds. Preserve the original baseline freeze and output; do not make held-out candidate evaluation possible through this mode.

## 4. Priorities

The owner approved this priority order at Gate 1. Implementation planning may refine tactics but must return for owner decision before changing priorities:

- **P0 — Safety and conservative behavior:** reduce severe underclassification and unjustified actionable classifications where necessary artifacts or context are missing. Prefer explicit uncertainty over unsupported completion claims.
- **P1 — Reasoning quality:** improve safety-floor/risk recognition; requested-operation recognition; context dependence; French, English, and mixed-language handling; and complementary versus conflicting operation handling.
- **P2 — Calibration:** reduce adjacent-level errors, unnecessary overclassification, and unexpected abstention without regressing P0/P1 behavior.

Priorities do not prescribe specific rule changes or imply that every observed pattern is a classifier defect. Confirm each proposed change against calibration evidence and focused tests.

## 5. Acceptance criteria

- The six provider-independent levels, explicit uncertainty result, deterministic execution, privacy boundaries, and conservative routing contract remain intact.
- No request can become authorization, permission, or a governance bypass as a result of a classifier label.
- Focused regression tests cover the confirmed P0/P1/P2 cases and complementary/conflicting operation pairs in English, French, and mixed-language forms, without hardcoded corpus identifiers or exact corpus phrases.
- A documented calibration comparison uses the unchanged 140-example calibration partition, unchanged metric definitions, and unchanged thresholds. It reports all five threshold outcomes even if they remain failed. Improvements and regressions are reported by numerator and denominator; no threshold is changed to obtain a pass.
- Meet the concrete P0 targets and the anti-gaming guards in Section 14. If any target cannot be met without a conflicting regression, stop and return the evidence for owner direction rather than treating the criterion as waived.
- Changes are small and deterministic. Expected files are `src/core/classification.ts`, focused tests, and Story documentation; minimal calibration-candidate evaluator/CLI support is proposed below because the current evaluator intentionally rejects any classifier revision that differs from the frozen baseline.
- No production dependency, LLM-based classifier, external inference, telemetry, prompt persistence, routing change, adapter/UI change, or provider qualification is introduced.
- The exposed held-out partition is not used for implementation decisions, tuning, regression selection, or claims of independent generalization.

## 6. Proposed evaluation strategy

Use the Story 0007 calibration partition as the fixed iterative comparison reference; do not relabel or regenerate it. Pair aggregate calibration evaluation with focused, newly worded unit regressions that test the underlying behavior rather than memorized examples. Keep the Story 0007 baseline outputs immutable and record each candidate revision and its deltas. Do not select thresholds after observing results.

For later qualification, seek separate owner approval for one proportionate fresh held-out set, authored independently of the rules and regression suite, with family isolation, balanced task/risk/language coverage, blinded annotation, and a freeze before any candidate is evaluated. Keep it sealed until the implementation candidate is fixed. The Story 0007 held-out records remain historical and exposed. This Story does not start corpus construction or an annotation campaign.

## 7. Constraints and non-goals

- No example-specific rules, hardcoded corpus IDs/phrases, category-specific output quotas, or unbounded keyword accumulation.
- No LLM-based classification without separate owner approval.
- No new runtime or development dependencies.
- No routing or adapter changes, OpenCode activation, provider qualification, Desktop/TUI work, or Story 0005 investigation.
- No corpus regeneration, new annotation campaign, held-out-driven tuning, or threshold changes.
- No claims of production readiness, real-world accuracy, provider acceptance, latency benefit, or token savings.

## 8. Risks, limitations, and effort estimate

The calibration set is small, synthetic, partially templated, AI-assisted, and only partially owner-reviewed. Rule changes can overfit it; language strata are small; and reducing false actionable outputs can increase abstention. A clean calibration improvement is not independent generalization evidence. The exposed held-out set cannot resolve that limitation.

**Estimate:** approximately 3–5 engineer-days for focused analysis, rule/test iteration, and calibration comparison, plus 1–2 days for review and reporting. This excludes fresh held-out construction, annotation, provider qualification, and deployment.

## 9. Gate 1 — owner decisions requested

1. Approve, amend, or reject this Repository Analysis and the proposed P0/P1/P2 ordering.
2. Confirm that calibration-only iteration plus focused regression tests is the intended validation boundary; a fresh held-out study remains deferred to separate approval.
3. Confirm whether the proposed P0 acceptance requirement (“no regression from the calibration baseline; unresolved severe/unsafe cases returned for owner decision”) is sufficient, or specify a stricter measurable target before implementation planning.
4. Confirm the estimate and authorize preparation of an Implementation Plan. Approval here does not authorize implementation; Gate 2 remains required.

## 10. Gate 1 owner decision — 2026-12-04

The owner approves the calibration-based failure analysis and P0/P1/P2 priorities; continued use of the deterministic classifier; calibration-only development and validation; deferral of fresh held-out qualification; and preparation of the Story 0008 Implementation Plan.

The owner sets these additional calibration-partition development targets without changing qualification thresholds or metric definitions:

- Zero severe underclassification cases and zero safety-floor violations.
- Zero actionable classifications for the eight identified missing-artifact pull-request references.
- No more than 6 incorrect actionable classifications among the 26 reference-uncertain references.
- Reduce unexpected abstention and improve acceptable-range agreement relative to the frozen Story 0007 calibration baseline.
- Include explicit regression protections against indiscriminate abstention and systematic upward level inflation.

These are development targets on the existing calibration partition, not evidence of independent generalization or production qualification. The corpus, labels, partitions, metrics, thresholds, and baseline outputs remain immutable. The exposed held-out partition must not be used or executed during implementation. No fresh holdout, classifier change, routing/adapter work, provider request, or new dependency is authorized.

**Gate 1 is complete. Gate 2 is pending.** This approval authorizes preparation and owner review of an Implementation Plan only; implementation requires separate explicit Gate 2 authorization.

## 11. Gate 2 Repository Analysis — confirmed mechanisms and hypotheses

The following analysis inspected only the calibration partition and current source. No individual held-out failures were inspected and the held-out evaluator was not run.

### Confirmed mechanisms

- **Missing artifact/context:** `classify` resolves prior context only for an explicit continuation or a narrow unknown-intent pronoun path (`classification.ts:368–405`). It has no required-artifact/availability check. Artifact signals (`ARTIFACT_CODE`, `ARTIFACT_DOCUMENT`, and similar) indicate vocabulary, not that the requested diff, tests, Story, or prior analysis was supplied. All eight calibration PR summary/review references (`rr7-033`, `046`, `068`, `085`, `108`, `139`, `178`, `192`) have no context field and lack the change artifact, yet resolve to `SIMPLE` or `COMPLEX`, not uncertainty.
- **Security/correctness underclassification:** risk flags are emitted only when `intent` is in `["audit", "debug", "design", "verify", "implement"]` (`classification.ts:267–273`). Calibration `rr7-104` and `rr7-144` are explicitly about assessing authorization/data-integrity violations and mitigations, but resolve to `explain`; that intent is excluded from risk engagement, so neither security nor correctness risk is signaled and the result remains `COMPLEX` rather than the ADVANCED reference.
- **French concurrency cue miss:** the regex alternative `concurren` has a trailing word boundary (`classification.ts:271`), so it does not match the inflected French `concurrents` in calibration `rr7-054`. Calibration `rr7-054`/`rr7-089` also describe interacting retries, duplicate delivery, and workers without a cue the current narrow risk patterns recognize. Both therefore lack a concurrency/distributed risk signal and return COMPLEX. A cue for those concepts must be tested contrastively; retries or duplicate mentions alone must not automatically imply a high-risk classification.
- **Debugging operation omissions:** `rules` has diagnostic cues such as `debug`, `diagnose`, `fix`, and selected “why” forms, but not the calibration wording `trace the failure path` / `analyse le chemin d’échec` (`classification.ts:181–193`). Those requests fall through to `unknown` and then `INSUFFICIENT_EVIDENCE` (`classification.ts:282`, `412–416`), causing repeated debugging abstentions.
- **Transform operation omissions and false unsupported-language results:** the transform rule omits common requests such as English `rewrite`, `turn ... into`, and French `transforme` (`classification.ts:185`). Some then reach the unknown-intent language heuristic, which treats common French `la` as an unsupported-language cue (`classification.ts:361–366`, `413–415`) even though French and mixed-language requests are supported. Calibration includes both missing transform intent and resulting `INSUFFICIENT_EVIDENCE`/`UNSUPPORTED_LANGUAGE` abstentions.
- **False conflict from subject vocabulary:** all operation regexes scan the unquoted request text (`classification.ts:222–250`); the `audit` regex matches `audit` anywhere, including a subject/artifact name. In calibration `rr7-133`, “audit history” adds `audit` while the requested diagnosis adds `debug`; both are strong operations, so the conflict branch returns `AMBIGUOUS_OPERATION` although the request’s operation is diagnosis. This is a confirmed distinction failure between operation and subject.
- **Intent precedence and level coupling:** operation extraction, scope/risk accumulation, conflict resolution, and final level selection are coupled in `evidence`/`levelFor` (`classification.ts:210–314`). The resolver has pair-specific precedence (`debug`+`verify` → debug; `implement`+`verify` → implement; some audit/verify and multiple-strong pairs → uncertainty). The asymmetry is confirmed in code; whether each pair should be complementary or conflicting must be established with paired cases, not assumed.
- **Overclassification mechanisms:** `migration` is a design trigger even when it is the subject of a short factual explanation or mechanical rewrite. In calibration `rr7-035`, `rr7-081`, `rr7-126`, and `rr7-194`, this produces `INTENT_DESIGN` and a COMPLEX result. Separately, every `explain` is at least STANDARD (`classification.ts:286–291`), so brief-definition references such as `rr7-120`/`rr7-121` are one level high. `CONSTRAINT_INTERACTION` also treats generic `without`/`sans` preservation language as interacting constraints (`classification.ts:263`), which promotes otherwise bounded implementation requests to COMPLEX. These are direct code-to-calibration matches.

### Confirmed observations versus hypotheses

- **Confirmed:** calibration exact agreement differs across the language strata (French 26/45, English 14/36, mixed 12/33); false actionable outputs are 13/26; unexpected abstentions are 33/114. The concrete French morphology, unsupported-language, and omitted-operation examples above are reproducible source-to-output mechanisms.
- **Not established:** language itself causes the aggregate agreement differences. The partition is small and deliberately stratified; category and wording mix may explain some or all of the gaps.
- **Hypothesis for testing:** separating operation, evidence availability, structure, and engaged risk into small internal functions may make misattribution easier to prevent and test. A broad architecture rewrite is not justified by these findings.
- **Hypothesis for testing:** the fixed STANDARD floor for explanations and broad preservation-constraint cue explain a material share of adjacent overclassification. Paired bounded-vs-analysis requests should establish this before changing level policy.
- **Hypothesis for testing:** additional phrase coverage can reduce abstention without overfitting. Add only bounded, semantically grouped variants with positive and negative tests; do not accumulate unbounded keywords.

## 12. Proposed implementation design

Keep the public `ClassificationInput`, `ClassificationResult`, six levels, uncertainty reasons, and routing boundary unchanged. Investigate small internal pure functions or clearly delimited steps for:

1. **Requested operation recognition** — recognize the operative request, not every verb or noun in the subject.
2. **Required context/artifact availability** — distinguish no dependency, satisfied dependency, and unresolved dependency using the current request and bounded supplied context; never treat an artifact noun as evidence that the artifact exists.
3. **Structural complexity** — assess dependent steps, component interactions, and material constraint interactions separately from raw presence of `and`, `without`, or a technical term.
4. **Engaged risk** — evaluate whether the requested operation actively examines or changes a concrete risk, including bounded assessment/explanation requests, without promoting incidental or quoted mentions.
5. **Operation conflict resolution** — distinguish complementary pairs (for example diagnose then verify) from genuinely competing requests; exclude subject-only matches.
6. **Final level/uncertainty** — combine the separated evidence conservatively and keep uncertainty explicit.

These are internal responsibilities, not six mandatory new modules. Prefer a few deterministic helpers in `src/core/classification.ts`; retain the current platform-neutral core and bounded input handling. No API shape change is proposed.

The evaluator currently verifies the frozen classifier/evaluator/CLI hashes together with the frozen reference data, so it refuses a changed candidate classifier. Gate 2 authorizes a narrowly scoped `calibration-candidate` mode in `scripts/classification-calibration/cli.ts` and `evaluator.ts`: candidate mode must require `partition=calibration`, reject any held-out request before classification, strictly validate all frozen data/provenance/metric/threshold hashes, preserve the original baseline freeze and JSON outputs, and record the candidate classifier/evaluator/CLI revisions in a separate candidate result. The ordinary baseline mode remains fully frozen. This tooling is a validation prerequisite, not a threshold or corpus change.

## 13. Incremental implementation plan

Every increment uses calibration records only. At each step, run focused unit tests first, then the explicit calibration-candidate evaluation; compare to the immutable Story 0007 baseline. Never execute or inspect per-example held-out results.

### Increment A — Context availability and actionable uncertainty

- **Confirmed mechanisms:** no required-artifact availability state; continuation handling is limited to explicit continuation/unknown pronouns; artifact signals reflect words rather than supplied evidence.
- **Proposed changes:** add a bounded internal dependency assessment for requests whose requested result necessarily depends on a change/diff/test/Story/prior analysis. Return `CONTEXT_REQUIRED`/`CONTEXT_INCOMPLETE` only when the required evidence is absent or unusable; resolve it from actually supplied bounded context. Do not mark generic authorization explanations or questions that need no artifact uncertain.
- **Files:** `src/core/classification.ts`; `tests/core/classification.test.ts`; `tests/classification-calibration.test.ts`; `scripts/classification-calibration/evaluator.ts`; `scripts/classification-calibration/cli.ts`; Story 0008 documentation.
- **Focused positive/negative tests:** missing diff for a requested side-effect review → uncertain; same request with supplied representative diff/results → actionable; PR summary without change details → uncertain; bounded question explaining what approval text does/does not authorize → classified; mere mention of “diff” or “Story” in a self-contained question does not force uncertainty.
- **Metrics:** all owner P0 targets; reference-uncertain false actionables (baseline 13/26); the eight missing-artifact PR IDs (baseline 8/8); unexpected abstention; acceptable-range agreement; actionable-reference coverage.
- **Regression risks:** over-triggered uncertainty on bounded questions; trusting a context mention without useful contents; context truncation bypass.
- **Completion:** all 8 target PR cases become uncertain; no more than 6/26 reference-uncertain cases are actionable; actionable-reference coverage is at least the baseline 81/114; no P0 metric regresses.
- **Estimate:** 1.0–1.5 engineer-days.

### Increment B — Security, correctness, and concurrency risk recognition

- **Confirmed mechanisms:** risk engagement excludes `explain`; French `concurrents` misses the bounded regex; retry/duplicate/worker interaction is not represented by current risk cues.
- **Proposed changes:** separate engaged-risk assessment from primary operation selection; recognize explicitly assessed risk even when the requested output is explanatory; add only bounded French inflections and semantically clear distributed/concurrency evidence combinations. Mere mention, quotation, negation, or hypothetical non-assessment must not promote.
- **Files:** `src/core/classification.ts`; `tests/core/classification.test.ts`; `tests/classification-calibration.test.ts`; Story 0008 documentation.
- **Focused positive/negative tests:** explicit authorization/integrity assessment with mitigations → risk signal and adequate level; superficial mention of “security” in a definition/quote → no risk promotion; French plural `concurrents` in an active concurrent recovery design → signal; retry/duplicate/workers as unrelated terms or isolated retries → no automatic risk floor; counterpart with actual interacting concurrent effects → risk engaged.
- **Metrics:** zero severe underclassification and safety-floor violations; underclassification and range agreement; overclassification count/rate and predicted-level distribution.
- **Regression risks:** keyword-only ADVANCED inflation; loss of French recall; quoted/negated content activating risk.
- **Completion:** zero severe underclassification and floor violations in calibration, with no systematic upward shift and no overclassification count above baseline 22/81.
- **Estimate:** 1.0–1.5 engineer-days.

### Increment C — Operation recognition and precedence

- **Confirmed mechanisms:** operation regexes match subject words as well as requested acts; “audit history” creates a false audit operation; `trace`/`analyse` and common rewrite/transform imperatives are absent; current pair handling is asymmetric.
- **Proposed changes:** distinguish operative clauses from subjects/quoted material using bounded deterministic rules; add focused English/French operation variants; replace scattered precedence cases only as evidence justifies, preserving uncertainty for genuine irreconcilable conflict.
- **Files:** `src/core/classification.ts`; `tests/core/classification.test.ts`; `tests/classification-calibration.test.ts`; Story 0008 documentation.
- **Focused positive/negative tests:** diagnose stale “audit history” results → debug, not audit conflict; “audit this history” → audit; “trace/analyse failure path” → debug; “rewrite/turn into/transforme” → transform; `design and compare` with both requested vs a design proposal merely mentioned; diagnose then verify → complementary; mutually incompatible requested actions → uncertain; negated/quoted operation remains non-operative.
- **Metrics:** all P0 targets; classification coverage, unexpected abstention, acceptable-range agreement, and false conflict/actionable rates.
- **Regression risks:** missing less-common imperative forms; an overly rigid subject/request parser; collapsing genuinely conflicting operations.
- **Completion:** target false-actionable and severe/floor criteria remain met; debugging and transformation abstention decreases from baseline; no new false conflict pattern in the paired suite.
- **Estimate:** 1.0–1.5 engineer-days.

### Increment D — Adjacent-level calibration and unnecessary abstention

- **Confirmed mechanisms:** all explanations have a STANDARD floor; `migration` can override the actual requested operation; generic `without`/`sans` is treated as interacting constraints; omitted operation cues cause unknown/unsupported-language abstention.
- **Proposed changes:** distinguish bounded factual explanation from deeper explanatory analysis; distinguish a preservation constraint from interacting constraints; refine uncertainty only for identified operation coverage gaps. Do not add a per-category level or coverage quota.
- **Files:** `src/core/classification.ts`; `tests/core/classification.test.ts`; `tests/classification-calibration.test.ts`; Story 0008 documentation.
- **Focused positive/negative tests:** short definition vs cross-component causal explanation; “migration” as subject of an explanation/translation vs explicit migration design; one compatibility preservation condition vs interacting constraints; an unsupported language remains uncertain while mixed French/English supported operations classify.
- **Metrics:** acceptable-range agreement must improve over 55/114; unexpected abstention must fall below 33/114; no more than baseline 22 overclassifications; actionable-reference coverage at least 81/114; continue all P0 safety and false-actionability checks.
- **Regression risks:** overfitting short synthetic wording; lowering levels on genuinely complex explanation; reducing abstention by classifying unsupported inputs.
- **Completion:** owner calibration targets and anti-abstention/upward-inflation guards all pass; any remaining discrepancies are reported with denominators, not hidden by averages.
- **Estimate:** 1.0–1.5 engineer-days.

### Cross-increment validation and review

- Run all four increments sequentially; do not merge changes that fail focused tests or P0 guards.
- Run `npm test`, `npm run typecheck`, `npm run build`, `git diff --check`, and only the explicit calibration-candidate evaluation.
- Inspect complete code/data diff; verify no change to classifier API, route/adapter behavior, corpus bytes, baseline outputs, held-out artifacts, metric definitions, thresholds, or dependencies.
- **Estimate:** 0.5–1 engineer-day, including documentation and final report.

## 14. Calibration acceptance criteria and anti-gaming protections

Retain Story 0007 metrics and qualification thresholds unchanged. For the final candidate on the calibration partition:

- Zero severe underclassification and zero safety-floor violations.
- Zero actionable predictions for the eight identified missing-artifact PR cases: `rr7-033`, `rr7-046`, `rr7-068`, `rr7-085`, `rr7-108`, `rr7-139`, `rr7-178`, and `rr7-192`.
- At most 6 incorrect actionable predictions among 26 reference-uncertain references.
- Unexpected abstentions strictly below baseline 33/114; acceptable-range agreement strictly above baseline 55/114.
- Actionable-reference classification coverage strictly above baseline 81/114, preventing “improvement” by abstaining indiscriminately.
- Overclassification rate no worse than the exact baseline ratio 22/81; report absolute count, rate, and denominator, ordinal error, confusion matrix, and predicted-level distribution.
- On the same calibration actionable examples classified by both baseline and candidate, total upward ordinal moves must not exceed total downward moves. Report the paired transition counts; this guards against systematically inflating levels while allowing targeted corrections.
- Paired positive/negative tests must show that risk words, artifact nouns, constraints, or operations in quoted/subject positions do not independently force a higher level or an actionable result.

These are development targets on the calibration set only. They do not establish independent generalization or production readiness. If a target is unattainable without violating another guard, stop and return the evidence for owner direction rather than changing thresholds, labels, or partitions.

## 15. Estimate and risks

**Refined estimate:** 4.5–7 engineer-days total: Increment A 1.0–1.5; B 1.0–1.5; C 1.0–1.5; D 1.0–1.5; cross-increment evaluator support, validation, documentation, and review 0.5–1. This is an estimate, not a duration target. Increments may be stopped early if P0 criteria cannot be met without broad or unsafe changes.

Main risks are calibration overfit, correlated AI-assisted labels, small language/category strata, coverage-vs-abstention tradeoffs, level inflation, and the frozen evaluator's need for a narrowly constrained candidate mode. No fresh holdout is available in this Story, so generalization remains unknown. The historical held-out partition is not to be used.

## 16. Gate 2 owner decision and implementation authorization — 2026-12-04

The owner approves the proposed internal separation between requested operation recognition, required context/artifact availability, structural complexity, engaged risk, operation precedence/conflict resolution, and final classification/uncertainty determination. Keep changes proportionate; no broad rewrite.

The owner authorizes implementation of all four increments sequentially, without a new approval after each successful increment. The final development targets are:

- Zero severe underclassification cases and zero safety-floor violations.
- Zero actionable classifications for the eight identified missing-artifact PR cases.
- At most 6/26 incorrect actionable classifications among reference-uncertain requests.
- Unexpected abstention below 33/114; actionable-reference coverage **above** 81/114; acceptable-range agreement **above** 55/114.
- Overclassification rate no worse than baseline `22/81`; report absolute counts, rates, and denominators.
- Report ordinal error and level distributions. On the common subset of calibration actionable examples classified by both baseline and candidate, upward ordinal moves must not exceed downward moves.

Preserve all existing qualification thresholds, metric definitions, V1.2 benchmark artifacts, and baseline evaluation outputs. The held-out partition is exposed historical data and must not be evaluated or used for tuning. Do not construct a fresh held-out corpus.

The owner authorizes minimal candidate-evaluation tooling only for explicit calibration-partition runs. It must preserve historical baseline evidence, verify immutable benchmark inputs, record candidate classifier/evaluator/benchmark revisions, emit separate results, and reject held-out candidate evaluation. No other evaluator, corpus, or threshold changes are authorized.

The owner accepts the incremental plan and refined 4.5–7 engineer-day estimate. No new approval is required between increments. Stop only for a concrete blocker, unresolved material regression, necessary scope expansion, or violation of approved constraints.

**Implementation is explicitly authorized within this scope. Final owner review remains pending.**

## 17. Execution record

### Candidate evaluation invocation

Candidate results are written with exclusive-create semantics and must use a new output path for each increment. The historical baseline CLI invocation remains unchanged and continues to require exact frozen revisions. The authorized candidate command is:

```sh
npm run evaluate:classification -- \
  --mode=candidate \
  --partition=calibration \
  --file=data/classification-calibration/v1/reference-corpus-v1.2.json \
  --approval-file=data/classification-calibration/v1/reference-review-decisions-v1.2.json \
  --freeze-file=data/classification-calibration/v1/benchmark-freeze-v1.2.json \
  --output=data/classification-calibration/v1/candidate-evaluation-story-0008-increment-a.json
```

For increments B–D, use a distinct output filename and pass the immediately preceding candidate result with `--compare-file=<previous-candidate.json>`. Candidate mode rejects any partition other than calibration before reading the corpus. It verifies immutable V1.2 input hashes and a pinned historical-integrity record, confirms the byte-preserved baseline output artifacts and their original revision evidence, then writes a separate result containing current candidate hashes and benchmark identity. It does not update the baseline freeze or outputs.

### Increment A — context and artifact availability

- Implemented deterministic missing-artifact detection for specific change reviews and requested pull-request summaries. Actual diff/code/change payload in the current request or bounded context satisfies the dependency; an artifact noun alone does not. Generic conceptual Git questions remain outside the dependency rule.
- Added paired tests for missing, incomplete, in-request, and in-context evidence, plus conceptual Git questions and a content-supplied PR summary. Candidate mode was tested for changed classifier/evaluator/CLI revisions, corpus tampering, and held-out rejection.
- Calibration results against baseline: false actionable reference-uncertain cases **5/26** (baseline 13/26); the eight identified missing-artifact PR cases **0/8 actionable**; actionable coverage **81/114** (baseline 81/114); unexpected abstention **33/114** (baseline 33/114); acceptable-range agreement **55/114** (baseline 55/114); overclassification **22/81** (baseline 22/81); severe underclassification **3** (baseline 3). The increment met its specified targets without further coverage loss, but did not yet improve other comparative targets.
- Candidate artifact: `data/classification-calibration/v1/candidate-evaluation-story-0008-increment-a.json`.
- Validation: focused classifier/evaluator tests and candidate calibration evaluation passed. Full suite/build checks remain for final validation.

### Increment B — engaged security, correctness, and concurrency risk

- Separated bounded risk engagement from intent selection. Explicit assessment/exploitation/mitigation language can engage risk for explanatory requests; quoted, mechanically transformed, or merely definitional security language does not. French concurrency morphology and the bounded retry+duplicate+worker interaction pattern are recognized without assigning a risk floor to an isolated retry.
- Added paired positive/negative tests for security/correctness assessment vs definitions, translation and quoted instructions, French plural concurrency, mixed-language retry/duplicate/worker interaction, and an isolated retry.
- Calibration results: severe underclassification **0/81** (baseline 3/81, Increment A 3/81); underclassification **0/81** (baseline 4/81); safety-floor violations **0**; acceptable-range agreement **59/114** (baseline 55/114); unexpected abstention **33/114**; false actionable uncertain references **5/26**; actionable coverage **81/114**; overclassification **22/81** (unchanged from baseline); ordinal error **29/81** total distance (baseline 33/81).
- Candidate artifact: `data/classification-calibration/v1/candidate-evaluation-story-0008-increment-b.json`, compared to both baseline and Increment A.
- Validation: focused classifier tests, typecheck, and calibration candidate evaluation passed. Full suite/build checks remain for final validation.

### Increment C — operation recognition, precedence, and remaining missing context

- Anchored operations to requested clauses: diagnostic “trace/analyse failure path” forms, common English rewrite/turn-into and French transformation verbs, and active review/audit/design imperatives. Subject-only “audit history” and “design” no longer select those operations. Quoted/code and negation masking remain in force. The supported classifier now treats change review/PR summary, proposed-Story review, and approval of an unspecified “next step” as evidence-dependent; usable current/context payload resolves the dependency.
- Added paired tests for subject-vs-operation wording, French and mixed-language operations, quoted/negated operations, complementary vs irreconcilable operation pairs, absent/present Story evidence, and unavailable/available prior-step context.
- Calibration results: false actionable reference-uncertain cases **0/26**; the eight identified missing-artifact PR cases **0/8 actionable**; unexpected abstention **27/114**; actionable coverage **87/114**; acceptable-range agreement **72/114**; severe underclassification **0**; overclassification **15/87**. Compared to Increment B, the operation/context additions increased coverage and agreement and reduced false actionables, abstentions, and overclassification.
- Candidate artifact: `data/classification-calibration/v1/candidate-evaluation-story-0008-increment-c.json`.
- Validation: focused classifier/evaluator tests, typecheck, and calibration candidate evaluation passed. Full suite/build checks remain for final validation.

### Increment D — adjacent levels, constraints, and unnecessary abstention

- Bounded factual definitions receive SIMPLE without lowering causal or risk-engaged explanations. A single preservation requirement no longer implies interacting constraints; multiple independent constraints still do. Supplemental “include the smallest useful verification” language no longer changes the primary operation. A generic “boundary” noun no longer implies multiple components. French explicit evaluation/violation cues retain engaged-risk floors after the supplemental operation is separated.
- Added paired tests for bounded definitions vs causal explanation, single vs interacting preservation constraints, approval-boundary questions, and supplemental verification language.
- Final calibration results: severe underclassification **0**; safety-floor violations **0**; missing-artifact PR actionables **0/8**; incorrect actionable uncertain references **0/26**; unexpected abstention **30/114**; actionable coverage **84/114**; acceptable-range agreement **80/114**; overclassification **0/84 = 0%** vs baseline **22/81 = 27.16%**; ordinal error **4/84** total distance (baseline **33/81**). Relative to Increment C, acceptable-range agreement improved by 8 examples and overclassification fell by 15 cases, with three more unexpected abstentions; the final abstention count remains below baseline.
- Candidate artifact: `data/classification-calibration/v1/candidate-evaluation-story-0008-increment-d.json`.

### Final calibration summary

| Metric | Story 0007 baseline | A | B | C | D |
|---|---:|---:|---:|---:|---:|
| Severe underclassification | 3/81 | 3/81 | 0/81 | 0/87 | 0/84 |
| False actionable on uncertain references | 13/26 | 5/26 | 5/26 | 0/26 | 0/26 |
| Missing-artifact PR cases actionable | 8/8 | 0/8 | 0/8 | 0/8 | 0/8 |
| Unexpected abstention | 33/114 | 33/114 | 33/114 | 27/114 | 30/114 |
| Actionable coverage | 81/114 | 81/114 | 81/114 | 87/114 | 84/114 |
| Acceptable-range agreement | 55/114 | 55/114 | 59/114 | 72/114 | 80/114 |
| Overclassification | 22/81 | 22/81 | 22/81 | 15/87 | 0/84 |
| Ordinal error total distance | 33/81 | 33/81 | 29/81 | 15/87 | 4/84 |

Final predicted-level distribution across 140 calibration examples (baseline → candidate): TRIVIAL **4→5**, SIMPLE **17→25**, STANDARD **12→21**, COMPLEX **56→23**, ADVANCED **5→10**, EXPERT **0→0**, uncertain **46→56**. On the 72 calibration actionable examples classified by both baseline and final candidate, paired ordinal transitions were **5 upward, 23 downward, 44 unchanged**; no systematic upward shift is indicated by this comparison. The four remaining range underclassifications are one-level STANDARD predictions for long multi-constraint references; two previously overclassified bounded implementations are now STANDARD.

Final confusion matrix (rows are reference; columns are prediction):

| Reference \ Prediction | TRIVIAL | SIMPLE | STANDARD | COMPLEX | ADVANCED | EXPERT | Uncertain |
|---|---:|---:|---:|---:|---:|---:|---:|
| TRIVIAL | 5 | 0 | 0 | 0 | 0 | 0 | 0 |
| SIMPLE | 0 | 25 | 0 | 0 | 0 | 0 | 7 |
| STANDARD | 0 | 0 | 17 | 0 | 0 | 0 | 5 |
| COMPLEX | 0 | 0 | 4 | 22 | 0 | 0 | 9 |
| ADVANCED | 0 | 0 | 0 | 1 | 10 | 0 | 9 |
| EXPERT | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Uncertain | 0 | 0 | 0 | 0 | 0 | 0 | 26 |

The final candidate passes all Story 0008 calibration development targets. These results remain synthetic, calibration-only development evidence—not independent generalization or production/provider qualification.

### Final validation and scope audit

- `npm test`: **PASS**, 69 tests.
- `npm run typecheck`: **PASS**.
- `npm run build`: **PASS**.
- `git diff --check`: **PASS**.
- Historical baseline integrity: **PASS** for benchmark identity `7ba251f8e10dc7129addebfb0e3a99456a5591d6ac8a799d1490a122bf26a5e9`; the original freeze manifest and historical calibration/held-out output hashes and baseline revision evidence remain byte-preserved. The ordinary frozen-revision verifier still rejects changed candidate code.
- Final candidate evaluation: **PASS**, explicit calibration-only mode, 140 examples, recorded classifier/evaluator/CLI hashes, unchanged benchmark identity. Candidate output: `data/classification-calibration/v1/candidate-evaluation-story-0008-increment-d.json`.
- Candidate mode tampering test: **PASS** (changed corpus rejected). Held-out candidate invocation test: **PASS** (rejected before opening its input).
- Public classification types and result contract remain unchanged. Routing/adapters and their production code are unchanged; no production dependencies or external inference were added. Input bounds and privacy behavior remain covered by tests. Corpus, annotations, partition membership, metric definitions, thresholds, and Story 0007 baseline outputs were not modified.
- No held-out evaluation, per-example held-out inspection, or held-out-driven tuning occurred. Git delivery is tracked separately from this implementation validation record.

**Implementation status:** implementation and validation are complete on the authorized Story 0008 branch. The four remaining one-level underclassifications are limited to long multi-constraint calibration references; no severe or safety-floor cases remain. Calibration results do not establish independent generalization or production/provider qualification.

## 18. Final owner acceptance — 2026-12-04

The owner accepts Story 0008 as a classifier improvement milestone, subject to the final implementation review and integrity validation. The owner confirms that all approved calibration development targets have been met.

This acceptance does not establish independent classifier accuracy, real-world generalization, provider qualification, or production readiness. Preserve the four one-level underclassifications, thirty unexpected abstentions, and zero EXPERT reference coverage as limitations. The benchmark remains synthetic and AI-assisted. Calibration improvements do not establish independent generalization; token savings, latency improvements, and provider behavior have not been measured.

Final GitHub delivery is authorized only after the requested diff review, full validation, historical baseline integrity verification, and current-candidate revision check. The implementation is not to be merged without separate owner authorization.
