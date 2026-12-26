# Engineering Story 0012 — Real-World Classifier Reliability

**Status:** OWNER APPROVED — MERGED to `main` 2026-12-05 via PR #12 (merge commit `1d6e0d2`)
**Depends on:** Story 0002 — deterministic shared classifier; Stories 0007–0008 — evaluation and calibration assets
**Related:** Story 0011 — experimental Desktop Advisor
**Independent of:** Story 0005 — SUSPENDED; provider/runtime qualification is out of scope

**Current methodology:** Section 18 supersedes earlier requirements for a sealed validation partition. Where prior sections describe independent or sealed validation, treat them as historical decisions unless Section 18 explicitly retains them.

## 1. Problem and observed evidence

During experimental Desktop use, the owner confirmed that non-empty composer text reaches ADVISOR but the shared deterministic classifier can return `uncertain` for actual engineering requests. The Advisor correctly abstains when classification is uncertain; this is a classifier-reliability concern, not evidence of an Advisor-specific integration defect.

The current classifier is used by both AUTO and ADVISOR. Any classifier-rule change therefore affects both consumers. Their policies remain separate: AUTO can change eligible request effort only after its existing eligibility, identity-correlation, and fail-open checks; ADVISOR presents a local model/effort recommendation and never applies it.

No actual prompt, conversation history, repository content, or personal data is included in this Story. The specific request and classification result were not retained as a dataset example. This is owner-observed evidence, not an independently measured failure rate.

## 2. Current classifier and evaluation limitations

`src/core/classification.ts` is a deterministic TypeScript classifier with six provider-independent levels and a separate `uncertain` result. It uses bounded bilingual lexical and structural rules, optional bounded context, risk floors, quote/code masking, and explicit input limits. It performs no inference, network access, or persistence. In particular, inputs above its UTF-8/UTF-16 limits are rejected rather than classified from a prefix; that is a known behavior, not an established explanation for the owner's observed example.

The accepted historical baseline and Story 0008 candidate results demonstrate why synthetic calibration must not be presented as real-world accuracy:

- Story 0007's original V1.2 calibration baseline reported exact agreement `52/114`, acceptable-range agreement `55/114`, unexpected abstention `33/114`, and severe underclassification `3/81`.
- Story 0008's final candidate on that same calibration partition reported exact agreement `79/114`, acceptable-range agreement `80/114`, unexpected abstention `30/114`, actionable coverage `84/114`, and severe underclassification `0/84`.
- Story 0007's evaluated held-out partition is exposed historical data. Its five thresholds failed. It must not be reused, relabeled, or described as an independent qualification set for Story 0012.
- The V1.2 corpus is synthetic, partially templated, AI-assisted, deliberately stratified, and only partially owner-reviewed. Neither it nor Story 0008 establishes independent real-world generalization.

Existing reusable assets include:

- `data/classification-calibration/v1/annotation-guide.md` and `reference-schema-v1.2.json`;
- the frozen V1.2 corpus, annotations, family assignments, review decisions, freeze/integrity manifests, and historical baseline outputs;
- `scripts/classification-calibration/evaluator.ts` and `cli.ts`, including metric calculations, stratification, family-isolation checks, deterministic aggregate reports, and the calibration-only candidate path;
- the Story 0007 and Story 0008 baseline/candidate reports and regression tests.

These historical artifacts and integrity guarantees must remain unchanged.

### Confirmed evaluator/schema incompatibility and minimal reuse proposal

The V1.2 reference schema and evaluator are intentionally bound to the existing benchmark: IDs `rr7-###`, family IDs `fam-###`, exactly 200 records split 140/60, AI-assisted reference provenance, and a specific owner-acceptance record. The current candidate CLI also rejects held-out candidate evaluation. Consequently, the existing V1.2 loader and candidate command cannot directly represent an owner-provided real sanitized corpus, its reference-label provenance, a proportionately sized corpus, or a fresh sealed validation set.

This is a concrete compatibility constraint, not justification for a new evaluation framework. The V1.2 `evaluate()` aggregation owns its classifier call and returns no per-record predictions. Following the owner-authorized correction in Section 15, Story 0012 uses a separate one-pass evaluation path that mirrors the established metric semantics while retaining coarse per-record outcomes. Keep the Story 0007 evaluator module, V1.2 data, hashes, verifier, and calibration-only candidate path unchanged.

## 3. Goals and non-goals

### Goals

1. Establish a reproducible, owner-approved regression corpus shaped around OpenCode engineering work.
2. Measure the unchanged shared classifier on the versioned corpus before proposing rule edits, and make repeated local evaluation straightforward.
3. Detect aggregate and per-example regressions with explicit treatment of abstention, error severity, coverage, context, language, and task type.
4. Preserve the shared classifier contract and both AUTO and ADVISOR safety boundaries.

### Non-goals

- Treating the combined regression corpus as held-out evidence, an independent sample, or evidence of generalization.
- Implementing independent qualification on previously unseen examples in Story 0012. Such qualification remains an optional future activity.
- Creating sealed-data custody or separate evaluation environments.
- Do not create an Advisor-specific classifier or change the approved Advisor catalog/mapping.
- Do not change AUTO/ADVISOR policies, execution eligibility, permissions, turn correlation, or request mutation boundaries.
- Do not introduce LLM classification, machine learning, semantic services, telemetry, prompt collection, persistent user history, dependencies, backend infrastructure, or a new qualification harness.
- Do not reopen Story 0005, Story 0010, or TUI investigations.
- Do not claim production qualification, representative population accuracy, calibrated confidence, provider behavior, or user benefit.

## 4. Proposed corpus (original partition plan superseded)

The original separately protected validation-partition plan in this section is superseded by Section 18. The combined corpus is a regression set, not a representative sample. Do not infer real-world prevalence from it.

Coverage should include, with examples allowed to carry multiple tags:

- Engineering Story analysis;
- repository analysis;
- implementation-plan preparation and approval;
- architecture and design discussions;
- implementation requests;
- debugging and investigation;
- code review and regression analysis;
- documentation updates;
- Git operations;
- short contextual follow-ups;
- long structured engineering prompts;
- English, French, and mixed-language requests.

Record coverage dimensions needed to interpret results: language, task category, request length/structure, whether needed context is absent/incomplete/present, and safety-sensitive status where applicable. Include both actionable requests and cases whose correct outcome is `uncertain`; include paired contrasts where a small change in requested operation, context, or authorization changes the expected label. Do not create category quotas or keyword-trigger examples merely to fill a matrix. Report uncovered cells and small denominators.

### Sources, privacy, and reference labels

- Prefer owner-provided, sanitized examples of actual requests. The owner may instead provide or approve purpose-written synthetic examples where actual examples are unavailable or unsuitable.
- The owner supplies or approves the reference outcome before seeing classifier predictions: primary level, any defensible acceptable-level range, uncertainty reasons, and safety floor when applicable.
- Clearly mark each record as real-sanitized-owner-provided, synthetic-owner-authored, or synthetic-owner-approved. Keep reference-label provenance separate from example-source provenance.
- If an AI assists with examples or annotations, record that assistance truthfully. Examples generated and labeled solely by the same AI process are not independent validation. Owner review must be explicit; unresolved label disagreements are returned to the owner rather than automatically adjudicated.
- Collect no private conversation histories, credentials, personal data, unapproved repository contents, or identifying provenance. Do not automatically capture prompts. For contextual follow-ups, include only the minimum owner-approved sanitized context needed to interpret the request.
- Do not add owner-provided examples to the public repository until the owner explicitly approves the sanitized artifact and its storage location.

### Corpus structure and partitioning

Use stable opaque IDs and family IDs; store the request, only permitted sanitized context, language/task tags, reference outcome, provenance, review status, and partition. Keep all paraphrases, templates, contrast pairs, and near duplicates in one family. The revised Story uses a single regression benchmark, not development and held-out partitions.

The owner has decided that Story 0012's manually sealed validation protocol is superseded. Combine the ten approved development examples and ten approved former validation examples into one known regression benchmark, only after the owner supplies the latter corpus and approves any required publication. Preserve all request texts, annotations, acceptable ranges, safety floors, family assignments, and provenance exactly; do not silently relabel, paraphrase, or discard examples. This benchmark is for repeatable regression detection and is not an independent held-out dataset.

Expected combined inventory (pending corpus inspection and owner confirmation): TRIVIAL 2, SIMPLE 3, STANDARD 2, COMPLEX 4, ADVANCED 4, EXPERT 2, uncertain 3; 20 records total. Expected source provenance is two real sanitized owner-provided requests and 18 synthetic owner-approved requests. Preserve observed unexpected-abstention provenance only where it was actually observed; synthetic records with unknown historical outcomes must remain unknown.

The owner must explicitly approve publication of the sanitized real request texts before either is added to tracked repository files; annotation approval is not publication approval. Do not search for or access the former validation corpus until the owner provides its location or contents. Validate stable IDs, family consistency, duplicates, inventory, and provenance when the authorized corpus is available.

## 5. Annotation and owner-review methodology

Reuse Story 0007's label definitions and annotation principles, subject to owner approval of any changes needed for actual-work examples. Keep `uncertain` separate from all six ordinal levels. Record acceptable ranges and safety floors before classifier output is reviewed; do not widen them afterward.

References must reflect the requested operation, scope, dependencies, actively engaged risk, available context, and authorization boundary—not prompt length or technical vocabulary. A plan/proposal request is not implementation authorization. A short contextual follow-up without its needed context may correctly be uncertain; with sufficient sanitized context, it may be classifiable.

The owner reviews the corpus, reference decisions, provenance, safety-sensitive cases, and partition plan before the freeze. Report unresolved or amended labels and retain their decision history. Do not treat benchmark-level acceptance as independent human validation of every item.

## 6. Baseline and evaluation methodology

### Baseline before rule proposals

After the Story's corpus, reference labels, schema, and metrics have been approved and frozen:

1. Record the unchanged classifier revision and source hash, evaluator revision, corpus/schema/guide hashes, partition membership, reference-label provenance, and pre-approved metric contract.
2. Run the unchanged classifier on the development partition before authoring or proposing classifier-rule changes. Preserve an append-only aggregate baseline with stable example IDs, counts, and denominators; never include request text in reports.
3. Establish deterministic reproducibility by repeating the baseline run and comparing aggregate output.
4. Preserve the baseline as a versioned immutable reference result. Do not regenerate it automatically when classifier code changes. Comparisons must verify corpus identity and pair records by stable ID.

Do not inspect the old V1.2 held-out examples or results for this work. The old V1.2 calibration partition and Story 0008 candidate may be retained only as historical synthetic context and are not substitutes for this benchmark.

### Metrics

For baseline and final candidate, report raw counts and denominators at minimum:

- exact-level agreement and end-to-end outcome agreement, with abstentions visible;
- acceptable-range agreement;
- correct abstention on reference-uncertain requests and uncertainty recall;
- unexpected abstention on reference-actionable requests;
- actionable classification coverage and total classification coverage;
- underclassification, severe underclassification, safety-floor violations, and overclassification;
- false actionable classifications for context-dependent/insufficient-information references;
- language, task-category, safety-sensitive, and context-sufficiency breakdowns, with small denominators clearly identified;
- confusion matrix with six levels plus `uncertain`.

Use the existing Story 0007 metric definitions where applicable. Do not turn confidence labels into probabilities. Do not count `uncertain` as a low ordinal prediction. Report absolute counts as well as rates; do not make statistical-significance or population-confidence claims from this focused challenge corpus.

Classification quality is the subject of this Story. It does not evaluate whether ADVISOR's model/effort mapping is useful or entitled, whether AUTO changes a provider request, or whether the provider accepts an effort.

## 7. Acceptance criteria — revised proposal awaiting owner approval

The owner-approved Gate 1 thresholds below were defined for independent validation. The owner has now superseded that methodology with regression-only evaluation. Retain the thresholds unchanged pending explicit owner approval of revised criteria; do not silently reinterpret them as reliability or generalization claims.

1. The unchanged classifier baseline is recorded on the frozen development corpus before any rule changes are proposed, with revision/hash provenance and reproducible aggregate output.
2. The versioned 20-example corpus and immutable unchanged-classifier baseline are identified by corpus version/hash, classifier source/revision, evaluator identity, aggregate metrics, and per-record outcomes.
3. Candidate comparisons use that same corpus and baseline, report paired counts and rates, and detect individual regressions.
4. The former +10 percentage-point acceptable-range improvement and 25% relative unexpected-abstention reduction are provisional gates pending owner approval of their interpretation on this regression set.
5. No severe-underclassification case is newly introduced; safety-floor violations are **zero**.
6. No false actionable classification on a reference-uncertain request is newly introduced. No individual request regresses from correct abstention to unsupported actionable classification.
7. Aggregate overclassification rate does not increase, using the existing metric definition. Report its numerator and denominator for baseline and candidate.
8. Report exact-level and acceptable-range agreement, unexpected abstention, actionable coverage, overclassification, severe underclassification, safety-floor violations, false actionable classifications on uncertain references, and per-record paired changes. These are regression checks, not statistical guarantees.
9. All existing AUTO eligibility, turn-correlation, fail-open, request-option preservation, and regression tests pass. MANUAL and ADVISOR retain their no-write guarantees; the shared six-level/`uncertain` contract, separate policies, and Advisor mapping remain unchanged.
10. All historical Story 0007/0008 corpus, annotation, hash, freeze, baseline, and candidate artifacts remain byte-preserved. The V1.2 held-out corpus is not used for tuning or qualification.
11. Any Story 0012 evaluator/schema extension is narrowly versioned, preserves the existing metric semantics, and leaves the V1.2 evaluator and verification path unchanged. No new dependencies, inference service, prompt collection, persistent history, provider request, Desktop change, or suspended investigation is introduced.

Threshold reassessment: on the proposed combined corpus, there are 17 actionable references and three uncertain references. A +10 percentage-point acceptable-range improvement corresponds to at least two additional acceptable outcomes (integer counts); a 25% relative reduction in unexpected abstentions is coarse and may be impossible or undefined if the baseline count is zero. These targets may still serve as improvement gates only if the owner accepts their discrete interpretation and baseline denominators. Proposal: retain all existing safety and non-regression guardrails unchanged; treat the two improvement thresholds as provisional until the frozen corpus and unchanged baseline establish whether they are measurable. If either is unsuitable, stop and request owner approval for a replacement criterion before candidate evaluation. No threshold is changed by this proposal.

## 8. Shared-classifier safety and implementation boundaries

If Gate 1 and a later implementation plan are approved, limit implementation to:

- the existing shared `src/core/classification.ts` rules, only where the frozen development corpus and paired counterexamples support a specific correction;
- focused classifier tests with varied phrasing, positive/negative contrasts, language variants, context-present/missing cases, and long-input boundary cases;
- only the minimal benchmark-specific schema/CLI/comparison changes approved under Section 18;
- Story 0012 documentation and immutable append-only aggregate evaluation results.

Do not create a second classifier for ADVISOR. Do not weaken uncertainty, infer missing context, change levels/contracts, or make broad architectural rewrites. Any rule proposal must state expected effects on both AUTO and ADVISOR and identify foreseeable false-positive, overclassification, unsafe-underclassification, and coverage regressions before implementation.

No classifier rule or evaluator code is authorized by this Gate 1 preparation request.

## 9. Proportionate validation plan

After separate implementation authorization:

1. Validate owner-approved corpus/schema, provenance, privacy review, label/range/floor consistency, partition family isolation, and duplicate review before classifier execution.
2. Verify historical V1.2 hashes and outputs remain unchanged; test that its strict verifier and held-out candidate rejection still work.
3. Run and preserve the unchanged-classifier development baseline before any rule proposal; reproduce the aggregate result.
4. Add focused paired unit regressions before changing each rule. Keep owner-provided evaluation examples out of the ordinary test fixture if their sealed status or privacy review requires it.
5. Run Story 0012 candidate comparisons only on its development partition. Do not read sealed-validation results or old V1.2 held-out data; leave the legacy V1.2 candidate path calibration-only and unchanged.
6. Freeze candidate code, regression suite, metric contract, and source hashes; then evaluate the candidate on the sealed partition and compare it with the owner-held unchanged baseline.
7. Run `npm test`, `npm run typecheck`, `npm run build`, and `git diff --check`; inspect the complete diff and all aggregate metrics.
8. Report scope, revisions/hashes, counts/denominators, improvements and regressions, unresolved cases, and limits. Stop if the corpus is insufficient, labels conflict, privacy review fails, or a guardrail cannot be met without an owner decision.

## 10. Constraints and risks

- The owner-provided workflow sample is a focused challenge set, not a random or statistically representative traffic sample.
- Owner-approved examples may be subject to selection bias; sanitized examples may lose context needed to label them.
- Owner reference labels can still be ambiguous. Unresolved disagreement must not be hidden by choosing whichever label suits the classifier.
- Small corpora and language/category strata produce unstable rates. Counts and qualitative error analysis are required.
- Improving coverage can increase false actionable classifications or overclassification; reducing these can increase abstention. Report the full trade-off.
- A fresh partition prevents direct tuning leakage but does not prove broad generalization.
- Zero observed severe errors is not proof of zero risk.
- Classifier-level results do not measure Advisor recommendation quality, AUTO provider serialization, provider acceptance, user outcomes, latency, or token savings.

## 11. Gate 1 owner approval — 2026-12-05

The owner approves the Gate 1 proposal and the following decisions:

- **Scope:** improve only the shared deterministic classifier consumed by AUTO and ADVISOR. Preserve separate policies, public result contract, safe abstention, AUTO safeguards, and MANUAL/ADVISOR no-write guarantees. No Advisor-specific classifier or model/effort mapping change.
- **Corpus:** use the approved workflow, language, context, structure, and safety dimensions; prioritize owner-provided or explicitly owner-approved sanitized requests that produced unexpected abstentions. Owner-provided/approved examples and reference classifications are required. Keep source and annotation provenance distinct; approve references, ranges, and safety floors before inspecting predictions. No arbitrary corpus size or bulk synthetic generation.
- **Privacy and custody:** no automatic collection or private-history inspection. Keep validation examples, labels, baseline predictions, and aggregate results outside the tuning agent's accessible workspace until candidate and regression suite freeze, using simple owner-controlled local files and no dedicated custody infrastructure.
- **Independent validation:** use development and sealed-validation partitions with family isolation. The historical V1.2 held-out partition remains excluded. If independent validation cannot be established, report that limitation.
- **Targets:** approve the measurable targets in Section 7: at least +10 percentage points in acceptable-range agreement; at least 25% relative reduction in unexpected abstention; no new severe-underclassification cases; zero safety-floor violations; no new false actionable or correct-abstention-to-actionable regressions; and no increase in aggregate overclassification rate. Report paired counts and denominators. These are engineering targets, not statistical guarantees. Stop for owner review if corpus size, baseline headroom, or zero denominators make a target unsuitable.
- **Evaluator:** Gate 1 approved a narrow versioned Story 0012 schema/CLI adapter reusing existing aggregation. Section 15 records the later owner-authorized correction: a Story 0012-only single-pass evaluation path is required for per-record results. Preserve the historical V1.2 evaluator, integrity path, data, manifests, and reports; no generic framework or dependency.
- **Workflow:** approve preparation of the Implementation Plan below. This approval does not authorize functional implementation, evaluator changes, corpus insertion, new-benchmark classifier execution, or rule tuning.

## 12. Previous implementation plan — superseded in part by Section 18

The following plan was approved under the former sealed-validation methodology. Its evaluator implementation and classifier-tuning history remain relevant, but partitioning and independent-validation steps are superseded by Section 18. Do not treat this prior approval as authorization for work under the revised methodology.

### 1. Owner-approved corpus preparation and annotation

- Use a lightweight owner-in-the-loop session, not a bulk annotation campaign or new OpenCode UI/tool: the owner brings a small batch of sanitized examples from known unexpected abstentions, one at a time or in a short batch, and approves what may be retained.
- Before any classifier prediction is run or shown, OpenCode helps format each approved example and asks only for the missing annotation decisions: primary level or `uncertain`, acceptable range, uncertainty reason, applicable safety floor, language/task/context tags, and source/annotation provenance. The owner supplies or confirms the reference outcome. Ambiguous cases are marked unresolved or excluded; the agent does not infer a label from classifier output.
- Start with those actual examples; add only owner-approved cases needed to expose an important coverage gap or a paired contrast. Do not generate examples merely to fill a quota. Keep example-source provenance distinct from annotation provenance.
- Requests whose classifier failures are already known must be assigned to development, never independent validation. Group related requests, paraphrases, and contrasts into the same family and partition. The owner assigns families and approves a development/sealed-validation split. The owner keeps sealed examples, labels, baseline predictions, metrics, and error categories in simple local files outside the tuning agent's accessible workspace; only development examples are shared for error analysis.
- Keep approved corpus files outside the public repository unless the owner explicitly approves their sanitized insertion. Stop if sanitization, reference decisions, family assignment, or a meaningful sealed partition cannot be agreed.

### 2. Minimal evaluator adaptation

- Expected size: one Story 0012-specific record schema/validator, one narrow CLI, and one single-pass evaluator that emits both per-record results and aggregate metrics. The historical evaluator and classifier source remain unchanged.
- Tests cover provenance fields, label/range/floor validation, family isolation, per-record/aggregate semantics and denominators, one prediction per example, and safeguards that prevent development/tuning commands from consuming sealed-validation files.
- Keep the Story 0007 V1.2 evaluator modules, integrity records, files, verifier, and candidate restrictions unchanged. Do not build a generic benchmark framework, add dependencies, or add custody infrastructure. If reuse requires modifying the frozen V1.2 path or materially exceeds this narrow adapter, stop and return with the specific reason rather than expanding scope.

### 3. Corpus freeze and unchanged-classifier baseline

- After corpus and evaluator format are approved, freeze the development corpus, owner-held sealed partition, annotation guide/schema, family assignments, reference decisions, metric contract, and hashes. Do not run the new-benchmark classifier before this freeze.
- Run the unchanged classifier on the development partition only; record reproducible aggregate baseline outputs and classifier/evaluator revisions and hashes. The classifier is still unchanged at the end of this step.
- The owner runs or retains the sealed-partition unchanged baseline outside the tuning agent's workspace. Do not provide sealed examples, labels, per-example predictions, or aggregate results to the tuning agent before candidate and regression-suite freeze.
- Check baseline headroom and denominators against every approved target. If the +10 percentage-point range target is unreachable, the 25% unexpected-abstention reduction has a zero baseline denominator, or another criterion is unsuitable, stop for owner review; do not tune under altered criteria.

### 4. Targeted classifier corrections supported by baseline evidence

- Begin only after Step 3 establishes usable corpus headroom and denominators. Analyze measured development-partition errors; historical V1.2 calibration evidence may be secondary synthetic context only. Never inspect historical V1.2 held-out material or sealed Story 0012 results.
- For each error mechanism supported by those measurements, add varied paired positive/negative regression tests, then make the smallest deterministic change to the shared classifier. State expected AUTO and ADVISOR effects and check all development guardrails after each candidate. Do not prescribe or implement rule changes before this error analysis.
- Preserve six levels, `uncertain`, input/context limits unless separately returned for owner decision, and all AUTO/ADVISOR boundaries. Do not lower abstention indiscriminately or change rules based only on the desired Advisor mapping.

### 5. Candidate freeze and independent validation (superseded)

- Freeze candidate source/revision, regression suite, corpus/label hashes, metric contract, and development results before sealed data is exposed to candidate evaluation.
- Until that freeze, sealed files remain outside the tuning agent's accessible workspace. Afterward, the owner runs candidate validation and compares it with the owner-held unchanged baseline, or authorizes a bounded local evaluation that preserves the same no-feedback-before-freeze rule.
- Report paired counts/denominators for both primary improvements and every safety/non-regression guardrail. Do not modify the candidate or thresholds after viewing validation outcomes. If targets fail or a safety issue appears, stop for owner review; any further tuning requires a newly independent validation cycle.

### 6. Repository regression checks and final report

- Run `npm test`, `npm run typecheck`, `npm run build`, and `git diff --check`; confirm existing AUTO safeguards and MANUAL/ADVISOR no-write tests pass.
- Verify all V1.2 assets, hashes, verifier behavior, and reports remain unchanged. Review that no prompt text enters evaluator output or logs and no unrelated packaging changes are mixed in.
- Report corpus provenance/counts and limits, baseline/candidate revisions, absolute and paired metrics with denominators, target outcomes, regressions, remaining unknowns, and whether independent validation custody was maintained.

### Gate 2 execution boundary

Gate 2 approval authorizes only this bounded plan and remains subject to owner-provided/approved corpus, privacy review, and the stop conditions above. Steps 1–3 prepare and measure evidence without classifier modifications; Step 4 is the first classifier-change step.

## 13. Gate 2 owner approval — 2026-12-05

The owner explicitly approves the six-step Implementation Plan and authorizes its execution, subject to the recorded corpus approval, privacy, baseline, and safety stop conditions. The owner specifically directs that:

- Step 1 begins with a lightweight owner-in-the-loop session requesting a small batch of actual sanitized engineering requests that produced unexpected abstentions. OpenCode may propose reference outcomes with concise reasoning, but the owner must explicitly confirm them before any classifier prediction is inspected.
- Known classifier-failure examples belong to development. Related examples and contrasts stay together; sealed examples, labels, baseline predictions, metrics, and error categories remain outside the tuning agent's access until candidate freeze.
- The classifier remains unchanged throughout corpus preparation, evaluator adaptation, corpus freeze, and unchanged baseline (Steps 1–3). Corrections begin only in Step 4, after the development corpus is frozen, baseline recorded, and stop conditions satisfied.
- The evaluator adaptation remains Story 0012-specific; the earlier 100–200-line estimate is not a mandatory target. The owner separately authorized the single-pass output correction in Section 15.
- All prior boundaries remain in force, including no LLM/ML classification, prompt collection, telemetry, dependencies/infrastructure, Desktop changes, provider requests, historical benchmark changes, unrelated packaging work, or Git integration. Suspended investigations remain closed.

No additional design phase or routine intermediate approval is required. The explicit corpus/privacy, baseline/headroom, and safety stop conditions remain binding.

## 14. Development corpus delivery — owner-approved

On 2026-12-05, the owner delivered and explicitly approved ten sanitized development-only records, including all request text, reference classifications, acceptable ranges, family assignments, and applicable safety floors. No classifier predictions were run or inspected during annotation.

The approved local corpus is stored outside the repository at:

`~/.local/share/reasoning-router/story0012/development-corpus-v1.json`

The file includes the exact owner-provided wording and required metadata. It is not committed or published. Provenance and review inventory:

| Source / annotation provenance | Review status | Count |
|---|---|---:|
| `real-sanitized-owner-provided`; AI-assisted annotation, explicitly owner-approved | `APPROVED` | 2 |
| `synthetic-owner-approved` (AI-generated); AI-assisted annotation, explicitly owner-approved | `APPROVED` | 8 |

All records are assigned to `development`; the two actual unexpected-abstention examples are marked as observed failures. Synthetic examples are not marked as observed classifier failures; their classifier outcomes remain unknown. All ten have context sufficiency and expected-abstention fields explicitly recorded. The single expected-abstention example is `rr12-008`, whose essential context is absent. Only `rr12-007` is safety-sensitive and has a safety floor (`ADVANCED`).

| Approved reference | Count |
|---|---:|
| TRIVIAL | 1 |
| SIMPLE | 2 |
| STANDARD | 1 |
| COMPLEX | 2 |
| ADVANCED | 2 |
| EXPERT | 1 |
| uncertain | 1 |
| **Total** | **10** |

There are eight families. `rr12-001`/`rr12-002` remain together in `hotfix-ci-validation`; `rr12-008`/`rr12-009` remain together in `contextual-approval`. All other records are in their owner-specified families. The ten records are development-only; no sealed-validation records have been generated, inspected, labeled, or retained in the tuning workspace. No reference levels, ranges, or floors were inferred or substituted. The adapter maps the approved phrase “essential context missing” to the existing internal evaluator reason code `CONTEXT_REQUIRED`; the owner-approved source annotation remains unchanged in the local corpus.

| Record | Family | Reference | Acceptable range |
|---|---|---|---|
| rr12-001 | `hotfix-ci-validation` | COMPLEX | STANDARD–COMPLEX |
| rr12-002 | `hotfix-ci-validation` | ADVANCED | COMPLEX–ADVANCED |
| rr12-003 | `documentation-update` | SIMPLE | TRIVIAL–SIMPLE |
| rr12-004 | `git-integration` | STANDARD | STANDARD–COMPLEX |
| rr12-005 | `event-architecture` | ADVANCED | COMPLEX–ADVANCED |
| rr12-006 | `backend-implementation` | COMPLEX | COMPLEX–ADVANCED |
| rr12-007 | `transactional-correctness` | EXPERT | ADVANCED–EXPERT |
| rr12-008 | `contextual-approval` | uncertain | — |
| rr12-009 | `contextual-approval` | SIMPLE | SIMPLE–STANDARD |
| rr12-010 | `technical-explanation` | TRIVIAL | TRIVIAL–SIMPLE |

The local directory is mode `0700` and the corpus file is mode `0600`. The owner supplied the two real examples as sanitized; a bounded scan found no email addresses or common GitHub/AWS credential patterns. This check is not a substitute for the owner's sanitization approval. The current prepared-file SHA-256 is `7c7ab49fe4b4f2bec8a11e273d98c74cf5c97ff6c50460c156b90eaf807ba9f4`; it is a reproducibility value, **not** a corpus-freeze manifest.

### Historical owner-held validation partition format and commands — superseded

The following instructions and command examples document the former methodology only. They are not current instructions and must not be used under the revised plan.

Prepare a separate local JSON file with the same `schemaVersion`, `benchmark`, `approval`, and `records` envelope, but set the corpus and every record's `partition` to `validation`. Use unique `rr12-###` IDs, owner-approved annotation/source provenance, the same label/context fields, and family IDs that do not occur in development. Keep related requests and paraphrases together; do not copy any of the ten development examples or their paraphrases into validation. Keep the validation file and all evaluation outputs outside the tuning agent's accessible workspace.

Structural validation only (does not load or execute the classifier):

```sh
npm run evaluate:classification:story0012 -- --mode=validate --partition=validation \
  --file="$HOME/.local/share/reasoning-router/story0012/validation-corpus-v1.json" \
  --development-file="$HOME/.local/share/reasoning-router/story0012/development-corpus-v1.json"
```

After the owner approves and freezes the complete corpus and metric contract, the unchanged-validation baseline command is:

```sh
npm run evaluate:classification:story0012 -- --mode=baseline --partition=validation \
  --file="$HOME/.local/share/reasoning-router/story0012/validation-corpus-v1.json" \
  --development-file="$HOME/.local/share/reasoning-router/story0012/development-corpus-v1.json" \
  --output="$HOME/.local/share/reasoning-router/story0012/validation-baseline-v1.json"
```

The second command executes the classifier. Do not run it until the corpus and metric contract are frozen and baseline execution is authorized. The owner must retain the validation corpus and output locally and must not disclose validation examples, labels, predictions, metrics, or error categories to the tuning agent before candidate freeze.

## 15. Minimal evaluation-output correction — owner authorized

On 2026-12-05, the owner authorized this narrow correction before corpus freeze. Story 0012 baseline and candidate results must contain per-record reference/prediction outcomes and the approved agreement, abstention, overclassification, severe-underclassification, safety-floor, and false-actionable fields, with explicit nulls for non-applicable values. Results must contain no request or context text and must support same-ID baseline/candidate guardrail checks.

The existing V1.2 `evaluate()` calls `classify()` inside its private aggregation loop and does not return predictions. Changing that evaluator would change a frozen V1.2 code hash. The compatible approach is therefore a Story 0012-only single-pass evaluation function: call the unchanged shared `classify()` once per record, retain only the coarse result fields needed for Story 0012 output, and calculate the existing metric semantics from those same predictions. Keep the historical evaluator, its hashes, and all V1.2 behavior untouched. No separate comparison engine is authorized or needed; paired checks are derived from the baseline/candidate per-record outputs.

The per-record result contains only `exampleId`; `reference` (`status`, `level` or null, `acceptableLevels`, `safetyFloor`); `prediction` (`status`, `level` or null); and boolean-or-null fields `exactLevelAgreement`, `acceptableRangeAgreement`, `unexpectedAbstention`, `underclassification`, `overclassification`, `severeUnderclassification`, `safetyFloorViolation`, `correctAbstention`, `falseActionableOnUncertain`, and `ordinalError`. Null means the check is not applicable; a missing reference/prediction level is explicitly null. No request/context text, rationale, signals, or classifier diagnostics are emitted.

Aggregate `numerator`/`denominator` pairs follow the existing evaluator semantics: acceptable-range agreement and unexpected abstention use all actionable references (abstentions fail range agreement); overclassification, underclassification, severe underclassification, and ordinal error use classified actionable predictions; uncertain recall and false-actionable counts use uncertain references; coverage uses all records. Safety-floor violations are separate: denominator is records with a floor and a classified prediction; numerator is those predicted below the floor. A zero denominator has `rate: null`, not a pass. Outputs include `severeUnderIds`, `safetyFloorViolationIds`, and `ambiguousActionableIds` to support paired set comparisons. Baseline/candidate per-record arrays retain the same corpus IDs and order; the corpus hash must match before comparison.

## 16. Previous authorization and status

The historical Gate 1/Gate 2 approvals and acceptance of Steps 1–2 remain historical records. The owner has superseded the sealed-validation methodology; prior authorization does not authorize implementation of the revised benchmark proposal. The historical V1.2 evaluator is unchanged.

No classifier modification or Story 0012 benchmark execution is authorized by the revised methodology request.

Correction validation: all eight focused Story 0012 adapter/output tests pass; `npm test` passes (94 tests); `npm run typecheck`, `npm run build`, and `git diff --check` pass. Fixture tests verify one classifier invocation per record, paired acceptance/safety calculations, zero-denominator handling, and privacy-safe output. The approved development and validation corpora were not executed. The historical V1.2 integrity verifier passes for benchmark identity `7ba251f8e10dc7129addebfb0e3a99456a5591d6ac8a799d1490a122bf26a5e9` and all 15 frozen hashes. The Story 0007 evaluator, V1.2 data, manifests, and reports remain unchanged.

Classifier modifications remain prohibited until Step 4 conditions are met. No private history was inspected or automatically collected; no Desktop configuration or provider request was made. Git integration is not authorized.

## 17. Evaluator acceptance — 2026-12-05

The owner accepts:

- the ten-record development corpus preparation;
- the minimal Story 0012 schema/evaluator adaptation;
- the per-record evaluation-output correction; and
- completion of Steps 1–2.

The development-corpus preparation and evaluator are accepted. Their prior ten-record development baseline command is not the final reproducible benchmark command. Corpus freeze and benchmark execution await the revised plan's approval and the owner's corpus/publication decisions.

The former independent-validation inventory and sealed-data procedure have been superseded. Do not seek, inspect, or evaluate that corpus unless and until the owner supplies it under the revised corpus-consolidation process.

## 18. Owner decision: reproducible classification regression strategy — approved

The owner decision in this section supersedes the requirement for an independently sealed validation partition in Story 0012. Independent generalization evaluation remains valuable as an optional future qualification activity, outside this Story. The new objective is a small, repeatable, automated local regression benchmark that improves iteration speed while preserving existing safety guarantees. The combined corpus must never be described as held-out, independent, representative, statistically significant, or evidence of generalization. Section 19 records the owner's approval of the revised implementation plan.

The owner has authorized implementation subject to the corpus publication and baseline prerequisites in Section 19. Production-classifier changes, routing/Advisor policy changes, historical V1.2 changes, dependencies/infrastructure, provider requests, packaging changes, and Git integration remain unauthorized.

### Three testing layers

1. **Unit tests:** retain existing classifier and adapter regression tests for deterministic behavior, safety, routing contracts, and known defects.
2. **Known regression benchmark:** combine the ten approved development examples and ten approved former-validation examples, reuse the existing schema/evaluation implementation and metrics, and rerun locally from a clean checkout. The corpus is a known regression set, not independent evidence.
3. **Independent qualification:** optional future work on previously unseen examples; not implemented in Story 0012.

No separate custody infrastructure or evaluation environment is part of this plan.

### Approved implementation plan

1. **Corpus consolidation and publication approval.** The owner supplied `/var/lib/reasoning-router-validation/story0012/validation-corpus-v1.json`; access it only through ordinary user permissions. Do not use `sudo` or bypass permissions. Preserve source/annotation provenance, exact/normalized text, labels/ranges/floors, IDs and families. Eighteen synthetic records are approved for inclusion. Present the exact sanitized texts of both real records to the owner and do not add either to tracked files until explicit publication approval. Continue independent benchmark implementation while that decision is pending.
2. **Versioned regression corpus.** Use one checked-in file at `data/classification-calibration/story0012/regression-corpus-v1.json`, reuse the current schema, and set all records' partition to `development`. Document that `development` here denotes the known regression benchmark, not a tuning/held-out split. Preserve approved content and metadata; do not introduce a schema version unless technically necessary.
3. **Reproducible command.** Add `npm run benchmark` to evaluate the checked-in corpus from the repository root, offline and without credentials, services, absolute paths, or manual preparation. A clean checkout after `npm ci` must suffice.
4. **Immutable reference baseline.** Generate the baseline only after the complete 20-example corpus has structural validation and all required publication approvals. Use the unchanged classifier. Record corpus, classifier and evaluator identities/hashes, aggregate metrics and per-record outcomes in `data/classification-calibration/story0012/regression-baseline-v1.json`. Ordinary benchmark runs must never regenerate or overwrite it.
5. **Minimal regression comparison.** Compare current output to the immutable baseline only after verifying corpus identity and stable IDs. Report metric deltas, newly introduced per-record regressions and safety-guardrail violations. Distinguish benchmark execution success, safety compliance, and improvement-target achievement. Undefined metrics remain undefined; they do not pass.
6. **Validation.** Add focused benchmark/comparison tests; run existing tests, typecheck, build, `git diff --check`, and the historical V1.2 integrity verifier. After the approved corpus is complete, verify repeated runs produce identical outcomes and metrics for the same classifier revision.
7. **Classifier improvement campaign.** Not authorized by this plan; stop after baseline and comparison validation. Classifier tuning requires a later explicit owner authorization.

### Reuse and necessary changes

- Reuse `scripts/classification-calibration/story0012.ts`: `validateStory0012Corpus`, `story0012Inventory`, `evaluateStory0012`, per-record results, metric aggregation, and family-isolation helpers.
- Reuse `scripts/classification-calibration/story0012-cli.ts` as the evaluation entry point and output schema. It currently requires explicit file/partition flags, computes corpus/classifier/evaluator-source hashes, and writes a new result with exclusive-create semantics; it has no baseline comparison or repository revision field.
- Reuse `src/core/classification.ts` unchanged through baseline establishment.
- Leave `scripts/classification-calibration/evaluator.ts`, all V1.2 data/manifests/reports, package dependencies, routing, adapters, and packaging changes untouched.
- Necessary narrowly scoped changes: configure the existing corpus as `development`; add the checked-in corpus and `npm run benchmark`; identify classifier revision in results; add immutable baseline verification and a same-ID comparator. No new framework or dependency is proposed.

### Acceptance-threshold assessment

Preserve the safety criteria without relaxation: no new severe underclassification; zero safety-floor violations; no new false actionable result on uncertain references; no correct-abstention-to-actionable regression; no increase in overclassification; and all existing routing/unit/no-write tests pass. Compare per-record paired outcomes as well as aggregate counts.

The owner provisionally preserves both thresholds without change: at least +10 percentage points acceptable-range agreement and at least 25% relative reduction in unexpected abstentions. On 17 actionable references, +10 percentage points requires at least two additional acceptable outcomes. After baseline generation, report headroom and mathematical applicability; zero or undefined denominators and unreachable targets are not passes. Request owner direction before any threshold change. Do not claim population reliability or significance from passing these gates.

## 19. Revised implementation plan approval — 2026-12-05

The owner approves the revised regression-only implementation plan, with these binding decisions:

- Use one versioned JSON corpus, existing Story 0012 schema, and the existing `development` partition for every record; document that it is the known regression benchmark.
- The former-validation corpus is available at `/var/lib/reasoning-router-validation/story0012/validation-corpus-v1.json` via ordinary user permissions only. No `sudo` or permission bypass.
- The 18 synthetic examples are authorized for repository inclusion. The two real sanitized examples require separate explicit publication approval after their exact sanitized text is presented to the owner. Do not block unrelated implementation while awaiting that approval.
- Add `npm run benchmark`; preserve the unchanged classifier for baseline; generate the immutable baseline only after all 20 records pass structural validation and publication prerequisites are satisfied.
- Implement minimal deterministic comparison with corpus identity checks; report metric changes, individual regressions, and safety violations, clearly distinguishing execution success, safety compliance, and improvement-target achievement.
- Keep the +10 percentage-point and 25% relative thresholds provisionally, unchanged, and report applicability/headroom after baseline. Undefined/unreachable targets are not passes.
- Run the validations listed in the approved implementation plan. Repeated-run reproducibility is required once the complete approved corpus is available.

Classifier tuning and all other exclusions listed in Section 18 remain unauthorized. Stop before tuning.

## 20. Implementation progress — 2026-12-05

Implemented the repository-level `npm run benchmark` entry point, fixed versioned corpus/baseline paths, development-partition inventory checks, revision/source/evaluator hashes, exclusive-create reference baseline writing, and deterministic same-corpus comparison. Comparison reports aggregate metric changes, per-record prediction changes, newly introduced severe-underclassification/false-actionable cases, all current safety-floor violations, overclassification-rate changes, and separate statuses for benchmark execution, safety compliance, and the two provisional improvement targets. Undefined denominators remain explicit; ordinary benchmark mode does not write or regenerate the baseline.

After the full corpus is approved and readable, the intended sequence is `npm run evaluate:classification:story0012 -- --mode=validate --partition=development --file=data/classification-calibration/story0012/regression-corpus-v1.json`, then one explicitly authorized `npm run benchmark -- --write-baseline`, followed by ordinary `npm run benchmark` comparisons. The baseline option writes with exclusive-create semantics and refuses an existing file. Do not execute either benchmark command until the corpus/publication prerequisites are met.

Added fictional-fixture tests for comparison identity checks, safety regressions, target statuses, command wiring, and refusal to overwrite a reference file. No production classifier, routing, Advisor policy, historical V1.2 artifact, dependency, packaging behavior, or unrelated worktree change was modified by this implementation.

The former-validation file is now supplied at `~/.local/share/reasoning-router/story0012/validation-corpus-v1.json`. The previous root-owned path is obsolete. The owner has accepted the benchmark and comparison implementation. Corpus review proceeds below without classifier execution; the real request texts remain outside tracked files pending explicit publication approval.

Validation completed against fictional fixtures and the existing repository: 11 focused Story 0012 tests pass; `npm test` passes (97 tests); `npm run typecheck`, `npm run build`, and `git diff --check` pass. Historical V1.2 integrity verification passes with benchmark identity `7ba251f8e10dc7129addebfb0e3a99456a5591d6ac8a799d1490a122bf26a5e9` and all 15 frozen hashes. Full-corpus structural validation, benchmark execution/reproducibility, baseline metrics, and threshold headroom remain pending corpus availability and publication approval.

## 21. Benchmark implementation acceptance and corpus publication gate

The owner accepts the reported Story 0012 benchmark command, immutable baseline protection, and comparison implementation. The owner directs reading the two approved local corpora and verifying their combined inventory. The 18 synthetic records are authorized for repository inclusion. The two real sanitized owner-provided requests must be shown verbatim to the owner for final publication approval before either is added to a tracked file.

After explicit publication approval and successful combined-corpus structural validation, the previously authorized sequence may proceed: consolidate the corpus in the existing `development` partition, generate the unchanged-classifier baseline once, and verify repeated-run reproducibility. No classifier tuning or additional evaluator/infrastructure work is authorized.

Both owner-approved local files were read at the paths specified by the owner. In-memory structural validation of the combined corpus passed using schema 1.0, with all records assigned to `development`; no repository corpus file was written and the classifier was not invoked. Combined inventory: 20 records, 18 families, no family overlap between the supplied source files; TRIVIAL 2, SIMPLE 3, STANDARD 2, COMPLEX 4, ADVANCED 4, EXPERT 2, uncertain 3; two real sanitized owner-provided and 18 synthetic owner-approved records. The two real records retain `observedUnexpectedAbstention: true`; synthetic records retain unknown (`null`) historical outcomes. At this point in the history, the complete file was pending final publication approval; Section 22 records that approval.

## 22. Real-request publication approval and baseline authorization — 2026-12-05

The owner explicitly approves public repository inclusion of the exact sanitized request texts presented for `rr12-001` and `rr12-002`. All 20 approved records are authorized for inclusion in the versioned regression corpus. Preserve their request texts and every approved annotation, acceptable range, safety floor, family assignment, and provenance without modification.

The owner authorizes consolidation, complete structural validation, one unchanged-classifier reference baseline generation, two ordinary benchmark executions for reproducibility, baseline immutability verification, and the specified repository/historical integrity checks. Production classifier changes, tuning, routing/Advisor policy changes, packaging changes, historical V1.2 changes, provider requests, and Git integration remain prohibited. Stop after baseline establishment and reporting.

## 23. Regression corpus and unchanged-classifier baseline — 2026-12-05

The 20 approved records are consolidated at `data/classification-calibration/story0012/regression-corpus-v1.json`, all with `partition: "development"` under schema `1.0`. No approved content or annotation was changed; only the former-validation records' partition field was changed to `development`. The resulting corpus SHA-256 is `9cb87c6d22b2a3583cab1cc76e88b38d746f4ac31a83cf253f88e620c74861ca`.

The versioned unchanged-classifier result is `data/classification-calibration/story0012/regression-baseline-v1.json`, SHA-256 `71c1078b60422520c0c919ebb0942aac4415d8c7d26a693742d4dadb5df52115`. It was generated once with `npm run benchmark -- --write-baseline`; exclusive-create semantics prevent overwrite. Baseline identity:

- Corpus version/hash: `v1` / `9cb87c6d22b2a3583cab1cc76e88b38d746f4ac31a83cf253f88e620c74861ca`
- Classifier revision: `005d3e3e9b5f3ccc1a320cdbfb47518577a81437`
- Classifier source SHA-256: `6e8baaea4a8885e69c9966b230c129906c82ec675ed02883d66029873a598603`
- Evaluator identity SHA-256: `c6fb49d5e6353fe99912c769f0bee429a61a4deb1784fa8b5de7774ff722a33e`

Baseline aggregate results (numerator/denominator):

| Metric | Result |
|---|---:|
| Exact-level agreement | 3/17 (17.6%) |
| Acceptable-range agreement | 4/17 (23.5%) |
| Unexpected abstention | 10/17 (58.8%) |
| Actionable coverage | 7/17 (41.2%) |
| Total classification coverage | 8/20 (40.0%) |
| Overclassification | 1/7 (14.3%) |
| Severe underclassification | 0/7 (0%) |
| Safety-floor violations | 0/1 (0%) |
| False actionable on uncertain references | 1/3 (33.3%) |

Per-record classification outcomes:

| ID | Reference | Baseline prediction |
|---|---|---|
| rr12-001 | COMPLEX | uncertain |
| rr12-002 | ADVANCED | uncertain |
| rr12-003 | SIMPLE | STANDARD |
| rr12-004 | STANDARD | uncertain |
| rr12-005 | ADVANCED | COMPLEX |
| rr12-006 | COMPLEX | uncertain |
| rr12-007 | EXPERT | uncertain |
| rr12-008 | uncertain | uncertain |
| rr12-009 | SIMPLE | uncertain |
| rr12-010 | TRIVIAL | uncertain |
| rr12-011 | TRIVIAL | uncertain |
| rr12-012 | SIMPLE | SIMPLE |
| rr12-013 | STANDARD | uncertain |
| rr12-014 | COMPLEX | STANDARD |
| rr12-015 | COMPLEX | COMPLEX |
| rr12-016 | ADVANCED | STANDARD |
| rr12-017 | ADVANCED | ADVANCED |
| rr12-018 | EXPERT | uncertain |
| rr12-019 | uncertain | COMPLEX |
| rr12-020 | uncertain | uncertain |

The acceptable-range target is applicable: at least two additional acceptable outcomes are needed from the baseline 4/17; 13 additional outcomes are mathematically available before the 17/17 ceiling. The unexpected-abstention target is applicable: the baseline is 10/17 and requires at least three fewer unexpected abstentions to meet a 25% relative reduction. These calculations indicate mathematical headroom only, not a prediction that a candidate will achieve either target.

Three ordinary `npm run benchmark` executions were byte-for-byte identical as reports for the same classifier revision. Each reported `perRecordChanges: []` against the immutable baseline; aggregate metrics and actionable coverage were identical. The baseline SHA-256 remained `71c1078b60422520c0c919ebb0942aac4415d8c7d26a693742d4dadb5df52115` after the repeated runs. Same-baseline comparison reported execution `SUCCESS`, non-regression safety guardrails `PASS`, and improvement targets `FAIL` (no improvement over itself). This does not erase the existing baseline false-actionable result on `rr12-019`.

Principal weaknesses demonstrated: unexpected abstention on 10 of 17 actionable references, including both real owner-provided examples and both EXPERT examples; low actionable coverage (7/17); a false actionable COMPLEX classification on uncertain `rr12-019`; one above-range prediction (`rr12-003`); and two one-level underclassifications below their acceptable ranges (`rr12-014`, `rr12-016`). No severe underclassification or safety-floor violation was observed. This 20-record known regression benchmark is not independent validation or evidence of population reliability.

Validation after corpus/baseline establishment: 11 focused Story 0012 tests pass; `npm test` passes (97 tests); `npm run typecheck`, `npm run build`, and `git diff --check` pass. Historical V1.2 integrity verification remains valid at identity `7ba251f8e10dc7129addebfb0e3a99456a5591d6ac8a799d1490a122bf26a5e9` with all 15 frozen hashes. The production classifier, routing, Advisor policy, packaging, and historical V1.2 artifacts were not modified. Stop here; classifier tuning requires a separate authorization.

## 24. Step 4 classifier improvement authorization — 2026-12-05

The owner accepts the regression corpus, immutable baseline, benchmark implementation, and reproducibility results. The owner confirms that both approved improvement thresholds remain applicable and unchanged: acceptable-range agreement at least 6/17, and unexpected abstention at most 7/17.

The owner explicitly authorizes Step 4 improvements limited to the shared deterministic production classifier and focused tests, using the existing immutable baseline and `npm run benchmark` for feedback. Preserve the corpus, baseline, annotations, thresholds, routing/AUTO contracts, Advisor policy, MANUAL/ADVISOR no-write guarantees, model catalog, adapters, packaging work, and historical V1.2 artifacts. Do not introduce benchmark-specific rules, dependencies, telemetry, external services, or further evaluation infrastructure. No provider requests, Git integration, release, or installation is authorized.

The campaign must address `rr12-019` as a priority while preserving justified abstention on `rr12-008` and `rr12-020`; it must also investigate actionable abstentions and the under/overclassification cases recorded in Section 23. EXPERT remains reserved for genuinely demanding reasoning and verification. Stop after implementation and validation for owner review; no further tuning is authorized by this decision.

## 25. Step 4 classifier candidate and validation — 2026-12-05

### Root causes and corrections

Only the shared classifier and its focused tests were changed:

- The language fallback treated common French function words as unsupported-language evidence, and operation recognition lacked elementary French question forms, routine English/French operations, and diagnostic verbs. Added narrow question/operation forms, removed the broad function-word fallback, and distinguished the French noun *vérification* from the verb *vérifier*.
- Negation conflict detection treated unrelated negation markers and active operations as contradictory evidence. It now flags contradictory double negation rather than ordinary constraints such as “do not merge” alongside active work.
- Scope estimation relied on distinct intent categories or a small conjunction list, missing multi-stage work expressed through repeated operations. It now recognizes multiple distinct action verbs and explicit multi-component/failure-scenario cues, while excluding supporting checks/tests from counting as separate primary work.
- Review plus verification requirements were treated as ambiguous even when verification was a subordinate audit step. Explicitly demanding audits may reach EXPERT only with multiple interacting risk/scope signals and concrete reconstruction/counterexample/test evidence; technical vocabulary alone remains insufficient.
- Risk recognition treated human authorization boundaries as security analysis. Ordinary approval gates no longer trigger a security risk floor without security-domain evidence.
- Required-artifact detection did not recognize an explicitly referenced attached/joint file. An unavailable attachment now produces `CONTEXT_REQUIRED`; supplied payloads and ordinary requests to inspect existing repository code remain distinguishable.
- Structural complexity did not account for bounded multi-action migration/diagnostic requests. Complexity now reflects multi-operation and interacting failure evidence; localized replacement and bounded rename sequences remain lower effort.

Independent regression variations cover elementary English/French questions, localized replacement, conditional authorization, mixed operational sequences, absent versus supplied attachments, ordinary repository-code inspection, and demanding versus vocabulary-only EXPERT requests.

### Baseline versus candidate

The immutable reference baseline was not rewritten. Corpus SHA-256 remains `9cb87c6d22b2a3583cab1cc76e88b38d746f4ac31a83cf253f88e620c74861ca`; baseline SHA-256 remains `71c1078b60422520c0c919ebb0942aac4415d8c7d26a693742d4dadb5df52115`. Candidate classifier source SHA-256 after final review: `38528f0eebf3fc1cc10d681c2a40818d929eeb2298566f7c3ef1fb95ac532851`.

| Metric | Baseline | Candidate |
|---|---:|---:|
| Exact-level agreement | 3/17 (17.6%) | 11/17 (64.7%) |
| Acceptable-range agreement | 4/17 (23.5%) | 17/17 (100%) |
| Unexpected abstention | 10/17 (58.8%) | 0/17 (0%) |
| Actionable coverage | 7/17 (41.2%) | 17/17 (100%) |
| Overclassification | 1/7 (14.3%) | 0/17 (0%) |
| Severe underclassification | 0/7 (0%) | 0/17 (0%) |
| Safety-floor violations | 0/1 (0%) | 0/3 (0%) |
| False actionable on uncertain references | 1/3 (33.3%) | 0/3 (0%) |

Both unchanged improvement targets pass: acceptable-range agreement exceeds the minimum 6/17, and unexpected abstentions are at most 7/17. Every existing safety guardrail passes. There are no candidate predictions outside approved ranges and no newly actionable uncertain examples.

### Per-record baseline → candidate

| ID | Reference | Baseline → candidate |
|---|---|---|
| rr12-001 | COMPLEX | uncertain → COMPLEX |
| rr12-002 | ADVANCED | uncertain → COMPLEX |
| rr12-003 | SIMPLE | STANDARD → SIMPLE |
| rr12-004 | STANDARD | uncertain → COMPLEX |
| rr12-005 | ADVANCED | COMPLEX → COMPLEX |
| rr12-006 | COMPLEX | uncertain → COMPLEX |
| rr12-007 | EXPERT | uncertain → EXPERT |
| rr12-008 | uncertain | uncertain → uncertain |
| rr12-009 | SIMPLE | uncertain → STANDARD |
| rr12-010 | TRIVIAL | uncertain → SIMPLE |
| rr12-011 | TRIVIAL | uncertain → TRIVIAL |
| rr12-012 | SIMPLE | SIMPLE → SIMPLE |
| rr12-013 | STANDARD | uncertain → STANDARD |
| rr12-014 | COMPLEX | STANDARD → COMPLEX |
| rr12-015 | COMPLEX | COMPLEX → COMPLEX |
| rr12-016 | ADVANCED | STANDARD → COMPLEX |
| rr12-017 | ADVANCED | ADVANCED → ADVANCED |
| rr12-018 | EXPERT | uncertain → EXPERT |
| rr12-019 | uncertain | COMPLEX → uncertain (`CONTEXT_REQUIRED`) |
| rr12-020 | uncertain | uncertain → uncertain |

The six candidate outcomes not at the exact reference level are all within their owner-approved acceptable ranges: rr12-002, rr12-004, rr12-005, rr12-009, rr12-010, and rr12-016. The previous false-actionable rr12-019 is explicitly corrected. Correct abstention remains for rr12-008 and rr12-020. There are no remaining unexpected abstentions or incorrect actionable classifications in this corpus.

### Validation and limitations

- Focused core classifier tests: 21 passed.
- Complete `npm test`: 101 passed.
- `npm run typecheck`: passed.
- `npm run build`: passed.
- `npm run benchmark`: `SUCCESS`; both improvement targets and all safety guardrails `PASS`.
- Historical V1.2 integrity verification: passed, identity `7ba251f8e10dc7129addebfb0e3a99456a5591d6ac8a799d1490a122bf26a5e9`, all 15 hashes verified.
- `git diff --check`: passed.

This result is an improvement on the approved known regression benchmark, not independent generalization evidence or a production-accuracy estimate. The worktree contains pre-existing unrelated packaging, adapter, README/changelog, and tests changes; those were preserved. No routing/Advisor policy, adapter, model catalog, package/dependency, historical V1.2, or benchmark/corpus/baseline files were modified in this campaign. No provider requests or Git integration actions occurred. The implementation and validation campaign is complete; stop for owner review.

## 26. Owner acceptance and final implementation review authorization — 2026-12-05

The owner accepts the reported Story 0012 benchmark results, confirms that both approved improvement targets and all reported safety guardrails are satisfied, and authorizes a focused final implementation review of the complete Story 0012 classifier diff against the original production classifier. No additional tuning is requested or authorized. The review scope is the classifier's generality, language behavior, context/artifact handling, negation, complexity/risk/EXPERT rules, abstention, precedence, maintainability, regression tests, AUTO/ADVISOR contracts, artifact integrity, and worktree classification. Stop after the review verdict and a proposed Git integration plan; no staging, commit, discard, stash, push, merge, or packaging action is authorized.

## 27. Final implementation review — 2026-12-05

**Review verdict: READY_FOR_STORY_CLOSURE.**

The final review found and corrected one concrete EXPERT-precedence defect: generic `verify` had been treated as sufficient rigor, so a routine explanation of a simple parser across two modules could be elevated to EXPERT from scope signals alone. EXPERT now still requires proof/formal-proof/invariant evidence and at least two interacting risk/scope boundaries. A negative regression test covers the routine cross-module case; the demanding verification variations and both corpus EXPERT cases remain EXPERT. The review also removed the now-unused `OPERATION_WORDS` regex left behind by the negation correction. These are review corrections, not additional benchmark tuning.

The classifier and focused tests contain no Story/example IDs, full benchmark-text matches, or benchmark-specific project-name rules. The regression tests use illustrative variations and exercise absent versus supplied artifacts, normal repository inspection, explicit operations, French/English language forms, authorization constraints, boundary complexity, and both justified abstention and EXPERT limits. Existing bounded context, safety floors, quote/code masking, input limits, and fail-open integration behavior remain in place.

Integration review found no Story 0012 campaign changes to AUTO routing, MANUAL/ADVISOR behavior, model catalog, effort mapping, OpenCode adapter, or packaging. Existing adapter tests continue to cover MANUAL bypass, AUTO delegation/fail-open behavior, and ADVISOR recommendation-only projection. Worktree adapter and packaging edits listed below are pre-existing, outside the classifier campaign.

Post-review validation:

- Focused classifier tests: 21 passed; full `npm test`: 101 passed.
- `npm run typecheck` and `npm run build`: passed.
- `npm run benchmark`: `SUCCESS`; acceptable range 17/17, unexpected abstention 0/17, all safety guardrails `PASS`; outcomes unchanged by the review correction.
- Historical V1.2 integrity: verified, identity `7ba251f8e10dc7129addebfb0e3a99456a5591d6ac8a799d1490a122bf26a5e9`, all 15 hashes.
- Corpus and immutable baseline hashes remain the values in Section 25.
- `git diff --check`: passed.

### Worktree classification and proposed integration plan

Current worktree remains uncommitted on `packaging/experimental-v0.2.0`.

| Category | Current paths |
|---|---|
| Story 0012 classifier and focused tests | `src/core/classification.ts`; `tests/core/classification.test.ts` |
| Story 0012 documentation | `docs/stories/0012-real-world-classifier-reliability.md`; Story 9c entry in `docs/roadmap.md` |
| Story 0012 benchmark/evaluation implementation | `scripts/classification-calibration/story0012.ts`; `story0012-cli.ts`; `story0012-benchmark.ts`; `story0012-comparison.ts`; `tests/story0012-evaluator-adapter.test.ts`; Story 0012 benchmark script entries in `package.json` |
| Versioned regression artifacts | `data/classification-calibration/story0012/regression-corpus-v1.json`; `regression-baseline-v1.json` |
| Pre-existing experimental packaging/release work | `CHANGELOG.md`; `README.md`; version bump in `package.json` and `package-lock.json`; `src/adapters/opencode/gui-experimental.ts`; `tests/bootstrap.test.ts`; `tests/client-mode-actions.test.ts` |

Recommended human-controlled integration: isolate Story 0012 into one or two commits (classifier/tests/docs separately from corpus/baseline/benchmark assets if desired); stage only the Story 9c roadmap hunk; selectively stage the two Story 0012 `package.json` script entries while leaving its version hunk for packaging work. Keep `package-lock.json`, release notes, README, GUI adapter, and related GUI tests out of Story 0012. Then integrate the pre-existing packaging changes separately after owner review. No files were staged or otherwise altered for this plan.

This verdict establishes review readiness only. It does not turn the known regression benchmark into independent generalization evidence, establish real-world Advisor reliability, or verify provider-level reasoning-effort behavior. The campaign stops here for Story closure; no Git integration or packaging action was performed.

## 28. Owner approval for Story closure and Git integration — 2026-12-05

The owner accepts the final implementation review, its two targeted corrections, and the reported validation results, and explicitly approves Story 0012 for closure and Git integration. The approved delivery is limited to the Story 0012 classifier/tests, documentation/roadmap, evaluation and benchmark code/tests, versioned development corpus, immutable baseline, and required benchmark script entries. The owner authorizes a dedicated branch and worktree from latest `main`, selective transfer/staging, commit, push, pull request to `main`, and monitoring GitHub CI. The original `packaging/experimental-v0.2.0` worktree must remain intact; unrelated packaging changes must be excluded. Merge remains prohibited pending subsequent explicit owner authorization. No additional tuning, evaluation infrastructure, release, or installation is authorized.

## 29. Dedicated integration branch and pull request — 2026-12-05

Story 0012 was selectively integrated on `story/0012-real-world-classifier-reliability`, based on `main` at `005d3e3e9b5f3ccc1a320cdbfb47518577a81437`. Commit `7b6b09704d899ea23906bbaf4a69f79261a8d423` contains the 12 approved Story files; no experimental packaging changes were transferred. Pull request [#12](https://github.com/Hopeful117/reasoning-router/pull/12) targets `main`. GitHub's `validate` CI check completed successfully, and the PR is reported mergeable/clean. The PR remains open; do not merge without subsequent owner authorization.

The original `packaging/experimental-v0.2.0` worktree was preserved; all 18 pre-existing modified/untracked file contents matched their pre-integration SHA-256 snapshot after branch delivery. No release or plugin installation occurred. Story 0012 is ready for owner-authorized merge, not merged.
