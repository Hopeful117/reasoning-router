# Story 0030 — Context reference defects (Gate 1 proposal)

**Status:** GATE 1 APPROVED for D1 and D2 (2026-12-10). GATE 2 AUTHORIZED and IMPLEMENTED (2026-12-10, Section 11). MERGED to `main` 2026-12-10 via PR #63 (merge commit `8224f4e`). RELEASED in Claude Desktop plugin 0.6.4 (2026-12-10, tag `claude-desktop-v0.6.4` on `3729c9d`). Owner acceptance is not recorded. Later sections that say "uncommitted" or "not committed" describe the state when they were written and are kept as history. D3 and D4 not approved.
**Numbering:** the brief was titled "Story 0028 — Context-Aware Routing Improvements". Story 0028 already exists (continuity evaluation, merged in PR #60), so this proposal is numbered 0030. Owner to confirm.
**Reference revision:** `origin/main` `782b4bc` (PR #62; Claude Desktop plugin 0.6.3 release record).
**Related:** [Story 0017](0017-context-aware-assessment.md) (D2 approvals, D3 references), [Story 0019](0019-reasoning-demand-quality.md) (D4 reasoning demand), [Story 0020](0020-level-projection-corrections.md) (L5/D5 referent floor), [Story 0027](0027-task-lifecycle-awareness.md) (Section 5), [Story 0028](0028-continuity-approval-evaluation.md), [Story 0029](0029-option-selection-continuation.md), [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md).

## 1. Verified current behaviour (source, `782b4bc`)

- **`APPROVAL_ONLY`** (`src/core/classification.ts`): matches only whole-request approvals such as "ok", "yes", "go ahead", "proceed", "do it", "vas-y", "oui, fais-le", optionally with "please" or "now". It does not match a request that names a proposed object ("Proceed with the proposed correction").
- **`INTENT_CONTINUE`** (intent table): "continue", "do the same", "next step", "carry on", "poursuis", "fais pareil", "etape suivante", and similar. Neither "proposed correction" nor "cette approche" matches.
- **Reference detection** (`hasReference`): `current.intent === "continue"`, or an unknown intent with a pronoun or `ANAPHOR`, or a Story 0029 option selection.
- **Referent resolution**: the nearest prior user message must have a known intent; otherwise `CONTEXT_REQUIRED` (uncertain).
- **Inheritance** (`INHERITABLE_SIGNAL`): prior risks, `SCOPE_MULTISTEP`, `SCOPE_MULTICOMPONENT`, `CONSTRAINT_INTERACTION`, `DEPENDENCY_CHAIN`, `TRADEOFF_REQUIRED`. Applied only when the reference resolves.
- **Referent floor** (Story 0020 L5/D5): applied only when the reference resolves.
- **Story 0017 D3 floor**: applied only when the request has an explicit operation and a `TRAILING_REFERENCE` or `ANAPHOR` marker, and the floor raises the level.
- **Partial and compacted context**: `incomplete` makes a reference uncertain (`CONTEXT_INCOMPLETE`). A partial window never resolves a reference.
- **Reasoning demand** is inherited through the referent's own analysis only on a resolved reference (Story 0019 D4).

## 2. Evaluation A — inheritance (L5)

Synthetic prior task, then an unrelated or narrowing follow-up. Each row was run with and without context.

| Case | Prior task | Follow-up | Result with context | Expected | Verdict |
|---|---|---|---|---|---|
| A1 | Security audit of token handling | Translate the README introduction | SIMPLE transform, none inherited, recommend Sonnet/low | No inheritance | Correct |
| A1fr | same, French | Traduis l'introduction du README en anglais | same | No inheritance | Correct |
| A2 | Tenant isolation, approved plan | Rename a variable in utils.ts | STANDARD implement, none inherited | No inheritance | Correct |
| A2fr | same, French | Renomme la variable | same | No inheritance | Correct |
| A3 | Race condition in the ledger | What is a mutex? | SIMPLE fact, none inherited | No inheritance | Correct (EN) |
| A3fr | same, French | Qu'est-ce qu'un mutex ? | uncertain `INSUFFICIENT_EVIDENCE`, with and without context | Fact, no inheritance | **Not a context defect** (see Section 6) |
| A4 | Migrate 40 services, ledger included | Only the ledger service, please. | uncertain `INSUFFICIENT_EVIDENCE` → abstain | Narrowed scope, referent-level floor plausible | Missing inheritance, see D3 |
| A5 | same | Continue with the rest of the migration. | COMPLEX implement, moderate, multicomponent → recommend | Inherit scope | Correct |

**Result:** no incorrect inheritance reproduced in 8 contrast cases (FR and EN). L5 as stated in Story 0027 is **not reproduced**. Story 0028 Measurement A (20 cases) agrees.

## 3. Evaluation B — approval recognition

| Case | Prior proposal | Follow-up | Actual | Recommendation (actual) | Expected | Verdict |
|---|---|---|---|---|---|---|
| B1 | Two numbered solutions | Apply the second solution. | uncertain | abstain | Story 0029 selection | Pre-existing: Story 0029 rule covers the list form; verb "Apply" not in its verb list (see D4) |
| B2 | "I propose to correct the off-by-one" (referent COMPLEX debug, high) | Proceed with the proposed correction. | uncertain `INSUFFICIENT_EVIDENCE` | **abstain** | Inherit referent: COMPLEX, Sonnet/high | **Defect D1** |
| B2fr | same, French | Applique la correction proposée. | uncertain | abstain | Inherit referent | **Defect D1** |
| B3 | "Design a faster export…" (referent ADVANCED, concurrency) | On part sur cette approche. | uncertain | abstain | Inherit ADVANCED + concurrency | **Defect D1** |
| B3b | same | Proceed with the proposed approach. | uncertain | abstain | Inherit ADVANCED + concurrency | **Defect D1** |
| B3c | same | Go with that approach. | ADVANCED design, concurrency | recommend | Inherit | Correct |
| B4 | "I propose to correct…" | Apply the proposed fix. | STANDARD implement, moderate, none inherited | Sonnet/**medium** | Inherit referent: COMPLEX debug, high → Sonnet/**high** | **Defect D2** |
| B5 | same | Go ahead with that. | COMPLEX debug, high | Sonnet/high | Inherit | Correct |
| B6 | prior approach | Thanks, that makes sense. | TRIVIAL acknowledgement | recommend | Acknowledgement | Correct |
| B7 | prior approach | Write a haiku about autumn rain. | uncertain `UNSUPPORTED_LANGUAGE` | abstain | Unrelated request, no inheritance | Correct as no-inheritance, but the language gate misfires (see Section 6) |
| B8 | none | Proceed with the proposed correction. | uncertain `INSUFFICIENT_EVIDENCE` | abstain | Abstain (no antecedent) | Correct |
| B9 | partial window | Proceed with the proposed correction. | uncertain | abstain | Abstain under partial context | Correct |
| B10 | two solutions | Apply the second solution but keep the buffer and add a 5-second timeout. | STANDARD implement, moderate | Sonnet/medium | Explicit modification: no blind inheritance | Correct (no inheritance; referent not applied) |
| B11 | prior "How should I speed up…?" (unknown intent) | Prends la deuxième option. | uncertain `CONTEXT_REQUIRED` | abstain | Known limit G1 of Story 0029 | Not new (Story 0029 G1) |

## 4. Confirmed defects and non-defects

**Confirmed, material to routing**

- **D1 — approval phrasing that names the proposed action is not recognized.** "Proceed with the proposed correction", "Applique la correction proposée", "On part sur cette approche", "Proceed with the proposed approach" → `uncertain`, so AUTO abstains and the native profile is preserved. With a resolvable referent, the expected result is the referent's profile. Reproduced on B2, B2fr, B3, B3b. "Go with that approach" and "Go ahead with that" are recognized.
  - Material: the referent is COMPLEX/high (Sonnet/high) or ADVANCED with concurrency. Abstention loses the escalation in both cases.
- **D2 — an explicit operation that refers to the proposal does not floor the referent's demand.** "Apply the proposed fix" → STANDARD/moderate → Sonnet/**medium**. The referent is COMPLEX/high → Sonnet/**high**. The explicit operation ("apply", implement) wins and the Story 0017 D3 floor does not trigger, because the phrase has no `TRAILING_REFERENCE` or `ANAPHOR` marker.
  - Material: effort medium instead of high on the same model. Under-escalation on a follow-up to a high-demand proposal.

**Not reproduced (no change recommended)**

- **L5 — incorrect inheritance.** No unrelated follow-up inherited risk or scope in 8 FR/EN contrast cases. Story 0028 Measurement A agrees (20 of 20).
- **Acknowledgements, no-antecedent, partial-context and explicit-modification handling** behave conservatively as specified.

**Confirmed, lower priority (conservative abstention)**

- **D3 — narrowing is not recognized as a reference.** "Only the ledger service, please." → abstain. Abstention is conservative (no wrong escalation), but a narrowed follow-up to a high-demand task loses its referent's floor. Materiality: abstain preserves the native profile instead of Sonnet/medium of the referent.
- **D4 — Story 0029 verb list does not include "Apply"/"Applique"/"Proceed".** "Apply the second solution." stays uncertain even when the list resolves. This is the selection form of D1; it is a narrow extension of Story 0029, not a new rule.

**Not context defects (out of scope, recorded for separate review)**

- FR question "Qu'est-ce qu'un mutex ?" is `uncertain` without any context (`INSUFFICIENT_EVIDENCE`). Fact recognition for this French form is missing.
- "Write a haiku about autumn rain." returns `UNSUPPORTED_LANGUAGE` in English. The language gate misfires on this sentence; this is unrelated to context.

## 5. Minimal correction proposal (for owner decision; no implementation in this Story)

Only the confirmed defects D1 and D2 are proposed for correction. D3 and D4 are optional.

- **D1 (approval recognition):** extend the continuation path, not the lexicon of intents. Accept a whole-request approval verb (proceed, apply, go ahead, go with, on part sur, applique, vas-y, prends) followed by a proposal reference (the/this/that/cette/la + proposed/suggested/recommended/proposé/suggérée + a noun from a bounded list: correction, fix, approach, solution, approche, option, plan). Such a request resolves only when the nearest assistant message contains a proposal (an enumerated option list, or an explicit "I propose/suggest/je propose" sentence). Otherwise it stays uncertain.
- **D2 (referent floor on explicit operations):** when the explicit operation refers to the proposal (same reference rule as D1), apply the Story 0017 D3 floor from the referent. This only raises the level and never lowers it, as in the existing D3 rule.
- **D3 (optional):** narrowing requests ("only", "just", "seulement", "uniquement") that refer to the prior task are references; their floor is the referent floor without the scope inheritance beyond the narrowed item. Not required for this correction.
- **D4 (optional):** add "apply", "applique", "proceed" to the Story 0029 verb list, on the same whole-request condition.

No new assessment dimension, no new lexical layer for intents, no persistent state, no provider policy change, no adapter change. Projection equivalence stays because `classify()` and `assessTask()` share one analysis.

## 6. Safety invariants (must hold for any correction)

- Bounded context limits (4 prior messages, 2 KB each, 8 KB total) unchanged.
- Partial and unavailable context stay uncertain for references.
- Necessary inheritance of risk and scope is not weakened.
- Conservative abstention when the referent is absent or ambiguous.
- MANUAL no-write, ADVISOR recommendation-only, AUTO opt-in, model-switch guards, turn-pinned profiles: unchanged.
- Anthropic and OpenAI policy mappings: unchanged in this Story. A changed recommendation must be listed and justified before Gate 2.

## 7. Routing implications (summary)

| Case | Current recommendation | Expected | Material |
|---|---|---|---|
| D1 proceed/apply the proposed correction (referent COMPLEX/high) | abstain (native preserved) | Sonnet/high | Yes |
| D1 on part sur cette approche (referent ADVANCED, concurrency) | abstain | Sonnet/high or higher per referent | Yes |
| D2 apply the proposed fix (referent COMPLEX/high) | Sonnet/medium | Sonnet/high | Yes (effort) |
| D3 only the ledger service (referent Sonnet/medium) | abstain | Sonnet/medium | Low (conservative) |

Provider policy is not changed. The recommendation changes above come from the shared assessment only, through the existing Anthropic policy.

## 8. Focused acceptance criteria (if D1 and D2 are approved)

1. The four D1 phrasings resolve when the nearest assistant message contains a proposal, in FR and EN; without a proposal they stay uncertain (B8 behaviour).
2. D2: "Apply the proposed fix" over a COMPLEX/high referent yields at least the referent's effort; no case lowers a level.
3. All Section 2 cases keep their current results (no regression of L5 behaviour).
4. Partial and unavailable context: unchanged (B9 remains uncertain).
5. `classify()` and `assessTask()` project the same level for every new case.
6. Existing `tests/core/context-assessment.test.ts`, `tests/core/option-selection.test.ts`, classification invariants and the Story 0012 and V1.2 regression corpora pass; any changed corpus result is reported and justified.
7. `npm run typecheck`, `npm test`, `npm run build`; `npm run qualify:claude` only if the Claude adapter path changes (not expected for a shared-core change).

## 9. Owner decisions required before Gate 2

- **G-1 (confirmed).** Numbering: this Story is 0030, because Story 0028 is taken.
- **G-2 (approved).** D1 (approval recognition for proposal references), in the minimal form of Section 5.
- **G-3 (approved).** D2 (referent floor for explicit operations on the proposal). The owner accepts the resulting Anthropic recommendation changes (effort medium → high on the example).
- **G-4.** Decide whether D3 and D4 are in scope (recommended: no; they are low-materiality or extensions of Story 0029).
- **G-5.** Record the non-context findings (French fact question; English haiku sentence triggering the language gate) as a separate item.

## 10. Limitations

- Static reading of the current source and a synthetic probe with 27 cases, all hand-written and not owner-annotated. Not a regression benchmark result.
- The probe ran on the deterministic engine only; no runtime Desktop behaviour observed. Context availability on Claude Desktop is the bounded `$.session.messages()` window; OpenCode also supplies bounded prior conversation layers (`priorConversation` in `src/adapters/opencode/reasoning-override.ts`), so D1 and D2 affect both platforms through the shared classifier. The effect on OpenCode has not been measured here; it needs its own evaluation before Gate 2 (Story 0027 Section 6 described OpenCode context as current-message-only, which this check does not confirm).
- No held-out data was used.


## 11. Gate 2 record (2026-12-10, owner-authorized "lance le Gate 2 de la Story 0030")

**Implemented (uncommitted), shared classifier only:** `src/core/classification.ts`
- `isProposalReference`: a request of at most 10 words that names a proposal noun (correction, fix, approach, solution, approche, plan, option, change, modification, patch, version, proposition, idée) with a proposal adjective (proposed, suggested, recommended, proposé(e), suggéré(e), recommandé(e)) or a deictic determiner after an approval verb (proceed with, apply, go with, on part sur, applique, vas-y avec, prends). The nearest assistant message must propose something (proposal wording or at least two enumerated options).
- It joins the Story 0029 option-selection reference (`optionReference`), so the existing resolved path applies: the prior request's intent, inheritable risk and scope, and the Story 0020 referent level floor, with the explicit operation kept (D2).

**Tests:** `tests/core/proposal-reference.test.ts` (6 tests): approvals resolve in FR and EN with inherited concurrency; an explicit operation takes the referent's COMPLEX floor; no proposal in context stays uncertain; partial context stays uncertain; long requests and unrelated follow-ups do not inherit; classifier and projection agree.

**Validation (evidence):**
- Full suite: 323 pass, 0 fail (317 before, +6).
- `npm run typecheck`: exit 0. `npm run build`: exit 0.
- `npm run qualify:claude`: PASSED on Claude Code 2.1.335, local fake API.
- Regression corpora (220 request-only records): identical before and after, as expected.
- Story 0028 Measurement A: 20 of 20 assessed with no inherited risk (unchanged). Measurement B (original unresolvable fixture): unchanged, 0 of 20 assessed (the Story 0029 G1 limit).
- Story 0030 probe (27 cases): D1 phrasings now resolve (B2, B2fr, B4 and the design referent with concurrency, inherited ADVANCED). D2 "Apply the proposed fix." now resolves to COMPLEX/high (was STANDARD/moderate). Negative controls unchanged: no proposal in context, partial context, long request, unrelated rename.

**Routing effect (shared assessment, Anthropic policy unchanged):**
- "Proceed with the proposed correction" / "Applique la correction proposée" / "On part sur cette approche" / "Proceed with the proposed approach": previously abstain (native profile preserved); now recommended from the referent (ADVANCED with concurrency for the design referent).
- "Apply the proposed fix": previously Sonnet/medium; now Sonnet/high from the COMPLEX/high referent.
- These are material changes for AUTO on both platforms through the shared classifier. OpenCode also receives prior conversation (`priorConversation`); its effect is not measured here and needs its own review before any release decision.

**Not validated:** Claude Desktop runtime behaviour for these phrasings; provider acceptance; OpenCode runtime; the French fact question and the English haiku language-gate finding (out of scope).

**Not committed.** Commit, push and merge need a separate explicit authorization.
