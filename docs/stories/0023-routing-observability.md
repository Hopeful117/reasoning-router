# Engineering Story 0023 — Routing Observability & Efficiency

**Status:** GATE 1 APPROVED 2026-12-10 (D1–D12 as recommended). GATE 2 AUTHORIZED and IMPLEMENTED 2026-12-10 (Section 13). COMMITTED as `a11677a`, pushed, PR #48 with the owner's approval, MERGED to `main` as `9fd5609` on 2026-12-10 (CI `validate` passed). Branch deleted with owner authorization. CLOSED FOR ROUTING OBSERVATION; RELEASED in Claude Desktop plugin 0.5.1 (2026-12-10, tag `claude-desktop-v0.5.1` on `64d1219`). The 0.5.0 release candidate of Section 14 was merged via PR #49 but never tagged or released.
**Initiative:** Task Intelligence & Routing Quality (owner-approved roadmap, 2026-12-09, after step 3). Roadmap step 4, "Routing Effectiveness & Semantic Assessment", is the measurement goal this Story prepares.
**Platforms:** Claude Desktop (priority: the only platform with a native observation surface in this repository). OpenCode runtime unchanged; a future OpenCode adapter is described in Section 4.8 only.
**Reference revision:** `origin/main` `24fdc05` (Stories 0019–0022 merged; Claude Desktop plugin 0.4.0 released).
**Depends on:** [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md) decisions 1, 5, 8; [Story 0014](0014-anthropic-model-effort-routing.md) (guards, cache assessment, context estimate, session counters); [Story 0017](0017-context-aware-assessment.md) (availability labels, observation-only pattern); [Story 0021](0021-multidimensional-anthropic-routing.md) and [Story 0022](0022-multidimensional-openai-routing.md) (dimension policies whose outcomes this Story observes).

## 1. Objective and authorization boundary

Routing now chooses model and effort from dimensions (Stories 0021 and 0022). The owner cannot yet see, in ordinary use, what was recommended, what was requested, what the provider answered, and what it cost in tokens and turns. Story 0014 Section 9 deliberately left cache evidence to "per-turn sums". This Story proposes the smallest observation foundation that makes real-world routing effectiveness evaluable later, **without changing any routing decision**.

The product objective is efficient successful task completion. Observation is therefore not a score of quality, not a savings claim, and not a mandate to lower capability, effort, or token use. Turn completion is recorded as completion, never as task success.

Authorized now: investigation, design, and this proposal. Not authorized: implementation, dependency or `userConfig` changes, installation, releases, provider requests, commits, pushes, and merges.

## 2. Scope, non-goals, and deferred work

**In scope (proposed):**

- A provider-independent observation contract in the shared core (Section 4.2), separating assessment, recommendation, applied request, observed execution, usage, and completion.
- Claude Desktop adapter wiring that fills the contract from events the adapter already receives (Section 4.1), plus at most one or two additional prompt-free fields verified in qualification.
- Volatile, opt-in, current-session statistics with explicit denominators (Section 4.3).
- A display-only extension: the existing band detail for the latest turn, and the existing `/reasoning-router status` text for session statistics (Section 4.4).
- Qualification scenarios and unit tests in the existing harness (Section 8).

**Unchanged (hard constraints):**

- Every routing decision, guard, latch, pin, and fallback of Stories 0014, 0021 (Claude) and 0022 (OpenAI) — the decision functions are not called differently, and no new input is added to them.
- Shared assessment, `classify()`, levels, and confidence.
- MANUAL, ADVISOR, and AUTO semantics as currently defined.
- The model catalog, exact IDs, supported efforts, and the owner allowlist (`userConfig`, all targets off by default).
- The Story 0014 model-switch context guard and the Story 0021 effort table.
- OpenCode files and runtime.
- The existing installations under `~/.local/share/reasoning-router/claude-desktop/` (0.1.3 to 0.4.0), their rollback artifacts, and worktrees.

**Non-goals:**

- No LLMOps platform, trace store, dashboard service, or generic telemetry framework.
- No persistence: no database, log file, transcript copy, or cache file.
- No external telemetry, no extra inference (including the host's `$.model.classify`), no prompt, transcript, tool-result, or credential storage.
- No savings, cost, latency, or quality claim, and no calibration of demand or effort.
- No causal claim about cache effects from uncontrolled observations.
- No new routing target, no model-substitution logic, and no persistent configuration.

**Deferred:**

- Escalation when a target is not enabled (Story 0021 deferral).
- A native Claude Desktop pane (see Section 4.4 and D5).
- A cross-session or cross-restart record of effectiveness.
- OpenCode adapter observation (Section 4.8).
- The Routing Effectiveness & Semantic Assessment Story (roadmap step 4), which will decide how observations are used.

## 3. Current state (repository evidence)

### 3.1 Desktop observation today

`src/adapters/claude-desktop/turn-correlation.ts` already observes a good deal:

- **Turn identity.** `TurnCorrelator` admits a prompt through `prompt.submit`, correlates it to `turn.start` by SHA-256 digest (never the text), and keeps one main-loop record per `turnId`. Subagents (`agentId` present) are skipped everywhere.
- **Per-step decision.** `step()` pins the decision at step 0 and reapplies it (`stepsSeen`, `stepsOverridden`, `lastStep`).
- **Per-step usage.** `observe()` reads `usage` from the `turn.step` result and sums `cache_read_input_tokens` and `cache_creation_input_tokens` per turn (`stepsWithUsage`, `cacheReadTokens`, `cacheCreationTokens`). It stores the last reported `usage.model` as `answeringModel`.
- **Context estimate.** One number per process, from the last step (`input + cache read + cache creation + output`), used only by the context guard.
- **Completion.** `complete()` maps `turn.complete.reason` to `ended` (`answer`, `aborted`, `error`, `refusal`, else `unknown`).
- **Session counters.** Volatile counters: model-switch turns, effort-only turns, cache creation on switch and other turns, and unavailable targets. They are reset on `session.end` (`register.ts`).

Observed limits in the current code (each is a design input, not a defect report for this Story):

1. `startTurn()` clears the record map without counting an unfinished record. A turn that never receives `turn.complete` (for example a crash or an unreported interruption) disappears from the counters silently.
2. `complete()` counts a model-switch turn as `pinned.kind === "profile"` with at least one override. It does not check that the answering model matched the request; a fallback observed mid-turn is recorded only through `lastStep`.
3. `answeringModel` keeps only the last step's model. A turn that mixes models (possible only if a guard is bypassed) cannot be reconstructed.
4. Cache sums are per turn only. There is no per-step record, no time gap, and no record of which step changed effort.
5. `observe()` updates the context estimate in every mode, including MANUAL, while the turn record does not exist. This is a prompt-free number and is not a routing mutation, but it means MANUAL is not strictly empty today.
6. `session.start` does not reset the correlator. Isolation between sessions therefore relies on `session.end` being delivered (unverified; see Section 9).

### 3.2 Band, pane, and command

- **AbovePrompt band** (`band.ts`, `register.ts` `ui.render` with `AbovePrompt`). One row: `Reasoning Router · MODE`, a bounded detail from `describeSummary()` (level, confidence, demand, recommended profile, decision, step note), and three mode buttons. The detail is the latest turn only. Session counters are not shown there.
- **Pane.** The repository has **no pane**. `mod-types.ts` declares only the `AbovePrompt` matcher. The runtime (2.1.335) does declare `$.ui.open({ id })`, `$.ui.focus`, and `$.ui.scroll` for a plugin `Pane` (strings in the installed binary, see 3.3), but nothing here uses them. This is an owner clarification item (D5). This design treats "pane" as the proposed extension, not an existing surface.
- **`/reasoning-router`** (`mode-commands.ts`, `command.run`). `status` prints the mode, the latest turn (`describeSummary`, `describeObservation`, `describeSession`), the last probe, and "A requested override is not evidence of provider-side effort or model." Other subcommands set the mode, arm the probe, or print usage.

### 3.3 Installed Claude Code runtime (evidence)

Only **2.1.335** is installed locally (`~/.config/Claude/claude-code/2.1.335/`). The qualification reference **2.1.330** is not installed here, so nothing below was checked on 2.1.330. Evidence was taken from strings in the installed binary (`strings` output, not executed) and from the plugin declarations in the repository. No Claude Code process was started and no request was sent.

- Plugin events in the binary: `session.start`, `session.end`, `session.compact`, `command.run`, `prompt.submit`, `turn.start`, `turn.step`, `turn.complete`, `ui.render` (matching the adapter's declarations).
- `turn.complete` reason mapping in the runtime: `aborted` if aborted, `refusal` with refusal text, `error` if failed, else `answer`.
- Per-response shape in the runtime includes `toolUses` (name and input), `serverToolUses`, `stopReason`, and `usage`, with `usage` carrying cache creation broken down by ephemeral TTL (`ephemeral_5m_input_tokens` and the 1-hour equivalent). The adapter reads only the flat `cache_*_input_tokens` fields.
- Host-side result and retry events exist: `api_retry` (`SDKAPIRetryMessage`), `model_fallback` / `tengu_model_fallback_triggered`, result fields `num_turns`, `duration_ms`, `duration_api_ms`, `modelUsage` (cumulative per model), `total_cost_usd`, `permission_denials`, and `time_to_request_ms` phases. These are described as SDK/host or `@internal` surfaces. They are **not** declared in the mod hook signatures the adapter uses. Whether a mod can read them is unverified.
- The host exposes `$.model.classify`. Routing observation must never call it (it is an inference call).
- `$.session.messages()` is declared and used (Story 0017). `$.state` is used as the coarse latest-summary store (Story 0014 and 0017).

### 3.4 Qualification infrastructure

- `npm run qualify:claude` (`scripts/claude-desktop/qualify.mjs`): builds the plugin, runs `claude plugin test` against `scripts/claude-desktop/mod-tests/reasoning-router.test.ts`, then runs headless `claude -p` sessions against `fake-messages-api.mjs` on `127.0.0.1` with a dummy key and isolated config. The fake API already accepts `usage` (extra cache and input counts), `answerModel` (fallback), and `unavailableModels`. Scenarios already cover commands without inference, MANUAL, ADVISOR, AUTO effort and model routing, interruption, `/clear` reset, fallback, latch, and `availableModels` substitution.
- Unit tests: `tests/claude-desktop-*.test.ts` (correlation, effort step, profile routing, context, register), `tests/core/*.test.ts`, `tests/architecture-boundaries.test.ts` (import boundaries; any new core file must be classified there).

## 4. Design

### 4.1 Native observation capability inventory (deliverable 1)

Columns: **Mod-visible** means declared in the hook signatures the adapter uses (`mod-types.ts`) and confirmed by the test kit; **Runtime-present** means seen in the installed 2.1.335 binary but not declared for mods; **Status** gives the evidence level.

| Quantity | Source | Mod-visible | Granularity | Status and notes |
|---|---|---|---|---|
| Turn identity | `turn.start.turnId`, `agentId` | Yes | Per main turn | Verified in code and tests. Subagents carry `agentId`; excluded. |
| Prompt admission and correlation | `prompt.submit` + digest | Yes | Per prompt | Existing; digest never persisted. |
| Turn duration | `$.clock.now()` at `turn.start` and `turn.complete` | Yes (derived) | Per turn, wall clock | Derived, not native. Includes waits for tools and the user. Not model latency. |
| Native `duration_api_ms`, `time_to_request_ms` | Host result, `@internal` phases | Runtime-present only | Per turn | Not mod-visible on the evidence. Not used. |
| Completion | `turn.complete.reason` | Yes | Per turn | `answer` / `aborted` / `error` / `refusal` / `unknown`. |
| Interruption | `reason: aborted` | Yes | Per turn | Verified in existing Q9 scenario. A turn whose `turn.complete` never arrives is **unknown**, not interrupted. |
| Errors and retries | `reason: error`; `api_retry` | Error yes; retries no | Per turn | Engine-internal retries are not visible to a mod (unverified). The count of retries is therefore **unavailable**. |
| Requested model and effort | `turn.step` result override | Yes | Per step | Requested only. |
| Recommended model and effort | policy output at step 0 | Yes (own) | Per turn | Policy output, not native. |
| Native (current) model and effort | `turn.step.model`, `effort` | Yes | Per step | Verified. Used for "native changed mid-turn". |
| Answering model | `usage.model` on the step result | Yes | Per step | Verified (fallback detection). The adapter keeps only the last value (Section 3.1, item 3). |
| Effective provider effort | none | **No** | — | Not reported by any surface inspected. It must be labelled "not observed". Requested effort is not provider evidence. |
| Input and output tokens | `usage.input_tokens`, `output_tokens` | Yes | Per step | Verified; per API response. |
| Cache read and creation tokens | `usage.cache_read_input_tokens`, `cache_creation_input_tokens` | Yes | Per step | Verified (flat). Ephemeral 5m/1h breakdown runtime-present, not mod-visible on the evidence. |
| Tool continuations | `toolUses` on response, `stopReason` | Shape present in runtime and test kit | Per step | Not read by the adapter. Usable to count continuation steps without content (names are not stored). Verify in qualification before use. |
| Server-side tool use | `serverToolUses` | Yes | Per step | Existing (advisor guard). |
| Model fallback | answering model ≠ pinned model | Yes (the result only) | Per step | Reason of the fallback is not visible. Only "answered by another model" is observable. |
| Preservation and blocking reasons | policy output | Yes (own) | Per turn | Own output, not native. |
| Session cumulative usage | host `modelUsage`, `total_cost_usd` | Runtime-present only | Per session | Not mod-visible on the evidence. Not used. |

**Per-step versus cumulative, and double counting.**

- The mod sees **per API response** usage on each `turn.step` result. Summing those per turn is correct only if each `turn.step` result corresponds to exactly one API response. A retry inside the engine may produce an extra response with no extra `turn.step` result (undercount), or a mod may see a retried step twice (overcount). Neither is verified. Qualification must check this against the fake API, which can produce a failed or repeated step.
- There is no mod-visible cumulative usage. A cumulative total must be built only by summing per-step values, never by mixing per-step values with a host `modelUsage` total (the host total is cumulative across calls, including subagents and side calls).
- Subagent and auxiliary calls (`agentId` present, compaction summaries, title calls) are outside the main-loop record. Their tokens are not in the observed total. A total must be labelled **main loop only**.
- Each `turn.step` result must be counted once. Duplicate events (same `turnId` and step index) must not add twice; the contract therefore keys step usage by step index, with a duplicate ignored and counted as a diagnostic.

**Effort evidence.** For Claude, the observed effort is always a **requested** value. Story 0014 Section 9 records the documented rule that a top-level effort change invalidates the messages cache and that a per-message effort change may avoid it; neither has been measured here. The contract must use the field name `effortEvidence: "requested"` for Claude and never label it as effective.

### 4.2 Minimal provider-independent observation contract (deliverable 3)

New file (proposed): `src/core/routing-observation.ts`. It imports nothing from `src/adapters/`, `anthropic-*`, `openai-*`, `routing-policy`, `advisor-policy`, or `@anthropic`-style SDKs, and it is classified in `tests/architecture-boundaries.test.ts` as neutral. Model and effort values are **opaque strings** at this boundary: the adapter supplies the catalog ID and the policy effort, and the core only compares and counts them.

```ts
// Proposed. Opaque strings at the boundary; no provider types; no prompt content.
export type ObservationMode = "advisor" | "auto" | "manual"

export type AssessmentFact = {
  status: "assessed" | "abstained" | "not_evaluated"
  abstention?: string          // enum code from the policy, never text
  level?: string               // projection level, for display and continuity only
  confidence?: "medium" | "high"
  reasoningDemand?: string     // enum code
}

export type RecommendationFact = { target: string; effort: string } // opaque

export type AppliedFact = {
  decision: "applied" | "effort_only" | "preserved" | "not_attempted"
  reason?: string              // enum code
  requested?: { target?: string; effort: string }
  effortEvidence: "requested"  // Claude: requested only; never "effective"
}

export type ObservedFact = {
  stepsSeen: number
  stepsWithUsage: number
  stepsOverridden: number
  nativeTarget?: string
  answeringTargets: string[]   // distinct values, bounded
  fallback: "none" | "observed" | "unknown"
}

export type UsageFact = {
  input: number
  output: number
  cacheRead: number
  cacheCreation: number
  complete: boolean            // false when any step lacked usage
}

export type CompletionFact = {
  status: "answered" | "aborted" | "errored" | "refused" | "unknown"
  // "unknown": no completion event was seen; never inferred as interruption.
}

export type TurnObservation = {
  mode: ObservationMode
  correlated: boolean          // false for uncorrelated (only ever used by a future opt-in path)
  eligibility?: string         // enum code
  assessment: AssessmentFact
  recommendation?: RecommendationFact
  applied: AppliedFact
  observed: ObservedFact
  usage?: UsageFact
  completion: CompletionFact
  durationMs?: number          // derived wall clock; optional
}

// Pure, bounded aggregation. Input: observations only. Output: counts with explicit denominators.
export type SessionStats = {
  turnsObserved: number
  turnsCorrelated: number
  turnsEligible: number
  turnsApplied: number
  turnsWithCompleteUsage: number
  completions: Record<CompletionFact["status"], number>
  modelChangeTurns: number     // applied with a target change, answering target matched
  fallbackTurns: number
  usage: { input: number; output: number; cacheRead: number; cacheCreation: number; turnsCounted: number }
  unavailable: Record<string, number> // metric -> count of turns where it was absent
}

export function aggregate(observations: Iterable<TurnObservation>): SessionStats
```

**Rules.**

- `aggregate` is pure and allocation-bounded: it folds observations into counters; it does not keep the observations.
- Denominators are always reported next to each count (Section 4.3). Missing values go to `unavailable`, never to zero.
- Only the Claude adapter creates `TurnObservation`s in this Story. The Anthropic mapping (catalog IDs, the `xhigh` and `max` efforts, the `ANTHROPIC_*` tables) stays in the Anthropic policy and adapter modules.
- Shared core must not depend on Claude SDK types. The adapter converts native events to `TurnObservation` once and then discards the raw event.
- The type set is intentionally smaller than the Desktop `TurnSummary`. The summary remains the band and status source. The contract adds only what the aggregation needs.

**Why these separations.** Assessment, recommendation, applied, and observed are separate because the rest of this project shows that they disagree: Story 0021 separates demand from model choice, and Story 0014 shows that a request can be overridden while the answering model differs.

### 4.3 Session statistics semantics (deliverable 4)

**Scope.** Volatile, opt-in, current session only. Stored as counters in the adapter's process memory, reset on `session.end` and on module reload. Nothing is written to disk.

**Denominators.** Each statistic states its base:

| Statistic | Numerator | Denominator | Missing data |
|---|---|---|---|
| Observed turns | main-loop turns with a `turn.start` while observation is on | — | — |
| Correlated share | correlated turns | observed turns | uncorrelated (MANUAL or no admission) counted separately |
| Eligible share | eligible turns | correlated turns | ineligible reasons counted |
| Applied share | turns with an applied decision (`applied` or `effort_only`) | eligible turns | not attempted and preserved counted |
| Model-change turns | applied turns where the answering target equals the requested target | applied turns | fallback turns counted separately |
| Fallback turns | turns where the answering target differed | applied turns | — |
| Completion mix | count per completion status | observed turns | `unknown` is its own status |
| Cache read ratio | Σ cache read | Σ (cache read + cache creation + input) over turns with complete usage | turns with incomplete usage excluded, count shown |
| Cache creation per switch turn | Σ creation on model-change turns | count of model-change turns with complete usage | shown with n; never compared without n |

**Missing-data behaviour.**

- A missing metric is shown as "not reported" with a count, never as zero.
- A turn with incomplete usage is excluded from the usage sums and counted in `unavailable`.
- `unknown` completion is not interruption and not success.
- Unfinished records discovered at the next `turn.start` are counted as `unknown` completions, not dropped (this fixes Section 3.1, item 1, and is the only change to existing counting behaviour).

**What this must never say.**

- No "savings", "saved tokens", "cost reduction", or "quality" figure. The status text must not contain a number labelled as a saving.
- No success rate. `answer` means the provider completed the turn, not that the task succeeded.
- No effectiveness score, no comparison to a baseline turn set, and no causal wording such as "switching caused more cache writes". Descriptive counts with n only.

**Reset and isolation.**

- Reset on `session.end` (existing behaviour, extended to the new counters), on `/clear` (existing: mode back to MANUAL; observation counters reset as well), and on module reload (volatile, so counters restart at zero).
- Session isolation depends on the host delivering `session.end` and on each session having its own module instance or keyed counters. This is unverified (D8); the design keys nothing by session id unless the host exposes one.

### 4.4 Native UI proposal (deliverable 5)

Principle: show three labelled facts, never blend them: **recommended** (policy), **applied** (what was requested or preserved), **observed** (what the answer reported). Unavailable metrics are shown as "not observed" rather than hidden.

**Band (AbovePrompt, existing row).** Keep one row and one detail line. The detail for the latest turn becomes:

`COMPLEX · HIGH · demand moderate · recommends Sonnet 5.5 / medium · applied: Sonnet 5.5 / medium requested · observed: answered by Sonnet 5.5, cache read 18k / written 2k, 3 steps`

When observation is off, the band is unchanged from 0.4.0. When the answering model is not reported, the text reads `observed: answering model not reported`. The band never shows session totals, to keep the composer uncluttered.

**`/reasoning-router status` (existing text command).** Adds a "Session observation" block only when observation is on:

- observed turns, correlated share, eligible share, applied share (each with its denominator);
- completion mix;
- model-change turns and fallback turns;
- cache read ratio and cache creation per model-change turn, each with n;
- a fixed footer: "Requested effort is not provider evidence. Turn completion is not task success."

**Observation control.** A session command, not persistent configuration: `/reasoning-router observe on|off` (proposal, D2). The state is volatile and defaults to off.

**Pane (deferred, D5).** A `$.ui.open` Pane would give a tabular view. It would be a new surface that the repository has never rendered, that the pinned 2.1.330 was not checked for, and that the owner has not asked for in this form. Recommendation: defer until the text view has been used.

**Visual rules.** No new colour semantics. Labels use the existing `dimColor` and `bold` conventions in `band.ts`. Text is truncated by the existing `wrap: "truncate"`.

### 4.5 Privacy, lifecycle, and modes (deliverable 6)

**Opt-in.** Off by default. Turned on by the session command. Turning it off clears the counters.

**What may be stored (in memory, for the session).**

- counts, durations (derived), token sums, enum codes (completion, decision, reason, abstention, demand, confidence, fallback), and exact catalog model IDs and efforts (already stored today in `TurnSummary`);
- the bounded list of distinct answering target IDs (catalog IDs, at most the catalog size).

**What must never be stored or shown.**

- raw prompt, transcript row, tool input or result, tool names beyond counts, assistant text, error message text (only the enum code), refusal text, credentials, file contents, and the prompt digest beyond the existing in-memory correlation slot;
- any value that the host marks as a credential or account detail.

**External and extra work.** No telemetry, no network call, no host `$.model.classify`, no extra `$.session.messages()` read beyond the one Story 0017 already performs per eligible turn. Aggregation runs on values already produced.

**Persistence.** None. No database, log, export file, or cache. `$.state` stays limited to its existing keys; new counters live in the module closure. Whether `$.state` is persisted by the host is unverified; the design therefore adds **no new `$.state` keys**.

**Lifecycle.**

| Event | Behaviour |
|---|---|
| Opt-in | Counters start at zero; no backfill of earlier turns |
| Opt-out | Counters cleared; no further observation |
| Interruption (`aborted`) | Recorded as `aborted`; counters continue |
| Missing `turn.complete` | Recorded as `unknown` at the next `turn.start` or at `session.end` |
| `session.end` | Counters cleared (with the existing mode reset) |
| `/clear` | Counters cleared; mode reset to MANUAL (existing) |
| Module reload | Counters restart at zero (volatile) |
| Disposal | No cleanup needed beyond clearing the closure; nothing is written |

**Modes.**

| Mode | Observation | Classification | Routing mutation |
|---|---|---|---|
| MANUAL | Off by default. D3 option (a): no turn observation at all in this Story. Option (b): native usage and completion only, uncorrelated, no assessment, no digest | Never | Never |
| ADVISOR | Available when on: recommendation, "AUTO would" decision, usage, completion | Yes (today's behaviour) | Never (today's behaviour) |
| AUTO | Available when on: full record | Yes (today's behaviour) | Only today's Story 0014 and 0021 rules |

MANUAL must stay free of classification and routing mutation. The existing context-estimate update in `observe()` (Section 3.1, item 5) is not extended in this Story.

### 4.6 Cache measurement feasibility (deliverable 7)

**What the native surface supports.**

- Per-step cache read and creation counts, per answering model, with the native model and effort requested at that step. This is enough to compute read/creation ratios per turn and per session.
- Turn-level sums for model-change, effort-only, and preserved turns (already counted in `SessionCounters`).
- Repeated switching: counts of model changes per session and the number of A→B→A sequences, computed from the sequence of answering targets (no content).
- Long-session trend: cache read share by context-estimate bucket (the existing context estimate formula, bucketed; no raw count is shown per bucket with fewer than a minimum n).

**What it does not support.**

- Provider-side cache state (whether a prefix was cached, its TTL, or evictions) is not visible; only the reported counts are.
- The 5-minute versus 1-hour split is runtime-present but not mod-visible on the evidence (Section 4.1).
- Effective provider effort is not reported; an effort change's cache effect cannot be separated from a model change's effect in the same turn.
- Uncontrolled observations cannot establish causation. Context growth, tool-set changes, system prompt changes, compaction, idle gaps, and the first turn of a session each change cache creation.

**Controls the descriptive tables need (all prompt-free).**

- the wall-clock gap since the last main-loop step (from `$.clock.now()`), bucketed, to show TTL-sensitive turns;
- whether the turn is the first main-loop turn of the session;
- whether a compaction occurred (the existing `session.compact` observation);
- the context-estimate bucket at decision.

**Rule.** Every cache table reports n per cell. No cell is compared against another unless both have a minimum n set in the Story's acceptance criteria. No table is labelled as an effect. The Story 0014 model-switch guard and the Story 0021 effort table are not changed to improve these numbers.

**Feasibility verdict.** Descriptive per-turn cache measurement is feasible with the native per-step usage. Causal cache-effect measurement is not feasible from ordinary use; it would need a controlled experiment with paid inference, which is out of scope and not authorized.

### 4.7 Cross-check with Stories 0014 and 0021

- The 0014 model-switch guard (`decideAnthropicProfile`) and the 0021 effort table are called exactly as today. The observation contract consumes their outputs; it adds no input to them.
- The context estimate used by the guard is unchanged. Observation may read it for bucketing but never writes to the guard's inputs.
- The 0014 Section 9 counters become a view over the contract's aggregation. Their values must equal the current counters for the same turns (an acceptance criterion).

### 4.8 Future OpenCode adapter (described only; OpenCode unchanged)

An OpenCode adapter could create `TurnObservation`s from its own hook events, using the same contract, with **no change to OpenCode runtime behaviour in this Story**. Expected mapping, not verified here:

| Field | OpenCode source (to be verified in its own Story) | Expected availability |
|---|---|---|
| Turn identity and correlation | existing `turn` identity logic | likely available |
| Assessment and recommendation | existing `assessTask()` and `recommendOpenAIEffort` / `recommendAdvisorProfile` | available (Stories 0022) |
| Requested effort and model | the AUTO override (exact route) | available; AUTO never changes the model |
| Answering model and effort | response metadata | **unverified**; mark unavailable until checked |
| Usage and cache | SDK response usage | **unverified**; mark unavailable until checked |
| Completion and interruption | session events | **unverified** |
| Retries and fallback | not inspected | mark unavailable |

Until verified, the OpenCode adapter reports every unverified field as unavailable. The aggregation stays provider-independent.

## 5. Architecture review (ADR 0002 decision 8)

| Item | Assessment |
|---|---|
| Shared responsibilities | New: pure observation contract and aggregation in `src/core/routing-observation.ts`. No change to assessment, `classify()`, or policies |
| Provider-specific responsibilities | Claude adapter converts its events to contract facts; Anthropic model IDs and efforts stay in the Anthropic modules and the adapter |
| Platform-specific responsibilities | Desktop: event capture, session command, band and status text |
| Required native capabilities | No new capability. Existing `turn.start`, `turn.step`, `turn.complete`, `prompt.submit`, `session.*`, `command.run`, `ui.render`, `$.clock.now()`, `$.state` |
| Behaviour when unavailable | Fail-open: an observation error is caught at the same boundary as today (`observe()` try/catch) and never changes the response |
| Compatibility for existing users | No change to routing in any mode. Observation off by default. No `userConfig` change. Display change only when on |
| Import boundaries | New core file classified as neutral in `tests/architecture-boundaries.test.ts`; must not import policy or adapter modules |

## 6. Impact by policy

| Policy | Impact |
|---|---|
| Claude AUTO | Optional observation; routing identical (qualified by a no-change scenario) |
| Claude ADVISOR | Optional observation; "AUTO would" already shown |
| Claude MANUAL | No observation in this Story (D3 a) |
| Claude effort-only and profile | None to routing |
| OpenCode AUTO and ADVISOR | None (Section 4.8 is description only) |

## 7. Acceptance criteria (proposed)

1. **AC1 — No routing change.** With observation on and off, every serialized request (model, effort, and the rest of the body) is identical for the same scenario, in MANUAL, ADVISOR, and AUTO. A negative control (an observation hook that changes the request) must fail this check.
2. **AC2 — Contract purity.** `src/core/routing-observation.ts` has no import of Claude SDK, Anthropic catalog, policy, or adapter modules; the import-boundary test passes with the new file classified.
3. **AC3 — Aggregation correctness.** Unit tests cover: multi-step usage sums; cache creation and read sums; duplicate step events counted once; missing usage marked unavailable, not zero; model fallback counted; interruption and missing completion kept distinct; session reset; opt-out clears counters; denominators reported.
4. **AC4 — Counter equivalence.** The existing Story 0014 session counters equal the new aggregation's values for the same turns.
5. **AC5 — Display.** Band and status text show recommended, applied, and observed separately; unavailable metrics are labelled "not observed" or "not reported"; no savings, success, or quality wording appears (test on the rendered strings).
6. **AC6 — Privacy.** No test fixture or output contains prompt text, tool result, or refusal text; the observation state holds no string longer than the bounded enum/ID set (test on the state object).
7. **AC7 — Lifecycle.** Reset on `session.end`, `/clear`, and opt-out; no `$.state` keys added; nothing written to disk.
8. **AC8 — Repository checks.** `npm test`, `npm run typecheck`, `npm run build`, `npm run qualify:claude` on the available Claude Code binaries (2.1.335 locally; 2.1.330 when obtained), and `git diff --check`.
9. **AC9 — Documentation.** The Story records what was verified and what was not; architecture and roadmap state that observation has no routing effect and that cache effects are not measured causally.

## 8. Validation plan (deliverable 8)

Reuse first; add a harness only if a required fixture cannot be expressed in it.

**Unit tests (existing files extended, one new core test file).**

| Fixture | Where | Existing support |
|---|---|---|
| Multi-step usage aggregation | `tests/core/routing-observation.test.ts` (new), mod test | adapter `observe()` tests; mod test kit returns `usage` per step |
| Cache accounting (read, creation, ratios) | core test; `claude-desktop-correlation.test.ts` | `usage` option in fake API |
| Duplicate events | core test (same turn and step index twice) | step index in test kit `turn.step` |
| Missing metrics (no usage, no model) | core test; adapter test | mod test kit returns no usage |
| Model fallback | existing Q-scenario "a different answering model stops routing" (`qualify.mjs`) | `answerModel` option |
| Interruption | existing Q9 scenario; new unit test for unknown completion | `aborted` reason in mod test |
| Session isolation and reset | existing `session.end` mod test; add a second `session.start` check | `session.start` in mod test kit |
| Opt-in and opt-out | new mod test on the session command text and counters | `command.run` in mod test kit |
| Unchanged routing | new qualification scenario: same prompt with observation on and off, asserting identical serialized bodies (`fake-messages-api.mjs` records them) | existing request assertions |

**Qualification (`npm run qualify:claude`).** Add scenarios to the existing `SCENARIOS` list: observation on in AUTO (routing unchanged, status shows denominators), observation on in ADVISOR (no change), MANUAL with observation requested (no change, no classification), and the unchanged-routing pair. Keep negative controls meaningful: a build where observation changes the request must fail the pair check.

**Not needed.** No new harness. No paid inference. No provider request.

**Evidence labels.** Each result states which kind it is: static inspection, mocked unit test, local fake-API qualification, or provider-observed (not applicable here).

## 9. Risks

- **Undercounting by the engine's retries.** Usage inside an engine retry may never reach a `turn.step` result. Mitigation: state "main loop, per reported step" in every total; test with the fake API's failure modes before claiming a total.
- **Double counting.** Per-step values must not be mixed with host cumulative totals. Mitigation: only per-step sums; no host totals in the contract.
- **Session isolation.** Unverified that two sessions never share the closure, and that `session.end` always arrives. Mitigation: D8; the status text names the session scope.
- **Desktop UI drift.** The band row is already dense. Mitigation: no new row; detail-line only.
- **Misreading observations as effectiveness.** Mitigation: fixed footer text; no score; n on every cell.
- **Mod-visible fields not confirmed.** `toolUses`, `stopReason`, and ephemeral cache breakdown are runtime-present; their mod visibility on 2.1.335 is not confirmed by a run. Mitigation: a Gate 2 check with the fake API only, if authorized (D7).
- **2.1.330 not installed locally.** Qualification on the pinned reference cannot run here until the binary is available. Mitigation: state it; do not claim 2.1.330 results.
- **Scope creep toward LLMOps.** Mitigation: the non-goals list; the contract has about ten fields.

## 10. Owner decisions requested at Gate 1

| # | Decision | Options | Recommended |
|---|---|---|---|
| D1 | Scope | (a) observation only, with the contract and text display (Sections 2, 4); (b) add a Pane now | (a) |
| D2 | Opt-in mechanism | (a) session command `/reasoning-router observe on\|off`, volatile, default off; (b) a persistent `userConfig` field | (a) — no persistent configuration (Story 0021 allowed no new field) |
| D3 | MANUAL observation | (a) none in this Story; (b) native usage and completion only, uncorrelated, no assessment | (a) — MANUAL stays strictly unobserved |
| D4 | Display | (a) band detail for the latest turn (recommended, applied, observed) and status text for session totals; (b) a new band row for totals | (a) |
| D5 | "Pane" | (a) defer any native Pane; the repository has none (Section 3.2); (b) build a Pane now (`$.ui.open`, runtime-declared on 2.1.335, unverified elsewhere) | (a) — please confirm this matches your intent |
| D6 | Subagent and auxiliary calls | (a) excluded and labelled main loop only; (b) attempt attribution | (a) |
| D7 | Mod-visibility check | (a) authorize a Gate 2 check using the fake API only, to confirm which step fields (`toolUses`, `stopReason`, cache breakdown) the mod receives on 2.1.335; (b) skip and keep the fields out | (a) — no paid inference, no provider request |
| D8 | Session identity | (a) rely on `session.end` and per-module counters, documented as unverified; (b) a session check before release | (b) if a 2.1.335 check is possible, else (a) with the caveat |
| D9 | Cache reporting | (a) descriptive tables with n, no causal labels, no thresholds set now; (b) add thresholds now | (a) |
| D10 | Effort wording | (a) "requested" for Claude, never "effective"; (b) present both | (a) |
| D11 | Release | (a) no release in this Story; a plugin release for the display is authorized separately; (b) release with the Story | (a) |
| D12 | Scope of 2.1.330 | (a) qualify on 2.1.330 when the binary is obtained, else state it as not run; (b) qualify on 2.1.335 only | (a) |

## 11. Gate status

- **Gate 1:** APPROVED by the owner on 2026-12-10, with D1–D12 as recommended.
  - Approval covers the design and the decisions only.
  - D7 (recommended option a) and D8 (option b, if a check is possible) describe Gate 2 checks; they run only under a Gate 2 authorization.
- **Gate 2:** AUTHORIZED by the owner on 2026-12-10 for the implementation in Section 13. Acceptance and delivery still need separate authorization.
- **Acceptance and delivery:** require separate owner decisions.

## 12. Evidence boundary and unverified items

**Verified by repository reading.** The adapter's observation code, the `TurnSummary` and counter shapes, the status text, the band detail, the qualification scenarios, and the fake API options (Sections 3.1 to 3.4).

**Verified by strings in the installed 2.1.335 binary (not executed).** Event names, the `turn.complete` reason mapping, the per-response shape with `toolUses` and `usage`, the ephemeral cache fields, host result and retry fields, and the Pane API names (Section 3.3).

**Not verified.**

- Any mod-visible field beyond those declared in `mod-types.ts` (D7).
- Whether engine retries produce extra usage that no `turn.step` result reports.
- Session identity and `session.end` delivery across sessions.
- Whether `$.state` is persisted by the host.
- Behaviour on 2.1.330 (not installed here).
- Provider cache behaviour, effective effort, latency, cost, and task quality.
- OpenCode runtime capability (Section 4.8 is a hypothesis).

**Repository state.** This design is in an isolated worktree on branch `claude/intelligent-galileo-af3a22` based on `origin/main` `24fdc05`. No file other than this Story was changed.

## 13. Gate 2 implementation record (2026-12-10)

Authorized: implementation and local validation. Not done: commit, push, merge, installation, release, Claude Code 2.1.330 qualification (binary absent), paid inference.

**Changes.**
- `src/core/routing-observation.ts` (new, neutral): `TurnObservation`, `SessionStats`, `foldObservation`, `aggregateObservations`, `cacheReadRatio`. No provider, SDK, or adapter import.
- `src/adapters/claude-desktop/turn-correlation.ts`:
  - opt-in `setObserving` and `observation` (undefined when off, the default);
  - a turn folds into the counters at `turn.complete`;
  - an unfinished record replaced at the next `turn.start` folds as `unknown`;
  - a duplicate step index (`turn.step` index) is counted once, as `duplicateSteps`;
  - `reset()` clears the counters and turns observation off.
  - Routing, guards, pins, and the Story 0014 counters are unchanged.
- `src/adapters/claude-desktop/mode-commands.ts`: `/reasoning-router observe on|off`; observed text per latest turn; a session block with denominators; the argument hint now lists `observe on|off`.
- `src/adapters/claude-desktop/band.ts`: the band detail adds the observed fact only while observation is on.
- `src/adapters/claude-desktop/register.ts` and `mod-types.ts`: wiring, and `index` on `turn.step` (existing mod test kit field).
- `tests/architecture-boundaries.test.ts`: the new core file is classified neutral.
- `tests/claude-desktop-register.test.ts`: the registered argument hint updated.
- New tests: `tests/core/routing-observation.test.ts` (aggregation) and `tests/claude-desktop-observation.test.ts` (adapter, display, reset, MANUAL, ADVISOR, duplicates, fallback, unknown completion).
- `scripts/claude-desktop/qualify.mjs`: two scenarios. `0023 observation leaves AUTO requests unchanged` compares serialized requests with and without observation in the same session setup. `0023 observe on and off` checks that the commands send nothing.

**Deviations from the design, recorded.**
1. Usage sums include every reported step, not only turns with complete usage. Turns with some missing usage appear in `turnsPartialUsage`; turns with none appear in `turnsWithoutUsage`. This keeps the Story 0014 counters equal to the observation counters (AC4).
2. The session command was added to the registered argument hint. Its description is unchanged.
3. Session-end does not fold unfinished turns; the counters are cleared anyway.

**Validation (local; no paid inference).**

| Check | Result |
|---|---|
| `npm run typecheck` | Pass |
| `npm test` | 264 of 264 pass |
| `npm run build` | Pass |
| `npm run qualify:claude` on Claude Code 2.1.335 | Pass: plugin validate, 12 of 12 engine-level mod tests, and all scenarios including the two new ones (exit 0) |
| `git diff --check` | Pass |

**Negative control (run 2026-12-10).** A copy of the built plugin in a temporary directory was changed so that the AUTO request effort becomes `low` whenever observation is on. The unchanged-routing scenario was run against it with `RR_PLUGIN_DIR` and `RR_ONLY`. It failed as intended: `NOT serialized claude-sonnet-5-5/low equals observation-off claude-sonnet-5-5/medium`. The temporary copy was deleted. The full unmutated qualification was then rerun and passed (26 checks, exit 0), which restored the passing report.

**Not validated.**
- Claude Code 2.1.330: not run. The qualification reference was changed to the installed 2.1.335 (`REFERENCE_VERSION` in `scripts/claude-desktop/qualify.mjs`), and the full qualification passed on 2.1.335 with `referenceVersion` 2.1.335. Other documents still name 2.1.330 as the embedded reference; that is not changed here.
- Desktop rendering of the band and the status text (owner-led check after any release).
- The mod-visibility questions in Section 12 (D7) and the session-identity question (D8). No check was run.
- Provider behaviour, cache effects, cost, latency, and task quality.

## 14. Closure and Claude Desktop 0.5.0 release candidate (2026-12-10)

### 14.1 Verified repository state

- `origin/main` is `9fd5609` (merge of PR #48). Story 0023 implementation commit `a11677a` is an ancestor of it.
- The story branch was deleted locally and on origin, with owner authorization. The worktree was moved to a branch based on `origin/main` for this release work.
- Release candidate branch: `release/claude-desktop-0.5.0`, based on `origin/main` `9fd5609`. Changes are uncommitted and await owner approval.

### 14.2 Review of the evidence gaps

| Area | Evidence | Status |
|---|---|---|
| Opt-in and opt-out | Unit tests (`tests/claude-desktop-observation.test.ts`); scenario `0023 observe on and off` | Passes. Off by default is verified by a unit test |
| `/clear` and session end | Unit test `reset`; scenario `0023 /clear clears the session observation` (added for 0.5.0) | Passes locally on 2.1.335 (fake API). Session end on a real Desktop session not verified |
| Session isolation | `session.start` does not reset the correlator; `session.end` does (`register.ts`). Counters are per module instance | Not verified across concurrent sessions in one process. Desktop owner check item (see 14.6). Not a release blocker: it affects counts, not routing |
| Missing and partial usage | Unit tests: `turnsWithoutUsage`, `turnsPartialUsage`, `turnsWithoutAnsweringModel` | Passes. Whether the host omits usage on error paths is unverified |
| Duplicate step accounting | Unit test with the same step index twice | Passes. Whether the host ever repeats a step index is unverified |
| Observation errors do not affect routing | Observation calls in `turn.step` are inside `try`. In 0.5.0 the folding of a finished or unfinished turn is also fail-open (`foldRecord`) | Code inspection and a `tsc` check. No test forces an exception; this gap is recorded and is not a blocker |
| Privacy | Statistics hold numbers and enum codes only (`routing-observation.ts`). `answeringModel` (up to 128 characters) is pre-existing in the turn summary and is not new storage | Code inspection. No prompt, transcript, tool, or credential text is stored or printed by the new code |
| MANUAL unchanged | No record is created in MANUAL, so no statistics. Scenarios `Q7` and the unit test for MANUAL pass. `observe()` still updates the context estimate in MANUAL, as it did before Story 0023 | Passes. The pre-existing context-estimate update is noted, not changed |

**Release blockers identified:** none. The open items above are verification items for the owner-led Desktop check, not defects in the release.

### 14.3 Changes for 0.5.0 (uncommitted)

- `src/adapters/claude-desktop/turn-correlation.ts`: `foldRecord` is fail-open. A folding error clears the statistics only. Accumulators are removed on every path.
- `scripts/claude-desktop/qualify.mjs`: scenario `0023 /clear clears the session observation and resets to MANUAL`.
- `packaging/claude-desktop/reasoning-router/.claude-plugin/plugin.json`: version `0.5.0`.
- `CHANGELOG.md`: section `Claude Desktop plugin 0.5.0 — release candidate (not yet released)`.
- `README.md`: installation paragraph, observation paragraph, status sentence.
- `docs/roadmap.md`: row 9p (Story 0023).
- `docs/stories/0023-routing-observability.md`: this section.

No routing policy, classifier, guard, `userConfig`, or OpenCode file changed.

### 14.4 Validation on the release candidate

| Check | Result |
|---|---|
| `npm test` | 264 of 264 pass |
| `npm run typecheck` | Pass |
| `npm run build` | Pass |
| `npm run qualify:claude` on Claude Code 2.1.335 (installed) | PASSED, 27 checks, exit 0, with `referenceVersion` 2.1.335 |
| `claude plugin validate` on the built 0.5.0 folder | Passed |
| `git diff --check` | Pass |
| Negative control | Passed earlier (Section 13). Not rerun for 0.5.0 |

Build artifact (`dist/claude-desktop/reasoning-router`, local, not installed):

| File | SHA-256 |
|---|---|
| `hooks/register.js` | `6b30ac15b656501b55ba168f03282d6c008c860ad7f23af5020ed08856b49959` |
| `.claude-plugin/plugin.json` | `331f0873d8b20f90ab68a198e099845fc7efa67d5826ab241c102627e622b0dc` |
| `hooks/hooks.json` | `f36f3680952a0408d76eb9cb71c0fd250b65ef8aded0dd56565f8ec71e07aa06` |
| `types/index.d.ts` | `822df3e9ce0402ef1af5d1a04419dfb93e18cd9c6b1e2c53cb2cfa7e00929a3c` |

Not validated: Claude Code 2.1.330; Desktop rendering and the real session lifecycle; provider behaviour; cache, cost, latency, and quality.

### 14.5 Installation and rollback plan (not executed; needs owner approval)

Current installed state (unchanged): marketplace `reasoning-router-standalone` at `~/.local/share/reasoning-router/claude-desktop/`, `marketplace.json` source `./0.4.0/reasoning-router`, read-only folders `0.1.3` to `0.4.0`, with `PROVENANCE.json` in each.

Steps, in order, each waiting for approval:

1. Commit the release candidate on `release/claude-desktop-0.5.0`, open the version-bump PR, and merge it to `main` (owner authorization).
2. Build from a clean clone of `main`: `npm ci && npm run build:claude`, then `npm run qualify:claude` on that build against the installed 2.1.335.
3. Create a new read-only folder `~/.local/share/reasoning-router/claude-desktop/0.5.0/reasoning-router` from the clean build. Write `PROVENANCE.json` with the hashes in 14.4.
4. Back up the Claude configuration (settings, installed plugins, known marketplaces, marketplace.json) to `~/.local/share/reasoning-router/claude-desktop-config-backup-<date>-pre-0.5.0/`.
5. Set `source` to `./0.5.0/reasoning-router` in `marketplace.json`, then run `claude plugin update reasoning-router@reasoning-router-standalone`.
6. Owner Desktop check (14.6). Keep `0.4.0` read-only.

**Rollback:** restore `marketplace.json` `source` to `./0.4.0/reasoning-router` and run `claude plugin update` again. A downgrade through `plugin update` is untested. The fallback is to restore the backed-up configuration files. Do not delete any read-only folder.

### 14.6 Minimal owner-led Desktop verification

1. The plugin loads: `/reasoning-router status` reports version-consistent behaviour and no error after a new Code tab session.
2. Existing controls remain: the band mode buttons (MANUAL, ADVISOR, AUTO) work, and MANUAL is still the default.
3. `/reasoning-router observe on` replies with the observation confirmation.
4. After one ordinary turn in ADVISOR or AUTO, `/reasoning-router status` shows the observation block with denominators, and the band shows the observed fact for the latest turn.
5. `/reasoning-router observe off` replies with the clearing confirmation, and `status` no longer shows the block.
6. Optional: `/clear` after observation on removes the block and returns the mode to MANUAL.

No artificial paid inference is required. Ordinary subsequent usage is enough for the first product evaluation.

### 14.7 Scope exclusions honoured

No cache-aware routing, classifier heuristics, dynamic model switching, persistent telemetry, statistics Pane, semantic classification, OpenCode change, or new dependency was added.
