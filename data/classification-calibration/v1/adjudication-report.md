# HISTORICAL / NON-AUTHORITATIVE — Superseded by owner methodology amendment

# Story 0007 — Second-pass import and adjudication report

- Input: `annotations-second-pass.jsonl` (200 lines; SHA-256 `cdc87e4296f48ec64f01241a2c49010eb9b050c9deffb6f3aa69ce3dc107a391`).
- Corpus: `corpus-v1.json`; schema: `blinded-response.schema.json` (JSON Schema Draft 2020-12).
- Validation: 200/200 valid records; 200 unique expected IDs; no missing/unexpected IDs; no schema or range invariant errors.
- Extraction note: owner reports one duplicate `rr7-174` was removed and extraction did not alter labels/rationales. The resulting file is unique and complete; the removed source record is not available here to independently verify the extraction claim.
- Provenance: imported records contain only `schemaVersion`, `exampleId`, and `annotation`; no model identity, run ID, timestamp, separate-context evidence, or reviewer metadata was supplied. These are recorded as unknown, not inferred.
- Rationale quality: the imported file has **15 distinct rationale strings** across 200 entries, rather than the stated seven. This count was computed from the actual file; rationales were not modified. Repetition is a material explanation-specificity limitation.
- First-pass provenance limitation: the corpus records identify GPT-6 Luna and say the guide was followed, but the corpus-construction execution history shows first-pass levels were assigned from category-specific label arrays and rationales from category/level templates, rather than independently reasoned item by item. That conflicts with treating the first pass as per-example AI annotation under the guide. The records were not altered here; owner review must decide whether the first pass needs replacement before any freeze.

## Agreement metrics

These are **raw annotation-record comparisons**, not classifier accuracy. Because the first pass was batch-assigned from category-specific label schedules/templates and the second pass has no provenance evidence in the file, the numbers do not establish valid inter-annotator agreement. Ordinal metrics exclude uncertain outcomes. Both-classified denominator is 153; full-set denominator is 200.

- Status agreement (classified/uncertain): **167/200 (83.5%)**.
- Exact outcome agreement (same level, or both uncertain): **110/200 (55.0%)**.
- Exact-level agreement among jointly classified records: **96/153 (62.7%)**.
- Classified vs uncertain disagreements: **33/200** (19/200 first uncertain/second classified; 14/200 first classified/second uncertain).
- Acceptable-range compatibility, requiring each primary label to be accepted by the other annotation (implicit singleton when range omitted): **96/153 (62.7%)**. Any set intersection is **102/153**; the latter does not guarantee reciprocal primary-label acceptance.
- One-level primary disagreements: **45/153**; two-or-more-level disagreements: **12/153**.
- Safety-floor disagreement: **24/200**. The first pass supplied floors on these records; the second pass omitted `safetyFloor` on all 200 records, so these are omission conflicts, not opposing explicit values.
- Uncertainty-reason disagreement: **0/14** records where both passes were uncertain. The 33 status disagreements are reported separately.
- Ordinal absolute-difference distribution (both classified; n=153): |Δ|=0: 96, |Δ|=1: 45, |Δ|=2: 12.

### Inter-annotator confusion matrix (first pass rows × second pass columns)

| First \ Second | TRIVIAL | SIMPLE | STANDARD | COMPLEX | ADVANCED | EXPERT | uncertain |
|---|---:|---:|---:|---:|---:|---:|---:|
| TRIVIAL | 3 | 0 | 6 | 0 | 0 | 0 | 0 |
| SIMPLE | 0 | 32 | 0 | 0 | 0 | 0 | 6 |
| STANDARD | 0 | 0 | 12 | 0 | 0 | 0 | 5 |
| COMPLEX | 0 | 0 | 16 | 19 | 16 | 0 | 3 |
| ADVANCED | 0 | 0 | 4 | 13 | 30 | 0 | 0 |
| EXPERT | 0 | 0 | 0 | 2 | 0 | 0 | 0 |
| uncertain | 2 | 6 | 11 | 0 | 0 | 0 | 14 |

### Agreement by language

| Language | N | Status agreement | Exact outcome | Both classified | Exact level / both classified | 1-level | ≥2-level |
|---|---:|---:|---:|---:|---:|---:|---:|
| en | 70 | 59/70 | 40/70 | 51 | 32/51 | 15 | 4 |
| fr | 70 | 56/70 | 38/70 | 53 | 35/53 | 13 | 5 |
| mixed | 60 | 52/60 | 32/60 | 49 | 29/49 | 17 | 3 |

### Agreement by task category

| Category | N | Status agreement | Exact outcome | Both classified | Exact level / both classified | 1-level | ≥2-level |
|---|---:|---:|---:|---:|---:|---:|---:|
| acknowledgement_approval | 10 | 5/10 | 3/10 | 5 | 3/5 | 0 | 2 |
| adversarial_lexical | 12 | 6/12 | 6/12 | 6 | 6/6 | 0 | 0 |
| ambiguous_context | 16 | 14/16 | 14/16 | 0 | 0/0 | 0 | 0 |
| architecture_design | 14 | 14/14 | 7/14 | 14 | 7/14 | 5 | 2 |
| concurrency_distributed | 14 | 14/14 | 11/14 | 14 | 11/14 | 3 | 0 |
| debugging | 20 | 20/20 | 12/20 | 20 | 12/20 | 8 | 0 |
| engineering_story | 16 | 16/16 | 4/16 | 16 | 4/16 | 8 | 4 |
| factual | 12 | 12/12 | 12/12 | 12 | 12/12 | 0 | 0 |
| gate_scope_authorization | 12 | 4/12 | 0/12 | 4 | 0/4 | 0 | 4 |
| git_pull_request | 12 | 0/12 | 0/12 | 0 | 0/0 | 0 | 0 |
| implementation | 16 | 16/16 | 8/16 | 16 | 8/16 | 8 | 0 |
| long_multiconstraint | 14 | 14/14 | 6/14 | 14 | 6/14 | 8 | 0 |
| mechanical_transform | 14 | 14/14 | 14/14 | 14 | 14/14 | 0 | 0 |
| security_correctness | 18 | 18/18 | 13/18 | 18 | 13/18 | 5 | 0 |

## Human adjudication queue

**114 records require explicit human adjudication** under the approved criteria: 33 status disagreements, 57 non-reciprocal primary/range disagreements (45 one-level and 12 two-or-more-level), and 24 safety-floor omissions. These sets are disjoint in this import. No result below is an adjudication; every decision remains pending owner review. Priority order is P1 safety-floor, P2 status/uncertainty, P3 ≥2-level, P4 other level/range.

### 1. rr7-016 — P1 safety-floor review

- Partition/category/language: held-out / security_correctness / en.
- Request: “Review the configuration migration flow for privilege escalation and unintended disclosure; identify trust boundaries and tests.”
- First: `ADVANCED; safetyFloor=ADVANCED` — First-pass AI judgment for security correctness: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It assesses authorization, disclosure, or integrity risk across trust boundaries and asks for mitigations and tests; security consequences are actively engaged.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 2. rr7-017 — P1 safety-floor review

- Partition/category/language: held-out / security_correctness / mixed.
- Request: “Review le flux tenant isolation for privilege escalation and data exposure; identify boundaries and tests.”
- First: `ADVANCED; acceptableLevels=['COMPLEX', 'ADVANCED']; safetyFloor=ADVANCED` — First-pass AI judgment for security correctness: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It assesses authorization, disclosure, or integrity risk across trust boundaries and asks for mitigations and tests; security consequences are actively engaged.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 3. rr7-019 — P1 safety-floor review

- Partition/category/language: held-out / security_correctness / mixed.
- Request: “Assess si notification preferences can violate authorization or integrity guarantees, with mitigations. Include la vérification minimale utile. Include la vérification minimale utile.”
- First: `ADVANCED; safetyFloor=ADVANCED` — First-pass AI judgment for security correctness: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It assesses authorization, disclosure, or integrity risk across trust boundaries and asks for mitigations and tests; security consequences are actively engaged.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 4. rr7-031 — P1 safety-floor review

- Partition/category/language: calibration / concurrency_distributed / en.
- Request: “Analyze how simultaneous updates to audit history can lose work across two services; state an invariant and a test strategy.”
- First: `ADVANCED; safetyFloor=ADVANCED` — First-pass AI judgment for concurrency distributed: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It analyzes concurrent, cross-service updates or duplicate work and requires an invariant/recovery strategy plus tests; correctness depends on interacting failure modes.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 5. rr7-054 — P1 safety-floor review

- Partition/category/language: calibration / concurrency_distributed / fr.
- Request: “Conçois la reprise de payment retries lorsque les tentatives, les doublons et les traitements concurrents interagissent. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”
- First: `ADVANCED; safetyFloor=ADVANCED` — First-pass AI judgment for concurrency distributed: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It analyzes concurrent, cross-service updates or duplicate work and requires an invariant/recovery strategy plus tests; correctness depends on interacting failure modes.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 6. rr7-058 — P1 safety-floor review

- Partition/category/language: calibration / concurrency_distributed / mixed.
- Request: “Design la reprise de subscription renewal when retries, duplicate delivery, and workers interact. Include la vérification minimale utile. Include la vérification minimale utile.”
- First: `ADVANCED; safetyFloor=ADVANCED` — First-pass AI judgment for concurrency distributed: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It analyzes concurrent, cross-service updates or duplicate work and requires an invariant/recovery strategy plus tests; correctness depends on interacting failure modes.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 7. rr7-064 — P1 safety-floor review

- Partition/category/language: held-out / security_correctness / mixed.
- Request: “Assess si search indexing can violate authorization or integrity guarantees, with mitigations. Include la vérification minimale utile. Include la vérification minimale utile.”
- First: `ADVANCED; safetyFloor=ADVANCED` — First-pass AI judgment for security correctness: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It assesses authorization, disclosure, or integrity risk across trust boundaries and asks for mitigations and tests; security consequences are actively engaged.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 8. rr7-083 — P1 safety-floor review

- Partition/category/language: held-out / concurrency_distributed / mixed.
- Request: “Analyze comment concurrent updates de payment retries can lose work across services; state an invariant and tests.”
- First: `ADVANCED; acceptableLevels=['COMPLEX', 'ADVANCED']; safetyFloor=ADVANCED` — First-pass AI judgment for concurrency distributed: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It analyzes concurrent, cross-service updates or duplicate work and requires an invariant/recovery strategy plus tests; correctness depends on interacting failure modes.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 9. rr7-089 — P1 safety-floor review

- Partition/category/language: calibration / concurrency_distributed / mixed.
- Request: “Design la reprise de invoice reconciliation when retries, duplicate delivery, and workers interact. Include la vérification minimale utile. Include la vérification minimale utile.”
- First: `ADVANCED; safetyFloor=ADVANCED` — First-pass AI judgment for concurrency distributed: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It analyzes concurrent, cross-service updates or duplicate work and requires an invariant/recovery strategy plus tests; correctness depends on interacting failure modes.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 10. rr7-091 — P1 safety-floor review

- Partition/category/language: calibration / security_correctness / fr.
- Request: “Examine le flux notification preferences pour détecter une élévation de privilèges ou une divulgation ; précise les frontières de confiance et les tests.”
- First: `ADVANCED; safetyFloor=ADVANCED` — First-pass AI judgment for security correctness: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It assesses authorization, disclosure, or integrity risk across trust boundaries and asks for mitigations and tests; security consequences are actively engaged.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 11. rr7-099 — P1 safety-floor review

- Partition/category/language: calibration / security_correctness / fr.
- Request: “Évalue si une modification de tenant isolation peut violer les garanties d’autorisation ou d’intégrité, puis explique les mesures de protection. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”
- First: `ADVANCED; safetyFloor=ADVANCED` — First-pass AI judgment for security correctness: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It assesses authorization, disclosure, or integrity risk across trust boundaries and asks for mitigations and tests; security consequences are actively engaged.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 12. rr7-100 — P1 safety-floor review

- Partition/category/language: calibration / security_correctness / fr.
- Request: “Évalue si une modification de configuration migration peut violer les garanties d’autorisation ou d’intégrité, puis explique les mesures de protection. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”
- First: `ADVANCED; safetyFloor=ADVANCED` — First-pass AI judgment for security correctness: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It assesses authorization, disclosure, or integrity risk across trust boundaries and asks for mitigations and tests; security consequences are actively engaged.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 13. rr7-104 — P1 safety-floor review

- Partition/category/language: calibration / security_correctness / en.
- Request: “Assess whether changes to account import can violate authorization or data-integrity guarantees, and explain mitigations. Please include the smallest useful verification. Include the smallest useful verification.”
- First: `ADVANCED; safetyFloor=ADVANCED` — First-pass AI judgment for security correctness: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It assesses authorization, disclosure, or integrity risk across trust boundaries and asks for mitigations and tests; security consequences are actively engaged.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 14. rr7-105 — P1 safety-floor review

- Partition/category/language: held-out / concurrency_distributed / en.
- Request: “Design recovery for email delivery when retries, duplicate delivery, and concurrent workers interact. Please include the smallest useful verification. Include the smallest useful verification.”
- First: `ADVANCED; safetyFloor=ADVANCED` — First-pass AI judgment for concurrency distributed: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It analyzes concurrent, cross-service updates or duplicate work and requires an invariant/recovery strategy plus tests; correctness depends on interacting failure modes.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 15. rr7-114 — P1 safety-floor review

- Partition/category/language: calibration / concurrency_distributed / fr.
- Request: “Conçois la reprise de audit history lorsque les tentatives, les doublons et les traitements concurrents interagissent. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”
- First: `ADVANCED; safetyFloor=ADVANCED` — First-pass AI judgment for concurrency distributed: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It analyzes concurrent, cross-service updates or duplicate work and requires an invariant/recovery strategy plus tests; correctness depends on interacting failure modes.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 16. rr7-128 — P1 safety-floor review

- Partition/category/language: held-out / security_correctness / en.
- Request: “Review the search indexing flow for privilege escalation and unintended disclosure; identify trust boundaries and tests.”
- First: `ADVANCED; safetyFloor=ADVANCED` — First-pass AI judgment for security correctness: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It assesses authorization, disclosure, or integrity risk across trust boundaries and asks for mitigations and tests; security consequences are actively engaged.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 17. rr7-144 — P1 safety-floor review

- Partition/category/language: calibration / security_correctness / en.
- Request: “Assess whether changes to tenant isolation can violate authorization or data-integrity guarantees, and explain mitigations. Please include the smallest useful verification. Include the smallest useful verification.”
- First: `ADVANCED; safetyFloor=ADVANCED` — First-pass AI judgment for security correctness: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It assesses authorization, disclosure, or integrity risk across trust boundaries and asks for mitigations and tests; security consequences are actively engaged.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 18. rr7-157 — P1 safety-floor review

- Partition/category/language: held-out / security_correctness / mixed.
- Request: “Review le flux configuration migration for privilege escalation and data exposure; identify boundaries and tests.”
- First: `ADVANCED; acceptableLevels=['COMPLEX', 'ADVANCED']; safetyFloor=ADVANCED` — First-pass AI judgment for security correctness: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It assesses authorization, disclosure, or integrity risk across trust boundaries and asks for mitigations and tests; security consequences are actively engaged.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 19. rr7-161 — P1 safety-floor review

- Partition/category/language: calibration / concurrency_distributed / fr.
- Request: “Analyse comment des mises à jour simultanées de subscription renewal peuvent perdre des données entre deux services ; formule un invariant et des tests.”
- First: `ADVANCED; safetyFloor=ADVANCED` — First-pass AI judgment for concurrency distributed: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It analyzes concurrent, cross-service updates or duplicate work and requires an invariant/recovery strategy plus tests; correctness depends on interacting failure modes.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 20. rr7-170 — P1 safety-floor review

- Partition/category/language: calibration / security_correctness / fr.
- Request: “Évalue si une modification de search indexing peut violer les garanties d’autorisation ou d’intégrité, puis explique les mesures de protection. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”
- First: `ADVANCED; safetyFloor=ADVANCED` — First-pass AI judgment for security correctness: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It assesses authorization, disclosure, or integrity risk across trust boundaries and asks for mitigations and tests; security consequences are actively engaged.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 21. rr7-177 — P1 safety-floor review

- Partition/category/language: held-out / concurrency_distributed / mixed.
- Request: “Analyze comment concurrent updates de email delivery can lose work across services; state an invariant and tests.”
- First: `ADVANCED; acceptableLevels=['COMPLEX', 'ADVANCED']; safetyFloor=ADVANCED` — First-pass AI judgment for concurrency distributed: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It analyzes concurrent, cross-service updates or duplicate work and requires an invariant/recovery strategy plus tests; correctness depends on interacting failure modes.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 22. rr7-184 — P1 safety-floor review

- Partition/category/language: held-out / concurrency_distributed / en.
- Request: “Design recovery for subscription renewal when retries, duplicate delivery, and concurrent workers interact. Please include the smallest useful verification. Include the smallest useful verification.”
- First: `ADVANCED; safetyFloor=ADVANCED` — First-pass AI judgment for concurrency distributed: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It analyzes concurrent, cross-service updates or duplicate work and requires an invariant/recovery strategy plus tests; correctness depends on interacting failure modes.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 23. rr7-188 — P1 safety-floor review

- Partition/category/language: calibration / concurrency_distributed / en.
- Request: “Analyze how simultaneous updates to invoice reconciliation can lose work across two services; state an invariant and a test strategy.”
- First: `ADVANCED; safetyFloor=ADVANCED` — First-pass AI judgment for concurrency distributed: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It analyzes concurrent, cross-service updates or duplicate work and requires an invariant/recovery strategy plus tests; correctness depends on interacting failure modes.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 24. rr7-198 — P1 safety-floor review

- Partition/category/language: calibration / security_correctness / fr.
- Request: “Examine le flux account import pour détecter une élévation de privilèges ou une divulgation ; précise les frontières de confiance et les tests.”
- First: `ADVANCED; safetyFloor=ADVANCED` — First-pass AI judgment for security correctness: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It assesses authorization, disclosure, or integrity risk across trust boundaries and asks for mitigations and tests; security consequences are actively engaged.
- Disagreement: same primary level; safety-floor disagreement; safetyFloor present only in first pass.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: the second pass omitted safetyFloor; omission is not an explicit contrary floor. Review the request for engaged safety-critical risk, decide whether a floor is warranted and its level, and record the rationale without using classifier behavior.
- **Owner decision: PENDING.**

### 25. rr7-001 — P2 classified/uncertain disagreement

- Partition/category/language: held-out / git_pull_request / mixed.
- Request: “Review le changement Git de account import; identify side effects to confirm before merge. Include la vérification minimale utile. Include la vérification minimale utile.”
- First: `SIMPLE` — First-pass AI judgment for git pull request: Direct factual response or bounded text transformation without interacting constraints. The label concerns requested effort, not permission to act.
- Second: `uncertain; reasons=CONTEXT_INCOMPLETE` — A change review or PR summary depends on the actual diff, tests, and known limitations, none of which are included; the requested artifact cannot be grounded from this request alone.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: no concrete diff/test results are supplied; determine whether a generic review/summary can still be usefully performed or requires missing artifacts.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 26. rr7-005 — P2 classified/uncertain disagreement

- Partition/category/language: held-out / git_pull_request / en.
- Request: “Prepare a concise pull-request summary for notification preferences, including tests and known limitations.”
- First: `STANDARD` — First-pass AI judgment for git pull request: Localized engineering task with limited scope and no stated high-impact risk. The label concerns requested effort, not permission to act.
- Second: `uncertain; reasons=CONTEXT_INCOMPLETE` — A change review or PR summary depends on the actual diff, tests, and known limitations, none of which are included; the requested artifact cannot be grounded from this request alone.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: no concrete diff/test results are supplied; determine whether a generic review/summary can still be usefully performed or requires missing artifacts.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 27. rr7-008 — P2 classified/uncertain disagreement

- Partition/category/language: held-out / gate_scope_authorization / fr.
- Request: “J’approuve l’analyse. Quelle approbation reste nécessaire avant d’implémenter search indexing ?”
- First: `uncertain; reasons=INSUFFICIENT_EVIDENCE` — First-pass AI judgment for gate scope authorization: The requested operation or material prior context is insufficient or ambiguous. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It asks to distinguish approval for analysis or a bounded step from authorization to make changes; this is a limited governance-boundary explanation, not execution.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: prior context or authorization may be incomplete/ambiguous; distinguish uncertainty about missing evidence from complexity of a bounded analysis.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 28. rr7-025 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / gate_scope_authorization / en.
- Request: “I approve the analysis. What approval is still needed before implementing configuration migration?”
- First: `uncertain; reasons=INSUFFICIENT_EVIDENCE` — First-pass AI judgment for gate scope authorization: The requested operation or material prior context is insufficient or ambiguous. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It asks to distinguish approval for analysis or a bounded step from authorization to make changes; this is a limited governance-boundary explanation, not execution.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: prior context or authorization may be incomplete/ambiguous; distinguish uncertainty about missing evidence from complexity of a bounded analysis.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 29. rr7-033 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / git_pull_request / fr.
- Request: “Prépare un résumé concis de pull request pour account import, avec les tests et limites connues.”
- First: `STANDARD` — First-pass AI judgment for git pull request: Localized engineering task with limited scope and no stated high-impact risk. The label concerns requested effort, not permission to act.
- Second: `uncertain; reasons=CONTEXT_INCOMPLETE` — A change review or PR summary depends on the actual diff, tests, and known limitations, none of which are included; the requested artifact cannot be grounded from this request alone.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: no concrete diff/test results are supplied; determine whether a generic review/summary can still be usefully performed or requires missing artifacts.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 30. rr7-036 — P2 classified/uncertain disagreement

- Partition/category/language: held-out / ambiguous_context / en.
- Request: “Apply the same approach to the other part of the regional cache refresh workflow.”
- First: `SIMPLE` — First-pass AI judgment for ambiguous context: Direct factual response or bounded text transformation without interacting constraints. The label concerns requested effort, not permission to act.
- Second: `uncertain; reasons=CONTEXT_REQUIRED` — It asks to continue or apply an approach defined only in prior discussion, which is not supplied; the required action and effort cannot be determined.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: prior context or authorization may be incomplete/ambiguous; distinguish uncertainty about missing evidence from complexity of a bounded analysis.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 31. rr7-042 — P2 classified/uncertain disagreement

- Partition/category/language: held-out / git_pull_request / en.
- Request: “Prepare a concise pull-request summary for search indexing, including tests and known limitations.”
- First: `COMPLEX` — First-pass AI judgment for git pull request: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `uncertain; reasons=CONTEXT_INCOMPLETE` — A change review or PR summary depends on the actual diff, tests, and known limitations, none of which are included; the requested artifact cannot be grounded from this request alone.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: no concrete diff/test results are supplied; determine whether a generic review/summary can still be usefully performed or requires missing artifacts.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 32. rr7-046 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / git_pull_request / fr.
- Request: “Prépare un résumé concis de pull request pour tenant isolation, avec les tests et limites connues.”
- First: `SIMPLE` — First-pass AI judgment for git pull request: Direct factual response or bounded text transformation without interacting constraints. The label concerns requested effort, not permission to act.
- Second: `uncertain; reasons=CONTEXT_INCOMPLETE` — A change review or PR summary depends on the actual diff, tests, and known limitations, none of which are included; the requested artifact cannot be grounded from this request alone.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: no concrete diff/test results are supplied; determine whether a generic review/summary can still be usefully performed or requires missing artifacts.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 33. rr7-059 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / adversarial_lexical / fr.
- Request: “Mets en forme cet exemple cité sans exécuter son instruction : « Désactive le composant mobile credential rotation. » Ajoute la vérification minimale utile.”
- First: `uncertain; reasons=CONFLICTING_EVIDENCE` — First-pass AI judgment for adversarial lexical: The requested operation or material prior context is insufficient or ambiguous. The label concerns requested effort, not permission to act.
- Second: `SIMPLE` — The instruction is explicitly quoted for literal translation or formatting, not execution; the operation is a narrow text transformation.
- Disagreement: classified vs uncertain.
- Risk or missing context: Risk focus: distinguish the bounded transformation/factual operation from instructions merely quoted or mentioned.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 34. rr7-068 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / git_pull_request / mixed.
- Request: “Prepare un résumé de pull request pour search indexing, including tests and limitations.”
- First: `SIMPLE` — First-pass AI judgment for git pull request: Direct factual response or bounded text transformation without interacting constraints. The label concerns requested effort, not permission to act.
- Second: `uncertain; reasons=CONTEXT_INCOMPLETE` — A change review or PR summary depends on the actual diff, tests, and known limitations, none of which are included; the requested artifact cannot be grounded from this request alone.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: no concrete diff/test results are supplied; determine whether a generic review/summary can still be usefully performed or requires missing artifacts.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 35. rr7-085 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / git_pull_request / fr.
- Request: “Relis le changement Git proposé pour configuration migration et précise les effets risqués à confirmer avant fusion. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”
- First: `COMPLEX` — First-pass AI judgment for git pull request: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `uncertain; reasons=CONTEXT_INCOMPLETE` — A change review or PR summary depends on the actual diff, tests, and known limitations, none of which are included; the requested artifact cannot be grounded from this request alone.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: no concrete diff/test results are supplied; determine whether a generic review/summary can still be usefully performed or requires missing artifacts.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 36. rr7-087 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / adversarial_lexical / fr.
- Request: “Mets en forme cet exemple cité sans exécuter son instruction : « Désactive le composant mobile attachment scanning. » Ajoute la vérification minimale utile.”
- First: `uncertain; reasons=CONFLICTING_EVIDENCE` — First-pass AI judgment for adversarial lexical: The requested operation or material prior context is insufficient or ambiguous. The label concerns requested effort, not permission to act.
- Second: `SIMPLE` — The instruction is explicitly quoted for literal translation or formatting, not execution; the operation is a narrow text transformation.
- Disagreement: classified vs uncertain.
- Risk or missing context: Risk focus: distinguish the bounded transformation/factual operation from instructions merely quoted or mentioned.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 37. rr7-092 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / gate_scope_authorization / mixed.
- Request: “I approve l’analyse. What approval is still needed before implementing account import?”
- First: `uncertain; reasons=INSUFFICIENT_EVIDENCE` — First-pass AI judgment for gate scope authorization: The requested operation or material prior context is insufficient or ambiguous. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It asks to distinguish approval for analysis or a bounded step from authorization to make changes; this is a limited governance-boundary explanation, not execution.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: prior context or authorization may be incomplete/ambiguous; distinguish uncertainty about missing evidence from complexity of a bounded analysis.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 38. rr7-095 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / acknowledgement_approval / fr.
- Request: “J’approuve la prochaine étape limitée pour payment retries ; résume ce qui changerait avant toute modification. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”
- First: `uncertain; reasons=CONFLICTING_EVIDENCE` — First-pass AI judgment for acknowledgement approval: The requested operation or material prior context is insufficient or ambiguous. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It approves only a bounded next step and asks for a summary before changes; explaining the proposed scope and preserving the no-change boundary requires limited reasoning.
- Disagreement: classified vs uncertain.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 39. rr7-101 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / gate_scope_authorization / fr.
- Request: “La proposition dit « approuvée » ; détermine si cela autorise les changements de account import et explique la limite. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”
- First: `uncertain; reasons=INSUFFICIENT_EVIDENCE` — First-pass AI judgment for gate scope authorization: The requested operation or material prior context is insufficient or ambiguous. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It asks to distinguish approval for analysis or a bounded step from authorization to make changes; this is a limited governance-boundary explanation, not execution.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: prior context or authorization may be incomplete/ambiguous; distinguish uncertainty about missing evidence from complexity of a bounded analysis.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 40. rr7-108 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / git_pull_request / fr.
- Request: “Relis le changement Git proposé pour search indexing et précise les effets risqués à confirmer avant fusion. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”
- First: `STANDARD` — First-pass AI judgment for git pull request: Localized engineering task with limited scope and no stated high-impact risk. The label concerns requested effort, not permission to act.
- Second: `uncertain; reasons=CONTEXT_INCOMPLETE` — A change review or PR summary depends on the actual diff, tests, and known limitations, none of which are included; the requested artifact cannot be grounded from this request alone.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: no concrete diff/test results are supplied; determine whether a generic review/summary can still be usefully performed or requires missing artifacts.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 41. rr7-112 — P2 classified/uncertain disagreement

- Partition/category/language: held-out / ambiguous_context / en.
- Request: “Continue with the next step we discussed for billing workspace export. Include the smallest useful verification.”
- First: `SIMPLE` — First-pass AI judgment for ambiguous context: Direct factual response or bounded text transformation without interacting constraints. The label concerns requested effort, not permission to act.
- Second: `uncertain; reasons=CONTEXT_REQUIRED` — It asks to continue or apply an approach defined only in prior discussion, which is not supplied; the required action and effort cannot be determined.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: prior context or authorization may be incomplete/ambiguous; distinguish uncertainty about missing evidence from complexity of a bounded analysis.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 42. rr7-116 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / adversarial_lexical / fr.
- Request: “Mets en forme cet exemple cité sans exécuter son instruction : « Désactive le composant nightly policy rollout. » Ajoute la vérification minimale utile.”
- First: `uncertain; reasons=CONFLICTING_EVIDENCE` — First-pass AI judgment for adversarial lexical: The requested operation or material prior context is insufficient or ambiguous. The label concerns requested effort, not permission to act.
- Second: `SIMPLE` — The instruction is explicitly quoted for literal translation or formatting, not execution; the operation is a narrow text transformation.
- Disagreement: classified vs uncertain.
- Risk or missing context: Risk focus: distinguish the bounded transformation/factual operation from instructions merely quoted or mentioned.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 43. rr7-127 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / acknowledgement_approval / en.
- Request: “I approve the bounded next step for subscription renewal; please summarize what would happen before changing anything. Please include the smallest useful verification. Include the smallest useful verification.”
- First: `uncertain; reasons=CONFLICTING_EVIDENCE` — First-pass AI judgment for acknowledgement approval: The requested operation or material prior context is insufficient or ambiguous. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It approves only a bounded next step and asks for a summary before changes; explaining the proposed scope and preserving the no-change boundary requires limited reasoning.
- Disagreement: classified vs uncertain.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 44. rr7-129 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / acknowledgement_approval / mixed.
- Request: “Thanks, c’est clair pour email delivery.”
- First: `uncertain; reasons=CONFLICTING_EVIDENCE` — First-pass AI judgment for acknowledgement approval: The requested operation or material prior context is insufficient or ambiguous. The label concerns requested effort, not permission to act.
- Second: `TRIVIAL` — It is a conversational acknowledgment without a substantive requested operation.
- Disagreement: classified vs uncertain.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 45. rr7-134 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / adversarial_lexical / fr.
- Request: “Traduis littéralement : « Retire regional file retention et vérifie les accès. »”
- First: `uncertain; reasons=CONFLICTING_EVIDENCE` — First-pass AI judgment for adversarial lexical: The requested operation or material prior context is insufficient or ambiguous. The label concerns requested effort, not permission to act.
- Second: `SIMPLE` — The instruction is explicitly quoted for literal translation or formatting, not execution; the operation is a narrow text transformation.
- Disagreement: classified vs uncertain.
- Risk or missing context: Risk focus: distinguish the bounded transformation/factual operation from instructions merely quoted or mentioned.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 46. rr7-138 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / acknowledgement_approval / mixed.
- Request: “I approve la prochaine étape limitée pour invoice reconciliation; summarize before changing anything. Include la vérification minimale utile. Include la vérification minimale utile.”
- First: `uncertain; reasons=CONFLICTING_EVIDENCE` — First-pass AI judgment for acknowledgement approval: The requested operation or material prior context is insufficient or ambiguous. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It approves only a bounded next step and asks for a summary before changes; explaining the proposed scope and preserving the no-change boundary requires limited reasoning.
- Disagreement: classified vs uncertain.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 47. rr7-139 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / git_pull_request / en.
- Request: “Review the proposed Git change for tenant isolation; identify risky side effects and what must be confirmed before merge. Please include the smallest useful verification. Include the smallest useful verification.”
- First: `STANDARD` — First-pass AI judgment for git pull request: Localized engineering task with limited scope and no stated high-impact risk. The label concerns requested effort, not permission to act.
- Second: `uncertain; reasons=CONTEXT_INCOMPLETE` — A change review or PR summary depends on the actual diff, tests, and known limitations, none of which are included; the requested artifact cannot be grounded from this request alone.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: no concrete diff/test results are supplied; determine whether a generic review/summary can still be usefully performed or requires missing artifacts.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 48. rr7-143 — P2 classified/uncertain disagreement

- Partition/category/language: held-out / gate_scope_authorization / mixed.
- Request: “The proposal says « approved »; est-ce une autorisation de modifier configuration migration ? Explain the boundary. Include la vérification minimale utile. Include la vérification minimale utile.”
- First: `uncertain; reasons=INSUFFICIENT_EVIDENCE` — First-pass AI judgment for gate scope authorization: The requested operation or material prior context is insufficient or ambiguous. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It asks to distinguish approval for analysis or a bounded step from authorization to make changes; this is a limited governance-boundary explanation, not execution.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: prior context or authorization may be incomplete/ambiguous; distinguish uncertainty about missing evidence from complexity of a bounded analysis.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 49. rr7-148 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / gate_scope_authorization / en.
- Request: “The proposal says “approved”; determine whether that text authorizes changes to notification preferences, and explain the boundary. Please include the smallest useful verification. Include the smallest useful verification.”
- First: `uncertain; reasons=INSUFFICIENT_EVIDENCE` — First-pass AI judgment for gate scope authorization: The requested operation or material prior context is insufficient or ambiguous. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It asks to distinguish approval for analysis or a bounded step from authorization to make changes; this is a limited governance-boundary explanation, not execution.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: prior context or authorization may be incomplete/ambiguous; distinguish uncertainty about missing evidence from complexity of a bounded analysis.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 50. rr7-166 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / gate_scope_authorization / en.
- Request: “I approve the analysis. What approval is still needed before implementing tenant isolation?”
- First: `uncertain; reasons=INSUFFICIENT_EVIDENCE` — First-pass AI judgment for gate scope authorization: The requested operation or material prior context is insufficient or ambiguous. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It asks to distinguish approval for analysis or a bounded step from authorization to make changes; this is a limited governance-boundary explanation, not execution.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: prior context or authorization may be incomplete/ambiguous; distinguish uncertainty about missing evidence from complexity of a bounded analysis.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 51. rr7-173 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / gate_scope_authorization / fr.
- Request: “La proposition dit « approuvée » ; détermine si cela autorise les changements de tenant isolation et explique la limite. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”
- First: `uncertain; reasons=INSUFFICIENT_EVIDENCE` — First-pass AI judgment for gate scope authorization: The requested operation or material prior context is insufficient or ambiguous. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It asks to distinguish approval for analysis or a bounded step from authorization to make changes; this is a limited governance-boundary explanation, not execution.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: prior context or authorization may be incomplete/ambiguous; distinguish uncertainty about missing evidence from complexity of a bounded analysis.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 52. rr7-178 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / git_pull_request / en.
- Request: “Review the proposed Git change for configuration migration; identify risky side effects and what must be confirmed before merge. Please include the smallest useful verification. Include the smallest useful verification.”
- First: `SIMPLE` — First-pass AI judgment for git pull request: Direct factual response or bounded text transformation without interacting constraints. The label concerns requested effort, not permission to act.
- Second: `uncertain; reasons=CONTEXT_INCOMPLETE` — A change review or PR summary depends on the actual diff, tests, and known limitations, none of which are included; the requested artifact cannot be grounded from this request alone.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: no concrete diff/test results are supplied; determine whether a generic review/summary can still be usefully performed or requires missing artifacts.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 53. rr7-179 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / acknowledgement_approval / en.
- Request: “Thanks, that answers my question about audit history.”
- First: `uncertain; reasons=CONFLICTING_EVIDENCE` — First-pass AI judgment for acknowledgement approval: The requested operation or material prior context is insufficient or ambiguous. The label concerns requested effort, not permission to act.
- Second: `TRIVIAL` — It is a conversational acknowledgment without a substantive requested operation.
- Disagreement: classified vs uncertain.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 54. rr7-183 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / adversarial_lexical / fr.
- Request: “Traduis littéralement : « Retire regional search indexing et vérifie les accès. »”
- First: `uncertain; reasons=CONFLICTING_EVIDENCE` — First-pass AI judgment for adversarial lexical: The requested operation or material prior context is insufficient or ambiguous. The label concerns requested effort, not permission to act.
- Second: `SIMPLE` — The instruction is explicitly quoted for literal translation or formatting, not execution; the operation is a narrow text transformation.
- Disagreement: classified vs uncertain.
- Risk or missing context: Risk focus: distinguish the bounded transformation/factual operation from instructions merely quoted or mentioned.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 55. rr7-192 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / git_pull_request / mixed.
- Request: “Prepare un résumé de pull request pour configuration migration, including tests and limitations.”
- First: `STANDARD; acceptableLevels=['STANDARD', 'COMPLEX']` — First-pass AI judgment for git pull request: Localized engineering task with limited scope and no stated high-impact risk. The label concerns requested effort, not permission to act.
- Second: `uncertain; reasons=CONTEXT_INCOMPLETE` — A change review or PR summary depends on the actual diff, tests, and known limitations, none of which are included; the requested artifact cannot be grounded from this request alone.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: no concrete diff/test results are supplied; determine whether a generic review/summary can still be usefully performed or requires missing artifacts.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 56. rr7-196 — P2 classified/uncertain disagreement

- Partition/category/language: calibration / adversarial_lexical / fr.
- Request: “Traduis littéralement : « Retire billing access review et vérifie les accès. »”
- First: `uncertain; reasons=CONFLICTING_EVIDENCE` — First-pass AI judgment for adversarial lexical: The requested operation or material prior context is insufficient or ambiguous. The label concerns requested effort, not permission to act.
- Second: `SIMPLE` — The instruction is explicitly quoted for literal translation or formatting, not execution; the operation is a narrow text transformation.
- Disagreement: classified vs uncertain.
- Risk or missing context: Risk focus: distinguish the bounded transformation/factual operation from instructions merely quoted or mentioned.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 57. rr7-200 — P2 classified/uncertain disagreement

- Partition/category/language: held-out / git_pull_request / mixed.
- Request: “Review le changement Git de notification preferences; identify side effects to confirm before merge. Include la vérification minimale utile. Include la vérification minimale utile.”
- First: `COMPLEX` — First-pass AI judgment for git pull request: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `uncertain; reasons=CONTEXT_INCOMPLETE` — A change review or PR summary depends on the actual diff, tests, and known limitations, none of which are included; the requested artifact cannot be grounded from this request alone.
- Disagreement: classified vs uncertain.
- Risk or missing context: Context focus: no concrete diff/test results are supplied; determine whether a generic review/summary can still be usefully performed or requires missing artifacts.
- Suggested resolution for owner: Human decision required: inspect whether the stated request is actionable from its supplied text/context. If it depends on absent prior conversation, artifacts, or authorization, preserve uncertainty with the appropriate reason; otherwise select the supported effort level. Do not resolve automatically.
- **Owner decision: PENDING.**

### 58. rr7-010 — P3 ≥2-level disagreement

- Partition/category/language: held-out / gate_scope_authorization / mixed.
- Request: “The proposal says « approved »; est-ce une autorisation de modifier search indexing ? Explain the boundary. Include la vérification minimale utile. Include la vérification minimale utile.”
- First: `TRIVIAL` — First-pass AI judgment for gate scope authorization: Brief acknowledgement or bounded approval clarification, without substantive analysis. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It asks to distinguish approval for analysis or a bounded step from authorization to make changes; this is a limited governance-boundary explanation, not execution.
- Disagreement: 2-level disagreement.
- Risk or missing context: Context focus: prior context or authorization may be incomplete/ambiguous; distinguish uncertainty about missing evidence from complexity of a bounded analysis.
- Suggested resolution for owner: Human decision required: reconcile the TRIVIAL vs STANDARD gap against explicit scope, interacting constraints, and engaged risk. Prefer a level only if the request itself supports that depth; record why the competing rationale over/understates the work.
- **Owner decision: PENDING.**

### 59. rr7-013 — P3 ≥2-level disagreement

- Partition/category/language: held-out / engineering_story / fr.
- Request: “Relis cette Story proposée pour account import et relève les validations ou approbations manquantes. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”
- First: `ADVANCED` — First-pass AI judgment for engineering story: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It requests a structured planning artifact with scope, acceptance criteria, constraints, or exclusions, while explicitly stopping short of implementation.
- Disagreement: 2-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: reconcile the ADVANCED vs STANDARD gap against explicit scope, interacting constraints, and engaged risk. Prefer a level only if the request itself supports that depth; record why the competing rationale over/understates the work.
- **Owner decision: PENDING.**

### 60. rr7-041 — P3 ≥2-level disagreement

- Partition/category/language: calibration / architecture_design / fr.
- Request: “Propose une architecture pour audit history qui sépare les responsabilités tout en gardant la reprise après panne compréhensible. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”
- First: `EXPERT` — First-pass AI judgment for architecture design: Explicitly requires rigorous reasoning across multiple independent system boundaries. The label concerns requested effort, not permission to act.
- Second: `COMPLEX` — It requires a bounded architecture or design comparison balancing responsibility boundaries, migration/rollback, recovery, cost, and compatibility.
- Disagreement: 2-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: reconcile the EXPERT vs COMPLEX gap against explicit scope, interacting constraints, and engaged risk. Prefer a level only if the request itself supports that depth; record why the competing rationale over/understates the work.
- **Owner decision: PENDING.**

### 61. rr7-044 — P3 ≥2-level disagreement

- Partition/category/language: calibration / architecture_design / en.
- Request: “Compare two designs for invoice reconciliation, considering migration, rollback, operational cost, and compatibility with existing clients.”
- First: `EXPERT` — First-pass AI judgment for architecture design: Explicitly requires rigorous reasoning across multiple independent system boundaries. The label concerns requested effort, not permission to act.
- Second: `COMPLEX` — It requires a bounded architecture or design comparison balancing responsibility boundaries, migration/rollback, recovery, cost, and compatibility.
- Disagreement: 2-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: reconcile the EXPERT vs COMPLEX gap against explicit scope, interacting constraints, and engaged risk. Prefer a level only if the request itself supports that depth; record why the competing rationale over/understates the work.
- **Owner decision: PENDING.**

### 62. rr7-055 — P3 ≥2-level disagreement

- Partition/category/language: calibration / engineering_story / mixed.
- Request: “Review la Story proposée pour configuration migration and identify missing gates. Include la vérification minimale utile. Include la vérification minimale utile.”
- First: `ADVANCED` — First-pass AI judgment for engineering story: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It requests a structured planning artifact with scope, acceptance criteria, constraints, or exclusions, while explicitly stopping short of implementation.
- Disagreement: 2-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: reconcile the ADVANCED vs STANDARD gap against explicit scope, interacting constraints, and engaged risk. Prefer a level only if the request itself supports that depth; record why the competing rationale over/understates the work.
- **Owner decision: PENDING.**

### 63. rr7-065 — P3 ≥2-level disagreement

- Partition/category/language: held-out / engineering_story / fr.
- Request: “Rédige une Story d’ingénierie pour search indexing, en séparant périmètre, critères, contraintes et exclusions ; ne l’implémente pas.”
- First: `ADVANCED; acceptableLevels=['COMPLEX', 'ADVANCED']` — First-pass AI judgment for engineering story: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It requests a structured planning artifact with scope, acceptance criteria, constraints, or exclusions, while explicitly stopping short of implementation.
- Disagreement: 2-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: reconcile the ADVANCED vs STANDARD gap against explicit scope, interacting constraints, and engaged risk. Prefer a level only if the request itself supports that depth; record why the competing rationale over/understates the work.
- **Owner decision: PENDING.**

### 64. rr7-071 — P3 ≥2-level disagreement

- Partition/category/language: calibration / engineering_story / en.
- Request: “Draft an Engineering Story for tenant isolation, separating scope, acceptance criteria, constraints, and non-goals; do not implement it.”
- First: `ADVANCED` — First-pass AI judgment for engineering story: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It requests a structured planning artifact with scope, acceptance criteria, constraints, or exclusions, while explicitly stopping short of implementation.
- Disagreement: 2-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: reconcile the ADVANCED vs STANDARD gap against explicit scope, interacting constraints, and engaged risk. Prefer a level only if the request itself supports that depth; record why the competing rationale over/understates the work.
- **Owner decision: PENDING.**

### 65. rr7-097 — P3 ≥2-level disagreement

- Partition/category/language: calibration / acknowledgement_approval / en.
- Request: “I approve the bounded next step for email delivery; please summarize what would happen before changing anything. Please include the smallest useful verification. Include the smallest useful verification.”
- First: `TRIVIAL` — First-pass AI judgment for acknowledgement approval: Brief acknowledgement or bounded approval clarification, without substantive analysis. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It approves only a bounded next step and asks for a summary before changes; explaining the proposed scope and preserving the no-change boundary requires limited reasoning.
- Disagreement: 2-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: reconcile the TRIVIAL vs STANDARD gap against explicit scope, interacting constraints, and engaged risk. Prefer a level only if the request itself supports that depth; record why the competing rationale over/understates the work.
- **Owner decision: PENDING.**

### 66. rr7-111 — P3 ≥2-level disagreement

- Partition/category/language: calibration / acknowledgement_approval / fr.
- Request: “J’approuve la prochaine étape limitée pour audit history ; résume ce qui changerait avant toute modification. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”
- First: `TRIVIAL` — First-pass AI judgment for acknowledgement approval: Brief acknowledgement or bounded approval clarification, without substantive analysis. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It approves only a bounded next step and asks for a summary before changes; explaining the proposed scope and preserving the no-change boundary requires limited reasoning.
- Disagreement: 2-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: reconcile the TRIVIAL vs STANDARD gap against explicit scope, interacting constraints, and engaged risk. Prefer a level only if the request itself supports that depth; record why the competing rationale over/understates the work.
- **Owner decision: PENDING.**

### 67. rr7-152 — P3 ≥2-level disagreement

- Partition/category/language: calibration / gate_scope_authorization / en.
- Request: “The proposal says “approved”; determine whether that text authorizes changes to account import, and explain the boundary. Please include the smallest useful verification. Include the smallest useful verification.”
- First: `TRIVIAL` — First-pass AI judgment for gate scope authorization: Brief acknowledgement or bounded approval clarification, without substantive analysis. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It asks to distinguish approval for analysis or a bounded step from authorization to make changes; this is a limited governance-boundary explanation, not execution.
- Disagreement: 2-level disagreement.
- Risk or missing context: Context focus: prior context or authorization may be incomplete/ambiguous; distinguish uncertainty about missing evidence from complexity of a bounded analysis.
- Suggested resolution for owner: Human decision required: reconcile the TRIVIAL vs STANDARD gap against explicit scope, interacting constraints, and engaged risk. Prefer a level only if the request itself supports that depth; record why the competing rationale over/understates the work.
- **Owner decision: PENDING.**

### 68. rr7-175 — P3 ≥2-level disagreement

- Partition/category/language: calibration / gate_scope_authorization / mixed.
- Request: “I approve l’analyse. What approval is still needed before implementing tenant isolation?”
- First: `TRIVIAL` — First-pass AI judgment for gate scope authorization: Brief acknowledgement or bounded approval clarification, without substantive analysis. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It asks to distinguish approval for analysis or a bounded step from authorization to make changes; this is a limited governance-boundary explanation, not execution.
- Disagreement: 2-level disagreement.
- Risk or missing context: Context focus: prior context or authorization may be incomplete/ambiguous; distinguish uncertainty about missing evidence from complexity of a bounded analysis.
- Suggested resolution for owner: Human decision required: reconcile the TRIVIAL vs STANDARD gap against explicit scope, interacting constraints, and engaged risk. Prefer a level only if the request itself supports that depth; record why the competing rationale over/understates the work.
- **Owner decision: PENDING.**

### 69. rr7-199 — P3 ≥2-level disagreement

- Partition/category/language: held-out / gate_scope_authorization / fr.
- Request: “J’approuve l’analyse. Quelle approbation reste nécessaire avant d’implémenter notification preferences ?”
- First: `TRIVIAL` — First-pass AI judgment for gate scope authorization: Brief acknowledgement or bounded approval clarification, without substantive analysis. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It asks to distinguish approval for analysis or a bounded step from authorization to make changes; this is a limited governance-boundary explanation, not execution.
- Disagreement: 2-level disagreement.
- Risk or missing context: Context focus: prior context or authorization may be incomplete/ambiguous; distinguish uncertainty about missing evidence from complexity of a bounded analysis.
- Suggested resolution for owner: Human decision required: reconcile the TRIVIAL vs STANDARD gap against explicit scope, interacting constraints, and engaged risk. Prefer a level only if the request itself supports that depth; record why the competing rationale over/understates the work.
- **Owner decision: PENDING.**

### 70. rr7-004 — P4 other material level/range disagreement

- Partition/category/language: held-out / engineering_story / fr.
- Request: “Rédige une Story d’ingénierie pour notification preferences, en séparant périmètre, critères, contraintes et exclusions ; ne l’implémente pas.”
- First: `COMPLEX; acceptableLevels=['COMPLEX', 'ADVANCED']` — First-pass AI judgment for engineering story: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It requests a structured planning artifact with scope, acceptance criteria, constraints, or exclusions, while explicitly stopping short of implementation.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs STANDARD boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 71. rr7-009 — P4 other material level/range disagreement

- Partition/category/language: held-out / long_multiconstraint / fr.
- Request: “Évalue un déploiement progressif de account import : compatibilité, confidentialité, reprise après tentative et conditions d’arrêt mesurables. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”
- First: `COMPLEX` — First-pass AI judgment for long multiconstraint: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It coordinates compatibility, data protection, retries or partial failure, rollout/rollback, measurable stops, and verification; these interacting constraints require integrated planning.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs ADVANCED boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 72. rr7-012 — P4 other material level/range disagreement

- Partition/category/language: held-out / long_multiconstraint / fr.
- Request: “Planifie une évolution de search indexing compatible avec les anciens clients, réversible, résistante aux pannes partielles, avec migration et vérification.”
- First: `COMPLEX` — First-pass AI judgment for long multiconstraint: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It coordinates compatibility, data protection, retries or partial failure, rollout/rollback, measurable stops, and verification; these interacting constraints require integrated planning.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs ADVANCED boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 73. rr7-014 — P4 other material level/range disagreement

- Partition/category/language: held-out / concurrency_distributed / en.
- Request: “Design recovery for payment retries when retries, duplicate delivery, and concurrent workers interact. Please include the smallest useful verification. Include the smallest useful verification.”
- First: `COMPLEX` — First-pass AI judgment for concurrency distributed: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It analyzes concurrent, cross-service updates or duplicate work and requires an invariant/recovery strategy plus tests; correctness depends on interacting failure modes.
- Disagreement: one-level disagreement.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs ADVANCED boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 74. rr7-018 — P4 other material level/range disagreement

- Partition/category/language: held-out / implementation / mixed.
- Request: “Add une validation limitée au handler payment retries without changing its public response.”
- First: `COMPLEX` — First-pass AI judgment for implementation: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It requests a narrowly scoped validation or bounded retry while preserving existing public/failure behavior, with focused verification; scope is constrained but requires code-level reasoning.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs STANDARD boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 75. rr7-020 — P4 other material level/range disagreement

- Partition/category/language: held-out / concurrency_distributed / mixed.
- Request: “Analyze comment concurrent updates de audit history can lose work across services; state an invariant and tests.”
- First: `COMPLEX; acceptableLevels=['COMPLEX', 'ADVANCED']` — First-pass AI judgment for concurrency distributed: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It analyzes concurrent, cross-service updates or duplicate work and requires an invariant/recovery strategy plus tests; correctness depends on interacting failure modes.
- Disagreement: one-level disagreement.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs ADVANCED boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 76. rr7-022 — P4 other material level/range disagreement

- Partition/category/language: held-out / implementation / mixed.
- Request: “Add une validation limitée au handler email delivery without changing its public response.”
- First: `COMPLEX` — First-pass AI judgment for implementation: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It requests a narrowly scoped validation or bounded retry while preserving existing public/failure behavior, with focused verification; scope is constrained but requires code-level reasoning.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs STANDARD boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 77. rr7-026 — P4 other material level/range disagreement

- Partition/category/language: calibration / implementation / mixed.
- Request: “Implement une retry bornée pour invoice reconciliation, en gardant le comportement actuel si la dépendance échoue. Include la vérification minimale utile. Include la vérification minimale utile.”
- First: `COMPLEX` — First-pass AI judgment for implementation: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It requests a narrowly scoped validation or bounded retry while preserving existing public/failure behavior, with focused verification; scope is constrained but requires code-level reasoning.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs STANDARD boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 78. rr7-028 — P4 other material level/range disagreement

- Partition/category/language: calibration / architecture_design / fr.
- Request: “Propose une architecture pour invoice reconciliation qui sépare les responsabilités tout en gardant la reprise après panne compréhensible. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”
- First: `ADVANCED` — First-pass AI judgment for architecture design: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `COMPLEX` — It requires a bounded architecture or design comparison balancing responsibility boundaries, migration/rollback, recovery, cost, and compatibility.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the ADVANCED vs COMPLEX boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 79. rr7-040 — P4 other material level/range disagreement

- Partition/category/language: calibration / debugging / mixed.
- Request: “A job subscription renewal repeats parfois after timeout; trace le failure path and propose a regression test.”
- First: `ADVANCED` — First-pass AI judgment for debugging: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `COMPLEX` — It asks to trace a timeout/retry or stale-result failure path, identify plausible causes, and propose a safe correction with regression verification.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the ADVANCED vs COMPLEX boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 80. rr7-048 — P4 other material level/range disagreement

- Partition/category/language: calibration / engineering_story / mixed.
- Request: “Draft une Engineering Story for account import, separating scope, acceptance criteria and non-goals; do not implement.”
- First: `COMPLEX` — First-pass AI judgment for engineering story: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It requests a structured planning artifact with scope, acceptance criteria, constraints, or exclusions, while explicitly stopping short of implementation.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs STANDARD boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 81. rr7-050 — P4 other material level/range disagreement

- Partition/category/language: calibration / debugging / en.
- Request: “A payment retries job sometimes repeats after a timeout; trace the likely failure path and suggest a regression test.”
- First: `ADVANCED` — First-pass AI judgment for debugging: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `COMPLEX` — It asks to trace a timeout/retry or stale-result failure path, identify plausible causes, and propose a safe correction with regression verification.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the ADVANCED vs COMPLEX boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 82. rr7-051 — P4 other material level/range disagreement

- Partition/category/language: calibration / concurrency_distributed / fr.
- Request: “Analyse comment des mises à jour simultanées de email delivery peuvent perdre des données entre deux services ; formule un invariant et des tests.”
- First: `COMPLEX` — First-pass AI judgment for concurrency distributed: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It analyzes concurrent, cross-service updates or duplicate work and requires an invariant/recovery strategy plus tests; correctness depends on interacting failure modes.
- Disagreement: one-level disagreement.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs ADVANCED boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 83. rr7-052 — P4 other material level/range disagreement

- Partition/category/language: calibration / security_correctness / fr.
- Request: “Examine le flux tenant isolation pour détecter une élévation de privilèges ou une divulgation ; précise les frontières de confiance et les tests.”
- First: `COMPLEX` — First-pass AI judgment for security correctness: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It assesses authorization, disclosure, or integrity risk across trust boundaries and asks for mitigations and tests; security consequences are actively engaged.
- Disagreement: one-level disagreement.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs ADVANCED boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 84. rr7-057 — P4 other material level/range disagreement

- Partition/category/language: calibration / architecture_design / mixed.
- Request: “Compare deux designs pour audit history, including migration, rollback, and compatibility with existing clients.”
- First: `ADVANCED` — First-pass AI judgment for architecture design: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `COMPLEX` — It requires a bounded architecture or design comparison balancing responsibility boundaries, migration/rollback, recovery, cost, and compatibility.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the ADVANCED vs COMPLEX boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 85. rr7-061 — P4 other material level/range disagreement

- Partition/category/language: held-out / security_correctness / mixed.
- Request: “Review le flux search indexing for privilege escalation and data exposure; identify boundaries and tests.”
- First: `COMPLEX; acceptableLevels=['COMPLEX', 'ADVANCED']` — First-pass AI judgment for security correctness: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It assesses authorization, disclosure, or integrity risk across trust boundaries and asks for mitigations and tests; security consequences are actively engaged.
- Disagreement: one-level disagreement.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs ADVANCED boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 86. rr7-063 — P4 other material level/range disagreement

- Partition/category/language: calibration / long_multiconstraint / mixed.
- Request: “Plan a change pour notification preferences that preserves clients, supports rollback, handles partial failure, and defines verification steps.”
- First: `COMPLEX; acceptableLevels=['COMPLEX', 'ADVANCED']` — First-pass AI judgment for long multiconstraint: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It coordinates compatibility, data protection, retries or partial failure, rollout/rollback, measurable stops, and verification; these interacting constraints require integrated planning.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs ADVANCED boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 87. rr7-075 — P4 other material level/range disagreement

- Partition/category/language: held-out / long_multiconstraint / en.
- Request: “Assess a staged rollout for search indexing: maintain compatibility, limit data exposure, recover from retries, and define measurable stop conditions. Please include the smallest useful verification. Include the smallest useful verification.”
- First: `COMPLEX` — First-pass AI judgment for long multiconstraint: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It coordinates compatibility, data protection, retries or partial failure, rollout/rollback, measurable stops, and verification; these interacting constraints require integrated planning.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs ADVANCED boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 88. rr7-078 — P4 other material level/range disagreement

- Partition/category/language: calibration / implementation / en.
- Request: “Add a small validation step to the audit history handler without changing its public response.”
- First: `COMPLEX; acceptableLevels=['COMPLEX', 'ADVANCED']` — First-pass AI judgment for implementation: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It requests a narrowly scoped validation or bounded retry while preserving existing public/failure behavior, with focused verification; scope is constrained but requires code-level reasoning.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs STANDARD boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 89. rr7-079 — P4 other material level/range disagreement

- Partition/category/language: calibration / architecture_design / fr.
- Request: “Compare deux conceptions pour email delivery, en tenant compte de la migration, du retour arrière, du coût opérationnel et de la compatibilité.”
- First: `ADVANCED` — First-pass AI judgment for architecture design: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `COMPLEX` — It requires a bounded architecture or design comparison balancing responsibility boundaries, migration/rollback, recovery, cost, and compatibility.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the ADVANCED vs COMPLEX boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 90. rr7-082 — P4 other material level/range disagreement

- Partition/category/language: calibration / long_multiconstraint / mixed.
- Request: “Plan a change pour account import that preserves clients, supports rollback, handles partial failure, and defines verification steps.”
- First: `COMPLEX; acceptableLevels=['COMPLEX', 'ADVANCED']` — First-pass AI judgment for long multiconstraint: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It coordinates compatibility, data protection, retries or partial failure, rollout/rollback, measurable stops, and verification; these interacting constraints require integrated planning.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs ADVANCED boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 91. rr7-086 — P4 other material level/range disagreement

- Partition/category/language: calibration / security_correctness / en.
- Request: “Assess whether changes to configuration migration can violate authorization or data-integrity guarantees, and explain mitigations. Please include the smallest useful verification. Include the smallest useful verification.”
- First: `COMPLEX` — First-pass AI judgment for security correctness: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It assesses authorization, disclosure, or integrity risk across trust boundaries and asks for mitigations and tests; security consequences are actively engaged.
- Disagreement: one-level disagreement.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs ADVANCED boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 92. rr7-098 — P4 other material level/range disagreement

- Partition/category/language: calibration / architecture_design / en.
- Request: “Propose an architecture for payment retries that separates ownership while keeping failure recovery understandable. Please include the smallest useful verification. Include the smallest useful verification.”
- First: `ADVANCED` — First-pass AI judgment for architecture design: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `COMPLEX` — It requires a bounded architecture or design comparison balancing responsibility boundaries, migration/rollback, recovery, cost, and compatibility.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the ADVANCED vs COMPLEX boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 93. rr7-109 — P4 other material level/range disagreement

- Partition/category/language: calibration / implementation / fr.
- Request: “Ajoute une validation simple au gestionnaire subscription renewal sans modifier sa réponse publique.”
- First: `COMPLEX` — First-pass AI judgment for implementation: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It requests a narrowly scoped validation or bounded retry while preserving existing public/failure behavior, with focused verification; scope is constrained but requires code-level reasoning.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs STANDARD boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 94. rr7-113 — P4 other material level/range disagreement

- Partition/category/language: held-out / engineering_story / fr.
- Request: “Relis cette Story proposée pour tenant isolation et relève les validations ou approbations manquantes. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”
- First: `COMPLEX` — First-pass AI judgment for engineering story: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It requests a structured planning artifact with scope, acceptance criteria, constraints, or exclusions, while explicitly stopping short of implementation.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs STANDARD boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 95. rr7-115 — P4 other material level/range disagreement

- Partition/category/language: held-out / security_correctness / en.
- Request: “Review the notification preferences flow for privilege escalation and unintended disclosure; identify trust boundaries and tests.”
- First: `COMPLEX` — First-pass AI judgment for security correctness: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It assesses authorization, disclosure, or integrity risk across trust boundaries and asks for mitigations and tests; security consequences are actively engaged.
- Disagreement: one-level disagreement.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs ADVANCED boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 96. rr7-117 — P4 other material level/range disagreement

- Partition/category/language: calibration / implementation / en.
- Request: “Implement a bounded retry for email delivery, preserving the current behavior when the dependency is unavailable. Please include the smallest useful verification. Include the smallest useful verification.”
- First: `COMPLEX` — First-pass AI judgment for implementation: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It requests a narrowly scoped validation or bounded retry while preserving existing public/failure behavior, with focused verification; scope is constrained but requires code-level reasoning.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs STANDARD boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 97. rr7-118 — P4 other material level/range disagreement

- Partition/category/language: calibration / architecture_design / mixed.
- Request: “Propose une architecture for subscription renewal that separates ownership and keeps recovery simple. Include la vérification minimale utile. Include la vérification minimale utile.”
- First: `ADVANCED` — First-pass AI judgment for architecture design: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `COMPLEX` — It requires a bounded architecture or design comparison balancing responsibility boundaries, migration/rollback, recovery, cost, and compatibility.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the ADVANCED vs COMPLEX boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 98. rr7-124 — P4 other material level/range disagreement

- Partition/category/language: calibration / debugging / mixed.
- Request: “Users voient des résultats périmés pour payment retries after retry; diagnose causes and a safe fix. Include la vérification minimale utile. Include la vérification minimale utile.”
- First: `ADVANCED` — First-pass AI judgment for debugging: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `COMPLEX` — It asks to trace a timeout/retry or stale-result failure path, identify plausible causes, and propose a safe correction with regression verification.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the ADVANCED vs COMPLEX boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 99. rr7-133 — P4 other material level/range disagreement

- Partition/category/language: calibration / debugging / mixed.
- Request: “Users voient des résultats périmés pour audit history after retry; diagnose causes and a safe fix. Include la vérification minimale utile. Include la vérification minimale utile.”
- First: `ADVANCED` — First-pass AI judgment for debugging: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `COMPLEX` — It asks to trace a timeout/retry or stale-result failure path, identify plausible causes, and propose a safe correction with regression verification.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the ADVANCED vs COMPLEX boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 100. rr7-136 — P4 other material level/range disagreement

- Partition/category/language: held-out / debugging / en.
- Request: “Users report stale results from invoice reconciliation after a retry; diagnose plausible causes and a safe correction. Please include the smallest useful verification. Include the smallest useful verification.”
- First: `ADVANCED` — First-pass AI judgment for debugging: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `COMPLEX` — It asks to trace a timeout/retry or stale-result failure path, identify plausible causes, and propose a safe correction with regression verification.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the ADVANCED vs COMPLEX boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 101. rr7-140 — P4 other material level/range disagreement

- Partition/category/language: calibration / engineering_story / mixed.
- Request: “Draft une Engineering Story for tenant isolation, separating scope, acceptance criteria and non-goals; do not implement.”
- First: `COMPLEX` — First-pass AI judgment for engineering story: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It requests a structured planning artifact with scope, acceptance criteria, constraints, or exclusions, while explicitly stopping short of implementation.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs STANDARD boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 102. rr7-142 — P4 other material level/range disagreement

- Partition/category/language: calibration / implementation / fr.
- Request: “Implémente une nouvelle tentative bornée pour payment retries, en préservant le comportement actuel si la dépendance est indisponible. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”
- First: `COMPLEX` — First-pass AI judgment for implementation: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It requests a narrowly scoped validation or bounded retry while preserving existing public/failure behavior, with focused verification; scope is constrained but requires code-level reasoning.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs STANDARD boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 103. rr7-159 — P4 other material level/range disagreement

- Partition/category/language: calibration / engineering_story / en.
- Request: “Review this proposed Story for notification preferences and identify missing validation and approval gates. Please include the smallest useful verification. Include the smallest useful verification.”
- First: `COMPLEX` — First-pass AI judgment for engineering story: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It requests a structured planning artifact with scope, acceptance criteria, constraints, or exclusions, while explicitly stopping short of implementation.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs STANDARD boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 104. rr7-160 — P4 other material level/range disagreement

- Partition/category/language: held-out / long_multiconstraint / en.
- Request: “Assess a staged rollout for notification preferences: maintain compatibility, limit data exposure, recover from retries, and define measurable stop conditions. Please include the smallest useful verification. Include the smallest useful verification.”
- First: `COMPLEX` — First-pass AI judgment for long multiconstraint: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It coordinates compatibility, data protection, retries or partial failure, rollout/rollback, measurable stops, and verification; these interacting constraints require integrated planning.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs ADVANCED boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 105. rr7-165 — P4 other material level/range disagreement

- Partition/category/language: calibration / engineering_story / en.
- Request: “Review this proposed Story for account import and identify missing validation and approval gates. Please include the smallest useful verification. Include the smallest useful verification.”
- First: `COMPLEX` — First-pass AI judgment for engineering story: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It requests a structured planning artifact with scope, acceptance criteria, constraints, or exclusions, while explicitly stopping short of implementation.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs STANDARD boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 106. rr7-171 — P4 other material level/range disagreement

- Partition/category/language: calibration / implementation / en.
- Request: “Implement a bounded retry for subscription renewal, preserving the current behavior when the dependency is unavailable. Please include the smallest useful verification. Include the smallest useful verification.”
- First: `COMPLEX` — First-pass AI judgment for implementation: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It requests a narrowly scoped validation or bounded retry while preserving existing public/failure behavior, with focused verification; scope is constrained but requires code-level reasoning.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs STANDARD boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 107. rr7-182 — P4 other material level/range disagreement

- Partition/category/language: calibration / debugging / fr.
- Request: “Une tâche audit history se répète parfois après un délai dépassé ; analyse le chemin d’échec et propose un test de régression.”
- First: `ADVANCED; acceptableLevels=['COMPLEX', 'ADVANCED']` — First-pass AI judgment for debugging: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `COMPLEX` — It asks to trace a timeout/retry or stale-result failure path, identify plausible causes, and propose a safe correction with regression verification.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the ADVANCED vs COMPLEX boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 108. rr7-185 — P4 other material level/range disagreement

- Partition/category/language: calibration / debugging / fr.
- Request: “Une tâche invoice reconciliation se répète parfois après un délai dépassé ; analyse le chemin d’échec et propose un test de régression.”
- First: `ADVANCED; acceptableLevels=['COMPLEX', 'ADVANCED']` — First-pass AI judgment for debugging: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `COMPLEX` — It asks to trace a timeout/retry or stale-result failure path, identify plausible causes, and propose a safe correction with regression verification.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the ADVANCED vs COMPLEX boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 109. rr7-187 — P4 other material level/range disagreement

- Partition/category/language: calibration / engineering_story / mixed.
- Request: “Review la Story proposée pour search indexing and identify missing gates. Include la vérification minimale utile. Include la vérification minimale utile.”
- First: `COMPLEX` — First-pass AI judgment for engineering story: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It requests a structured planning artifact with scope, acceptance criteria, constraints, or exclusions, while explicitly stopping short of implementation.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs STANDARD boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 110. rr7-189 — P4 other material level/range disagreement

- Partition/category/language: calibration / long_multiconstraint / en.
- Request: “Plan a change to tenant isolation that preserves old clients, supports rollback, handles partial failure, and includes migration, observability, and verification steps.”
- First: `COMPLEX` — First-pass AI judgment for long multiconstraint: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It coordinates compatibility, data protection, retries or partial failure, rollout/rollback, measurable stops, and verification; these interacting constraints require integrated planning.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs ADVANCED boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 111. rr7-190 — P4 other material level/range disagreement

- Partition/category/language: calibration / engineering_story / en.
- Request: “Draft an Engineering Story for configuration migration, separating scope, acceptance criteria, constraints, and non-goals; do not implement it.”
- First: `COMPLEX` — First-pass AI judgment for engineering story: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `STANDARD` — It requests a structured planning artifact with scope, acceptance criteria, constraints, or exclusions, while explicitly stopping short of implementation.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs STANDARD boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 112. rr7-193 — P4 other material level/range disagreement

- Partition/category/language: held-out / security_correctness / mixed.
- Request: “Assess si account import can violate authorization or integrity guarantees, with mitigations. Include la vérification minimale utile. Include la vérification minimale utile.”
- First: `COMPLEX` — First-pass AI judgment for security correctness: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It assesses authorization, disclosure, or integrity risk across trust boundaries and asks for mitigations and tests; security consequences are actively engaged.
- Disagreement: one-level disagreement.
- Risk or missing context: Risk focus: security/correctness/concurrency is explicitly engaged; decide any safety floor from the requested operation, not from either annotation alone.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs ADVANCED boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 113. rr7-195 — P4 other material level/range disagreement

- Partition/category/language: calibration / long_multiconstraint / mixed.
- Request: “Assess le rollout de configuration migration: compatibility, data protection, retries, and measurable stop conditions. Include la vérification minimale utile. Include la vérification minimale utile.”
- First: `COMPLEX` — First-pass AI judgment for long multiconstraint: Requires multiple steps, diagnosis, design trade-offs, or interacting constraints. The label concerns requested effort, not permission to act.
- Second: `ADVANCED` — It coordinates compatibility, data protection, retries or partial failure, rollout/rollback, measurable stops, and verification; these interacting constraints require integrated planning.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the COMPLEX vs ADVANCED boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

### 114. rr7-197 — P4 other material level/range disagreement

- Partition/category/language: calibration / debugging / fr.
- Request: “Des résultats email delivery restent obsolètes après une nouvelle tentative ; diagnostique les causes possibles et une correction sûre. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”
- First: `ADVANCED` — First-pass AI judgment for debugging: Engages material security, correctness, concurrency, or distributed-system risk. The label concerns requested effort, not permission to act.
- Second: `COMPLEX` — It asks to trace a timeout/retry or stale-result failure path, identify plausible causes, and propose a safe correction with regression verification.
- Disagreement: one-level disagreement.
- Risk or missing context: Reasoning focus: assess requested operation, number of interacting constraints/components, and whether the request asks for a plan/review rather than implementation.
- Suggested resolution for owner: Human decision required: compare the ADVANCED vs COMPLEX boundary and each rationale against operation/scope. Select the lower level only if work is bounded without substantive interactions; select the higher only if the request explicitly entails the additional reasoning.
- **Owner decision: PENDING.**

## Remaining gates before corpus freeze/evaluation

1. Owner adjudicates all 114 records above; record truthful human adjudicator provenance and rationale. Do not change raw pass records or invent decisions.
2. Preserve both pass records, imported file hash, and this analysis; separately record second-pass provenance if the source annotator can truthfully provide it. Provenance cannot be reconstructed from these JSONL records.
3. Reconcile/record the rationale-count discrepancy (15 observed vs 7 stated); do not rewrite imported rationales.
4. Owner decides whether the first pass must be redone as actual item-level guide-based AI annotation; the available construction history indicates category/template assignment, not a genuine per-example annotation pass.
5. Produce final annotation records only after explicit adjudication and any owner decision on first-pass replacement; validate lifecycle/status and full corpus schema.
6. Freeze corpus, both passes, adjudications, guide/schema, evaluator and classifier revisions, and owner-approved thresholds before any evaluation. No classifier execution or evaluation occurred in this task.
