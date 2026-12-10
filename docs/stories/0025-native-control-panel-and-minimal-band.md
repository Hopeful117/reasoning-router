# Engineering Story 0025 — Native Control Panel and Minimal Band

**Status:** GATE 1 APPROVED (Increments A and B) 2026-12-10. GATE 2 AUTHORIZED and IMPLEMENTED for Increment A 2026-12-10. Increment A MERGED to `main` as `2b621dc` (PR #52, merge commit). Owner verified the pane in Claude Desktop 0.6.0-candidate on 2026-12-10 (function works; design polish deferred). Increment B IMPLEMENTED and MERGED to `main` as `862be5a` (PR #54); installed side by side as Desktop plugin `0.6.1-candidate`; owner verified in Claude Desktop on 2026-12-10 that the Overview displays correctly for a complex prompt (a preserved, uncertain prompt shows one line, by design). Increments C, C′ and D HELD, no approval.
**Initiative:** Claude Desktop native surface (priority platform). OpenCode runtime and interface unchanged.
**Platforms:** Claude Desktop only.
**Reference revision:** `origin/main` `2b621dc`. Desktop plugin `0.6.0-candidate` (side-by-side with `0.5.1`; release naming is an owner decision).
**Depends on:** [ADR 0001](../decisions/0001-claude-desktop-second-platform.md); [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md); [Story 0013](0013-claude-desktop-native-adapter-foundation.md) (band, no pane at the time); [Story 0014](0014-anthropic-model-effort-routing.md) (requested and effective profile wording); [Story 0017](0017-context-aware-assessment.md) (no context content displayed); [Story 0023](0023-routing-observability.md) (observation, opt-in and volatile).
**Related, not dependent:** [Story 0024](0024-cache-aware-routing.md) (cache-aware routing; its contracts are not assumed here).

## 1. Objective

Replace the information-heavy `AbovePrompt` band with a compact status row, and move the detail into a native Claude Desktop pane. The band shows identity, mode, what the latest turn requested, mode controls and a way to open the pane. The pane holds the routing overview and, later, the other sections.

The Story does not claim efficiency, quality or savings. Turn completion is not task success. Observation stays opt-in and volatile.

## 2. Increments

| Increment | Scope | Status |
|---|---|---|
| **A. Pane foundation and one-row band** | One-row band (identity, mode, requested profile, mode buttons, `Panel ▸`); native pane with Overview; `/reasoning-router panel`; pane closed on `session.end`; observation text moved from the band to the pane. | **Implemented and merged** (`2b621dc`). Owner verified in Desktop. |
| **B. Routing overview and rationale** | Overview split into native, recommended and requested profiles (each labelled); decision and reason; guards (eligibility, abstention, blocked reason, last step). Existing projections only. | **Implemented** on `story/0025-increment-b` (`overviewLines` in `mode-commands.ts`, rendered by `panel.ts`). Validation: `tsc`, `npm test` 285/285, `qualify:claude` PASSED on 2.1.335. Merged as `862be5a` (PR #54). Owner Desktop check passed on 2026-12-10 for a complex prompt. |
| **C. Efficiency section** | Observed counters with denominators from the existing observation contract; model distribution and turn duration as new pure counters. | Held. Needs owner decision. |
| **C′. CLI-reported cost, rate limits and cache warmth** | Via `$.session.usage` / `session.measure`. | Held. Needs owner decision and a Desktop runtime check; may need a manifest or scan change. |
| **D. Activity history and session controls** | Bounded, volatile, session-scoped history of prompt-free turn summaries; existing controls only. | Held. Needs owner decision on size and opt-in. |

## 3. Decisions

- **D2 (seat).** Increment A accepts the `full` seat as the verified seat. `dock` and `widget` are not used. The Desktop seat has not been confirmed beyond what the owner observed in Claude Desktop.
- **D3 (section navigation).** One pane with in-pane buttons. Increment A has only Overview, so no buttons are drawn yet.
- **Reference runtime.** Claude Code 2.1.335 is the local qualification reference. 2.1.330 (pinned by the qualification script) is not installed locally.

## 4. Constraints

- Routing decisions, guards, latches, pins and fallbacks are unchanged. No new input reaches any decision function.
- Band and pane read the same state (`mode`, `latest`, `probe`, `isProbeArmed`) and the same correlator. No duplicated routing logic.
- Rendering is pure: `$.state.get` is used only inside `ui.render`; `$.state.set` is used only in handlers. Pane and band strings never contain prompt text, digests, transcripts, tool output or context content (Story 0017).
- Only the Desktop element allowlist is used (Box, Text, Button, Markdown). No charts, tables, tabs, HTML or CSS inside the pane.
- Desktop-specific rendering and lifecycle stay in `src/adapters/claude-desktop/`. Shared core is not changed.

## 5. Acceptance criteria

Increment A (met, see §7):

1. The band renders one row: identity, mode, requested profile, mode buttons and `Panel ▸`. No rationale text.
2. `Panel ▸` and `/reasoning-router panel` open the pane. A second open does not duplicate it.
3. The pane's Overview labels the latest turn's profile as a request, and ADVISOR text as a recommendation (not applied). It never calls a requested value "effective".
4. An open that is not placed is announced as "waiting for a Claude Desktop surface", not as an error.
5. `session.end` closes the pane.
6. No prompt fixture text appears in any band or pane string. A negative control proves the check can fail.
7. Existing routing expectations are unchanged, except the band text that moved to the pane.
8. OpenCode tests and output are unchanged.

Increment B (to be confirmed before work starts): the Overview shows the three profiles on separate labelled lines, the decision and reason, and the guards, using existing projections only, with no new routing text.

## 6. Validation

Increment A evidence:

- `tsc --noEmit`: pass.
- `npm test`: 279/279 after the merge with `origin/main`.
- `npm run qualify:claude` on Claude Code 2.1.335: PASSED.
- Owner Desktop check: pane works (2026-12-10).

Not validated: the pane path at engine level (the qualification has no Pane test), the seat beyond `full`, and scroll, Escape, theme and reopen as separate checks. Desktop design polish is outside this Story.

## 7. Implementation record

- Commit `c77dc3c` (Increment A) and merge `5661715` into `claude/trusting-visvesvaraya-004f40`; PR #52 merged to `main` as `2b621dc`.
- Files: `src/adapters/claude-desktop/band.ts`, `panel.ts` (new), `mode-commands.ts`, `register.ts`, `mod-types.ts`; tests `claude-desktop-register.test.ts`, `claude-desktop-observation.test.ts`, `claude-desktop-context.test.ts`; `docs/architecture.md`; `packaging/claude-desktop/reasoning-router/.claude-plugin/plugin.json` (version `0.6.0-candidate`).
- Installed as `0.6.0-candidate` beside `0.5.1` (read-only folder, `PROVENANCE.json`). Rollback: set the marketplace source back to `./0.5.1/reasoning-router` and run `plugin update`. The config backup is in `claude-desktop-config-backup-20261210-pre-0.6.0-candidate`.

## 8. Non-goals

- Increments C, C′ and D until the owner decides.
- Persisting any panel state across sessions.
- Writing `userConfig` or any other persistent setting from the panel.
- Desktop design polish (tracked separately).
