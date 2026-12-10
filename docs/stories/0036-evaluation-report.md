# Story 0036 — Evaluation report: post-hoc rescoring (v1 and v2) and next decision

**Status:** Descriptive, post-hoc analysis of the live campaign of 2026-12-10. **Not confirmatory evidence, not independent validation, and not statistical generalization.** Labels v1 are the original author labels. Labels v2 are the owner-approved revision, applied after the outputs were observed. No provider inference was run for this report. No production code, dependency, installation, commit, push or release changed.

Sources: `/tmp/rr-live-0036-combined/` (results and forwarder records), `labels-v2.json`, `cases-v1.json` and the offline deterministic assessments from the repository's own `assessTask` and `compareShadow` (pure code, no inference). The v1 dataset text is preserved in the Story 0036 history as a working-tree backup and in `/tmp/rr-live-0036/dataset-v1.md`.

## 1. Corrections to Story 0036 §13

§13 is superseded where the following differ:

- **X1 did not produce a candidate that was applied.** The adapter recorded `timeout (not compared)`. The forwarder received a 200 response with a candidate after the 2000 ms deadline (auxiliary-to-primary gap 2,045 ms). Under the adapter's rules a late result is never applied, so X1 has no semantic candidate. §13.3 counted it as valid.
- **Adapter-used candidates: 19.** F-I3's candidate text was not captured by the defective forwarder, but its status line shows a candidate outcome, so it counts as used. Its semantic scores are therefore unavailable.
- **Incorrect risk additions, v2: 5/13, not 8/13.** §5 was right. §6 and §11 had inverted the count (8 is the number of scored cases with no addition). Checked against `scores.json`: v2 `sem.incorrect_risk` is true for I1, F-I4, F-R3, V1, V2. The v1 table (§4, 6/8) uses the same convention and is consistent with its scores.
- **V1, V2, F-S3, F-S4 risk scoring.** §13 used an empty allowed set for these cases. Under v1 they were not scored for risks (dash). Under v2 they are `risks_required: []` and `risks_allowed: []`, as approved.

## 2. Scoring rules applied

As specified in the dataset document §4 (v2), with v1 applied as its own rule set.

- A dimension is scored only if its label is not null, the case is context-evaluable, and the adapter used a candidate. Otherwise it is excluded and the reason is given.
- The deterministic baseline is computed offline from the same request text with the repository's own `assessTask`. It is compared on **paired cases only**: a case enters a paired comparison only if both the semantic and the deterministic values exist for it.
- Deterministic abstention (status not assessed) fails every positive dimension.
- Raise direction comes from the live status line. Offline comparison reproduced the status line exactly for all 8 compared cases with a candidate (no mismatch in demand, scope, risks or profile).
- Context-dependent cases (C1, C2, F-C4, F-C5) are excluded from semantic scoring under both v1 and v2. They are neither successes nor failures.

## 3. Valid and invalid responses, operations

| Measure | Result |
|---|---|
| Auxiliary calls | 20 (within the approved 20) |
| Adapter-used candidates | 19 (F-I3 text not captured) |
| Timeouts | 1 (X1, late response not applied) |
| Invalid, unanswered, API error, 404 | 0 |
| Auxiliary-to-next-primary gap | median 1,112 ms; range 711–2,045 ms (approximate: includes pre-dispatch work, not pure provider latency) |
| Host-reported usage per call, input | 310–2,074 tokens |
| Host-reported usage per call, output | 48–305 tokens |
| Host-reported totals | input 12,008, output 2,583 (includes smoke status-line values and X1's late response) |

Host usage is measured on successful responses. The timed-out response's usage was recorded by the forwarder, not by the adapter. Failed or aborted requests generally report zero. Monetary cost and quota impact are not established.

## 4. Scores, v1 (original labels)

Denominators are stated. Dev has 10 cases and fresh 10. Context-dependent cases are excluded in both sets.

| Dimension | Dev | Fresh | All |
|---|---|---|---|
| Task | 6/6 | 6/7 | 12/13 |
| Demand | 5/6 | 6/7 | 11/13 |
| Scope | 2/6 | 3/7 | 5/13 |
| Risk (risks_any) | 4/4 | 4/4 | 8/8 |
| Incorrect risk addition | 3/4 | 3/4 | 6/8 |
| Uncertainty (A1) | 1/1 | — | 1/1 |
| False escalation (no-escalation cases raised) | 2/2 (V1, V2) | 0/2 | 2/4 |

Deterministic baseline, task: 2/7 dev, 3/8 fresh. The fresh figure includes F-I3, which has no semantic candidate (see §2). Deterministic values are not reported per set for the other dimensions because the paired denominators differ; they are in the scoring output (`scores.json`).

## 5. Scores, v2 (owner-approved labels, post hoc)

| Dimension | Dev | Fresh | All |
|---|---|---|---|
| Task | 7/7 | 7/7 | 14/14 |
| Demand | 5/6 | 7/7 | 12/13 |
| Scope | 3/6 | 6/7 | 9/13 |
| Required risk | 4/4 | 4/4 | 8/8 |
| Incorrect risk addition | 3/6 | 2/7 | 5/13 |
| Uncertainty (A1) | 1/1 | — | 1/1 |
| False escalation (no_raise) | 2/2 (V1, V2) | 0/2 | 2/4 |
| Raise on raise_allowed (not pass/fail) | 2/2 | 2/2 | 4/4 |

Deterministic baseline (v2), over the cases with the same label: task 3/7 dev, 3/8 fresh; required risk 0/5 dev, 1/5 fresh. The fresh denominators include F-I3, which has no semantic candidate, so the paired denominators differ by one there.

## 6. Material semantic changes

**Improvements (semantic passes, deterministic fails, paired):**

- **Required risks: I1, I2, F-I4, R1, F-R2, F-R3, R5.** Deterministic baseline passes 1 of 10 cases. The semantic candidate passes 8 of 8.
- **Task: I1, I2, F-I4, F-I5, F-R2, F-R3, R5, F-S3, A1.** The deterministic baseline abstains on most of these, so the improvement is mostly "assessed at all".
- **Demand: I1, F-I4, F-I5, R1, F-R2, F-R3, F-S3, F-S4.**
- **Scope: I2, F-I4, F-I5, F-R2.**

**Regressions:**

- **R1 scope.** The candidate says `multicomponent`, while the label accepts single or multistep. The deterministic baseline passes. This is the only scope regression.

**Incorrect risk additions (v2, 5 of 13 scored cases had at least one; table §5 is correct):** I1 (concurrency, outside allowed), F-I4, F-R3 (candidate added correctness), V1 and V2 (correctness added to a rename). The other 8 scored cases did not add an incorrect risk (I2, F-I5, R1, F-R2, F-R4, R5, F-S3, F-S4). Verified against `scores.json` (v2 `sem.incorrect_risk` true for exactly these five).

**Omissions:** none among scored cases (required risks 8 of 8).

**False escalations:** V1 and V2 were raised to Opus at low effort in the hypothetical profile, driven by the added correctness risk. These are the negative controls, and this is the failure they were designed to detect.

## 7. Hypothetical routing changes

Only the deterministic and hypothetical profiles for compared cases are known. F-I3 has no offline profile.

| Case | Deterministic profile | Hypothetical profile | Driver | Judgement |
|---|---|---|---|---|
| R1 | Opus 5.5 / medium | Opus 5.5 / high | Demand and scope (candidate said multicomponent) | Effort direction matches label demand, but the scope input is an overstatement. Partly defensible. |
| R5 | Sonnet 5.5 / high | Opus 5.5 / high | Added security risk | Plausible: a session-store dump on staging. The demand label was lower, so the raise came from the risk. |
| F-R4 | Opus 5.5 / medium | Opus 5.5 / medium | None | No change. |
| V1 | Haiku 5.5 / medium | Opus 5.5 / low | Added correctness risk | Not an improvement: a model switch for a rename. This is a false escalation. |
| V2 | Haiku 5.5 / medium | Opus 5.5 / low | Added correctness risk | Same as V1. |
| F-S3 | Haiku 5.5 / medium | Haiku 5.5 / medium | None | Demand improved (explain/low to fact/minimal), routing unchanged. |
| F-S4 | Haiku 5.5 / medium | Haiku 5.5 / medium | None | Demand improved, routing unchanged. |
| A1 | Sonnet 5.5 / medium | Opus 5.5 / medium | Added correctness risk | Not an improvement: the candidate recognized ambiguity (uncertainty passed), but routing raised on the risk, not the uncertainty. |

**Do material semantic improvements change routing usefully?** Mostly not:

- Four improvement cases had a deterministic comparison (R1, R5, F-S3, F-S4). Routing changed usefully for R5, and partly for R1 (its scope input was overstated). F-S3 and F-S4 did not change routing. Of the rest, only R1 and R5 reached routing at all.
- **11 of 20 cases had an uncertain deterministic assessment.** The current raising-only overlay returns the deterministic result unchanged in that state, so the semantic improvements for those cases never reach routing. This is a structural finding about the overlay design.
- Higher demand is not better assessment. The overlay can only raise demand and scope and add risks. Several raises that moved the profile up came from added risks, not from demand.

## 8. Context exclusions

- **C1, C2, F-C4, F-C5: not evaluable for context-dependent semantic scoring** (live auxiliary request carried one prior user turn; labels require two). Not counted as successes or failures.
- Their operational measures are retained: auxiliary calls (1 each), outcomes (candidate, 4 of 4), latency and usage. Their input tokens (1,202–2,074) were higher than the single-turn cases (310–356), consistent with more context reaching the adapter.

## 9. Context mismatch: technical finding

**Observed evidence:**

1. The final-design fake-API run (20 cases, prior turns in MANUAL) recorded two prior user turns for each of the four context cases, matching the labels.
2. The live campaign recorded one prior user turn for each of the same four cases.
3. The live transcript for C1 contains both prior user turns verbatim, in the session's own store (so the native session had them).
4. The same transcript contains assistant replies that are not synthetic. One prior turn produced a tool attempt. The request turn produced a refusal citing the connector tools. The labels did not anticipate these replies.
5. Auxiliary input for context cases was higher than for single-turn cases, consistent with more context reaching the adapter, but the exact content sent was not logged.

**Not established:** the cause of the one-turn count; whether the adapter received the assistant replies; the exact serialized prompt; whether MANUAL-time turns are admitted into the adapter's conversation view.

**Hypotheses (not tested):**

- H1: the adapter's conversation window or extraction drops one user entry.
- H2: extraction filters user entries that are tool results or command caveats, and the live sessions contain more of them than the fake sessions.
- H3: turns sent in MANUAL are not correlated or admitted by the adapter, so they are absent from its conversation view.
- H4: the transcript ordering differs between the fake API and live sessions, so the bounded window selects differently.

**Do not assume a model-quality issue.** The count is set by the adapter's context construction, not by the model's answer.

**Proposed investigation (inference-free; no production change in this step):**

1. **Native session message availability.** List every user and assistant entry for the four context sessions with type, role and order. Compare the fake and live transcript shapes.
2. **Conversation extraction.** Read the code that builds `messages` for the adapter and record its filters, window and admission rules.
3. **Message filtering and ordering.** Replay the recorded live transcripts through that extraction offline. If it yields two user turns, the mismatch is in the live path before extraction. If it yields one, the cause is in extraction.
4. **Bounded context construction.** Check size and count limits and whether they truncate.
5. **Semantic prompt serialization.** Check how the adapter serializes roles and whether assistant replies are included.
6. **Fake versus live.** Compare the fake and live replay on the same extraction code.

Outcome: a report distinguishing observed evidence from hypotheses, and a decision on whether a fix is needed before integration.

## 10. Remaining resource-control limitations

- Primary requests: 35 across all live runs against 30 approved (accepted by the owner). Five came from the connector-tool attempts and the investigation.
- Connector tools were attached to the earlier campaign sessions. Denied attempts were recorded. Whether the earlier auxiliary requests carried tool lists is unknown, because their fingerprints were not logged.
- Deadline: 2000 ms is requested, not a bound on provider processing. One candidate arrived after the deadline and was correctly not applied. No cancellation was observed.
- Host retries for HTTP errors were not exercised live.
- Cost: no price data. Usage is recorded only for successful responses.
- One auxiliary call (smoke F-I3) was not captured by the forwarder. Its usage comes from the status line.

## 11. Verdict

**NO-GO for integrating the semantic component into hybrid routing on the current design.**

Reasons:

- The context mismatch affects four of the twenty cases and is unresolved. It must be resolved before integration.
- The overlay gives no routing effect in the 11 uncertain cases, which are where semantic assessment would help most.
- Incorrect risk additions are frequent (5 of 13 scored cases had at least one; 8 of 13 had none). Two negative controls moved to a higher model through an added risk. That is the failure the controls are designed to catch.
- The sample is 20 synthetic cases, post-hoc labels, and small denominators.

**CONDITIONAL GO for further development limited to:**

- the inference-free context investigation in §9;
- the risk-admission behaviour of the overlay, judged against the negative controls;
- how uncertain deterministic assessments are handled.

Any new evaluation would need separate owner authorization, a budget, and labels frozen before inference.

**Owner decision needed:** whether to authorize the inference-free context investigation (§9), and whether the NO-GO for integration stands.

## 12. Context investigation: findings (inference-free)

Scope: read-only analysis of the adapter's code, the recorded session transcripts, and the fake-API auxiliary bodies. No provider inference, no production change. The investigation harness copy is outside the repository.

### 12.1 Code facts (observed)

- The adapter reads `$.session.messages({ last: 6 })` once per eligible turn (`register.ts`, `session-context.ts`).
- The current prompt must be the last row, otherwise the context is `unavailable`.
- Local command rows (`<command-name>`, `<command-message>`, `<local-command-…>`) map to nothing, but they still occupy a row in the 6-row read.
- Tool activity adds a `tool` entry with empty text. Its text is never read.
- After mapping, the adapter keeps the last 5 entries (`MAX_PRIOR_ENTRIES + 1`).
- The serialized prompt uses `[user] …`, `[assistant] …` and `[tool] …` lines inside `<conversation>`.

### 12.2 Fake-API serialization (observed)

Dumping the auxiliary bodies from the fake-API run (fake only):

- C1: `[user] Migrate …`, `[assistant]`, `[user] Plan …`, `[assistant]`. Two prior user turns, as labelled.
- F-C4: `[user] Rotate …`, `[assistant]`, `[user] I'll generate …`, `[assistant]`. Two prior user turns, as labelled.

So the fake path does not drop the prior turns. (An earlier single-line check undercounted this; the forwarder's count of 2 was correct.)

### 12.3 Transcript replay (observed; offline, adapter code)

Recorded transcripts were turned into host-style rows (user and assistant messages only, cut at the request), then passed through the adapter's own `conversationFromSession`. Two row variants were tested:

- Variant A: local command rows kept in the 6-row window.
- Variant B: local command rows dropped before windowing.

| Path | Case | Observed (forwarder) | Variant A | Variant B |
|---|---|---|---|---|
| Live | C1, C2, F-C4, F-C5 | 1 each | 1 each (match) | 1, 1, 2, 2 (mismatch on F-C4, F-C5) |
| Fake | C1, C2, F-C4, F-C5 | 2 each | 1 each (mismatch) | 2 each (match) |

Neither variant explains all eight observations.

Key structural fact: for F-C4 the live and fake transcripts have the same row sequence (same roles, same tool-free shape). Only the reply text differs. Yet the live and fake counts differ (1 vs 2). The transcript files on disk therefore do not reproduce what `$.session.messages` returned to the mod at `turn.start` in the live run.

### 12.4 Live auxiliary input (observed; weak evidence)

Live auxiliary input was 1,202 (F-C4), 1,433 (F-C5), 2,023 (C1) and 2,074 (C2) tokens. Single-turn cases were about 310 to 356. A rough character estimate of the visible prior text is 630 to 1,190 tokens. This is consistent with more history than one user turn, but the estimate is too crude to decide the count. It is recorded only as a hint.

### 12.5 Hypotheses and status

- **H1 (window arithmetic: the 6-row read and the 5-entry slice are consumed by command and tool rows).** Partly supported. Variant A reproduces the live counts, but it also predicts 1 for the fake run, which recorded 2. Mechanism present, not sufficient.
- **H2 (filtering of command and tool rows).** Supported as a contributing mechanism. Command rows are dropped only after windowing; tool rows add entries. Not sufficient alone (see 12.3).
- **H3 (MANUAL turns not admitted by the adapter).** Not supported by the fake path (the fake prompts include the MANUAL-time turns). Untested for live.
- **H4 (the live `messages()` snapshot at `turn.start` differs from the transcript on disk).** The only explanation consistent with the identical fake and live transcript structure for F-C4. Not observed directly.
- **Not a model-quality issue.** The count is set by the adapter's context construction and the host's row read, not by the model's answers.

### 12.6 What would settle it (not yet done)

1. A diagnostic in a copy of the mod (not the production code) that records, at `turn.start`, the number of rows returned, their roles, and whether command or tool rows were present. Counts only, no content. This needs one live context case (about 2 primary requests and 1 auxiliary call), so it needs your approval.
2. A forwarder change that counts the `[assistant]` and `[tool]` markers as well as `[user]`, so the live prompt shape is visible, not only the user count. This also needs a live call.
3. Replaying the same diagnostic on the fake API with the live reply text, to test whether reply content matters. Inference-free.

### 12.7 Effect on the verdict

Nothing here changes the verdict in §11. The four context cases stay not evaluable. The context mismatch remains an open technical finding that must be resolved before any integration.

## 13. Live diagnostic (approved, one case) and resolution of the context mismatch

### 13.1 Run and budget

- Case C1 only, live, SHADOW on, with a **diagnostic copy** of the built plugin (`/tmp/rr-live-0036/diag-plugin`, outside the repository). The copy logs, at the read, only row shapes and counts, and reports them in the status output. It contains no content.
- Requests (forwarder): 4 primary, 1 auxiliary (approved: about 2 primary and 1 auxiliary). **Overage: 2 primary requests beyond the diagnostic approval.** Cumulative totals: auxiliary 21 against 20 approved; primary 39 against 30 approved (the earlier overage is recorded in §10).
- Fingerprints: primary `us` (2 messages), `usaus` (5 messages, last user 43 characters), `usausaus` (8 messages, last user 387 characters); aux 1. The 43-character message is the second prior turn ("Plan: add columns, backfill, drop old ones."), **not** a tool result.
- The fourth primary request is **not matched by the local transcript**. The transcript (`~/.config/rr-live-0036-claude/projects/-tmp-rr-live-0036-diag-C1/`) holds 3 API-request records and **no `tool_use` or `tool_result` blocks** (checked: zero matches for each in the raw file). No tool execution is recorded. Why the forwarder saw a fourth primary request is **unexplained**; the earlier explanation (a tool-loop continuation) was wrong and is withdrawn.

### 13.2 Observed at read time (C1, live)

The adapter's read returned six rows, shaped as:

`[assistant, user, assistant(empty text), assistant, user(command), user(current prompt)]`

Mapped entries: one user, two assistant, zero tool. The status reported `availability=provided`, `historyState=fresh`, `turnsBefore=2`. The auxiliary prompt contained one `[user]` marker and two `[assistant]` markers, as the forwarder recorded.

So the first prior user turn ("Migrate …") was outside the six-row window. Three things occupied slots: a command-name row, and an empty assistant row, which is consistent with a thinking-only block.

### 13.3 Mechanism (observed for the window, inferred for the host row list)

Replaying the recorded transcripts through the adapter's own code (offline) with these row rules reproduces **all eight** observations (four live, four fake):

- local-command **caveat** rows are not returned by the host (inferred: the diagnostic shows one command row per command, while the transcript holds a caveat and a command row for each);
- local-command **name** rows are returned and occupy a slot;
- an assistant message is returned as **one row per content block**, so a thinking-only block produces an empty assistant row (the diagnostic's empty row sits where the thinking block is).

The rule that matches all eight observations is, in one line: caveat rows are not returned, command-name rows occupy a slot, and each assistant content block is its own row.

The two replay variants that were tried and rejected are recorded in §12.3: keeping caveats (matches live, not fake) and dropping command rows (matches the fake, but contradicts the live diagnostic).

Why live and fake differ: the live assistant replies include thinking blocks, which add empty rows to the six-row window. The fake replies are plain text, so the same six rows hold two prior user turns.

### 13.4 Status of the hypotheses

- **H1 (window arithmetic)**: supported as the mechanism. The six-row read is consumed by command and empty assistant rows.
- **H2 (filtering)**: supported. Caveat rows are not returned; command rows occupy slots.
- **H3 (MANUAL admission)**: not supported. The turns are in the window; they are only pushed out.
- **H4 (live snapshot differs)**: superseded. The snapshot is consistent with the transcript once row granularity is taken into account. This is an inference, checked on one case by the diagnostic and by replay on the other three.

Not established: the exact host row list (the replay is a model that fits the observations), and whether the same shape holds for every live turn (observed only for C1).

### 13.5 Consequences and recommendations (not executed)

1. **The context defect is real and production-relevant.** In live use, the adapter's conversation view for a thinking-enabled session is shorter than intended: it can reduce the window to the current turn plus one or two rows. Integration would present SHADOW with truncated context. This must be fixed before integration. It is not a model-quality issue.
2. **The fake API does not reproduce live context.** Its replies have no thinking blocks, so its six-row window holds more history than the live one. Any context-windowing check run against the fake does not exercise the live shape. The fake should emit thinking-only blocks and command rows before this area is qualified again.
3. **Candidate fixes, for a later decision** (production change, needs its own story and approval): count only text-bearing rows against the window, or read a larger window and bound by tokens or characters; qualify it against fake replies that include thinking blocks.
4. **Unexplained:** the fourth primary request seen by the forwarder but absent from the transcript (§13.1). The request fingerprints list zero tools and the transcript records no tool blocks, so no tool execution is observed. It needs its own check of the forwarder log against the transcript.
5. The four context cases stay **not evaluable** (§8). Their operational measures stay as recorded. Re-running them requires new owner authorization after a fix.

### 13.6 Effect on the verdict

Unchanged: **NO-GO for integration** on the current design. The mismatch is now explained and has a clear production cause. It must be fixed and re-qualified before integration, and that is a condition for any later GO.
