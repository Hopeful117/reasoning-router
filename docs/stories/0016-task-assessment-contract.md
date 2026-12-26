# Engineering Story 0016 — Task Assessment Contract and Import Boundary

**Status:** GATE 1 APPROVED 2026-12-08 (decisions D1–D9 as recommended; Section 10). ACCEPTED by the owner 2026-12-08 after Gate 2 implementation and validation (Section 11). MERGED to `main` 2026-12-08 via PR #26 (merge commit `7ce18f1`). No dedicated release; the code first ships in Claude Desktop plugin 0.3.0 (2026-12-09).
**Initiative:** Task Intelligence & Routing Quality
**Platforms:** Claude Desktop and OpenCode (shared core only)
**Reference revision:** `origin/main` `154ea8b`. Reference classifier: Story 0015, released in Claude Desktop plugin 0.2.2.
**Depends on:** [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md) (accepted 2026-12-08; merged via PR #26 with this Story), [ADR 0001](../decisions/0001-claude-desktop-second-platform.md), [Story 0015](0015-shared-classifier-safety-hardening.md)

## 1. Objective and authorization boundary

Story 0016 is the first transition step of ADR 0002. It introduces three things:

- the shared, versioned **task assessment** contract (`assessTask()`);
- its **context representation** with explicit availability;
- the **import boundary** between task understanding, provider policy, and platform adapters.

It must cause **no behavior change** on either platform. `classify()`, every provider policy, both adapters, and every routing decision stay identical. The assessment's six-level projection must equal `classify()` on the same input. This Story creates the contract that Story 0017 (context-aware assessment) and the provider policy Stories will consume.

On 2026-12-08 the owner authorized preparation of this Story only. Implementation, dependency changes, provider requests, commits, pushes, merges, and releases are not authorized. The Story stops at Gate 1.

## 2. Scope, non-goals, and deferred work

**In scope:**

- A new task-understanding module (provisionally `src/core/task-assessment.ts`) exporting `assessTask()` and its input and result types.
- An internal refactor of `src/core/classification.ts`: `classify()` and `assessTask()` share one analysis, and `classify()`'s exported signature, types, and results stay unchanged.
- An automated import-boundary check and a provider-identifier check for task modules.
- Relocation of `src/core/decision-projection.ts` to the OpenCode adapter. It is an OpenCode snapshot projection that imports the OpenAI effort mapping (decision D4).
- Tests: the assessment contract, context validation, projection equivalence, and boundary checks.
- Documentation updates.

**Non-goals:**

- Any change to classification results, levels, confidence, or abstention, on any input.
- Interpreting conversation context beyond what `classify()` already does, interpreting turn or attachment layers, or extracting context in adapters. These belong to Story 0017.
- Adapters calling `assessTask()` (decision D7).
- Provider policy changes or migration to assessment dimensions.
- Generic language handling (decision D5). It is a behavior change.
- New dependencies, a schema-validation library, telemetry, persistence, or packaging changes.
- A release. With no behavior change, no plugin release is needed (decision D8).

## 3. Current state (repository evidence)

- `classify(input: ClassificationInput): ClassificationResult` is the only classifier entry point.
  - Inside, `evidence()` produces the intent, signals, an artifact flag, an ambiguity flag, and a confidence-cap flag.
  - `levelFor()` maps that evidence to a level, including text-dependent special cases.
  - `classify()` handles input bounds, context consultation, reference resolution, and abstention.
- Consumers of `classify()`:
  - OpenCode `reasoning-override.ts` and `gui-experimental.ts`;
  - Claude Desktop `turn-correlation.ts`;
  - the evaluation scripts `evaluator.ts` and `story0012.ts`;
  - tests.

  Adapters read only `status`, `level`, and `confidence`.
- Provider policies (`routing-policy.ts`, `advisor-policy.ts`, `anthropic-effort-policy.ts`, `anthropic-profile-policy.ts`) import only types from `classification.ts`.
- `decision-projection.ts` imports `LEVEL_TO_EFFORT` and `RoutingDecision` from the OpenAI `routing-policy.ts`. Its only consumers are OpenCode `decision-state.ts` and `tests/core/decision-projection.test.ts`.
- `classification.ts` imports nothing. It contains no provider or model identifier.

## 4. Design

### 4.1 Responsibilities (ADR 0002 decision 1)

| Responsibility | Modules after this Story | Allowed imports |
|---|---|---|
| Shared task understanding | `classification.ts`, `task-assessment.ts` | Each other only |
| Shared neutral policy | `mode-policy.ts` | None |
| Provider policy | `routing-policy.ts`, `advisor-policy.ts`, `openai-advisor-catalog.ts`, `anthropic-effort-policy.ts`, `anthropic-profile-policy.ts` | Task-understanding types; the same provider's policy modules |
| Platform adapters | `src/adapters/opencode/` (now including `decision-projection.ts`), `src/adapters/claude-desktop/` | Core modules; their own platform's types |

### 4.2 Assessment input

```ts
type Availability<T> =
  | { availability: "provided"; value: T }
  | { availability: "partial"; reason: "truncated" | "compacted" | "budget" | "unknown"; value: T }
  | { availability: "unavailable" }

type TaskAssessmentInput = {
  request: { text: string }
  conversation?: Availability<readonly ContextMessage[]>  // default: unavailable
  turn?: { kind: "initial" | "continuation" | "unknown" } // default: unknown
  attachments?: "none" | "present" | "unknown"           // default: unknown
  activeTask?: { availability: "unavailable" }            // reserved
  execution?: { availability: "unavailable" }             // reserved
}
```

- Field names are provisional until Gate 2 review. The content is fixed by ADR 0002.
- `ContextMessage` is reused unchanged: `{ role: "user" | "assistant" | "tool"; text }`.
- Validation happens at the boundary with the existing limits. No validation library is used. Invalid shapes return `uncertain` with `INVALID_INPUT`, as `classify()` does.
- Mapping to today's analysis, so the projection stays equivalent:
  - `conversation` provided → `context: { messages, incomplete: false }`;
  - `conversation` partial → `incomplete: true`;
  - `conversation` unavailable or absent → no context, which is today's "standalone" behavior.
- The turn, attachment, active-task, and execution layers are validated and reported in the result's availability summary. They do **not** affect the assessment in this Story (decision D3); Story 0017 interprets them.

### 4.3 Assessment result

```ts
type TaskAssessment = {
  schemaVersion: 1
  status: "assessed" | "uncertain"
  taskType: "greeting" | "acknowledgement" | "fact" | "transform" | "explain" | "implement"
          | "debug" | "design" | "audit" | "compare" | "verify" | "unknown"
  reasoningDemand?: "minimal" | "low" | "moderate" | "high" | "very_high"   // absent when uncertain
  scope: "single" | "multistep" | "multicomponent"
  risks: readonly ("security" | "data_loss" | "correctness" | "concurrency" | "distributed")[]
  contextDependency: "none" | "resolved" | "required_unavailable" | "required_partial" | "required_unresolved"
  confidence: "LOW" | "MEDIUM" | "HIGH"
  uncertaintyReasons: readonly UncertaintyReason[]        // non-empty exactly when uncertain
  confidenceLimiters: readonly ("precedence" | "acknowledgement_prefix" | "repair_demotion"
                                | "document_edit" | "restructuring" | "context_partial")[]
  level?: ReasoningLevel                                  // compatibility projection; absent when uncertain
  inputs: { conversation: "provided" | "partial" | "unavailable"; turn: ...; attachments: ... }
  signals: readonly SignalCode[]                          // diagnostic codes only
}
```

How each dimension is derived from the shared evidence:

- **Task type:** the resolved intent, including the intent inherited by a context-resolved continuation. `unknown` when no operation is recognized.
- **Scope:** `multicomponent` if `SCOPE_MULTICOMPONENT`, else `multistep` if `SCOPE_MULTISTEP`, else `single`.
- **Risks:** from the engaged `RISK_*` signals, with Story 0015's engagement rules unchanged. `PRECISION_EDGE_CASES` is not a risk category.
- **Context dependency:** from today's `ContextDependency` plus the conversation availability:

  | Today's `ContextDependency` | Conversation availability | Value |
  |---|---|---|
  | `none` | any | `none` |
  | `resolved` | any | `resolved` |
  | `unresolved` | unavailable | `required_unavailable` |
  | `unresolved` | partial | `required_partial` |
  | `unresolved` | provided but insufficient | `required_unresolved` |

- **Confidence and uncertainty:**
  - Confidence and `uncertaintyReasons` are identical to `classify()`.
  - `confidenceLimiters` names the existing Story 0015 confidence caps. Today they are internal flags; they become reason codes internally, with no change to which results are capped.
  - `context_partial` marks an assessment made with partial conversation.
- **Level:** see Section 4.4.
- **Reasoning demand:** see Section 4.5.

The result never contains request or context text.

### 4.4 Projection equivalence (ADR 0002 decision 2, A4)

`classify()` and `assessTask()` both run one internal analysis that returns the evidence, the context outcome, and the decision. `classify()` returns exactly today's `ClassificationResult` from it. `assessTask()` derives the dimensions and copies the level, confidence, and uncertainty reasons.

Equivalence therefore holds by construction. It is also checked by a test: for every input in the invariant suite, the unit-test inputs gathered in a shared fixture list, the Story 0012 corpus, and the V1.2 corpus (decision D6), the following must agree:
- `assessTask({ request: { text } }).level` and status equal `classify({ requestText: text })`;
- likewise for context-bearing inputs mapped as in Section 4.2.

The check compares two implementations and computes no quality metric.

**Interpretation for owner confirmation (decision D1).** ADR 0002 says the level is "computed from the dimensions by one shared function". Today's level rules also read the request text, through bounded-definition and expert-verification patterns. A pure function of the dimensions cannot reproduce them exactly. This Story computes the projection from the same evidence as the dimensions, which guarantees equivalence. Making the level a pure function of the dimensions is deferred to the first Story allowed to change behavior.

### 4.5 Reasoning demand (uncalibrated hypothesis; decision D2)

Reasoning demand is how much deliberation the task needs, deliberately **independent of scope and risk**, which are their own dimensions:

| Value | Derivation from evidence |
|---|---|
| `minimal` | Greeting or acknowledgement-only |
| `low` | Fact lookup, text transformation, bounded definition |
| `moderate` | Implement-class or explain |
| `high` | Debug, design, audit, compare, or verify |
| `very_high` | Rigorous verification or reconstruction: the existing expert-verification and expert-audit evidence patterns |

No provider policy, adapter, display, or test threshold consumes it in this Story. It is documented as an uncalibrated hypothesis. Its evaluation is designed in the provider policy Stories.

### 4.6 Import boundary and identifier checks (ADR 0002 A3)

A new test, `tests/architecture-boundaries.test.ts`, parses the import specifiers of every `src/**/*.ts` file with a plain regular expression over `import … from "…"` and `import("…")`. It needs no dependency. It asserts:

1. Task-understanding modules import only task-understanding modules.
2. No `src/core/` module imports from `src/adapters/`.
3. Provider-policy modules do not import another provider's policy modules.
4. Neither adapter imports the other adapter.
5. Task-understanding modules contain no provider or model identifier literals (`claude-`, `gpt-`, `openai`, `anthropic`, `fable`). Effort labels are not scanned: words such as "low" or "high" are legitimate reasoning-demand values, so separating provider effort values relies on rules 1 and 3 instead.

The module lists are explicit in the test. Adding a module requires classifying it there.

**Negative control:** the test also runs its checker on a synthetic in-memory violating source, so a checker that matches nothing fails.

### 4.7 `decision-projection.ts` relocation (decision D4)

The file moves to `src/adapters/opencode/decision-projection.ts`, and its test to `tests/decision-projection.test.ts`. The only import update is in `decision-state.ts`. Contents and exports are unchanged. The RPC snapshot schema, `decision-rpc` contract tests, and GUI build are unaffected. They are verified by the existing tests and `npm run build`.

## 5. Architecture review (ADR 0002 decision 8)

| Item | Assessment |
|---|---|
| Shared responsibilities | `assessTask()`, the context and assessment types, the projection, the boundary checks |
| Provider-specific responsibilities | None changed. Policies keep consuming the level through `classify()` |
| Platform-specific responsibilities | OpenCode: one import path changes with the `decision-projection.ts` move. Claude Desktop: none |
| Required native capabilities | None. No adapter extracts context in this Story |
| Behavior when capabilities are unavailable | Context layers default to `unavailable` or `unknown`. The assessment equals today's request-only classification |
| Compatibility for existing users | No behavior change on either platform. Installed Claude Desktop plugin 0.2.2 is unaffected; no release is required (D8) |

## 6. Acceptance criteria

1. **AC1 — Contract.** `assessTask()` and its types are exported from a task-understanding module, with `schemaVersion: 1`. Results contain no raw text.
2. **AC2 — No behavior change.** `classify()`'s exports, types, and results are unchanged:
   - all 176 existing tests pass unmodified, except the relocated `decision-projection` test's import path;
   - the Story 0012 benchmark metrics, guardrails, and per-record outcomes equal those on `main` (only source hashes may differ);
   - the V1.2 calibration aggregates equal the Story 0015 result.
3. **AC3 — Projection equivalence.** Level, status, confidence, and uncertainty reasons of `assessTask()` equal `classify()` over every input in Section 4.4, including context-bearing inputs.
4. **AC4 — Context availability.**
   - Every layer defaults explicitly.
   - Invalid layer shapes and oversize content yield `INVALID_INPUT` or `INPUT_LIMIT_EXCEEDED` exactly as in `classify()`.
   - Partial conversation sets `context_partial` and maps to `incomplete: true`.
   - Unavailable conversation never produces `resolved`.
   - Turn and attachment layers are reported but have no effect (D3).
5. **AC5 — Dimensions.** Focused tests cover each dimension's derivation, including the `contextDependency` cases and `confidenceLimiters` for each Story 0015 cap.
6. **AC6 — Boundary.** The architecture-boundary test passes with its negative control. `decision-projection.ts` lives in the OpenCode adapter, and no core module imports a provider-policy module except within its own provider.
7. **AC7 — Platforms unchanged.**
   - Adapters, provider policies, packaging, and qualification scripts are unchanged, apart from the one OpenCode import path.
   - `npm run qualify:claude` passes.
   - The OpenCode unit and contract tests pass.
8. **AC8 — Repository checks.** `npm test`, `npm run typecheck`, `npm run build`, `npm run benchmark`, and `git diff --check` pass. There is no new dependency, and `package.json` and the lock file are unchanged.
9. **AC9 — Documentation.** This Story records its validation. `docs/architecture.md` notes the implemented contract and the boundary test, with no accuracy or benefit claims.

## 7. Validation plan

```sh
npm test
npm run typecheck
npm run build
npm run benchmark
npm run evaluate:classification -- --mode=candidate --partition=calibration … --output=<outside tracked data>
npm run qualify:claude
git diff --check
```

The equivalence harness runs inside `npm test` and reads the corpora read-only. The V1.2 held-out partition is used only for implementation identity under D6, never for quality metrics.

## 8. Risks

- **Refactoring the classifier internals** could change results subtly. Mitigations:
  - shared analysis with equivalence by construction;
  - a byte-for-byte equivalence test over all corpus and test inputs;
  - an unchanged benchmark output;
  - the Story 0015 invariant suite.
- **Contract churn:** field names may change before Story 0017 consumes them. `schemaVersion` and the unconsumed status of the contract limit the impact.
- **Reasoning demand looks authoritative** while it is uncalibrated. It is documented as a hypothesis and consumed by nothing.
- **A regex-based import check** can miss unusual import forms. The negative control and explicit module lists limit this; the project uses static imports only.

## 9. Owner decisions requested at Gate 1

| ID | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | Projection computation (ADR 0002 interpretation) | (a) Same evidence as the dimensions, equivalence by construction; pure-function projection deferred to the first behavior-changing Story; (b) pure function of dimensions now | (a): (b) cannot reproduce today's text-dependent level rules without behavior change |
| D2 | Reasoning demand | (a) Include as a deterministic, uncalibrated five-point hypothesis, independent of scope and risk, consumed by nothing; (b) defer the dimension | (a) |
| D3 | Turn, attachment, active-task, execution layers | (a) Accepted, validated, and reported only; interpreted in Story 0017; (b) attachments `present` abstains now | (a): (b) is a behavior change |
| D4 | `decision-projection.ts` | (a) Move to the OpenCode adapter in this Story; (b) defer | (a): small, mechanical, and it removes the only boundary exception |
| D5 | Generic language handling (ADR 0002 decision 6) | (a) Excluded from 0016 because it changes behavior; done in Story 0017 or its own Story; (b) include | (a) |
| D6 | Equivalence input set | (a) Invariant suite, unit-test fixture inputs, Story 0012 corpus, and all V1.2 records, identity comparison only; (b) exclude the V1.2 held-out partition | (a): it compares implementations, not quality |
| D7 | Adapter adoption | (a) Adapters keep calling `classify()`; adoption with context extraction in Story 0017; (b) switch adapters to `assessTask()` now | (a): keeps platform code untouched |
| D8 | Release | (a) No plugin release: no behavior change; (b) release 0.2.3 | (a) |
| D9 | Approval of scope (Section 2), design (Section 4), and acceptance criteria (Section 6) | Approve / amend | — |

## 10. Gate 1 owner approval — 2026-12-08

The owner approved Gate 1 with every recommended option:

- **D1 (a):** the projection is computed from the same evidence as the dimensions, so equivalence holds by construction. Making the level a pure function of the dimensions is deferred to the first behavior-changing Story. This is the confirmed interpretation of ADR 0002 decision 2.
- **D2 (a):** reasoning demand is included as a deterministic, uncalibrated five-point hypothesis, independent of scope and risk, and consumed by nothing.
- **D3 (a):** the turn, attachment, active-task, and execution layers are accepted, validated, and reported only; Story 0017 interprets them.
- **D4 (a):** `decision-projection.ts` moves to the OpenCode adapter in this Story.
- **D5 (a):** generic language handling is excluded from this Story.
- **D6 (a):** equivalence is checked over the invariant suite, unit-test fixture inputs, the Story 0012 corpus, and all V1.2 records, as an identity comparison only.
- **D7 (a):** adapters keep calling `classify()`.
- **D8 (a):** no plugin release.
- **D9:** scope (Section 2), design (Section 4), and acceptance criteria (Section 6) are approved as written.

Gate 1 approval did not authorize implementation; the owner authorized Gate 2 separately (Section 11).

## 11. Gate 2 implementation and validation — 2026-12-08

The owner authorized Gate 2 on 2026-12-08. The work is uncommitted on branch `docs/adr-0002-task-intelligence`, based on `origin/main` `154ea8b`, alongside the accepted and uncommitted ADR 0002 changes. No commit, push, merge, packaging, installation, or release was performed.

### Changed files

| File | Change |
|---|---|
| `src/core/task-assessment.ts` | New: `assessTask()`, `TaskAssessmentInput` (layered context with explicit availability), `TaskAssessment` (schema version 1). SHA-256 `9356063d4ed78409db372c455aab36dcd8e16596399d7805481fc280d3c6ab7f` |
| `src/core/classification.ts` | `classify()` now delegates to one traced analysis shared with the assessment; it is otherwise unchanged. The Story 0015 confidence-cap flag became named limiters with identical effect. Additive exports: `analyzeClassification` (internal), `ClassificationAnalysis`, `ConfidenceLimiter`. SHA-256 `e1ea4a3f06b55ca9066309825688bd0e9e4550a0b444c3d65c78bacd8109b0da` |
| `src/adapters/opencode/decision-projection.ts` | Moved from `src/core/` (D4). Content unchanged except its three import paths |
| `src/adapters/opencode/decision-state.ts` | One import path |
| `tests/decision-projection.test.ts` | Moved from `tests/core/`. One import path |
| `tests/core/task-assessment.test.ts` | New: 8 tests covering the contract, equivalence, context availability, invalid layers and bounds, inert layers, dimensions, and limiters |
| `tests/architecture-boundaries.test.ts` | New: 3 tests covering module classification, import boundaries, and the negative control |
| Story, roadmap, `docs/architecture.md` | Documentation |

Provider policies, the Claude Desktop adapter, packaging, qualification scripts, `package.json`, the lock file, and all files under `data/` are unchanged.

### Implementation notes

- **Equivalence by construction (D1).** `classify()` and `assessTask()` read the same traced analysis. `assessTask()` maps its layered input to today's `ClassificationInput`:
  - provided conversation → `incomplete: false`;
  - partial → `incomplete: true`;
  - unavailable or absent → no context.
- **Context dependency.** Today's `unresolved` state becomes `required_unavailable`, `required_partial`, or `required_unresolved` depending on conversation availability.
- **`context_partial`.** Reported as a limiter whenever an assessment is made with partial conversation. Under equivalence it does not lower confidence in this Story.
- **Reasoning demand (D2).**
  - `minimal`: greeting or acknowledgement.
  - `low`: fact, transformation, or bounded explanation.
  - `moderate`: implementation or explanation.
  - `high`: debug, design, audit, compare, or verify.
  - `very_high`: the expert patterns, which are the only source of EXPERT.

  It is consumed by nothing.
- **Inert layers (D3).** The turn, attachment, active-task, and execution layers are validated and echoed in `inputs` only.

### Validation evidence

| Check | Result |
|---|---|
| `npm test` | 187/187 pass. The 176 existing tests are unmodified apart from the relocated projection test's import path; 11 tests are new |
| Equivalence harness (in `npm test`) | `assessTask()` equals `classify()` on status, level, confidence, uncertainty reasons, and signals. Inputs: every string literal of both classifier test files plus all 220 corpus requests, and 480 context-bearing comparisons (provided and partial). Identity only, no metrics (D6) |
| Equivalence negative control | A deliberately altered projection (SIMPLE reported as STANDARD) fails both equivalence tests |
| Boundary negative control | Synthetic violations are reported. On `main`, the unmoved `src/core/decision-projection.ts` would fail the module-classification rule |
| Full-result identity vs. `origin/main` | 1,196 comparisons (corpus and test inputs, with and without context): `classify()` output is byte-identical as JSON |
| `npm run benchmark` (Story 0012) | Guardrails pass. Aggregates, regressions, and per-record changes are identical to the Story 0015 run |
| V1.2 calibration (output outside the repository) | Aggregate, per-language, and per-category results identical to Story 0015 |
| `npm run typecheck`, `npm run build`, `git diff --check` | Pass |
| `npm run qualify:claude` | QUALIFICATION PASSED (21/21); local fake API, no paid inference |
| Installed Claude Desktop plugin 0.2.2 | Unchanged; file hashes match its provenance |

### Deviations

- **Additive exports.** `classification.ts` gains the exports `analyzeClassification` (documented as internal to task understanding), `ClassificationAnalysis`, and `ConfidenceLimiter`. AC2 required unchanged exports for `classify()`; those are unchanged, and the new names are additive.
- **Unit-test inputs.** These are gathered by extracting the string literals of the classifier test files, not from a separate fixture list. This covers every unit-test input without changing the existing test files.

### Limitations

- The contract is not yet consumed by any adapter or policy (D7). Its field names may still change before Story 0017.
- Reasoning demand is an uncalibrated hypothesis.
- The boundary check is a regular-expression scan over static, dynamic, and `require` specifiers.
- Nothing about platform runtime, provider behavior, or routing quality is newly established.

### Owner acceptance

The owner accepted Story 0016 on 2026-12-08 on the basis of the validation evidence above. Acceptance does not authorize commit, push, pull request, merge, packaging, or release; each requires separate authorization.

### Delivery

With owner authorization, the work was committed on `story/0016-task-assessment-contract` in two commits: `5d3b9aa` (ADR 0002) and `05c6c79` (Story 0016). Each commit typechecks and passes its test suite on its own. PR #26 passed its `validate` CI check, and the owner approved the merge. It was merged into `main` on 2026-12-08 with merge commit `7ce18f1`.

No package, installation, or release is part of this delivery. The installed Claude Desktop plugin 0.2.2 is unchanged, and the Story 0016 contract is not consumed by either adapter. Branch deletion was not authorized; both `story/0016-task-assessment-contract` and the empty local branch `docs/adr-0002-task-intelligence` were retained.
