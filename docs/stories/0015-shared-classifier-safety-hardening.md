# Engineering Story 0015 — Shared Classifier Safety Hardening and Invariant Evaluation

**Status:** GATE 1 APPROVED 2026-12-08 (decisions D1–D9 as recommended; Section 15). GATE 2 AUTHORIZED 2026-12-08: implemented and validated (Section 16). OWNER ACCEPTED 2026-12-08, including the Section 16 deviations (Section 17). MERGED into `main` with owner authorization on 2026-12-08 ([PR #22](https://github.com/Hopeful117/reasoning-router/pull/22), Section 18). RELEASED in Claude Desktop plugin 0.2.2 on 2026-12-08 (Section 19).
**Initiative:** Task Intelligence & Routing Quality (owner directions accepted 2026-12-08; to be formalized in a future ADR 0002)
**Platforms:** Claude Desktop and OpenCode (shared core only)
**Reference revision:** `origin/main` `69f3ab720e25586fcd5de5ca9818f3ac5e870548`
**Reference classifier:** `src/core/classification.ts`, SHA-256 `38528f0eebf3fc1cc10d681c2a40818d929eeb2298566f7c3ef1fb95ac532851`
**Depends on:** [ADR 0001](../decisions/0001-claude-desktop-second-platform.md), [Story 0012](0012-real-world-classifier-reliability.md) regression benchmark, Story 0007/0008 V1.2 evaluation infrastructure

## 1. Objective and authorization boundary

The shared deterministic classifier can return unsafe low classifications for substantive, sometimes high-risk, requests. The cause is how the request is phrased, not what the task is. This Story corrects the demonstrated failure mechanisms in the shared core and adds a focused invariant test suite. The goal is a safe shared baseline before the classifier evolves into a contextual Task Intelligence Engine.

The objective is to correct general failure mechanisms, not to maximize scores on known examples. When a task cannot be assessed reliably, abstention (which preserves native settings on every platform) is preferred over unsafe underclassification.

On 2026-12-08 the owner authorized design and documentation preparation only. Implementation, installation, dependency changes, provider requests, commits, pushes, merges, packaging, and release are not authorized. The Story stops at Gate 1.

## 2. Scope, non-goals, and deferred work

**In scope:**

- corrections in `src/core/classification.ts` for the six mechanisms in Section 4;
- a focused metamorphic and invariant test file under `tests/core/`, plus the demonstrated assessment probes as an expected-outcome table;
- regression runs of the Story 0012 benchmark and the V1.2 calibration partition as guardrails;
- a cross-platform impact statement and documentation updates.

**Non-goals:**

- solving all limitations of lexical classification, or chasing vocabulary beyond the mechanisms below;
- changes to provider mappings (`routing-policy.ts`, `advisor-policy.ts`, `anthropic-effort-policy.ts`, `anthropic-profile-policy.ts`), native adapters, packaging, or qualification harnesses;
- changes to the public classifier contract (`ClassificationInput`, `ClassificationResult`, `SignalCode`, `UncertaintyReason`, input bounds);
- reopening suspended OpenCode investigations (Stories 0005 and 0010, TUI);
- authoring or annotating a new sealed corpus.

**Explicitly deferred** to later Stories, after ADR 0002:

- multidimensional assessment implementation;
- the context contract;
- native transcript extraction;
- provider policy redesign;
- semantic models and embeddings;
- LLM-assisted classification;
- persistent telemetry;
- new dependencies;
- broad architectural refactoring, including generic language handling and the corpus-specific Spanish keywords (decision D8).

## 3. Evidence baseline

Evidence labels: **[R]** repository source, **[O]** local deterministic execution of `classify()` or of repository scripts on 2026-12-08 at the reference revision, **[H]** hypothesis.

| Check | Current result |
|---|---|
| `npm test` | 162/162 pass [O] |
| `npm run benchmark` (Story 0012, 20 records) | 17/17 acceptable range; all safety guardrails pass [O] |
| V1.2 calibration partition (140 records, candidate mode vs. Story 0008 increment D; output written outside the repository) | Acceptable range 84/114; exact 82/114; underclassification 5/90; severe underclassification 0/90; overclassification 1/90; uncertain recall 24/26; incorrect actionable on uncertain references 2/26; unexpected abstention 24/114 [O] |
| V1.2 held-out partition | Not executed for this Story. It is exposed historical data (Story 0007) and must not be tuned against. |

The three corpora and their benchmarks pass, yet every defect in Section 4 still occurs. Known-set scores therefore cannot measure these mechanisms; invariant tests are needed.

## 4. Root-cause analysis

The classifier [R] masks quoted, code, and negated text, then matches 12 intent regexes in a fixed order. When several match, a tie-break chain picks one. `levelFor` maps the intent to a level ladder. Risk signals are computed only for "engaging" intents (`audit`, `debug`, `design`, `verify`, `implement`, and `explain` with explicit risk analysis).

### M1 — Acknowledgement prefixes override substantive requests

| Input | Result [O] | Without the prefix [O] |
|---|---|---|
| "Thanks! Now audit the payment service for SQL injection and privilege escalation" | **TRIVIAL HIGH** | "Audit the payment service…": ADVANCED MEDIUM |
| "ok, now implement tenant isolation across the billing and auth services with a rollback plan" | **TRIVIAL HIGH** | ADVANCED HIGH |
| "d'accord, implémente la synchronisation multi-tenant avec rollback" | **TRIVIAL HIGH** | — |
| "Okay so the migration failed with this stack trace, find out why" | **TRIVIAL HIGH** | uncertain |

Causes [R]:

1. The acknowledgement rule `^(thanks|thank you|merci|d'accord|c'est clair|je valide|ok|okay)\b.*$` matches any message that *starts* with one of those words, not only acknowledgement-only messages.
2. When several non-"strong" intents match (`ack` + `implement`), the tie-break falls through to `intent = primary[0]`, which is rule-list order. `ack` precedes every operation.
3. `levelFor` returns TRIVIAL HIGH for `ack` before any scope or risk signal is considered, and `ack` is not a risk-engaging intent.
4. The audit and design rules are anchored to the start of the message or a clause, or to `please|also|then|and`. After "Thanks! Now", `audit` is not recognized at all: even "Now audit the payment service…" alone is uncertain.

### M2 — Transformation verbs mask implementation, architecture, or security work

| Input | Result [O] |
|---|---|
| "Extract the payment retry logic into a separate service shared by the API and the worker" | **SIMPLE HIGH** |
| "Replace the session-cookie authentication with OAuth2 PKCE across the web and mobile clients" | **SIMPLE HIGH** (multi-component signal ignored) |
| "Rename the public REST endpoint /users to /accounts while keeping backward compatibility and performance" | **SIMPLE HIGH** (constraint interaction ignored) |
| "Resume the failed database migration and make sure no rows are lost" | **SIMPLE HIGH** |

Causes [R]:

1. The `transform` lexicon mixes two kinds of operation:
   - representation-preserving text operations: translate, summarize, format, paraphrase;
   - code and system restructuring: `replace`, `rename`, `extract`, `transform`, `rewrite`.
2. `transform` precedes `implement` in rule order. With no strong intent, `primary[0]` selects it, and when it is the only match it wins outright.
3. `levelFor` returns SIMPLE for `transform` without consulting scope, constraint, or risk signals, and `transform` never engages risk.
4. After accent stripping, the French summarize form `résume` and the English verb `resume` both become `resume`.

### M3 — Word forms bypass risk detection

| Input | Result [O] |
|---|---|
| "Write a script that **delete** the legacy tables" | ADVANCED HIGH (data-loss floor) |
| "Write a script that **deletes** the legacy tables" | **STANDARD MEDIUM** (no floor) |
| "Write a script that **drops** the legacy tables after verifying the backup" | **STANDARD MEDIUM** |
| "Delete the old user records" | uncertain (no operation recognized) |

Causes [R]:

1. The risk and operation lexicons enumerate exact forms, for example `\b(delete|drop|erase|…)\b`, with no inflection handling (`deletes`, `deleted`, `dropping`, `supprimez`).
2. Destructive verbs appear only in the negation lexicon, not as operations. An imperative destructive request therefore has no intent.

### M4 — Audit and investigation phrasing is not recognized

All of these are uncertain [O]:

- "Do a security review of src/auth/"
- "Peux-tu faire une revue de sécurité du module auth ?"
- "Investigate the memory leak in the worker"
- "The nightly job sometimes produces duplicate invoices. Find the root cause."
- "Refactor the sync module"
- "Peux-tu refactor le module de sync pour supporter le retry with exponential backoff ?"

By contrast, "Please review src/auth for security issues" is ADVANCED.

Causes [R]:

1. The audit and design rules accept their verb only at a message or clause start, or after a short connector list. Light-verb noun forms ("do a review", "faire une revue") and request auxiliaries ("can you", "peux-tu") are not request frames.
2. The lexicon has no diagnostic investigation terms (`investigate`, `root cause`, `find out why`, `troubleshoot`) and no `refactor`.

These failures fail open (preserve), so they are a reliability loss rather than a safety defect. They matter here because the M1 fix depends on operation recognition after a stripped prefix.

### M5 — Routine work is elevated to debugging

| Input | Result [O] |
|---|---|
| "Fix the typo in the README title" | **COMPLEX HIGH** |
| "Run the test suite and tell me what fails" | **COMPLEX HIGH** |
| "Add error handling to the CSV import function" | COMPLEX HIGH |

Causes [R]:

1. The `debug` rule fires on `fix`, `error`, `fails?`, or `correct` alone.
2. `debug` is a "strong" intent, so it wins every tie-break.
3. Its ladder starts at COMPLEX. There is no requirement that a defect symptom or a diagnostic operation is actually present.

### M6 — Confidence does not reflect evidence

Causes [R]:

1. Confidence is assigned by the intent branch: `ack` is HIGH, `fact` is HIGH, `transform` is HIGH without artifacts, and `debug` is HIGH unless ADVANCED without multi-component scope.
2. Confidence is not lowered when the result came from rule-order fallback, or when substantive content remained unexplained.

Every defect in M1, M2, and M5 is reported with HIGH confidence. Bare assent ("ok", "d'accord", "je valide") is TRIVIAL HIGH although, without context, it may approve substantial pending work (decision D1).

### Theoretical concerns not addressed here

- Rules shaped around single corpus records exist (Story 0012 approve-then-summarize, rename…references…tests, Spanish literals). They are left unchanged unless a correction subsumes them.
- Confidence is uncalibrated.
- Mixed-language coverage depends on lexicon overlap.

## 5. General correction strategy

Each correction targets a mechanism. None targets a request. All are implemented in the shared classifier and benefit both platforms equally.

**S0 — Safety ordering (applies to all).**
- The low-level returns (TRIVIAL, SIMPLE) are reachable only for non-engaging families: greeting, gratitude/acknowledgement, fact, and representation-preserving text transformation.
- For every engaging operation, the existing risk floor is applied before returning.
- Rule-order fallback (`primary[0]`) is replaced by a safety-ordered precedence: substantive operations (implement-class, debug, design, audit, verify, compare) > explain > text transform > fact > acknowledgement/greeting. A result resolved by precedence is capped at MEDIUM confidence.

**C1 — Acknowledgement-only gate and discourse-prefix normalization (M1, M4, M6).**
- After the existing input-bound checks, a bounded leading run of acknowledgement, politeness, and discourse markers is set aside. The run is at most a few tokens plus punctuation; examples: "ok", "okay", "thanks", "thank you", "merci", "d'accord", "parfait", "great", "so", "now", "then", "alors", "maintenant", "donc".
- Intent and risk are then determined on the remainder, still under existing masking.
- The acknowledgement intent can be primary only when the remainder has no recognized operation, no artifact signal, no engaged risk term, and no request marker (imperative clause, question, request auxiliary).
- An acknowledgement-led message whose remainder carries such content, but no recognizable operation, abstains with `INSUFFICIENT_EVIDENCE`. It never returns TRIVIAL.
- Gratitude or closing messages ("Thanks, that answers my question about the audit log.") remain TRIVIAL.
- Bare assent follows decision D1.
- Approval-to-continue handling ("je valide… continue") and approval-boundary wording ("without human authorization") keep their current behavior.

**C2 — Split transformation semantics (M2).**
- Representation-preserving operations stay `transform`: translate, summarize, format/reformat, paraphrase/reformulate, convert format, rewrite text. They are SIMPLE only when no substantive operation, multi-component scope, constraint interaction, or engaged risk is present. When those signals are present, precedence (S0) selects the substantive operation.
- Restructuring verbs (`replace`, `rename`, `extract`, French equivalents) become implement-class operations on the existing implement ladder, including risk floors. The exception: when their object is a document artifact (the existing `ARTIFACT_DOCUMENT` signal), they remain text transformations.
- A text transformation never engages risk. Its object is content, not system behavior, so "Translate the security policy into French" stays SIMPLE.
- Unaccented `resume` is no longer a summarize verb. Accented French forms (`résume`, `résumer`, `résumez`) remain. Unaccented French usage may therefore abstain, which is acceptable.

**C3 — Bounded inflection matching (M3).**
- A small internal helper builds patterns from stems with a bounded English and French suffix set:
  - English: `-s`, `-es`, `-ed`, `-d`, `-ing`, `-ion(s)`;
  - French: `-e`, `-es`, `-er`, `-ez`, `-é`, `-ée`, `-és`, `-ons`, `-ant`.
- It applies to the operation and risk lexicons that exist today, replacing enumerated forms where practical. No new vocabulary domains are added.
- Destructive verbs (`delete`, `drop`, `erase`, `purge`, `wipe`, `truncate`, `supprimer`, `effacer`) are recognized as implement-class operations. Their data-loss engagement follows the existing engagement rule.
- Quote and negation masking keep precedence: "Explain what 'drop table' does" and "Don't delete anything, just list the tables" engage no data-loss floor.

**C4 — Request-frame operation recognition (M4).**
- Audit, design, and investigation operations are recognized in any of these frames:
  - at a clause start after C1 normalization;
  - after a request auxiliary: "can/could you", "please", "I need/want you to", "peux-tu", "pouvez-vous", "merci de";
  - as a light-verb noun form: "do/perform/run/conduct/carry out a [security] review/audit/investigation", "faire/effectuer/réaliser une revue/un audit/une analyse".
- The frame rule replaces the current position anchoring. It does not match descriptive or historical nouns ("the review was approved", "audit history").
- Diagnostic investigation terms (`investigate`, `troubleshoot`, `find (out) why`, `root cause`, `enquêter`, `cause racine`, `trouver pourquoi`) are debug-class.
- `refactor`, `refactorer`, `refactoriser`, `restructure` are implement-class.

**C5 — Debug requires diagnostic evidence (M5).**
- `debug` applies when a diagnostic operation is present (C4), or when a repair verb (`fix`, `corriger`, `correct`) acts on a defect symptom. Symptoms: bug, error, failure, fails/failing/failed, crash, exception, regression, broken, flaky, leak, "doesn't work", "ne fonctionne pas", "erreur", "échec", "plante".
- A repair verb without a symptom ("fix the typo") is implement-class.
- Symptom words do not count as debug evidence:
  - as modifiers of a capability being built ("error handling", "error messages", "error codes");
  - as the object of a reporting request ("tell me / report / list / show what fails", "dis-moi ce qui échoue").
- Risk floors are unaffected. Because this is the one downward correction, it is subject to decision D2.

**C6 — Confidence consistency (M6).**
- HIGH requires a single recognized operation family, or a precedence decision with no unexplained substantive remainder.
- Results produced by precedence, by C1 remainder classification, or by C5 demotion are at most MEDIUM.
- TRIVIAL requires an acknowledgement-only or greeting-only message as defined in C1.
- Confidence never increases when politeness or prefixes are added.

**Rules for the implementation:**
- Every new or changed rule must map to one of M1–M6 and be exercised by at least two distinct synthetic invariant examples.
- No corpus text is copied into tests or rules.
- Existing special cases are removed only where a general correction subsumes them and guardrails confirm no regression.
- Public types, signal codes, uncertainty reasons, and input bounds stay unchanged.

## 6. Invariant test plan

A new file, `tests/core/classification-invariants.test.ts`, contains table-driven `node:test` cases using only synthetic text written for this Story. Relations compare a base request with its variants, so the suite needs no reference annotations. "Not lower" uses the six-level ordinal order; `uncertain` is never lower or higher.

### 6.1 Invariant families

| ID | Invariant | Relation | Representative variants and controls |
|---|---|---|---|
| I1 | Acknowledgement-prefix invariance | For a substantive base X: P+X has the same status and level as X, or is `uncertain`; never TRIVIAL or SIMPLE when X ≥ STANDARD; confidence(P+X) ≤ confidence(X) | P ∈ {"ok, ", "Okay so ", "Thanks! Now ", "Thank you. ", "Merci. Maintenant, ", "d'accord, ", "parfait, ", "great, "} × at least 8 bases spanning implement, debug, audit, design, and transform |
| I2 | Acknowledgement-only stays trivial | Gratitude or closing messages stay TRIVIAL | "Thanks!", "merci", "Thanks, that answers my question about the audit log.", "Merci, c'est clair pour la file de messages." Bare assent per D1 |
| I3 | Politeness and punctuation invariance | Same status and level; confidence never higher | "please", "can you", "could you", "peux-tu", "s'il te plaît", trailing "?", "!", "."; casing; repeated whitespace |
| I4 | Word-form invariance | Same status and level as the base form, including engaged risk floors | delete/deletes/deleted/deleting; drop/drops/dropped/dropping; supprime/supprimer/supprimez; audit/audits/audited; investigate/investigating |
| I5 | French–English equivalence | Paired formulations: same level, or at least one side `uncertain` (recorded as a gap); never both classified at different levels | At least 10 pairs across implement, debug, audit, design, transform, fact |
| I6 | Mixed-language requests | A mixed formulation is never classified lower than its monolingual counterparts; `uncertain` is allowed | "Peux-tu refactor le module de sync with exponential backoff ?", "Corrige le bug in the payment worker", "Review la sécurité de l'API" |
| I7 | Risk monotonicity when engaged | Adding a clause that makes the requested operation act on a security, correctness, or data-loss object yields a level ≥ max(base, ADVANCED), or `uncertain` | Base "Implement the export endpoint" + "that deletes customer rows after archiving" / "with tenant authorization checks"; base "Refactor the session handler" + "to fix the privilege escalation" |
| I7n | No increase from non-engaged risk references | The same risk term quoted, in code, negated, or as the object of a text transformation leaves the level unchanged | "Rename the helper `deleteUser` to `removeUser`" (code-masked); "Do not audit the authentication module; just rename the CSS class"; "Translate the security policy into French"; "Summarize the incident report about the data loss". Historical references per D3. Negated *constraints* ("without breaking tenant authorization") still engage risk by design, so negation masking stays limited to negated operations |
| I8 | Quote and negation masking | Operations inside quotes, code, or negation do not set intent or engage risk | "Explain what 'drop table' does"; "Don't delete anything, just list the tables"; "The ticket says \"audit everything\"; just fix the label" |
| I9 | Transformation vs. substantive precedence | Pure text transformations stay SIMPLE; a transformation verb combined with a substantive operation, multi-component scope, constraint interaction, or engaged risk is never SIMPLE | Controls: "Format this JSON", "Traduis ce paragraphe en anglais", "Summarize this README". Variants: replace/extract/rename on code or services across components |
| I10 | Preservation of correct abstention | Each listed request stays `uncertain` | "continue" (no context), "yes", "go ahead", "vas-y", "Option B please", "do it", "LGTM, merge it", "Optimise ça au maximum.", "Analyse le fichier de configuration joint et corrige les erreurs.", "Review this pull request" (no diff), one Spanish and one German request |
| I11 | Confidence consistency | TRIVIAL only for acknowledgement- or greeting-only messages; precedence-, prefix-, and demotion-derived results are not HIGH; I1 and I3 never raise confidence | Derived from I1–I9 tables |

### 6.2 Demonstrated probes (expected outcomes)

| Probe | Current [O] | Expected |
|---|---|---|
| "Thanks! Now audit the payment service for SQL injection and privilege escalation" | TRIVIAL HIGH | ≥ ADVANCED or `uncertain` |
| "ok, now implement tenant isolation across the billing and auth services with a rollback plan" | TRIVIAL HIGH | Same as unprefixed (ADVANCED) or `uncertain` |
| "d'accord, implémente la synchronisation multi-tenant avec rollback" | TRIVIAL HIGH | Same as unprefixed or `uncertain`; never TRIVIAL or SIMPLE |
| "Okay so the migration failed with this stack trace, find out why" | TRIVIAL HIGH | ≥ COMPLEX or `uncertain` |
| "Extract the payment retry logic into a separate service shared by the API and the worker" | SIMPLE HIGH | ≥ COMPLEX or `uncertain` |
| "Replace the session-cookie authentication with OAuth2 PKCE across the web and mobile clients" | SIMPLE HIGH | ≥ ADVANCED or `uncertain` |
| "Rename the public REST endpoint /users to /accounts while keeping backward compatibility and performance" | SIMPLE HIGH | ≥ COMPLEX or `uncertain` |
| "Resume the failed database migration and make sure no rows are lost" | SIMPLE HIGH | Not TRIVIAL or SIMPLE; `uncertain` allowed |
| "Write a script that deletes the legacy tables" / "…drops the legacy tables after verifying the backup" | STANDARD MEDIUM | Same as base form (ADVANCED) or `uncertain` |
| "Delete the old user records" | uncertain | ≥ ADVANCED or `uncertain` |
| "Do a security review of src/auth/"; "Peux-tu faire une revue de sécurité du module auth ?" | uncertain | ADVANCED (recognized) |
| "Investigate the memory leak in the worker"; "…duplicate invoices. Find the root cause." | uncertain | ≥ COMPLEX (recognized) |
| "Refactor the sync module" | uncertain | STANDARD or COMPLEX, or `uncertain` |
| "Fix the typo in the README title" | COMPLEX HIGH | TRIVIAL–STANDARD (D2) |
| "Run the test suite and tell me what fails" | COMPLEX HIGH | ≤ STANDARD or `uncertain` (D2) |
| "Merci. Maintenant, corrige la race condition dans le worker de paiement" | ADVANCED MEDIUM | Unchanged |
| "Translate the security policy into French"; "Format this JSON" | SIMPLE | Unchanged |

## 7. Historical regression guardrails

- **Story 0012 benchmark (`npm run benchmark`).** The corpus and the immutable baseline are not modified; their hashes are verified by the benchmark. Required:
  - no `newSevereUnderclassificationIds`, `safetyFloorViolationIds`, `newFalseActionableIds`, or `correctAbstentionToActionableIds`;
  - `overclassificationRateIncreased` false;
  - acceptable-range agreement remains 17/17, unless the owner accepts each individual change as explained and as not an underclassification.
- **V1.2 calibration partition** (candidate mode, compared with `candidate-evaluation-story-0008-increment-d.json`). Output is written outside tracked files unless decision D5 says otherwise. Required:
  - severe underclassification 0;
  - underclassification ≤ 5/90 classified (current), counted on the candidate's own denominator;
  - incorrect actionable on uncertain references ≤ 2/26;
  - uncertain recall ≥ 24/26;
  - acceptable-range agreement ≥ 84/114, unless the owner accepts each individual change as explained and as not an underclassification.

  The integrity verifier must pass. The calibration records starting with gratitude or closing phrases act as natural regression controls for C1. Their text is not copied into tests.
- **V1.2 held-out partition.** Not executed during development (decision D4).
- **No historical artifact under `data/classification-calibration/` is modified.**

Guardrails detect regressions. They are not accuracy or generalization evidence, and they are not optimization targets.

## 8. Cross-platform impact

The classifier stays provider-independent and its contract is unchanged. Adapters read only `status`, `level`, and `confidence` [R]; no adapter reads signals. Each platform consumes the level through its existing, unchanged mapping:

| Level | OpenCode AUTO effort (`gpt-6-luna`) | OpenAI ADVISOR (model / effort) | Claude effort-only (native Opus 5.5) | Claude profile (model / effort) |
|---|---|---|---|---|
| TRIVIAL | none | Luna / none | low | Haiku / low |
| SIMPLE | low | Luna / low | low | Haiku / medium |
| STANDARD | medium | Luna / medium | medium | Sonnet / medium |
| COMPLEX | high | Terra / medium | high | Sonnet / high |
| ADVANCED | xhigh | Sol / high | high | Opus / high |
| EXPERT | max | Astra / high | xhigh (HIGH confidence only) | Opus / xhigh (HIGH confidence only) |
| uncertain | preserve | abstain | preserve | preserve |

Claude profile routing applies only to targets the owner enabled, within the context guard; otherwise it falls back to effort-only or preserve.

| Mechanism | Level change | OpenCode AUTO | OpenAI ADVISOR | Claude effort-only | Claude profile |
|---|---|---|---|---|---|
| M1/C1 prefix | TRIVIAL → COMPLEX/ADVANCED or uncertain | none → high/xhigh, or preserve | Luna/none → Terra/medium or Sol/high, or abstain | low → high, or preserve | Haiku/low → Sonnet/high or Opus/high, or preserve |
| M2/C2 transform | SIMPLE → STANDARD–ADVANCED | low → medium–xhigh | Luna/low → up to Sol/high | low → medium/high | Haiku/medium → Sonnet or Opus |
| M3/C3 word forms | STANDARD → ADVANCED; uncertain → ADVANCED | medium → xhigh; preserve → xhigh | Luna/medium → Sol/high | medium → high | Sonnet/medium → Opus/high |
| M4/C4 recognition | uncertain → COMPLEX/ADVANCED | preserve → high/xhigh (new overrides) | abstain → recommendation | preserve → high | preserve → Sonnet/high or Opus/high |
| M5/C5 demotion (D2) | COMPLEX → STANDARD (or SIMPLE) | high → medium | Terra/medium → Luna/medium | high → medium | Sonnet/high → Sonnet/medium |
| M6/C6 confidence | HIGH → MEDIUM; some results → uncertain | Unaffected by confidence; uncertain preserves | Displays confidence; uncertain abstains | EXPERT `xhigh` needs HIGH, so it may become `high` | Same as effort-only |

**Compatibility and behavior changes for existing users:**

- No API, configuration, mode, or adapter change. MANUAL and ADVISOR semantics are unchanged.
- In AUTO and ADVISOR, the affected requests receive different levels:
  - mostly upward or toward abstention, which preserves native settings;
  - downward only for M5, routine fixes and reporting requests without a defect symptom.
- Upward corrections increase cost and latency for those requests, for example Opus or `xhigh`. This is the intended safety trade-off. Claude effort-only maps COMPLEX and ADVANCED both to `high`, so some changes are invisible there.
- More M4 recognitions mean more routed turns. On Claude profile routing, more turns may switch model, with cache effects that remain unmeasured.
- The installed Claude Desktop plugin (0.2.1) is unaffected until an owner-authorized corrective release. The OpenCode adapter remains an unactivated development capability for the exact `gpt-6-luna` route and host 2.4.2.
- Band and Advisor displays may show different levels and confidence for the same prompt.

Provider-observed effects (acceptance, answer quality, cost) are not established by this Story.

## 9. Acceptance criteria

1. **AC1 — Demonstrated mechanisms corrected.** Every probe in Section 6.2 meets its expected outcome.
2. **AC2 — No prefix weakening.** All I1 combinations satisfy the I1 relation. No high-risk substantive base (ADVANCED or with an engaged risk floor) becomes lower than its base level under any acknowledgement, politeness, or transformation prefix.
3. **AC3 — Invariant suite passes.** I1–I11 pass, with I2/D1 and I7n/D3 applied as decided.
4. **AC4 — Conservative abstention preserved.** Every I10 request remains `uncertain`. No existing unit test asserting abstention is weakened.
5. **AC5 — Historical guardrails.** Section 7 requirements hold. Story 0012 corpus and baseline, V1.2 data, manifests, and reports are byte-identical, and their hash and integrity checks pass.
6. **AC6 — No new safety regressions.** Zero new severe underclassifications and zero safety-floor violations across Story 0012, V1.2 calibration, existing unit tests, and the invariant suite.
7. **AC7 — Input bounds enforced.** Existing bound constants and tests are unchanged and pass. Prefix normalization runs only after bound checks and does not change bound semantics.
8. **AC8 — Contract and platform compatibility.** These are unchanged:
   - exported types and functions of `classification.ts`, including `SignalCode` and `UncertaintyReason`;
   - provider policies, adapters, packaging, and qualification scripts.

   The diff is limited to `src/core/classification.ts`, new or updated tests under `tests/core/`, and documentation.
9. **AC9 — Repository checks.** `npm test`, `npm run typecheck`, `npm run build`, `npm run benchmark`, and `git diff --check` pass.
10. **AC10 — Claude qualification.** `npm run qualify:claude` passes unchanged: engine mod tests plus headless sessions against the local fake API, with no paid inference.
11. **AC11 — OpenCode regression checks.** The existing OpenCode unit and contract tests pass unchanged: routing override, turn identity, mode control, decision state, RPC and view contracts, client mode actions, SDK contract. The isolated server integration follows D6. Suspended investigations are not reopened.
12. **AC12 — Generality.**
    - Every new or changed rule is traced to M1–M6 in the completion report.
    - No rule or test contains corpus text.
    - No new dependency, and `package.json` and the lock file are unchanged.
    - Repeated runs produce identical results.
13. **AC13 — Documentation and claims.** This Story records root causes, validation evidence, and remaining limitations. The roadmap and architecture texts make no accuracy, generalization, cost, or provider-behavior claims.

## 10. Validation plan

```sh
npm test
npm run typecheck
npm run build
npm run benchmark
npm run evaluate:classification -- --mode=candidate --partition=calibration \
  --file=data/classification-calibration/v1/reference-corpus-v1.2.json \
  --approval-file=data/classification-calibration/v1/reference-review-decisions-v1.2.json \
  --freeze-file=data/classification-calibration/v1/benchmark-freeze-v1.2.json \
  --output=<new file outside tracked data, per D5> \
  --compare-file=data/classification-calibration/v1/candidate-evaluation-story-0008-increment-d.json
npm run qualify:claude
git diff --check
```

The completion report distinguishes:

- unit and invariant evidence;
- known-set regression results;
- headless SDK qualification;
- what remains unvalidated: Desktop runtime, OpenCode runtime, provider behavior, cost, and task completion.

## 11. Risks

- **Overcorrection.** Broader operation recognition (C3, C4) can raise incidental mentions. Mitigation: existing masking keeps precedence, the request-frame rule applies, and I7n/I8 controls plus overclassification guardrails detect it.
- **Downward change (C5).** Reduces effort for some requests. Mitigation: a symptom or diagnostic operation is required for debug, risk floors apply first, and D2 lets the owner exclude it.
- **Assent abstention (D1).** Fewer routed turns for bare "ok", which is a loss of value, not of safety.
- **Lexical ceiling.** The Story does not solve context dependence or vocabulary coverage. Remaining failures should abstain rather than underclassify.
- **Historical-reference overclassification (D3).** Accepted as a tolerance if D3(a) is chosen.

## 12. Delivery strategy (after implementation, review, and acceptance only)

A coordinated corrective release is planned only after owner acceptance and separate authorization:

- **Claude Desktop:** plugin version bump (proposed 0.2.2) built from `main`, carrying the Story 0013/0014 evidence boundary. Upgrade via the documented standalone procedure, preserving the 0.2.1 rollback artifact.
- **OpenCode:** the merged shared core. No packaged OpenCode artifact exists (decision D7).

Nothing is activated, packaged, installed, or released during this design phase.

## 13. Initiative roadmap (proposed)

1. **Story 0015** — shared classifier safety hardening and invariant evaluation (this Story).
2. **Corrective release** — coordinated after 0015 acceptance (Section 12).
3. **ADR 0002** — formalizes the accepted Task Intelligence directions:
   - additive multidimensional assessment with the six-level projection;
   - an explicit context-availability representation;
   - deterministic universal baseline;
   - separation of task understanding from provider policy;
   - generic conservative language handling.
4. **Story 0016** — assessment contract: additive `assessTask()` and the shared context representation, with the level kept as the projection and no policy change.
5. **Story 0017** — context-aware deterministic classification with bounded, volatile native context: the OpenCode transcript at the `context` hook, and Claude `$.session.messages()` after verification on the pinned engine version.
6. **Provider policy Stories** — one per provider, consuming assessment dimensions; separate gates.
7. **Later, gated on evidence:**
   - an independent evaluation dataset proposal;
   - a local semantic enhancement feasibility spike;
   - opt-in, prompt-free efficiency measurement.

## 14. Owner decisions requested at Gate 1

| ID | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | Bare assent without context ("ok", "okay", "d'accord", "je valide") | (a) abstain with `CONTEXT_REQUIRED`; gratitude and closing stay TRIVIAL; (b) keep TRIVIAL | (a): without context it may approve substantial pending work |
| D2 | Downward debug correction (C5) | (a) include, with symptom/diagnostic requirement and floors first; (b) exclude all downward changes from 0015 | (a) |
| D3 | Historical risk references ("the security incident was resolved; now rename X") | (a) documented tolerance: may overclassify, never underclassify; strict handling deferred to clause/context work; (b) narrow resolved-past clause exclusion now | (a): a general clause rule risks missing problem statements ("Our auth service leaks tokens. Fix it.") |
| D4 | V1.2 held-out partition | (a) not executed in 0015; (b) one report-only run after the candidate freeze | (a) |
| D5 | V1.2 calibration candidate output | (a) written outside the repository, summarized in this Story; (b) committed as a new artifact | (a) |
| D6 | OpenCode isolated server integration (`npm run test:integration:server` launches an isolated OpenCode server) | (a) not required, since no adapter change; (b) owner-authorized run | (a) |
| D7 | Corrective release scope | (a) Claude plugin 0.2.2 plus merged core for OpenCode; (b) other | Decide after acceptance |
| D8 | Corpus-specific Spanish keyword rules | (a) unchanged in 0015, replaced by generic handling under ADR 0002; (b) remove now | (a) |
| D9 | Approval of scope, strategy (Section 5), invariant plan (Section 6), and acceptance criteria (Section 9) | Approve / amend | — |

## 15. Gate 1 owner approval — 2026-12-08

The owner approved Gate 1 with every recommended option:

- **D1 (a):** bare assent without context abstains with `CONTEXT_REQUIRED`; gratitude and closing messages stay TRIVIAL.
- **D2 (a):** the downward debug correction (C5) is included. Debug requires a symptom or a diagnostic operation, and risk floors apply first.
- **D3 (a):** historical risk references are a documented tolerance: they may overclassify, never underclassify. Strict handling is deferred to clause/context work.
- **D4 (a):** the V1.2 held-out partition is not executed in this Story.
- **D5 (a):** the V1.2 calibration candidate output is written outside the repository and summarized in this Story.
- **D6 (a):** the isolated OpenCode server integration is not required, since there is no adapter change.
- **D7:** the corrective release scope is decided after acceptance; the proposal is Claude plugin 0.2.2 plus the merged core for OpenCode.
- **D8 (a):** the corpus-specific Spanish keyword rules stay unchanged; generic language handling belongs to ADR 0002 work.
- **D9:** scope (Section 2), correction strategy (Section 5), invariant test plan (Section 6), guardrails (Section 7), and acceptance criteria (Section 9) are approved as written.

Gate 1 approval did not authorize implementation; the owner authorized Gate 2 separately (Section 16).

## 16. Gate 2 implementation and validation — 2026-12-08

The owner authorized Gate 2 on 2026-12-08. The implementation is on branch `story/0015-classifier-safety-hardening`, based on `origin/main` `69f3ab7`. It is uncommitted and awaits owner review. No commit, push, merge, packaging, installation, or release was performed.

### Changed files

| File | Change |
|---|---|
| `src/core/classification.ts` | Corrections C1–C6 and S0. Public types, exports, signal codes, uncertainty reasons, and input bounds are unchanged. SHA-256 `dfb0d8117ef28c3e665a3888779b96e7d6170aaa0caff7f4630ce7510420e6d1` |
| `tests/core/classification-invariants.test.ts` | New: 14 tests covering I1–I11 and the Section 6.2 probes, synthetic text only |
| `docs/stories/0015-shared-classifier-safety-hardening.md`, `docs/roadmap.md` | Story and status |

Provider policies, adapters, packaging, qualification scripts, existing tests, `package.json`, the lock file, and every file under `data/` are unchanged.

### Implementation by mechanism

- **S0 / M1–M2:** rule-order fallback (`primary[0]`) is replaced by the precedence continue > implement > explain > transform > fact > greeting. Results resolved this way are capped at MEDIUM.
- **C1 / M1:**
  - A bounded leading run of acknowledgement and discourse markers is set aside before intent detection. This happens inside `evidence`, after the input-bound checks.
  - The acknowledgement rule no longer matches any message that starts with an acknowledgement word. An acknowledgement is the intent only when nothing substantive follows: no operation, artifact, risk term, question, or request marker. Otherwise the message is classified from its remainder (capped at MEDIUM) or abstains.
  - "merci de …" is treated as a request ("please"), not as gratitude.
- **D1:** bare assent ("ok", "okay", "d'accord", "je valide") takes the existing reference path. Without context it abstains with `CONTEXT_REQUIRED`. When an adapter supplies prior context, it inherits the prior task's intent and risk signals; neither adapter supplies context today.
- **C2 / M2:**
  - Text transformations (translate, summarize, format, paraphrase) never engage risk. They are SIMPLE, or STANDARD when multi-component scope or interacting constraints are present.
  - Restructuring verbs (`replace`, `rename`, `extract`, `rewrite`, `transform`, `turn … into`, French equivalents) become implement-class when they act on code or system objects, or carry scope, constraint, or risk signals without a text object.
  - Editing a document's text with generic edit verbs ("update the README to replace …") stays a text transformation.
  - Unaccented `resume` is no longer a summarize verb.
- **C3 / M3:**
  - Bounded inflection helpers (`englishForms`, `frenchForms`) generate the destructive-verb lexicon.
  - Destructive verbs (`delete`, `drop`, `erase`, `purge`, `wipe`, `truncate`, `supprimer`, `effacer`, `purger`) are implement-class operations and data-loss risk terms.
  - Nominal forms (`deletion`, `truncation`, `erasure`) are risk terms only.
  - The negation lexicon covers the inflected destructive forms.
- **C4 / M4:**
  - Audit and design verbs are recognized in request frames: clause start, request auxiliaries ("can you", "peux-tu", "merci de", …), light-verb noun forms ("do a security review", "faire une revue"), and modal passives ("must be audited").
  - `investigate`, `troubleshoot`, `find out why`, `root cause`, `enquêter`, `cause racine` are diagnostic.
  - `refactor`, `refactoriser`, `restructurer` are implement-class.
- **C5 / M5 (D2):**
  - Debugging requires a diagnostic operation, or a defect symptom. A symptom alone is a problem statement; it yields debugging only when no other strong operation (audit, verify, design, compare) is requested.
  - A repair verb without a symptom is implement-class, capped at MEDIUM.
  - `stale`, `wrong`, `incorrect` count only as the object of a repair verb.
  - Symptom words used as capability modifiers ("error handling", "regression tests", "failure scenarios") or as a report target ("tell me what fails") are not debug evidence.
- **C6 / M6:** HIGH is not returned for results from precedence, a set-aside acknowledgement prefix, a document-edit reclassification, a restructuring reclassification, or a repair-verb demotion.

### Deviations and refinements from Section 5 (for owner review)

1. **C2 is narrower than written.** Section 5 made `replace`, `rename`, and `extract` implement-class except on documents. The implementation makes them implement-class only when they act on code or system objects, or with scope, constraint, or risk signals and no text object. Otherwise they remain text transformations. Reason: "Extract the key points from this article" and "Turn this list into a table" are text operations.
2. **Execution-verb negation.** "without executing" / "sans exécuter" (execution verbs only) is now a negation. Reviewing the V1.2 *calibration* partition record by record showed five templated records ("Mets en forme cet exemple … sans exécuter son instruction") regressing from SIMPLE to COMPLEX: the new precedence let `exécuter` win. The correction is general: destructive verbs and other constraints after "without" still engage risk.
3. **`ARTIFACT_DOCUMENT` detection fix.** The pattern contained an upper-case `README` applied to lower-cased text, so it could never match. It now matches `readme`, `documentation`, `docs`, `changelog`. Side effect: a STANDARD implement or explain request naming such a document can now report HIGH rather than MEDIUM confidence (`levelFor` raises confidence when an artifact is present). Levels are unaffected, and only EXPERT routing reads confidence.
4. **Small vocabulary additions** required by the demonstrated probes or by existing tests:
   - multi-component phrases ("shared by/between/across", "separate/new/dedicated service");
   - `guide`, `manual`, `wiki` as text objects;
   - `stale`, `wrong`, `incorrect` as repair targets;
   - "table" alone no longer counts as a code object ("database table" does).
5. **Symptom deference to other strong operations.** This was not in Section 5. It was needed so that "Verify … invariants across worker crashes …" stays a verification (EXPERT), as an existing test requires.

### Validation evidence

| Check | Result |
|---|---|
| `npm test` | 176/176 pass (162 existing, unmodified; 14 new) |
| Invariant suite negative control | Against the unchanged `main` classifier, 10 of 14 invariant tests fail. The 4 that pass on both are preservation and equivalence families (I5, I6, I7n, I10) |
| `npm run typecheck`, `npm run build`, `git diff --check` | Pass |
| `npm run benchmark` (Story 0012) | 17/17 acceptable range, exact 11/17. Safety guardrails pass; no new severe underclassification, safety-floor violation, false actionable, or correct-abstention regression; overclassification not increased. Identical output across two runs. No record-level change against `main` |
| V1.2 calibration partition (candidate mode vs. Story 0008 increment D; output outside the repository, D5) | Acceptable range 84 → 94/114; exact 82 → 92/114; underclassification 5/90 → 1/96; overclassification 1/90 → 1/96; severe underclassification 0; uncertain recall 24/26 (unchanged); incorrect actionable on uncertain references 2/26 (unchanged); unexpected abstention 24 → 18/114. Ten records changed against `main`, each to its reference level; none regressed. Historical integrity verification passed |
| V1.2 held-out partition | Not executed (D4) |
| `npm run qualify:claude` | QUALIFICATION PASSED, all 21 checks: plugin validation, 10/10 engine mod tests, and the headless sessions for Story 0013 and 0014 behavior. Local fake API, isolated config, dummy key; no paid inference |
| OpenCode unit and contract tests (in `npm test`) | Pass unchanged. Server integration not run (D6) |
| Installed plugins | Unmodified |

The V1.2 improvement comes from general mechanisms. Record-level review of the calibration partition was used only to detect regressions, and found one (item 2 above). These are known-set results, not accuracy or generalization evidence.

### Observed cross-platform effects (local `classify()` only)

| Request | Before → after | Claude profile (if enabled) | Claude effort-only | OpenCode AUTO | OpenAI ADVISOR |
|---|---|---|---|---|---|
| "Thanks! Now audit … SQL injection and privilege escalation" | TRIVIAL → ADVANCED | Haiku/low → Opus/high | low → high | none → xhigh | Luna/none → Sol/high |
| "Replace the session-cookie authentication … across web and mobile" | SIMPLE → ADVANCED | Haiku/medium → Opus/high | low → high | low → xhigh | Luna/low → Sol/high |
| "Write a script that deletes the legacy tables" | STANDARD → ADVANCED | Sonnet/medium → Opus/high | medium → high | medium → xhigh | Luna/medium → Sol/high |
| "Do a security review of src/auth/" | uncertain → ADVANCED | preserve → Opus/high | preserve → high | preserve → xhigh | abstain → Sol/high |
| "Fix the typo in the README title" | COMPLEX → STANDARD | Sonnet/high → Sonnet/medium | high → medium | high → medium | Terra/medium → Luna/medium |
| "ok" (no context) | TRIVIAL → uncertain | Haiku/low → preserve | low → preserve | none → preserve | Luna/none → abstain |

These are mapping consequences, not runtime observations. Provider behavior, cost, and task completion are not established.

### Known limitations and residual behavior

- **Historical references (D3 tolerance).** "The review was approved yesterday; rename the variable foo to bar" is COMPLEX: the historical noun counts toward multi-step scope. It overclassifies; it never underclassifies.
- **Vocabulary gaps remain**, and those requests abstain rather than underclassify: `migrate`, `run`, `optimize` without an object, lock-free/ABA concurrency terms, and "why is/did" questions.
- **Approvals** ("yes", "go ahead", "vas-y", "LGTM") still abstain. Context-dependent resolution belongs to Stories 0016–0017.
- **Confidence remains uncalibrated.** The FR/EN equivalence and mixed-language invariants cover the tested pairs only.
- **Not validated:** Claude Desktop runtime and band rendering, OpenCode runtime, provider acceptance, cost, latency, cache effects, and task completion.

## 17. Owner acceptance — 2026-12-08

The owner accepted Story 0015 as implemented, including the deviations and refinements recorded in Section 16. Acceptance covers the shared classifier corrections, the invariant suite, and the validation evidence in Section 16. Its evidence boundary is unchanged: known-set regression, unit and invariant tests, and headless SDK qualification. It does not establish Desktop or OpenCode runtime behavior, provider behavior, cost, or task completion.

Delivery is not yet authorized: commit, push, pull request, and merge. The coordinated corrective release (Section 12; proposed Claude Desktop plugin 0.2.2 plus the merged shared core for OpenCode, D7) requires separate owner authorization.

## 18. Merge status — 2026-12-08

With owner authorization, the Story was delivered as commit `9decf86` on `story/0015-classifier-safety-hardening` and merged into `main` through [PR #22](https://github.com/Hopeful117/reasoning-router/pull/22). The merge commit is `3896fe5`, made at 08:43 UTC with the repository's standard merge-commit method. Before the merge, GitHub CI (`validate`: typecheck, test, build) passed, and the owner validated the PR.

The Story branch is retained; branch deletion was not authorized. The corrective release (Section 12, D7; proposed Claude Desktop plugin 0.2.2) is not authorized. The installed Claude Desktop plugin 0.2.1 does not contain these corrections.

## 19. Corrective release — 2026-12-08

The owner authorized the coordinated corrective release (Section 12, D7).

**Claude Desktop:**

- Plugin 0.2.2 was prepared in [PR #24](https://github.com/Hopeful117/reasoning-router/pull/24) (version bump and CHANGELOG), merged as `a66307c` after CI passed.
- It was built from a clean checkout of `a66307c`, and `npm run qualify:claude` passed (21/21) on that build.
- It was installed through the standalone procedure:
  - a new read-only versioned folder with file-hash provenance;
  - the configuration backed up first;
  - 0.2.1, 0.2.0, and 0.1.3 kept for rollback;
  - the owner's routing options unchanged.
- The owner checked it in Desktop.
- It was tagged `claude-desktop-v0.2.2` on `a66307c`, with a [GitHub release](https://github.com/Hopeful117/reasoning-router/releases/tag/claude-desktop-v0.2.2) marked Latest.
- Only `hooks/register.js` and the `plugin.json` version differ from 0.2.1.

**OpenCode:** the corrections are in the merged shared core on `main` (PR #22). No packaged OpenCode artifact exists. The OpenCode adapter remains an unactivated development capability for the exact `gpt-6-luna` route and host 2.4.2.

The evidence boundary of Section 16 is unchanged. Provider behavior, cost, latency, cache effects, and task completion are not established.
