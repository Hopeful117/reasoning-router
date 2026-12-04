# Story 0007 — Classification Calibration and Real Usage

**Status:** ACCEPTED — EVALUATION AND CALIBRATION INFRASTRUCTURE MILESTONE; CLASSIFIER AND PLUGIN NOT QUALIFIED FOR PRODUCTION
**Depends on:** Story 0002 — ACCEPTED WITH DOCUMENTED LIMITATIONS; Story 0003 — ACCEPTED WITH DOCUMENTED LIMITATIONS; Story 0006 — ACCEPTED WITH DOCUMENTED LIMITATIONS
**Independent of:** Story 0005 — SUSPENDED; this Story does not resume or depend on its investigation

## 1. Current baseline

At Story preparation, the repository baseline was `main` at commit `3e0f7c66393faaa9084e1955dbabf6ab36804cbf`. Current implementation work is on `story/0007-classification-calibration-and-real-usage`; see the implementation checkpoint below. Stories 0001–0004 and 0006 are accepted with their recorded limitations. Story 0005 remains suspended because provider/runtime qualification is blocked; do not resume its investigation as part of this Story.

The current classifier is the pure TypeScript function `classify` in `src/core/classification.ts`. It deterministically returns one of six provider-independent ordinal levels—`TRIVIAL`, `SIMPLE`, `STANDARD`, `COMPLEX`, `ADVANCED`, `EXPERT`—or a discriminated `uncertain` result with no level. It uses finite bilingual lexical and structural rules, bounded context, risk floors, quote/code masking, negation handling, and conservative uncertainty. It performs no inference, network access, persistence, or provider-specific mapping.

`src/core/routing-policy.ts` remains separate. It maps the six classified levels to supported efforts only for its exact declared route and otherwise preserves. `uncertain` is not mapped to an ordinal level. This Story evaluates classifier quality independently of effort mapping, OpenCode identity correlation, AUTO/MANUAL behavior, and native UI.

Story 0002 previously proposed a later calibration corpus of roughly 60–100 examples. The approximately 200-example corpus below is a revised proposal requested for this preparation, not an amendment to Story 0002.

Baseline validation on this synchronized commit:

- `npm test`: **PASS**, 51 tests.
- `npm run typecheck`: **PASS**.
- `npm run build`: **PASS** (`tsc --noEmit`).
- `git diff --check`: **PASS**.

No separate calibration corpus was run during this preparation. These are repository baseline results, not accuracy or quality measurements.

## 2. Problem statement

Story 0002 deliberately established a compact deterministic heuristic and explicitly left its confidence labels uncalibrated. Existing tests establish deterministic behavior on selected examples and regression cases; they do not establish how well the classifier handles the distribution of everyday coding-agent requests, how often it abstains, or how costly its under- and over-classifications are.

The project lacks an owner-reviewed, privacy-cleared AI-assisted engineering reference set, a held-out partition, an agreed label policy for borderline requests, and a repeatable aggregate evaluation protocol. This reference method does not establish independent validation or ground truth.

## 3. Product objective

Evaluate whether the existing classifier selects a reasonable level for representative daily AI coding-agent requests while:

1. avoiding unnecessary high reasoning levels for bounded, mechanical, or routine work; and
2. avoiding unsafe underestimation of requests whose requested operation engages security, data loss, correctness, concurrency, or distributed-system risk.

Keep uncertain outcomes explicit when the request lacks enough evidence for a safe level. The goal is a reviewable evaluation method and, only after approval, evidence-led improvements to the deterministic classifier.

Do not claim measured token savings, latency improvement, provider/model-quality improvement, calibrated probabilities, or production performance from this Story unless those quantities are separately and appropriately measured. Classification-level agreement is not provider behavior or end-user outcome evidence.

## 4. Existing classifier assessment

### Source-observed design and coverage limitations

The following are observations from `src/core/classification.ts`, `tests/core/classification.test.ts`, and `src/core/routing-policy.ts`. They are hypotheses about coverage or rule sensitivity, **not claims that a particular input was misclassified**:

- **French, English, and mixed-language coverage:** the classifier uses finite regular expressions, accent normalization, and selected French/English cues rather than a language detector or broad linguistic analysis. Existing tests contain representative French, English, and a small number of mixed-language examples. Paraphrases, inflection, regional variants, code-switching, and vocabulary not represented by rules may become uncertain or select an unintended rule.
- **Acknowledgement versus actionable instruction:** greeting and acknowledgement patterns are rule-priority-sensitive; the acknowledgement expressions are start-anchored but permit arbitrary trailing text, and acknowledgement is an early decision branch. This is a source-visible potential collision for acknowledgements followed by actionable clauses. Continuation/approval cues are a separate finite set. The implementation and tests cover selected approval/continuation cases, not the breadth of acknowledgements that either stand alone or authorize a pending action. This potential collision was not executed as a new probe in this preparation. Context-dependent approval must not be assigned a level based only on acknowledgement language.
- **Context-dependent approvals and follow-ups:** the classifier recognizes a bounded set of reference/continuation phrases and consults a limited recent context window, primarily the nearest prior user task. Assistant text can be recognized as context but is not user authorization. The current tests cover selected phrases and missing/incomplete context; they do not exhaust references, approvals, corrections, multi-task histories, or mixed-language references.
- **Multiple requested operations:** a finite rule table selects and reconciles recognized operations, with special handling for selected complementary and ambiguous pairs. This creates a source-visible boundary for untested operation combinations, ordering, conjunctions, and multiple independent requests. The existing suite includes selected combinations, not a systematic pairwise or multi-operation matrix.
- **Technical vocabulary versus actual task complexity:** artifact and risk signals are intentionally gated by operation; vocabulary alone and request length alone are not intended to raise a level. Existing tests cover selected lexical counterexamples and a length-pair case. Coverage is not exhaustive for technical nouns, domain names, copied stack traces, incidental security terms, or long prompts containing mixed instructions.
- **Engineering Story and implementation prompts:** there is no Story-specific parser or explicit decomposition of scope, acceptance criteria, constraints, non-goals, gates, and authorization. Such prompts are processed by general operation/scope/risk cues. Their diverse structure and the distinction between *writing/reviewing a proposal* and *authorizing implementation* need explicit annotation rules and evaluation cases.
- **Gate approvals and authorization:** generic approval and continuation patterns can interact with prior context. The source does not establish a general policy for every approval, rejection, conditional authorization, or scope change. Evaluation must distinguish approval wording from a request to perform work and must not infer authority from text alone.
- **Git and pull-request operations:** lexical operation cues do not model Git side-effect severity, authorization, or repository state as a dedicated domain. Evaluation should annotate requested task and action class, while the classifier remains separate from execution permissions and governance.
- **Long technical prompts:** the implementation enforces strict UTF-8/UTF-16 input bounds and does not classify an over-limit prefix. Within bounds, it uses finite pattern scans; length is not meant to imply complexity. Long prompts can contain many independent or quoted tasks, changing instructions, and constraints that are difficult for a compact rule system to resolve.
- **Quotes, code, and adversarial lexical cases:** quote/code/block-quote masking and malformed-boundary conflict signals are implemented with a bounded scanner and have focused tests. Its behavior depends on supported delimiters and syntax; nested, unmatched, mixed, escaped, or adversarial boundary patterns need broader testing. Embedded imperative text must remain data unless the unquoted request explicitly asks to act on it.
- **Negation:** clause-local negation uses a finite list of negation markers and negatable operations with bounded spans. The tests cover selected French contractions, English negation, and a conflicting double-negation example. Scope, coordination, exceptions, distant negation, and mixed-language constructions remain coverage risks.
- **Security, concurrency, and correctness:** selected risk terms create engaged-risk floors only when paired with recognized operations. The rule vocabulary is finite and detects explicit terms; euphemisms, implicit consequences, domain-specific correctness risks, and false-positive risk words require independent evaluation. Severe underclassification should be treated as a distinct safety metric.
- **Confidence and uncertainty:** `HIGH`/`MEDIUM` are deterministic evidence-clarity labels, not probabilities. They have not been statistically calibrated. The suite verifies the output contract, selected uncertainty reasons, and that classified results do not carry `LOW`; it does not establish that confidence predicts correctness or that abstention frequency is appropriate.
- **Routing separation:** `src/core/routing-policy.ts` maps only a classified level and preserves on uncertainty or unsupported route/capability. This Story must not change the six-level mapping or interpret `uncertain` as a low level. No conclusion about provider serialization or acceptance follows from classifier evaluation.

### Evidence classification

- **Source-observed:** finite lexical rules, deterministic decision precedence, confidence/uncertainty contract, supported-language assumptions, input/context bounds, and current routing separation described above.
- **Existing deterministic test evidence:** the selected fixtures and assertions in `tests/core/classification.test.ts`, plus full-suite baseline results above.
- **Not established:** empirical classification accuracy, practical task-distribution representativeness, actual frequency or severity of errors, user preference, calibrated confidence, token savings, latency, provider acceptance, or model-quality outcomes.
- **No newly executed failures:** this preparation did not run a new probe corpus or claim specific misclassification examples. Any later observed failure must cite its exact synthetic/approved example, classifier result, owner-reviewed reference label, and evaluation revision.

## 5. Proposed calibration dataset methodology

### Initial corpus and composition

Propose an initial challenge corpus of **approximately 200 examples**. This is a deliberately constructed evaluation set, not a statistically representative sample of production traffic and not a prevalence estimate. Categories are primary coverage buckets; each example may additionally carry multiple tags.

| Primary coverage bucket | Target examples |
|---|---:|
| Greetings and acknowledgements, including pending-work approval distinctions | 10 |
| Simple factual questions | 12 |
| Mechanical transformations and extraction | 14 |
| Local implementation tasks | 16 |
| Debugging and regression fixes | 20 |
| Architecture and design trade-offs | 14 |
| Security, data-loss, and correctness reviews | 18 |
| Concurrency and distributed systems | 14 |
| Engineering Stories and implementation-planning prompts | 16 |
| Gate approvals, scope changes, and implementation authorization | 12 |
| Git and pull-request operations | 12 |
| Long technical prompts and multi-constraint instructions | 14 |
| Ambiguous and context-dependent requests | 16 |
| Adversarial lexical, quotation, code, and negation cases | 12 |
| **Total** | **200** |

Language targets across the corpus: **70 English, 70 French, and 60 mixed-language** requests. These are design targets, not claims about real-world language prevalence. Cross-tag examples so important task categories occur in more than one language. Include short/high-complexity and long/mechanical pairs, lexical counterexamples sharing a technical subject, and paired examples where changing only the requested operation changes the expected label.

Historical V1.1 label-balance proposal only (superseded; not applied): approximately 20 `TRIVIAL`, 25 `SIMPLE`, 35 `STANDARD`, 35 `COMPLEX`, 25 `ADVANCED`, 15 `EXPERT`, and 45 `uncertain` cases. V1.2 labels are individually reasoned without category quotas or a target distribution. Report overall and category/language-stratified results because this challenge corpus is intentionally not naturally distributed.

### Example schema

The initial V1.1 double-annotation schema below is historical and superseded by `reference-schema-v1.2.json`. The current record retains stable request/partition metadata and one reference annotation with truthful provenance and owner-review status. It contains no adjudication field or second-pass requirement.

```text
schemaVersion: string
exampleId: stable opaque ID
requestText: synthetic or explicitly owner-approved sanitized request text
language: "en" | "fr" | "mixed"
taskCategory: one primary category from the table
tags: readonly string[]
expected:
  status: "classified" | "uncertain"
  level: ReasoningLevel | absent
  acceptableLevels: readonly ReasoningLevel[] | absent
  uncertaintyReasons: readonly UncertaintyReason[] | absent
annotationRationale: concise annotation explanation
partition: "calibration" | "held-out"
familyId: group for paired/templated/near-duplicate leakage control
review:
  annotatorCount: integer
  adjudicated: boolean
```

`level` is required only when `status` is `classified`; `acceptableLevels` expresses a pre-agreed range/set for genuinely borderline but actionable examples; `uncertaintyReasons` is required for expected uncertainty and must not be replaced with a level. Rationales should explain requested operation, scope, engaged risk, relevant context, and why adjacent levels are acceptable or rejected. Do not store private conversation metadata, user/session IDs, secrets, repository paths, or provenance that could identify an owner.

The old example shape and label-balance target above are retained as proposal history only; they do not prescribe V1.2 labels or quotas. V1.1 guide/schema and annotation comparison artifacts are preserved as historical, non-authoritative records. The current schema is `data/classification-calibration/v1/reference-schema-v1.2.json`.

**Gate 1 owner decision:** Approved by the owner in conversation on 2026-12-04. Approval covers the proposed methodology and requirements in this Story.

**Gate 2 owner decision (historical scope, later amended):** Approved by the owner on 2026-12-04. The approved scope originally included independent annotation/adjudication, deterministic offline evaluator, metric tests, and baseline evaluation. Production classifier changes were expressly excluded. Later owner amendments below replace the double-annotation/adjudication method and prohibit classifier evaluation for this increment.

**Annotation methodology amendment (superseded):** Approved by the owner on 2026-12-04. It replaced two independent human annotations with two AI-assisted passes and adjudication. This was subsequently withdrawn by the reference-benchmark amendment below; retain this decision as history, not current process.

**Reference-benchmark methodology amendment:** Approved by the owner on 2026-12-04 after review of the prior annotation-quality findings. Mandatory second annotation of every example and adjudication of the existing 114-item queue are withdrawn. The owner acknowledged that the existing first pass does not meet the approved item-level methodology and that the second pass has rationale/provenance limitations. Preserve both passes and their comparison as historical, non-authoritative evidence. Create a new, item-by-item AI-assisted engineering reference annotation for all 200 requests, using only the frozen guide and blinded request content while annotating; no category quotas, label arrays, keyword matching, reusable rationale templates, prior labels, or classifier predictions. Add a risk-based targeted review queue; no human review/approval is implied. The benchmark is not independently validated ground truth. No classifier execution/evaluation or threshold changes are authorized.

**Continuation authorization (historical and superseded where inconsistent):** The owner authorized continuation of the then-existing scope after the previous incomplete increment. The later reference-benchmark amendment below governs current annotation deliverables. The prohibitions on classifier execution/evaluation, production changes, and Git integration remain in force.

## 6. Annotation and partition strategy

1. **Construct only safe examples.** Use synthetic requests authored for this corpus, or examples explicitly approved by the owner after sanitization. Do not collect, scrape, or reconstruct private chat histories, raw production prompts, issue text, code, repository secrets, credentials, or personal data.
2. **Annotate intent, not lexical difficulty.** Reviewers label the operation requested, scope/dependency, engaged risk, reference/context sufficiency, and whether the correct outcome is an explicit uncertainty. Do not use prompt length, technical vocabulary, current classifier output, or desired effort mapping as a shortcut.
3. **Item-level AI-assisted engineering reference.** One new reference annotation is individually reasoned for each request against Story 0002 definitions and the frozen guide. Do not derive labels from category arrays/quotas, keywords, reusable category/level rationales, previous annotations, or classifier predictions. Record the actual model, run/context, date, and limitations; do not imply a fresh context where none exists. The result is a pragmatic AI-assisted engineering reference, not independent human validation or ground truth.
4. **Targeted review.** Prepare a risk-based queue covering every EXPERT label, safety floor, material uncertainty, and annotator-identified low-confidence case; include difficult adjacent-level boundaries and representative language/category coverage. A queue entry is a request for owner review only. Do not fabricate human review, approval, or adjudication.
5. **Do not derive labels from current rules.** Do not execute the classifier during corpus construction, reference annotation, or targeted review. Preserve previous passes and comparison as historical, non-authoritative artifacts. Do not change the approved thresholds.
6. **Split by example family before tuning.** The approved split is **140 calibration** and **60 held-out validation** examples. Assign each `familyId`—including paraphrases, templates, contrast pairs, and near duplicates—to exactly one partition. Perform exact, normalized, and manual near-duplicate review across partitions before annotation or evaluation; move/remove an entire related family if leakage is found.
7. **Keep the holdout sealed from rule tuning.** Held-out labels and outputs are not used to author or adjust rules. Freeze both partitions, guide, reference annotations, targeted-review disposition, unchanged thresholds, evaluator revision, and classifier revision before explicit held-out invocation. Any future classifier improvement informed by V1 held-out results requires a fresh held-out evaluation cycle.
8. **Version and reproducibility.** Freeze schema, corpus revision, annotation guide, partition assignment, reference annotations/provenance, targeted-review disposition, and classifier/evaluator revisions. Record stable IDs and content hashes. Never include request text in evaluator output. Do not assert statistical independence, population confidence intervals, or production representativeness from this constructed set.

The approximately 200 examples are synthetic. The owner-approved V1.2 methodology replaces the prior double-annotation process. Evaluation remains gated on all 200 item-level references, truthful provenance, owner review of the risk-based queue, and the freeze conditions above.

## 7. Evaluation metrics

Order the six levels as defined by `REASONING_LEVELS`, from ordinal index 0 through 5. `uncertain` is a separate abstention status, **not** an ordinal level.

Report, for each partition and evaluation revision:

- **Exact-level agreement:** among reference-classified examples that the classifier classifies, fraction whose predicted level equals the single reference level. Also report end-to-end status/label agreement including uncertainty as its own class, so selective accuracy cannot hide abstention.
- **Acceptable-range agreement:** among gold-classified examples, fraction with a classified prediction inside the pre-annotated acceptable level set/range. An uncertain prediction is not counted as level-range agreement; it is reported as abstention.
- **Underclassification rate:** among actionable gold-classified examples, fraction of classified predictions below the minimum acceptable gold level. Report the denominator, abstentions, and per-severity strata. Do not count uncertain as a low level.
- **Overclassification rate:** among actionable gold-classified examples, fraction of classified predictions above the maximum acceptable gold level.
- **Mean ordinal classification error:** mean absolute ordinal distance from the nearest acceptable gold level, computed only for classified predictions on gold-classified examples. Report abstentions separately and do not assign them an artificial ordinal distance.
- **Severe underclassification:** count and rate where the prediction is at least two ordinal levels below the minimum acceptable reference label, plus any underclassification below the reference safety floor for security/data-loss/correctness-critical examples. Report every such example by stable ID and category, without exposing private text.
- **Uncertainty coverage and quality:** classification coverage (`classified / all examples`), abstention rate (`uncertain / all examples`), uncertainty recall on gold-uncertain cases, and false-abstention rate on gold-actionable cases. Preserve uncertainty reasons as categorical diagnostics; do not convert confidence labels into probabilities.
- **Incorrect actionable classification of ambiguous requests:** among gold-uncertain/context-ambiguous examples, count and rate results that return any classified level. Distinguish an appropriately uncertain result from an incorrect actionable result.
- **Stratified results:** exact/range agreement, under/overclassification, abstention, and severe-underclassification by English/French/mixed language and each task category. Small strata must show counts and denominators; do not overinterpret percentages with small sample sizes.
- **Confusion matrix:** report a 7×7 matrix with six ordinal levels plus a separate `uncertain` row and column. The uncertain row/column is categorical, not part of ordinal metric calculations.

For acceptable ranges, under/over thresholds use the nearest inclusive boundary: prediction below the lowest accepted level is underclassification; above the highest is overclassification. A classified gold range is never silently widened after seeing outputs. The label guide must establish when a range is warranted before the evaluation is run.

No empirical metric values are asserted by this proposal.

## 8. Proposed acceptance criteria (for owner review)

The following are proposed gates, **not approved requirements or achieved results**:

1. Dataset schema and annotation guide are frozen before reference annotation; individually reasoned AI-assisted engineering reference annotations are complete for 200 synthetic examples.
2. Reference provenance and limitations are truthful; the risk-based targeted review queue is prepared for owner review. The methodology is disclosed as an AI-assisted engineering reference benchmark, not independently validated ground truth.
3. Calibration and held-out examples are partitioned before tuning; no near-duplicate family crosses the split; held-out data remains unused until the evaluation revision is frozen.
4. A deterministic local evaluation reports the metrics in §7 with raw counts/denominators and language/category strata. Uncertain remains a separate status.
5. Proposed held-out thresholds, subject to owner approval before data collection:
   - acceptable-range agreement **≥ 90%**;
   - exact-level agreement **≥ 75%** on actionable cases, with end-to-end agreement and classification coverage reported alongside it;
   - mean ordinal error **≤ 0.50** among classified actionable predictions;
   - severe underclassification **0 cases** on the held-out set;
   - incorrect actionable classifications of gold-uncertain/ambiguous requests **≤ 5%**;
   - on the designated high-risk subset, no classified output below its owner-reviewed reference safety floor.
6. Report uncertainty coverage and false-abstention rate; there is no target to minimize uncertainty by itself. Any coverage floor or ceiling is an explicit owner decision after reviewing the corpus construction and safety trade-off.
7. Results that fail a threshold trigger review, not automatic rule changes. Any proposed rule change requires a documented error analysis and fresh held-out evaluation; no examples or thresholds are changed post hoc to obtain a pass.
8. A metrics pass supports only conformance on this constructed corpus. It does not establish production prevalence, user satisfaction, calibrated confidence, provider behavior, quality improvements, token savings, or latency gains.
9. Preserve six provider-independent levels, explicit uncertainty with no level, deterministic behavior, existing bounds, privacy safeguards, route mapping, and platform boundaries.
10. Production classifier changes require a separate focused authorization even after this offline calibration Story is implemented.

Thresholds are starting proposals, not empirical baselines. Owner review may revise them before annotation and before any result is observed.

## 9. Proposed implementation scope

Under the owner-approved Gate 2 scope and annotation amendment:

- Add a small deterministic evaluation runner using existing Node.js and TypeScript tooling and the existing `classify` function.
- Read a versioned, reviewed corpus and validate its schema sufficiently to catch malformed records and invalid labels.
- Compute the pre-agreed metrics, stratifications, confusion matrix, and stable-ID diagnostics without printing or persisting request text.
- Add focused tests for metric calculations, uncertainty handling, partition separation, schema failures, and deterministic output.
- Make only narrowly justified deterministic rule changes in `src/core/classification.ts` if an approved calibration cycle demonstrates a repeatable defect and the owner authorizes that implementation scope.
- Keep any synthetic calibration fixtures/data separate from ordinary unit-test fixtures and from held-out data.

The implementation authorization remains limited. Specifically excluded:

- modifying classifier production rules or six-level semantics;
- evaluating corpus records before all reference annotations, owner review, and freeze prerequisites are complete;
- machine-learning/NLP frameworks, external models/inference, databases, telemetry, network calls, or new production dependencies;
- changing provider mapping, route guards, selected provider/model, OpenCode message correlation, AUTO/MANUAL semantics, or native UI;
- resuming Story 0005, provider requests, Desktop/TUI/server-environment investigations, permanent installation, or release qualification;
- claims of real-world quality, token savings, latency, provider acceptance, or model behavior without separate evidence.

The preferred boundary is platform-independent core evaluation. Any adapter or route change requires a separate Story and owner decision.

Classifier labels estimate reasoning effort only. They are never authorization to implement, execute a Git operation, change permissions, or bypass a human approval/governance gate; those controls remain outside the classifier.

## 10. Privacy constraints

- Use synthetic requests or examples explicitly approved and sanitized by the owner. Never collect private conversation histories or secret-bearing repository material.
- Do not transmit prompts or examples to an external classifier/model, provider, or service.
- Do not persist or log private prompt text, credentials, headers, tool output, repository paths, personal data, or session identifiers.
- Synthetic corpus text may exist as a reviewed repository artifact only after owner approval; its public-repository suitability and license/provenance must be reviewed before inclusion.
- Evaluation output should contain aggregate metrics and stable example IDs. Error analysis may inspect synthetic/approved examples locally but must not copy sensitive text into logs or reports.
- Do not add telemetry or production sampling. The evaluator is an offline development tool only.
- Preserve existing input/context byte and code-unit bounds; do not silently truncate examples for evaluation.

## 11. Risks and limitations

- A 200-example challenge corpus is small and deliberately stratified; it cannot estimate real-world prevalence or production accuracy.
- Independent labels may still be subjective because reasoning effort is ordinal and adjacent-level boundaries are not always objectively separable. Acceptable ranges and `uncertain` must remain available.
- Reviewers can share assumptions or lexical bias; independent review, blinded labeling, disagreement reporting, and adversarial pairs reduce but do not eliminate this.
- Synthetic and sanitized examples may fail to represent naturally occurring requests. No private histories may be used to address this without a separately approved privacy-cleared method.
- The deterministic rule system can overfit a fixed corpus. Family-based splits, sealed holdout, change control, and periodic owner review mitigate but do not eliminate this.
- Severe-underclassification thresholds are safety-sensitive and require owner approval. A zero observed count on a small challenge subset is not proof of zero risk.
- Classifier-level metrics do not measure routing application, provider serialization/acceptance, actual reasoning behavior, end-user quality, latency, or token use.
- Confidence remains an uncalibrated evidence-clarity label unless a separate calibration method is approved; this proposal does not transform it into probability.
- Story 0005 remains suspended and is neither reopened nor a prerequisite. Story 0006 acceptance does not qualify OpenCode V1.

## 12. Validation plan

For the approved offline implementation:

1. Validate corpus/schema and annotation/partition invariants without network access or classifier execution during corpus construction/annotation.
2. Unit-test every metric against small hand-calculated fixtures, including acceptable ranges, abstentions, zero denominators, and the 7×7 confusion matrix.
3. Verify uncertainty never enters ordinal error calculations and gold-uncertain actionable predictions are counted separately.
4. Verify family IDs do not cross partitions and held-out records cannot enter calibration results. Complete exact, normalized, and manual near-duplicate review.
5. Before evaluation, freeze corpus/partitions, guide, reference annotations/provenance, owner-review disposition, evaluator and classifier revisions, and unchanged thresholds. Run deterministic evaluation twice only after that gate; aggregate outputs must match exactly.
6. Run `npm test`, `npm run typecheck`, `npm run build`, and `git diff --check`.
7. Review privacy, repository artifacts, production dependency diff, and the complete diff.
8. Report corpus revision, code revision, counts, per-stratum denominators, disagreements, threshold outcomes, and limitations. Do not perform Story 0005, provider, Desktop, TUI, or server environment investigations.
9. Verify reference provenance and limitations; confirm the risk-based queue covers the required safety, uncertainty, boundary, and language/category cases.
10. Obtain owner review before marking the reference corpus eligible for evaluation. Record that this AI-assisted benchmark is not independently validated ground truth.

The evaluator/tooling is implemented, but no corpus evaluation is authorized until the annotation and freeze prerequisites above are satisfied.

## 13. Estimated effort

Proposal-only estimate, to confirm after Gate 1:

- Dataset schema, annotation guide, and 200-example synthetic corpus: **2–4 engineering days**, including independent annotation/adjudication effort.
- Small deterministic evaluation runner and metric tests: **1–2 engineering days**.
- Focused rule corrections and re-evaluation, if independently justified and separately authorized: **0.5–3 engineering days**, highly dependent on findings; no estimate implies that a rule change is required.
- Owner review, privacy review, and held-out assessment: **0.5–1 engineering day**, excluding reviewer availability.

These are planning estimates, not commitments. No provider/runtime qualification effort is included.

## 14. Gate 1 decisions and Gate 2 authorization record

The owner approved the Gate 1 methodology and Gate 2 implementation. The later annotation amendment supersedes the original two-human-annotator requirement:

1. **Objective and non-claims:** evaluate practical classification on a constructed corpus without claiming measured token savings, latency, provider behavior, or general production quality.
2. **Corpus size and composition:** approximately 200 synthetic or explicitly owner-approved sanitized examples, the primary category targets in §5, and English/French/mixed-language targets.
3. **Label policy:** six ordered levels, acceptable ranges for borderline actionable cases, and `uncertain` as a distinct abstention with no level. Confirm the proposed semantics are appropriate for daily coding-agent requests.
4. **Current amended annotation process:** one individually reasoned AI-assisted engineering reference per synthetic request, truthful provenance/limitations, and risk-based targeted review. The earlier double-annotation method is historical and non-authoritative; the current method is not independent human or statistical validation.
5. **Partition policy:** proposed 140/60 calibration/held-out split by `familyId`, near-duplicate containment, and a sealed holdout that is not used to tune rules.
6. **Metrics:** the metrics and uncertainty treatment in §7; clarify whether additional safety-weighted summaries are required.
7. **Thresholds:** accept or revise the proposed held-out thresholds in §8 before any evaluation results are observed. In particular, set any desired classification-coverage/fallback target explicitly rather than incentivizing unsafe certainty.
8. **Artifact and privacy policy:** approve repository storage of synthetic or sanitized corpus material, provenance/licensing review, aggregate-only output, and the prohibition on private histories/secrets/external inference.
9. **Implementation boundary:** authorize or reject a small offline Node.js/TypeScript evaluation runner with no new production dependency; no classifier changes until a separate focused implementation authorization.
10. **Governance:** confirm Story 0005 remains suspended and untouched; Story 0007 preparation does not authorize provider, Desktop/TUI, server-environment, installation, commit, push, or PR work.

**Current authorization:** offline calibration implementation is authorized under the amended scope. Production classifier changes, routing changes, adapter/UI changes, Story 0005 work, provider requests, telemetry, dependencies, installation, and Git integration remain unauthorized. Story 0007 must not be marked accepted before owner review.

## 15. Historical implementation checkpoint — prior methodology (2026-12-04)

- Gate 1, Gate 2, and the annotation-methodology amendment are recorded above. Work continues on `story/0007-classification-calibration-and-real-usage`, based on the approved `main` baseline. Existing Story 0007 proposal edits are preserved.
- The prior human-only annotation guide/schema and evaluator were implemented, but no corpus or classifier evaluation was produced before the owner amended the methodology.
- Updated the guide and schema for the amended AI-assisted first pass, blinded second pass, and human adjudication of material disagreement. The evaluator now requires V1.1 ready records, distinct AI pass provenance, and explicit resolution of material disagreements.
- Continuation authorization received on 2026-12-04: complete corpus and first-pass deliverables immediately on the existing branch; no new planning gate was required.
- Created 200 synthetic examples with 140 calibration / 60 held-out assignments, 70 English / 70 French / 60 mixed-language examples, and all 14 approved task categories. First AI-assisted annotations are present on all records. These share one assistant context and are not independent human validation or statistically independent; corpus construction and first-pass labels may share bias.
- Assigned 82 whole category/language/request-pattern families to one partition each; normalized exact-duplicate review found no duplicates. Template-family grouping prevents the same generated request pattern from crossing partitions. This bounded review does not establish natural-language representativeness.
- Generated four blinded exports of 50 examples each. Each contains the frozen guide, formal response schema, and only IDs/request text/language/category/tags; no first annotations, partition/family information, classifier source/predictions, results, or thresholds.
- No classifier evaluation was run. All records remain `first_annotated`; the second AI pass and human adjudication of material disagreements remain pending. Do not evaluate or mark Story 0007 accepted before those steps and the freeze prerequisites.
- No production classifier, routing, adapter, or UI changes are authorized. Story 0005 remains untouched and suspended.
- Second-pass import authorization received on 2026-12-04: the owner authorized importing the supplied blinded annotations, schema validation, agreement analysis, and preparation of (not execution of) human adjudications. The authorization explicitly prohibits classifier execution/evaluation, threshold or production rule changes, fabricated provenance/adjudication, and Git integration.
- Input discovery for this authorization: `data/classification-calibration/v1/annotations-second-pass.jsonl` was not present when checked on the current Story 0007 branch. No second-pass records have been imported or compared. DevLog applicability check for project slug `reasoning-router` returned terminal `ENTITY_NOT_FOUND`; current repository Story and files remain the available project evidence.
- The second-pass JSONL subsequently appeared at the authorized path. Draft 2020-12 JSON Schema validation passed for 200/200 records; IDs exactly cover `rr7-001` through `rr7-200`, with no duplicates, missing IDs, unexpected IDs, invalid outcomes/levels/reasons, or range/floor violations. Input SHA-256: `cdc87e4296f48ec64f01241a2c49010eb9b050c9deffb6f3aa69ce3dc107a391`. Owner-provided extraction statement says one repeated `rr7-174` was removed without annotation changes; the pre-extraction source was unavailable for independent verification.
- Imported annotations contain no model, run, date, reviewer, or separate-context provenance fields. Do not infer these. The file has 15 distinct rationale strings, not the stated seven; rationales were preserved unchanged.
- Raw annotation-record comparison: status agreement 167/200 (83.5%); exact outcome agreement 110/200 (55.0%); exact level agreement among 153 jointly classified records 96/153 (62.7%); reciprocal acceptable-range compatibility 96/153; one-level disagreements 45/153; two-level disagreements 12/153; safety-floor omissions 24/200; uncertainty-reason differences 0/14 both-uncertain records. Confusion matrix, language/category strata, and per-example owner-pending adjudication queue are in `data/classification-calibration/v1/adjudication-report.md`. These are not classifier-accuracy results.
- **First-pass provenance concern:** although the corpus metadata names GPT-6 Luna and states the guide was followed, the corpus-construction execution history shows first-pass levels were assigned from category-specific label arrays and rationales from category/level templates, rather than individually reasoned for each request. This conflicts with treating the first pass as valid item-level AI annotation. Do not treat the raw agreement figures as validated inter-annotator agreement. Owner must decide whether to replace the first pass before freeze.
- The report identifies 114 material disagreements for explicit human adjudication: 24 safety-floor omissions, 33 classified/uncertain differences, 12 two-level differences, and 45 other one-level/range disagreements. All decisions remain pending; none were automatically resolved. No classifier execution or evaluation occurred.
- Required repository checks passed: `npm test` (59 tests), `npm run typecheck`, `npm run build`, and `git diff --check`. No production classifier/routing/adapter, dependency, or Story 0005 changes were made for this import. Story 0007 remains pending owner acceptance.

## 16. Reference-benchmark methodology amendment — 2026-12-04

- The owner acknowledged the first pass does not satisfy item-level annotation and that the second pass has rationale/provenance limitations. The existing 114-item adjudication queue is **not authorized for adjudication**.
- Replace mandatory double annotation with a pragmatic AI-assisted engineering reference benchmark. Individually assess each request using the updated annotation guide; never assign labels using category arrays/quotas, keyword matching, reusable category/level rationales, previous annotations, or classifier predictions.
- Preserve `corpus-v1.json`, `annotations-second-pass.jsonl`, and `adjudication-report.md` unchanged as historical, non-authoritative artifacts. The old guide and schema are copied to `annotation-guide-v1.1-double-annotation-historical.md` and `schema-v1.1-double-annotation-historical.json`.
- The new reference artifact uses `reference-schema-v1.2.json`; it preserves stable IDs, request text, language/category/tags, family IDs, and partitions, while storing an individually reasoned reference annotation and truthful provenance. Evaluator lifecycle changes are limited to reading this reference form while preserving existing metric definitions and thresholds.
- Targeted review is risk-based: all EXPERT labels, safety floors, material uncertainty, and low-confidence cases; difficult adjacent-level boundaries; and representative language/category coverage. Listing an item requests owner review only and does not fabricate review or approval.
- Current annotation work uses the blinded batch request exports and the updated guide. This execution context has prior Story 0007 history in its transcript; no prior labels, rationales, comparison results, or classifier predictions are being consulted for reference decisions. A genuinely isolated fresh context is unavailable in this run, so that limitation is recorded in provenance.
- No classifier execution, corpus evaluation, threshold change, production rule change, provider/UI work, Story 0005 investigation, dependency addition, or Git integration is authorized.


## 17. V1.2 implementation checkpoint — 2026-12-04

- Completed individual AI-assisted engineering reference annotations for all 200 synthetic requests in eight 25-item batches. Provenance identifies this assistant and run/date, discloses prior Story history in the session, and explicitly states that no human validation occurred. No classifier source/predictions were used.
- Assembled `reference-corpus-v1.2.json` from source request/partition metadata and the new annotations only. Prior annotation fields were not carried forward. Every record remains `pending_owner_review`.
- Prepared `targeted-review-queue-v1.2.json` with 126 items: all 47 uncertain outcomes, all 28 safety-floor cases, 35 annotator-identified adjacent-boundary cases, and representatives covering all 41 observed language/category cells. There are no EXPERT annotations. Selection reasons are itemized; all review statuses remain pending.
- Updated `reference-schema-v1.2.json` and the evaluator lifecycle to require V1.2 reference provenance and explicit owner approval before accepting records. Metric definitions and thresholds are unchanged. Tests cover provenance, invalid uncertainty, family isolation, and rejection of pending owner review.
- Structural validation passed: 200 unique expected IDs; 140 calibration / 60 held-out; 82 family groups confined to one partition; no normalized exact-text duplicates; all eight batches reconcile; all records validate against the schema; all 10 acceptable ranges are contiguous and include their primary label. Rationales are nonempty and individually distinct. This is not manual near-duplicate review, human validation, or classifier evaluation.
- Repository checks passed: `npm test`, `npm run typecheck`, `npm run build`, and `git diff --check`. No classifier execution/evaluation, threshold change, production classifier change, provider/UI work, Story 0005 investigation, dependency addition, or Git integration occurred.
- Story 0007 remains pending owner review/acceptance. The owner must review the targeted queue and corpus, decide whether to approve the reference artifact for any future evaluation, and separately authorize evaluation if desired.

## 18. Proportionate reference-review amendment — owner decision

- The owner acknowledged the V1.2 preparation and determined that reviewing all 126 queued examples is disproportionate to the AI-assisted development benchmark objective. This benchmark is not certified human-validated ground truth.
- Preserve the 200 V1.2 reference annotations, their item-specific rationales/provenance, IDs, partitions, family isolation, all historical annotation artifacts, the complete 126-item queue, evaluator metrics, and thresholds. Do not regenerate the corpus or repeat annotation.
- Prepare a deterministic owner-review sample of no more than 20 items selected only from the existing queue, without classifier execution. Prioritize consequential safety-floor decisions, EXPERT cases if any, classified/uncertain boundaries, adjacent-level boundaries, and language/category diversity. Document the selection rule, coverage, and limitations; do not imply statistical representativeness.
- The concise review document must include each selected ID, original request and any permitted context, proposed outcome, acceptable range and safety floor when present, item-specific rationale, inclusion reason, and pending owner decision. No human decision is fabricated.
- Keep AI-generated reference annotations distinct from individually human-reviewed annotations and from owner acceptance of the benchmark for development use. Benchmark acceptance is not approval of all 200 individual labels.
- After owner review, the evaluator may be adapted to represent those statuses without weakening schema, privacy, partition, or evaluation integrity. This amendment does not itself authorize evaluator changes, classifier execution, calibration/held-out evaluation, threshold changes, production changes, provider/UI work, Story 0005 work, dependencies, or Git integration.
- Story 0007 remains pending owner acceptance. Stop after presenting the actual limited sample for owner review.

## 19. Limited owner-review sample prepared

- Applied the amendment to the existing queue only; the corpus, 200 references, complete queue, historical artifacts, evaluator, and thresholds were not modified in this step.
- The deterministic rule included all EXPERT items (none), one lowest-ID item per language × security/concurrency safety-floor cell, specified lowest-ID uncertain and classified authorization-boundary cases, specified lowest-ID adjacent-range cells, then filled remaining places by uncovered category, least-represented language, lexical category, and numeric ID.
- The resulting `owner-review-sample-v1.2.md` contains 20 items: 6 English, 7 French, 7 mixed; 11 categories; 7 safety-floor cases; 6 uncertain outcomes; 1 classified authorization contrast; 5 acceptable-range cases; and 0 EXPERT labels. No selected item has additional conversation context in the corpus. This is not statistically representative and does not imply review or approval.
- Each item includes its original request, permitted-context status, proposed annotation, range/floor when applicable, item-specific rationale, inclusion reason, and pending ACCEPT / AMEND / REJECT decision.
- No evaluator adaptation or classifier execution/evaluation was performed. Present the actual 20-item sample and stop for owner review; Story 0007 remains pending owner acceptance.

## 20. Owner review acceptance and baseline-evaluation authorization

- The owner accepted the limited review sample. Review provenance is **owner acceptance of a ChatGPT-assisted review**, not independent human annotation or exhaustive human validation.
- Owner decisions: **ACCEPT** `rr7-014`, `rr7-016`, `rr7-020`, `rr7-051`, `rr7-052`, `rr7-061`, `rr7-001`, `rr7-008`, `rr7-013`, `rr7-025`, `rr7-095`, `rr7-010`, `rr7-002`, `rr7-009`, `rr7-058`, `rr7-098`, `rr7-029`, `rr7-006`, and `rr7-021`; **AMEND** `rr7-195`.
- For `rr7-195`, preserve primary level `ADVANCED` and acceptable range `COMPLEX`–`ADVANCED`; remove its `ADVANCED` safety floor. The owner states that the floor conflicts semantically with the accepted `COMPLEX` outcome and comparable rollout assessments do not impose a safety floor. Preserve the prior annotation and this amendment in the review-decision history; make no other annotation changes.
- The owner accepts the other 180 annotations as unreviewed AI-assisted references for development purposes. Do not mark them individually human-reviewed. Acceptance of the benchmark is not individual approval of all 200 labels.
- V1.2 is accepted as a **provisional AI-assisted engineering benchmark for development use**, subject to its limitations: synthetic and partially templated requests; repeated verification wording in some examples; limited representativeness of actual usage; AI-assisted annotation bias; a limited owner-reviewed sample; and no independent ground-truth validation. Do not regenerate the corpus. Preserve the full historical 126-item review queue and previous annotation artifacts.
- Baseline evaluation of the unchanged production classifier is authorized. Run calibration first, then held-out using explicit invocation, with no classifier changes between or during evaluations. Preserve the 140/60 split, approved metrics and thresholds, and sealed-holdout governance. Calibration analysis may inform proposed improvements only; no implementation or threshold tuning is authorized. The evaluated holdout becomes exposed historical data.
- Before execution, record hashes for the guide, corpus/partition membership, reference annotations, review decisions, evaluator revision, classifier revision, and metric definitions/thresholds. Validate all 200 records, provenance, range/floor consistency, partitions, family isolation, and duplicates; report any actual blocker instead of silently correcting another annotation.
- Final Story acceptance remains pending owner review of the baseline results and any proposed improvement plan.

## 21. Baseline evaluation results — 2026-12-04

- The frozen baseline was evaluated in order: calibration (`140` examples, exit 0), then held-out (`60` examples, evaluation completed; CLI exit 1 because all five held-out thresholds failed). The exact commands, aggregate metrics, full language/category breakdowns, confusion matrices, threshold outcomes, prioritized calibration-only failure analysis, and frozen hashes are in `data/classification-calibration/v1/baseline-evaluation-report-v1.2.md`; complete machine-readable outputs are in the partition evaluation JSON files.
- Calibration aggregate: exact `52/114` (45.6%); selective exact `52/81` (64.2%); range `55/114` (48.2%); under `4/81` (4.9%); over `22/81` (27.2%); severe under `3/81` (3.7%); ordinal distance `33/81` (mean 0.407); expected uncertainty recall `13/26` (50.0%); unexpected abstention `33/114` (28.9%); incorrect actionable on uncertain `13/26` (50.0%); coverage `94/140` (67.1%).
- Held-out aggregate: exact `13/39` (33.3%); selective exact `13/26` (50.0%); range `16/39` (41.0%); under `2/26` (7.7%); over `8/26` (30.8%); severe under `2/26` (7.7%); ordinal distance `16/26` (mean 0.615); expected uncertainty recall `17/21` (81.0%); unexpected abstention `13/39` (33.3%); incorrect actionable on uncertain `4/21` (19.0%); coverage `30/60` (50.0%). All five unchanged thresholds failed.
- Calibration priorities: three ADVANCED safety-floor violations (`rr7-054`, `rr7-104`, `rr7-144`); 13 actionable outputs on reference-uncertain requests; one further non-floor underclassification (`rr7-089`); 22 overclassifications; and 33 unexpected abstentions. Proposed focused analysis is recorded in the report. It uses calibration evidence only; held-out examples were not used to design improvements.
- No classifier, routing, adapter, or production behavior changes were made. The held-out partition is now exposed historical benchmark data. Any future classifier changes require separate authorization and a fresh held-out dataset.
- Required checks after evaluation/report preparation: `npm test` (61 tests), `npm run typecheck`, `npm run build`, and `git diff --check` all passed. Schema, 200 IDs, 140/60 split, 82-family isolation, normalized duplicate check, metadata preservation, annotation ranges, safety-floor consistency, review dispositions, and freeze hashes passed validation.
- This report does not claim real-world accuracy or independent ground-truth validation. Story 0007 remains pending final owner acceptance.

## 22. Final owner acceptance — 2026-12-04

The owner accepts Story 0007 as an **evaluation and calibration infrastructure milestone**. The baseline evaluation identified substantial classifier weaknesses. This acceptance does not qualify the current classifier, adaptive routing behavior, or plugin for production use.

- Preserve the accepted V1.2 corpus, annotation and review provenance, historical annotation artifacts, both evaluation outputs, original freeze hashes, metric definitions and thresholds, confusion matrices, failure analysis, and benchmark limitations without alteration.
- All five held-out threshold failures remain explicit: acceptable-range agreement, exact-level agreement, mean ordinal error, severe underclassification, and incorrect actionable classification of reference-uncertain requests.
- The freeze lifecycle correction and its regression test are recorded with this implementation. The original pre-evaluation Story hash remains preserved as historical evidence; it is not rewritten to match the post-evaluation Story.
- Freeze verification now treats the full Story hash as historical lifecycle evidence, strictly verifies its separately hashed metric definitions and thresholds, and preserves strict checks for every other frozen input. The evaluator-only correction is pinned by `data/classification-calibration/v1/benchmark-freeze-lifecycle-compat-v1.2.json` to the original and corrected evaluator revisions; further evaluator changes are rejected. The original `benchmark-freeze-v1.2.json` and evaluation outputs are unchanged, and the classifier was not rerun.
- Validation: `npm test` (62 tests), `npm run typecheck`, `npm run build`, `git diff --check`, and direct frozen-artifact verification all pass. The correction's regression test confirms that the current lifecycle-updated Story verifies, while corpus and evaluator-revision tampering are rejected.
- No classifier, routing, adapter, corpus, threshold, or evaluation-result changes were made. Story 0008 is a separate proposal and is not included in Story 0007's integration diff.
