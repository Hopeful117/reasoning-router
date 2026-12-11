# Story 0037 — Conversation context reliability (Claude Desktop)

**Status:** **ACCEPTED by the owner** within its documented implementation and validation scope, including the defaults applied (§16.1). Gate 1 approved with `R = 12` (§12 item 2). Gate 2 implemented, committed (`858553c`), and merged in PR #74 (merge commit `6446199fa999ac66e29c51f7cf54634da6511027`). Limitations preserved: live effect of context correction is unmeasured; native `uuid` availability is unverified; the complete native negative control was not repeated.
**Earlier status (history):** "Acceptance by the owner is pending; the defaults applied (§16.1) are not yet accepted." Validation was inference-free (unit tests and the fake-API qualification). Live effect is unmeasured. (Earlier text in this file, "not committed", was accurate before the commit and is kept as history.)
**Base:** `origin/main` at `cb46426593d39df7b18b829e64cb5b5736485696` (PR #73 merged Story 0036).
**Owner decisions:** see §12. Gate 2 (implementation) requires explicit owner approval.

## 1. Objective

Prevent non-conversational native rows from displacing useful conversation context in the Claude Desktop `turn.start` read. This is a reliability correction of the existing bounded conversation layer (Story 0017, ADR 0002). It is not a new semantic architecture.

## 2. Verified state (repository, at base)

- `src/adapters/claude-desktop/session-context.ts`: `SESSION_MESSAGES_READ = 6`; `MAX_PRIOR_ENTRIES = 4`; the adapter keeps the last 5 entries (4 plus one signal entry). Command rows (`COMMAND_ROW`) and empty assistant text without tool activity map to no entries. Tool activity maps to one empty `tool` entry per row.
- `src/adapters/claude-desktop/register.ts` (`readConversation`): one `$.session.messages({ last: SESSION_MESSAGES_READ })` read per correlated AUTO or ADVISOR turn.
- `src/core/classification.ts`: `MAX_CONTEXT_MESSAGES = 4`, `MAX_MESSAGE_UNITS = 4096`, `MAX_MESSAGE_BYTES = 2 KB`, `MAX_CONTEXT_BYTES = 8 KB`. The core takes the last 4 entries, checks bounds, and sets `CONTEXT_WINDOW_INCOMPLETE` for an oversized or invalid entry in the window, or when older history exists and no user entry is in the final 4 (referent rule).
- Shared path: `turn-correlation.ts` builds one `ConversationLayers` value. The deterministic `classify` input and the semantic prompt (`semantic-shadow.ts`, `buildSemanticPrompt`) both take `layers.conversation.value`. Verified by reading `turn-correlation.ts` lines 342–356. No Claude-specific normalization is in the core.
- Tests: `tests/claude-desktop-context.test.ts` (mapping, command rows, tool flags, bad shapes, partial windows, transcript history, MANUAL, failed read, compaction and resume).
- Fake API: `scripts/claude-desktop/fake-messages-api.mjs`, driven by `scripts/claude-desktop/qualify.mjs` (`npm run qualify:claude`). The fake emits plain text replies without thinking blocks (Story 0036 report §12.2).

## 3. Evidence

Directly observed (Story 0036, diagnostic, one case, shape-only):

- The live C1 read returned six rows: `[assistant, user, assistant (empty text), assistant, user (command), current prompt]`.
- The status reported one mapped user entry and two mapped assistant entries. The first prior user turn ("Migrate …") lay outside the read.

Inferred (offline replay of recorded transcripts, Story 0036 §13.3): host row granularity (one row per assistant content block; command-name rows returned; caveat rows not returned). The replay reproduced all eight observations (four live, four fake). The host row list is not directly observed.

Reproduction run for this Gate 1 (inference-free, in `/tmp`, not committed): the current `conversationFromSession` was run on synthetic rows matching the observed C1 shape.

- Six-row read (current): `provided`, three entries (`Reply to Migrate`, `Plan …`, `Reply to Plan`). The Migrate user turn is lost although the entry budget allows four.
- Seven-row read of the same history: `provided`, four entries (Migrate user, Reply, Plan user, Reply). The loss is removed at seven rows.

The defect is therefore not in the bounds or in the availability label. It is that the native read is too small for the number of non-conversational rows, so fewer useful entries reach the core than the budget allows. `provided` remains correct under D4 (older history outside the window is not incompleteness).

## 4. Problem statement

1. A single read of 6 rows is consumed by command-name rows and assistant rows that carry no text (thinking-only blocks), so fewer than four useful prior entries can be present.
2. Native rows are not turns: one assistant message can be several rows, and a command adds rows. The read size cannot be derived from the number of turns.
3. Consequence: follow-ups such as "ok, do it" can receive less of the task they continue. The deterministic and semantic paths both see the reduced window, so the defect is shared.

## 5. Proposed normalization and selection algorithm

Input: `rows` from one `$.session.messages({ last: R })` read, chronological, with `R` set per §6.

1. **Current prompt.** The last row must be a user row whose text equals the correlated `turn.start` text. Otherwise the result is `unavailable` (unchanged).
2. **Classify each prior row** (in order, no content is kept beyond the text needed):
   - user row, text empty: skip.
   - user row, text matches `COMMAND_ROW` (`<command-name>`, `<command-message>`, `<local-command-…>`): skip.
   - user row, text matches the local-command caveat prefix (defensive; see §11): skip.
   - user row with tool results and no text: one `tool` entry.
   - user row, non-empty text: one `user` entry.
   - assistant row, non-empty text: one `assistant` entry.
   - assistant row, empty text with tool uses: one `tool` entry.
   - assistant row, empty text without tool uses (thinking-only or empty block): skip.
   - unknown shape (not `{ role, text: string }`): the whole read is `unavailable` (unchanged).
3. **Tool markers.** A run of consecutive `tool` entries collapses to one entry. Tool content is never read (D5).
4. **Message identity.** Rows are merged only when both carry the same non-empty `uuid`. If `uuid` is absent or unreliable, no merge is made and each text row is its own entry. This never invents identity.
5. **Selection.** Take the last `MAX_PRIOR_ENTRIES + 1 = 5` entries, in chronological order. The core then keeps the last 4 and applies the existing byte and length bounds.
6. **Availability.** Unchanged: `provided` only when this process observed `session.start` and no compaction; otherwise `partial` (`compacted` or `unknown`). The referent rule in the core still sets `CONTEXT_WINDOW_INCOMPLETE` when the nearest prior user entry is outside a window that dropped older history. A larger read reduces how often this happens; it never hides it.

Design point: selection by content happens before the bounds check. An oversized old row that falls outside the last 5 entries therefore does not make the window incomplete. An oversized row inside the selection still does.

## 6. Read size and bounds

Existing bounds (unchanged): 4 consulted entries; 2 KB per message; 8 KB total; one signal entry in the adapter.

Read size options, evaluated against the observed shape (rule-based, inferred row granularity):

| Raw read `R` | C1 observed shape | Command or thinking rows it tolerates in addition | Notes |
|---|---|---|---|
| 6 (current) | Migrate turn lost (3 entries) | 0 | Reproduced defect |
| 7 | Migrate turn restored (4 entries) | 0 | Minimum for this shape only |
| 8 | Restored | 1 | Thin headroom |
| 10 | Restored | 3 | |
| **12 (proposed)** | Restored | 5 | Twice the current read; still one bounded call |

Recommendation: `R = 12`. It is the smallest value with headroom for the reproduced failure shapes (command runs and thinking-only blocks) and it stays a single bounded read. Cost: twelve short rows per eligible turn instead of six, with the same entry and byte bounds. No second read is added. The read size is a single constant, so the owner can choose another value without changing the algorithm.

Not changed: the semantic prompt budget (the prompt stays bounded by the same 4 entries and 8 KB), the `MAX_CONTEXT_MESSAGES` value, and the byte limits.

## 7. Shared architecture

- Normalization stays inside the Claude adapter (`session-context.ts`). The core receives the same `ConversationLayers` value as today.
- No new service, persistence, framework or dependency.
- The OpenCode adapter is not changed; no equivalent defect is evidenced for it.
- ADR 0002 is preserved: adapters supply context only from supported native contracts, never fabricate it, and context is volatile and never persisted or logged.
- Deterministic (`classify`) and semantic (`buildSemanticPrompt`) consumers already share one value; a test will assert identity of the arrays passed to both.

## 8. Acceptance criteria

- AC1. With the six-row synthetic C1 shape, the current implementation loses the first prior user turn (reproduced); the new implementation with `R = 12` keeps it.
- AC2. Command-name rows, caveat-prefix rows, empty user rows, and thinking-only assistant rows do not consume entries.
- AC3. Consecutive tool markers collapse to one entry; tool text is never read.
- AC4. Multiple assistant text rows without `uuid` remain separate entries; rows sharing a non-empty `uuid` merge.
- AC5. An oversized row outside the last 5 entries does not set `CONTEXT_WINDOW_INCOMPLETE`; an oversized row inside the selection does.
- AC6. A trailing row that does not match the current prompt, a `{ deny }` result, or a bad shape returns `unavailable` (unchanged).
- AC7. A duplicate prompt text earlier in the read does not change which row is the current prompt (the last row is authoritative).
- AC8. MANUAL never reads the transcript; AUTO and ADVISOR read once per eligible turn (unchanged).
- AC9. Session isolation: a `session.start` resets the counters, and resume and compaction stay sticky (unchanged, re-tested with the wider read).
- AC10. Deterministic and semantic consumers receive the same normalized array (asserted by identity).
- AC11. Fake API emits thinking and text content blocks and command rows; the negative control (previous read size) fails the context qualification, and the new one passes.
- AC12. No change to routing, lifecycle, permission or governance behaviour.

## 9. Qualification plan (no real provider inference)

1. Unit tests in `tests/claude-desktop-context.test.ts`: synthetic fixtures for AC1–AC10. Each fixture is written from the inferred row rules and labelled as such.
2. Negative control: run AC1 and AC11 against the previous `SESSION_MESSAGES_READ = 6` and confirm they fail.
3. Fake API (`scripts/claude-desktop/fake-messages-api.mjs`): add thinking-only and text blocks, and command rows in the history. Only the fake; no paid inference. Run `npm run qualify:claude` with the isolated configuration and the dummy key, as AGENTS.md requires.
4. `npm run typecheck`, `npm test`, `npm run build`.
5. Report what was validated by mock, fake, and static inspection. Desktop runtime behaviour and the live row granularity remain unverified.

## 10. Non-goals

- Semantic risk admission changes; semantic resolution of deterministic abstentions.
- HYBRID activation; routing policy recalibration; prompt tuning.
- Real provider inference or any new live evaluation.
- OpenCode runtime changes; new model selection; native panel redesign.
- New dependency or infrastructure.
- Live budget accounting mechanism (a separate proposal, §12 item 8).

## 11. Remaining limitations

- The host row list (caveat rows, command rows, one row per content block) is inferred from one live case and offline replay. The caveat-prefix filter is defensive: the diagnostic shows caveat rows are not returned, so it may change nothing on the current host.
- `uuid` availability on `SessionMessage` is declared optional and unverified; AC4 may only be testable with a synthetic `uuid`.
- The wider read (12 rows) is untested on the live host. Its effect on resume detection (`TranscriptHistory.state`, which compares prompt rows with turns seen) must be covered by AC9.
- No live check is part of this Story; the live effect of the fix is unmeasured.

## 12. Owner decisions required before Gate 2

1. Approve Story 0037 scope and acceptance criteria AC1–AC12 (or amend them).
2. Choose the read size: `R = 12` (recommended) or 7, 8, or 10 (§6).
3. Approve or drop the defensive caveat-prefix filter (§5 step 2, §11).
4. Approve the tool-marker collapse (§5 step 3).
5. Confirm that `$.session.messages` `uuid` identity may be used only when present (§5 step 4).
6. Decide whether a docs-only correction of Story 0017 §4.4 is wanted (§13).
7. Decide how the live budget mechanism (pre-dispatch accounting, connector isolation) is scoped: a separate Story, or a minimal harness change needed for inference-free qualification only.
8. Decide whether the unexplained fourth primary request of the diagnostic stays open or is checked against the forwarder log (inference-free).

## 13. Documentation inconsistencies found (not silently changed)

- **Story 0036 risk counts.** Corrected in the Story 0037 branch in `docs/stories/0036-evaluation-report.md` (§1, §6, §11): incorrect risk additions in v2 are **5/13**, matching §5 and `scores.json`. The earlier "8 of 13" was the number with no addition.
- **Story 0017 §4.4 read size.** The Story says `$.session.messages({ last: 5 })` and "keep the last 4 entries". The code reads `last: 6` and keeps 5 entries (4 plus one signal entry). `architecture.md` and Story 0031 use 6. This Story does not edit Story 0017's text; the owner decides whether a docs-only correction is wanted (§12 item 6).

## 14. Story 0035 and 0036 closure recommendations (not recorded; owner decision)

- **Story 0035 (semantic SHADOW prototype):** accept within its qualified prototype scope, as merged in PR #72. The SHADOW path is qualified only for its fake-API and headless scope.
- **Story 0036 (live evaluation):** accept as a completed exploratory live evaluation, with the limitations in the report (post-hoc labels, 20 synthetic cases, small denominators, budget incidents, one unexplained primary request).
- **Unchanged verdict:** NO-GO for effective hybrid routing integration. CONDITIONAL GO for further semantic development, limited to the items in Story 0036 §11.
- These are recorded only after explicit owner approval.

## 15. Budget incidents carried forward (not reduced)

- Primary requests: 39 against an original approval of 30.
- Auxiliary calls: 21 against an original approval of 20, including the diagnostic.
- One primary request in the diagnostic is unexplained (Story 0036 §13.1).

## 16. Owner approval and implementation record (Gate 2, local, uncommitted)

### 16.1 Decisions

- **Approved by the owner:** `R = 12` (§12 item 2).
- **Not answered; defaults applied (recommended options in §12):**
  - item 3, caveat-prefix filter: **included**, defensive, may change nothing on the current host;
  - item 4, tool-marker collapse: **included**;
  - item 5, `uuid` merge: **only when a non-empty `uuid` is present**;
  - item 6, Story 0017 text: **not edited**; a docs-only correction is left to the owner;
  - item 7, live budget mechanism: **out of scope** for this Story;
  - item 8, unexplained fourth primary request: **open**.

### 16.2 What changed

- `src/adapters/claude-desktop/session-context.ts`: `SESSION_MESSAGES_READ` 6 → 12; command, caveat, empty and thinking-only rows are filtered before selection; adjacent tool markers collapse; rows merge only on a shared non-empty `uuid`; the last five entries are selected before the core's bounds. The public function and the availability rules are unchanged.
- `tests/claude-desktop-context.test.ts`: one expectation updated, two adjacent tool markers now one marker (AC3).
- `tests/claude-desktop-context-window.test.ts` (new): AC1–AC7, AC9, AC10 on synthetic fixtures. AC8 remains covered by the existing MANUAL and AUTO test. AC5 checks the selection, not the core flag.
- `scripts/claude-desktop/fake-messages-api.mjs`: text replies now include a thinking block before the text, in streaming and JSON forms (AC11, fake part).
- `docs/architecture.md`: the read size in the Claude Desktop note is now 12.

### 16.3 Validation

- `npm run typecheck`: passed.
- `npm test`: 361 of 361 passed (includes the 10 new context-window tests).
- `npm run qualify:claude` (fake API, headless Claude Code 2.1.335, dummy key, no paid inference): QUALIFICATION PASSED, including the Story 0017 approval follow-up and compaction cases, now with thinking blocks in the fake replies.

### 16.4 Not validated (stated, not claimed)

- **The live negative control (AC11) was not run.** The unit negative control (AC1) shows that six rows lose the Migrate turn. Its shape is synthetic and follows the inferred row rules. The qualification with `R = 6` was not repeated, so the claim that qualification detects the old window is not evidenced.
- **Command rows in the fake history**: the fake cannot emit them. They come from the host's slash-command rows, which the existing qualification exercises through `/reasoning-router`. This is not a direct fixture.
- **Live effect is unmeasured.** No live run was made, as the brief required. Desktop runtime rendering and the live row granularity remain unverified.
- **`uuid` presence** on the native contract is unverified. The merge path is tested only with synthetic `uuid` values.
- **Deterministic and semantic identity** is by construction in `turn-correlation.ts` (lines 342–356). The test in AC10 checks the semantic prompt, not the identity of the two arrays.

### 16.5 Remaining budget and incident status (unchanged)

- Primary requests: 39 against an approved 30. Auxiliary calls: 21 against an approved 20. The unexplained fourth primary request of the diagnostic remains open.
