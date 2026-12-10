# Story 0032 — Subagent routing feasibility

**Status:** GATE 1 PROPOSAL (2026-12-10). Feasibility investigation only. **Not approved.** No implementation, measurement with inference, dependency change, installation, commit to `main`, or release is authorized by this document. Candidate approved as a Story by owner decision D4 of [Story 0031](0031-dynamic-routing-feasibility.md) (2026-12-10).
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

## 8. Owner decisions requested

- **D1.** Approve the investigation scope in Section 6 (Q1–Q6, local runs only, no paid inference).
- **D2.** Confirm that the subagent's prompt is not classified in the investigation phase. Any text-based rule needs a separate decision.
- **D3.** Confirm R0 stays the default until the investigation recommends otherwise.

## 9. Limitations of this proposal

- Written from code inspection and the existing feasibility notes. The bundled Claude Code contract was not re-read for this proposal, and no run was performed.
- The subagent behaviour in Section 2 is inferred from the exclusion code and the Story 0013/0014 statements, not from a runtime observation.
- Whether Claude Code 2.1.335 subagents expose `agentId` as described is a hypothesis under Q1.
