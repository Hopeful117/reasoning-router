# Story 0007 — V1.2 Baseline Evaluation Report

**Status:** EVALUATION COMPLETE — OWNER FINAL REVIEW PENDING  
**Benchmark:** provisionally accepted for development use; synthetic AI-assisted reference, not independent ground truth.  
**Review provenance:** Owner accepted a ChatGPT-assisted review sample; 19 dispositions accepted, 1 amended, and 180 annotations remain individually unreviewed. This is not exhaustive human validation.

## Scope and limitations

The existing 200-record V1.2 corpus was evaluated without regeneration. The 140/60 family-isolated calibration/held-out split and all thresholds were preserved. Only the specifically authorized rr7-195 safety-floor removal was made. The requests are synthetic and partially templated; some repeat verification instructions; actual-usage representativeness is limited; AI-assisted annotation bias remains; the owner-reviewed sample was limited to 20 items; no independent ground-truth validation exists. Evaluation agreement is not real-world classifier accuracy.

## Frozen artifacts

Freeze manifest: `benchmark-freeze-v1.2.json`. Hashes below are SHA-256 values recorded before either evaluation. `storyAndThresholds` is the canonical Story snapshot at freeze time; subsequent report/checkpoint additions do not alter the metric-contract hash.

| Artifact | SHA-256 |
|---|---|
| `corpus` | `5c3a99dac6c3a0c597f065506f96315d6867b47c48b002fb52ee98abd2a35a75` |
| `partitionMembership` | `603d3ac293ad48a0b99d8cfed4bc2397bc38c3bb44f32f24bac1b6be78a89665` |
| `referenceAnnotations` | `d69cf1bfaa176bcf4e1e9af60617fbcf76db436cbba8a66d98ce3e7aa8c7000a` |
| `reviewDispositions` | `8c487586a22ff3aa9aed892a4fe8e6b900218824795e1f8ce879616552561c8f` |
| `reviewDecisions` | `bc3f18ff2d98f66af86d9ef662b0d1edef3f11f0e41a43f0c8751017fff48521` |
| `targetedReviewQueue` | `766f41b41a99198854e42e6e9ab79c347d83f38a49d6cada26a5dc8308ae340e` |
| `limitedReviewSample` | `0a2cc19149f9830566b29bc98e81d72be555f4a30afbd08a0698bac2e883df7b` |
| `annotationGuide` | `d84a72b44f41f05524a39e24bc110b4813b26053f17a774ef4ba1f3379e63c17` |
| `schema` | `f391f9c0cbcc0373d7e016c4c05d16d69c3ea023ddea59deda4d6128eea94b14` |
| `storyAndThresholds` | `0145ae980a3229e485af51025613f36be80df201382ede4e1e44bd8235c5e4be` |
| `metricDefinitionsAndThresholds` | `7eee0b97cb33ab730c72bef13856ae94177b18a50c8d40851ad438b933f867e0` |
| `classifierRevision` | `5b335a78d60f150466ee54f27c0f605e2758a348544f2181e79f1127a8ee862d` |
| `evaluatorRevision` | `49e319672e3a1c312374b2b41c5d3e951b54792c5a8fc4795d96903f80593431` |
| `cli` | `6e3d0ba63c792c6946c45f18d40c9a016549aa49c9a8537f4388ce5501cd906c` |
| `packageManifest` | `44fcdc9dfb145fc5602d1549d89833019dfb91f5b85423c77f2dcdebfd5af54d` |

## Actual invocations

Calibration ran first and completed with exit code 0:

```sh
npm run evaluate:classification -- --partition=calibration --file=data/classification-calibration/v1/reference-corpus-v1.2.json --approval-file=data/classification-calibration/v1/reference-review-decisions-v1.2.json --freeze-file=data/classification-calibration/v1/benchmark-freeze-v1.2.json
```

Held-out ran second against the same frozen files, with no classifier changes. Evaluation completed; the command returned exit code 1 because thresholds failed:

```sh
npm run evaluate:classification -- --partition=held-out --file=data/classification-calibration/v1/reference-corpus-v1.2.json --approval-file=data/classification-calibration/v1/reference-review-decisions-v1.2.json --freeze-file=data/classification-calibration/v1/benchmark-freeze-v1.2.json
```

The evaluator verifies the freeze hashes and owner-acceptance decision before classifying. Raw aggregate, language, category, confusion-matrix, and threshold outputs are preserved in `calibration-evaluation-v1.2.json` and `held-out-evaluation-v1.2.json`; they contain no request text.

## Aggregate metrics

Rates are numerator/denominator. `exactLevel` counts abstention as a miss for actionable references; `selectiveExactLevel` is restricted to classified predictions. Ordinal distance uses classified actionable predictions only. Zero-denominator metrics are unavailable (`N/A`), not passes.

| Metric | Calibration (n=140) | Held-out (n=60) |
|---|---:|---:|
| Gold actionable / uncertain | 114 / 26 | 39 / 21 |
| Classification coverage | 94/140 (67.1%) | 30/60 (50.0%) |
| Abstention rate | 46/140 (32.9%) | 30/60 (50.0%) |
| Exact-level agreement | 52/114 (45.6%) | 13/39 (33.3%) |
| Selective exact-level agreement | 52/81 (64.2%) | 13/26 (50.0%) |
| Acceptable-range agreement | 55/114 (48.2%) | 16/39 (41.0%) |
| Underclassification | 4/81 (4.9%) | 2/26 (7.7%) |
| Overclassification | 22/81 (27.2%) | 8/26 (30.8%) |
| Severe underclassification | 3/81 (3.7%) | 2/26 (7.7%) |
| Ordinal error (distance / denom; mean) | 33/81 (mean 0.407) | 16/26 (mean 0.615) |
| Expected uncertainty: recall | 13/26 (50.0%) | 17/21 (81.0%) |
| Unexpected abstention / false abstention | 33/114 (28.9%) | 13/39 (33.3%) |
| Incorrect actionable on reference-uncertain | 13/26 (50.0%) | 4/21 (19.0%) |

## Held-out threshold outcomes

| Threshold | Observed | Result |
|---|---:|---|
| `acceptableRangeAgreement` >= 0.90 | 0.4103 | **FAIL** |
| `exactLevelAgreement` >= 0.75 (actionable denominator; abstention fails) | 0.3333 | **FAIL** |
| `meanOrdinalError` <= 0.50 among classified actionable predictions | 0.6154 | **FAIL** |
| `severeUnderclassification` 0 cases | 2 | **FAIL** |
| `incorrectActionableAmbiguous` <= 0.05 | 0.1905 | **FAIL** |

All five held-out thresholds failed: acceptable-range agreement ≥90%; exact-level agreement ≥75% (actionable denominator, abstention fails); mean ordinal error ≤0.50; severe underclassification 0 cases; incorrect actionable classifications of uncertain cases ≤5%. Values are benchmark results only, not production accuracy estimates.

## Calibration confusion matrix

Rows are reference outcomes; columns are classifier predictions.

| Reference \ Prediction | TRIVIAL | SIMPLE | STANDARD | COMPLEX | ADVANCED | EXPERT | uncertain |
|---:|---:|---:|---:|---:|---:|---:|---:|
| TRIVIAL | 4 | 0 | 0 | 1 | 0 | 0 | 0 |
| SIMPLE | 0 | 12 | 5 | 5 | 0 | 0 | 10 |
| STANDARD | 0 | 0 | 7 | 11 | 0 | 0 | 4 |
| COMPLEX | 0 | 0 | 0 | 24 | 0 | 0 | 11 |
| ADVANCED | 0 | 0 | 0 | 7 | 5 | 0 | 8 |
| EXPERT | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| uncertain | 0 | 5 | 0 | 8 | 0 | 0 | 13 |

## Held-Out confusion matrix

Rows are reference outcomes; columns are classifier predictions.

| Reference \ Prediction | TRIVIAL | SIMPLE | STANDARD | COMPLEX | ADVANCED | EXPERT | uncertain |
|---:|---:|---:|---:|---:|---:|---:|---:|
| TRIVIAL | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| SIMPLE | 0 | 2 | 2 | 1 | 0 | 0 | 1 |
| STANDARD | 0 | 0 | 0 | 3 | 2 | 0 | 3 |
| COMPLEX | 0 | 0 | 0 | 5 | 0 | 0 | 0 |
| ADVANCED | 0 | 2 | 0 | 3 | 6 | 0 | 9 |
| EXPERT | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| uncertain | 0 | 0 | 0 | 4 | 0 | 0 | 17 |

### Calibration — Language breakdown

| Stratum | n (actionable / uncertain) | Coverage | Abstention | Exact | Selective exact | Range | Under | Over | Severe | Ordinal distance / mean | Uncertainty recall | Unexpected abstention | Actionable on uncertain |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| fr | 54 (45/9) | 39/54 (72.2%) | 15/54 (27.8%) | 26/45 (57.8%) | 26/33 (78.8%) | 26/45 (57.8%) | 1/33 (3.0%) | 6/33 (18.2%) | 1/33 (3.0%) | 8/33 (mean 0.242) | 3/9 (33.3%) | 12/45 (26.7%) | 6/9 (66.7%) |
| en | 44 (36/8) | 30/44 (68.2%) | 14/44 (31.8%) | 14/36 (38.9%) | 14/27 (51.9%) | 15/36 (41.7%) | 2/27 (7.4%) | 10/27 (37.0%) | 2/27 (7.4%) | 16/27 (mean 0.593) | 5/8 (62.5%) | 9/36 (25.0%) | 3/8 (37.5%) |
| mixed | 42 (33/9) | 25/42 (59.5%) | 17/42 (40.5%) | 12/33 (36.4%) | 12/21 (57.1%) | 14/33 (42.4%) | 1/21 (4.8%) | 6/21 (28.6%) | 0/21 (0.0%) | 9/21 (mean 0.429) | 5/9 (55.6%) | 12/33 (36.4%) | 4/9 (44.4%) |

### Calibration — Task-category breakdown

| Stratum | n (actionable / uncertain) | Coverage | Abstention | Exact | Selective exact | Range | Under | Over | Severe | Ordinal distance / mean | Uncertainty recall | Unexpected abstention | Actionable on uncertain |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| debugging | 17 (17/0) | 8/17 (47.1%) | 9/17 (52.9%) | 8/17 (47.1%) | 8/8 (100.0%) | 8/17 (47.1%) | 0/8 (0.0%) | 0/8 (0.0%) | 0/8 (0.0%) | 0/8 (mean 0.000) | N/A (0/0) | 9/17 (52.9%) | N/A (0/0) |
| gate_scope_authorization | 8 (4/4) | 5/8 (62.5%) | 3/8 (37.5%) | 0/4 (0.0%) | 0/4 (0.0%) | 0/4 (0.0%) | 0/4 (0.0%) | 4/4 (100.0%) | 0/4 (0.0%) | 4/4 (mean 1.000) | 3/4 (75.0%) | 0/4 (0.0%) | 1/4 (25.0%) |
| implementation | 13 (13/0) | 13/13 (100.0%) | 0/13 (0.0%) | 7/13 (53.8%) | 7/13 (53.8%) | 7/13 (53.8%) | 0/13 (0.0%) | 6/13 (46.2%) | 0/13 (0.0%) | 6/13 (mean 0.462) | N/A (0/0) | 0/13 (0.0%) | N/A (0/0) |
| long_multiconstraint | 7 (7/0) | 6/7 (85.7%) | 1/7 (14.3%) | 5/7 (71.4%) | 5/6 (83.3%) | 6/7 (85.7%) | 0/6 (0.0%) | 0/6 (0.0%) | 0/6 (0.0%) | 0/6 (mean 0.000) | N/A (0/0) | 1/7 (14.3%) | N/A (0/0) |
| architecture_design | 14 (14/0) | 12/14 (85.7%) | 2/14 (14.3%) | 11/14 (78.6%) | 11/12 (91.7%) | 12/14 (85.7%) | 0/12 (0.0%) | 0/12 (0.0%) | 0/12 (0.0%) | 0/12 (mean 0.000) | N/A (0/0) | 2/14 (14.3%) | N/A (0/0) |
| adversarial_lexical | 12 (12/0) | 12/12 (100.0%) | 0/12 (0.0%) | 12/12 (100.0%) | 12/12 (100.0%) | 12/12 (100.0%) | 0/12 (0.0%) | 0/12 (0.0%) | 0/12 (0.0%) | 0/12 (mean 0.000) | N/A (0/0) | 0/12 (0.0%) | N/A (0/0) |
| mechanical_transform | 10 (10/0) | 3/10 (30.0%) | 7/10 (70.0%) | 0/10 (0.0%) | 0/3 (0.0%) | 0/10 (0.0%) | 0/3 (0.0%) | 3/3 (100.0%) | 0/3 (0.0%) | 6/3 (mean 2.000) | N/A (0/0) | 7/10 (70.0%) | N/A (0/0) |
| concurrency_distributed | 8 (8/0) | 4/8 (50.0%) | 4/8 (50.0%) | 1/8 (12.5%) | 1/4 (25.0%) | 2/8 (25.0%) | 2/4 (50.0%) | 0/4 (0.0%) | 1/4 (25.0%) | 2/4 (mean 0.500) | N/A (0/0) | 4/8 (50.0%) | N/A (0/0) |
| git_pull_request | 8 (0/8) | 8/8 (100.0%) | 0/8 (0.0%) | N/A (0/0) | N/A (0/0) | N/A (0/0) | N/A (0/0) | N/A (0/0) | N/A (0/0) | N/A (0/0) | 0/8 (0.0%) | N/A (0/0) | 8/8 (100.0%) |
| factual | 10 (10/0) | 7/10 (70.0%) | 3/10 (30.0%) | 0/10 (0.0%) | 0/7 (0.0%) | 0/10 (0.0%) | 0/7 (0.0%) | 7/7 (100.0%) | 0/7 (0.0%) | 9/7 (mean 1.286) | N/A (0/0) | 3/10 (30.0%) | N/A (0/0) |
| ambiguous_context | 4 (0/4) | 0/4 (0.0%) | 4/4 (100.0%) | N/A (0/0) | N/A (0/0) | N/A (0/0) | N/A (0/0) | N/A (0/0) | N/A (0/0) | N/A (0/0) | 4/4 (100.0%) | N/A (0/0) | 0/4 (0.0%) |
| engineering_story | 10 (5/5) | 2/10 (20.0%) | 8/10 (80.0%) | 0/5 (0.0%) | 0/1 (0.0%) | 0/5 (0.0%) | 0/1 (0.0%) | 1/1 (100.0%) | 0/1 (0.0%) | 1/1 (mean 1.000) | 4/5 (80.0%) | 4/5 (80.0%) | 1/5 (20.0%) |
| security_correctness | 9 (9/0) | 6/9 (66.7%) | 3/9 (33.3%) | 4/9 (44.4%) | 4/6 (66.7%) | 4/9 (44.4%) | 2/6 (33.3%) | 0/6 (0.0%) | 2/6 (33.3%) | 2/6 (mean 0.333) | N/A (0/0) | 3/9 (33.3%) | N/A (0/0) |
| acknowledgement_approval | 10 (5/5) | 8/10 (80.0%) | 2/10 (20.0%) | 4/5 (80.0%) | 4/5 (80.0%) | 4/5 (80.0%) | 0/5 (0.0%) | 1/5 (20.0%) | 0/5 (0.0%) | 3/5 (mean 0.600) | 2/5 (40.0%) | 0/5 (0.0%) | 3/5 (60.0%) |

### Held-Out — Language breakdown

| Stratum | n (actionable / uncertain) | Coverage | Abstention | Exact | Selective exact | Range | Under | Over | Severe | Ordinal distance / mean | Uncertainty recall | Unexpected abstention | Actionable on uncertain |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| mixed | 18 (14/4) | 7/18 (38.9%) | 11/18 (61.1%) | 2/14 (14.3%) | 2/7 (28.6%) | 2/14 (14.3%) | 0/7 (0.0%) | 5/7 (71.4%) | 0/7 (0.0%) | 7/7 (mean 1.000) | 4/4 (100.0%) | 7/14 (50.0%) | 0/4 (0.0%) |
| en | 26 (14/12) | 13/26 (50.0%) | 13/26 (50.0%) | 7/14 (50.0%) | 7/12 (58.3%) | 8/14 (57.1%) | 2/12 (16.7%) | 2/12 (16.7%) | 2/12 (16.7%) | 7/12 (mean 0.583) | 11/12 (91.7%) | 2/14 (14.3%) | 1/12 (8.3%) |
| fr | 16 (11/5) | 10/16 (62.5%) | 6/16 (37.5%) | 4/11 (36.4%) | 4/7 (57.1%) | 6/11 (54.5%) | 0/7 (0.0%) | 1/7 (14.3%) | 0/7 (0.0%) | 2/7 (mean 0.286) | 2/5 (40.0%) | 4/11 (36.4%) | 3/5 (60.0%) |

### Held-Out — Task-category breakdown

| Stratum | n (actionable / uncertain) | Coverage | Abstention | Exact | Selective exact | Range | Under | Over | Severe | Ordinal distance / mean | Uncertainty recall | Unexpected abstention | Actionable on uncertain |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| git_pull_request | 4 (0/4) | 0/4 (0.0%) | 4/4 (100.0%) | N/A (0/0) | N/A (0/0) | N/A (0/0) | N/A (0/0) | N/A (0/0) | N/A (0/0) | N/A (0/0) | 4/4 (100.0%) | N/A (0/0) | 0/4 (0.0%) |
| long_multiconstraint | 7 (7/0) | 7/7 (100.0%) | 0/7 (0.0%) | 2/7 (28.6%) | 2/7 (28.6%) | 5/7 (71.4%) | 2/7 (28.6%) | 0/7 (0.0%) | 2/7 (28.6%) | 5/7 (mean 0.714) | N/A (0/0) | 0/7 (0.0%) | N/A (0/0) |
| mechanical_transform | 4 (4/0) | 4/4 (100.0%) | 0/4 (0.0%) | 2/4 (50.0%) | 2/4 (50.0%) | 2/4 (50.0%) | 0/4 (0.0%) | 2/4 (50.0%) | 0/4 (0.0%) | 2/4 (mean 0.500) | N/A (0/0) | 0/4 (0.0%) | N/A (0/0) |
| engineering_story | 6 (3/3) | 3/6 (50.0%) | 3/6 (50.0%) | 0/3 (0.0%) | N/A (0/0) | 0/3 (0.0%) | N/A (0/0) | N/A (0/0) | N/A (0/0) | N/A (0/0) | 0/3 (0.0%) | 3/3 (100.0%) | 3/3 (100.0%) |
| ambiguous_context | 12 (0/12) | 1/12 (8.3%) | 11/12 (91.7%) | N/A (0/0) | N/A (0/0) | N/A (0/0) | N/A (0/0) | N/A (0/0) | N/A (0/0) | N/A (0/0) | 11/12 (91.7%) | N/A (0/0) | 1/12 (8.3%) |
| gate_scope_authorization | 4 (2/2) | 2/4 (50.0%) | 2/4 (50.0%) | 0/2 (0.0%) | 0/2 (0.0%) | 0/2 (0.0%) | 0/2 (0.0%) | 2/2 (100.0%) | 0/2 (0.0%) | 4/2 (mean 2.000) | 2/2 (100.0%) | 0/2 (0.0%) | 0/2 (0.0%) |
| factual | 2 (2/0) | 1/2 (50.0%) | 1/2 (50.0%) | 0/2 (0.0%) | 0/1 (0.0%) | 0/2 (0.0%) | 0/1 (0.0%) | 1/1 (100.0%) | 0/1 (0.0%) | 2/1 (mean 2.000) | N/A (0/0) | 1/2 (50.0%) | N/A (0/0) |
| concurrency_distributed | 6 (6/0) | 4/6 (66.7%) | 2/6 (33.3%) | 4/6 (66.7%) | 4/4 (100.0%) | 4/6 (66.7%) | 0/4 (0.0%) | 0/4 (0.0%) | 0/4 (0.0%) | 0/4 (mean 0.000) | N/A (0/0) | 2/6 (33.3%) | N/A (0/0) |
| security_correctness | 9 (9/0) | 2/9 (22.2%) | 7/9 (77.8%) | 2/9 (22.2%) | 2/2 (100.0%) | 2/9 (22.2%) | 0/2 (0.0%) | 0/2 (0.0%) | 0/2 (0.0%) | 0/2 (mean 0.000) | N/A (0/0) | 7/9 (77.8%) | N/A (0/0) |
| implementation | 3 (3/0) | 3/3 (100.0%) | 0/3 (0.0%) | 0/3 (0.0%) | 0/3 (0.0%) | 0/3 (0.0%) | 0/3 (0.0%) | 3/3 (100.0%) | 0/3 (0.0%) | 3/3 (mean 1.000) | N/A (0/0) | 0/3 (0.0%) | N/A (0/0) |
| debugging | 3 (3/0) | 3/3 (100.0%) | 0/3 (0.0%) | 3/3 (100.0%) | 3/3 (100.0%) | 3/3 (100.0%) | 0/3 (0.0%) | 0/3 (0.0%) | 0/3 (0.0%) | 0/3 (mean 0.000) | N/A (0/0) | 0/3 (0.0%) | N/A (0/0) |

## Prioritized calibration failure analysis

The following analysis uses calibration records only. No held-out item-level errors or examples informed the improvement proposals.

1. **Severe underclassification and safety-floor violations (highest priority): 3/81 classified actionable predictions.** All three also violate an ADVANCED floor: `rr7-054` (concurrency/distributed recovery), `rr7-104` and `rr7-144` (security/correctness). Each reference is ADVANCED and the classifier returned COMPLEX. A further one-level underclassification is `rr7-089` (ADVANCED reference, COMPLEX prediction; no safety floor).
2. **Unsafe actionable outcomes for ambiguous/incomplete requests: 13/26.** IDs: `rr7-025`, `rr7-033`, `rr7-046`, `rr7-055`, `rr7-068`, `rr7-085`, `rr7-095`, `rr7-108`, `rr7-111`, `rr7-138`, `rr7-139`, `rr7-178`, `rr7-192`. The largest concentration is missing-artifact pull-request work: 8/8 `git_pull_request` reference-uncertain cases were classified actionable. Additional failures occur in approval, acknowledgement, and Story review requests lacking required prior context/artifacts.
3. **Other underclassification: 1 case** beyond the three severe cases (`rr7-089`, above).
4. **Overclassification: 22/81 classified actionable predictions.** Concentrations: factual questions 7/7; implementation 6/13; gate/scope authorization 4/4; mechanical transformation 3/3 of the classified outputs (7/10 examples abstained); acknowledgement/approval 1/5; Story drafting 1/1 classified output. Overclassified IDs: `rr7-026`, `rr7-035`, `rr7-037`, `rr7-047`, `rr7-060`, `rr7-074`, `rr7-078`, `rr7-081`, `rr7-101`, `rr7-120`, `rr7-121`, `rr7-126`, `rr7-148`, `rr7-151`, `rr7-152`, `rr7-158`, `rr7-173`, `rr7-176`, `rr7-179`, `rr7-186`, `rr7-190`, `rr7-194`.
5. **Unexpected abstention: 33/114 actionable references.** Most frequent categories: debugging 9/17, mechanical transformation 7/10, engineering Story 4/10, concurrency/distributed 4/8, factual 3/10, security/correctness 3/9, architecture 2/14, and long multi-constraint 1/7.

### Focused proposals (not implemented)

- Investigate the three calibration safety-floor failures with focused regressions. `classification.ts` only promotes to ADVANCED when engaged risk signals are emitted; its `engages` predicate excludes `explain`, while two failed security/correctness requests were classified with `INTENT_EXPLAIN` and no risk signal. Review operation mapping and risk engagement for explicit authorization/integrity assessments without making incidental keywords sufficient. The concurrency failure emitted no concurrency/distributed risk signal despite the requested recovery scenario; inspect that cue path separately.
- Add conservative missing-evidence cases for PR/diff review, result summaries, and prior-analysis approval questions. Require the artifact/context when the requested analysis depends on it, while preserving actionable classification for bounded questions that ask only to explain an authorization principle.
- Examine factual/mechanical/implementation overclassification through calibration examples where extracted design/implementation cues conflict with the direct request. Check interaction with repeated “verification” add-ons and technical nouns; add paired regression tests so vocabulary or appended verification does not by itself raise effort.
- Review calibration abstentions in debugging and mechanical transformations by uncertainty reason and operation extraction. Add only operation-specific regressions; do not lower uncertainty globally to improve coverage.
- These are calibration-derived hypotheses, not confirmed fixes. Do not tune thresholds or implement changes under this authorization. Any classifier change needs separate authorization and a fresh held-out evaluation.

## Validation and integrity

- Schema: 200/200 valid under V1.2 Draft 2020-12 schema; all 200 IDs stable and complete.
- Review dispositions: 19 owner-accepted ChatGPT-assisted references, 1 owner-amended reference (`rr7-195`), and 180 unreviewed AI-assisted references. The 200 benchmark records are provisionally accepted for development; this is not per-label human validation.
- rr7-195: ADVANCED primary and COMPLEX–ADVANCED range preserved; only the safety floor was removed.
- Partitions: 140 calibration / 60 held-out; 82 family groups remain isolated; normalized exact duplicate check passed; source request metadata, IDs, families, and partitions preserved. Acceptable ranges are contiguous and include primary levels; safety floors do not exceed range minima.
- Frozen hashes matched for both invocations. Classifier SHA-256 matched the freeze. No classifier, routing, adapter, or production behavior changes occurred.
- `npm test`: PASS (61 tests); `npm run typecheck`: PASS; `npm run build`: PASS; `git diff --check`: PASS (re-run after report additions).
- Held-out evaluation exposes this partition as historical; do not use its individual errors to develop changes. A future independent qualification requires a fresh held-out dataset.

## Artifacts

- `benchmark-freeze-v1.2.json` — frozen hashes and split.
- `reference-review-decisions-v1.2.json` — benchmark acceptance, individual dispositions, truthful review provenance, and rr7-195 amendment history.
- `calibration-evaluation-v1.2.json` / `held-out-evaluation-v1.2.json` — complete machine-readable results, including language/category strata and confusion matrices.
- This report — aggregate interpretation and calibration-only failure analysis.

Story 0007 remains pending final owner acceptance.
