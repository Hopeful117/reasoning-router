# Engineering Story 0026 — Native Panel UX and Usability

**Status:** GATE 1 APPROVED (owner, 2026-12-10, "Accept recommended" for D1–D11; D8 and D9 had no single recommended option and remain open). GATE 2 AUTHORIZED (owner, 2026-12-10, "go ahead with Gate 2") and IMPLEMENTED. MERGED to `main` 2026-12-10 via PR #58 (merge commit `4517e36`). RELEASED in Claude Desktop plugin 0.6.2 (2026-12-10, tag `claude-desktop-v0.6.2` on `6d79f4b`). Owner accepted the recommended answers to D1–D11 (Section 9). Section 12 records the implementation, the owner-authorized candidate installation and the owner's Desktop confirmation. Later sections that say "uncommitted" or "not committed" describe the state when they were written and are kept as history.
**Initiative:** Claude Desktop native surface (priority platform). OpenCode runtime and interface unchanged.
**Platforms:** Claude Desktop only.
**Reference revision:** `origin/main` `671d83c3d866d2350f489cdf608ec9b12b87e7d2` (= tag `claude-desktop-v0.6.1`, peeled commit `671d83c`). Verified 2026-12-10 with `git fetch origin main`; the worktree `trusting-visvesvaraya-004f40` was clean and at that commit before this document.
**Installed Desktop plugin:** `0.6.1` (`~/.local/share/reasoning-router/claude-desktop/0.6.1`, marketplace source `./0.6.1/reasoning-router`, `PROVENANCE.json` source `671d83c`). Earlier candidates `0.6.0-candidate` and `0.6.1-candidate` are still on disk.
**Depends on:** [Story 0013](0013-claude-desktop-native-adapter-foundation.md), [Story 0014](0014-anthropic-model-effort-routing.md) (requested versus effective wording), [Story 0017](0017-context-aware-assessment.md) (no context content shown), [Story 0023](0023-routing-observability.md) (opt-in, volatile observation), [Story 0024](0024-cache-aware-routing.md) Increment 1 (answering-model sequence and gap counters, merged), [Story 0025](0025-native-control-panel-and-minimal-band.md) Increments A–D (merged, released in 0.6.1).
**Related:** [ADR 0001](../decisions/0001-claude-desktop-second-platform.md), [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md).

## 0. Summary

The band is already a usable one-row status surface. The pane is not yet a usable detailed view: it is one undifferentiated scroll column that stacks the Overview, Efficiency, native usage and history in a fixed order, shows the full observation sentence in places, and omits several counters that the observation contract already computes (Story 0024 transitions and gaps, completions, token sums). This Story proposes three sections (Overview, Efficiency, Activity) with in-pane section buttons, clearer empty states, and denominators on every count. It adds no routing input, no new counter semantics in the core, and no new dependency. It changes the Desktop adapter and its static type declaration only.

The proposal is a presentation change. It does not claim savings, speed, quality or task success, and it keeps every routing decision, guard and fallback as it is.

## 1. Current panel audit (deliverable 1)

Evidence: `src/adapters/claude-desktop/band.ts`, `panel.ts`, `mode-commands.ts`, `register.ts`, `mod-types.ts`, `turn-correlation.ts`, `src/core/routing-observation.ts`, and the tests `tests/claude-desktop-{efficiency,history,observation,overview,register}.test.ts`. Read-only in this session; nothing was run on Desktop.

### 1.1 What works and should be kept

| Area | Current behaviour | Keep |
|---|---|---|
| Band | One row: `Reasoning Router · <MODE>`, the latest requested profile (or preserved / recommendation / waiting text), `Manual`/`Advisor`/`Auto` buttons and `Panel ▸`. Long detail removed in 0025 A. | Yes. The band already meets the "quick status" goal. |
| Pane open | `Panel ▸` and `/reasoning-router panel` both call `ui.open` with the same id; a refused open becomes a toast. | Yes |
| Overview text | Built from existing projections (`overviewLines`, `describeConfig`). Native, recommended and requested profiles are on separate labelled lines; requests are labelled "request only; provider effect not verified"; ADVISOR text is "not applied". | Yes; restyle only |
| Lifecycle | `session.end` closes the pane, resets mode, latest, probe and the correlator; history is cleared. | Yes |
| Prompt-free rendering | Summaries hold enums, catalog IDs and counts; the efficiency and history tests check for prompt fixtures. | Yes; extend the check |
| Observation opt-in | `/reasoning-router observe on|off`; observed facts only in the Overview when observing and in the Efficiency section. | Yes |

### 1.2 Findings

| ID | Finding | Evidence | Severity |
|---|---|---|---|
| A1 | The pane is one scroll column in fixed order: Overview, Efficiency (when observing), "Session usage", "Recent turns", footer. There are no sections and no way to reach a part without scrolling past the others. | `panel.ts` `renderPane` | High (the brief's core problem) |
| A2 | The Efficiency block omits data the contract already computes: Story 0024 transition classes and gap buckets, first-turn and compaction counts, completion statuses, input and output token sums, turns without usage and partial usage, model-change cache creation. These appear only in the `/reasoning-router status` text, as one long sentence. | `efficiencyLines` shows five lines; `describeSessionObservation` (status only) holds the rest | High |
| A3 | Efficiency is absent when observation is off, with no line saying how to turn it on. | `renderPane`: `view.observation === undefined` → no section | Medium |
| A4 | "Session usage" is always rendered, with two lines ("not reported", "not shown") even when nothing is known. It reads the host's CLI usage value regardless of the observation switch. | `usageLines`, `readSessionUsage` in `register.ts` | Medium; also an opt-in question (decision D4) |
| A5 | Recent turns reuse the full decision sentence (`describeSummary`), so each row is long and mixes assessment, recommendation, decision and step. `ended` is appended even when observation is off. | `historyLines` | Medium; `ended` is an observed fact (decision D3) |
| A6 | `Routing:` prints the whole catalog with on/off per target and the context limit on every render, in dim text above the history. It is settings text, not turn text. | `describeConfig` | Low |
| A7 | Overview lines are plain `Text`; the labels that separate native, recommended and requested are not visually grouped, so a reader must parse each line. | `overviewLines` → `h(Text)` per line | Medium |
| A8 | The observation switch is a command only. The pane reads observation from the correlator closure, and the command writes no `$.state` key. Desktop re-asks a pane when a state key it reads is written (feasibility report §1.2), so an open pane may show the old observation state until the next state write (the next turn). **Unverified on Desktop.** | `register.ts` `action.kind === "observe"`; `panel.ts` reads `view.observing` | Medium; needs a Desktop check before the fix is designed in detail |
| A9 | `ui.open` is called without `placement`. The Desktop roster is known to keep `full` only (feasibility report §1.2). The default seat for this pane is not confirmed. | `register.ts` `openPanel` | Medium; owner check (decision D7) |
| A10 | The band's four controls and two text runs share one row. Narrow composers may truncate the mode buttons or the requested text. Not verified. | `band.ts` | Low; owner check |
| A11 | Each pane render reads `$.session.usage()` (a host read, not a state write). This is fail-open and allowed by the render rules, but it runs on every re-ask. | `readSessionUsage` | Low |
| A12 | No section state exists, so none of the proposed navigation can be added without a new `$.state` key (see Section 4 and decision D1). | `mod-types.ts` `StateKey`; packaging `types/index.d.ts` `PluginState` | Design constraint |

### 1.3 Test coverage today

- `renderPane` is tested with a fake `h`, so tree structure, prompt-free text and observation-off output are covered (`claude-desktop-efficiency`, `claude-desktop-history`).
- `register.ts` wiring (the `ui.render` hooks, button handlers, `session.end`) is covered only by the register tests and the qualification scenarios; the pane has no engine-level test (Story 0025 §6).
- No test checks that a re-render is triggered after `observe on|off` (A8).

## 2. Native UI capability assessment (deliverable 2)

Source of the element list: the 0025 feasibility report (read-only inspection of the local Claude Code 2.1.335 binary and Claude Desktop 18.35363.2 bundles, 2026-12-10). **Not re-verified in this Gate 1 session.** The `Button`, `Text` and `Box` props below are the ones the repository already uses or the shipped `types/index.d.ts` implies; anything else is marked.

| Element | Status for this Story | Notes |
|---|---|---|
| `Box` (`flexDirection`, `rowGap`, `columnGap`, `key`) | **Used and supported** | Repository uses `flexDirection`, `columnGap`, `rowGap`. |
| `Text` (`bold`, `dimColor`, `wrap: "truncate"`, `key`) | **Used and supported** | Band uses `wrap: "truncate"`. Wrapping of long lines is by the host (not verified for every width). |
| `Button` (`label`, `onPress`, `key`) | **Used and supported** | Band mode buttons and `Panel ▸`. Pressing runs mod code in the handler. Binary evidence also lists `hotkey` and `role: "dismiss"`: **not used, not proposed**. |
| `Markdown` | Available per binary evidence; **not used** | Its tables and code fences are not needed. Plain `Text` is simpler and avoids link handling. Recommend no use (decision D10). |
| `Progress` | Drawn by the engine as `Box`+`Text` on Desktop | Not used. No native bar. |
| `Input`, `Select`, `Svg`, `Link`, `Code`, `Client`, `Shader` | Listed in the Desktop allowlist per binary evidence | **Not proposed**: the pane has no free-text or selection control, and no charts or code view. |
| `Table`, `Tabs`, `Chart` | **Not in the Desktop allowlist** | Tables are simulated with aligned `Text` rows. Tabs are the host's pane tabs (Section 4, decision D1). |
| Multiple panes as host tabs | Supported by the desktop roster (up to 64 panes; host draws the tab strip) | Alternative to in-pane sections (D1). |
| Pane body scroll | Supported (host body scroll; `ui_scroll`) | Long Activity lists scroll; keep each section short anyway. |
| `closeOnEscape` | Used | Already set in `openPanel`. |
| Re-render on state write | Supported: a state write re-asks instances that read the key | Section changes and any observation mirror must be state writes (Section 4, A8). |
| `$.ui.invalidate("ui.render")` | Present in the binary per the feasibility report; **not declared in `mod-types.ts`** | Not proposed. Using it would need a typed declaration and its own verification. |
| Pane `placement` | Desktop keeps only `full` (binary and roster evidence) | Current code passes no placement. Owner check (D7). |

**Verdict.** Everything the three-section design needs is available: `Box`, `Text`, `Button`, state writes for navigation, and host scrolling. No new element type, no tab or table component, and no dependency is required.

## 3. Proposed layouts (deliverable 3)

Text mock-ups; spacing is the host's. Values are illustrative, not measured.

### 3.1 Band (unchanged in structure)

```
Reasoning Router · AUTO   requested Sonnet 5.5 / medium   [Manual] [Advisor] [Auto ✓]  [Panel ▸]
```

The band keeps its one row, its existing texts (requested, preserved, recommends, probe, waiting) and its buttons. No change is proposed beyond what A10 needs after a Desktop check.

### 3.2 Pane frame (all sections)

```
Reasoning Router
[Overview ✓]  [Efficiency]  [Activity]
──────────────────────────────────────
<section body>
```

- The section strip is three `Button`s. The active one carries `✓`, the band's convention.
- The section is held in one `$.state` key (`section`), default `overview`, reset on `session.end`.
- The footer line ("Requests are not evidence of provider effect. Display only.") is shown once, at the bottom of every section.

### 3.3 Overview

```
Mode: AUTO — model and effort per turn for owner-enabled targets

Latest turn                                   (or: "No eligible turn yet." / empty states, §3.6)
  Assessment    HIGH · HIGH confidence · demand high
  Native        Opus 5.5 / high              (what the session had)
  Recommended   Sonnet 5.5 / medium          (what the policy would choose)
  Requested     Sonnet 5.5 / medium          (request only; provider effect not verified)
  Decision      PROFILE — model change requested
  Guards        eligible · no abstention · model switch not blocked
  Last step     override requested (provider effect unverified)
  Steps         2 seen, 2 with override requested
  Observed      answered by Sonnet 5.5 · 2 steps with usage · ended answer   (only while observation is on)

Routing       targets Haiku 5.5 off · Sonnet 5.5 on · Opus 5.5 on · context limit 100000 tokens
```

- The three profiles keep their own labels and are visually grouped under "Profiles" with the label column aligned by using a fixed-width label string.
- The `Requested` line keeps the request-only qualifier; the word "effective" is not used anywhere.
- `Routing` moves to the bottom and is dim, because it describes settings, not the turn (A6).

### 3.4 Efficiency (observation on)

```
Observation: on for this session (volatile). Off: /reasoning-router observe off.

Turns (of 7 observed)     correlated 7 · eligible 6 · override requested 4
                          model change 3 · effort-only 1 · answered by another model 0
Completions (of 7)        answered 6 · aborted 0 · errored 0 · refused 0 · unknown 1
Answering model (of 7)    Sonnet 5.5 4 · Opus 5.5 2 · unreported 1
Duration (of 7)           under 30 s 3 · 30 s–5 min 3 · over 5 min 0 · unknown 1
Tokens (6 with usage, 1 without)
                          input 12,400 · output 3,100
                          cache read 80,000 · written 6,000 · cache read share 93%
Model sequence (of 7)     none 1 · preserved 2 · switch 3 · switch-back 0 · unknown 1
                          written per class: none 0 · preserved 1,200 · switch 4,000 · …
Gap since previous turn   under 5 min 4 · 5–60 min 1 · over 60 min 0 · unknown 2
First turn 1 · compacted before turn 0

Native usage (CLI-reported)   not reported by this Claude Desktop build
```

- Every count carries its denominator (`of N` or `n with usage`). A zero is shown as `0` only when the denominator is known; an unknown value is "not reported", never `0`.
- Cache read share is shown only over turns with usage, with the count beside it.
- No savings, cost, speed or quality word. "cache read share" is a ratio of reported tokens, not an efficiency claim.
- Story 0024 Increment 1 values are shown here, not only in the status text (A2).
- The native usage line appears only here, and shows a cost only if a recognized numeric field exists (decision D4 on its visibility).

### 3.5 Activity (ten-turn history, volatile)

```
Last 3 of up to 10 completed turns, newest first (this session, prompt-free)
1. AUTO · HIGH · requested Sonnet 5.5 / medium · ended answer
2. AUTO · MEDIUM · preserved: already matching · ended answer
3. ADVISOR · LOW · recommends Haiku 5.5 / low (not applied) · ended answer
```

- One line per turn: mode, level, the one decision text, and the end state. The recommendation text is kept only for ADVISOR, where it is the decision.
- Level is the enum (`LOW`, `MEDIUM`, …). No demand driver, no conversation or context content, no correlation field.
- `ended` is shown as in the current build unless decision D3 changes it.

### 3.6 Empty states (one line each, no error wording)

| Situation | Text |
|---|---|
| No completed turn yet (Overview) | "No eligible turn yet. Submit a prompt in AUTO or ADVISOR to see its routing overview." |
| MANUAL | "MANUAL preserves native settings; nothing is classified." (plus the Mode line) |
| Ineligible turn | "Turn: preserved (ineligible origin / queued or delivered prompt / …)" — existing wording |
| Abstention | "Turn: preserved (uncertain classification / …)" — existing wording |
| Observation off (Efficiency) | "Observation is off. Run `/reasoning-router observe on` to count this session's turns (volatile)." |
| Observation on, no turn yet | "Observation on. No turn observed yet." |
| No usage reported | "Tokens: not reported for these turns." |
| No completed turn (Activity) | "No completed turn yet." |
| Pane not placed | Toast only: "…waiting for a Claude Desktop surface…" (existing) |

## 4. Supported navigation and controls (deliverable 4)

| Control | Implementation | Writes | Notes |
|---|---|---|---|
| Section buttons (Overview / Efficiency / Activity) | `Button` `onPress` → `$.state.set({plugin, key: "section"}, value)` | `section` only | Re-render happens through the state write. The render reads `section` with default `overview`. |
| Escape closes | `closeOnEscape: true` (existing) | host | No change |
| Scroll | host body scroll | host | Sections are short; no scroll control added |
| Panel button, command | existing | none | No change |
| Mode buttons in band | existing | `mode` only, in `onPress` | No change |
| Observation on/off | existing command only (decision D5) | correlator | If a pane button is wanted, it needs a mirror key `observing` written in the same handler (A8). Recommended: command-only in this Story. |
| Settings | none in the pane; `userConfig` stays in Desktop plugin settings | none | Matches Story 0025 non-goals |

Rules that stay: state writes happen only in handlers; `ui.render` reads state and the closure and writes nothing; a section change never touches mode, routing, probe or observation.

## 5. Minimal implementation plan (proposal, Gate 2 only after approval)

1. **Pure projections** (adapter layer, `mode-commands.ts` or a new `pane-sections.ts`): `overviewSections(summary, observing)`, `efficiencySections(stats, observing)` (using only existing `SessionStats` fields, including `transitions`, `gaps`, `completions`, `usage`, `turnsWithoutUsage`, `turnsPartialUsage`, `firstTurns`, `compactedTurns`, `models`, `durations`), and `activityRows(recent)`. No new core counter, no change to `src/core/routing-observation.ts`.
2. **`panel.ts`**: `renderPane` takes `section` and renders the strip plus the chosen section body and the common footer. Keeps `PANE_ID`, `PANE_TITLE`, the `h`/elements contract.
3. **`mod-types.ts`**: `StateKey` gains `"section"` (and `"observing"` only if D5 is "yes"). Packaging `types/index.d.ts` `PluginState` gains the matching keys. Both are additive; no dependency change.
4. **`register.ts`**: read `section` in the Pane hook (default `overview`); add section `Button` handlers that write `section`; reset `section` in `session.end`; if D5 is "yes", write `observing` in the `observe` action and in `session.end`. Optional D4 change: move `usageLines` under the Efficiency section and skip `readSessionUsage` outside it.
5. **Tests**: a new `tests/claude-desktop-pane.test.ts` for the section builders and the strip (fake `h`, as existing tests do): each section, every empty state, denominators present, `Requested` never says "effective", no prompt fixture text in any section, and a negative control (a fixture prompt injected into a summary must make the check fail). A register-level test with spy `$` for: section buttons write only `section`; render writes nothing; `session.end` resets `section`.
6. **Docs**: `docs/architecture.md` interface line (currently "Overview only") updated to match the merged state and this Story. CHANGELOG entry only at release time, under the owner's release decision (D8).
7. **Validation** (Section 8).

Estimated size: about three source files, one new test file, one static type file and a handful of doc lines. No new module outside `src/adapters/claude-desktop/`.

## 6. Compatibility and privacy review

| Concern | Assessment |
|---|---|
| Routing decisions, guards, pins, fallbacks | Unchanged. The pane reads the same `$.state` and correlator; no new input reaches `decide*` functions. |
| MANUAL no-write | The proposal writes only `section` (and `observing` if D5). MANUAL still writes no request field. |
| Requested versus observed | Overview keeps requested and recommended apart; Efficiency labels "override requested" separately from "answered by". No new word claims provider effect. |
| Missing data | Shown as "not reported" or "unknown" with the denominator; never as zero. |
| No fabricated savings or effort | No cost, saving, speed or quality figure. Cache share is a ratio of reported tokens and is labelled as such. Only a recognized numeric cost field is shown (C′). |
| Prompt-free rendering | All strings come from enums, catalog IDs and counts. The Activity row omits the correlation and conversation fields. Test with negative control (Section 5.5). |
| Opt-in observation | Efficiency and observed Overview lines stay gated by `observing`. Two existing exceptions are not changed by this proposal unless D3 and D4 say so: the Activity `ended` field and the native usage line (A4, A5). |
| Volatile and session-isolated | Section, history and counters reset on `session.end`; nothing is written to disk. |
| Story 0017 context rule | Only availability is shown ("conversation" field is not rendered in the pane). |
| OpenCode | No change to `src/adapters/opencode/`, `src/core/`, or OpenCode tests. |
| Desktop element allowlist | Only `Box`, `Text`, `Button` are used. No `Markdown`, `Input`, `Select`, `Svg`, `Link`, `Code`, `Table` or `Tabs`. |
| Dependencies and packaging | No new dependency. The packaging type file gets additive keys; the plugin manifest and `userConfig` are unchanged. |
| Compatibility with installed 0.6.1 | State keys are additive. A `section` key that is missing reads as `overview`. The `ui.render` matcher and `PANE_ID` are unchanged. |
| Security | No secret, token, path or user identifier is added to any string or log. |

## 7. Acceptance criteria (proportionate)

1. The band keeps one row with identity, mode, requested profile (or its existing alternative), the three mode buttons and `Panel ▸`. No detail text beyond the existing band texts.
2. `Panel ▸` and `/reasoning-router panel` open the pane; a second open does not duplicate it; the pane opens on Overview.
3. The three section buttons switch the body; the active button is marked. Each switch is a `section` state write made in the `onPress` handler. Render writes nothing (checked with a spy).
4. Overview shows native, recommended and requested on separate labelled lines; "effective" appears nowhere; ADVISOR text says "not applied"; each empty state in §3.6 is covered by a test.
5. Efficiency shows every count with its denominator, includes the Story 0024 transition and gap counts and the completion and token figures, and shows "not reported" where data is missing. With observation off it shows the enable hint and no counts.
6. Activity shows at most ten rows, newest first, one line each, with no prompt, correlation or conversation content.
7. `session.end` closes the pane and resets `section`, history, counters and mode, as today.
8. The prompt-free check covers all three sections and fails when a fixture prompt is injected (negative control).
9. Existing routing expectations pass unchanged; only tests of text that moved between band, status and pane are updated, and each update is listed in the implementation record.
10. OpenCode tests and output are unchanged; `src/core/` and `src/adapters/opencode/` have no diff.
11. Owner-led Desktop check (not covered by qualification): each section renders in the seat the owner uses; switching sections, scrolling a full Activity list, Escape, theme, reopen after close, and the observation toggle refresh an open pane (A8) — each result recorded as pass or fail.

## 8. Validation plan

- `npm run typecheck`, `npm test` (the count rises from the current 300), `npm run build:claude`.
- `npm run qualify:claude` on Claude Code 2.1.335 (local reference). 2.1.330 is not installed locally; record that.
- A negative control for the prompt-free check, as in criterion 8.
- Owner Desktop check (criterion 11). Not a qualification result.
- Evidence class for the record: static inspection, mocked tree tests, local fake-API qualification, owner-observed Desktop. No provider-effect claim.

## 9. Owner decisions (required before Gate 2)

**Resolution (2026-12-10, owner in chat):** "Accept recommended" — D1 in-pane buttons; D2 show the observation-off hint; D3 keep `ended` as 0025 D decided, recorded as an exception; D4 native usage gated inside Efficiency; D5 command-only observation; D6 no mode buttons in Overview; D7 keep the host default placement; D8 and D9 remain open for the owner's release and approval record (accepted as recorded here, not resolved); D10 no `Markdown`; D11 no dependency on Story 0024 Increment 2.

| ID | Question | Recommendation |
|---|---|---|
| D1 | Section navigation: in-pane `Button`s with a `section` state key, or four panes with host tabs? | In-pane buttons (one pane, one roster entry, no extra tab strip). |
| D2 | With observation off, show the Efficiency section with an enable hint, or hide it? | Show the hint (users can discover the switch). |
| D3 | Activity `ended` (and the completion state in history rows) is observed data. Keep it visible while observation is off (as 0025 D chose: history on by default), or show it only while observing? | Keep as 0025 D decided, and record the exception explicitly in 0025. Changing it is a 0025 decision, not this Story's. |
| D4 | The CLI-reported native usage (0025 C′): keep it shown with observation off, or show it only inside Efficiency (gated by observation)? | Gate it inside Efficiency. It is not turn-level data and the opt-in rule is clearer that way. |
| D5 | Observation on/off as a pane button (needs a mirrored `observing` key) or command only? | Command only for this Story (A8 needs a Desktop check first). |
| D6 | Repeat the mode buttons inside the Overview? | No; the band already has them. |
| D7 | Pass an explicit `placement: "full"` on `ui.open`, or keep the host default? | Keep the default until the owner's Desktop check shows which seat is used. |
| D8 | Release record: CHANGELOG lists 0.5.0 and 0.5.1 as "not yet released", but `claude-desktop-v0.5.1` exists on origin and 0.6.1 is tagged and installed. Which names and records are authoritative? | Owner decision (also 0024 D8). Section 10 lists what changed in the repo. |
| D9 | Story 0025 Increments C, C′ and D: merged and released as 0.6.1, yet the Story header says "HELD, no approval" while its table records owner choices. Confirm the approval record. | Owner decision. |
| D10 | Use `Markdown` for Activity or other text? | No. Plain `Text` suffices. |
| D11 | Should this Story wait for Story 0024 Increment 2 decisions? | No. This Story reads only Increment 1 counters, which are merged. |

## 10. Reconciliation record (status discrepancies found, not silently resolved)

Checked against `origin/main` `671d83c`, `git ls-remote --tags origin`, the installed marketplace, and the Story documents.

| Item | Found | Action in this Gate 1 change |
|---|---|---|
| Story 0024 header and §13: "Increment 1 … not committed" | PR #51 merged (`4dd0773`, carries `5f9d1a2` "record answering-model sequence and gap"). | Corrected to "merged PR #51". Owner approval record unchanged. |
| Story 0024 hand-over note (sibling folder): "uncommitted in worktree intelligent-galileo-af3a22" | Stale for the same reason. | Not edited (outside the repository). Noted here. |
| Story 0025 header: "Increments C, C′ and D HELD, no approval" | Merged in `bb84226` (PR #56), released as 0.6.1 (tag `claude-desktop-v0.6.1` on `671d83c`); the table in the same document says they were owner-approved and merged. The sibling gate note says held. | Merge and release facts added to the Story table and §7. The approval wording is left as it is and is **D9**. |
| Story 0025 §7 "uncommitted" for C, C′, D | Stale. | Replaced with the merge and release record. |
| Story 0025 "Reference revision `2b621dc`" | Stale; current main is `671d83c`. | Updated to the 0.6.1 reference in this Story's header and noted in the Story 0025 record. |
| Roadmap (`docs/roadmap.md`) | No row for Story 0024 or Story 0025. Row 9p still says 0.5.0 is "a release candidate … owner authorization pending". | Rows 9q (0024), 9r (0025) and 9s (0026, Gate 1 proposal) added with the facts above. Row 9p left unchanged (D8). |
| `docs/architecture.md` interface line | "Story 0025 Increment A: Overview only". | Updated to the merged pane (sections of 0025 A–D; 0026 proposed). |
| CHANGELOG | "Unreleased" still lists Story 0022 and the 0.5.0 and 0.5.1 candidates as "not yet released"; no 0.6.x entry. The `claude-desktop-v0.5.1` tag exists on origin. | Not edited in this Gate 1 change; **D8**. |
| Installed Desktop plugin | Marketplace points to `0.6.1`; 0.6.1 `PROVENANCE.json` records PR #57 and "npm test 300/300; qualify:claude PASSED on Claude Code 2.1.335". | Recorded as installed; no change. Installed copies are not modified by this Story. |
| Story 0023 header | Says Desktop 0.5.0 is a release candidate "not installed"; 0.5.0 is installed locally (provenance) and not tagged. | Not edited. Include in D8. |

## 11. Non-goals

- Any change to routing, classification, guards, catalog, `userConfig`, or OpenCode.
- New counters or semantics in `src/core/routing-observation.ts`.
- Persistence across sessions, export, charts, tables, tabs inside the pane, free-text inputs.
- Savings, cost, speed, quality or task-success claims.
- Installation, release, tagging or a new Desktop plugin version.
- Story 0024 Increment 2 and any continuity policy.

## 12. Gate 2 implementation record (2026-12-10, uncommitted)

**Authorization:** owner, "go ahead with Gate 2", after the D1–D11 answers in Section 9. Scope: Section 5 only, with the accepted decisions.

**Changed files (uncommitted):**

| File | Change |
|---|---|
| `src/adapters/claude-desktop/panel.ts` | `PaneSection`, `paneSection()` (unknown → Overview), section strip of three Buttons with `✓`, one body per section, shared footer; `onSection` callback is the only write path |
| `src/adapters/claude-desktop/mode-commands.ts` | `historyLines` now compact one line per turn (mode · level · requested/recommended/preserved · ended); new `efficiencyDetailLines` (completions, tokens with n, model-change cache written, Story 0024 model sequence and gap counts, first and compacted turns, each with its denominator; "not reported" when no usage) |
| `src/adapters/claude-desktop/mod-types.ts` | `StateKey` gains `"section"` |
| `packaging/claude-desktop/reasoning-router/types/index.d.ts` | `PluginState` gains `section` (additive) |
| `src/adapters/claude-desktop/register.ts` | reads `section` in the Pane hook; section press writes `section` only; `session.end` resets it to `overview`. No new hook, no command change, no routing change |
| `tests/claude-desktop-pane.test.ts` (new) | section strip, unknown section, MANUAL and empty states, Overview labels, compact Activity rows, Efficiency empty state and detail lines, token wording, prompt-free and no-savings check over all three sections, with a negative control |
| `tests/claude-desktop-register.test.ts` | harness records state writes; two Story 0026 tests: section press writes only `section`, render writes nothing, reset on session end, unknown value reads as Overview |
| `tests/claude-desktop-efficiency.test.ts`, `tests/claude-desktop-history.test.ts` | pane assertions now select their section (`section: "efficiency"` / `"activity"`); the observation-off assertion now checks the hint instead of the absence of the word "Efficiency" (the section strip's own label contains it) |
| `docs/architecture.md`, `docs/roadmap.md`, `docs/stories/0024…`, `docs/stories/0025…` | reconciliation edits from Gate 1 (unchanged by Gate 2) |

**Not changed:** `src/core/`, `src/adapters/opencode/`, `package.json`, plugin manifest and `userConfig`, the band (`band.ts`), routing and guards, the observation counters. Plugin version not bumped (0.6.1 remains the installed release; no release is authorized).

**Decisions applied:** D1 in-pane buttons; D2 observation-off hint in Efficiency; D3 `ended` kept in Activity; D4 native usage shown only inside Efficiency; D5 observation stays a command (A8 unchanged, still needs a Desktop check); D6 no mode buttons in Overview; D7 default placement; D10 no `Markdown`; D11 no dependency on Increment 2. D8 and D9 remain open.

**Validation (local):**
- `npm run typecheck`: pass, 0 errors.
- `npm test`: 311/311 (baseline 300/300 before this change; +11 new tests, existing pane assertions updated as listed).
- `npm run build:claude`: pass.
- `CLAUDE_BIN=/home/ludo/.config/Claude/claude-code/2.1.335/e72c0f72b1e3/claude npm run qualify:claude`: PASSED on Claude Code 2.1.335 (local fake API, no paid inference). Report at `dist/claude-desktop-qualification/report.json`.
- Diff boundary: no changes under `src/core/`, `src/adapters/opencode/`, `packaging/.../.claude-plugin/`, or `package.json`.

**Not validated:** Desktop rendering of the three sections (seat, scroll, Escape, theme, reopen); whether an open pane refreshes when a section button is pressed (state write per Desktop re-ask rule, unverified); A8 (observation toggle while the pane is open); owner's Desktop checklist (Section 7 criterion 11). These need the owner to drive the installed build; nothing was installed here.

**Installation (owner-authorized, 2026-12-10, "Yes, install"):** staged read-only as `~/.local/share/reasoning-router/claude-desktop/0.6.2-candidate/` (plugin.json version `0.6.2-candidate` in the staged copy only; `PROVENANCE.json` written). Marketplace source switched from `./0.6.1/reasoning-router` to `./0.6.2-candidate/reasoning-router`; `claude plugin update` reported "updated from 0.6.1 to 0.6.2-candidate … Restart to apply changes". Pre-change config backed up in `~/.local/share/reasoning-router/claude-desktop-config-backup-20261210-pre-0.6.2-candidate/`; `~/.claude/settings.json` is byte-identical to that backup. Rollback: set `source` back to `./0.6.1/reasoning-router` and run `plugin update` again. The app must be restarted to load it; the owner's Desktop check is still pending.

**Owner report (2026-12-10):** "je confirme que tous les tests sont OK". Scope not specified: it may cover the repository suite (re-run here: typecheck 0 errors, `npm test` 311/311) or the Desktop checklist of §7 criterion 11. The individual Desktop items (seat, scroll, Escape, theme, reopen, observation refresh) are **not** recorded as passed; the owner should confirm each one before Gate 2 acceptance.

**Owner correction (2026-12-10):** the owner states that the Desktop checks (panel, three sections, scroll, Escape, reopen, observation refresh) were confirmed in earlier exchanges. This record is the owner's statement; no separate per-item log exists in the repository. Supersedes the "not recorded as passed" note above.
