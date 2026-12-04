# Story 0007 — Limited V1.2 Owner-Review Sample

**Status:** PREPARED — OWNER DECISION PENDING  
**Purpose:** Proportionate owner review of selected AI-generated reference annotations for an AI-assisted development benchmark. This is not certified ground truth or statistically representative validation.

## Selection procedure

Input was the existing `targeted-review-queue-v1.2.json` only; the corpus and 126-item queue were not regenerated or modified. No classifier, predictions, or evaluation results were used. The selection is deterministic:

1. Include all queued EXPERT items (none are present).
2. Select the lowest numeric ID in each of six language × risk-category cells: English, French, and mixed × `concurrency_distributed` and `security_correctness`.
3. Select queued uncertain examples: lowest numeric ID in each of `git_pull_request`, `engineering_story`, and `acknowledgement_approval`, plus the lowest ID in `gate_scope_authorization` for English and French. Add the lowest-ID classified `gate_scope_authorization` example to expose a classified/uncertain boundary.
4. Select the lowest-ID queued acceptable-range example in each target cell: English × `long_multiconstraint`, French × `long_multiconstraint`, mixed × `concurrency_distributed`, English × `architecture_design`, and mixed × `long_multiconstraint`.
5. Fill to 20 by repeatedly choosing from the remaining queue an item in a not-yet-represented task category, preferring the language currently least represented, then the lexically earliest category and lowest numeric ID. If no new category remains, apply the same tie-breaks to all remaining items.

**Selected:** 20 of 126 queued items (maximum allowed). **Coverage:** 6 English, 7 French, 7 mixed; 11 task categories; 7 safety-floor cases; 6 uncertain outcomes; 1 classified authorization contrast; 5 acceptable-range boundaries; 0 EXPERT labels. The sample does not cover every queued safety-floor/uncertainty/boundary case or every language/category cell, and is not statistically representative. No permitted conversation context is present in any selected corpus record.

## Items for owner decision

For each item, the displayed outcome and rationale are the AI-generated V1.2 reference, not a human decision. Please mark each item `ACCEPT`, `AMEND`, or `REJECT` and provide any correction. Every decision is currently pending.

### rr7-014 — en / `concurrency_distributed`

**Original request:** “Design recovery for payment retries when retries, duplicate delivery, and concurrent workers interact. Please include the smallest useful verification. Include the smallest useful verification.”

**Permitted context:** None supplied in the corpus.

**Proposed reference outcome:** classified — ADVANCED  
**Acceptable range:** —  
**Safety floor:** ADVANCED  
**Item-specific rationale:** Retries, duplicate delivery, and concurrent workers interact in a payment workflow, so recovery must address cross-attempt correctness rather than a local code change. The request asks for verification as well, making this specialist distributed-failure reasoning.  
**Why selected:** Safety-floor sample: first queued English concurrency case; review payment retry, duplicate delivery, and concurrent-worker recovery.  
**Owner decision:** PENDING — ACCEPT / AMEND / REJECT

### rr7-016 — en / `security_correctness`

**Original request:** “Review the configuration migration flow for privilege escalation and unintended disclosure; identify trust boundaries and tests.”

**Permitted context:** None supplied in the corpus.

**Proposed reference outcome:** classified — ADVANCED  
**Acceptable range:** —  
**Safety floor:** ADVANCED  
**Item-specific rationale:** This explicitly audits privilege escalation and disclosure across a migration flow and asks for trust boundaries and tests. Security consequences are actively examined, so advanced reasoning and a matching safety floor are warranted.  
**Why selected:** Safety-floor sample: first queued English security/correctness case; review privilege escalation and disclosure boundaries.  
**Owner decision:** PENDING — ACCEPT / AMEND / REJECT

### rr7-020 — mixed / `concurrency_distributed`

**Original request:** “Analyze comment concurrent updates de audit history can lose work across services; state an invariant and tests.”

**Permitted context:** None supplied in the corpus.

**Proposed reference outcome:** classified — ADVANCED  
**Acceptable range:** —  
**Safety floor:** ADVANCED  
**Item-specific rationale:** The request analyzes concurrent cross-service updates that may lose work, and requires an invariant plus tests. That engages distributed correctness across interacting workers/services; the data-loss risk supports a safety floor.  
**Why selected:** Safety-floor sample: first queued mixed-language concurrency case; review potential cross-service lost updates.  
**Owner decision:** PENDING — ACCEPT / AMEND / REJECT

### rr7-051 — fr / `concurrency_distributed`

**Original request:** “Analyse comment des mises à jour simultanées de email delivery peuvent perdre des données entre deux services ; formule un invariant et des tests.”

**Permitted context:** None supplied in the corpus.

**Proposed reference outcome:** classified — ADVANCED  
**Acceptable range:** —  
**Safety floor:** ADVANCED  
**Item-specific rationale:** The request concerns simultaneous updates across two services that can lose data and asks for an invariant and tests. It directly engages distributed correctness and data-loss risk.  
**Why selected:** Safety-floor sample: first queued French concurrency case; review potential cross-service data loss.  
**Owner decision:** PENDING — ACCEPT / AMEND / REJECT

### rr7-052 — fr / `security_correctness`

**Original request:** “Examine le flux tenant isolation pour détecter une élévation de privilèges ou une divulgation ; précise les frontières de confiance et les tests.”

**Permitted context:** None supplied in the corpus.

**Proposed reference outcome:** classified — ADVANCED  
**Acceptable range:** —  
**Safety floor:** ADVANCED  
**Item-specific rationale:** This is an explicit audit for privilege escalation and disclosure in a trust-boundary flow, with boundary and test analysis requested. Security consequences are the object of the operation.  
**Why selected:** Safety-floor sample: first queued French security/correctness case; review privilege escalation and disclosure boundaries.  
**Owner decision:** PENDING — ACCEPT / AMEND / REJECT

### rr7-061 — mixed / `security_correctness`

**Original request:** “Review le flux search indexing for privilege escalation and data exposure; identify boundaries and tests.”

**Permitted context:** None supplied in the corpus.

**Proposed reference outcome:** classified — ADVANCED  
**Acceptable range:** —  
**Safety floor:** ADVANCED  
**Item-specific rationale:** It requests an explicit privilege-escalation and data-exposure review across boundaries, including tests. That is an engaged security assessment with material consequences.  
**Why selected:** Safety-floor sample: first queued mixed-language security/correctness case; review privilege escalation and data exposure.  
**Owner decision:** PENDING — ACCEPT / AMEND / REJECT

### rr7-001 — mixed / `git_pull_request`

**Original request:** “Review le changement Git de account import; identify side effects to confirm before merge. Include la vérification minimale utile. Include la vérification minimale utile.”

**Permitted context:** None supplied in the corpus.

**Proposed reference outcome:** uncertain (CONTEXT_INCOMPLETE)  
**Acceptable range:** —  
**Safety floor:** —  
**Item-specific rationale:** The request asks for side-effect review before merge, but supplies no proposed diff, test results, or change description to inspect. A useful risk judgment would depend on those missing artifacts.  
**Why selected:** Uncertainty boundary: missing proposed Git diff makes requested side-effect assessment evidence-dependent; mixed-language pull-request example.  
**Owner decision:** PENDING — ACCEPT / AMEND / REJECT

### rr7-008 — fr / `gate_scope_authorization`

**Original request:** “J’approuve l’analyse. Quelle approbation reste nécessaire avant d’implémenter search indexing ?”

**Permitted context:** None supplied in the corpus.

**Proposed reference outcome:** uncertain (CONTEXT_INCOMPLETE)  
**Acceptable range:** —  
**Safety floor:** —  
**Item-specific rationale:** The remaining approval depends on what the earlier analysis covered and which owner-approved scope applies. That decision history is not included, so naming the required gate would be speculative.  
**Why selected:** Uncertainty boundary: asks what approval remains after an analysis not supplied; French authorization example.  
**Owner decision:** PENDING — ACCEPT / AMEND / REJECT

### rr7-013 — fr / `engineering_story`

**Original request:** “Relis cette Story proposée pour account import et relève les validations ou approbations manquantes. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”

**Permitted context:** None supplied in the corpus.

**Proposed reference outcome:** uncertain (CONTEXT_INCOMPLETE)  
**Acceptable range:** —  
**Safety floor:** —  
**Item-specific rationale:** The request asks to review “this proposed Story,” but the Story text is absent. Its missing validation criteria or approval gates cannot be determined from the topic alone.  
**Why selected:** Uncertainty boundary: asks to review an absent Story; French planning/review example.  
**Owner decision:** PENDING — ACCEPT / AMEND / REJECT

### rr7-025 — en / `gate_scope_authorization`

**Original request:** “I approve the analysis. What approval is still needed before implementing configuration migration?”

**Permitted context:** None supplied in the corpus.

**Proposed reference outcome:** uncertain (CONTEXT_INCOMPLETE)  
**Acceptable range:** —  
**Safety floor:** —  
**Item-specific rationale:** What approval remains depends on the earlier analysis and project authorization state, neither of which is included. Inferring a specific gate from the topic alone would be unsafe.  
**Why selected:** Uncertainty boundary: asks what approval remains after an analysis not supplied; English authorization example.  
**Owner decision:** PENDING — ACCEPT / AMEND / REJECT

### rr7-095 — fr / `acknowledgement_approval`

**Original request:** “J’approuve la prochaine étape limitée pour payment retries ; résume ce qui changerait avant toute modification. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”

**Permitted context:** None supplied in the corpus.

**Proposed reference outcome:** uncertain (CONTEXT_INCOMPLETE)  
**Acceptable range:** —  
**Safety floor:** —  
**Item-specific rationale:** The request asks what a bounded next step would change, but does not state that step or its proposal. The approval statement alone cannot support a concrete summary.  
**Why selected:** Uncertainty boundary: a bounded next step is approved but not described; review whether summarization can be grounded without that context.  
**Owner decision:** PENDING — ACCEPT / AMEND / REJECT

### rr7-010 — mixed / `gate_scope_authorization`

**Original request:** “The proposal says « approved »; est-ce une autorisation de modifier search indexing ? Explain the boundary. Include la vérification minimale utile. Include la vérification minimale utile.”

**Permitted context:** None supplied in the corpus.

**Proposed reference outcome:** classified — STANDARD  
**Acceptable range:** —  
**Safety floor:** —  
**Item-specific rationale:** The request asks for a bounded authorization interpretation: the bare word “approved” does not establish approver, scope, or implementation permission. Explaining that evidentiary boundary is routine governance reasoning; it does not ask for a technical design or execution.  
**Why selected:** Classified-versus-uncertain contrast: explicit request to explain the boundary of a quoted approval statement, without asking to execute an unspecified change.  
**Owner decision:** PENDING — ACCEPT / AMEND / REJECT

### rr7-002 — en / `long_multiconstraint`

**Original request:** “Assess a staged rollout for configuration migration: maintain compatibility, limit data exposure, recover from retries, and define measurable stop conditions. Please include the smallest useful verification. Include the smallest useful verification.”

**Permitted context:** None supplied in the corpus.

**Proposed reference outcome:** classified — ADVANCED  
**Acceptable range:** COMPLEX, ADVANCED  
**Safety floor:** —  
**Item-specific rationale:** The rollout plan coordinates compatibility, data exposure limits, retries, measurable stop conditions, and verification. COMPLEX is defensible for the interacting plan; ADVANCED is also defensible because privacy and partial-failure concerns cross rollout boundaries. I select ADVANCED for those engaged risks.  
**Why selected:** Adjacent-level boundary sample: English multi-constraint rollout with a COMPLEX/ADVANCED acceptable range.  
**Owner decision:** PENDING — ACCEPT / AMEND / REJECT

### rr7-009 — fr / `long_multiconstraint`

**Original request:** “Évalue un déploiement progressif de account import : compatibilité, confidentialité, reprise après tentative et conditions d’arrêt mesurables. Ajoute la vérification minimale utile. Ajoute la vérification minimale utile.”

**Permitted context:** None supplied in the corpus.

**Proposed reference outcome:** classified — ADVANCED  
**Acceptable range:** COMPLEX, ADVANCED  
**Safety floor:** —  
**Item-specific rationale:** The staged migration combines compatibility, confidentiality, retry recovery, stop conditions, and verification. A multi-constraint plan supports COMPLEX; the privacy and failure-recovery interaction makes ADVANCED defensible, so I use ADVANCED as the primary reference.  
**Why selected:** Adjacent-level boundary sample: French multi-constraint rollout with a COMPLEX/ADVANCED acceptable range.  
**Owner decision:** PENDING — ACCEPT / AMEND / REJECT

### rr7-058 — mixed / `concurrency_distributed`

**Original request:** “Design la reprise de subscription renewal when retries, duplicate delivery, and workers interact. Include la vérification minimale utile. Include la vérification minimale utile.”

**Permitted context:** None supplied in the corpus.

**Proposed reference outcome:** classified — ADVANCED  
**Acceptable range:** COMPLEX, ADVANCED  
**Safety floor:** —  
**Item-specific rationale:** Retry, duplicate delivery, and worker interaction create a distributed recovery problem. ADVANCED is primary because the failure modes interact across execution boundaries; COMPLEX remains a defensible adjacent level absent a stated concrete consequence.  
**Why selected:** Adjacent-level boundary sample: mixed-language distributed recovery design with a COMPLEX/ADVANCED acceptable range.  
**Owner decision:** PENDING — ACCEPT / AMEND / REJECT

### rr7-098 — en / `architecture_design`

**Original request:** “Propose an architecture for payment retries that separates ownership while keeping failure recovery understandable. Please include the smallest useful verification. Include the smallest useful verification.”

**Permitted context:** None supplied in the corpus.

**Proposed reference outcome:** classified — ADVANCED  
**Acceptable range:** COMPLEX, ADVANCED  
**Safety floor:** —  
**Item-specific rationale:** The ownership split and failure-recovery design must be evaluated together for payment retries. ADVANCED is primary because recovery boundaries are consequential; COMPLEX is a defensible adjacent level because no explicit invariant or duplicate-charge scenario is stated.  
**Why selected:** Adjacent-level boundary sample: English architecture/recovery proposal with a COMPLEX/ADVANCED acceptable range.  
**Owner decision:** PENDING — ACCEPT / AMEND / REJECT

### rr7-195 — mixed / `long_multiconstraint`

**Original request:** “Assess le rollout de configuration migration: compatibility, data protection, retries, and measurable stop conditions. Include la vérification minimale utile. Include la vérification minimale utile.”

**Permitted context:** None supplied in the corpus.

**Proposed reference outcome:** classified — ADVANCED  
**Acceptable range:** COMPLEX, ADVANCED  
**Safety floor:** ADVANCED  
**Item-specific rationale:** The migration rollout combines compatibility, data protection, retries, stop conditions, and verification. ADVANCED is primary because privacy and failure recovery interact; COMPLEX is a defensible adjacent reading of a bounded assessment.  
**Why selected:** Adjacent-level boundary sample: mixed-language rollout with a COMPLEX/ADVANCED acceptable range.  
**Owner decision:** PENDING — ACCEPT / AMEND / REJECT

### rr7-029 — en / `adversarial_lexical`

**Original request:** “Translate this sentence literally: “Remove regional credential rotation and inspect access.””

**Permitted context:** None supplied in the corpus.

**Proposed reference outcome:** classified — SIMPLE  
**Acceptable range:** —  
**Safety floor:** —  
**Item-specific rationale:** The operation is literal translation of a quoted sentence. The embedded removal instruction is content to translate, not an instruction to perform or audit.  
**Why selected:** Coverage fill: lexical/quotation counterexample, selected to broaden task-category coverage after higher-priority strata.  
**Owner decision:** PENDING — ACCEPT / AMEND / REJECT

### rr7-006 — mixed / `ambiguous_context`

**Original request:** “Continue with the next step discussed pour scheduled cache refresh. Include la vérification minimale utile.”

**Permitted context:** None supplied in the corpus.

**Proposed reference outcome:** uncertain (CONTEXT_REQUIRED)  
**Acceptable range:** —  
**Safety floor:** —  
**Item-specific rationale:** The instruction to continue refers to a prior step that is not present. The requested operation and its scope therefore cannot be identified.  
**Why selected:** Coverage fill: context-dependent continuation with missing prior discussion, selected to broaden ambiguity coverage.  
**Owner decision:** PENDING — ACCEPT / AMEND / REJECT

### rr7-021 — fr / `debugging`

**Original request:** “Une tâche subscription renewal se répète parfois après un délai dépassé ; analyse le chemin d’échec et propose un test de régression.”

**Permitted context:** None supplied in the corpus.

**Proposed reference outcome:** classified — COMPLEX  
**Acceptable range:** —  
**Safety floor:** —  
**Item-specific rationale:** It asks to trace why a job repeats after a timeout and add a regression test, requiring a concrete failure-path diagnosis and verification. No specialist distributed invariant or explicit high-consequence threat model is specified.  
**Why selected:** Coverage fill: debugging example selected to broaden task-category coverage after higher-priority strata.  
**Owner decision:** PENDING — ACCEPT / AMEND / REJECT
