# Engineering Story 0017 — Context-Aware Deterministic Assessment

**Status:** GATE 1 APPROVED 2026-12-08 (decisions D1–D12 as recommended; Section 11). ACCEPTED by the owner 2026-12-09 after Gate 2 implementation and validation (Section 12). MERGED to `main` 2026-12-09 via PR #28 (merge commit `7f65f24`). RELEASED in Claude Desktop plugin 0.3.0 on 2026-12-09.
**Initiative:** Task Intelligence & Routing Quality
**Platforms:** Claude Desktop and OpenCode (shared core and both adapters)
**Reference revision:** `origin/main` `98aa3f3`. Reference classifier: Story 0015, released in Claude Desktop plugin 0.2.2. Reference contract: Story 0016 `assessTask()`, schema version 1.
**Depends on:** [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md) (accepted), [ADR 0001](../decisions/0001-claude-desktop-second-platform.md), [Story 0016](0016-task-assessment-contract.md) (merged), [Story 0006](0006-conversation-and-turn-awareness.md) (OpenCode turn correlation), [Story 0014](0014-anthropic-model-effort-routing.md) (Claude profile routing)

## 1. Objective and authorization boundary

Story 0017 is the second transition step of ADR 0002. It makes task assessment use bounded, volatile conversation context on both platforms. Follow-ups such as approvals, continuations, and references are then assessed from the task they continue, instead of from the follow-up's own words alone.

The Story has three parts:

- **Shared interpretation.** Closes demonstrated follow-up gaps in the deterministic analysis, with explicit availability rules.
- **OpenCode extraction.** Supplies the bounded prior messages already present at the `context` hook.
- **Claude Desktop extraction.** Supplies bounded prior messages from `$.session.messages()`, after runtime verification on the pinned 2.1.330 engine.

This is a **behavior change on both platforms**. Its impact on OpenCode AUTO, OpenAI ADVISOR, Claude effort-only, and Claude profile routing is stated in Section 6.

On 2026-12-08 the owner authorized preparation of this Story only. Implementation, runtime experiments, dependency changes, provider requests, commits, pushes, merges, and releases are not authorized. The Story stops at Gate 1.

## 2. Scope, non-goals, and deferred work

**In scope:**

- **Shared core.**
  - Recognition of approval and continuation follow-ups, in French and English.
  - Inheritance of the referenced task's category and of its risk and scope floors.
  - The meaning of a bounded conversation window.
  - Exclusion of tool output content.
  - A shared adapter entry point (decision D6).
- **OpenCode adapter.** Builds the conversation layer from the messages before the correlated current user message.
- **Claude Desktop adapter.** At `turn.start`, builds the conversation layer from a bounded `$.session.messages({ last })` read, with explicit compaction and resume handling.
- **Evaluation.**
  - A synthetic multi-turn invariant suite.
  - Context-bearing projection equivalence.
  - Platform extraction tests.
  - Extended `npm run qualify:claude` scenarios, if technically feasible (decision D9).
- **Documentation.** Story, roadmap, architecture, README, and changelog.

**Non-goals:**

- Provider policy changes, or migrating any policy to assessment dimensions. Policies keep consuming status, level, and confidence.
- Changing bounds (4 messages, 2 KB each, 8 KB total), or resolving references from truncated excerpts (decision D4).
- Interpreting the turn, attachment, active-task, or execution layers beyond reporting them (decision D7).
- Generic language handling (ADR 0002 decision 6), which is proposed as its own Story (decision D10).
- Changing ADR 0001 guards (exact targets, the owner allowlist, the 100,000-token context guard, never Fable or `max`), or changing MANUAL and ADVISOR semantics.
- Persisting, logging, displaying, or projecting context or prompt text over RPC; any additional classifier or inference; new dependencies.
- OpenCode runtime or server qualification, unless separately authorized. Desktop rendering and the app's own event order, which remain owner-led checks.
- A release. A Claude Desktop plugin release needs separate authorization after acceptance (decision D11).

## 3. Current state (repository evidence)

### Shared analysis

`classify()` already accepts `context: { messages, incomplete }`. With context it:

- resolves `continue` intents and pronoun references against the nearest prior user message;
- inherits that message's task category, risk, and scope signals;
- resolves artifact and prior-decision references;
- abstains with `CONTEXT_REQUIRED` or `CONTEXT_INCOMPLETE` when the referent is missing or incomplete.

A conversation longer than 4 messages, or any oversized or invalid message in the window, sets `incomplete`.

**Probe on `main`.** The prior turn is a user message "Implement tenant isolation across the billing and auth services with a rollback plan", followed by an assistant proposal.

| Follow-up | Request only | With provided context | Gap |
|---|---|---|---|
| `ok`, `yes, do it`, `continue` | `CONTEXT_REQUIRED` | ADVANCED, resolved | — |
| `do the same for the export service` | `CONTEXT_REQUIRED` | ADVANCED, resolved | — |
| `go ahead`, `vas-y`, `oui, fais-le` | `INSUFFICIENT_EVIDENCE` | `INSUFFICIENT_EVIDENCE` | Approval not recognized |
| `what about the second step?` | `INSUFFICIENT_EVIDENCE` | `INSUFFICIENT_EVIDENCE` | Reference not recognized |
| `d'accord, lance` | **TRIVIAL** | **TRIVIAL** (acknowledgement) | Approval read as a closing acknowledgement: underclassified |
| `now fix it` | STANDARD | STANDARD, context not consulted | Explicit operation plus reference ignores the referent's risk |
| `Merci` | TRIVIAL | TRIVIAL | Correct |

### Adapters

Neither adapter supplies context.

- **OpenCode** (`reasoning-override.ts`). The `context` hook receives the cumulative transcript. Story 0006 correlation resolves the current user message by ID, then `requestWithCurrentMessage()` strips the transcript to that message before `classify()`. The prior messages are present and unused.
- **Claude Desktop** (`turn-correlation.ts`). Calls `classify({ requestText })` with the digest-correlated `turn.start` text. The adapter's structural `ModApi` type does not declare `session`.

### Native contracts

- **Claude Code 2.1.330.** The installed declarations (`claude-code.d.ts`) declare `$.session.messages(args?)`:
  - it returns up to 4,096 `SessionMessage` rows `{ role: "user" | "assistant", text, toolUses, toolResults?, uuid? }`, with `last` and `after` for partial reads and `as: "api"` for the Messages API form;
  - the API form is "after the engine's normalization (the last compaction's summary in place of what it replaced …)".

  This is static declaration evidence. Runtime behavior is unverified, in particular whether the current prompt is already in the transcript at `turn.start`, and how compaction and resumed sessions appear.
- **OpenCode 2.4.2.** The `context` hook message shape and Story 0006 correlation are qualified only within Story 0006's narrow scope. Transformed (compacted) histories are unqualified.

### Provider policies

All four policies read only `status`, `level`, and `confidence` of a `ClassificationResult`.

## 4. Design

### 4.1 Responsibilities (ADR 0002 decision 8)

| Responsibility | Owner |
|---|---|
| Follow-up recognition, inheritance, window semantics, availability rules | Shared task understanding (`classification.ts`, `task-assessment.ts`) |
| Mapping a native transcript to `ContextMessage[]` with availability | Each adapter, separately; no shared adapter helper beyond the pure contract |
| Level-to-model or level-to-effort mapping | Provider policies, unchanged |

### 4.2 Shared interpretation changes

1. **Approval follow-ups (decision D2).** A bounded set of short approval phrases forms a `continue`-class request when it carries no operation of its own. Examples include `go ahead`, `proceed`, `yes, do it`, `vas-y`, `oui, fais-le`, `lance`, `d'accord, lance`, and `c'est parti`. Each is matched as a whole request after acknowledgement and discourse normalization.
   - With a resolvable prior user task, it inherits that task as today's `continue` does.
   - Without one, it abstains (`CONTEXT_REQUIRED`).

   An approval is never TRIVIAL. `Merci`, `thanks`, and `ok merci` remain closing acknowledgements.
2. **Anaphoric task references.** Phrases that point at prior steps or items form a reference, for example `the second step`, `the next one`, `the remaining items`, `l'étape suivante`, and `la suite`. They resolve or abstain under the same rules.
3. **Explicit operation plus reference (decision D3).** When the request has its own operation and a pronoun or anaphoric reference, and the referent resolves, the current operation is kept. The referent's risk and scope signals are added as floors.
   - The result is never lower than the request-only result.
   - An unresolvable referent leaves the request-only result unchanged. It does not abstain, because the operation is self-sufficient.
4. **Window semantics (decision D4).**
   - The adapter supplies at most the 4 most recent prior messages. Older history existing outside the window does **not** make the window incomplete.
   - `incomplete` means the window itself is not trustworthy: the adapter declared it `partial`, or a message in it is oversized, invalid, or over the byte budget.
   - A reference resolves only against the nearest prior user message, which must lie inside a complete window.
   - Truncated excerpts never resolve a reference.
5. **Tool activity (decision D5).** Tool calls and tool results enter the window as `role: "tool"` with empty text. They are flagged (`ARTIFACT_TOOL_OUTPUT`) and never reproduced. Artifact resolution therefore considers only user and assistant text.
6. **Shared adapter entry point (decision D6).** `task-assessment.ts` exports a function that takes a `TaskAssessmentInput` and returns both the `TaskAssessment` and the `ClassificationResult` projection from one analysis. Adapters stop constructing `ClassificationInput`. Policies keep receiving a `ClassificationResult`. `classify()` stays exported and equivalent to the projection.

### 4.3 OpenCode extraction

The adapter acts in the `context` hook, in AUTO only, after Story 0006 correlation has matched the current user message. Steps:

1. Take the messages strictly before the matched message.
2. Map each one:
   - a user or assistant message with only text parts maps to `{ role, text }`;
   - tool parts become a `role: "tool"` entry with empty text.
3. Keep the last 4 entries.
4. Set availability:
   - **`provided`:** every message before the match mapped cleanly;
   - **`unavailable`:** any message is unmappable, for example non-text, summary, or compaction parts, or unknown shapes. A history the adapter cannot characterize is not presented as partial knowledge.
   - **`partial`:** never produced by this adapter in this Story.
5. Set the turn layer: `initial` when no message precedes the match, otherwise `continuation`.

Correlation failure, an ambiguous identity, or an unmatched message keeps today's preserve path. No context is read for them.

### 4.4 Claude Desktop extraction

Extraction happens in the `turn.start` hook, only for a turn that is already eligible and correlated, in AUTO or ADVISOR. MANUAL never reads the transcript.

1. Call `$.session.messages({ last: 5 })` once.
2. Remove the trailing current prompt, but only if it is a user message whose text equals the correlated `turn.start` text. Gate 2 must verify whether it is present at `turn.start` (V2).
3. Map the remaining rows:
   - user or assistant text maps to `{ role, text }`;
   - a row with `toolUses` or `toolResults` contributes a `role: "tool"` entry with empty text;
   - a user row made only of tool results maps to `tool`.
4. Keep the last 4 entries.
5. Set availability:
   - **`provided`:** this process observed `session.start` for the session and no compaction since (V3);
   - **`partial` (`compacted` or `unknown`):** a compaction was observed, or the session was resumed or started before the mod loaded;
   - **`unavailable`:** the read threw, returned `{ deny }`, or the trailing message did not match the current prompt.
6. Set the turn layer: `initial` when no prior row exists, otherwise `continuation`.

A failed read is fail-open: the assessment continues on the request layer alone, with conversation `unavailable`. Exactly one read happens per eligible turn, and the result is held in memory for that assessment only.

### 4.5 Availability and privacy rules (unchanged from ADR 0002)

- Context is never fabricated, summarized, or reconstructed. Missing context is never treated as "none needed".
- Context is held in memory for one assessment. It is never persisted, logged, displayed, sent over the OpenCode RPC, or included in band state, probes, or diagnostics.
- Only the availability label may appear in diagnostics (decision D8).

## 5. Architecture review (ADR 0002 decision 8)

| Item | Assessment |
|---|---|
| Shared responsibilities | Follow-up recognition, inheritance floors, window and availability semantics, adapter entry point |
| Provider-specific responsibilities | None changed. Effects on policies are level consequences only (Section 6) |
| Platform-specific responsibilities | OpenCode: transcript mapping at the `context` hook. Claude: `$.session.messages()` read and mapping at `turn.start`, plus compaction and resume tracking |
| Required native capabilities | OpenCode: the cumulative transcript at `context` (present) and Story 0006 correlation. Claude: `$.session.messages()` on 2.1.330 (declared, runtime unverified), and a compaction signal (to be identified) |
| Behavior when unavailable | The conversation layer is `unavailable`, and the assessment equals request-only behavior, including the shared changes in Section 4.2 |
| Compatibility for existing users | MANUAL: unchanged. ADVISOR: recommendations may change for follow-ups. AUTO: follow-ups may route; approval phrases without context now abstain. No configuration change. Requires a Claude plugin release to reach Desktop users |

## 6. Expected impact by policy (to be measured at Gate 2)

| Change | OpenCode AUTO effort | OpenAI ADVISOR | Claude effort-only (Opus 5.5) | Claude profile |
|---|---|---|---|---|
| Approval without context: TRIVIAL or `INSUFFICIENT_EVIDENCE` → `CONTEXT_REQUIRED` | Preserve instead of a low effort | No recommendation | Abstain (native effort kept) | Abstain (no switch to Haiku 5.5) |
| Follow-up with provided context resolves to the prior task | Effort follows the inherited level | Recommendation follows the inherited level | Effort follows the inherited level | Model and effort may follow the inherited level, within the owner allowlist and the context guard |
| Operation plus reference adds risk floors | Higher effort possible, never lower | Higher recommendation possible | Higher effort possible | Higher target possible |

**Cost note (Claude profile).** More resolved follow-ups mean more model-switch turns. Story 0014 observed prompt-cache creation on switch turns. The 100,000-token context guard and the effort-only fallback remain the limiters. The cost effect is not measured by this Story.

## 7. Acceptance criteria

1. **AC1 — Follow-up interpretation.** The Section 3 gap rows behave as designed:
   - with provided context, approvals and anaphoric references resolve to the prior task;
   - without context, they abstain;
   - `d'accord, lance` is never TRIVIAL;
   - `Merci` stays TRIVIAL.
2. **AC2 — Conservative inheritance.** An invariant suite covers:
   - context never lowers a level below the request-only result;
   - unavailable and partial context never resolve a reference;
   - inheritance comes only from the nearest prior user message in a complete window;
   - tool content is never read;
   - an assistant message alone never supplies a task.
3. **AC3 — Window semantics.** Older history beyond the window does not cause `CONTEXT_INCOMPLETE`. Oversized, invalid, and declared-partial windows do.
4. **AC4 — Projection equivalence.** `assessTask()` and `classify()` remain equivalent on every equivalence input, with and without context. The adapter entry point returns the same projection.
5. **AC5 — Request-only regression.**
   - The Story 0012 benchmark guardrails pass.
   - Every per-record change on the Story 0012 corpus and the V1.2 calibration partition is listed and attributed to Section 4.2.
   - Story 0015 invariants pass.
   - The V1.2 held-out partition is not used for tuning.
6. **AC6 — OpenCode extraction.** Adapter tests cover:
   - provided, unmappable-history, initial-turn, and correlation-failure cases;
   - the 4-message window;
   - tool-part flagging;
   - fail-open on errors;
   - MANUAL reading nothing.
   Existing OpenCode unit and contract tests pass.
7. **AC7 — Claude extraction.**
   - Engine-level mod tests cover: the current-prompt match and mismatch, `{ deny }` and throw (both fail-open to `unavailable`), compaction and resume (`partial`), MANUAL (no read), and one read per turn.
   - `npm run qualify:claude` passes, including the new multi-turn scenarios under D9 with meaningful negative controls.
8. **AC8 — Privacy.** Tests assert that no context text reaches band state, probes, diagnostics, RPC projections, or summaries. Only availability labels appear (D8).
9. **AC9 — Repository checks.** `npm test`, `npm run typecheck`, `npm run build`, `npm run benchmark`, and `git diff --check` pass. There is no new dependency.
10. **AC10 — Documentation.** The Story records validation and measured impact. Architecture, roadmap, README, and changelog state the behavior change for both platforms without accuracy or benefit claims.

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

Gate 2 verification items (each a stop condition if unresolved):

- **V1 — Claude multi-turn qualification feasibility.** Establish whether headless `claude -p` against the local fake API can run a multi-turn session, for example with stream-json input, and exercise `turn.start` with a non-empty transcript. If not, Claude extraction is validated by engine-level mod tests only, and the Story reports the gap.
- **V2 — Current prompt at `turn.start`.** Observe whether `$.session.messages()` already contains the submitted prompt at `turn.start`. The mapping rule in Section 4.4 step 2 depends on it.
- **V3 — Compaction and resume signal.** Identify a supported signal (a `session.compact` hook, or the API form's summary placement) that the adapter can observe without reading summary content. If none is reliable, Claude conversation is `partial: unknown` after any `/compact` or on resumed sessions.

These verifications use only the existing fake-API harness: an isolated configuration, a dummy key, and no paid inference. Desktop rendering and the app's own event order remain owner-led checks after merge.

## 9. Risks

- **Over-resolution.** An approval may follow a different task than the user means, for example after a topic change. This is mitigated by:
  - nearest-prior-user-message inheritance only;
  - the requirement of a complete window;
  - the fact that inheritance can raise levels but never lower them.
- **Underclassification through context** is prevented by the floor rule (AC2).
- **Cost on Claude profile routing.** Context makes more turns routable, which means more model switches and cache creation. The allowlist, context guard, and owner opt-in remain. Cost is not measured.
- **Unverified Claude contract.** `$.session.messages()` is static-only evidence. V1–V3 can each stop the Claude part. The shared and OpenCode parts can proceed alone if the owner accepts a platform split at that point.
- **The OpenCode transcript shape** is qualified only within Story 0006's narrow scope. Unmappable histories map to `unavailable`.
- **Transcript reads use local memory, not inference.** Exactly one bounded read happens per eligible turn, and none in MANUAL.

## 10. Owner decisions requested at Gate 1

| ID | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | Story shape | (a) One Story: shared core plus both adapters, with V1–V3 as Claude stop conditions; (b) split into Story 0017 (shared plus OpenCode) and Story 0018 (Claude) | (a): keeps the platforms equal. A split remains possible if V1–V3 fail |
| D2 | Approval follow-ups | (a) A bounded French and English approval set forms a `continue`-class request; it abstains without context and is never TRIVIAL; (b) leave approvals unrecognized | (a): fixes a demonstrated underclassification (`d'accord, lance` → TRIVIAL) |
| D3 | Explicit operation plus reference | (a) Keep the current operation and add the resolved referent's risk and scope as floors; an unresolved referent changes nothing; (b) ignore context when an operation is present | (a) |
| D4 | Window semantics | (a) Older history outside a 4-message window is not incompleteness; truncated excerpts never resolve; bounds unchanged; (b) keep "more than 4 messages means incomplete" | (a): without it, context resolves almost nothing in real conversations |
| D5 | Tool activity | (a) Flag tool activity as `role: "tool"` with empty text; never read tool content; (b) include tool text within bounds | (a): data minimization; tool output is large and untrusted |
| D6 | Adapter entry point | (a) `task-assessment.ts` returns the assessment and the `ClassificationResult` projection from one analysis; policies unchanged; (b) adapters build `ClassificationInput` and call `classify()` with context | (a): adapters adopt the ADR 0002 context contract |
| D7 | Turn and attachment layers | (a) Report only; adapter-level attachment abstention unchanged; (b) interpret them in the core now | (a): no demonstrated benefit; avoids duplicate abstention paths |
| D8 | Diagnostics | (a) Show only the conversation availability label (provided, partial, or unavailable) in existing diagnostics and records; (b) show nothing | (a): makes context use observable without exposing text |
| D9 | Claude qualification | (a) Extend `npm run qualify:claude` with multi-turn scenarios and negative controls, if V1 shows it is feasible; (b) mod tests only | (a) |
| D10 | Generic language handling | (a) Separate Story after 0017; (b) include here | (a): keeps this behavior change attributable |
| D11 | Release | (a) No release in this Story; a Claude plugin release (proposed 0.3.0, a new capability) is authorized separately after acceptance; (b) release within the Story | (a) |
| D12 | Approval of scope (Section 2), design (Section 4), and acceptance criteria (Section 7) | Approve / amend | — |

## 11. Gate 1 owner approval — 2026-12-08

The owner approved Gate 1 with every recommended option:

- **D1 (a):** one Story covering the shared core and both adapters. V1–V3 are stop conditions for the Claude part; a platform split remains possible if they fail.
- **D2 (a):** a bounded French and English approval set forms a `continue`-class request. It abstains without context and is never TRIVIAL.
- **D3 (a):** an explicit operation plus a resolved reference keeps the current operation and adds the referent's risk and scope as floors. An unresolved referent changes nothing.
- **D4 (a):** older history outside the 4-message window is not incompleteness. Truncated excerpts never resolve a reference. Bounds are unchanged.
- **D5 (a):** tool activity is flagged as `role: "tool"` with empty text. Tool content is never read.
- **D6 (a):** `task-assessment.ts` provides the adapter entry point, returning the assessment and the `ClassificationResult` projection from one analysis. Policies are unchanged.
- **D7 (a):** the turn and attachment layers are reported only. Adapter-level attachment abstention is unchanged.
- **D8 (a):** only the conversation availability label appears in existing diagnostics and records.
- **D9 (a):** `npm run qualify:claude` is extended with multi-turn scenarios and negative controls if V1 shows it is feasible.
- **D10 (a):** generic language handling becomes a separate Story after 0017.
- **D11 (a):** no release in this Story. A Claude plugin release is authorized separately after acceptance.
- **D12:** scope (Section 2), design (Section 4), and acceptance criteria (Section 7) are approved as written.

Gate 1 approval did not authorize implementation; the owner authorized Gate 2 separately (Section 12).

## 12. Gate 2 implementation and validation — 2026-12-08 to 2026-12-09

The owner authorized Gate 2 on 2026-12-08. The work is uncommitted on branch `story/0017-adapter-assessment`, based on `origin/main` `98aa3f3`. No commit, push, merge, packaging, installation, or release was performed.

### Runtime verification (V1–V3)

All three items were resolved with a throwaway probe mod. It was kept outside the repository and run headless (`claude -p`) against the local fake Messages API, with an isolated configuration and a dummy key, so no paid inference was possible. The probe recorded only roles, text lengths, and flags, never content.

| Item | Observation on Claude Code 2.1.330 | Consequence |
|---|---|---|
| V1 — multi-turn headless qualification | The existing harness already drives several user messages in one stream-json session | D9 (a) implemented: two new `qualify:claude` scenarios |
| V2 — current prompt at `turn.start` | The transcript already ends with the submitted prompt as a user row whose text equals the `turn.start` text | The trailing row is required to match and is removed. A mismatch makes the conversation `unavailable` |
| V3 — compaction and resume | `session.compact` fires for `/compact` (trigger `manual`, main conversation). The summary then appears as an **ordinary user row**, followed by engine rows. A resumed session already holds rows at `session.start`; a fresh one holds none | An observed main-conversation compaction makes the conversation `partial: compacted` for the rest of the session. A resume is detected without any MANUAL read (below) and makes it `partial: unknown` |

**Additional finding.** Local slash commands (for example `/reasoning-router auto`) appear as user rows made of `<command-name>` markup. They are skipped: they are not conversation turns.

### Changed files

| File | Change |
|---|---|
| `src/core/classification.ts` | Approval follow-ups (D2), anaphoric references, explicit operation plus reference floors (D3), window semantics (D4), tool content never read (D5). SHA-256 `a454ae34e7ce0ce438571d79398fde4e319fc2cd9e139f6fc77fca243c5aa3da` |
| `src/core/task-assessment.ts` | `assessWithProjection()` adapter entry point (D6). SHA-256 `2bfcb3e727b64306d09f0ff793627d94f34fcb93d79fa873d5dd17d76cdf2dbc` |
| `src/adapters/opencode/reasoning-override.ts` | `priorConversation()` extraction (Section 4.3). Routing through `assessWithProjection()`. `RouteResult.conversation` availability label |
| `src/adapters/claude-desktop/session-context.ts` | New: `conversationFromSession()` mapping and `TranscriptHistory` (counters and flags only) |
| `src/adapters/claude-desktop/register.ts` | `session.compact` observer. Main-turn counter. One bounded `$.session.messages({ last: 6 })` read per eligible turn |
| `src/adapters/claude-desktop/turn-correlation.ts` | Lazy `readConversation` invoked only right before assessment; fail-open; `conversation` label in the turn summary |
| `src/adapters/claude-desktop/mod-types.ts`, `mode-commands.ts` | Structural `session` and `session.compact` types. Status line `Latest turn conversation context: <availability>` (D8) |
| `scripts/claude-desktop/qualify.mjs`, `mod-tests/reasoning-router.test.ts` | Two headless scenarios and two engine-level mod tests |
| Tests | New: `tests/core/context-assessment.test.ts` (7), `tests/opencode-context.test.ts` (5), `tests/claude-desktop-context.test.ts` (7). Updated: see Deviations |

Provider policies, packaging, `package.json`, the lock file, and `data/` are unchanged.

### Implementation notes

- **Window plus one entry.** Each adapter passes at most 5 prior entries. The analysis consults only the last 4. A fifth entry tells it that older history exists, so a referent outside the window yields `CONTEXT_INCOMPLETE`, not `CONTEXT_REQUIRED`.
- **Resume without reading in MANUAL.** `register.ts` counts main-loop `turn.start` events in every mode; this counts events and reads no content. When an eligible turn's window holds more prior user prompts than this process saw turns, the history predates the process and is marked resumed. Resume and compaction are sticky until the next `session.start`. A session whose `session.start` was not observed is `partial: unknown`.
- **The mod validator** of 2.1.335 rejects reading `$.session` as a value. The adapter therefore always calls `$.session.messages()` at the call site and relies on the correlator's fail-open `try`.
- **OpenCode mapping:**
  - user and assistant text parts are kept;
  - tool calls, tool results, and tool messages become empty `tool` entries;
  - assistant reasoning is never read;
  - media, system messages, unknown parts, or compaction- or summary-named metadata make the whole history `unavailable`.

### Validation evidence

| Check | Result |
|---|---|
| `npm test` | 206/206 pass (19 new tests; existing tests updated as listed in Deviations) |
| Follow-up probes (AC1) | With provided context, `go ahead`, `vas-y`, `oui, fais-le`, `d'accord, lance`, `yes`, and `what about the second step?` resolve to the prior task. Without context they abstain with `CONTEXT_REQUIRED`. `d'accord, lance` is never TRIVIAL. `Merci` and `ok merci` stay TRIVIAL. `now fix it` and `Corrige-le` keep their operation and take the prior task's security risk as a floor |
| Conservative inheritance (AC2) | More than 1,000 corpus-derived comparisons: context never lowers a classified request-only result. Unavailable and partial context never resolve. Only the nearest prior user task is inherited. Tool content is never read. An assistant message alone never supplies a task |
| Window semantics (AC3) | Older history is not incompleteness. A referent outside the window, an oversized message, and a declared-partial window are |
| Projection equivalence (AC4) | `assessWithProjection()` equals `assessTask()` plus `classify()` on all approval, reference, and corpus inputs, each alone, with provided context, and with partial context |
| Request-only regression (AC5) | Story 0012 benchmark: guardrails pass; aggregates unchanged (17/17 acceptable, 0 under, 0 over). One per-record change: `rr12-008` ("C'est validé, passe à la suite.") stays uncertain, with reason `INSUFFICIENT_EVIDENCE` → `CONTEXT_REQUIRED`, matching its reference annotation "essential context missing". V1.2 calibration partition: all 140 results byte-identical to `main`, so aggregates are identical. The held-out partition was not read |
| OpenCode (AC6) | Extraction tests plus an end-to-end `go ahead` through the real `context` hook (ADVANCED effort from the nearest prior user task). Existing OpenCode tests pass |
| Claude (AC7) | `npm run qualify:claude` **PASSED on 2.1.330** (reference) and **on 2.1.335** (currently installed): validate, 12/12 engine-level mod tests, and all headless scenarios, including the two new ones |
| Qualification negative control | The same scenarios and mod tests against a build of `origin/main`: the approval scenario fails (follow-up at native `medium` instead of the task's `high`), the compaction scenario fails its context check, and both new mod tests fail |
| Privacy (AC8) | Tests assert that no context text reaches routing results, turn summaries, mod state, or status. Only availability labels appear |
| `npm run typecheck`, `npm run build`, `git diff --check` (AC9) | Pass. No new dependency |

### Deviations

- **Existing tests updated.** Two assertions in `tests/core/classification.test.ts` expected artifact resolution from tool-message text. Under D5 they now resolve from user text, and the tool-only variants abstain. Two expectations gained the new `conversation` summary key and the `session.compact` hook.
- **Approval-to-operation rows.** `yes` and `oui` alone are treated as approvals (continue-class), consistently with `ok`.
- **Floors on any request-final pronoun.** A request ending in `it` or `that` with its own operation (for example "Write a function that parses it") takes the prior task's risk floors when context is provided. This is within D3: never lower, and unchanged without context.

### Limitations

- **Compaction negative control.** On the old build, the compaction scenario's effort check also passes, because the old classifier preserved `go ahead` anyway. The compaction logic itself is pinned by unit and mod tests.
- **What is established.** Headless SDK qualification is not Desktop runtime qualification. Desktop rendering and the app's own event order still need owner-led checks. OpenCode runtime and server qualification were not run.
- **Resume detection** relies on every prompt of this process starting a main turn. Rows delivered without a turn make the conversation partial, which is conservative.
- **Cost.** More resolved follow-ups mean more routed turns, and for Claude profile routing more model switches. Cost and cache effects are not measured.
- **Accuracy.** No accuracy or benefit claim. Corpora remain regression guardrails.

### Owner acceptance

The owner accepted Story 0017 on 2026-12-09 on the basis of the validation evidence above. Acceptance does not authorize commit, push, pull request, merge, packaging, or release. Each requires separate authorization; a Claude Desktop plugin release (proposed 0.3.0) is authorized separately under D11.

### Delivery

With owner authorization, the work was committed on `story/0017-adapter-assessment` as `0baf3e5`. PR #28 passed its `validate` CI check, and the owner approved the merge. It was merged into `main` on 2026-12-09 with merge commit `7f65f24`.

No package, installation, or release is part of this delivery. The installed Claude Desktop plugin 0.2.2 is unchanged. Story 0017's behavior reaches Desktop users only through a separately authorized plugin release (proposed 0.3.0, D11). Branch deletion was not authorized, so `story/0017-adapter-assessment` was retained.

### Release

On 2026-12-09 the owner authorized Claude Desktop plugin 0.3.0 (D11).

- **Version bump.** PR #30 was merged as `e0bb753`.
- **Build and qualification.** The artifact was built from a clean checkout of `e0bb753` (`npm ci && npm run build`). On that exact build, `npm run qualify:claude` passed on Claude Code 2.1.330 and 2.1.335: validate, 12/12 engine-level mod tests, and all headless scenarios. Hash of `hooks/register.js`: `e289831b85c17639d8252d2aab586cc3ee655a10c495171a09d8cdb07c3d63d2`.
- **Installation.** It was installed locally as a new read-only version folder, with 0.2.2 kept for rollback. The owner checked it in Desktop.
- **Publication.** Tag `claude-desktop-v0.3.0` (on `e0bb753`) and a GitHub release, marked Latest.

The evidence boundary is unchanged from Section 12.
