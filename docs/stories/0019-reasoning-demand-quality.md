# Engineering Story 0019 — Shared Reasoning Demand & Task Assessment Quality

**Status:** GATE 1 APPROVED 2026-12-09 (decisions D1–D10 as recommended; Section 12). ACCEPTED by the owner 2026-12-09 after Gate 2 implementation and validation (Section 13). MERGED to `main` 2026-12-09 via PR #36 (merge commit `4a08c6a`). No dedicated release (D9); the code ships in Claude Desktop plugin 0.3.2 (2026-12-09), where nothing consumes it, so no level, model, or effort changes.
**Initiative:** Task Intelligence & Routing Quality
**Platforms:** Claude Desktop and OpenCode (shared core only; no adapter change)
**Reference revision:** `origin/main` `5cfff41`. Reference classifier: Story 0018, released in Claude Desktop plugin 0.3.1. Reference contract: Story 0016 `assessTask()`, schema version 1.
**Depends on:** [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md) (accepted), [Story 0016](0016-task-assessment-contract.md), [Story 0017](0017-context-aware-assessment.md), [Story 0018](0018-generic-language-handling.md)

## 1. Objective and authorization boundary

On 2026-12-09 the owner approved the following development roadmap, with provisional numbering after this Story:

1. Story 0019: Shared Reasoning Demand & Task Assessment Quality.
2. Multidimensional Anthropic Routing.
3. Multidimensional OpenAI Routing.
4. Routing Effectiveness & Semantic Assessment.

Story 0019 makes the shared assessment's **reasoning demand** dimension mean what ADR 0002 decision 2 says it means: how much deliberation a task needs, independent of its breadth. The aim is that later provider Stories can choose model and effort independently, from dimensions that do not confuse "large" with "hard". The target is reliable task completion with efficient total resource use, not systematically the cheapest or the strongest profile.

This is an **assessment-only change**, and it changes nothing a user sees:

- the six-level projection, status, confidence, and abstention are unchanged;
- `classify()` output is unchanged, byte for byte;
- no policy consumes reasoning demand yet.

The owner authorized investigation, design, and preparation of this Story only. The following are not authorized:

- implementation, installation, and dependency changes;
- commits, pushes, and merges;
- provider requests.

The Story stops at Gate 1.

## 2. Scope, non-goals, and deferred work

**In scope:**

- **Semantics.** Precise, provider-independent definitions of the five reasoning-demand values (Section 5).
- **Shared core.** A reasoning-demand derivation in `task-assessment.ts` from the existing analysis, plus three small, closed French and English deliberation features computed inside the shared analysis (Section 7).
- **Context.** Demand for resolved follow-ups (Section 6.3).
- **Diagnostics (D6).** An additive diagnostic list of the drivers behind reasoning demand.
- **Evaluation.**
  - A dimension-level contrast and invariant suite.
  - Byte-identity of `classify()` on all corpora.
  - Projection equivalence.
- **Documentation.** This Story, the roadmap, and architecture.

**Non-goals:**

- Any change to the level projection, status, confidence, abstention, signals, or `classify()` output. Defects that would require such a change are recorded in Section 4.3 for a separately approved correction (D8).
- New assessment dimensions, including a model-capability dimension.
- Changes to provider mappings or guards: Anthropic model and effort, Anthropic capability and context guards, OpenAI ADVISOR, OpenCode AUTO effort.
- Adapter or lifecycle changes, or MANUAL, ADVISOR, and AUTO semantics.
- Platform-specific rules.
- Additional inference, embeddings, external services, new dependencies, or persistent telemetry.
- A labelled dataset or annotation campaign. Tuning against the V1.2 held-out partition.
- Reopening suspended OpenCode investigations (Stories 0005 and 0010, TUI).

**Deferred:**

- Multidimensional Anthropic and OpenAI routing (the next roadmap Stories).
- Automatic OpenCode model selection, and dynamic intra-turn routing.
- Embeddings, semantic models, LLM-assisted classification, and automated policy optimization.
- Routing effectiveness measurement.
- Packaging and installation. A plugin release is pointless while no policy consumes the field (D9).
- The experimental OpenCode update from current `main`, a separate operational task that needs its own authorization.

## 3. Current implementation audit (repository evidence)

### 3.1 Where reasoning demand comes from

`reasoningDemand()` in `src/core/task-assessment.ts:131` is a function of task type and the projected level only:

| Condition | Result |
|---|---|
| Level EXPERT | `very_high` |
| Greeting, acknowledgement | `minimal` |
| Fact, transform | `low` |
| Explain | `low` if level SIMPLE, otherwise `moderate` |
| Implement | `moderate`, always |
| Debug, design, audit, compare, verify (and `unknown`) | `high` |

This matches the brief's observation. Story 0016 D2 labelled it an "uncalibrated hypothesis… consumed by nothing", and that is still true:

- both adapters call `assessWithProjection()` but read only `classification` (`turn-correlation.ts:286`, `reasoning-override.ts:201`);
- no policy imports the assessment.

### 3.2 Signals already available to a better derivation

The shared analysis (`evidence()` in `classification.ts`) already computes these signals:

- `CONSTRAINT_INTERACTION`: two or more distinct constraint families, or explicit trade-off wording;
- `TRADEOFF_REQUIRED`: set for every comparison, so it does not discriminate within compare;
- `DEPENDENCY_CHAIN`;
- `PRECISION_EDGE_CASES`;
- `ARTIFACT_FORMAL_OR_MATH`;
- `ARTIFACT_STACK_TRACE`;
- the engaged risk signals: security, data loss, correctness-critical, concurrency, distributed;
- the scope signals (single, multi-step, multi-component);
- the context signals.

The analysis also returns the resolved operation and the confidence limiters, including `restructuring`, `document_edit`, `precedence`, and `repair_demotion`. Signals that describe **breadth** (scope, dependency chain) and signals that describe **consequence** (security, data loss) already exist separately from signals that describe **deliberation** (constraint interaction, concurrency, correctness invariants). Today's demand function uses none of them.

### 3.3 Context path (Story 0017)

A resolved approval or continuation inherits:

- the prior user message's operation;
- its `RISK_*` and `SCOPE_MULTISTEP` signals;
- in practice, also `CONSTRAINT_INTERACTION` and `SCOPE_MULTICOMPONENT`, which come through the shared continuation evidence.

Reasoning demand is then recomputed from the inherited task type and the follow-up's own projected level.

## 4. Weaknesses (source evidence and probes)

### 4.1 Probe results (request-only and with provided context, current `main`)

The probes were temporary local scripts, not committed, with nothing persisted. The inputs are authored sentences, not reference labels.

| Family | Request (abridged) | Task type / demand / level / scope today |
|---|---|---|
| Mechanical breadth | Rename getUser to fetchUser across all 40 files | implement / **moderate** / COMPLEX / multicomponent |
| Narrow concurrency | Investigate why the lock in cache.ts lets two writers through | debug / high / COMPLEX / single |
| Routine implementation | Implement the endpoint exactly as specified in the approved spec | implement / moderate / STANDARD |
| Implementation with an open decision | Implement offline sync; decide how to resolve conflicting edits | implement / **moderate** / COMPLEX |
| Run tests | Run the test suite | uncertain (`INSUFFICIENT_EVIDENCE`) |
| Diagnose tests | Diagnose why the integration tests fail on CI | debug / high / COMPLEX |
| Summarize | Summarize this 40-page design document | transform / low / SIMPLE |
| Verify consistency | Verify that this design document is internally consistent | verify / high / COMPLEX |
| Explain mechanism | Explain how TCP congestion control works | explain / moderate / STANDARD |
| Prove property | Prove that this lock-free queue is linearizable | verify / **high** / COMPLEX |
| Trivial typo | Fix the typo in the README | implement / **moderate** / STANDARD |
| Simple comparison | Compare Python lists and tuples | compare / **high** / COMPLEX |
| Routine security-adjacent change | Rename the auth module's config keys to snake_case | implement / **moderate** / **ADVANCED** (security engaged) |
| Security audit | Audit the auth module for privilege escalation | audit / high / ADVANCED |
| Approval of an EXPERT task | "continue" after an EXPERT audit request (alone: very_high / EXPERT) | audit / **high** / **COMPLEX** |
| Narrowing | "just the first step" after a multi-component task | inherits multicomponent scope and moderate demand |

### 4.2 Weaknesses within this Story's scope (reasoning demand only)

- **W1 — Breadth counts as demand.** Mechanical changes are `moderate` like any implementation: a rename across many files, a typo fix. Neither needs deliberation.
- **W2 — Implementation is flat.** Implementation with interacting constraints, an unresolved decision, or concurrency or correctness invariants stays `moderate`. Examples: tenant isolation with rollback, offline-sync conflict resolution.
- **W3 — Comparison is always `high`.** A comparison without criteria or constraints is a recall task.
- **W4 — Rigor is invisible.** A proof request reaches `very_high` only when the level reaches EXPERT, which needs two boundary signals. "Prove that this queue is linearizable" stays `high`.
- **W5 — Approvals can lower demand.** An approval or continuation is assessed from inherited signals, not from the prior task's own assessment. A prior `very_high` task followed by "continue" yields `high`. Approval to execute a task requires at least the deliberation that task required.
- **W6 — Consequence is not separated in the definition.** Data-loss and security risks are consequences, not deliberation. The current function happens not to raise demand for them, but nothing defines or tests that.

### 4.3 Level-projection defects found incidentally (outside this Story; D8)

These would change levels, statuses, or signals, and therefore every policy's behavior:

- **L1 — French and English disagree on a rename.** "Rename getUser to fetchUser across all 40 files" → implement / COMPLEX. The French equivalent → transform / SIMPLE.
- **L2 — Every comparison is COMPLEX.** `TRADEOFF_REQUIRED` is set for every comparison.
- **L3 — Incidental security counts as engaged.** Renaming config keys of an "auth" module engages the security risk and yields ADVANCED.
- **L4 — "migrate … with no downtime and a rollback plan" abstains.** "Migrate" is not an operation verb.
- **L5 — An approval of an EXPERT task projects COMPLEX.** The EXPERT patterns read the request text, which an approval lacks.

They are recorded here as candidates for a separately approved correction Story and are not changed by Story 0019.

## 5. Proposed reasoning-demand semantics

**Definition.** Reasoning demand is the amount of deliberation needed to complete the task **reliably**: how much the solver must infer, decide, or check that the request does not already determine. It is ordinal and provider-independent. It says nothing about models, effort values, or cost.

It is distinct from:

- **execution breadth**: files, components, steps, tool calls (carried by `scope`);
- **input length and context size**;
- **duration**;
- **consequences of failure** (carried by `risks`);
- **model capability requirements**, which belong to provider policies.

These factors interact in routing, which provider policies combine. They are never substituted for one another in the shared engine.

| Value | Meaning | Typical families (illustrative, not labels) |
|---|---|---|
| `minimal` | No task deliberation; a social or closing turn | Greeting, thanks |
| `low` | The outcome is determined by the request or a known procedure, and correctness is locally checkable | Fact lookup, formatting, translation, summarizing, a mechanical rename or typo fix at any breadth, a bounded definition |
| `moderate` | Applying established knowledge or a given specification to produce a new artifact or explanation, with a few local, dependent decisions | Routine implementation from a spec, explaining an established mechanism, a comparison without competing criteria |
| `high` | The solver must form and test hypotheses, resolve open decisions, or satisfy interacting constraints, and errors are plausible and non-local | Diagnosis, design, audit, consistency verification, implementation with an unresolved decision or interacting constraints, concurrency or correctness-invariant reasoning |
| `very_high` | Rigorous reasoning whose errors are hard to detect, and whose result must hold in every case | Proving a correctness property, formal verification, failure reconstruction across interacting concurrency and distribution boundaries (today's EXPERT sources) |

**Deliberation drivers** (Section 5 of the brief) map onto these values as follows:

- Causal reasoning, failure reconstruction, and competing hypotheses are carried by the operation family (debug, audit).
- Ambiguity resolution is carried by unresolved decisions.
- Interdependent constraints are carried by `CONSTRAINT_INTERACTION`.
- Architectural trade-offs are carried by design, or by a comparison with interacting constraints.
- Concurrency reasoning is carried by engaged concurrency or distributed risk.
- Invariant verification and security-sensitive correctness are carried by correctness-critical risk, or by verify and audit.
- Non-local dependencies are carried by the operation family and constraints, not by breadth.
- Formal proof is carried by rigor.

## 6. Proposed derivation and dimension interactions

### 6.1 Derivation (an ordered decision table, not a score)

1. **Rigor → `very_high`.** The level is EXPERT, or a rigor feature is present on a verify, audit, design, debug, or explain operation.
2. **Base by operation family:**
   - greeting, acknowledgement → `minimal`;
   - fact, transform → `low`;
   - explain → `moderate` (`low` for a bounded definition, as today);
   - implement → `moderate`;
   - compare → `moderate`;
   - debug, design, audit, verify → `high`.
3. **Deliberation raises to `high`.** This applies to implement, explain, and compare only. It fires when any of these is present:
   - `CONSTRAINT_INTERACTION`;
   - an unresolved-decision feature;
   - engaged concurrency or distributed risk;
   - engaged correctness-critical risk.
4. **Mechanical lowers to `low`.** This applies to implement only, when step 3 did not apply and a mechanical feature is present.

What never changes demand:

- **Breadth:** scope, dependency chain, input length, and the number of named files or components.
- **Consequence-only risks:** security and data loss, which provider policies weigh through `risks`.

No count of drivers is computed: one driver suffices, and more drivers do not raise demand further. Uncertain assessments carry no demand, as today.

### 6.2 Deliberation features (D2)

The derivation adds three closed, bilingual (French and English) features. They are computed once inside the shared analysis on the instruction text, after quoted or negated operations are removed:

- **mechanical:** rename, typo, reformat, bump version, sort imports, move a file;
- **unresolved decision:** decide, choose, determine how, which approach, how to resolve, open question;
- **rigor:** prove, proof (but not "proof of concept"), formally verify, linearizable, show that … always or never holds.

Each feature has both French and English forms. The lists are fixed at Gate 1. Gate 2 may only remove a form that the contrast suite shows to misfire. Any addition returns to the owner, so there is no open-ended lexical calibration.

### 6.3 Context-aware demand (D4)

| Follow-up kind (Story 0017 recognition) | Reasoning demand |
|---|---|
| Approval ("go ahead", "vas-y") resolved to a prior task | The prior user request's own request-only demand, computed from that message's full evidence |
| Continuation or modification ("continue", "do the same for the export service") | The prior request's demand. A modification keeps the task's depth; scope stays as Story 0017 inherits it |
| Narrowing ("just the first step") | The prior request's demand. Scope is not narrowed in this Story (D5), because the step's depth cannot be known |
| Explicit operation plus reference ("now fix it") | The follow-up's own derivation, from its own operation (Story 0017 D3 floors already apply to risks) |
| New standalone request | Its own derivation |
| Unresolved, unavailable, or partial context | Uncertain, so no demand, as today. Missing context is never evidence of simplicity |

The prior demand is computed by analyzing the nearest prior user message on its own. That message is already within the bounded, volatile Story 0017 window and is never persisted. This fixes W5 without touching the level projection (L5 stays for D8).

### 6.4 Interactions with the other dimensions

| Dimension | Role for future model and effort selection | Change in this Story |
|---|---|---|
| Task type | The operation family; the demand base | None |
| Reasoning demand | Depth of deliberation: the main effort input, one model input | Redefined (Sections 5–6) |
| Scope | Execution breadth: tool-heavy and long-horizon work, a model and context input | None. Documented as breadth only; never raises demand |
| Risks | The consequence and engagement categories; floors for policies | None. Concurrency, distributed, and correctness feed demand as deliberation drivers; security and data loss do not. Incidental-risk engagement (L3) goes to D8 |
| Context dependency | Whether the assessment rests on resolved context | None |
| Confidence, limiters, uncertainty | Whether to act at all | None. Confidence covers the whole assessment; no separate demand confidence (D7) |
| Level | Compatibility projection | None |

This gives a provider policy two independent axes: demand (depth) and scope (breadth), plus risks as floors. That is sufficient for independent model and effort choice. No model-capability dimension is introduced: capability tiers are provider facts and stay in provider policies (ADR 0002 decision 5).

## 7. Minimal implementation strategy (for Gate 2)

1. **`classification.ts`:**
   - compute the three features inside `evidence()`;
   - expose them, and the prior user message's request-only analysis for resolved follow-ups, through the internal `ClassificationAnalysis` only;
   - add no `SignalCode`, and leave `ClassificationResult` and the `classify()` output unchanged.
2. **`task-assessment.ts`:**
   - replace `reasoningDemand()` with the Section 6.1 table and the Section 6.3 inheritance;
   - add the D6 diagnostic drivers list.
3. **Tests:**
   - a new `tests/core/reasoning-demand.test.ts`;
   - in `task-assessment.test.ts`, 1 of the 11 existing demand expectations changes, by design (W2): "implement tenant isolation across the billing and auth services with a rollback plan" moves from `moderate` to `high` through `CONSTRAINT_INTERACTION`. The other 10 are unchanged in the prototype.

No adapter, policy, plugin file, corpus, or dependency changes.

### Feasibility evidence (design-time prototype, not committed)

A prototype of Sections 6.1–6.2 ran on top of the current assessment:

- **Probes:** it separates every illustrative pair in Section 4.1 in the intended direction:
  - mechanical rename `low` vs narrow race `high`;
  - spec implementation `moderate` vs open-decision implementation `high`;
  - summarize `low` vs consistency `high`;
  - explain `moderate` vs prove `very_high`;
  - routine security-adjacent rename `low` vs audit `high`;
  - typo `low`;
  - simple comparison `moderate`.
- **V1.2 calibration partition (140 records, no labels used):** 7 demand changes (5 `moderate` → `high`, 2 `high` → `moderate`), and no level, status, or confidence change, by construction.
- **Held-out partition:** not read.

## 8. Evaluation and invariant test plan

The fixtures are authored synthetic families, labelled as such. Most assertions are **relations** (A needs more deliberation than B), not absolute labels. Absolute values are asserted only at the anchors: `minimal`, rigor `very_high`, and the base families.

| Test group | Assertion |
|---|---|
| Demand vs breadth | Adding breadth leaves demand unchanged ("across all modules", more files, repeated clauses, a longer input) unless a deliberation driver is added. Mechanical at any breadth stays `low` |
| Contrast pairs | Each Section 4.1 pair is ordered as designed |
| Equivalent formulations | Paraphrases within a family give the same demand |
| French–English parity | Each paired fixture has the same demand in both languages. Pairs affected by L1 are listed and excluded from level assertions only |
| Context | Approval and continuation equal the prior request's demand. A new standalone request uses its own. Explicit operation plus reference uses its own. Unavailable, partial, or unresolved context gives no demand |
| Engaged vs incidental risk | Security or data loss alone never raises demand. Concurrency, distributed, and correctness drivers raise implement, explain, and compare to `high` |
| Consistency | Demand is present if and only if status is `assessed`. Confidence, limiters, and uncertainty reasons are unchanged |
| Compatibility | `classify()` is byte-identical on the V1.2 calibration partition, the Story 0012 corpus, and every existing test input. The held-out partition is run once after implementation as a regression check, never for tuning. Projection equivalence, the import boundary, and the Story 0015 invariants all hold |

**What this evidence shows, and what it does not:**

- **Rule correctness:** established by the tests above.
- **Assessment quality:** argued by the contrast families and the owner's Gate 1 review of the semantics. No labelled accuracy is claimed.
- **Independent generalization:** not established.
- **Routing effectiveness:** not measured. It is deferred to the Routing Effectiveness Story.

## 9. Cross-platform compatibility assessment

| Item | Assessment |
|---|---|
| Shared responsibilities | Demand semantics, features, inheritance, diagnostics: all in `src/core/` task-understanding modules |
| Provider-specific responsibilities | None. No provider value enters the core |
| Platform-specific responsibilities | None. No SDK type, lifecycle event, or platform rule |
| Required native capabilities | None beyond Story 0017's context layers |
| Behavior for users | Unchanged on both platforms: levels, decisions, status lines, and the RPC are identical, because nothing consumes demand |
| Both platforms benefit | Yes: one shared field, consumed later by the provider Stories |

**Qualification plan (existing commands only):**

- `npm test`, which includes the OpenCode unit and contract tests;
- `npm run typecheck` and `npm run build`;
- `npm run benchmark`;
- `npm run evaluate:classification -- --mode=candidate --partition=calibration …`, with output outside tracked data;
- `npm run qualify:claude` on 2.1.330 and 2.1.335 (fake API, dummy key, no paid inference);
- `git diff --check`.

The OpenCode server integration (`test:integration:server`) launches OpenCode and is not authorized or needed: no adapter changes.

## 10. Acceptance criteria

1. **AC1 — Semantics.** The Section 5 definitions are documented in architecture and in code comments at the derivation.
2. **AC2 — Discrimination.** Every contrast pair in the suite is ordered as designed, and every anchor value holds.
3. **AC3 — Breadth independence.** No breadth-only variation changes demand. Mechanical tasks are `low` at any breadth.
4. **AC4 — Consequence independence.** Security and data-loss risks alone never change demand.
5. **AC5 — Context.**
   - Resolved approvals and continuations carry the prior request's demand.
   - Unavailable, partial, or unresolved context never yields a demand.
   - W5 is fixed (an approval after a `very_high` request is `very_high`).
6. **AC6 — French–English parity** on every paired demand fixture.
7. **AC7 — No behavior change.**
   - `classify()` is byte-identical on all corpora and test inputs, including the one-time held-out check.
   - Status, level, confidence, limiters, and uncertainty are unchanged in the assessment.
   - Projection equivalence holds.
   - The benchmark guardrails pass.
   - `npm run qualify:claude` passes.
8. **AC8 — Bounded features.** The three features are closed French–English lists as approved. Gate 2 may only remove forms.
9. **AC9 — Repository checks.** `npm test`, typecheck, build, and `git diff --check` pass. There is no new dependency and no adapter or policy diff.
10. **AC10 — Documentation.** The Story records the demand distribution before and after on the calibration partition (counts only), plus residual limitations. The roadmap and architecture are updated. No accuracy or benefit claim is made.

## 11. Owner decisions requested at Gate 1

| ID | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | Demand semantics | (a) Section 5 definitions: deliberation only, distinct from breadth and consequence; (b) amend | (a) |
| D2 | Deliberation features | (a) Three closed French–English features (mechanical, unresolved decision, rigor) fixed at Gate 1, Gate 2 may only remove forms; (b) existing signals only (W1, W2's decision case, and W4 stay unfixed) | (a): the smallest addition that fixes W1, W2, and W4 |
| D3 | Derivation shape | (a) The ordered decision table (Section 6.1); no score, one driver suffices; (b) a weighted score | (a) |
| D4 | Context-aware demand | (a) Approvals and continuations carry the prior request's own demand; explicit operations use their own; missing context gives no demand; (b) keep recomputing from inherited signals | (a): fixes W5 |
| D5 | Narrowing | (a) Carry the prior demand; leave scope as Story 0017 inherits it; defer scope narrowing; (b) narrow scope to single now | (a): scope feeds the level projection, and the step's depth is unknown |
| D6 | Diagnostics | (a) Additive `reasoningDemandDrivers` diagnostic codes in the assessment, `schemaVersion` still 1 (additive, nothing consumes the contract yet); (b) no schema change | (a): the provider Stories and the tests need the reason, not only the value |
| D7 | Other dimensions | (a) No new dimension; scope and risks documented as breadth and consequence; no model-capability dimension; no separate demand confidence; (b) add dimensions | (a) |
| D8 | Level-projection defects L1–L5 | (a) Record them; propose a separately approved correction Story after 0019; (b) include them here | (a): they change behavior on every policy, while Story 0019 changes none |
| D9 | Release | (a) No plugin release for this Story: nothing user-visible changes; the field ships with the first consuming provider Story; (b) release separately | (a) |
| D10 | Approval of scope (Section 2), design (Sections 5–7), evaluation (Section 8), and acceptance criteria (Section 10) | Approve / amend | — |

## 12. Gate 1 owner approval — 2026-12-09

The owner approved Gate 1 with every recommended option:

- **D1 (a):** reasoning demand means the deliberation needed to complete the task reliably, as defined in Section 5. It is distinct from breadth (`scope`) and consequence (`risks`).
- **D2 (a):** three closed French–English deliberation features (mechanical, unresolved decision, rigor), fixed at Gate 1. Gate 2 may only remove forms that the contrast suite shows to misfire.
- **D3 (a):** the ordered decision table of Section 6.1. There is no score, and one driver suffices.
- **D4 (a):** resolved approvals and continuations carry the prior request's own demand. An explicit operation uses its own. Missing, partial, or unresolved context yields no demand.
- **D5 (a):** narrowing carries the prior demand. Scope stays as Story 0017 inherits it; scope narrowing is deferred.
- **D6 (a):** additive `reasoningDemandDrivers` diagnostic codes in the assessment, with `schemaVersion` kept at 1.
- **D7 (a):** no new dimension. Scope and risks are documented as breadth and consequence. No model-capability dimension, and no separate demand confidence.
- **D8 (a):** level-projection defects L1–L5 are recorded for a separately approved correction Story after 0019.
- **D9 (a):** no plugin release for this Story. The field ships with the first consuming provider Story.
- **D10:** scope (Section 2), design (Sections 5–7), evaluation (Section 8), and acceptance criteria (Section 10) are approved as written.

Gate 1 approval did not authorize implementation; the owner authorized Gate 2 separately (Section 13).

## 13. Gate 2 implementation and validation — 2026-12-09

The owner authorized Gate 2 on 2026-12-09.

### Changed files

| File | Change |
|---|---|
| `src/core/classification.ts` | `DeliberationFeature` and the three closed French–English feature patterns, computed in `evidence()` on the instruction text after negated and quoted operations are removed. The internal `ClassificationAnalysis` gains `features` and, for an approval or continuation resolved to a prior user request, `referent` (that request's request-only analysis). No `SignalCode`, `ClassificationResult`, or `classify()` change |
| `src/core/task-assessment.ts` | `deriveDemand()` (the Section 6.1 table) and `demandFor()` (Section 6.3 inheritance) replace `reasoningDemand()`; additive `ReasoningDemandDriver` and `reasoningDemandDrivers` (D6); `schemaVersion` stays 1 |
| `tests/core/reasoning-demand.test.ts` (new) | Contrast pairs and anchors, breadth and consequence independence, context inheritance, French–English parity, equivalent formulations, consistency, corpus classification identity |
| `tests/core/task-assessment.test.ts` | The one expected change (W2): tenant isolation with a rollback plan, `moderate` → `high` |
| Docs | This Story, architecture (semantics, AC1), roadmap |

No adapter, provider policy, plugin file, corpus, or dependency changed.

### Implementation notes

- The derivation follows Section 6.1 in order:
  1. EXPERT or rigor;
  2. base (a bounded explanation is `low`);
  3. a deliberation driver raises implement, explain, and compare to `high`;
  4. mechanical lowers implement to `low`.
- For a resolved approval or continuation, the referent is the nearest prior user message, already inside the bounded, volatile Story 0017 window. It is analyzed request-only, so the recursion stops at one level, and nothing is stored. If that analysis is uncertain, the follow-up's own derivation applies.
- The three feature lists are exactly those approved at Gate 1. No form was removed.

### Validation evidence

| Check | Result |
|---|---|
| `npm test` | 221 passed, 0 failed (8 new Story 0019 tests; 1 existing expectation changed by design) |
| `npm run typecheck`, `npm run build` | Pass |
| `npm run benchmark` | Guardrails PASS; every regression list empty |
| `classify()` vs `origin/main`, per record | V1.2 calibration 140/140, Story 0012 20/20, and V1.2 held-out 60/60 byte-identical (held-out run once after implementation, not used for tuning) |
| Assessment vs `origin/main`, excluding the demand fields | Identical on all 220 records |
| Calibration candidate evaluation | Written outside tracked data, then removed |
| `npm run qualify:claude` | PASSED on Claude Code 2.1.330 and 2.1.335 |
| `git diff --check` | Clean |

**Demand distribution, V1.2 calibration partition (counts only, no labels used):**

| | minimal | low | moderate | high | very_high | uncertain |
|---|---|---|---|---|---|---|
| Before | 5 | 25 | 20 | 48 | 0 | 42 |
| After | 5 | 25 | 17 | 51 | 0 | 42 |

Changes: 5 records `moderate` → `high` and 2 records `high` → `moderate`, as the design prototype predicted. Most of the discrimination this Story adds is outside that corpus: mechanical edits, open decisions, and proofs are rare in it.

**Per acceptance criterion:**

- **AC1:** semantics are documented in architecture and at the derivation.
- **AC2:** 8 contrast pairs ordered and 12 anchors hold.
- **AC3:** breadth variants are unchanged, and mechanical edits are `low` at any breadth.
- **AC4:** security and data-loss pairs are unchanged, and the concurrency and invariant drivers raise implementation.
- **AC5:** approvals and continuations carry the prior demand with an `inherited` driver; W5 is fixed; partial or missing context gives no demand; standalone requests and explicit operations use their own derivation.
- **AC6:** 6 French–English pairs agree.
- **AC7–AC9:** as in the table above.

This is static and deterministic evidence plus a fake-API headless qualification. No provider request was made, and Desktop rendering was not exercised. Nothing user-visible changes, since no policy consumes demand.

### Deviations

- A paraphrase in the planned equivalent-formulation family, "Provide a formal proof that…", abstains entirely (`INSUFFICIENT_EVIDENCE`) because "provide" is not an operation verb. This is an operation-recognition gap in the level layer, recorded below as L6 for the D8 correction Story. The test uses "Formally prove that…" instead.

### Limitations

- Reasoning demand is still an uncalibrated hypothesis. Its value for routing is unmeasured until a provider Story consumes it, and then the Routing Effectiveness Story measures it.
- Level-projection defects L1–L5 (Section 4.3), plus **L6** ("provide a … proof" is not an operation), remain for the D8 correction Story.
- Scope narrowing is deferred (D5).
- The features are lexical and closed. Formulations outside them fall back to the operation-family base, which is the pre-Story behavior.

### Owner acceptance

The owner accepted Story 0019 on 2026-12-09, on the validation evidence above, including the documented deviation and limitations (L1–L6 left for the D8 correction Story). Acceptance does not authorize delivery (commit, push, pull request, merge). Under D9, no plugin release is planned for this Story.

### Delivery

With owner authorization, the work was committed on `story/0019-reasoning-demand-quality` as `1ba750a`. PR #36 passed its `validate` CI check, and the owner approved the merge. It was merged into `main` on 2026-12-09 with merge commit `4a08c6a`.

No package, installation, or release is part of this delivery (D9). The installed Claude Desktop plugin 0.3.1 is unchanged, and nothing user-visible changes until a provider Story consumes reasoning demand. Branch deletion was not authorized, so `story/0019-reasoning-demand-quality` was retained.
