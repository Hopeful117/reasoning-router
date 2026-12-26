# Engineering Story 0013 — Claude Desktop Native Adapter Foundation

**Status:** GATE 2 AUTHORIZED 2026-12-08 — IMPLEMENTED; OWNER ACCEPTED 2026-12-08 within the evidence boundary of Section 26; MERGED to `main` 2026-12-08 via PR #13 (merge commit `897cff4`). First released in Claude Desktop plugin 0.2.0 (2026-12-08)
**Primary platform:** Claude Desktop, Code tab (Claude Code mods)
**Reference runtime:** Claude Desktop 6.28899.6, embedded Claude Code 2.1.330, Agent SDK 0.3.330. No runtime upgrade is required.
**Provider scope:** Anthropic, effort only, for the exact model `claude-opus-5-5`
**Depends on:** [ADR 0001](../decisions/0001-claude-desktop-second-platform.md) (accepted 2026-12-08), Story 0002 classifier, Story 0004/0011 mode semantics, Story 0012 regression baseline
**Related feasibility:** [Claude Desktop native feasibility](../feasibility/claude-desktop-native-feasibility.md)

## 1. Objective and authorization boundary

Make the Claude Desktop Code tab a first-class Reasoning Router platform by adding a native Claude Code mod adapter. The adapter reuses the existing deterministic classifier and provides:

- **MANUAL**: the default; strict preservation.
- **Observational ADVISOR**: runs after submission and never changes settings.
- **A compact native interface**: an `AbovePrompt` band plus local commands.
- **Conditional effort-only AUTO**: one exact model, explicit opt-in, gated by verification.

The owner selected this scope on 2026-12-08. The current authorization covers design and documentation only. Implementation, installation, Desktop activation, provider requests, dependency changes, commits, pushes, and merges each require separate owner authorization. Automatic model switching is deferred to Story 0014.

## 2. Scope

**In scope**

1. The Claude Desktop adapter under `src/adapters/claude-desktop/`. It hooks `session.start`, `session.end`, `command.run`, `prompt.submit`, `turn.start`, `turn.step`, `turn.complete`, and `ui.render` (`AbovePrompt`).
2. A minimal pure Anthropic effort policy in `src/core/anthropic-effort-policy.ts`. It holds one exact target record and the owner-approved six-level mapping.
3. Native turn correlation that is bounded, positive, and content-digest based (Section 5).
4. A `/reasoning-router` command (`status`, `manual`, `advisor`, `auto`) and band buttons for mode selection. Neither triggers inference.
5. An independent, versioned Claude mod artifact, built from the single classifier source with the existing Vite toolchain, plus a documented reversible installation procedure. That procedure is not executed in this Story without authorization.
6. Focused unit tests and the minimal verification plan in Section 12.

**Deferred (non-goals)**

- Automatic model switching; combined model and effort routing (Story 0014).
- Dynamic per-step adaptation within a turn; cache-aware optimization.
- Pre-submission advice, draft interception, composer replacement, or any undocumented Desktop internals.
- `BesidePrompt` and `Underlay` (they require 2.1.331 or later); runtime upgrades.
- Additional inference-based classification (`$.model.*`), semantic analysis, or prompt transmission.
- Persistent telemetry, logging of prompt-derived data, and full model catalog discovery.
- Classifier behavior changes; changes to OpenCode adapters, packaging, or behavior.
- OpenCode suspended investigations (Story 0005, Story 0010, TUI). (The original "no automation harness" non-goal was superseded on 2026-12-08 by the owner-approved reproducible qualification in Section 26.)

## 3. Platform contract

The installed 2.1.330 declarations (`claude-code.d.ts`) are the primary contract, and current online documentation is secondary. The mod API is early access, so the adapter:

- declares minimal adapter-local structural types for the event fields it reads. It does not vendor the 28k-line declaration file. Compatibility is checked with `tsc -p` against the declarations the engine lays beside the loaded mod (Q1).
- treats any missing, unexpected, or malformed field as **ineligible / preserve**.
- relies on the engine's fail-open default: a hook that throws before `next` is skipped and the original request continues. The adapter adds no `.catch` that could block a request.

## 4. Mode semantics

The mode is session-scoped, volatile, and held in `$.state`. It reuses `parseModeArgument` and `modeFromStoredMode` from `src/core/mode-policy.ts`. Missing, invalid, or reset state means MANUAL.

| Mode | Classification | Request mutation | Display |
|---|---|---|---|
| **MANUAL** (default) | None | None: every hook passes `next(e)` unchanged | Mode only |
| **ADVISOR** | Once per eligible submitted turn, at `turn.start` | None, ever | "After submission": level, confidence, recommended effort for the exact target, or a coarse abstention reason |
| **AUTO** | Once per eligible turn, at `turn.start` | Effort only, on eligible main-loop steps of that turn, for `claude-opus-5-5` only. The model is never changed. | Level, confidence, target effort, requested-override or preservation status |

**Mode changes during an active turn**

- Each turn record snapshots the mode at `turn.start`.
- Leaving AUTO mid-turn takes effect at once: the remaining steps preserve the request.
- Entering AUTO mid-turn has no effect on the current turn, because it was not classified for AUTO. It applies from the next eligible turn.
- Switching between MANUAL and ADVISOR never affects requests.
- Mode transitions only update `$.state`. They never call `next`, `$.prompt.submit`, `$.model.*`, or start a turn.

## 5. Eligibility and positive turn correlation

The adapter must not establish a positive human origin from event order alone. Correlation requires all of the following:

1. **Admission (`prompt.submit`)**, when mode is ADVISOR or AUTO. A submission is a *candidate* only if:
   - `origin.kind` is in the qualified-origin set (Section 5.1);
   - `isMeta` is absent and `command` is absent;
   - `turnId` is absent (the prompt was not delivered into a running turn);
   - the adapter holds no other unresolved candidate.

   For a candidate, the adapter stores one admission slot: `{ digest, origin, hasAttachments, mode }`. `digest` is a SHA-256 of `e.text` computed with `crypto.subtle`. The prompt text itself is not stored. The adapter then calls `next(e)` unchanged. The slot is *open* only while that `next` is pending. When `next` settles (resolved, dropped, or rejected), the slot closes and is deleted. A second candidate while a slot is open marks the slot **ambiguous**. An ambiguous slot can never produce eligibility.

   **Amended 2026-12-08 (0.1.3, owner-authorized; Section 24):** when `next` resolves without a drop, a *candidate* slot is kept as *queued* rather than deleted. A queued slot is removed when consumed by the next main-loop `turn.start` (match or mismatch), when a second admission makes it ambiguous, after 60 seconds, or at `session.end`. A dropped or failed submission and every rejected (non-candidate) admission are deleted when `next` settles. Correlation still requires digest equality.
2. **Turn start (`turn.start`, main loop only, `agentId` absent).** The turn is **eligible** only if exactly one open, non-ambiguous slot exists and `SHA-256(e.text)` equals the slot digest. The slot is consumed at once. In every other case the turn is recorded as ineligible with a coarse reason: `NO_ADMISSION`, `AMBIGUOUS_ASSOCIATION`, `UNQUALIFIED_ORIGIN`, `TEXT_CHANGED`, or `CONTINUATION`. A text rewritten by another plugin or a settings hook produces `TEXT_CHANGED`, which is conservative by design.
3. **Pre-classification abstentions** for eligible turns:
   - `hasAttachments` means `NON_TEXT_CONTENT`, because text-only classification is incomplete.
   - A whole-word, case-insensitive `ultrathink` means `EXPLICIT_EFFORT_REQUEST`, because the user asked for an effort explicitly.
4. **Classification.** `classify({ requestText: e.text })` runs exactly once, without transcript context. This matches the OpenCode adapter. Context-dependent follow-ups yield `uncertain`, which means preserve.

Subagent turns and steps (`agentId` present) and queued or delivered prompts are excluded. Side requests that never raise a main-loop `turn.start`/`turn.step` are excluded by construction. If any side request does raise `turn.step` with an unknown `turnId`, it finds no record and is preserved.

### 5.1 Qualified origins

- **Qualified:** `composer`, and `sdk` per owner decision D2 option (a) on 2026-12-08 (Section 20).
- **Original rule for `sdk`:** Desktop is an SDK host, so its composer submissions may arrive as `sdk`. Desktop may also deliver app-generated messages (for example, session or CI notifications) through the same channel. **Owner decision D2:** qualify `sdk` only if Q4 shows the Desktop composer uses it. Record explicitly that app-generated `sdk` turns may be indistinguishable from typed ones.
- **Never qualified in this Story:** `bridge`, `task-notification`, `scheduled-trigger`, `peer*`, `projects-relay`, `channel`, `coordinator`, `observer*`, `auto-continuation`, `unclassified`, `slack-ping`, `plugin`, and any unknown kind.

### 5.2 Turn records and cleanup

There is one record per main-loop turn. It holds:

```
{ turnId, modeAtStart, eligibility, level?, confidence?, targetEffort?,
  outcome, reasonCategory, stepsSeen, stepsOverridden, modelChanged }
```

It holds no text, digest, or transcript.

- **Bounds:** at most one admission slot (in-flight or queued, at most 60 seconds old). At most one main-loop turn record, because each new main-loop `turn.start` evicts any older one (implemented bound, stricter than the originally drafted 4).
- **Completed or interrupted** (`turn.complete` with any `reason`, including `aborted`, `error`, or `refusal`): publish the summary to `$.state` for display, then delete the record.
- **Abandoned:** a new main-loop `turn.start` evicts any older incomplete record. Only one main-loop turn runs at a time; this is an inference, so eviction leans toward preservation. A late step for an evicted turn finds no record and is preserved.
- **Session end** (`session.end`, any reason including `clear`): clear the slot, the records, and the latest summary. Reset the mode to MANUAL for the new session id.
- **Disposed or reloaded module:** module variables are lost, so no record exists and every step preserves. `$.state` keeps the mode and summary across a hot reload. That is acceptable because AUTO still needs a fresh eligible `turn.start` to act.

## 6. AUTO effort application at `turn.step`

For each step, the adapter calls `yield* next({ ...e, effort: target })` only if **all** of these hold. Otherwise it calls `yield* next(e)` unchanged.

1. `agentId` is absent, and a record exists for `e.turnId` with eligibility `ELIGIBLE` and `modeAtStart === "auto"`.
2. The current mode is still `auto`.
3. The record has a classified level with an approved mapping, and the record is not marked `modelChanged`.
4. `e.model === "claude-opus-5-5"` exactly. On any mismatch (availability fallback, content-safety fallback, or a user model change) the record is marked `modelChanged`, and this step and all later steps of the turn are preserved.
5. `e.effort` is a string in the target's supported set. If it is absent or numeric: `NATIVE_EFFORT_UNKNOWN`, preserve.
6. `e.effort !== "max"`. A native `max` is treated as an explicit session-only user choice: `PRESERVE_EXPLICIT_MAX` (owner decision D1).
7. `e.effort !== target`. If they are equal: `NOOP_ALREADY_MATCHING`.

The model is never written. The same target is reapplied on every eligible step, because "a rewrite lasts one step". The adapter records `stepsSeen` and `stepsOverridden` only. It does not record what the provider received.

## 7. Proposed Anthropic effort mapping — owner review required

**Target:** exact model `claude-opus-5-5`, with supported efforts `low`, `medium`, `high`, `xhigh`, `max` and a documented default of `medium`. This is subject to Q6 capability verification. Anthropic effort labels are not equivalent to OpenAI labels: there is no `none`, and the defaults and costs differ. The mapping is an **uncalibrated policy hypothesis**.

| Level | Proposed effort | Rationale |
|---|---|---|
| `TRIVIAL` | `low` | Lowest supported level. Anthropic has no `none`. |
| `SIMPLE` | `low` | Routine, well-bounded work. |
| `STANDARD` | `medium` | The documented default, so this is usually a no-op. |
| `COMPLEX` | `high` | One step above the default. |
| `ADVANCED` | `high` | Capped. The classifier's high-end reliability is limited (Story 0008 had zero EXPERT reference coverage). |
| `EXPERT` | `xhigh` if confidence is `HIGH`; `high` if confidence is `MEDIUM` | Escalate only with high confidence. Never `max`. |
| `uncertain` | Preserve | Fail open. |

**Owner decision D1, direction.**
- **(a) Bidirectional, as tabled.** AUTO may lower or raise effort within `low`…`xhigh` and preserves a native `max`.
- **(b) Lower-only.** AUTO never raises above the native level.
- **(c) Raise-only.**

Recommendation: **(a)**, because the rows above are already capped. Note that every change from the native level may cost a prompt-cache write (Section 14).

## 8. Native interface

**`AbovePrompt` band.** One compact row, constrained to `e.props.bodyColumns`, yielding while `hasSurvey` is set.

- **Text:** `Reasoning Router · <MODE>`, then the latest turn summary:
  - `COMPLEX · HIGH confidence · effort high · override requested (provider effect unverified)`
  - `already high · no change`
  - `preserved: uncertain | unsupported model | non-text content | ineligible origin | ambiguous turn | model changed | native effort unknown`
- **ADVISOR row:** `after submission · recommended effort high (not applied)`.
- **Buttons:** `Manual`, `Advisor`, `Auto`. A press updates `$.state` only.

Requested override and effective provider effort are always worded separately. No copy claims provider-side effect.

**Commands.** `/reasoning-router` registered in `session.start` without `immediate`:

- `status` shows the mode, target model, the latest summary, and the turn-scoped nature of decisions.
- `manual`, `advisor`, and `auto` switch the mode.
- Answers are `{ text, isTextDisplayOnly: true }` without `next`, so they produce no turn and nothing the model reads.
- Invalid arguments get a short usage text and MANUAL is unchanged.
- The band buttons provide mode changes during a turn.

**Pane.** Not included. The band is sufficient (owner direction: "only if useful").

## 9. Privacy and state

- Prompt text is read only inside `prompt.submit` (digest only) and `turn.start` (digest and classification). It is never stored, logged, displayed, written to `$.store`, `$.state`, files, or errors, or sent anywhere.
- `$.state` holds the mode and one coarse latest summary: level, confidence, target effort, outcome, reason category, step counts. Nothing persists across sessions. `$.store` is not used.
- No `$.model.*`, `$.http.*`, `$.process.*`, or `$.fs.*` calls. No telemetry hooks.

## 10. Repository and artifact structure

```
src/core/anthropic-effort-policy.ts         pure: exact target record + mapping + decide/recommend
src/adapters/claude-desktop/
  register.ts                               mod entry: hook wiring only
  mod-types.ts                              minimal structural types for the event fields used
  turn-correlation.ts                       admission slot, digest match, turn records, cleanup (pure)
  effort-step.ts                            Section 6 step rule (pure)
  mode-commands.ts                          /reasoning-router parsing and text
  band.ts                                   AbovePrompt tree built with h() (no JSX config)
packaging/claude-desktop/                   static templates, copied into the artifact
  .claude-plugin/marketplace.json           local marketplace "reasoning-router-local"
  reasoning-router/.claude-plugin/plugin.json
  reasoning-router/hooks/hooks.json         { "modules": ["./register.js"] }
  reasoning-router/types/index.d.ts         PluginState contract (mode, latest summary)
vite.claude.config.ts                       library build: ES module, no minify, no dynamic import
tests/core/anthropic-effort-policy.test.ts
tests/claude-desktop-correlation.test.ts
tests/claude-desktop-effort-step.test.ts
tests/claude-desktop-commands-band.test.ts
```

**Build artifact (generated, not committed):** `dist/claude-desktop/`. It contains the marketplace plus `reasoning-router/hooks/register.js`, which bundles the classifier and policy from their single sources. The new script is `build:claude` (`vite build --config vite.claude.config.ts`). `build` gains `npm run build:claude`. OpenCode `build:gui`, its exports, and its tests are unchanged. No new dependency.

**Owner decision D6:** add `!dist/claude-desktop/**` to `package.json` `files` so the npm package does not carry the mod artifact.

**Versioning.** `plugin.json` has an independent version, starting at `0.1.0`, bumped on every artifact change. The installed cache is versioned by plugin version, so an older version can be reinstalled.

**Installation procedure (documented, not executed without authorization).** It replaces DevLog Companion's copy-into-marketplace step, which caused version drift, with a marketplace that points at the build output:

1. `npm run build:claude`
2. `claude plugin validate dist/claude-desktop/reasoning-router` and `claude plugin validate dist/claude-desktop`
3. `claude plugin marketplace add <absolute path to dist/claude-desktop>`
4. `claude plugin install reasoning-router@reasoning-router-local` (user scope)
5. Start a new local Code tab session and confirm `/status` reports Claude Code 2.1.330.

- **Update:** bump the version, rebuild, then `claude plugin marketplace update reasoning-router-local` and `claude plugin update reasoning-router@reasoning-router-local`.
- **Rollback, fast:** `claude plugin disable reasoning-router@reasoning-router-local`.
- **Rollback, full:** `claude plugin uninstall reasoning-router@reasoning-router-local`, then `claude plugin marketplace remove reasoning-router-local`.

## 11. Acceptance criteria (proposed)

1. ADR 0001 is accepted before implementation. Its documentation amendments are applied in the same change set as the implementation.
2. `src/core/classification.ts` is unchanged. The Story 0012 benchmark and immutable baseline pass unchanged. OpenCode adapters, packaging, exports, and tests are unchanged and pass.
3. Core modules import no platform SDK types. `anthropic-effort-policy.ts` is pure, exact-target-only, and covers all six levels plus `uncertain` per the owner-approved mapping.
4. MANUAL is the default for new, missing, invalid, or reset state. In MANUAL every hook passes the event unchanged and no classification runs.
5. ADVISOR classifies only eligible turns, displays post-submission recommendations, and never changes model or effort. This is shown by tests asserting identical `next` arguments.
6. AUTO requires explicit opt-in. It changes only `effort`, only under every condition in Section 6, and never `model`. It reapplies the same target on each eligible step of the same `turnId`.
7. Correlation follows Section 5 as amended: a single bounded slot, digest equality, in-flight or queued validity within 60 seconds, ambiguity blocking, qualified origins only. Subagents, delivered or queued prompts, `isMeta`, commands, attachments, `ultrathink`, text changes, and unmatched turns preserve.
8. Model mismatch, absent or numeric native effort, native `max`, uncertain classification, hook errors, and lost state all preserve the original request.
9. Cleanup follows Section 5.2 for completed, aborted, errored, abandoned, session-ended, and reloaded cases. The state bounds hold.
10. Mode commands and band buttons trigger no turn and no inference. Command output is display-only.
11. The band shows the mode, latest classification, confidence, recommended or target effort, requested-override or preservation status, and a coarse abstention reason. It distinguishes requested from effective effort.
12. No raw prompt, digest after consumption, or transcript is retained, logged, displayed, or persisted.
13. The mod artifact is built from the single classifier source, passes `claude plugin validate`, and type-checks against the installed 2.1.330 declarations.
14. Focused tests, `npm test`, `npm run typecheck`, and `npm run build` pass. The full diff is reviewed.
15. Runtime claims are limited to the evidence layers achieved in Section 12. No claim of effective provider effort, benefit, cost, or quality is made.

## 12. Minimal verification plan

> **Superseded in method on 2026-12-08 (Section 26).** The manual, owner-driven procedure below proved slow and not reproducible. The same checks now run automatically with `npm run qualify:claude`. Only a visual check of the Desktop band remains manual.

**Evidence layers:**
- **L0** static and unit
- **L1** documented contract
- **L2** runtime hook observation without inference
- **L3** observed hook mutation in a live turn
- **L4** serialized effort
- **L5** provider behavior

Story 0013 targets L0–L3. L4 is attempted opportunistically. **L5 is not claimed.** A successful hook invocation is never reported as effective provider effort.

| # | Check | Method | Layer | Inference |
|---|---|---|---|---|
| Q1 | Native mod validation | `claude plugin validate`; `tsc -p` against the declarations the engine lays beside the mod | L0 | None |
| Q2 | Desktop interface availability | Install (authorized), open a new Code tab session, observe the band; press each button | L2 | None |
| Q3 | Commands without inference | Run each `/reasoning-router` argument; confirm no `turn.start` and unchanged `$.session.usage()` cost | L2 | None |
| Q4 | Human-origin identification | Owner decision D4: an owner-armed one-shot probe (`/reasoning-router probe`) records the next submission's `origin.kind`, `isMeta`, and attachment presence (no text), then answers `{ drop }` so nothing is sent. Opportunistically note the origin of any app-generated delivery. | L2 | None |
| Q5 | Positive turn correlation, ADVISOR preservation | One short ADVISOR prompt; observe an eligible digest match, a recommendation, and zero overrides | L2–L3 | **1 turn, needs authorization** |
| Q6 | Effort-only override | One short AUTO prompt mapping away from native `medium`, on `claude-opus-5-5`; observe the hook requesting the target effort and `usage.model === "claude-opus-5-5"`. For L4, read the `effort` of a `classic.PreToolUse` input, or the debug log if Desktop exposes it; otherwise L4 = UNKNOWN. | L3 (L4 attempt) | **Same turn as Q8** |
| Q7 | MANUAL and ADVISOR preservation | Unit tests (identical `next` arguments) plus Q5 | L0, L3 | Shared |
| Q8 | Stability across tool continuations | The Q6 turn includes one read-only tool call; observe two or more steps with the same `turnId`, each overridden | L3 | Shared with Q6 |
| Q9 | Session and turn cleanup | Unit tests for every case; at runtime, interrupt one AUTO turn and observe the record cleared and the summary marked aborted; `/clear` resets to MANUAL | L0, L2–L3 | **1 short interrupted turn, needs authorization** |
| Q10 | Cache observation (informational) | During Q6, note per-step `cache_creation_input_tokens` and `cache_read_input_tokens`; no claim | L3 | Shared |

The live budget is at most **3 short turns** (Q5, Q6+Q8+Q10, Q9). Each needs separate owner authorization. If Q4 shows that human origin cannot be identified positively, AUTO stays disabled on Desktop and ADVISOR may observe only qualified origins. No automation harness is built: checks are manual, owner-observed, and recorded in this Story.

## 13. Unit test plan

- **Core policy:** the exact target, the six rows plus `uncertain`, EXPERT confidence gating, effort membership, no `max`, no model output.
- **Correlation:** a single slot; digest match and mismatch; bracket closure on resolve, drop, and reject; ambiguity from overlapping candidates; each excluded origin and flag; `agentId`; continuation (empty text); eviction bounds; `session.end` reset; no text retained (records contain only allowed keys).
- **Step rule:** every Section 6 condition; mid-turn mode exit and entry; `modelChanged` stickiness; reapplication per step; a MANUAL/ADVISOR pass-through identity.
- **Commands and band:** argument parsing, display-only results, required wording, no prompt-derived text in the tree.

## 14. Risks and limitations

- **Early-access API.** Contracts may change across Claude Code releases. The adapter is pinned to 2.1.330 and fails open on unknown shapes.
- **Cache cost.** On models without per-message effort, an effort different from the previous request may rewrite the conversation cache. AUTO may increase cost and latency. This is unmeasured; cache-aware optimization is deferred.
- **Effort visibility.** The step result does not report the effort sent, so L4 may remain UNKNOWN.
- **Origin ambiguity.** `sdk` may cover both human and app-generated Desktop turns (D2).
- **Classifier limits.** Classification is uncalibrated against real Desktop traffic. Story 0012's guardrails apply, and there is still no EXPERT reference coverage.
- **Entitlement and caps.** The target model was observed in the reference session. Organization caps, `maxEffortLevel`, or `availableModels` may lower effective effort.

## 15. Owner decisions requested at Gate 1

- **D1:** mapping rows and direction (a, b, or c); preserve native `max`.
- **D2:** qualification rule for `sdk` origin.
- **D3:** abstention on attachments and on `ultrathink`.
- **D4:** include the one-shot origin probe (qualification aid, drops one prompt by owner request).
- **D5:** non-`immediate` commands with band buttons for mid-turn mode changes.
- **D6:** exclude `dist/claude-desktop/**` from the npm package.
- **D7:** accept ADR 0001 and apply its amendments with the implementation.

## 16. Gate 1 owner approval — 2026-12-08

The owner accepted this Story and ADR 0001 as drafted. The recommended options for Section 15 are approved:

| Decision | Approved option |
|---|---|
| **D1** | Mapping exactly as in Section 7. Direction (a): bidirectional within `low`…`xhigh`. Never select `max`; preserve a native `max`. |
| **D2** | `composer` is qualified. `sdk` is qualified only if Q4 shows Desktop composer submissions arrive as `sdk`, and the Story then records that app-generated `sdk` turns may be indistinguishable from typed ones. If Q4 cannot establish this, AUTO stays disabled on Desktop. |
| **D3** | Abstain (preserve) in both ADVISOR and AUTO for prompts with attachments and for prompts containing `ultrathink`. |
| **D4** | Include the owner-armed one-shot origin probe (`/reasoning-router probe`), which records origin metadata only and drops that single prompt. |
| **D5** | `/reasoning-router` is registered without `immediate`; band buttons provide mid-turn mode changes. |
| **D6** | Add `!dist/claude-desktop/**` to `package.json` `files`. |
| **D7** | ADR 0001 accepted. Its documentation amendments are applied in the same change set as the implementation. |

This approval does not authorize implementation, installation, Desktop activation, provider requests, dependency changes, commits, pushes, or merges.

## 17. Gate 2 authorization — 2026-12-08

The owner authorized Gate 2 implementation of this Story in its isolated worktree. The authorization excludes installation, Desktop activation, provider requests, dependency changes, commits, pushes, and merges.

## 18. Implementation record — 2026-12-08

**Repository changes**

| Area | Files |
|---|---|
| Core policy | `src/core/anthropic-effort-policy.ts`: exact `claude-opus-5-5` record, the D1 mapping, EXPERT confidence gating, the pure per-request decision |
| Adapter | `src/adapters/claude-desktop/register.ts` (hook wiring), `turn-correlation.ts` (Section 5 admission/correlation, Section 6 step rule, cleanup), `mode-commands.ts` (command parsing and prompt-free wording), `band.ts` (`AbovePrompt` tree with an injected `h`), `mod-types.ts` (structural API subset) |
| Packaging | `packaging/claude-desktop/` (local marketplace `reasoning-router-local`, `plugin.json` 0.1.0, `hooks.json`, `$.state` contract), `vite.claude.config.ts`, `package.json` scripts `build:claude` (also run by `build`) and the D6 `files` exclusion |
| Tests | `tests/core/anthropic-effort-policy.test.ts`, `tests/claude-desktop-correlation.test.ts`, `tests/claude-desktop-effort-step.test.ts`, `tests/claude-desktop-register.test.ts` |
| Documentation | ADR 0001 amendments applied (D7) to `AGENTS.md`, `docs/architecture.md`, `docs/product-vision.md`, and `README.md`; roadmap row 9d |

**Deviations from Section 10 (structure only, no behavior change)**

- The Section 6 step rule lives in `turn-correlation.ts` beside the turn records it reads, rather than in a separate `effort-step.ts`.
- Command and band tests are in `tests/claude-desktop-register.test.ts`, which exercises them through the wired hooks.
- The adapter uses `$.state.get/set` directly instead of the runtime `atom/read/update` helpers, so the bundle has no runtime import and the repository typechecks without vendoring the engine declarations.

**Behavior notes**

- Per D2, only `composer` is a qualified origin. If the Desktop composer submits as `sdk`, every Desktop turn shows `preserved: ineligible origin` until Q4 and an owner decision qualify `sdk`. This is expected, safe behavior.
- `claude plugin validate` reports `prompt.submit` and `command.run` as gating hooks without `.catch`. That is intentional: a failure before `next` lets the prompt or command continue (fail open). A failing probe would therefore not drop its prompt.
- `npm test` runs `build:gui`, whose default output directory is `dist/`. It may remove `dist/claude-desktop/`. Rebuild with `npm run build:claude` before validating or installing.

**Validation evidence (L0 only)**

- Focused tests: policy 4/4, correlation 10/10, step rule 7/7, wired mod 10/10.
- `npm test`: 132/132 pass. `npm run typecheck` passes. `npm run build` passes (OpenCode GUI bundle and Claude mod bundle).
- `npm run benchmark`: overall `PASS`, safety guardrails `PASS`, no regressions. `src/core/classification.ts`, `src/adapters/opencode/`, data, scripts, and `vite.config.ts` are unchanged.
- Q1, part 1: `claude plugin validate` passes for `dist/claude-desktop/reasoning-router` (the only warning is the plugin-directory `ICON_MISSING` notice) and for the `dist/claude-desktop` marketplace. The hooks, calls, and state keys it lists match this Story.
- Q1, part 2: `register` type-checks as the engine's `Register` against the installed Claude Code 2.1.330 declarations (scratch tsconfig outside the repository; the check was confirmed to detect errors).
- The bundle (`register.js`, about 46 kB, unminified) has no `import`, `import()`, `require`, or Node APIs, and uses the environment's global `h`.
- `npm pack --dry-run` excludes `dist/claude-desktop/**`.
- `node_modules` was populated with `npm ci` from the committed lockfile. `package-lock.json` is unchanged and no dependency was added.

**Not validated:** Q2–Q10. That covers Desktop rendering, command behavior in Desktop, origin kinds, live correlation, hook mutation in a live turn, serialized effort, cache effects, cleanup at runtime, and provider behavior. No installation or inference occurred.

**Observed risk:** the unchanged classifier rates "Fix the typo in README.md" as `COMPLEX`/`HIGH`. In AUTO that would request `high` effort for a trivial edit. This is a classifier calibration matter outside this Story's scope (classification must not change here). Record it for a future classifier Story.

## 19. Installation and Q2–Q4 verification — 2026-12-08

**Authorization.** The owner authorized installation for Q2–Q4 (no inference).

**Installation.** The artifact was rebuilt and `claude plugin validate` passed for the plugin and the marketplace. The local marketplace `reasoning-router-local` was added at user scope and points at the worktree build output. `reasoning-router@reasoning-router-local` 0.1.0 was installed at user scope and is enabled. The installed `hooks/register.js` is byte-identical to the build.

**Results (owner-observed, layer L2, no inference)**

| Check | Result |
|---|---|
| Q2: Desktop interface availability | **PASS.** The band and mode buttons rendered in a Code tab session on Claude Code 2.1.330. |
| Q3: commands without inference | **PASS.** `/reasoning-router` status and mode arguments answered locally with no model turn. |
| Q4: human-origin identification | **PASS (probe worked).** The dropped composer prompt arrived with `origin.kind` = **`sdk`**. |

**Consequence.** Under the D2 rule, Desktop composer prompts are currently unqualified. Every ADVISOR and AUTO turn therefore preserves the request as `ineligible origin`, and nothing is classified or overridden. Q5–Q9 cannot produce eligible turns until the owner decides D2 for `sdk`.

**Not established.** The origin kind of app-generated Desktop deliveries (for example, session or CI notifications) was not observed. They may also arrive as `sdk` and be indistinguishable from typed prompts.

## 20. Owner decision D2 — 2026-12-08

The owner chose **option (a)**: `sdk` is a qualified origin for both ADVISOR and AUTO, alongside `composer`.

**Accepted caveat.** App-generated Desktop deliveries may also arrive as `sdk` and be indistinguishable from typed prompts. The remaining safeguards still apply:
- meta, command, delivered or queued, attachment, and `ultrathink` exclusions;
- the exact-model check and effort-only scope;
- explicit opt-in to AUTO.

The worst case is that one automated turn runs at the mapped effort instead of the session effort.

**Change.**
- `QUALIFIED_ORIGINS` is now `{ composer, sdk }`.
- Tests: `sdk` is eligible and AUTO-routed; `bridge`, `peer`, `unclassified`, `task-notification`, and `plugin` remain unqualified.
- Plugin version is 0.1.1. The artifact was rebuilt and `claude plugin validate` passes.
- The installed copy is still 0.1.0, so the new rule is not active in Desktop until the owner authorizes an update.

## 21. Live verification preparation — 2026-12-08

**Authorization.** The owner authorized updating the installed mod and running the three live checks (Q5, Q6+Q8+Q10, Q9).

**Observability gap fixed (0.1.2).** Section 12 requires observing the answering model (Q6), the override on every step (Q8), and cache tokens (Q10), but 0.1.1 surfaced only the last step outcome. Version 0.1.2 records, per main-loop turn and only in volatile session state:
- the API-reported `usage.model`;
- the number of steps with usage;
- summed `cache_read_input_tokens` and `cache_creation_input_tokens`.

`/reasoning-router status` shows these together with steps seen and steps with an override requested. The data is prompt-free; observation failures are caught and never affect the response; subagent steps are excluded.

**Validation.**
- Tests: 135/135 pass, including two new observation tests.
- Typecheck and build pass. The benchmark is `PASS`.
- `claude plugin validate` passes. `register` remains compatible with the installed 2.1.330 `Register` type.

**Installation.** The installed plugin was updated 0.1.0 → 0.1.1 → 0.1.2. The installed bundle is byte-identical to the build.

**Evidence boundary.** `usage.model` and token counts are API-reported values at L3. The effort actually serialized (L4) is not visible to the mod and remains UNKNOWN unless separately observed. Provider behavior (L5) is not claimed.

## 22. Live verification results — 2026-12-08 (installed 0.1.2)

The owner ran the three authorized turns in a new Code tab session on `claude-opus-5-5` at effort `medium`.

| Check | Owner-reported observation | Result |
|---|---|---|
| Q5: ADVISOR correlation | Band showed no recommendation. Status: `preserved: no correlated submission`; 1 step seen, 0 overrides, answering model `claude-opus-5-5`, ended `answer`. | **FAIL** (correlation). Preservation held. |
| Q6: AUTO effort override | Status: `preserved: no correlated submission`; 2 steps seen, 0 overrides, answering model `claude-opus-5-5`. | **FAIL** (no eligible turn, so no override requested). Fail-open and model preservation held. |
| Q8: tool continuation | Both steps of the tool-using turn were attributed to the same `turnId` record (2 steps seen). | **PARTIAL.** Identity is stable across the continuation; the override could not be exercised. |
| Q10: cache observation | Cache read 118,768 and written 2,476 tokens over 2 steps, with no effort change. | Recorded (informational baseline, no claim). |
| Q9: interruption cleanup | Status after Stop: ended `aborted`, 1 step seen, answering model not reported. Band state after `/clear` was not reported. | **PARTIAL PASS.** Abort finalization works; `/clear` reset is unconfirmed. |

**Diagnosis (inference, not yet verified).** `NO_ADMISSION` means `turn.start` found no admission slot at all. A text rewrite would have produced `TEXT_CHANGED`, and an unqualified origin `UNQUALIFIED_ORIGIN`. Q4 proved that `prompt.submit` fires for Desktop prompts. The most likely cause is that on the Desktop SDK host, `prompt.submit`'s `next` resolves when the prompt is queued, before `turn.start` fires. The type contract allows this ("or it was queued behind the running one"). The Section 5 rule closes the slot when `next` settles, so every Desktop turn is uncorrelated.

**Safety outcome.** Every turn preserved the native request. No override was requested; the model stayed `claude-opus-5-5`.

## 23. Owner decision — correlation amendment — 2026-12-08

The owner authorized amending Section 5, releasing 0.1.3, and re-running the three live checks.

## 24. Correlation amendment implementation (0.1.3) — 2026-12-08

**Change.**
- `TurnCorrelator.admit` returns a settle function that takes an outcome: `entered`, `dropped`, or `failed`.
- `register.ts` reports `dropped` when `next` resolves with `{ drop }` and `failed` when it rejects; otherwise `entered`.
- An entered candidate stays queued. Rejected admissions (commands, meta, delivered or queued, unqualified origin) are discarded at settle, so a local command never blocks the next prompt.
- `turn.start` consumes the slot on any main-loop turn with text; continuations and subagent turns do not consume it.
- Admission age uses `$.clock.now()` with a 60-second TTL. An unknown, non-finite, or future-dated time expires the admission, so the request is preserved.
- Each summary records `correlation: "in-flight" | "queued"`, shown in `/reasoning-router status` as `correlated …`. That tells the re-run which path Desktop takes.

**Validation.**
- Focused tests: 40/40 pass. They cover:
  - queued and in-flight correlation;
  - drop, failure, TTL, non-finite and future-dated clocks;
  - mismatch consumption, continuation non-consumption, overlapping and queued-pair ambiguity, single use;
  - rejected command admissions not blocking the next prompt;
  - the Desktop order through the wired hooks.

**Risk accepted with this amendment.** Within 60 seconds, a different main-loop turn whose text has exactly the same digest as the admitted prompt would be treated as that prompt. Its classification would be identical, because classification depends only on the same text.

## 25. Owner decision — reproducible qualification — 2026-12-08

The owner rejected the manual live-check procedure as slow, painful, and not reproducible. The owner authorized amending this Story and implementing two automated levels with no paid inference.

## 26. Reproducible qualification — implementation and evidence — 2026-12-08

**Command:** `npm run qualify:claude` builds the artifact and runs `scripts/claude-desktop/qualify.mjs`. It needs a local Claude Code CLI (`CLAUDE_BIN`, `CLAUDE_CODE_EXECPATH`, or `claude` on `PATH`). It exits non-zero on any failure and writes `dist/claude-desktop-qualification/report.json` (generated, not committed). GitHub CI has no Claude Code CLI, so `npm test` remains the CI gate.

1. **`claude plugin validate`** on the artifact.
2. **Engine-level mod tests** (`scripts/claude-desktop/mod-tests/reasoning-router.test.ts`, six tests) are run by `claude plugin test` on a staged copy of the built artifact. They drive the real engine hook chain, with test hooks standing for the engine beneath the mod. They cover:
   - MANUAL pass-through;
   - AUTO in the Desktop (queued) order and the in-flight order, with every step rewritten and subagents untouched;
   - drop beneath the mod, unqualified origin, and TTL expiry preserving the request;
   - ADVISOR recommending without mutation;
   - display-only commands.
3. **Headless SDK sessions** (ten scenarios). Each runs a fresh `claude -p --input-format stream-json` process with `--plugin-dir` on the artifact and a temporary `HOME`/`CLAUDE_CONFIG_DIR`. The API key is a dummy and `ANTHROPIC_BASE_URL` is a local fake Messages API (`scripts/claude-desktop/fake-messages-api.mjs`, Node built-ins only). The fake API scripts one `Read` tool call for README prompts and records every request body. The runner refuses any non-`127.0.0.1` URL. No credential or setting from the caller's environment is passed to any `claude` invocation after the version probe (validate, mod tests, and sessions each get an empty temporary config). This is **loopback endpoint configuration, not enforced network isolation**: no sandbox blocks other outbound connections, and the run does not prove that none occurred. A stray request to the real API would carry only the dummy key and fail authentication, so no paid inference is possible. Each scenario asserts the serialized `output_config.effort` and `model` of every request, plus the mod's own status:

| Scenario | Assertion |
|---|---|
| Q3: commands | No Messages API request for any command; usage text for invalid arguments |
| Q7: MANUAL | Tool turn (2 or more requests): every request `medium`, model unchanged |
| Q5/Q7: ADVISOR | Every request `medium`; post-submission recommendation; turn correlated; 0 overrides |
| Q6/Q8/Q10: AUTO | Every request of the tool turn serialized `low` (L4), model unchanged; status step count equals request count; answering model reported; turn correlated |
| Uncertain | Native `medium`; `uncertain classification` |
| `ultrathink` | Not overridden; `explicit effort request` |
| Native `max` | Every request `max`; `native max` |
| Unsupported model | `claude-sonnet-5-5` with native effort; `model changed or unsupported` |
| Q4: probe | Probed prompt never sent; origin `sdk` recorded |
| Q9: interruption | Interrupt control request ends the turn `aborted`; `/clear` resets to MANUAL |

**Result on Claude Code 2.1.330 (artifact 0.1.3).** `QUALIFICATION PASSED`: validate PASS, mod tests 6/6, 10/10 scenarios.

**Negative controls.** These sabotaged copies were staged outside the repository and run with `RR_PLUGIN_DIR`:
- **Effort rewrite disabled:** mod tests 4/6, and the AUTO scenario fails (`serialized efforts medium,medium`). The qualification fails as required.
- **0.1.2 admission lifecycle** (slot deleted when `prompt.submit` settles): mod tests 4/6, and every correlation-dependent scenario fails with no correlated turn. This reproduces the Desktop live failure of Section 22: the headless SDK path also resolves `prompt.submit` before `turn.start`, which is consistent with the Section 24 diagnosis. It does not prove that the Desktop application orders events identically in every case.

**Finding during implementation.** Under `claude plugin test`, `$.clock.now()` is unanswered unless a test answers it. An unknown time correctly expires admissions (preserve), so the engine tests answer `clock.now` explicitly.

**Evidence boundary.**
| Layer | Status |
|---|---|
| Native engine qualification (`claude plugin test`, real hook chain, test hooks standing for the engine) | Established on 2.1.330 |
| Headless SDK qualification (`claude -p`, the SDK path Desktop uses) | Established on 2.1.330 |
| Observed HTTP request serialization (`output_config.effort`, `model`, as received by the local fake API) | Established (L4) for the headless SDK path |
| Desktop-specific runtime behavior (the app's own event order, 0.1.3 correlation inside Desktop, band rendering after Q2) | **Not established.** Inferred from the shared SDK path and the Section 22 observation. Headless SDK qualification is not Desktop runtime qualification. |
| Actual provider behavior (acceptance, reasoning depth) | Not established (L5 not claimed) |
| Cache, latency, cost, and quality effects | Unmeasured |

Remaining owner-led verification, once per release: open a new Code tab session and confirm the band renders and its buttons switch mode (no inference). Optionally, one short ADVISOR or AUTO turn whose `/reasoning-router status` shows `correlated queued` or `correlated in-flight` would confirm 0.1.3 correlation inside Desktop; that turn is inference and needs owner authorization.

## 27. Gate status

- **Gate 1:** approved 2026-12-08.
- **Gate 2:** authorized 2026-12-08; implementation complete.
- **Q2–Q4:** passed live. D2 = option (a).
- **Correlation amendment (0.1.3):** confirmed on the headless SDK path by reproducible qualification and negative control; not yet re-observed inside the Desktop app.
- **Reproducible qualification:** passed (Section 26); approved by the owner as the reference local regression mechanism.
- **Final implementation review:** Section 28; verdict READY_FOR_OWNER_ACCEPTANCE.
- **Owner acceptance:** accepted 2026-12-08, within the evidence boundary of Section 26. Acceptance does not establish Desktop-specific runtime behavior of 0.1.3, provider behavior, or cache and efficiency effects; the owner-led band check remains once per release.
- **Delivery:** owner authorized commit, push, and a pull request against `main` on 2026-12-08. The owner then authorized the merge: [Hopeful117/reasoning-router#13](https://github.com/Hopeful117/reasoning-router/pull/13) was merged into `main` on 2026-12-08 (CI `validate` passed).

## 28. Final implementation review — 2026-12-08

The owner provisionally accepted the qualification results and requested a focused final review without expanding scope.

**Implementation.** No correctness defect was found against Sections 4–9 and the acceptance criteria. The 0.1.3 change models the engine contract that `prompt.submit` may resolve when the prompt is queued: a depth-one queue consumed by the next main-loop turn, with ambiguity on overlap, a TTL, and discard on drop or failure. It still correlates the in-flight order (engine test), and the 0.1.2 negative control fails on the headless path independently of the new fixtures. It is a lifecycle correction, not a fixture accommodation. Residual low-severity observations, accepted without change to the installed artifact:
- If `$.state.set` fails in `turn.start` after classification, the engine skips that hook; the turn record still drives AUTO steps while the band shows the previous summary. The decision itself is valid; only the display lags.
- A slot whose turn starts in MANUAL, or a prompt the host folds into a running turn, lingers until it expires, a new admission makes it ambiguous, or the session ends. Both outcomes preserve. Its digest stays in process memory only.

**Corrections made in review** (no change to the built mod; the rebuilt `register.js` is byte-identical to the installed 0.1.3):
- Removed the unused `MAX_TURN_RECORDS` constant and corrected the Section 5.2 bound.
- Runner: `claude plugin validate` and `claude plugin test` now also run with an empty temporary config instead of the caller's environment; every synchronous `claude` call has a deadline; a session that does not exit is sent SIGTERM, then SIGKILL; SIGINT/SIGTERM remove temporary directories and kill children; the mod-test step fails unless every declared test ran and passed; the fake API closes open connections.
- `package.json` excludes the generated `dist/claude-desktop-qualification/` report from the npm package.
- Documentation distinguishes loopback configuration from network isolation and headless SDK qualification from Desktop runtime qualification (Section 26).
