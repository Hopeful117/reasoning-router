# Engineering Story 0018 — Generic, Conservative Language Handling

**Status:** GATE 1 APPROVED 2026-12-09 (decisions D1–D9 as recommended; Section 11). ACCEPTED by the owner 2026-12-09 after Gate 2 implementation and validation (Section 12). MERGED to `main` 2026-12-09 via PR #32 (merge commit `d973c6b`). RELEASED in Claude Desktop plugin 0.3.1 on 2026-12-09.
**Initiative:** Task Intelligence & Routing Quality
**Platforms:** Claude Desktop and OpenCode (shared core only; no adapter change)
**Reference revision:** `origin/main` `d85d498`. Reference classifier: Story 0017, released in Claude Desktop plugin 0.3.0. Reference contract: Story 0016 `assessTask()`, schema version 1.
**Depends on:** [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md) decision 6 (accepted), [Story 0015](0015-shared-classifier-safety-hardening.md) (invariant suite), [Story 0017](0017-context-aware-assessment.md) (context inheritance; D10 set this Story aside)

## 1. Objective and authorization boundary

ADR 0002 decision 6 requires that corpus-specific language keywords be replaced by a generic rule. Under that rule:

- a request without supported-language operation evidence abstains (`UNSUPPORTED_LANGUAGE` or `INSUFFICIENT_EVIDENCE`) and is never guessed;
- French, English, and mixed French–English requests stay supported;
- any new language needs an approved Story with invariant coverage.

Story 0018 implements that decision in the shared deterministic analysis. It closes a demonstrated gap: today, requests in unsupported languages receive confident levels because of cognates and English loanwords (Section 3).

This is a **behavior change on both platforms**, but only a narrowing one. Requests that were guessed now abstain, and supported requests are meant to stay unchanged. Section 6 states the impact by policy.

On 2026-12-09 the owner authorized preparation of this Story only. The following are not authorized:

- implementation;
- runtime experiments and dependency changes;
- provider requests;
- commits, pushes, merges, and releases.

The Story stops at Gate 1.

## 2. Scope, non-goals, and deferred work

**In scope:**

- **Shared core.** A generic supported-language gate in `src/core/classification.ts` (Section 4). It is defined entirely from French and English properties and replaces the two Spanish keyword expressions.
- **Context interaction.** A request or a prior user message that fails the gate never supplies an inherited task (Section 4.4).
- **Evaluation.**
  - A synthetic multilingual invariant suite (D5).
  - French, English, and mixed preservation checks.
  - Projection equivalence.
  - A one-time held-out regression check that is not used for tuning (D6).
- **Documentation.** This Story, the roadmap, architecture, README, and changelog.

**Non-goals:**

- Supporting any new language, or translating requests.
- Language identification as a product feature. The gate answers only one question: is there a supported-language frame?
- Changes to adapters, native contracts, provider policies, ADR 0001 guards, or MANUAL and ADVISOR semantics.
- New `UncertaintyReason` values, assessment schema changes, or new diagnostics.
- Any additional classifier, inference, dictionary dependency, or downloaded word list.
- Persisting, logging, or displaying prompt text.
- Tuning against the exposed V1.2 held-out partition.
- A release. A plugin release needs separate authorization after acceptance (D8).

**Deferred:**

- Short cognate-only requests (Section 9, residual R1), unless the owner chooses a stricter threshold under D3.
- Measuring real-world language mix. There is no telemetry, by design.

## 3. Current state (repository evidence)

### Language handling today

The only language handling consists of two corpus-specific Spanish keyword expressions in `src/core/classification.ts`:

- **Line 737**, before reference resolution: `/\b(el problema|concurrencia|por favor|resolver el problema)\b/u` → `UNSUPPORTED_LANGUAGE`.
- **Line 790**, on the unknown-intent path: `/\b(el problema|concurrencia|por favor|hacer|resolver|problema)\b/u` selects `UNSUPPORTED_LANGUAGE` instead of `INSUFFICIENT_EVIDENCE`.

Tests and tooling that depend on them:

- `tests/core/classification.test.ts:126-127` asserts `UNSUPPORTED_LANGUAGE` for two Spanish requests.
- `scripts/classification-calibration/story0012.ts` and `evaluator.ts` only map the reason name.
- Both corpora (V1.2: 200 records; Story 0012: 20 records) contain only `fr`, `en`, and `mixed` records. No record exercises another language.

### Behavior probe (request only, current `main`)

The probe was a temporary local script, not committed and with nothing persisted. Its inputs were authored sentences, not corpus records.

| Language | Request (abridged) | Today |
|---|---|---|
| es | Corrige el error en el servicio de autenticación. | **COMPLEX / HIGH** |
| it | Correggi il bug nel servizio di pagamento e verifica la sicurezza. | **COMPLEX / HIGH** |
| pt | Implemente o cache distribuído entre os serviços com testes. | **COMPLEX / HIGH** |
| pt | Audite o serviço de autenticação e corrija as falhas de segurança. | **COMPLEX / MEDIUM** |
| de | Refactor das Zahlungsmodul und prüfe die Sicherheit der API. | **STANDARD / MEDIUM** |
| es | Por favor, refactor el módulo de pagos y elimina los datos antiguos. | `UNSUPPORTED_LANGUAGE` (keyword) |
| es, de, it, nl | Delete, implement, and audit requests without French or English cognates | `INSUFFICIENT_EVIDENCE` |
| ru, zh, ja, ar | Delete or audit requests | `INSUFFICIENT_EVIDENCE` |

The guesses come from French cognates (`corrige`), English stems (`implement`, `audit`, `refactor`), and shared technical nouns (`bug`, `cache`, `tests`). Abstention today is accidental: it holds only when no stem happens to match.

### Context path

Story 0017 inheritance resolves a follow-up from the nearest prior user message whose intent is known. A guessed foreign-language prior request is therefore inherited as if it were supported.

## 4. Design

### 4.1 Responsibilities (ADR 0002 decision 8)

The gate is shared and provider-independent. It lives in the core analysis, adapters supply nothing new, and provider policies only see the existing uncertain status.

### 4.2 The supported-language gate

The gate runs on the current request after input validation, before follow-up and intent analysis. It works on **prose**: the request with these parts removed:

- fenced and inline code;
- URLs and paths;
- identifiers (tokens containing `_ . ( ) { } [ ] = < >`, and camelCase).

Code-only requests are therefore never judged by language.

It computes three generic, French- and English-defined properties:

1. **Script.** Letters from any script other than Latin make up more than half of the prose letters.
2. **Alphabet.** A prose letter is Latin but outside the French and English alphabet. The supported alphabet is `a–z` plus `à â æ ç é è ê ë î ï ô œ ù û ü ÿ`. Examples of letters outside it: `ñ á í ó ú ã õ ä ö ß ì ò å ø`.
3. **Frame.** The number of distinct **supported frame words**: closed-class French and English words (articles, prepositions, conjunctions, pronouns, auxiliaries, and request markers such as `please`, `peux`, `merci`), plus French elision (`l'`, `d'`, `qu'`, …). Selection criterion (D2): a form is listed only if it is distinctive. Very short forms that are common in other Latin-script languages are excluded, for example `de`, `la`, `en`, `un`, `a`, `e`, `il`, `in`, `do`, `die`, `no`. No word of any other language is listed.

The decision rule (D3) is:

| Condition | Result |
|---|---|
| Script property holds | `UNSUPPORTED_LANGUAGE` |
| Alphabet property holds and fewer than 2 frame words | `UNSUPPORTED_LANGUAGE` |
| No frame word and more than 4 prose words | `UNSUPPORTED_LANGUAGE` |
| Otherwise | Existing analysis, unchanged. An unrecognized operation still yields `INSUFFICIENT_EVIDENCE` |

What the rule means in practice:

- A short request without a frame word ("Fix login bug", "Explain closures", "Refactor auth module") passes the gate. Its operation evidence is then judged by the existing analysis.
- A French or English request that names a person or place with a foreign letter passes the gate thanks to its frame. Examples: "Fix the bug reported by Björn in the export.", "Corrige le bug signalé par Jürgen."

### 4.3 Removal of corpus-specific keywords

Both Spanish keyword expressions are removed. The unknown-intent path then returns `INSUFFICIENT_EVIDENCE` unless the gate has already returned `UNSUPPORTED_LANGUAGE`.

As a consequence, "Por favor, resolver el problema." (4 prose words, no foreign letter) moves from `UNSUPPORTED_LANGUAGE` to `INSUFFICIENT_EVIDENCE`. Both are abstentions that ADR 0002 decision 6 allows. The existing test is updated to assert abstention under either reason (D4).

### 4.4 Context interaction

- A **current request** that fails the gate abstains before reference resolution. An unsupported follow-up therefore never inherits.
- A **prior user message** that fails the gate is not a resolvable referent. A follow-up that points at it abstains with `CONTEXT_REQUIRED`, exactly as for a prior message without a known intent.
- Floors are unchanged: context never lowers a classified result (Story 0017 AC2).

### 4.5 Supported-language extension

Adding a language means adding its frame words and alphabet, plus invariant coverage, through an approved Story (ADR 0002 decision 6). The gate's structure needs no other change.

### 4.6 Feasibility evidence (design-time, non-held-out only)

A temporary prototype of Sections 4.2–4.3 was run on local data. It was not committed, and no prompt text was persisted.

- **V1.2 calibration partition and Story 0012 corpus** (160 records, 115 classified today): **0** new abstentions. The held-out partition was excluded.
- **Probe sentences from Section 3:** every guessed case abstains with `UNSUPPORTED_LANGUAGE`, and every non-Latin-script case abstains under the script rule.
- **Controls:**
  - French, English, mixed, and code requests stay classified.
  - Requests that name foreign persons stay classified.
- **Residual:** "Corrige el error" (3 words, no foreign letter, a French cognate) is still guessed (R1).

This evidence shows feasibility only. Gate 2 measures the final implementation.

## 5. Architecture review (ADR 0002 decision 8)

| Item | Assessment |
|---|---|
| Shared responsibilities | Supported-language gate, keyword removal, gating of inheritance referents |
| Provider-specific responsibilities | None. Policies see only additional `uncertain` results |
| Platform-specific responsibilities | None. No adapter, mod, or plugin-file change |
| Required native capabilities | None beyond the request text already supplied |
| Behavior when unavailable | Not applicable: the gate needs only the request text. On an internal error, the existing fail-open path preserves the original request |
| Compatibility for existing users | MANUAL: unchanged. ADVISOR: unsupported-language requests no longer get a recommendation. AUTO: those requests are preserved instead of routed. French, English, and mixed requests are intended to be unchanged (AC3). Reaching Desktop users requires a plugin release |

## 6. Expected impact by policy (to be measured at Gate 2)

| Change | OpenCode AUTO effort | OpenAI ADVISOR | Claude effort-only (Opus 5.5) | Claude profile |
|---|---|---|---|---|
| Guessed unsupported-language request → `UNSUPPORTED_LANGUAGE` | Preserve instead of a guessed effort | No recommendation | Abstain (native effort kept) | Abstain (no model switch) |
| Follow-up to an unsupported-language prior request | Preserve | No recommendation | Abstain | Abstain |
| French, English, mixed, and code requests | Unchanged (AC3) | Unchanged | Unchanged | Unchanged |
| `UNSUPPORTED_LANGUAGE` ↔ `INSUFFICIENT_EVIDENCE` on already-abstaining requests | None (both preserve) | None | None | None |

Profile routing can only lose model switches, never gain them. There is therefore no new cost exposure.

## 7. Acceptance criteria

1. **AC1 — No guessing.** In the multilingual invariant suite (D5), no unsupported-language request is classified, with or without English technical terms, cognates, or accents. The suite covers es, pt, it, de, and nl, plus non-Latin scripts (ru, el, zh, ja, ko, ar, hi). Every Section 3 guessed case abstains with `UNSUPPORTED_LANGUAGE`.
2. **AC2 — Generic rule.** `src/core/classification.ts` contains no word list of any unsupported language. The gate's word lists are French and English only, and the Spanish expressions are removed.
3. **AC3 — Supported preservation.**
   - Every record of the V1.2 calibration partition and the Story 0012 corpus keeps its exact request-only result (status, level, confidence, reasons).
   - Authored preservation fixtures stay classified: short French and English imperatives, mixed requests, code-only requests, and French or English requests naming foreign persons or places.
   - Any deviation stops Gate 2 for an owner decision.
4. **AC4 — Context.**
   - An unsupported follow-up never inherits.
   - A prior user message that fails the gate never resolves a reference.
   - Story 0017 context invariants pass unchanged.
5. **AC5 — Projection equivalence.** `assessTask()`, `assessWithProjection()`, and `classify()` remain equivalent on all equivalence inputs, including the new fixtures.
6. **AC6 — Regression guardrails.**
   - Story 0012 benchmark guardrails pass.
   - Story 0015 invariants pass.
   - The one-time held-out regression check (D6) shows no change on French, English, or mixed records, or its deviations are reported to the owner without tuning.
7. **AC7 — Repository checks.** `npm test`, `npm run typecheck`, `npm run build`, `npm run benchmark`, `npm run qualify:claude`, and `git diff --check` pass. There is no new dependency.
8. **AC8 — Documentation.** The Story records validation evidence and residual risks. Architecture, roadmap, README, and changelog state the narrowing behavior change for both platforms without accuracy claims.

## 8. Validation plan

```sh
npm test
npm run typecheck
npm run build
npm run benchmark
npm run evaluate:classification -- --mode=candidate --partition=calibration … --output=<outside tracked data>
npm run qualify:claude
git diff --check
```

- **Calibration.** Gate thresholds and frame-word lists are fixed by Gate 1 (D2, D3) before any corpus measurement. Gate 2 may only remove a frame word that the multilingual suite shows to collide. Any other change returns to the owner.
- **Held-out partition.** It is evaluated once, after implementation, as a regression check (D6). Its results are reported, never used to adjust the gate.
- **Qualification.** `npm run qualify:claude` runs unchanged, since no adapter changes. It uses the fake API with a dummy key, so there is no paid inference. OpenCode server qualification is not needed and not authorized.

## 9. Risks

- **R1 — Short cognate requests.** A request of 4 prose words or fewer, without a foreign letter and with a French or English cognate operation, can still be guessed. Example: "Corrige el error". This is bounded to very short requests, whose levels are usually low. A stricter threshold (D3 option b) would also abstain on short English imperatives.
- **R2 — Frame-word collisions.** An unsupported request may contain a listed form, for example the English `as` in Portuguese. The 2-frame-word requirement under foreign letters, the distinctiveness criterion (D2), and the invariant suite limit this risk. Unaccented Romance text remains the weakest case.
- **R3 — Over-abstention on supported text.** A long French or English request without any frame word would now abstain. Examples are terse keyword lists and pasted headings. In the prototype this happened on 0 of 160 records, and AC3 is the stop condition.
- **R4 — Third-language plus supported frame.** A mostly English request with a foreign courtesy phrase ("Bitte refactor the payment module…") passes through its English frame and English operation evidence (D7).
- **R5 — Attribution.** This is a narrowing change only. Abstentions preserve the native request on every policy.

## 10. Owner decisions requested at Gate 1

| ID | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | Rule shape | (a) Layered gate: script, supported alphabet, and supported frame words (Section 4.2); (b) frame words only; (c) bundled French and English lexicon (a dictionary data file) with an unknown-word share | (a): generic, defined only from supported languages, no data dependency; (b) misses non-Latin scripts and accented text; (c) adds a large data artifact with provenance and licence questions |
| D2 | Frame-word lists | (a) Closed-class French and English words under the distinctiveness criterion; Gate 2 may only remove collision-prone forms; (b) include all closed-class forms | (a) |
| D3 | Thresholds | (a) Script > 50 % of prose letters; foreign letter with fewer than 2 frame words; no frame word with more than 4 prose words; (b) same with more than 2 prose words | (a): (b) narrows R1 but abstains on short English imperatives such as "Refactor auth module tests" |
| D4 | Reason semantics | (a) `UNSUPPORTED_LANGUAGE` only from the gate; otherwise `INSUFFICIENT_EVIDENCE`; tests assert abstention, plus the specific reason where the gate decides; (b) keep the reason for short unknown phrases through another heuristic | (a): ADR 0002 decision 6 allows either reason; no heuristic is reintroduced |
| D5 | Invariant suite | (a) Authored multilingual fixtures (Section 7 AC1) plus French and English preservation fixtures, in `tests/core/`, labelled synthetic and not owner-annotated; (b) owner-annotated corpus extension | (a): invariants, not accuracy evidence; no change to immutable corpora |
| D6 | Held-out partition | (a) One regression run after implementation, reported, never used for tuning; (b) exclude it entirely | (a): consistent with ADR 0002 decision 7 |
| D7 | Third-language plus supported frame | (a) Classify when the supported frame and operation evidence are present (R4); (b) abstain on any foreign evidence | (a): (b) would abstain on supported requests naming foreign persons |
| D8 | Release | (a) No release in this Story; a Claude plugin release (proposed 0.3.1, a conservative behavior fix) is authorized separately after acceptance; (b) release within the Story | (a) |
| D9 | Approval of scope (Section 2), design (Section 4), and acceptance criteria (Section 7) | Approve / amend | — |

## 11. Gate 1 owner approval — 2026-12-09

The owner approved Gate 1 with every recommended option:

- **D1 (a):** a layered gate made of the script, supported-alphabet, and supported-frame-word checks (Section 4.2). No dictionary data file.
- **D2 (a):** closed-class French and English frame words under the distinctiveness criterion. Gate 2 may only remove collision-prone forms.
- **D3 (a):** non-Latin script above 50 % of prose letters; a foreign letter with fewer than 2 frame words; no frame word with more than 4 prose words.
- **D4 (a):** only the gate returns `UNSUPPORTED_LANGUAGE`; otherwise unknown operations return `INSUFFICIENT_EVIDENCE`. Tests assert abstention, plus the specific reason where the gate decides.
- **D5 (a):** authored multilingual and French–English preservation fixtures in `tests/core/`, labelled synthetic and not owner-annotated. Immutable corpora are unchanged.
- **D6 (a):** one held-out regression run after implementation, reported and never used for tuning.
- **D7 (a):** a request with a supported frame and supported operation evidence is classified even if it contains a third-language phrase.
- **D8 (a):** no release in this Story. A Claude plugin release (proposed 0.3.1) is authorized separately after acceptance.
- **D9:** scope (Section 2), design (Section 4), and acceptance criteria (Section 7) are approved as written.

Gate 1 approval did not authorize implementation; the owner authorized Gate 2 separately (Section 12).

## 12. Gate 2 implementation and validation — 2026-12-09

The owner authorized Gate 2 on 2026-12-09.

### Changed files

| File | Change |
|---|---|
| `src/core/language-gate.ts` (new) | `lacksSupportedLanguage()`: prose extraction, script, supported-alphabet, and frame-word checks with the D3 thresholds. French and English word lists only |
| `src/core/classification.ts` | Gate call after context validation and before interpretation (`UNSUPPORTED_LANGUAGE`); both Spanish keyword expressions removed (the unknown-intent path returns `INSUFFICIENT_EVIDENCE`); `priorUserEvidence()` treats a prior user message that fails the gate as no referent, for both inheritance and D3 floors |
| `tests/core/language-gate.test.ts` (new) | Synthetic multilingual suite (es, pt, it, de, nl, ru, el, zh, ja, ko, ar, hi) and preservation fixtures; AC1–AC5 |
| `tests/architecture-boundaries.test.ts` | Classifies `language-gate.ts` as a task-understanding module |
| Docs | This Story, roadmap, architecture, README, changelog |

No adapter, plugin file, provider policy, corpus, or dependency changed.

### Implementation notes

- The gate runs on the raw request (NFC, lowercased), not on the classifier's normalized text. Code fences, inline code, URLs, paths, identifiers (including camelCase), and tokens with an internal dot are removed first. Sentence punctuation does not make a word an identifier.
- The frame-word list is the one measured at Gate 1 (Section 4.6), minus `no`, which Section 4.2 names as excluded.

### Deviations

- **Frame-word pruning (D2).** The multilingual suite showed two Italian collisions: `le` and the `l'` elision. Both are kept, because removing either one makes supported requests abstain. Without `le`, "Corrige le bug de connexion." fails AC3. Without `l'`, the V1.2 calibration record "Quelle commande Linux affiche l'espace disque disponible ?" fails AC3. Both colliding Italian fixtures still abstain, but only with `INSUFFICIENT_EVIDENCE`, because no operation is recognized. This is recorded as residual R2.
- During implementation, a stricter list (beyond Section 4.6) and a narrower elision set were tried and reverted: each made French requests abstain. The delivered list is the approved one.

### Validation evidence

| Check | Result |
|---|---|
| `npm test` | 213 passed, 0 failed (7 new Story 0018 tests) |
| `npm run typecheck`, `npm run build` | Pass |
| `npm run benchmark` | Guardrails PASS; no new severe underclassification, safety-floor violation, false actionable, or abstention-to-actionable IDs |
| Per-record comparison with `origin/main` (status, level, confidence, signals, reasons) | V1.2 calibration 140/140 identical; Story 0012 20/20 identical |
| Held-out regression check (D6, run once after implementation, not used for tuning) | V1.2 held-out 60/60 identical |
| Calibration candidate evaluation | Written outside tracked data, then removed |
| `npm run qualify:claude` | PASSED on Claude Code 2.1.330 (reference) and 2.1.335 |
| `git diff --check` | Clean |

**Per acceptance criterion:**

- **AC1:** every multilingual fixture is uncertain. Every Section 3 guessed case and every non-Latin-script fixture returns `UNSUPPORTED_LANGUAGE`.
- **AC2:** a source test asserts that the Spanish expressions are absent.
- **AC3:** preservation fixtures stay classified, the gate admits every non-held-out corpus record, and the corpus is unchanged per record.
- **AC4:** unsupported follow-ups return `UNSUPPORTED_LANGUAGE` with provided context. Approvals after an unsupported prior request return `CONTEXT_REQUIRED`. "now fix it" takes no floors from it.
- **AC5:** projection equivalence holds on all new fixtures, with and without context.

The evidence comes from automated, deterministic tests and a fake-API headless qualification. There was no provider request and no paid inference, and Desktop rendering was not exercised. The change touches no adapter, so no runtime check was needed beyond `qualify:claude`.

### Limitations

- **R1:** short requests (4 prose words or fewer) with a cognate operation can still be classified, for example "Corrige el error".
- **R2:** `le` and `l'` admit some Italian text through the gate; such text abstains only if no operation is recognized.
- The multilingual fixtures are authored invariants, not a measure of real-world language mix.

### Owner acceptance

The owner accepted Story 0018 on 2026-12-09, on the validation evidence and with residuals R1 and R2 as recorded above. Acceptance does not authorize delivery (commit, push, pull request, merge) or a plugin release; each needs separate authorization.

### Delivery

With owner authorization, the work was committed on `story/0018-generic-language-handling` as `51f18b5`. PR #32 passed its `validate` CI check, and the owner approved the merge. It was merged into `main` on 2026-12-09 with merge commit `d973c6b`.

No package, installation, or release is part of this delivery. The installed Claude Desktop plugin 0.3.0 is unchanged. Story 0018's behavior reaches Desktop users only through a separately authorized plugin release (proposed 0.3.1, D8). Branch deletion was not authorized, so `story/0018-generic-language-handling` was retained.

### Release

On 2026-12-09 the owner authorized Claude Desktop plugin 0.3.1 (D8).

- **Version bump.** PR #34 was merged as `50c7b19`.
- **Build and qualification.** The artifact was built from a clean clone of `main` at `50c7b19` (`npm ci && npm run build:claude`). On that exact build, `npm run qualify:claude` passed on Claude Code 2.1.330 and 2.1.335. Hash of `hooks/register.js`: `f631f61a4c57d3d8bda268dc40812298fa2314cdf5b389b2bfa1d7fde0163f6c`.
- **Installation.** It was installed locally as a new read-only version folder, with 0.3.0 kept for rollback. The owner checked it in Desktop.
- **Publication.** Tag `claude-desktop-v0.3.1` (on `50c7b19`) and a GitHub release, marked Latest.

The evidence boundary is unchanged from Section 12. With owner authorization, the merged Story 0015–0018 delivery branches were deleted after release.
