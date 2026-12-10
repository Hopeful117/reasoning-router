# Story 0031 — Dynamic routing feasibility

**Status:** FEASIBILITY INVESTIGATION COMPLETED (owner decision D5, 2026-12-10). Owner decisions D1–D5 are recorded in Section 9. This closes the investigation only. It authorizes no implementation, no intra-turn dynamic effort or model change, no paid inference, no installation, no dependency change, no production code change, no commit, push, merge or release. Level A remains a conditional GO for measurement only, not for routing.
**Reference revision:** `origin/main` `3729c9d` (Claude Desktop plugin 0.6.4 via PR #64).
**Reference runtime:** Claude Code 2.1.335 (qualification runtime); documented catalog evidence from Claude Code 2.1.330 ([Story 0014](0014-anthropic-model-effort-routing.md)).
**Related:** [Story 0013](0013-claude-desktop-native-adapter-foundation.md), [Story 0014](0014-anthropic-model-effort-routing.md) (D6 turn pinning, D8 effort-only fallback), [Story 0021](0021-multidimensional-anthropic-routing.md), [Story 0023](0023-routing-observability.md), [Story 0024](0024-cache-aware-routing.md), [ADR 0001](../decisions/0001-claude-desktop-second-platform.md), [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md).

## 0. Terms

- **Level A, dynamic effort:** the effort changes between main-loop steps of one turn, chosen from per-step signals. The model stays fixed.
- **Level B, dynamic model escalation:** the model changes between steps of one turn, upward from the native or pinned model.
- **Level C, adaptive model and effort:** both change between steps of one turn.
- "Dynamic across turns" is not in scope as a new feature. Each new turn already takes a fresh decision at its first step (Story 0014 D6).

## 1. Repository state and turn-pinning audit

Verified state: worktree was clean at `299b94f`. It was moved to detached `origin/main` `3729c9d` (no uncommitted work existed). No branch was created and nothing was committed.

Pinning, as implemented:

| Invariant | Where | Evidence |
|---|---|---|
| Decision taken once, at the turn's first main-loop step | `TurnCorrelator.step()`, `turn-correlation.ts:369–397` | `record.pinned` set when undefined; later steps reuse it |
| Later steps reapply the pinned values; they do not re-decide | same, lines 387–395 | profile → `override` with pinned model and effort; effort-only → pinned effort |
| A native model change mid-turn stops overriding | `turn-correlation.ts:382`, reason `MODEL_CHANGED` | `input.model !== record.stepModel` → `stop` |
| Native `max` or unknown effort stops overriding | lines 385–386 | `EXPLICIT_MAX`, `NATIVE_EFFORT_UNKNOWN` |
| A mode change during a turn does not change it (D6) | `register.ts` comment; `step()` reads `modeAtStart` | Pinned profile completes the turn |
| Only the main loop is routed; subagent steps pass through | `register.ts` `turn.step` (`agentId !== undefined` → `yield* next(e)`) | Subagent routing is not established |
| Model target is never `max` or Fable | `ANTHROPIC_DEMAND_EFFORT`, `anthropic-profile-policy.ts:52–56`; `ANTHROPIC_MODEL_CATALOG` | `xhigh` gated by D4 in `recommendAnthropicProfile` |
| Preserve on any doubt | `decideAnthropicProfile`, `anthropic-profile-policy.ts:161–173` | Non-catalog model → `NATIVE_MODEL_UNSUPPORTED` |
| Model switch needs enabled, available, server-tool-free, context-known, under-limit | `modelSwitchBlock`, lines 175–183 | Otherwise effort-only on native Opus/Sonnet/Haiku 5.5 |
| Failed or refused routed turn disables that target for the session | `complete()`, `turn-correlation.ts:416–419` | `unavailable` set |

Consequence: the current design has no per-step model or effort decision. Every per-step value after step 0 is a copy of the pinned value. Any Level A, B or C feature replaces that invariant and must be a new decision with its own Gate 2.

## 2. Native runtime capability inventory

What the mod contract exposes today (`mod-types.ts`, `register.ts`):

| Signal | Event or API | Available at step k? | Notes |
|---|---|---|---|
| Native model of the step | `turn.step` `model` | Yes, before the step | Read-only in the hook |
| Native effort of the step | `turn.step` `effort` | Yes, before the step | |
| Step index | `turn.step` `index` | Yes | Duplicates counted once (Story 0023) |
| Main-loop vs subagent | `agentId` | Yes | Subagent steps are not routed |
| Previous step usage (`input_tokens`, cache read/creation, `output_tokens`, `model`) | `turn.step` result after `next` | After step k-1 | Context estimate is kept (`contextEstimate`) |
| Server-side tool use seen | `serverToolUses` of previous result | After step k-1 | Sticky `serverToolSeen` |
| Session context window | `$.session.messages({ last: 6 })` | Read once, at turn start only | Not per step; bounded; partial after compaction or resume |
| Prompt text, attachments, origin | `prompt.submit`, `turn.start` | Turn start only | |
| Tool name, tool input, tool result, stop reason of the step | **Not exposed** | No | The step hook exposes no content, no stop reason |
| Thinking blocks | **Not exposed** | No | |
| Model-switch lifecycle hooks | `PreModelSwitch` / `PostModelSwitch` (described in Story 0014) | Session switches only | Story 0014: "These hooks fire for session model switches, not for per-step rewrites." Not usable for per-step decisions |
| Cache warmth, cache TTL, switch cost | Described for `PreModelSwitch` (Story 0014) | Session switch only | Not a per-step signal |

Reliable inside-turn signals are therefore: step index, context size growth from the previous step's usage, and server tool use. Task difficulty, tool failure, and the outcome of an edit are **not** observable inside a turn.

## 3. Reassessment signals

A mid-turn decision would need a signal that changes with task difficulty. Candidates and their assessment:

| Candidate signal | Observable? | Tracks difficulty? | Verdict |
|---|---|---|---|
| Step index (number of loop steps so far) | Yes | Weakly: long loops are common in both easy and hard turns | Insufficient alone |
| Context size growth | Yes | Weakly: grows with tool output volume, not with reasoning need | Insufficient alone; already used as a model-switch guard |
| Server tool use | Yes | Not as a difficulty signal | Already a guard (`SERVER_TOOL_SEEN`) |
| Tool failure or test failure | No | Yes | Not available |
| Stop reason or error from the step | No | Yes | Not available (errors only after the turn ends: `complete()`) |
| Prompt-level assessment at turn start | Yes | Yes, at turn start | Already used (Level 0 per turn) |

Conclusion: no observable per-step signal in the current contract tracks difficulty directly. Any Level A, B or C rule would act on proxy signals, which the project's evaluation rules (Story 0019 D8, Story 0021 D2 "uncalibrated policy hypothesis") do not accept as a basis for routing.

## 4. Levels A, B and C

### Level A — dynamic effort within a turn

- **Mechanics:** a per-message effort system message is the documented cache-preserving form on Opus, Sonnet and Haiku 5.5 with thinking on (Story 0014, Section 5 and the 0.1.3 observation). A top-level effort change invalidates the messages cache (Story 0014, cache notes). The current pinned effort already uses the per-message form via the effort-only path.
- **Technical feasibility:** possible under the contract (the step hook can rewrite `effort`). Rewrites last one step (Story 0014).
- **Missing evidence:** the provider-side cache effect of changing effort between steps of one tool loop is **not established** (Story 0014 L5). A local fake API cannot measure it. Measurement requires paid inference, which needs explicit owner authorization (AGENTS.md).
- **Missing signal:** no proxy for difficulty is observable inside the turn (Section 3).
- **Verdict: CONDITIONAL GO for a measurement only; NO-GO for routing.** The measurement would be a bounded, owner-authorized live evaluation of cache reads and writes with per-step effort changes on one 5.5 model. No routing rule is proposed here.

### Level B — dynamic model escalation within a turn

- **Mechanics:** a model change mid-turn drops thinking blocks that the new model cannot read (Opus 5.5 blocks are unreadable by Sonnet or Haiku 5.5, Story 0014 D6 rationale). Caches are model-scoped: "a model switch has no cache-preserving form" (Story 0014, cache notes). The engine already treats a native model change mid-turn as a stop (`MODEL_CHANGED`).
- **Cost:** the whole conversation is written again into the new model's cache. Story 0014's arithmetic on list prices (not measurement) gives a re-cache cost for a 60K-token context of about the same order as the full step cost. This is an estimate, not a measurement.
- **Signal:** no difficulty signal available inside the turn (Section 3).
- **Verdict: NO-GO.** The cache and continuity cost is structural, the signal is absent, and the existing D6 invariant (pinned profile completes the turn) would have to be relaxed.

### Level C — adaptive model and effort within a turn

- **Mechanics:** combines Level A and Level B. It inherits both B's structural cache loss and the thinking-block problem, plus the absence of a difficulty signal.
- **Verdict: NO-GO.**

### Summary

| Level | Verdict | Blocking reason |
|---|---|---|
| A (dynamic effort) | CONDITIONAL GO for measurement only | Cache effect unmeasured; no difficulty signal inside a turn |
| B (dynamic model escalation) | NO-GO | Model switch forfeits cache and drops thinking blocks; no signal |
| C (adaptive model and effort) | NO-GO | Includes B |

## 5. Strategy comparison

| Strategy | Description | Pros | Cons | Verdict |
|---|---|---|---|---|
| S0. Status quo | Decide once per turn (current, D6) | Cache-safe per turn; simple; observable; tested | Cannot react within a long turn | **Recommended to keep** |
| S1. Per-turn re-decision only | Already the behaviour: a new turn re-decides | Adapts across turns | Already implemented | Keep |
| S2. Within-turn effort-only (Level A) | Per-step effort on a fixed model | Smallest in-turn change | Unmeasured cache effect; no signal | Measure first; no routing |
| S3. Within-turn model escalation (Level B) | Model change in a turn | Could reach a stronger model mid-task | Cache and thinking-block loss; no signal | Reject |
| S4. Subagent delegation | Route a sub-task to another model in a separate `agentId` context | Keeps the main loop cache intact | Subagent steps are not routed by the mod; outcome and cost not established | Not evaluated; needs its own feasibility |
| S5. Reactive restart | End and restart a turn on a stronger model after a failure | Uses a real failure signal | Failure is only seen after the turn ends; repeats the whole cost | Reject for now |

## 6. Safety invariants (must hold for any future Gate 2)

- Pinned per turn, or an explicitly justified replacement with the same guarantees.
- Fail open: any unknown signal preserves the native model and effort.
- Never `max` automatically; never Fable; catalog IDs only.
- Context guard and server-tool guard before any model change.
- Stop overriding on a native model change mid-turn (`MODEL_CHANGED`).
- No persistence, telemetry or inference added for the decision.
- MANUAL and ADVISOR unchanged; AUTO only through the existing opt-in.

## 7. Cache and continuity implications

- Per-turn decisions already change the model at a turn boundary (Story 0014). That boundary is the lowest-cost change point.
- Any within-turn model change forfeits the warm cache and drops thinking blocks the new model cannot read (Level B and C).
- Within-turn effort changes may be cache-preserving on the documented per-message form, but this is unmeasured (Level A).
- Story 0024's cache-aware measurements are the right place to evaluate Level A's cost, if authorized.

## 8. Observation implications

- Step-level counters would be needed to observe any Level A decision: the existing `steps` summary (`seen`, `withUsage`, `duplicates`) does not record effort per step.
- Observation remains opt-in, volatile and prompt-free (Story 0023). Any new counter must keep that.
- No observation change is proposed in this Story.

## 9. Owner decisions (2026-12-10)

The owner approved the following decisions on the Gate 1 proposal:

- **D1 (approved).** NO-GO for Levels B and C.
- **D2 (approved).** Per-turn profile pinning is preserved as the routing invariant. No intra-turn dynamic effort or model change is authorized.
- **D3 (approved, deferred).** Live Level A cache measurements are deferred until Story 0024 Increment 2 is reconsidered. No paid inference is authorized.
- **D4 (approved).** Subagent routing is approved as a candidate for a separate feasibility Story, **Story 0032**. Story 0032 is not yet written and is not authorized for Gate 1 or implementation by this decision.
- **D5 (approved).** Story 0031 is closed as a completed feasibility investigation.

### 9.1 Recorded distinction: technical feasibility versus reassessment signals

- **Technical feasibility.** The mod contract can technically rewrite `model` and `effort` on a `turn.step` (Section 2). This is a statement about the API surface only.
- **Reliable reassessment signals.** No signal observable inside a turn tracks task difficulty (Section 3). Step index, context growth and server tool use are observable but are proxies. Tool outcome, stop reason and errors are not exposed inside the turn.
- **Consequence.** Technical feasibility does not establish a routing decision. Without a reliable reassessment signal, no intra-turn effort or model rule can be justified, so none is proposed.

### 9.2 Level A status

- Level A is a **conditional GO for measurement only**, not for routing implementation.
- The measurement, if later authorized, would compare cache reads, cache writes and cost for per-step effort changes against a fixed-effort control on one 5.5 model. It needs its own Gate 1 and explicit paid-inference authorization, and it is deferred under D3.
- No dynamic intra-turn effort or model change is authorized by this Story.

### 9.3 Preserved invariants

Per-turn pinning (D2), existing routing behaviour, safety guards (context, server-tool, catalog, model-change stop, `max` and Fable exclusions), and platform isolation (OpenCode and Claude Desktop) are unchanged. This Story makes no production code change.

## 10. Acceptance criteria (closure)

1. The verdicts in Section 4 are recorded as the decision (done: Section 9, D1–D5).
2. No routing, adapter, observation, dependency or release change results from this Story (confirmed: documentation-only change).
3. Any Level A measurement needs its own Gate 1 and an explicit paid-inference authorization (D3).
4. Subagent routing proceeds only through Story 0032 (D4), which needs its own Gate 1.

## 11. Limitations

- Static inspection of `anthropic-profile-policy.ts`, `anthropic-effort-policy.ts`, `turn-correlation.ts`, `register.ts` and `mod-types.ts` at `origin/main` `3729c9d`. No tests were run for this document; no runtime observation; no Desktop check.
- The cache cost statements are taken from Story 0014 and are arithmetic on list prices, not measurements.
- The absence of tool or stop-reason exposure is inferred from the mod's declared event and result types, not from an exhaustive runtime audit of the Claude Code mod API.
- Subagent behaviour (S4) was not investigated.
- No file other than this document was changed.
