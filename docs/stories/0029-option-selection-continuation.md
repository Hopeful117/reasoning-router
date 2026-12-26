# Story 0029 — Option-selection continuation

**Status:** GATE 1 APPROVED (2026-12-10, owner "Oui, approuver": D1–D4 as recommended, Section 9). GATE 2 AUTHORIZED and IMPLEMENTED (2026-12-10, Sections 11 and 12). MERGED to `main` 2026-12-10 via PR #60 (commit `e6c941b`, merge commit `288df7f`). RELEASED in Claude Desktop plugin 0.6.3 (2026-12-10, tag `claude-desktop-v0.6.3` on `b19b81c`). Owner acceptance is not recorded. Later sections that say "uncommitted" or "not committed" describe the state when they were written and are kept as history.
**Origin:** Story 0028 Measurement B (section 7b): 20 of 20 explicit option selections were `uncertain`.
**Reference revision:** `origin/main` `6d79f4b`.
**Related:** [Story 0017](0017-context-aware-assessment.md) (D2 approvals, D3 references), [Story 0028](0028-continuity-approval-evaluation.md), [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md).

## 1. Problem

When the assistant lists numbered options and the user answers with a short choice ("go with option 2", "prends la deuxième option"), the engine abstains. The request is then preserved, so the model and effort are not chosen from the work the user is about to get. Story 0028 reproduced this on 20 of 20 examples, in French and English. No safety defect was shown: abstention is the conservative result.

## 2. Current behaviour (from code inspection)

- Whole-request approvals ("ok, do it", "vas-y") become `continue` through `APPROVAL_ONLY` and inherit prior risk and multistep scope (Story 0017 D2, `INHERITABLE_SIGNAL`).
- Anaphoric references to steps ("the second step", "la suite") are recognised through `ANAPHOR` (Story 0017 D3). Ordinal option selections are not, because `ANAPHOR` names "steps", "items", "parts", "tasks" or "phases", not "option" or "choix".
- `hasPriorStepDetails` reads prior text only for step-like wording. A bare option list is not recognised as a proposal.

## 3. Proposed rule (stage 1 only)

Recognise an **option selection** as `continue` only when all of the following hold:

1. **Prior proposal.** The bounded context (at most 4 prior entries, ADR 0002) contains an assistant message that enumerates at least two options, as numbered or lettered items or as a French or English "options" enumeration.
2. **Short selection.** The request is short (at most 8 words, excluding punctuation) and is one of:
   - an option label: "option N", "option (N)", "N", "number N", "numéro N", "l'option N";
   - an ordinal: "the first/second/third one", "la première/deuxième/troisième", "the first option", "la première option";
   - a selection verb with one of the above: "go with / pick / choose / take option N", "prends / choisis / vas-y avec l'option N".
3. **In range.** The number or ordinal is within the enumerated options. Out-of-range selections ("option 4" when there are three) stay `uncertain`.

Effects when all hold:
- `intent = continue`, with the existing approval inheritance: prior **risk and multistep/multicomponent scope** are inherited (`INHERITABLE_SIGNAL`), and the reference floors apply as for Story 0017 D3.
- The new signal is `INTENT_CONTINUE` with a diagnostic reason code (for example `OPTION_SELECTION`), not a new level.

When any condition fails: no change. The result stays `uncertain` as today.

**Out of stage 1 (deferred):** content matching ("celle du streaming", "the caching approach works for me", "fais le job en arrière-plan"). These need comparison with option text and are not proposed here. They remain `uncertain`, which is conservative.

## 4. Safety and invariants

- A selection never lowers risk, never lowers confidence, and never changes the level without its inheritance rule.
- The option text is never guessed. The engine does not decide which option is meant beyond the label or ordinal.
- Fail open: any ambiguity, missing context, truncated context, or unsupported language keeps today's `uncertain` result.
- Invariant additions (Story 0015 style): a selection after a proposal is never `TRIVIAL`; prior risk is inherited exactly as for approvals; the same selection without a proposal stays `uncertain`; out-of-range selections stay `uncertain`; FR and EN forms are covered by the same rule.
- Projection equivalence: `classify()` and `assessTask()` change together, as they share one analysis (Story 0016).

## 5. Scope and non-goals

**In scope:** the rule in Section 3 in the shared classifier (`src/core/classification.ts`) and its tests; invariant additions; a regression check on the existing corpora; the 20-example Story 0028 set as an acceptance check, reused and not tuned against.

**Non-goals:**
- Content matching of options (deferred).
- Any provider policy, model, effort, guard or MANUAL/ADVISOR/AUTO change.
- Any change to the Story 0017 approval list, `ANAPHOR`, or the inheritance rule itself.
- Any new state, persistence, inference, dependency or telemetry.
- Any held-out tuning. The Story 0028 set is small and hand-written; it is a check, not a training target.

## 6. Compatibility

- **Both platforms.** The shared classifier serves OpenCode and Claude Desktop. The change affects both: a selection after a proposal may now be `continue`, which can change the level and therefore OpenCode AUTO, OpenAI ADVISOR, Claude effort-only and Claude profile routing for those turns. Each must be reviewed and stated in the Gate 2 report.
- **Claude Desktop.** Uses the bounded `$.session.messages()` window. Partial or compacted context keeps today's `uncertain`.
- **Released behaviour.** Users who send option selections will see a different assessment. This is the intended change and must be recorded in the release notes if approved.

## 7. Validation plan (for a later Gate 2)

1. Invariant suite additions (Section 4), FR and EN.
2. Story 0028 Measurement B set: expected 20 of 20 to become `continue` where the proposal lists the referenced option; out-of-range and content-only cases stay `uncertain`.
3. Story 0028 Measurement A set: expected no change (no risk or scope inherited).
4. Regression corpora (Story 0012, V1.2): report every changed result with its reason; no result may move to a lower level without an explanation accepted by the owner.
5. Projection equivalence between `classify()` and `assessTask()`.
6. `npm test`, typecheck and build. `npm run qualify:claude` only if the Claude adapter path changes; the rule itself is shared-core only.

## 8. Proposed acceptance criteria

1. Section 3 conditions are implemented exactly; no other selection form is recognised.
2. Section 4 invariants pass in FR and EN.
3. Story 0028 Measurement B is re-run and reported with counts and reason codes.
4. No regression corpus result changes without a reported, owner-accepted reason.
5. No change to MANUAL, ADVISOR, AUTO, guards or provider policies beyond the level change the rule causes.

## 9. Owner decisions

- **D1 (approved).** Stage 1 as described: ordinal and numbered selections only, with inherited risk and scope.
- **D2 (approved).** Content matching deferred to a later Story.
- **D3 (approved).** The change affects both platforms' routing for selection turns and is reported in the Gate 2 review.
- **D4 (approved).** 8-word limit for a selection.

## 10. Limitations of this proposal

- Based on code inspection of `classification.ts` and on Story 0028's measurements. The rule was not implemented and no new measurement was run.
- Whether a numbered list in an assistant message is always an option list is not verified; the detection rule must be tested in Gate 2.
- The "steps" language of Story 0017 is not reused for options; any overlap must be checked in Gate 2.

## 11. Gate 2 record (2026-12-10, owner-authorized "Oui, lancer le Gate 2")

**Implemented (uncommitted):**
- `src/core/classification.ts`: `selectedOptionNumber`, `enumeratedOptionCount`, `isOptionSelection`. A selection counts as a reference only when the nearest assistant message in the bounded, complete context enumerates at least two numbered options (`(1)`… or `1.`/`1)` at line start), the request is at most 8 words, and the number or ordinal is in range. The reference then uses the existing Story 0017 D2/D3 resolution: the prior user task's intent, inheritable risk and scope, and the Story 0020 referent level floor.
- `tests/core/option-selection.test.ts` (new, 6 tests): selections resolve in FR and EN; numeric selections stay uncertain without context or without an enumerated proposal; out-of-range and content-only choices stay uncertain; option mentions inside sentences are not selections; inherited risk; classifier and projection agree.

**Deviations from the approved text (to be reviewed by the owner):**
1. No new signal code. The reference uses the existing `CONTEXT_REFERENCE` and `CONTEXT_RESOLVED` signals instead of a new `OPTION_SELECTION` code, to avoid changing the signal vocabulary.
2. Lettered enumerations (`a)`, `b)`) are not recognised; only numbered options count, matching the numeric and ordinal selection forms.
3. "I would take option N" was added to the approved verb forms, because "I'd take …" trips the existing language gate (`UNSUPPORTED_LANGUAGE`) before any selection rule runs. The language gate itself was not changed.

**Validation (evidence):**
- Full suite: 317 pass, 0 fail (baseline 311 before the change; +6 new tests).
- `npm run typecheck`: exit 0.
- Regression corpora (V1.2 reference and Story 0012, 220 records, request-only): classification snapshot before and after is identical. This is expected: the rule needs a prior assistant message, so request-only corpora cannot be changed by it. Held-out partitions were not used.
- Story 0028 Measurement A (20 unrelated follow-ups after a risky prior task): unchanged, 0 risks inherited.
- Story 0028 Measurement B, original fixture (prior user question "How should I speed up the report export?"): still 0 of 20 assessed. **Finding:** the rule resolves the selection, but the nearest prior user question has unknown intent, so the existing resolution returns `CONTEXT_REQUIRED`. The effect therefore depends on the prior question being resolvable.
- Story 0028 Measurement B with a resolvable prior question ("Design a faster report export for large tenants that keeps data consistent under concurrent writes."): 10 of 10 selections assessed as ADVANCED with inherited `concurrency` risk. Out-of-range and content-only cases stay uncertain (tests AC3).

**Not validated:** Desktop runtime (classifier-only change, not needed for this rule); `npm run qualify:claude`; OpenCode runtime; release. No routing change is claimed beyond the shared classifier's assessment output. The level change for selection turns on OpenCode AUTO, OpenAI ADVISOR, Claude effort-only and Claude profile routing still needs the Gate 2 owner review (D3).

**Open decision for the owner:**
- **G1.** Whether to extend resolution to an unresolved prior question (for example, a prior "speed up X" question with unknown intent). This was not in the approved stage 1 and is not implemented. Recommendation: keep it out of this Story and decide it separately.

**Not committed.** Commit, push and merge need a separate explicit authorization.

## 12. Effort-only gap resolved before commit (owner decision, 2026-12-10)

The owner's noted gap ("effort-only routing is qualified on Opus only", Section 7a of [Story 0028](0028-continuity-approval-evaluation.md)) was resolved by option 1: extend effort-only to native Sonnet 5.5 and Haiku 5.5.

- `src/core/anthropic-effort-policy.ts`: `ANTHROPIC_EFFORT_ONLY_MODELS` (Opus, Sonnet, Haiku 5.5); `decideAnthropicEffort` accepts these models.
- `src/core/anthropic-profile-policy.ts`: the effort-only gate uses the same set. `EFFORT_ONLY_UNQUALIFIED` is now unreachable for catalog models, since the catalog contains only the three 5.5 models; it is kept as a defensive reason.
- `src/adapters/claude-desktop/mode-commands.ts`: copy updated to "Opus, Sonnet and Haiku 5.5".
- Tests updated for the new set, with negative controls for a non-catalog model (`NATIVE_MODEL_UNSUPPORTED`) and a non-qualified identifier.
- `scripts/claude-desktop/qualify.mjs`: two new scenarios (native Sonnet 5.5 and native Haiku 5.5, effort-only with the target switch blocked). Each parses the status line and asserts every serialized request has that model and effort.
- Evidence: `npm run qualify:claude` PASSED on Claude Code 2.1.335 with the local fake API (report at `dist/claude-desktop-qualification/report.json`). The full suite passes (317/317), typecheck and build pass, and the regression corpora snapshot is unchanged.
- Documentation: the 5.5 family effort levels (low to max) are documented in the Claude Code model configuration; this is the basis for the extension. Provider acceptance was not tested (no paid inference).
- Not done: no release, no installation of a new plugin version, no commit. The Desktop plugin still needs a version bump and release before users receive this change.
