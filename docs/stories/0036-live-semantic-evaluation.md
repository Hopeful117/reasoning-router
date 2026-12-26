# Story 0036 — First live semantic evaluation (Claude Desktop SHADOW, Gate 1)

**Status:** GATE 1 APPROVED by the owner (2026-12-10), as written. Owner decisions O-1 to O-8 (§9) ACCEPTED as proposed (2026-12-10). Gate 2 was authorized and executed (results in §13): real provider inference was performed on the owner's account, within the approved budget except for the recorded primary-request overage. MERGED to `main` 2026-12-10 via PR #73 (commit `b67e5dd`, merge commit `cb46426`). Not installed or released. Owner acceptance is not recorded. Story 0035 closure is recorded only as accepted under O-1, pending its closure step. Later sections that say "uncommitted" or "not committed" describe the state when they were written and are kept as history.
**Reference revision:** `origin/main` `a0a0ba7` (PR #72, Story 0035 implementation).
**Dataset:** [0036-semantic-evaluation-dataset.md](0036-semantic-evaluation-dataset.md) (20 synthetic cases, labels fixed before inference).
**Related:** [Story 0035](0035-semantic-assessment-prototype.md) (§16 decisions, §17 implementation results), [Story 0034](0034-native-semantic-runtime-feasibility.md) (§17 closure), [Story 0033](0033-hybrid-semantic-assessment-feasibility.md) (census cases reused as `dev`), [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md).

## 1. Objective

Determine whether the existing Haiku-based SHADOW component gives material task-understanding improvements over the deterministic assessment, at an acceptable and observable resource cost. This is a single bounded evaluation of the implemented prototype, not a new feasibility study and not a routing decision.

## 2. Verified state

- `origin/main` `a0a0ba7`, which contains PR #72. Worktree branch `story/0036-live-semantic-evaluation-gate1`, created from that revision; only the two Gate 1 documents and the roadmap row are added. No production file changed.
- Implementation as merged: `src/core/semantic-assessment.ts`, `src/adapters/claude-desktop/semantic-shadow.ts`, wiring in `register.ts` and `turn-correlation.ts`; `semanticShadow` option off by default.
- Fake-API qualification and unit tests passed (Story 0035 §17.3). Desktop application qualification has **not** been performed.

## 3. Story 0035 acceptance recommendation (not recorded)

Recommend accepting Story 0035 **as implemented within its authorized fake-API scope**:
- the contract, validator, adapter, guards, comparison and status output are implemented as specified in §16, with the corrections in §17.2;
- typecheck, `npm test` (345/345) and `npm run qualify:claude` (36 scenarios plus validate and mod tests) passed on Claude Code 2.1.335;
- limitations preserved (§17.5, §17.6). Acceptance does **not** claim Desktop application qualification, provider acceptance, real cost, quota, cancellation, or semantic quality.

Closure text is to be recorded only after explicit owner approval.

**Gap found in review.** The adapter discards the `usage` that the host returns on success (`$.model.complete` result, `usage` field). Reported auxiliary usage therefore cannot be recorded today. This is a small production change (numbers only, in the turn summary and status) and is listed as a Gate 2 prerequisite in §9.

## 4. What the host exposes (investigated, bundled runtime 2.1.335)

Source evidence from the bundled runtime (grade **S**; behaviour on the fake API is **O** where noted):

| Question | Finding | Grade |
|---|---|---|
| Is auxiliary usage available through the native contract? | Yes on success: the result carries `usage` (input, output, cache counts) from the API response. | S |
| Is usage available on failures? | No: error and timeout results carry zero usage. Failed requests that the provider may have billed are reported as zero. | S |
| What does a deadline do? | The host races the request against `timeoutMs` and aborts the underlying request (the abort signal reaches the API call). Retries stop with the request. | S, O (fake: `aborted` after ~1 s) |
| Does abort stop provider billing? | Not established. The client aborts; provider-side processing and billing after abort are unknown. | U |
| Serialized output budget | `requested maxTokens + 2048` for the models where the host applies the headroom (observed for Haiku 5.5), capped at the model's maximum. | S, O (2304 for 256 requested) |
| Default `maxTokens` when omitted | 1024 (not used: the candidate sets 256). | S |
| Organization allowlist | Enforced by the host with a thrown error naming the model. Mapped to `model_unavailable` by the adapter. | S, O (unit) |
| Host-generated retries | Present for HTTP 500 (three requests observed). Their count per invocation is not bounded by the plugin; the 2000 ms deadline bounds them in time. | O |
| Observable request count | Not observable in a live Desktop-style session: the mod sees invocations and outcomes, not the requests the host sends. | U |

**Consequence.** Reported auxiliary usage is accessible through the native contract on success only, and must be captured by the adapter. Failures under-report usage. Request count requires an external observation point (§5, option A2).

## 5. Execution plan

Smallest supported path that exercises the real adapter, pre-dispatch ordering, and guards:

1. **Path.** Headless `claude -p` sessions (the SDK path already used by `qualify:claude`), with the built plugin and `semanticShadow: true`. Real provider, owner's credentials, isolated temporary configuration, no everyday installation.
2. **Mode.** ADVISOR. It records the recommendation and never changes model or effort, so primary routing is not influenced even in the live run. SHADOW is eligible in ADVISOR (Story 0035 O-2).
3. **Primary model and tools.** `claude-haiku-5-5` as session model and `--tools ""` (no built-in tools), so each primary turn is a plain answer with no tool execution. The primary request is unavoidable for each case (the hook runs before dispatch), so its cost is accounted, not avoided.
4. **Sessions.** One fresh session per case, sequential, so per-session counters and the conversation window do not leak between cases. Conversation cases (C1, C2, F-C4, F-C5) first send their synthetic prior turns in the same session; each prior turn is a primary request.
5. **Ordering of the 20 cases.** Smoke case first: `F-I3` (English, indirect, single turn). Then the remaining cases in dataset order. No case is re-run within the budget.
6. **Measurement.** The `/reasoning-router status` text per session (outcome, comparison codes, deterministic level, mode, breaker, counters), parsed by the harness. No new telemetry or persistent store.
7. **Expected labels** are compared with the deterministic assessment and with the validated candidate, per case (§8).

**Options for request accounting (owner decision O-3).**
- **A1 (minimum):** plugin invocations and status outcomes only. Primary usage from each session's own result event. Host requests not observed.
- **A2 (recommended if accepted):** a local counting forwarder on `127.0.0.1` (Node built-ins, no dependency) that records, for each `/v1/messages` request, its time, status and the response `usage` numbers, and forwards unchanged. It records no prompt or response content. It does see prompt content in transit, so it is a privacy decision for the owner.

## 6. Cost and quota assessment

- **Monetary cost: cannot be bounded or observed reliably here.** The repository has no price data, and the reported usage misses failed requests. No hard billing cap can be enforced by the plugin. This is a residual risk for owner decision (§9, O-5).
- **Auxiliary tokens (estimate, to be replaced by the smoke measurement).** Prompt about 250 tokens, request text up to a few hundred tokens, conversation up to about 1,000 tokens for the context cases. Output up to 256 requested, serialized budget 2304. Upper bound for 20 invocations: input about 30,000 tokens and output about 5,120 tokens if every request generates its full budget (the typical reply is a short JSON object).
- **Primary tokens (unknown until smoke).** One primary turn per case plus conversation prerequisites (about 4 to 8 extra turns). The primary system prompt size is not known; the smoke run measures it.
- **Quota.** Whether Haiku auxiliary and primary usage draw from the owner's plan limits, and at what weight, is not established. The evaluation must be run on the account whose quota the owner accepts consuming.

**Proposed owner budget (for approval, not enforced by the plugin):**
- auxiliary invocations: **20** total, one at a time;
- primary turns: **30** total, including prerequisites;
- total input tokens: **400,000** and output tokens: **30,000**, measured from reported usage and the forwarder where enabled;
- wall-clock limit: **60 minutes** for the whole campaign.

## 7. Resource limits and stop conditions

Limits inherited from Story 0035 and unchanged: one auxiliary invocation per eligible turn; one in flight per session; 20 per session; breaker after three qualifying failures or at once on a 404; deadline 2000 ms requested; no plugin-level retries; no model substitution.

Campaign-level limits added here: 20 invocations across all sessions, enforced by the harness, which stops before the next case. One invocation at a time.

**Stop the campaign and do not continue on:**
1. unexpected model substitution (serialized model differs from `claude-haiku-5-5`);
2. unexpected provider destination (base URL other than the approved endpoint);
3. unexplained additional inference (primary or auxiliary requests not accounted for by the case plan, beyond the observed host retries);
4. model entitlement rejection (`model_unavailable`);
5. any routing mutation (model or effort differs from the ADVISOR baseline for the same request);
6. session isolation failure (a counter or breaker state carried between sessions);
7. safety-floor violation (a candidate that would lower a deterministic risk is applied, or a floor is removed in any output);
8. breaker activation;
9. approved budget exhaustion (any limit in §6);
10. inability to establish the accounting boundary (a successful response without usage, or a missing request count when A2 is required);
11. an expired invocation whose underlying request may still be active. A timeout does not establish cancellation: the campaign waits for the in-flight guard to clear, and does not start a new case while it may still be active.

## 8. Measurements (per case)

For each case, compare, with raw counts and denominators:
- expected label (dataset), original deterministic assessment, validated candidate, raising-only hypothetical overlay, hypothetical provider recommendation, and the actual routing decision (unchanged by design, verified from the status line and the request model/effort).

Reported per campaign:
- valid semantic result rate (candidates / invocations);
- material semantic corrections (candidate closer to the expected label than the deterministic result, on a scored dimension);
- newly detected risks (risk in the candidate, in `risks_any`, absent from the deterministic result);
- incorrect risk additions (risk outside `risks_allowed`);
- incorrect risk removals proposed by the candidate (deterministic risk absent from the candidate; counted, never applied);
- false escalations (candidate raises above the deterministic result on a case marked `escalate: no`);
- blocked capability reductions (candidate lowers a deterministic risk or abstention);
- invocation count, observable host request count (A2 only), serialized and requested output budget, reported input and output usage, auxiliary latency, added pre-dispatch latency.

Not claimed from this evaluation: statistical generalization from 20 cases, avoided rework, end-to-end savings, semantic quality beyond these labels, or provider acceptance beyond the observed requests.

## 9. Owner decisions required before Gate 2

- **O-1 (Story 0035).** Accept Story 0035 as implemented within fake-API scope (§3), with the limitations preserved.
- **O-2 (prerequisite).** Authorize a small production change: record the reported auxiliary usage (numbers only) in the SHADOW turn summary and status, and add nothing else. Without it, reported auxiliary usage cannot be measured.
- **O-3 (accounting).** Choose A1 (status and per-session usage only) or A2 (local counting forwarder, with the privacy consequence that it sees prompt content in transit).
- **O-4 (models and execution).** Confirm `claude-haiku-5-5` for the auxiliary and the session model; `effort: low`; `maxTokens` 256; deadline 2000 ms; ADVISOR mode; `--tools ""`; one fresh session per case.
- **O-5 (budget and residual risk).** Approve the budget in §6, and accept that monetary cost cannot be bounded or reliably observed, and that failed-request usage is under-reported.
- **O-6 (consent and transmission).** Explicit consent to transmit the 20 synthetic cases and their synthetic prior turns to the provider, and to the owner's account for the duration.
- **O-7 (environment).** The exact environment: a headless `claude` CLI with an isolated temporary configuration, the owner's own credentials, the built plugin from a named revision, and no everyday Desktop installation.
- **O-8 (known limitations).** Accept: client abort does not establish provider-side cancellation or billing stop; host retries occur within the deadline; the 2048 headroom is serialized and its billing effect is unknown.

## 10. Owner Desktop acceptance check (for a later approved activation)

Only after Gate 2 and an explicit decision to activate. No installation during Gate 1.
1. The plugin loads with no hook error in the Desktop Code tab.
2. `/reasoning-router status` shows `Semantic SHADOW: off` by default, and `on` after `semanticShadow` is enabled.
3. One synthetic ADVISOR prompt shows a `candidate` outcome and a hypothetical comparison line.
4. The primary model and effort are unchanged from the same prompt with SHADOW off.
5. Disabling `semanticShadow` returns the status to `off`, and the next prompt makes no auxiliary request.

This check covers only the items listed. It is not Desktop application qualification.

## 11. Remaining blockers and residual risks

1. Reported auxiliary usage is not captured by the current adapter (O-2).
2. Host request count is not observable without A2.
3. Monetary cost: no price data, no billing cap, under-reporting on failures.
4. Quota weight of Haiku auxiliary and primary usage: unknown.
5. Provider-side cancellation and billing after client abort: unknown.
6. Primary system prompt size: unknown until the smoke run.
7. Labels are the author's judgement; an owner review is required before interpretation.
8. Small sample (20 cases; 10 from the census, possibly already familiar to the design).
9. Desktop application runtime, rendering and event order: not qualified.

## 12. Non-goals

No new backend, dependency, persistent telemetry, evaluation framework or native panel redesign. No routing change, no HYBRID mode, no subagent routing, no OpenCode, no WASM, process or filesystem use. No prompt tuning on these 20 cases after the labels are fixed.

## 13. Gate 2 results (recorded 2026-12-10)

Owner decisions O-1 to O-8 were accepted as proposed; Gate 2 was then authorized. The O-2 usage capture was implemented first (numbers only; tests 351/351; `npm run qualify:claude` passed, fake API). The live campaign ran on Claude Code 2.1.335 with the owner's own login in a dedicated configuration directory, against the provider, with the counting forwarder (A2). Raw records are outside the repository and are not committed.

### 13.1 What ran

- 20 cases, one fresh headless session per case, ADVISOR, `claude-haiku-5-5`, effort low, 256 requested, 2000 ms deadline, SHADOW on.
- Smoke case F-I3 first, then the other 19. Conversation cases (C1, C2, F-C4, F-C5) sent their prior turns in MANUAL (no auxiliary call), then switched to ADVISOR for the request.
- Auxiliary invocations: **20 of 20** approved. Each case made exactly one.
- Primary requests: **35** across all live runs (smoke 1, campaign 31, investigation 2, X1 1). The approved budget was 30; **the primary budget was exceeded by 5**. The campaign stopped at case A1 on the primary budget, and X1 was then run under the approved extension.

### 13.2 Incidents and how they were handled

1. **Connector tools were attached to headless sessions.** Despite `--tools ""`, the sessions carried the owner's claude.ai connector tools. In five campaign sessions and the investigation session the model attempted them (Docs read and batch, Gmail list_labels). Every attempt was denied ("haven't granted it yet"). Each denial caused another primary request, which explains the extra requests. The transcripts show no successful connector action. The account was not queried, so this is evidence from the transcripts only. Fix: `--strict-mcp-config`, plus a harness stop on any `mcp__` tool in a primary request. X1 verified it: zero tools, one primary request.
2. **Forwarder defect.** The forwarder asked for compressed bodies and could not parse them. The smoke case's candidate was therefore not captured, and its usage was recorded as zero. The host's own status line reported input 330 and output 73 for that call. The defect is fixed, and an accounting-mismatch stop now compares forwarder and host usage. The smoke case was not re-run, because that would have exceeded the auxiliary budget.
3. **Campaign runs before the fix carried connector tool lists** in their primary requests. Their auxiliary requests were not fingerprinted, so whether they carried tools is unknown.

### 13.3 Measurements (20 cases; denominators are cases with a captured candidate unless stated)

| Measure | Result |
|---|---|
| Valid candidates | 19/20 (F-I3 scored from its status-line directions only) |
| Task match | 15/19 |
| Demand match | 13/18 |
| Scope match | 9/18 |
| Risk hit where expected | 12/12 |
| Incorrect risk additions | 10/16 |
| Escalation hit (expected yes, compared) | 4/4 |
| False escalation (expected no, compared) | 2/4 (V1, V2: a `correctness` risk added to renames) |
| Blocked capability reductions (compared) | 4/9 |
| Not compared (deterministic assessment uncertain) | 11/20 |
| Host-reported auxiliary usage | input 12,008, output 2,583 (campaign and X1 via forwarder; smoke from status line) |
| Requests logged by the forwarder | 51: 32 primary and 19 auxiliary (campaign and X1 runs). The smoke and investigation runs were logged in separate directories; their totals are in §13.1. |

Reading: the candidate matched the expected task type in 15 of 19 cases and the demand in 13 of 18. Scope matched less often (9 of 18). Risk additions were frequently wider than the labels allowed (10 of 16 cases). Escalation results come from only 9 compared cases, so they are weak evidence.

### 13.4 Limits of this evidence

- The labels are the author's judgement, written before inference. An owner review is required before any interpretation.
- 20 synthetic cases do not support statistical claims. Denominators are small.
- Eleven cases were not compared, because the deterministic assessment was uncertain.
- Usage is what the host reported on successful responses. Failed or aborted requests report zero. Monetary cost and quota impact are not established.
- Provider-side cancellation after a client-side abort was not tested (no case timed out).
- The results show what the SHADOW component did on these cases. They do not show routing benefit, avoided rework, or Desktop application behaviour.

### 13.5 Status after Gate 2

- Gate 2 implementation (O-2 usage capture) and fake-API qualification: complete, uncommitted.
- Live campaign: complete for 20 cases; primary budget exceeded by 5 and recorded here. **Owner accepted the overage as recorded (2026-12-10).** No new campaign is authorized.
- Story 0035 acceptance: recommended and accepted under O-1, closure not yet recorded in Story 0035.
- Next: owner review of the labels and these results before any further evaluation or activation. No commit, push, merge, release or installation has been performed.

### 13.6 Owner label review (v2, 2026-12-10)

The owner reviewed the labels and asked for a focused revision (`docs/stories/0036-semantic-evaluation-dataset.md`, revision v2). v2 was written after the campaign outputs were observed, so any rescoring under v2 is post hoc and descriptive. No inference was run to produce v2. A live-context mismatch was found: for C1, C2, F-C4 and F-C5 the auxiliary request carried one prior user turn instead of two, so those four cases are not evaluable for context-dependent scoring. Final approval of v2 is pending.

### 13.7 Correction (superseded by the evaluation report)

The valid-candidate count and several §13.3 figures above are superseded: X1 timed out and its late response was not applied, and F-I3's text was not captured. The corrected figures and the v1/v2 rescoring are in [0036-evaluation-report.md](0036-evaluation-report.md).
