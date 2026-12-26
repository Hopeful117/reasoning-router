# Story 0027 — Task lifecycle awareness

**Status:** GATE 1 APPROVED (2026-12-10, owner "Oui, poursuivre": decisions D1–D4 as recommended; Section 9). Outcome: **no-go for a task-phase dimension**; the existing continuity signals stay. The two evaluations in Section 5 are approved as a small separate Story and are **not authorized for Gate 2 or implementation** by this approval. No implementation. Document merged via PR #60 (merge commit `288df7f`).
**Reference revision:** `origin/main` `6d79f4b` (Claude Desktop plugin 0.6.2 via PR #59).
**Related:** [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md), [Story 0016](0016-task-assessment-contract.md), [Story 0017](0017-context-aware-assessment.md), [Story 0019](0019-reasoning-demand-quality.md), [Story 0021](0021-multidimensional-anthropic-routing.md), [Story 0024](0024-cache-aware-routing.md).

## 1. Current architecture audit

- **Shared assessment** (`src/core/task-assessment.ts`): `assessTask()` returns task type, reasoning demand, scope, risks, context dependency, confidence and the six-level projection. Inputs are `request`, `conversation`, `turn`, `attachments`, and the reserved `activeTask` and `execution` layers, which are fixed to `{ availability: "unavailable" }` and rejected otherwise.
- **Classification** (`src/core/classification.ts`): intents already include `continue` (`INTENT_CONTINUE`), `verify`, `debug`, `audit`, `design` and `implement`. Whole-request approvals such as "yes, do it" or "vas-y" are classified as continuation of the previous request (Story 0017 D2). Inherited signals are limited to risk and multistep scope (`INHERITABLE_SIGNAL`).
- **Claude Desktop context** (`src/adapters/claude-desktop/session-context.ts`): one bounded read per eligible turn of `$.session.messages({ last: 6 })`. It keeps at most 4 prior entries and reports `fresh`, `resumed`, `compacted` or `unknown`. `turn.kind` is `initial` or `continuation`. Tool activity is flagged, never read. The context lives only for one assessment.
- **Provider policies** consume the level projection (and, for Anthropic under Story 0021, reasoning demand). No policy reads the conversation or turn layers.
- **ADR 0002** reserves `activeTask` (a task or Story reference, if ever reliably exposed) and `execution` (tool or continuation state, where a contract supports it). Neither is exposed by any supported contract today.

## 2. Concrete limitations (examples)

| # | Case | What the engine does today | Gap |
|---|---|---|---|
| L1 | "Design the cache layer" then "ok, implement it" | Approval classified as `continue`; inherits prior risk and scope | Covered. No phase needed |
| L2 | "Run the test suite" after a failing change | `verify` intent; a failure report without diagnostic wording may stay `verify` | Failure-to-diagnosis transition is not distinguished. Affects demand only through wording |
| L3 | "Review the diff and fix the naming" | Review and mechanical correction both read as `audit`/`transform` | Review-then-correct sequences are ambiguous. Depends on prior turn content |
| L4 | "Thanks, that's all" | Acknowledgement path; prior context not inherited | Covered for closure, which needs no routing change |
| L5 | Unrelated new task after a complex one | Inheritance is limited to risk and multistep scope, so a new task may still inherit risk from the old one | Possible over-inheritance. Not yet shown to be frequent |
| L6 | Plan approval versus plan execution ("go with option 2") | The approval rule applies only to whole-request approvals; "go with option 2" is not one | Possible under-recognition. Needs evidence before any change |

L5 and L6 are real questions about inheritance and approval wording in the existing `continue` path. L3 is an ambiguity that depends on prior content. None of them requires a new phase dimension.

## 3. Native task-state capability inventory

| Signal | Source | Reliability | Use |
|---|---|---|---|
| Current prompt text | `turn.start` | Reliable | Already used |
| Prior bounded messages | `$.session.messages()` (declared 2.1.306; observed on 2.1.330 in Story 0017 Gate 2 per its record) | Reliable for the window; partial after compaction or resume | Already used |
| Turn kind (`initial`/`continuation`) | Session state and row count | Reliable within the process; `unknown` after resume | Already used |
| Attachments presence | `prompt.submit` flag | Reliable, presence only | Already used |
| Task phase or plan state | None exposed | Not available | Would be inferred from text only |
| Tool or execution state | None exposed | Not available | Reserved |
| Active task reference | None exposed | Not available | Reserved |

Phase information that is reliable (not inferred) is not available from any supported contract. Phase would be inferred from the same bounded text the engine already reads.

## 4. Is a task-lifecycle dimension justified?

**No, not in this Story.**

- The candidate phases (discovery, planning, implementation, verification, diagnosis, review, closure) map largely onto existing dimensions: `taskType` (implement, verify, debug, audit, design, explain), `reasoningDemand`, `scope` and `contextDependency`. Closure is the only candidate with no current representation, and its routing impact is small: an acknowledgement or closure is already `TRIVIAL` or `SIMPLE`.
- Adding phase would need new lexical layers in French and English. The Story 0015 lesson is that more lexical rules raise invariant risk without a measured gain.
- No corpus labels phase. Building one would be a new annotation campaign, which the brief excludes. Without it, no routing improvement can be measured.
- The measurable gaps (L5, L6) concern inheritance and approval wording, and can be evaluated on existing continuity examples without a new dimension.

## 5. Proposed minimal semantics and input contract (only if approved)

No new dimension, input layer or state. The Story would cover two evaluations of the existing `continue` path:

1. **Inheritance check (L5):** measure whether inherited risk and scope over-escalate unrelated follow-ups, using the invariant and regression corpora. Change nothing unless the measurement shows a problem and a separate decision follows.
2. **Approval wording check (L6):** measure recognition of approvals that name an option ("go with option 2", "prends la deuxième option") against the current `APPROVAL_ONLY` rule. Any addition must be narrow, bilingual and covered by invariants.

Neither check changes routing by itself. Any change would need its own Gate 2.

## 6. Cross-platform implications

- The analysis is provider-independent and uses only the request, the bounded conversation and the turn kind. OpenCode passes only the current message to the classifier today (ADR 0002, Context). Any inheritance change would affect OpenCode too and must be evaluated there.
- Claude Desktop uses the bounded `$.session.messages()` window, which is partial after resume or compaction. Any change must keep `partial` and `unknown` handling.
- No provider policy, model, effort or guard changes. MANUAL, ADVISOR and AUTO behavior is unchanged.

## 7. Evaluation and qualification plan (only if the checks are approved)

- **Scope:** Story 0016/0017/0019 invariant suites, projection equivalence, and the regression corpora. No held-out data, no tuning.
- **Contrast examples (new, small, French and English), reviewed by hand, not annotated at scale:**
  - implement an approved plan vs design an implementation;
  - run tests vs diagnose an unexpected failure;
  - approve a complex operation vs acknowledge a message;
  - review a change vs apply a mechanical correction;
  - continue the same task vs start an unrelated one.
- **Runtime:** `npm run qualify:claude` unchanged. A shared-core-only change needs no Desktop check.
- **Stop conditions:** any regression-corpus change, any held-out-visible change, or any change in MANUAL/ADVISOR/AUTO behavior stops the Story for owner review.

## 8. Proposed acceptance criteria

1. A written decision is recorded: no-go for a phase dimension, with the evidence in Sections 2–4.
2. If D2 approves the checks in Section 5: each reports its measurement on existing corpora, with no routing change unless a separate decision follows.
3. No routing output changes without a separate Gate 2.
4. No new dependency, persistence, telemetry, inference or state.
5. ADR 0002 stays accurate; `activeTask` and `execution` remain reserved.

## 9. Owner decisions

- **D1 (accepted).** No-go for a task-phase dimension in this Story.
- **D2 (accepted, scope limited).** The two evaluations in Section 5 are approved as a small separate Story. Their Gate 2 is not authorized by this approval.
- **D3 (accepted).** The phase taxonomy stays out of the shared contract until a labelled corpus exists.
- **D4 (accepted).** The `activeTask` and `execution` reservations are re-reviewed after Story 0026's panel signals are visible on Desktop.

## 10. Limitations of this proposal

- Static inspection only: the listed source files, ADR 0002 and the related Stories. No tests, no runtime observation, no Desktop check.
- The `$.session.messages()` observation on 2.1.330 is taken from Story 0017's record and was not re-verified here.
- The main checkout has uncommitted edits to `CHANGELOG.md`, `README.md`, `docs/roadmap.md`, `package.json` and `package-lock.json`. They were left untouched and are not part of this proposal.
