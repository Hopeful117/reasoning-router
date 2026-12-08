# Claude Desktop native feasibility

**Status:** Read-only assessment, accepted by the owner on 2026-12-08 as the basis for design
**Reference runtime:** Claude Desktop 6.28899.6, embedded Claude Code 2.1.330, Agent SDK 0.3.330 (`CLAUDE_CODE_ENTRYPOINT=claude-desktop`)
**Primary contract:** the mod type declarations written by Claude Code 2.1.330 (`claude-code.d.ts`, early access)

**Evidence labels:** **[D]** current official documentation · **[T]** installed 2.1.330 type declarations · **[R]** repository or local inspection · **[I]** inference · **[U]** unknown.

No code, installation, configuration change, provider request, or Git change was made for this assessment. DevLog was not consulted: `AGENTS.md` says not to assume DevLog registration for this project.

## Native contracts

| Question | Finding |
|---|---|
| Draft text before submission | **Not available on Desktop.** `$.prompt.read()` returns empty "where the session draws no box (… an SDK host)". The `prompt.fill` refusal `no_composer` covers "a surface that draws its own composer". `prompt.edit` covers the engine's own editor. The `app` change origin is "reserved, nothing raises it as shipped". **[T]** |
| Submitted text, attachments | `prompt.submit` carries `text`, `origin`, `wait`, optional `attachments` (present only with non-text items), `isMeta`, `command`, and `turnId` (set only when delivered into a running turn). **[T]** |
| Turn identity | `turn.start` creates `turnId` and carries the settled prompt `text` and optional `agentId`. Every `turn.step` and the `turn.complete` of that turn carry the same `turnId`. On the main loop, `turn.start` "comes after `prompt.submit` settled the text and the UserPromptSubmit settings hooks ran". `prompt.submit`'s `next()` resolves once the turn has started. **[T]** |
| Main vs. subagent | `agentId` is absent on the main loop and present for subagents and teammates. **[T][D]** Whether side requests (`$.model.complete`/`fork`, compaction, titles) raise `turn.step` is **[U]**. They are defined outside turns. **[I]** |
| Request-scoped effort and model | `turn.step`: "A hook rewrites `model` or `effort` going down; the rest is pinned." Effort: "A rewrite lasts one step." Numeric effort is refused on public builds. `effort` is absent on models without effort or when `CLAUDE_CODE_EFFORT_LEVEL` is `auto`/`unset`. **[T][D]** |
| Continuations and retries | Tool continuations are later `turn.step`s with the same `turnId`. API retries are internal to a step. An availability fallback changes `e.model` for the current turn only. A content fallback switches the session model. **[T][D]** |
| Native settings | `$.session.model()` is read-only. There is no session-effort getter or setter. **[T]** |
| Commands without inference | A `command.run` hook that answers `{ text, isTextDisplayOnly: true }` without calling `next` runs no turn. With `immediate`, a command runs mid-turn, but display-only is then not honored. **[D]** |
| UI | `AbovePrompt`, `AbovePromptList`, `Pane`, `PromptHint`, and `SessionMode` render on Desktop. `BesidePrompt` requires Claude Code **2.1.331 or later**, so it is unavailable here. **[D][T]** |
| Observation | Each `turn.step` result has `usage` with the answering `model`. `turn.complete` has `durationMs`, `reason`, `isAborted`, and `usage`. The step result does **not** report the effort sent. **[T]** |
| Session lifecycle | `session.start` fires once per process per plugin load. `session.end` carries `reason` (`clear`, `resume`, `logout`, `prompt_input_exit`, `other`) under a 1.5 s shared budget. On SDK hosts, `session.start` reports `surface: null` and `isInteractive: false`. **[T][D]** |
| Cache cost of effort changes | For forks: on a model without per-message effort, a different level "writes the whole conversation again". Per-message effort requires `CLAUDE_CODE_MODEL_CAPABILITIES=per_turn_effort` (not set on the reference machine). Comparable main-thread cost is **[I]**. **[T]** |

## Anthropic capability inventory (not a mapping)

- **Desktop models documented:** Opus 4.6, 4.7, 5, 5.5; Sonnet 4.6, 5, 5.5; Haiku 5.5; Fable. **[D]**
- **Aliases:** `opus`, `sonnet`, `haiku`, `fable` follow the provider and change over time. Pin with full IDs. **[D]**
- **Effort:** `low`, `medium`, `high`, `xhigh`, `max` on the Opus 5.5 / Sonnet 5.5 / Haiku 5.5 / Fable families. No `none`. Unsupported levels fall back downward. The default is `medium` on the 5.5 models and Fable. **[D]**
- **Thinking:** adaptive and cannot be disabled on the 5.5 models or Fable. The `ultrathink` keyword may raise a turn to `xhigh`. **[D]**
- **Caps and allowlists:** `maxEffortLevel`, organization caps, and `availableModels` can override choices. **[D]**
- **Reference session:** `claude-opus-5-5` at effort `medium`, with no local effort or model overrides. **[R]** Entitlement beyond that model and Haiku is **[U]**.

## Verdicts

| Capability | Verdict |
|---|---|
| Native Desktop UI | **GO** (without `BesidePrompt`) |
| Pre-submission passive Advisor | **NO-GO** on 2.1.330. Replaced by an observational post-submission Advisor. |
| MANUAL | **GO** |
| Automatic effort | **CONDITIONAL GO.** Needs runtime evidence that the rewrite is honored and observable. |
| Automatic model | **CONDITIONAL GO.** Deferred to Story 0014. |
| Combined model and effort | **CONDITIONAL GO.** Deferred. |
| Turn-aware routing | **CONDITIONAL GO.** Desktop composer origin and correlation need confirmation. |
| Dynamic per-step routing | Technically possible; **not recommended** before cache-cost measurement. |

## Existing Claude mod reference

The DevLog Companion mod (a separate project) shows a working Desktop pattern. It is installed from a local directory marketplace at user scope, registers a command in `session.start`, toggles with `command.run`, draws an `AbovePrompt` band and a `Pane`, and declares a typed `$.state` contract. Its installer copies sources into the marketplace folder, and the installed version drifted from the source. Reasoning Router should not copy that step and needs no runtime dependency on it.
