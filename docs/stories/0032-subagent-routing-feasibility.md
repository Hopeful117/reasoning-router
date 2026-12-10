# Story 0032 — Subagent routing feasibility

**Status:** GATE 1 APPROVED for investigation (2026-12-10, D1–D3 as recommended, Section 8). Investigation completed locally (Section 10): **Recommendation R0 (status quo)**; merged via PR #67 (`d3c71e9`). **Closed with R0 — confirmed by the owner (Story 0033, D0, 2026-12-10).** No implementation, measurement with inference, dependency change, installation, or release is authorized. Candidate approved as a Story by owner decision D4 of [Story 0031](0031-dynamic-routing-feasibility.md) (2026-12-10).
**Reference revision:** `origin/main` `c7ee2ef` (PR #65, Story 0031 closure).
**Related:** [Story 0013](0013-claude-desktop-native-adapter-foundation.md) (subagent turns excluded), [Story 0014](0014-anthropic-model-effort-routing.md) (`agentId` excluded; D6 pinning), [Story 0031](0031-dynamic-routing-feasibility.md), [ADR 0001](../decisions/0001-claude-desktop-second-platform.md), [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md).

## 1. Problem

Claude Code runs subagents (delegated work with their own context window). The Desktop mod currently excludes every subagent step and turn: `turn.start`, `turn.step`, `turn.complete` and `session.compact` with `agentId` present are passed through unchanged (`src/adapters/claude-desktop/register.ts`, lines 208–262; `turn-correlation.ts` lines 273, 370, 401, 458).

Story 0031 found that intra-turn routing of the main loop is structurally costly: a model switch forfeits the main-loop cache and drops thinking blocks, and no reliable in-turn difficulty signal exists. A subagent has its **own** context. Routing it would not change the main loop's cache, which makes subagent routing the one intra-turn candidate Story 0031 did not rule out.

The question for this Story is therefore narrow: **can a subagent's model or effort be chosen by the mod, from information the mod can reliably observe, without changing the main loop or the user's prompt?**

## 2. Current behaviour (code inspection)

- Subagent steps and turns are passed through (`agentId` present). No record is created, no decision is made, no observation counter changes.
- Story 0013 and Story 0014 both exclude subagents by construction: "subagent steps are excluded" (Story 0013 observation), "a subagent step left untouched" (Story 0014 qualification).
- Feasibility note `docs/feasibility/claude-desktop-native-feasibility.md` line 18: `agentId` is absent on the main loop and present for subagents and teammates. Whether side requests raise `turn.step` is **unknown** [U].

## 3. Open questions (to be answered by investigation, not assumed)

| # | Question | Why it matters | How to answer (no paid inference) |
|---|---|---|---|
| Q1 | Does a subagent raise `turn.start` and `turn.step` with `agentId` set, and is the `agentId` stable across its steps? | Determines whether a per-subagent decision is possible at all | Read the native contract (Claude Code 2.1.335 bundled declarations); local fake-API run with a subagent |
| Q2 | Is the subagent's prompt text visible to the mod at `turn.start`? | Classification needs input; the prompt is written by the parent model, not the user | Same run; check `turn.start` payload fields |
| Q3 | Is the `model` and `effort` in a subagent `turn.step` rewritable by the mod, as in the main loop? | Without rewrite, nothing can be routed | Local fake-API run: rewrite and observe the serialized request |
| Q4 | Does a subagent's model already come from a native setting (per-agent model field)? If so, which one wins, and does the mod's choice override it? | A native choice must not be silently overridden (governance) | Read native subagent configuration in the runtime; test precedence locally |
| Q5 | Can a subagent step be attributed to its parent turn and to the user's request? | Attribution for observation and for any decision based on the user's request | Local run; check the parent-child identifiers the contract exposes |
| Q6 | Do subagent turns share the main loop's prompt cache? | If they do, a subagent model switch could affect the main loop; if not, the cache argument holds | Documented cache semantics (Story 0014) and a local observation only; provider cache is **not** measured here |

Each question is answered by reading the contract or by a local fake-API run. None requires a live provider call.

## 4. Candidate decision rules (not proposed for approval)

Only if Q1–Q5 are answered favourably. Recorded here as options, not as a rule:

- **R0 (status quo).** Subagents pass through unchanged. No change. This stays the default.
- **R1 (effort-only for subagents).** Rewrite effort on subagent steps only, on the native model. Requires the same qualification as Story 0014's effort-only path.
- **R2 (model and effort for subagents).** Full profile on subagent steps, decided per subagent. Higher risk: a model choice made by the mod on work the user did not directly request.

The subagent's input is not the user's prompt. Any rule based on its text is a new classification input and needs its own ADR-level review under ADR 0002 (the shared classifier is provider-independent and reads only the user request and bounded conversation).

## 5. Safety and invariants

- No change to the main loop: its turn pinning (D6), guards and catalog stay as they are.
- A native subagent model setting is never overridden without an explicit, owner-approved rule (Q4).
- Fail open: any unknown attribution, missing `agentId`, or unknown effort passes through unchanged.
- `max`, Fable and non-catalog IDs are excluded, as for the main loop.
- MANUAL and ADVISOR unchanged. AUTO scope may only be extended by a separate Gate 2.
- No persistence, telemetry, or additional inference.
- Platform isolation: OpenCode is not affected. Any change is Claude Desktop only.

## 6. Scope and non-goals

**In scope (for a later, separately approved Gate 2 only):** nothing is in scope for implementation by this proposal.

**Investigation scope (if this proposal is approved):** Q1–Q6 answered by reading the bundled contract and by local fake-API runs under `npm run qualify:claude`-style isolation, with a negative control. Results recorded in this document.

**Non-goals:**
- Live paid inference, provider cache measurement, or cost claims.
- Any change to the main loop, catalog, guards, or `max`/Fable policy.
- Any shared-classifier change.
- Dynamic intra-turn routing for the main loop (closed by Story 0031).
- OpenCode changes.

## 7. Acceptance criteria (proposed, for the investigation)

1. Q1–Q6 each answered with evidence type stated (contract reading, local fake-API run, or unknown).
2. A recommendation among R0, R1 and R2, with the evidence it rests on.
3. No production code, dependency, version or release change in the investigation.
4. If any question stays unknown, it is recorded as a blocker for R1 or R2, not assumed.

## 8. Owner decisions (approved 2026-12-10)

- **D1 (approved).** Investigation scope in Section 6 (Q1–Q6, local runs only, no paid inference).
- **D2 (approved).** The subagent's prompt is not classified in the investigation phase. Any text-based rule needs a separate decision.
- **D3 (approved).** R0 (status quo) stays the default until the investigation recommends otherwise.

## 9. Limitations of the proposal

- Written from code inspection and the existing feasibility notes. Superseded in part by Section 10.

## 10. Investigation results (2026-12-10, local only, no paid inference)

**Method.** A throwaway probe mod (outside the repository, not committed) was loaded with `--plugin-dir` into headless Claude Code 2.1.335 (`-p`, stream-json), with `enabledPlugins` set for the probe in an isolated `HOME`. A local scripted Messages API on `127.0.0.1` returned a tool call to the `Agent` tool on the main loop, which launched one subagent; it answered with text. Everything was local: a dummy key, no paid inference, no cache observation. Two harness constraints shaped the method: the mod sandbox forbids `node:` imports and `fetch`, so the probe could not log events directly. The observation channel was therefore the request body the API received.

**Results by question.**

| # | Result | Evidence type |
|---|---|---|
| Q1 | **Observed.** Subagent steps reach `turn.step` with `agentId` set; the main loop reaches it with `agentId` absent. A rule keyed on `agentId` selected different effort for the two. | Local run (rewrite observed at the API) |
| Q2 | **Not established.** Whether the subagent's prompt is visible to the mod at `turn.start` was not tested; `turn.start` is excluded by the adapter for subagents. The probe did not read it. | Not tested |
| Q3 | **Observed at the API boundary, for effort and model.** A subagent-only rewrite of `effort` (to `low`) and of `model` (to `claude-haiku-5-5`) reached the request the API received. The main loop stayed on `claude-opus-5-5` at `high` in the same run. Main-loop rewrites were unchanged. | Local run |
| Q4 | **Partly observed, not resolved.** In this run the subagent's native model was the parent's (`claude-opus-5-5`), with no per-agent setting in the probe. Whether a native per-agent model setting exists and which one wins over a mod rewrite was not tested. A mod rewrite did override the native subagent model in this run. | Local run; precedence with a configured agent model not tested |
| Q5 | **Observed, with a caveat.** A subagent step has a `turnId` different from the `turnId` of the latest main-loop step in the same run. Whether the subagent's `turnId` maps to the user's turn is not established. | Local run |
| Q6 | **Not established.** The fake API returns zero cache tokens, so the probe says nothing about provider cache sharing. Measuring it needs paid inference, which is not authorized (D3 of Story 0031). | Not measurable locally |

**Technical feasibility versus reliable signal.** The rewrite of a subagent step is technically feasible (Q1, Q3). That does not give a routing basis. Per D2 the subagent's prompt is not classified, and no other reliable per-subagent signal was identified (the step exposes only `turnId`, `index`, `model`, `effort`, `agentId`). A rule that rewrites subagent steps without a signal would be an unjustified routing decision.

**Recommendation.**
- **Stay on R0** (status quo, D3). Nothing in this investigation justifies R1 or R2 as a routing rule.
- Technical rewrite of subagent steps is confirmed locally. It is a capability, not a decision basis.
- R1 or R2 would need: a reliable per-subagent signal (requires a classification decision under D2), resolution of Q4 (native per-agent model precedence), and Q6 (cache sharing, measurable only with owner-authorized inference).
- No Gate 2 is proposed here.

**Limits.**
- Single headless runs with one scripted subagent. Not a sample.
- Local fake API; provider behaviour, cache, cost and quality are not observed.
- The probe is not committed. Its source is kept outside the repository and is not part of this Story's deliverable.
- Claude Code 2.1.335 only.

## 11. Limitations of this investigation

- No production code, dependency, version or release change was made.
- Desktop runtime is not qualified by this investigation.
