# Story 0004 — AUTO / MANUAL Controls

**Status:** ACCEPTED WITH DOCUMENTED LIMITATIONS — SERVER QUALIFICATION PASSED — NATIVE DESKTOP/TUI FEEDBACK DEFERRED — PERMANENT INSTALLATION NOT AUTHORIZED
**Depends on:** Story 0003 — ACCEPTED WITH DOCUMENTED LIMITATIONS

## Product objective

Give the user an explicit, understandable choice between:

- **AUTO:** Reasoning Router may adapt reasoning effort on requests that satisfy the existing route, capability, eligibility, classification, and fail-open safeguards.
- **MANUAL:** Reasoning Router does not modify request options; OpenCode's normal selected model/variant and provider behavior remain in control.

The user remains in control. MANUAL is not a new effort value and does not replace OpenCode's native effort/variant selection. Gate 1 and Gate 2 were approved and implementation is complete. The owner accepts Story 0004 with documented limitations: server control behavior is qualified, while native success feedback remains a required but deferred acceptance item. Desktop palette discovery was observed, but Desktop success notifications failed. TUI automation was demonstrated, but native TUI plugin activation is blocked and its actions/feedback were not evaluated. Packaged Release qualification is not established. Permanent plugin installation is not authorized.

## Current evidence and native integration options

The repository currently targets OpenCode host `2.4.2` with `@opencode/plugin` `2.4.0`. Context7 documentation lookup was unavailable because its monthly quota was exceeded. DevLog project resolution for `reasoning-router` returned `ENTITY_NOT_FOUND`. Findings below are grounded in installed SDK declarations and pinned host source at `anomalyco/opencode` commit `fc31a485317970bcf6be7b431a9830aaef875731`; they are not runtime UI validation.

### 1. Native reasoning-effort selector / model variants

The installed `@opencode/schema` model contract includes model variants, and `Model.Ref` carries an optional selected `variant`. The plugin SDK exposes `model.transform` and a `ModelEditor` that can update model catalog entries. These are supported SDK capabilities for editing model metadata/catalog inputs. The pinned host also resolves the selected variant into model settings/body/provider options before model construction.

This is **not established as a supported mode-control integration**. No SDK declaration provides an API to add an independent AUTO/MANUAL setting to the native reasoning-effort selector. Reusing or synthesizing model variants as mode labels could change provider options, confuse effort selection, or rely on Desktop presentation behavior not validated here. Do not implement this path unless pinned host/UI evidence and owner-approved semantics prove the selector can represent a non-provider mode without changing the selected effort.

### 2. Native OpenCode command

**Server command (source-confirmed):** the supported registration API is `ctx.command.transform(editor => editor.add({ name, description, execute }))`; `transform` returns a `Registration` with `dispose()`. Proposed server command name is exactly `reasoning-router`; user syntax is `/reasoning-router auto` or `/reasoning-router manual`, where the server receives raw `prompt.text` equal to `auto` or `manual`. Invocation includes typed `sessionID`, parsed prompt metadata, and delivery mode. Pinned host `SessionCommand.execute` waits for plugin activation and calls the registered callback locally in the session's instance. The callback returns `Promise<void>`: it can synchronously change volatile mode and finish without provider inference. Desktop and TUI take the slash-command branch and invoke the command endpoint instead of the normal prompt-submit branch. No `session.prompt` call is needed.

Host lifecycle caveat: normal Desktop server-command submission commits the composer's current agent/model/variant selection before invoking the command (`sendCommand` → `applySelection`); the TUI server-command branch similarly commits selection. This is host command behavior, not a mode-hook write. Gate 2 approves preferring direct GUI command-palette actions and thin TUI plugin commands that call the server API directly, avoiding the composer submission path. Verify this behavior through SDK/source-level tests where possible; do not use slash interception for GUI actions. If the supported direct palette path still commits selection, stop and report the limitation without implementing an unsupported interception.

The command registry is a `Map` keyed by exact name and uses `Map.set`: duplicate registrations replace the current definition, with effective winner dependent on registration order; there is no atomic reservation or supported collision negotiation. The implementation checks `command.list()` before and after registration, identifies its callback by a unique description marker, refuses a pre-existing name, and disables AUTO if a later `command.updated` event shows the command was replaced. GUI/TUI actions also verify the marker before dispatch. A concurrent later registration can still race the checks; this residual host limitation is fail-closed where observable. Disposing a returned registration is supported. These are pinned-source findings, not a claim of runtime UI discovery.

**Feedback (SDK/source-confirmed boundary and proposed thin bridge):** the server callback itself returns no result value and has no UI handle, so it cannot display success, rejection, or current mode. The installed GUI extension supports plugin commands, access to the routed session, and success/error toasts; TUI supports named slash commands, current route/session access, and toasts. Both expose the standard OpenCode client `session.command` API, whose `Promise<void>` resolves on successful server command completion and rejects on command failure. A thin GUI/TUI command can therefore dispatch `session.command` with only the selected session ID, command name `reasoning-router`, and argument `auto`/`manual`, then toast the requested mode on resolve or the failure on reject; it must not forward prompt content, attachments, agents, or skills. This uses the existing command API, not custom RPC, an event bus, or another framework, and it does not submit a model prompt. Desktop's local slash-command interception and coexistence with the server slash entry must be runtime-tested; TUI's pinned prompt path checks local keymap slash commands before server commands.

This bridge can acknowledge a successful requested transition and a rejection. It cannot truthfully provide a persistent “current mode” display: there is no read endpoint for this private server memory, and a duplicated client-side mode cache could drift. Defer a persistent mode indicator to a separately scoped UI increment unless a supported shared read mechanism is approved. Do not use `session.prompt` for status or acknowledgement.

### 3. Independent plugin UI/control

The SDK exposes distinct supported GUI and TUI plugin extension APIs for command actions and feedback. Gate 2 approves thin client entrypoints solely to invoke the server command and report its result; this is not a persistent panel/status indicator or a custom communication layer.

## Recommended initial UX

The server registers `reasoning-router` and accepts `/reasoning-router auto` or `/reasoning-router manual` at the host command endpoint. The GUI and TUI expose the two approved palette actions (“Reasoning Router: Enable AUTO” and “Reasoning Router: Enable MANUAL”) and call that server endpoint directly for the current session, avoiding composer slash interception and its selection-commit behavior. Actions toast only after a confirmed server result. Command descriptions explain MANUAL default, session scope, and the possibility that AUTO overrides selected effort on eligible requests. A persistent current-mode display is deferred; do not keep a second client-side mode state.

Prefer this over trying to modify the native effort selector: the host already offers a supported command extension and a session identity on command invocation, whereas an independent AUTO/MANUAL value inside the native effort selector has not been established as supported.

## Gate 1 approved mode semantics

- **Default:** MANUAL. Missing, unreadable, malformed, or unrecognized mode state also means MANUAL. AUTO is opt-in.
- **Scope:** current OpenCode session. A setting applies to the session named by the command invocation and must not leak to another session.
- **Selection/visibility:** explicit AUTO and MANUAL commands; Desktop/TUI client extensions acknowledge the requested transition after the server command resolves and report a rejected transition on failure. Command help documents MANUAL as the initial mode for each session. No persistent mode indicator is included.
- **Persistence:** process-local, session-keyed memory only. It introduces no persisted preference and resets to MANUAL after plugin/host reload or process restart. Do not use plugin storage.
- **Reloads:** after reload, all sessions safely begin in MANUAL unless the owner later approves a persistent preference.
- **Native effort interaction:** MANUAL performs no request-option writes, preserving OpenCode's native selected variant/effort behavior exactly. In AUTO, the existing Story 0003 safeguards remain in force and a qualifying route may override the request-scoped effort. Command help must warn that AUTO may override a manually selected effort for eligible requests. Switching to MANUAL affects the next not-yet-prepared request; it cannot undo a request already prepared or transmitted.
- **Immediate disable:** the command updates the session mode synchronously before its callback completes; subsequent hook executions in that session observe MANUAL. In-flight/prepared requests are not retroactively changed.
- **Mode boundary:** mode-control policy is a separate core policy from classification and provider-specific mapping. The adapter reads mode, asks the policy whether routing is enabled, then uses the unchanged Story 0003 route/classification policy only in AUTO.
- **Fail open:** any absent or invalid mode, in-memory state error, or control-path failure is MANUAL/no-write. Never silently turn on AUTO.
- **Compatibility:** command names must be namespaced and avoid collision with DevLog Companion. Do not alter or replace its plugin registration/configuration. Validate both registrations and unique discoverability without changing active OpenCode configuration.

The owner approved all seven Gate 1 decisions: MANUAL default/AUTO opt-in; session scope; volatile process-local state and reload reset; namespaced command UX rather than native selector/UI injection; no persistence; Desktop-first validation with a separate TUI assessment; and separate scope for Stories 0005/0006, OpenCode V1, and any future Claude Code adapter.

## Architecture boundaries

- Keep AUTO/MANUAL evaluation in a small policy boundary separate from `src/core/classification.ts` and `src/core/routing-policy.ts`.
- Keep command registration, session-scoped mode lookup, and hook integration in the OpenCode adapter.
- Represent MANUAL by absence from a process-local `Set<Session.ID>` of explicitly AUTO sessions; never persist this state. Validate that the invocation ID is a nonempty host session ID (`ses` prefix) before state access. Proposed maximum is 128 AUTO sessions per plugin instance. When full, reject a new AUTO transition without evicting another session or changing its mode; the client bridge reports the rejection. MANUAL is always permitted and removes an existing entry.
- MANUAL is a strict no-write path: no field normalization, default materialization, or other request-option edits.
- AUTO reuses Story 0003's exact route/version mapping, one-message structural eligibility, uncertainty handling, and fail-open behavior. It does not broaden conversation eligibility or infer current-turn identity.
- No prompt persistence, routing history, telemetry, additional inference, new providers, or provider/model switching.
- No OpenCode internal patch, unsupported Desktop UI injection, or separate application.
- No conversation/turn-awareness, cache, or per-turn reuse work is included; the current roadmap places that proposal under Story 0006.

## Acceptance criteria

1. The chosen control is exposed through a documented, supported OpenCode plugin capability; unsupported native-selector assumptions are not used.
2. User can explicitly select AUTO or MANUAL for the approved scope and receives a client toast after successful server completion; failed transitions are reported as errors. No persistent mode indicator is required in this increment.
3. Default and all missing/invalid/error states resolve to MANUAL.
4. MANUAL leaves the complete request options object unchanged, including absent fields and unrelated options.
5. AUTO invokes existing Story 0003 safeguards without changing classifier or mapping policy.
6. Mode state is isolated to the approved scope; a session setting cannot affect another session.
7. Disabling AUTO takes effect for subsequent hook executions and does not claim to reverse in-flight requests.
8. Reload resets every session to MANUAL; no preference is persisted.
9. Command registration coexists with DevLog Companion and does not modify active OpenCode configuration.
10. Desktop behavior is validated; TUI compatibility is reported separately and is not assumed to require an identical visual control.
11. No prompt data, routing history, telemetry, extra inference, broader eligibility, per-turn cache, calibration, or additional provider support is introduced.

### Acceptance disposition

The owner explicitly accepts Story 0004 with the following evidence boundaries. This disposition does not change the historical results above or turn failed/unevaluated criteria into passes.

| Capability or requirement | Final result |
|---|---|
| Isolated server integration qualification | **PASSED** — `npm run test:integration:server`; two complete runs per invocation, with passing server assertions |
| AUTO/MANUAL server transitions | **PASSED** — accepted native commands and observed state transitions |
| Session isolation | **PASSED** — AUTO state remained scoped to its target session |
| Invalid command rejection | **PASSED** — invalid uppercase argument rejected without changing state |
| Volatile state reset | **PASSED** — restart returned persisted sessions to MANUAL |
| Desktop palette discovery | **OBSERVED** — owner observed both actions; this does not establish notification behavior |
| Desktop success notifications | **FAILED** — both AUTO and MANUAL completed server-side without their required visible success notification |
| TUI automation feasibility | **DEMONSTRATED** — isolated server connection, tmux interaction/rendered-screen capture, bounded evidence, and cleanup |
| TUI plugin activation | **BLOCKED** — the discovered entry remained `inactive, local` even with isolated Bun 1.4.5 explicitly selected |
| TUI command execution and feedback | **NOT EVALUATED** — palette actions were absent |
| Packaged Release qualification | **NOT ESTABLISHED** |
| Native Desktop and TUI feedback acceptance | **DEFERRED, NOT PASSED** — remains a requirement for future native UI qualification |
| Final owner acceptance | **ACCEPTED WITH DOCUMENTED LIMITATIONS** |
| Permanent installation | **NOT AUTHORIZED** |

Server qualification uses an isolated real OpenCode 2.4.2 server and test-only instrumentation in a disposable plugin copy. It does not establish provider serialization/acceptance, actual reasoning behavior, packaged Release UI behavior, or successful native notifications.

## Test strategy

- Unit-test mode normalization/defaulting, AUTO/MANUAL decisions, scope isolation, and error-to-MANUAL behavior.
- Verify MANUAL preserves the request object and every option exactly (including key absence).
- Verify AUTO delegates unchanged to the existing route and mapping safeguards.
- Test command registration, exact argument validation, duplicate-name collision behavior, MANUAL default, client command dispatch, success/error toast behavior, and plugin coexistence using deterministic SDK contract fixtures. Prove the client bridge never invokes `session.prompt`.
- Test mode transitions across requests within one session and isolation across two sessions.
- Verify process/plugin reload semantics by constructing fresh adapter state; do not activate the plugin or modify user configuration for synthetic tests.
- If owner-approved, perform controlled Desktop validation and separately assess TUI behavior. Do not claim UI compatibility from type declarations alone.

## Risks and limitations

- Native variant/effort selector integration as an independent AUTO/MANUAL control is not established by the inspected SDK contract.
- Plugin command APIs and storage methods are SDK-supported; a dedicated plugin-owned graphical toggle is not established.
- Session-scoped volatile state resets on reload and must fail to MANUAL when unavailable.
- A command and `session.context` callback can race with in-flight work; only future hook executions can be guaranteed to observe a change.
- MANUAL's no-write guarantee must cover the whole request option object, not just `reasoningEffort`.
- Story 0003 does not establish effective outgoing effort, serialization, provider acceptance, actual behavior, or reliable existing-conversation follow-up exclusion.
- OpenCode Desktop is primary; TUI command discoverability requires separate evidence.
- Plugin coexistence must be tested without changing/removing the existing DevLog Companion entry.

## Gate 2 approved implementation design

### Proposed bounded state/lifecycle

- Keep a `Set<Session.ID>` only in the server adapter instance. Absence means MANUAL; membership means AUTO. MANUAL deletes the ID.
- Hard maximum: **128** tracked AUTO session IDs per plugin instance. This is a conservative initial engineering bound, not a measured host maximum. At capacity, reject only an AUTO transition for a session not already in the Set; repeated AUTO for a tracked session is idempotent. Do not evict or alter any existing session. MANUAL always succeeds/removes if present.
- Accept only the SDK's host-validated session identity and defensively require a nonempty string beginning `ses`. Never key by workspace/tab/project or prompt-derived values.
- Subscribe to the pinned durable `session.deleted` event and delete its `sessionID`. If subscription setup fails, routing still fails MANUAL on state-access errors and the 128-entry cap prevents unbounded growth; tests must cover that fallback without adding diagnostics or logs.
- Plugin setup returns cleanup; call `dispose()` for the command registration, abort the event subscription, and clear the Set. Reload/restart creates an empty Set, so every session returns to MANUAL. No SDK plugin storage or persistence.
- JavaScript callback execution is synchronous between capacity check and `Set.add/delete`; do not await in that critical section. Hook execution snapshots membership when it checks the Set. Changes affect later hook checks only; an already-started callback/request is not retroactively changed.
- Missing/invalid IDs, malformed command arguments, capacity rejection, event/state errors, and any mode-control exception never enable AUTO. The hook catches state errors and preserves options (MANUAL); command-side failures reject the command promise for the client toast.

### Implementation files/responsibilities

- `src/core/mode-policy.ts`: pure MANUAL/AUTO decision and argument parsing; no SDK types or mutable state.
- `src/adapters/opencode/mode-control.ts`: volatile bounded Set, session/argument validation, server command, `session.deleted` and `command.updated` monitoring, collision fail-closed behavior, and cleanup.
- `src/adapters/opencode/reasoning-override.ts`: reads mode first; MANUAL returns without classifier/routing calls or any options write; AUTO delegates unchanged to Story 0003 routing.
- `src/adapters/opencode/client-mode-action.ts`: shared TUI caller verifies the exact server command registration, awaits the server API result, and reports only success/failure; no local mode cache.
- `src/adapters/opencode/gui-experimental.cjs`: supported CommonJS Desktop entry with two palette actions, selected-session targeting, command-registration check, and result-dependent toasts.
- `src/adapters/opencode/tui.ts`: supported TUI entry with two palette actions, selected-session targeting, and result-dependent toasts.
- `package.json`: explicit server, TUI, and `gui-experimental` package exports; the GUI bundle requires only the host-provided `@opencode/plugin/gui` module. No new dependency.
- In MANUAL, return before calling the Story 0003 route/mapping code and do not modify any request option.
- In AUTO, delegate to Story 0003 unchanged, preserving its exact route/version, eligibility, classifier, mapping, and fail-open safeguards.
- Register one namespaced server command and accept exactly `auto` or `manual` after trimming; unknown/empty/multiword arguments do not change state and reject with an error for the client toast.
- Use official Desktop GUI and TUI command/toast extensions as thin callers of the existing server command endpoint. No custom IPC/RPC/event bus, persistent indicator, native effort-selector integration, storage, prompt submission, telemetry, or provider inference.

### Gate 2 owner approval record

1. Gate 1: **APPROVED**.
2. Gate 2: **APPROVED**; production implementation authorized within Story scope.
3. Owner design decisions: **APPROVED** — namespaced server command, `/reasoning-router auto` and `/reasoning-router manual`, thin native GUI/TUI actions, transient success/error feedback, persistent mode indicator deferred, session-scoped volatile state, MANUAL default, 128 AUTO-session cap, capacity rejection without eviction, session-deletion and disposal cleanup, reload reset, no persistence, and no classifier/mapping changes.
4. GUI must prefer direct command-palette actions to avoid composer selection commits. If the direct supported API cannot avoid changing selected agent/model/variant, stop and report; do not intercept unsupported UI.
5. Initial implementation: **COMPLETED**.
6. Runtime review: **CHANGES REQUIRED**.
7. Static root-cause investigation: **COMPLETED — INCONCLUSIVE**.
8. Temporary runtime diagnostics and activation: **AUTHORIZED** for a focused notification experiment; **SUSPENDED BY OWNER before Case A** in favor of an automated qualification feasibility study. The temporary staging package and activation entry were removed; the configuration backup is preserved. An owner-controlled reload is still needed to ensure the previously reloaded Desktop unloads the staged plugin.
9. Permanent production correction: **NOT AUTHORIZED**. Permanent installation: **NOT AUTHORIZED**.
10. Final owner acceptance: **PENDING**.

### Owner decision — automated plugin qualification feasibility

The owner considers manual plugin qualification insufficiently reliable, reproducible, and efficient and authorizes a focused feasibility study for agent-executable OpenCode plugin qualification. Story 0004 remains open. The pending temporary notification diagnostic is suspended. Permanent correction, permanent test infrastructure, and permanent plugin installation are not authorized.

At the time of this decision, the temporary diagnostic package was staged outside the repository and its plugin path was appended to the active profile after DevLog Companion; the owner had reloaded Desktop, but Case A had not been reported or collected. No command or prompt was run as part of that pending notification experiment. The temporary entry and package have since been removed; the active configuration matches its preserved backup byte-for-byte. Request an owner-controlled reload to unload the staged plugin before any qualification study that might interact with OpenCode. Do not modify production source or the owner's normal configuration for the study.

#### Feasibility findings (pinned host 2.4.2 / source commit `fc31a485317970bcf6be7b431a9830aaef875731`)

**Conclusion at initial study: feasible in principle, but Desktop qualification needs a debug-capable isolated app build and a small automation harness; the installed release app is not sufficient evidence by itself.** Owner approval below now authorizes a minimal executable Debug-build proof, but not a full qualification framework.

- **Isolated server and actual plugin — FEASIBLE.** Current OpenCode documentation supports `opencode --standalone` for a private server and project-local plugin configuration. A scratch project/config/data root can load the repository's actual plugin without editing the owner's global configuration or using the shared service. Use a local-only deterministic provider stub if a request hook must be exercised; do not use a paid/external provider. A server API/client can inspect command registration and invoke the server command, but this alone does not qualify either graphical surface.
- **Real TUI — FEASIBLE, moderate harness effort.** The CLI supports an explicit `--server` connection. Launch the real TUI in a pseudo-terminal (PTY), with its own temporary config and the same isolated server/plugin; send palette keystrokes and assert terminal output plus sanitized server-side state/events. A PTY library or terminal-screen parser may be needed. The repository's TUI component tests use a render fixture, and therefore are not substitutes for PTY runtime qualification.
- **Real Desktop — CONDITIONALLY FEASIBLE, largest gap.** The pinned Desktop source has a `debugBuild`-gated Chromium remote-debugging port (`OPENCODE_DESKTOP_REMOTE_DEBUGGING_PORT`) and supports `OPENCODE_DESKTOP_TEST_ROOT` to redirect XDG data/config/cache/state plus Desktop/session paths into a disposable root. A debug build can therefore be isolated and driven through Chromium DevTools/Playwright while loading the actual plugin from that root's config. The currently installed Desktop is a packaged release; pinned source disables remote debugging for release builds, and no existing Desktop end-to-end plugin harness was found in the inspected source. Qualification of the installed release UI is therefore **NOT established**. Do not enable unsupported remote debugging or attach automation to the owner's ordinary Desktop profile.
- **Visible notification assertion — FEASIBLE on the debug app.** Playwright/CDP can assert the app's rendered toast DOM/accessible text in the actual Desktop window, not merely that `toast.show` returned. Capture only the allowlisted lifecycle markers and visible toast result. Native OS notification delivery is a separate assertion and is not required to establish the in-app toast acceptance criterion.
- **Server-side behavior and privacy — FEASIBLE with boundaries.** Invoke the actual AUTO/MANUAL palette callbacks and observe success/error UI plus the actual isolated server. To prove hook effects, use a local deterministic provider endpoint and sanitized hook/request-option observations; do not log prompts, bodies, session IDs, credentials, or transcripts. Command-only cases need no provider call or prompt. Never treat a mock server or synthetic SDK fixture as actual-plugin qualification.
- **Source-tree / CI constraint.** The inspected OpenCode source provides application Playwright suites with mock-server fixtures and TUI render tests, but these do not load this repository's plugin into a real Desktop+server+TUI lifecycle. A full upstream source build may be needed for Desktop debug/CDP. At the time of the initial study, this environment had OpenCode CLI `2.4.2` and a graphical display but no Bun executable; tooling must be rechecked before execution. Context7 lookup was unavailable (monthly quota); current official CLI/config docs were consulted, and pinned-source observations are version-specific.

**Smallest practical future qualification target (recommendation only):** one opt-in local runner that creates a disposable OpenCode test root and scratch project; starts a private server with the real plugin; launches Desktop only from a debug build with a localhost-only CDP port; drives AUTO, MANUAL, and direct-toast palette actions; asserts actual in-app toast text and unchanged selection; separately launches the real TUI in a PTY against the same server and checks its action/feedback; and captures bounded sanitized server/lifecycle evidence. Keep command-only cases prompt-free. Add one deterministic local-provider case only if acceptance requires observing a hook transition. The runner must fail closed if it detects the normal profile/shared service, bind CDP to loopback, avoid provider credentials, and always terminate child processes/remove its temporary root. This is not authorized by the current proof.

**Initially unresolved:** whether a debug Desktop build from the pinned source is an acceptable qualification target (rather than the installed release); whether the project wants a source-build dependency/toolchain or can provide an approved debug binary; whether the runner may create ephemeral local files/processes; and which exact Desktop/TUI assertions constitute qualification. The earlier request was truncated after “assert visible…”, so no omitted acceptance requirement was inferred. The owner has since approved the pinned-source Debug target and a minimal isolated Desktop proof only; packaged Release qualification, full framework, TUI, and mock-provider work remain out of scope.

**Study boundary:** no OpenCode process was launched, no plugin was activated for qualification, no command or prompt was executed, no owner config was changed by the study, no provider was contacted, and no test infrastructure or production code was added. The manual notification diagnostic remains suspended; Case A has no result.

#### Owner decision — Desktop Debug proof of feasibility

The owner approves pinned-source OpenCode Desktop Debug as an automated qualification target, with an explicit distinction from packaged Release qualification. Story 0004 remains open and manual runtime validation remains suspended. The owner authorizes a minimal executable, agent-run Desktop automation proof: launch an isolated Debug app, connect to its real WebView through loopback CDP, load a temporary native GUI plugin, invoke a deterministic palette action, assert the rendered toast, collect bounded failure evidence, run twice, and clean up. This does not authorize a complete qualification framework, permanent test infrastructure, Reasoning Router production changes, TUI/mock-provider work, provider requests, or owner-profile/config changes.

Use the established pinned source revision `fc31a485317970bcf6be7b431a9830aaef875731` (OpenCode `2.4.2`). Reuse upstream Debug build, `OPENCODE_DESKTOP_TEST_ROOT`, and loopback-only CDP facilities. Cache/reuse the Debug build outside the Reasoning Router production source tree; rebuild only when absent or stale. Use only a temporary native GUI plugin/action and no prompt/model path. Do not launch, connect to, or interrupt the owner's normal Desktop or shared service. If process/profile isolation, CDP loopback binding, or bounded cleanup cannot be proven, stop.

Debug evidence qualifies only the pinned Debug build and tested scenario. It must not be represented as packaged Release qualification or as resolution of the missing AUTO/MANUAL notifications. No production notification correction is authorized.

#### Minimal Debug proof results — blocked before scenario

The authorized two-run attempt did not reach the palette action or toast assertion. Both runs used isolated temporary roots and the pinned source revision; neither observed a prompt request.

- **Run 1 — FAIL before UI readiness:** the Debug renderer remained on Vite’s “Bundling in progress” page. Desktop IPC port handshakes timed out, and the runner exceeded its bounded execution window. The runner was terminated by the harness before its cleanup handler ran. A proof-owned CLI process group and two identified temporary runtime roots were subsequently inspected, terminated/removed, and verified absent. The packaged owner Desktop process was not touched.
- **Run 2 — FAIL before palette discovery:** the pinned Debug app launched with `packaged: false` and announced a loopback CDP endpoint. The built renderer loaded the `oc://renderer/index.html` target, but the page title was “OpenCode” and its body remained empty. The runner timed out waiting for the command-palette textbox. No prompt request was observed. The runner reported cleanup **PASS**: only proof-owned process groups were targeted and the temporary runtime root was removed.
- **Owner boundary:** the owner’s packaged Desktop/configuration was not used or altered. The active configuration remained byte-identical to its preserved backup. No production source correction, TUI/provider work, commit, or push was performed.

**Outcome:** **NO-GO for this proof attempt; Desktop Debug feasibility remains unestablished.** Neither run produced a palette action or visible-toast assertion, so there is no scenario evidence and no basis to qualify Debug behavior, packaged Release behavior, or the missing AUTO/MANUAL notifications. The renderer startup/readiness blocker is unresolved. Stop here under the approved two-run bound; any further diagnosis or run requires renewed owner authorization. Story 0004 remains open and final acceptance remains pending.

#### Owner decision — server-first qualification proof

The owner acknowledges the inconclusive Desktop Debug result. Suspend all further Desktop build, renderer, and CDP investigation. The preceding NO-GO applies only to that attempted Desktop proof; automated plugin qualification as a whole remains an owner requirement. Story 0004 remains open, and the owner requires autonomous, reproducible technical validation without manual interaction.

The owner authorizes a minimal executable proof against an isolated, real OpenCode server. Reuse the installed OpenCode 2.4.2 runtime, native plugin loading, supported server APIs, and upstream fixtures where available. **Do not build OpenCode from source.** Do not add containers, virtual machines, a general-purpose qualification framework, or production plugin behavior changes. Do not access provider credentials, make external inference, modify the owner's normal configuration/session, interfere with DevLog Companion, resume Desktop automation, implement TUI automation, implement a complete mock provider, correct the notification defect, commit, or push.

The bounded scenario must start an isolated server, await readiness, load the actual Reasoning Router plugin, create two independent sessions, invoke native `reasoning-router` AUTO and MANUAL commands, check accepted and rejected execution, establish session isolation from attributable server-side evidence (not dispatch alone), establish that these controls do not initiate provider inference, restart the isolated runtime and verify volatile state resets, and terminate proof-owned processes/remove temporary state. Minimal test-only instrumentation may be used only outside permanent production behavior. Every assertion must identify its triggering action; unsupported or unobservable assertions must be **NOT EVALUATED**. Run the identical scenario twice without owner interaction and provide one executable reproduction command, bounded timeouts, deterministic inputs, explicit cleanup, and objective per-run PASS/FAIL/NOT EVALUATED evidence.

If the isolated server cannot be started safely, report the precise blocker and stop; do not expand into environment engineering. Desktop Debug remains unqualified; packaged Release qualification, TUI, provider behavior, and the notification defect are outside this decision.

#### Server-first proof results — PASS

The authorized executable proof is `node scripts/story0004-server-proof.mjs`. It was run twice consecutively without owner interaction; both complete scenario runs passed.

- **Runtime:** installed bundled CLI `/opt/OpenCode/resources/opencode-cli`, `opencode v2.4.2`; server API client `@opencode/client` 2.4.0; plugin SDK `@opencode/plugin` 2.4.0; Reasoning Router source version 0.1.0.
- **Isolation/startup:** each run created a disposable project and separate HOME/XDG config/data/cache/state/temp roots, passed only a whitelisted process environment (no provider credentials), started the bundled CLI directly with `serve --hostname 127.0.0.1 --port 0`, waited for the announced ephemeral loopback endpoint, and used the supported `@opencode/client` APIs. The real plugin source was copied to the disposable root and loaded through OpenCode 2.4.2's native project-local `.opencode/plugins` discovery.
- **Temporary observation:** because the mode Set is intentionally private and there is no supported read endpoint, the disposable source copy added a proof-only command that reads the existing in-memory mode for a supplied session. It also wrote bounded accepted/rejected mode-callback outcomes to a mode-0600 evidence file. This instrumentation was outside the repository's production source and was deleted with each temporary root. The runner requires a fresh observation record after every action; command dispatch alone is not treated as proof of a mode change.
- **Assertions in each run — PASS:** actual plugin and native `reasoning-router` command were registered; two distinct sessions began MANUAL; AUTO(A) yielded observed A=AUTO/B=MANUAL; MANUAL(A) yielded observed A=MANUAL/B=MANUAL; AUTO(B) yielded B=AUTO/A=MANUAL; uppercase `AUTO` rejected with `INVALID_ARGUMENT` and left observed B=AUTO/A=MANUAL; B was observed AUTO before server restart and both persisted sessions were observed MANUAL after restart.
- **Inference boundary in each run — PASS:** the runner invoked only the native command and test-only state-observer APIs; it never called the prompt API. Neither session recorded any messages, and the subscribed `session.execution.started` event count was zero.
- **Cleanup in each run — PASS:** both the pre-restart and final proof-owned server process groups terminated and were verified gone; each temporary runtime root was verified removed. No owner Desktop/session/configuration or DevLog Companion was accessed or changed.
- **Run summary:** Run 1 **PASS**; Run 2 **PASS**; 7 scenario assertions passed per run; zero session messages and zero execution-start events per run.

**Limitations:** mode-state evidence uses minimal test-only instrumentation because the production plugin exposes no supported state-read API. This qualifies server-side command behavior, session isolation, rejection, no-inference behavior, and volatile reset for the installed OpenCode 2.4.2 runtime only. It does not qualify Desktop, packaged Release UI, TUI, provider-hook effects, external provider behavior, or the missing AUTO/MANUAL notifications. Context7 documentation retrieval remained unavailable due to quota; DevLog resolution for this repository returned `ENTITY_NOT_FOUND`. No conclusion depends on either unavailable source.

**Recommendation:** **GO for the authorized server-first proof of feasibility**, bounded to the runtime, plugin version, and assertions above. This does not constitute final Story 0004 acceptance or reverse the Desktop-only NO-GO. Keep Story 0004 open; any Desktop follow-up remains suspended unless separately authorized.

#### Owner decision — consolidate server qualification and add a minimal TUI proof

The owner accepts the server-first proof; both autonomous executions passed. Automated, reproducible qualification is now the preferred technical validation methodology for Reasoning Router. Story 0004 remains open and Desktop automation remains suspended.

The owner authorizes consolidation of `scripts/story0004-server-proof.mjs` as the repository-owned integration test `npm run test:integration:server`, preserving its explicit OpenCode 2.4.2 runtime selection/version check, isolation, credential-free environment, native plugin loading, attributable deterministic assertions, bounded timeouts, and process-group cleanup. The proof must not silently fall back to an incompatible `opencode` command. Keep mode-state instrumentation in a disposable test copy; do not add a production read API or generic qualification framework.

The owner also authorizes a minimal automated TUI proof using the compatible real OpenCode TUI runtime and an existing PTY mechanism, if a safe path can be established without adding a runtime dependency or building a terminal emulator. The proof must use the isolated server, actual Reasoning Router server plugin and native TUI entrypoint; programmatically discover and invoke AUTO/MANUAL palette actions; independently observe server-side mode changes; separately assert rendered success feedback for both actions; establish no prompt submission; run twice once a viable path is established; and clean up only proof-owned processes/state. A notification assertion may fail while the automation path remains feasible; report the two outcomes separately. If compatible TUI/PTY automation cannot be established within scope, record the exact blocker and mark the affected assertions **NOT EVALUATED**. Do not infer Desktop behavior from TUI results.

No owner configuration/session, credentials, external provider inference, Desktop/CDP, TUI provider mock, notification correction, production behavior, container/VM, commit, or push is authorized. Stop after updating the Story and testing documentation and completing the requested validation for owner review.

#### Consolidated server integration and TUI proof — TUI blocked at plugin loading

The server proof is now exposed as `npm run test:integration:server` and remains reproducible with the exact OpenCode 2.4.2 bundled runtime. It was invoked twice after consolidation; each invocation ran the identical scenario twice. All four scenario runs passed all seven server assertions. Runtime and SDK versions remain OpenCode `2.4.2`, `@opencode/plugin` `2.4.0`, and `@opencode/client` `2.4.0`. The only runtime selection is `/opt/OpenCode/resources/opencode-cli` or an explicit `OPENCODE_242_BIN`; the runner requires the exact `opencode v2.4.2` version and does not fall back to PATH.

- Every server scenario used temporary HOME/XDG config/data/cache/state/temp roots, an explicit credential-free environment, a direct loopback ephemeral-port server, and native project-local plugin loading. Per-action evidence, deterministic two-session checks, bounded timeouts, restart reset, and process-group cleanup were retained.
- Mode state remains intentionally private in production. The disposable test copy adds a temporary observer and attributable callback records; no production read API or behavior change was added. This is host-runtime evidence, not provider-hook/provider behavior evidence.
- Consolidated reproduction: `npm run test:integration:server`. Both command invocations reported **PASS**; four server scenarios total passed, no messages/execution events were recorded, and all server process groups and temporary roots were verified removed.

The separately authorized TUI attempt is exposed as `npm run test:integration:tui`. It uses the same isolated server, the exact bundled OpenCode 2.4.2 TUI with explicit `--server` and test `--session`, and the already-installed `tmux 3.4` PTY/screen implementation. `tmux capture-pane` reads its rendered virtual screen grid; no custom terminal emulator or new dependency was added. The scenario was attempted twice because the first run established that the real TUI connected to the isolated server, reached its session screen, and accepted programmatic `ctrl+p` palette interaction.

| TUI assertion | Result | Evidence |
|---|---|---|
| Automation feasibility / compatible TUI-to-server connection | **PASS (partial)** | Both runs launched the bundled v2.4.2 TUI under tmux with `--server` set to the isolated loopback endpoint and the created test session; rendered session and palette screens were captured. |
| Native server plugin loading | **PASS** | Existing server-side Reasoning Router command and temporary observer were registered by the isolated server. |
| Native TUI entrypoint loading | **FAIL** | In both rendered command palettes, neither Reasoning Router action appeared. The test copied the actual TUI entrypoint into the isolated XDG plugin directory; no expected action was contributed. |
| AUTO/MANUAL palette discovery | **FAIL** | Both expected titles were absent in both runs; the captured screen showed only built-in suggestions. |
| AUTO/MANUAL command execution and confirmed server-side transitions | **NOT EVALUATED** | Neither action could be selected from the palette. No claim is made about a TUI-triggered mode change. |
| AUTO feedback visibility | **NOT EVALUATED** | No AUTO action completed through the TUI. |
| MANUAL feedback visibility | **NOT EVALUATED** | No MANUAL action completed through the TUI. |
| Prompt/inference absence | **PASS for partial scenario** | In each run, the session had zero messages and the server event monitor recorded zero `session.execution.started` events. |
| Reproducibility | **PASS for observed partial path** | Both runs reproduced successful TUI startup/connection/palette control and the same missing-plugin-action result. This is not a successful end-to-end TUI qualification. |
| Cleanup | **PASS** | Each tmux server process group and session, isolated OpenCode server process group, and temporary runtime root were verified removed. |

**Blocker / uncertainty:** the installed CLI is the compatible version but is an ELF runtime; no `bun` executable is installed on PATH. The pinned upstream CLI-RS note `packages/cli-rs/parity/deviations/F16-typescript-plugins-skipped.md` describes TypeScript TUI plugins as requiring the Bun JS host. This is consistent with the missing actions, but this attempt did not obtain a direct loader diagnostic that proves Bun absence is the exact cause. Do not install Bun or expand environment setup under this authorization. The exact observed blocker is that the actual TUI entrypoint did not load/contribute actions; its root cause remains **UNKNOWN**.

**TUI recommendation:** automated PTY interaction and deterministic rendered-screen capture are feasible, but the authorized end-to-end TUI qualification is **BLOCKED** at native TUI plugin loading. Do not infer Desktop toast behavior from this result. Further TUI work requires an owner-approved compatible TUI plugin host/runtime (or another bounded resolution); no notification fix is proposed.

Testing documentation now records both reproduction commands, compatibility/isolation boundaries, and instrumentation limitations. No new dependencies were installed. `npm run test:integration:tui` exits nonzero for the repeated plugin-loading failure and prints the downstream assertions as **NOT EVALUATED**.

#### Owner decision — focused TUI plugin-host resolution

The owner accepts the consolidated server qualification and demonstrated TUI automation capability. Story 0004 remains open; Desktop automation remains suspended. The owner authorizes a focused investigation of the pinned OpenCode 2.4.2 TUI plugin-loading path and a minimal compatible host adjustment if source evidence confirms an external Bun runtime is required.

If required, obtain an explicitly versioned Bun runtime from an official distribution, verify its artifact integrity where supported, and install it in a reusable location outside production source and normal user configuration. Expose it explicitly only to the isolated qualification process and verify its version at runtime. Do not modify global shell configuration, replace Node/npm, add Bun as a production dependency, or modify normal OpenCode configuration. Stop for owner review if resolution requires rebuilding/patching OpenCode or substantial environment infrastructure; if the minimal host adjustment does not resolve loading, stop rather than broadening scope.

Once resolved, resume `npm run test:integration:tui` twice and record native TUI plugin loading, both palette actions, each confirmed server transition, each rendered success message, no prompt/execution event, and full cleanup. Preserve an objective notification failure if observed; do not speculate or change production notification behavior. Update the reproduction prerequisites in this Story and `CONTRIBUTING.md`. No provider credentials/inference, mock provider, Desktop/CDP, DevLog Companion changes, permanent activation, commit/push, or Story 0005 work is authorized.

#### Focused TUI plugin-host resolution — still blocked

Pinned-source host selection confirmed that an explicit `--server` connection is treated as remote and does not use the local server process as the TUI's Bun host. The installed CLI has no adjacent bundled `opencode` host binary. Under the owner authorization above, official Bun `1.4.5` was downloaded from the `oven-sh/bun` release, its archive SHA-256 was verified as `94559b3b528995a49452f9f2404cec74f2efd7d06e0a000a8cd214b02c3666eb`, and the extracted executable was installed outside the repository/configuration at `$HOME/.cache/opencode-qualification/bun-v1.4.5/bun`. Its reported version is `1.4.5` and revision `1.4.5+a7733435c`. The TUI runner explicitly supplies this executable using `OPENCODE_BUN` only in its isolated process and checks the exact version before launch.

The updated `npm run test:integration:tui` was run twice. Both runs launched the real 2.4.2 TUI under tmux, connected to the isolated loopback server, and opened the native plugin manager. The Reasoning Router TUI entry appeared there as `inactive, local`; the attempted activation did not change that status. Consequently its palette actions remained absent. The compatible host is now present, so the previous missing-Bun explanation is not sufficient to explain the observed result. The exact reason activation does not take effect remains **UNKNOWN**.

| TUI assertion | Result |
|---|---|
| Compatible TUI startup and isolated server connection | **PASS** (both runs) |
| Bun 1.4.5 explicitly selected and version-verified | **PASS** (both runs) |
| Native TUI plugin entry discovered in manager | **PASS** (both runs) |
| TUI plugin activation / entrypoint loading | **FAIL** (entry remained `inactive, local`) |
| AUTO/MANUAL palette actions and server transitions | **NOT EVALUATED** |
| AUTO/MANUAL feedback | **NOT EVALUATED** |
| No prompt submission/execution in partial scenario | **PASS** (both runs) |
| Proof-owned process and temporary-root cleanup | **PASS** (both runs) |

The minimal host adjustment did not resolve TUI plugin loading. Per the owner boundary, stop here; do not broaden investigation into upstream patching/rebuilds or additional infrastructure. TUI end-to-end qualification remains **BLOCKED**, and no Desktop conclusion follows. Bun remains isolated outside production/configuration paths; the runner requires the explicitly versioned executable (overridable with `OPENCODE_QUALIFICATION_BUN`). The script's current failure is reported as a nonzero TUI qualification result. Server qualification remains a separate previously passing proof.

### Initial controlled runtime validation — corrected owner evidence

The focused review and automated preflight passed, so the owner-authorized temporary activation was staged using the established local-directory plugin loader. The active profile was backed up to a dated owner-profile backup; the only temporary plugin entry was appended after DevLog Companion. The owner reloaded Desktop.

- **Desktop Case A — PASS (owner observation):** both Reasoning Router palette actions were present and DevLog Companion remained available.
- **Desktop Case B — FAIL:** corrected owner report: Enable AUTO succeeded server-side but did **not** display its required success notification. The selected agent/model/variant remained unchanged. A bounded local diagnostic recorded the server callback returning successfully for AUTO. No model prompt was submitted during the command check.
- **Desktop Case C — PARTIAL / UNATTRIBUTED:** the owner approved and submitted one eligible request in a fresh session B. Sanitized hook observations included MANUAL/no-effort-change entries, but the wrapper could not attribute an individual hook uniquely to that request. No raw prompt or response was recorded. Session-isolation behavior remains unproven at runtime.
- **Desktop Case D — FAIL:** Enable MANUAL succeeded server-side but did **not** display its required success notification. No model prompt was submitted during the command check.
- **Inference/selection:** both actions use `session.command`, not `session.prompt`; the owner reported unchanged selection for AUTO. No model prompt was submitted during either command check. Hook records alone cannot attribute ambient hook activity to command invocations.
- **Diagnostic bounds:** temporary wrapper recorded only mode transitions, opaque local session tags, hook mode, allowlisted `reasoningEffort` before/after, and disposal. It recorded no prompt/transcript/request body, credentials, or private file content. The event file stayed below 64 KiB/250 records with directory mode `0700` and file mode `0600`.
- **Rollback/disposal:** the temporary plugin entry was removed; the active configuration matched the preserved backup byte-for-byte. The owner reloaded Desktop. Four wrapper-disposal records were observed. The temporary diagnostic wrapper and event file were removed after evidence capture; the configuration backup is preserved. DevLog Companion remains configured.

**Recommendation:** **CHANGES REQUIRED.** The owner corrected the earlier observation: neither AUTO nor MANUAL success feedback appeared. This was an owner reporting error, not an OpenCode implementation or reporting error. Runtime session isolation was not demonstrated; reload behavior and TUI were not evaluated. Temporary activation/configuration rollback and diagnostic cleanup completed successfully. Static investigation did not establish a root cause; no speculative code change was made.

### Targeted notification root-cause investigation — blocked

Inspected the implementation, installed SDK declarations, and pinned OpenCode source at `fc31a485317970bcf6be7b431a9830aaef875731`:

- Desktop registers native GUI `Command` contributions. The callback captures the currently mounted `SessionRef`, obtains that session's server client, verifies the owned server command marker, and sends only `sessionID`, command name, and `auto`/`manual` text.
- `client.session.command` is correctly modeled as `Promise<void>`. The generated client sends `POST /api/session/{sessionID}/command`, expects HTTP 204, and resolves empty on success; non-success statuses reject.
- Pinned `packages/core/src/session/command.ts` waits for plugin activation and awaits `commands.execute` under the target session instance. It does not call the prompt endpoint. Pinned `packages/server/src/handlers/session.ts` returns no-content only after that operation succeeds. Thus the existing success path is already gated on a completed server-side command, not dispatch alone.
- `packages/app/src/runtime/plugin/commands.tsx` invokes the registered `run` callback from palette selection. Its callback does not await the returned promise, but the async callback continues independently; no source evidence shows palette dismissal cancels it.
- Desktop then calls `ctx.toast.show({ title, description, variant: "success" })`. The installed GUI SDK specifies those exact fields. Pinned `packages/app/src/runtime/plugin/host-apis.tsx` forwards them to the app's `showToast` and returns a handle. The app notification component's `ToastRegion` renders the global toast region.
- The only explicit success suppression in the app callback is `if (ctx.signal.aborted) return` after the command resolves. The SDK defines this signal as aborting when the plugin is disabled/reloaded or its process/window ends. Available runtime evidence does not establish that it was aborted during either action.
- TUI independently awaits the same Promise-based server command and calls `ctx.ui.toast.show` with `message` and `variant: "success"`; these match its installed SDK contract. No runtime evidence establishes a TUI defect.

**Finding:** no incorrect response interpretation, invalid toast field, or unsupported toast API use is established by current source. The lifecycle guard is a possible suppressor only when the plugin signal is aborted; there is no evidence that this occurred in the reported runs. The exact cause of the absent Desktop toasts therefore remains **UNKNOWN**. Do not remove the lifecycle guard, add a second notification channel, or change to another API without evidence. No production code was changed in this corrective investigation.

**Correction status:** permanent correction remains unauthorized. The owner suspended the short temporary Desktop diagnostic experiment before Case A and authorized a focused automated qualification feasibility study instead. Existing tests verify the synthetic callback and toast contract, but do not reproduce the reported native Desktop behavior. TUI remains source-inspected only.

### Proposed owner-led runtime revalidation (not authorized or executed)

Runtime revalidation requires separate owner authorization. Reuse the established temporary local-directory loading and rollback procedure; preserve DevLog Companion and all unrelated configuration. Do not activate, modify configuration, restart OpenCode, or perform inference as part of this correction.

1. **Desktop AUTO:** discover the AUTO palette action; note session and selected agent/model/variant; invoke it; confirm the server-side transition, visible success toast, unchanged selection, and no prompt submission.
2. **Desktop MANUAL:** in the same session invoke MANUAL; confirm the server-side transition, visible success toast, unchanged selection, and no prompt submission.
3. **Isolation:** enable AUTO in A; select B and confirm B remains MANUAL while A remains AUTO, using supported local observations rather than model responses.
4. **Reload:** enable AUTO, perform an owner-controlled reload, and confirm volatile state returns to MANUAL.
5. **TUI:** separately assess action discovery, current-session targeting, feedback after confirmed server result, and absence of prompt submission. If the normal TUI environment is unavailable, mark **NOT EVALUATED**.
6. Roll back only the temporary plugin entry, preserve the configuration backup, confirm disposal or request owner reload, and remove any approved temporary diagnostics after evidence capture/unloading.

### Focused test and validation plan

- Unit tests cover MANUAL by absence, explicit AUTO, MANUAL removal, invalid IDs/arguments, 128-entry capacity rejection, session isolation, deletion cleanup, setup disposal, fresh-instance reset, and failure-to-MANUAL.
- Adapter tests prove MANUAL leaves the exact request options object untouched and never invokes routing; AUTO calls the unchanged Story 0003 path.
- SDK-contract tests cover command registration/disposal, command dispatch/subcommand parsing, GUI/TUI client command bridge, and collision policy. They cannot establish actual UI discoverability or toast presentation.
- Static checks/build/tests only before separate runtime approval; no plugin activation, configuration changes, inference/runtime experiments, provider requests, or claims of Desktop/TUI runtime compatibility without runtime evidence.
- After separate authorization, validate Desktop first: direct command-palette invocation does not commit composer agent/model/variant selections; selected-session targeting; success toast only after the server mutation resolves; capacity/invalid-argument error toast; no prompt submission; registration/disposal; and no command collision with the server or DevLog Companion.
- Assess TUI separately using its native palette action, selected route session, success/error toasts, no prompt submission, and coexistence. Do not infer TUI behavior from Desktop tests.
- No actual DevLog Companion package source is installed in this repository/environment. Use Story 0003's prior read-only source observation only: the owner's active package exported GUI and TUI parts and no server entrypoint. Do not modify it or depend on it.

## Gate 1 owner approval record

1. AUTO/MANUAL semantics approved.
2. MANUAL safe default and AUTO opt-in approved.
3. Session scope, process-local state, and reset to MANUAL after reload approved.
4. Namespaced OpenCode command direction approved instead of native-selector integration or unsupported UI injection.
5. No persistence approved for this increment.
6. Desktop-first validation approved; TUI compatibility is assessed separately.
7. Future stories and platform work remain separately scoped; the then-proposed story numbers were superseded by the owner's later roadmap revision recorded below.

Gate 2 implementation approval is **APPROVED** and implementation is **COMPLETED**. The controlled temporary activation is **ROLLED BACK**. Permanent installation is **NOT AUTHORIZED**. The earlier pending-acceptance and no-delivery instructions below this point are historical and superseded by the final owner decision.

## Final owner decision — Story 0004 closure and roadmap revision

The owner accepts the passing automated server qualification and authorizes closing Story 0004 as **ACCEPTED WITH DOCUMENTED LIMITATIONS**. The Desktop success-notification criterion failed and native Desktop/TUI feedback remains deferred, not passed. Desktop palette discovery was observed. TUI automation feasibility was demonstrated, but TUI plugin activation remains blocked and TUI command execution/feedback are not evaluated. Packaged Release qualification is not established. Permanent installation remains unauthorized.

Stop all further TUI plugin-host, Desktop renderer, and CDP investigation. Retain both integration runners; the TUI runner must continue to exit nonzero on its blocked qualification and remain separate from baseline validation. Do not install additional runtimes or perform further environment changes. The isolated Bun 1.4.5 prerequisite and its location are documented in `CONTRIBUTING.md`.

The roadmap is revised to propose, in order: Story 0005 — Controlled Provider Qualification; Story 0006 — Conversation and Turn Awareness; Story 0007 — Classification Calibration and Real Usage; Deferred Native UI Qualification and Feedback; OpenCode V1; Future Claude Code Adapter. Existing architectural decisions remain unchanged. A Gate 1 proposal for Story 0005 is recorded in `docs/stories/0005-controlled-provider-qualification.md`; it is proposal-only and authorizes no implementation.

**Final disposition:** **ACCEPTED WITH DOCUMENTED LIMITATIONS.** The evidence above preserves the failed and unevaluated requirements; acceptance does not certify native feedback, TUI behavior, packaged Release behavior, or provider behavior.

**Closure validation:** `npm test` — **PASS** (36/36); `npm run typecheck` — **PASS**; `npm run build` — **PASS**; `npm run test:integration:server` — **PASS** (2/2 complete scenarios); script syntax checks — **PASS**; `git diff --check` — **PASS**. `npm run test:integration:tui` remains a separate blocked qualification command and intentionally exits nonzero; it is not part of the passing baseline.

### Owner-authorized TUI revalidation — 2026-12-04

After the owner requested TUI validation, the existing isolated `npm run test:integration:tui` runner was rerun once; the command itself performs two repetitions. It used the real OpenCode 2.4.2 TUI, tmux 3.4, and the already-installed Bun 1.4.5. No global TUI configuration was changed.

| Assertion | Result |
|---|---|
| Isolated server plugin loaded and returned MANUAL snapshots | **PASS** |
| Real TUI connected to isolated server and reached plugin manager | **PASS** |
| TUI Reasoning Router entry activation | **FAIL** — both repetitions showed `inactive, local` |
| AUTO/MANUAL palette actions | **NOT EVALUATED** — actions did not appear |
| TUI-triggered mode transitions and feedback | **NOT EVALUATED** |
| Cleanup | **PASS** — both proof-owned tmux/server process groups and temporary roots were removed |

The failure reproduces the previously documented activation blocker. The runner validates the repository TUI entrypoint in its isolated local-plugin setup; it does not install or activate the user's globally configured package in a normal TUI profile. No further plugin-host investigation or configuration change was made. TUI end-to-end behavior remains **BLOCKED**, not passed.

### Owner-authorized activation diagnostic — 2026-12-04

The owner authorized a focused investigation and minimal correction in the development repository, superseding the earlier stop instruction for this bounded task. No Desktop installation, normal TUI configuration, DevLog Companion, daily service, inference, or Git delivery was touched. DevLog applicability was checked; project slug `reasoning-router` was not registered (`ENTITY_NOT_FOUND`).

Pinned OpenCode 2.4.2 source inspection establishes:

- The Plugins dialog footer `inactive, local` is rendered from a discovered TUI entry whose status is `inactive`; `local` describes its path, not a loader error. A setup/import error is represented separately as `failed` and the manager exposes its error details.
- `packages/tui/src/plugin/context.tsx` resolves TUI entrypoints using `@opencode/plugin/host`, imports the default export, and activates through `plugin.setup(context)`. The SDK V2 contract is `{ id, setup }`; the repository's `tui.ts` conforms to that shape and the installed `@opencode/plugin` 2.4.0 declarations expose the used keymap, router, client, and toast APIs.
- The isolated runner creates a local plugin directory with `tui.ts`, symlinked dependencies, and a `cli.json` plugin entry. This is a documented discovery/configuration form for CLI-only plugins. Its server-side project plugin is a separate wrapper and does not by itself prove TUI loading.
- The manager's Enter selection toggles a registered TUI plugin. The earlier runner's observed `inactive` status does not establish an import exception or SDK incompatibility; no `failed` diagnostic was captured.

**Root cause:** **NOT ESTABLISHED.** The source evidence narrows the symptom to activation state, but it does not identify why the isolated manager remained inactive. In particular, no controlled minimal working-plugin comparison or new runtime reproduction was completed in this diagnostic pass. No production code was changed and no correction is claimed.

| Requested evidence | Result |
|---|---|
| Exact-version status meaning, discovery and entrypoint contracts | **SOURCE-INSPECTED** as above |
| Initialization exception / dependency-resolution diagnosis | **UNKNOWN**; no failed status/error detail captured |
| Minimal known-working plugin comparison | **NOT RUN** |
| Corrected two-scenario TUI integration run | **NOT RUN** |
| AUTO/MANUAL visibility, transitions and notifications in this diagnostic | **NOT EVALUATED** |
| Prior two-run TUI qualification | **FAIL** for activation in both runs; downstream behavior **NOT EVALUATED**; cleanup **PASS** (see preceding record) |

TUI qualification remains **BLOCKED** and Story 0004 remains open. The next safe step is a disposable side-by-side minimal-plugin probe that records the actual TUI plugin state/error before changing the runner or production entrypoint.

### Owner authorization — isolated side-by-side TUI activation investigation — 2026-12-04

The owner confirms the experimental Desktop version is working and explicitly authorizes resuming isolated TUI qualification investigation in parallel. This authorization supersedes the prior stop on further TUI investigation only within the stated scope; it does not change Story 0004's accepted status or documented qualification limitations.

Authorized work: use the existing isolated runner and exact OpenCode 2.4.2 / `@opencode/plugin` 2.4.0 runtime to compare a disposable minimal native TUI plugin outside the repository against the canonical repository package and its `./tui` export. Repeat the controlled comparison, capture bounded discovery/import/setup/activation/registration evidence, and clean up only proof-owned temporary resources. A minimal test-runner adjustment is permitted if needed to perform this comparison; no production fix is authorized absent demonstrated root cause and owner review.

Boundaries: do not touch the working Desktop installation, normal Desktop/TUI configuration, DevLog Companion, daily service, routing/classifier behavior, dependencies, provider inference, Story 0005, or Git delivery. Retain all prior accepted status and limitations. Timebox is an indicative 60–90 minutes; stop at owner review with evidence, uncertainty, and the smallest justified next step.

#### Side-by-side result — activation succeeds; keymap actions remain unavailable

The existing isolated runner was minimally extended to test one candidate per TUI process. It configures the canonical repository package path (therefore resolves its declared `./tui` export, not the Desktop artifact) or a temporary package outside the repository. The temporary comparison entry uses the V2 `{ id, setup }` contract and a single global keymap layer with a bound palette command, modeled on OpenCode 2.4.2's `packages/tui/test/fixture/plugin/setup-keymap/tui.tsx`. It records only setup, layer-factory, and action markers. Runtime, server, tmux/PTy, deadlines, and cleanup remain the existing isolated setup.

Exact versions: OpenCode `2.4.2`, `@opencode/plugin` `2.4.0`, Bun `1.4.5`, tmux `3.4`.

| Candidate / reproduction | Discovery | Import / setup | Native activation | Keymap layer | Palette action | Repetitions / cleanup |
|---|---|---|---|---|---|---|
| Minimal V2 plugin — `npm run test:integration:tui -- --tui-minimal` | **PASS** | **PASS** — setup marker and layer-factory marker recorded | **PASS** — manager row becomes active; no failed/error state | **PASS** — factory evaluated | **FAIL** — query returns `No results found`; action was not invoked | 2/2 reproduced; no messages/execution events in the guarded runs; process groups and temp roots removed |
| Canonical Reasoning Router package — `npm run test:integration:tui` | **PASS** | **PASS** — activation reaches active state with no failed/error state | **PASS** | **NOT DIRECTLY INSTRUMENTED** | **FAIL** — AUTO query returns `No results found`; neither mode action was invoked | 2/2 reproduced; no messages/execution events; process groups and temp roots removed |

No activation/import/setup exception was surfaced for either candidate. This comparison therefore rules against a Reasoning Router-specific package-resolution or setup failure as the explanation for the prior `inactive, local` symptom in this harness: with one candidate per run and the native enable selection, both entries activate. It does **not** establish why the palette/keymap command layer is unavailable. The minimal layer factory ran, yet its command was absent; Reasoning Router's two commands were likewise absent. The upstream keymap fixture uses a local app fixture/config path, whereas this proof uses the isolated CLI-only `cli.json` entry while connected to an isolated server. That host/path difference is a remaining hypothesis, not a proven cause.

**Root cause:** the prior inactive-state report was not reproducible with the corrected one-candidate activation procedure. The remaining shared failure is keymap-command availability in this isolated remote-server/CLI-plugin path. Exact upstream compatibility or a production defect is **not established**. Do not change the Reasoning Router TUI adapter based on this evidence. AUTO/MANUAL execution, transitions, session isolation through TUI, and notifications remain **NOT EVALUATED**.

**Safety note:** an earlier exploratory `Ctrl+G` probe in the isolated minimal run produced unexpected TUI activity and a non-empty test-session message count. No message content, prompt, credential, or provider data was inspected; the test process and its temporary session/server/data were cleaned up. A provider request is **not confirmed**, but cannot be ruled out from the captured evidence. That keypress was removed; the final repeated comparison only searches the palette and confirms zero messages and zero `session.execution.started` events. No further key binding or action is to be triggered until the owner reviews this finding.

The accepted status of Story 0004 and all existing limitations remain unchanged. The smallest next diagnostic, for owner approval, is to compare the same two candidates when supplied as active server plugins exposing their TUI exports (the normal combined-package path), rather than the CLI-only `cli.json` path. No production correction is proposed.

### Owner authorization — native TUI command-registration source investigation — 2026-12-04

The owner accepts the controlled comparison above: both the minimal plugin and Reasoning Router reached the native manager's active state, while their commands remained unavailable in the palette; no Reasoning Router-specific activation defect has been established. The owner authorizes a focused source-level investigation of native TUI command registration, including the exact OpenCode `2.4.2` implementation and `@opencode/plugin` SDK `2.4.0` contracts. This newer authorization supersedes prior stop language only for this bounded source investigation; Story status and previous runtime evidence remain unchanged.

Scope: trace discovery, TUI export resolution, loading, activation, setup, command registration and ownership, palette population/filter/context, disposal, and combined server/TUI package loading versus TUI-only loading. Compare the temporary minimal plugin, `src/adapters/opencode/tui.ts`, a successful upstream example, and DevLog Companion's adapter as source only; do not infer runtime qualification from that comparison.

The investigation is limited to 60 minutes. No runtime scenario may be launched unless a concrete discriminating hypothesis and a minimal probe proposal—including expected outcomes, effective prevention of external provider requests, isolation, and cleanup—are returned for owner approval first. No production code, dependencies, packaging, existing runner/test infrastructure, Desktop installation, daily TUI configuration, routing/classifier behavior, or DevLog Companion installation may be changed. Do not investigate Story 0005, execute provider inference, commit, or push. Preserve all pre-existing work. The previous exploratory `Ctrl+G` incident and its uncertainty remain documented above.

#### Source findings — palette reachability and active-state boundary

Source was inspected against OpenCode tag `v2.4.2`, resolved to commit [`fc31a485317970bcf6be7b431a9830aaef875731`](https://github.com/anomalyco/opencode/tree/fc31a485317970bcf6be7b431a9830aaef875731). The installed project contract is `@opencode/plugin` `2.4.0` (`node_modules/@opencode/plugin`); its exact local `dist/tui/plugin.d.ts` and `dist/tui/context.d.ts` were checked. OpenCode's pinned monorepo package itself is version 2.4.2, so those source declarations were not mislabeled as the installed SDK 2.4.0 package. The keymap engine dependency in that host lock is `@opentui/keymap` `0.9.9`, tag commit [`c93d6f5a57c6d206399d2506aa7e05153b88ffd5`](https://github.com/anomalyco/opentui/tree/c93d6f5a57c6d206399d2506aa7e05153b88ffd5). Context7 served current OpenCode documentation rather than a 2.4.2 archive; conclusions below rely on these pinned host sources and installed SDK declarations, not the current docs.

**Lifecycle and discovery.** `packages/tui/src/plugin/context.tsx` reconciles TUI candidates from discovered plugin directories, active server plugins with `features.tui === true` and package/local source, and explicit TUI config entries. For a server-discovered combined package, the TUI host resolves the package's `./tui` entry independently; only active server entries advertising the TUI feature are implicitly added. An explicitly configured/discovered TUI package does not need a server plugin activation. `packages/plugin/src/host.ts` reads package exports and resolves `name/tui` (or a local entry), then `Host.load` imports it. `resolvePlugin` requires a default-exported V2 `{ id, setup }` definition. The separate server loader reports feature flags from resolved entrypoints (`packages/core/src/plugin/module.ts`).

**What `active` means.** The TUI manager's `active` value is the TUI `PluginProvider` registration's boolean. The host sets it and updates the row to `status: "active"` only after `plugin.setup(context)` resolves successfully. A thrown setup/initial command-shape validation instead yields `failed`. Thus `active` establishes successful module resolution and completed setup as observed by that provider; it does not assert that a keymap command is currently reachable, enabled in the current mode/focus, marked for palette display, or returned by the palette query. Server-plugin active state is a separate inventory and is not TUI command registration.

**Registration ownership/lifetime.** SDK 2.4.0's local declaration says `keymap.layer(factory): void`; there is no per-layer disposer returned to plugin code. OpenCode's `createPluginContext` first validates `untrack(factory).commands`, then creates a Solid root and calls `Keymap.createLayer(factory)`. That root is owned by plugin activation and is disposed on deactivation; if called from a component/reactive owner it can be disposed earlier with that owner. The layer is backed by the host Keymap provider and reactive `useBindings`; no plugin-authored subscription or session context is required merely to register. The contract requires a pure factory. A setup callback can successfully return while a later reactive factory update has an error; `active` is not a continuous command-health signal.

**Palette population and visibility.** OpenCode's `CommandPaletteDialog` reads `Keymap.useCommands()`, which queries the keymap with `visibility: "reachable"`, not `"registered"`. In pinned `@opentui/keymap` 0.9.9, reachable entries are the current winner entries in the active command view; registration alone is insufficient. The TUI wrapper maps `palette: true` to the keymap's palette namespace. The palette then requires a named command with `palette: true`; its fuzzy filter searches title, category, and supplemental search text. `bind: false` only omits a keyboard binding; it does not itself disable palette registration. A command need not have a session route to appear: the current Reasoning Router route check is inside `run`, after selection.

The decisive scope interaction is source-confirmed: `DialogProvider` pushes keymap mode `"modal"` whenever a dialog is open, including the command palette. A plugin layer with omitted `mode` is assigned OpenCode's `"base"` mode. The Reasoning Router adapter (`src/adapters/opencode/tui.ts`) omits `mode`, so its AUTO/MANUAL commands are base-scoped and are not reachable while the modal palette queries reachable commands. The exact upstream successful palette fixture (`packages/tui/test/fixture/plugin/setup-keymap/tui.tsx`) explicitly sets `mode: "global"` for its `palette: true` command; `packages/tui/test/plugin-keymap.test.tsx` verifies palette discovery/invocation and disable/enable removal. **Source-level root cause for the Reasoning Router palette failure: mode-scope mismatch (`base` command layer versus `modal` palette).** This does not establish that the earlier isolated CLI-only runner exercised every part of the same host state path, and no runtime validation of a correction was authorized or performed.

**Comparison.** Reasoning Router and the inspected DevLog Companion adapter both define named `palette: true`, `bind: false` commands in a layer with omitted/default mode; DevLog Companion also adds a slash command and UI slots, neither of which changes the command layer's mode. The inspected DevLog Companion copy was the read-only deploy snapshot at repository commit `0526f34ea35b59567448b17fbad6743d64d1b321`; it was not treated as canonical installation state or runtime-qualified. The temporary minimal comparison plugin explicitly set `mode: "global"`, unlike those two adapters.

**Evidence limitation discovered in this investigation.** The temporary plugin's `minimal-tui-layer-factory` marker was written inside the factory itself. In the SDK/host implementation, the factory is called once untracked for validation before the actual reactive `Keymap.createLayer` path. Because the factory was intentionally side-effecting for instrumentation (contrary to the pure-factory contract), presence of that marker alone does **not** prove the keymap layer was installed or remained reachable. Existing palette `No results found` observations remain valid observations, but the prior document's “layer factory evaluated” assertion must not be read as proof of actual command registration. No new runtime run was made to disambiguate it.

**Remaining uncertainty and smallest owner-review probe.** The source root cause for Reasoning Router is established; runtime confirmation is still useful before any production change. Proposed probe, not executed: in the existing isolated runner, use one pure temporary plugin and compare otherwise-identical command layers with omitted/default `mode` versus `mode: "global"`; record setup only outside the factory, search the palette after confirming it is open, and never select/invoke the command. Expected: base-mode command absent while modal palette is open; global command present. If both are absent, this points to layer installation/ownership or runner path, not mode scope. If both appear, the observed previous failure has another transient/path explanation. To prevent provider requests effectively, run the proof-owned TUI and server inside an OS-level network namespace with loopback-only connectivity and no provider credentials; fail closed if that isolation cannot be established. Preserve current process-group/temp-root cleanup. Obtain owner approval before any such runtime probe.

### Owner authorization — isolated base/global TUI reachability probe — 2026-12-04

The owner accepts the source findings and explicitly authorizes the focused base-versus-global palette reachability probe proposed above. This authorization supersedes only the prior stop pending approval for this specific runtime comparison; it does not authorize a production correction.

Use the existing isolated TUI runner, OpenCode 2.4.2, and SDK 2.4.0. In each of two repetitions, load two otherwise-identical temporary fixtures through the same native TUI configuration/activation path: one default/base layer and one explicit global layer; distinct IDs/titles; `palette: true`, `bind: false`; pure layer factories. Confirm activation and actual palette-open state, search each label without selecting or invoking it, and collect command-reachability evidence outside the factory. Verify zero session messages and zero `session.execution.started` events.

Mandatory fail-closed isolation: both proof-owned server and TUI must run in a verified loopback-only network namespace, with no inherited provider credentials or provider configuration. Reuse an established mechanism if available; otherwise establish and verify namespace isolation before scenario launch. Do not run if isolation or provider-config exclusion cannot be proven. Preserve the prior Ctrl+G incident and uncertainty.

No production changes, command invocation, inference requests, dependencies, new test infrastructure, daily configuration, Desktop or DevLog Companion changes, Story 0005 work, commit, or push. Preserve all existing worktree changes. Maximum timebox 45 minutes; update this Story and Story 0009 with actual results and stop for owner review.

#### Runtime probe outcome — 2026-12-04

The authorized comparison ran in the existing isolated TUI runner with a temporary focused extension, then that extension was removed; the pre-existing runner changes were restored exactly. OpenCode reported `v2.4.2`; installed `@opencode/plugin`/`@opencode/client` were `2.4.0`; TUI host Bun was `1.4.5`; tmux was `3.4`.

The valid comparison consisted of four launches: base then global in repetition 1, and base then global in repetition 2. Each run used the same `cli.json` native TUI package discovery and manager activation path. Temporary fixtures were otherwise the same and each had one named command with `palette: true`, `bind: false`, no shortcut, and a pure `keymap.layer` factory. Base omitted `mode`; global set `mode: "global"`. IDs/titles were `rr-tui-reachability-base` / `RR Probe BASE reachability` and `rr-tui-reachability-global` / `RR Probe GLOBAL reachability`. The manager displayed each candidate and reported it active in all four valid launches.

After activation, the source-verified `Ctrl+P` interaction opened the command palette; the terminal screen showed its search field before typing each title. Search results were:

| Repetition | Base command | Global command |
|---|---|---|
| 1 | absent (`No results found`) | absent (`No results found`) |
| 2 | absent (`No results found`) | absent (`No results found`) |

This is **not** the predicted palette result. The SDK keymap command view, sampled outside the layer factory, provides a useful distinction: in both base runs the command ID appeared in the live `base` view and not the live `modal` view; in both global runs it appeared in the live `base` and `modal` views. The palette was visibly open in modal mode during each search. Thus the mode change behaved as predicted at the keymap reachability boundary, but explicitly global mode did **not** make the palette return the command. The source-derived mode mismatch is runtime-supported as a reachability difference, but is **not established as a sufficient explanation or complete correction for palette absence**. No production correction is proposed as validated; the minimal candidate remains adding `mode: "global"` to the Reasoning Router layer, but the palette result means further owner direction is required before any implementation.

All four valid runs reported zero session messages and zero `session.execution.started` events. No prompt was submitted and no palette command was selected or invoked. The proof ran with bubblewrap `--unshare-net --clearenv`: the namespace ID differed from the host, only loopback was present, the route table was empty, binding `127.0.0.1` worked, and a connect attempt to `1.1.1.1:443` failed with `ENETUNREACH` (101). Runner-created server and TUI environments were allow-listed and used isolated HOME/XDG roots; provider credentials and inherited provider configuration were absent. All valid-run server process groups and tmux groups stopped, tmux sessions were removed, and temporary roots were removed.

An initial harness iteration targeted the old minimal fixture ID and timed out before activation; it submitted no prompt, and its process groups and temporary roots were cleaned. The corrected four-run comparison above is the qualifying result. The runner was restored to its pre-probe worktree content. No production, Desktop, daily configuration, or DevLog Companion changes were made. The Companion adapter remains only source-inspected; these runtime results do not qualify it.

Reproduction command (from the repository root; the environment variables below point only to installed runtime binaries):

```sh
bwrap --unshare-net --clearenv \
  --setenv PATH /home/ludo/.nvm/versions/node/v26.10.0/bin:/usr/bin:/bin \
  --setenv HOME /tmp/probe-home --setenv TMPDIR /tmp \
  --setenv OPENCODE_QUALIFICATION_BUN /home/ludo/.cache/opencode-qualification/bun-v1.4.5/bun \
  --setenv OPENCODE_242_BIN /opt/OpenCode/resources/opencode-cli \
  --ro-bind / / --tmpfs /tmp --dev /dev --proc /proc -- \
  /bin/sh -eu -c 'mkdir -m 700 -p "$HOME"; node scripts/story0004-server-proof.mjs --tui --tui-minimal --tui-reachability'
```

The one-off `--tui-reachability` extension was temporary and has been removed; the command documents the executed probe, not a persistent runner option.

### Owner authorization — source investigation of palette-only visibility — 2026-12-04

The owner accepts the controlled probe: base-versus-global reachability is runtime-confirmed, but global mode alone did not make the command palette show the command. The owner authorizes a focused source-only investigation of this remaining visibility gap against the exact OpenCode 2.4.2 revision `fc31a485317970bcf6be7b431a9830aaef875731`.

Use the upstream `packages/tui/test/plugin-keymap.test.tsx` and `packages/tui/test/fixture/plugin/setup-keymap/tui.tsx` as primary references. Trace their initialization, layer registration, activation timing, reactive updates, registry access, palette opening/population/search/assertions, and distinguish test substitutes from runtime behavior. Compare the SDK command view used in the completed probe with the palette query, including candidate filtering, metadata, reactivity, snapshots, normalization/matching, and the empty-results condition. Compare concretely with the completed global fixture and existing isolated runner; do not repeat the base/global investigation or infer equivalence to the upstream test.

Source inspection only; no further runtime scenario without separate owner approval. Do not change production code, add dependencies/infrastructure, submit prompts, alter Desktop or DevLog Companion, investigate Story 0005, commit, or push. Preserve all worktree changes and Story statuses/history. If a concrete discriminating runtime hypothesis emerges, propose the smallest test, preferring upstream test/fixture reuse and retaining the proven Bubblewrap loopback isolation and cleanup. Timebox: at most 45 minutes; update this Story and Story 0009 with findings and stop for owner review.

#### Source investigation outcome — upstream fixture versus isolated runtime

The pinned OpenCode test and fixture exercise the actual TUI app and command palette, but under a test renderer and an in-process fixture server rather than a packaged OpenCode TUI connected to the isolated remote server used in the prior probe. `createAppFixture` constructs the app with `createTestRenderer`, supplies a mockable fetch handler through a local Bun server, injects isolated temporary global directories, and sets `packages.prepare` to an empty prepared directory. The test copies its fixture plugin into a temporary directory, symlinks the TUI test package's `node_modules`, and loads it through `config.plugins`. It waits for the plugin's setup toast before searching. The fixture registers a global palette command, and its title changes reactively as the command runs; the test searches, asserts the entry, invokes it, then verifies removal on disable and restoration on re-enable. Separate tests cover component-owner disposal, reload cleanup, and failed setup/error reporting. These tests establish behavior for that in-process app/config path; they do not establish equivalence with the CLI-only `cli.json` discovery plus remote-server path in the isolated runtime probe.

The remaining registry-to-palette path is:

- `Keymap.useCommands()` subscribes through the TUI keymap selector and requests `getCommandEntries({ visibility: "reachable" })`. It maps each engine entry into the OpenCode command shape, including ID, title, group, description, and `palette` derived from the engine's palette namespace.
- `CommandPaletteDialog` reactively derives options from that accessor. It drops entries without an ID, without `palette: true`, and the palette command itself. Its search fields are title, category/group, command ID, and description.
- `DialogSelect` uses its generic fuzzy filter here (no custom `search` callback): for a non-empty lowercased query it searches title, category, and supplemental search text using the palette's `filterThreshold={0.7}`. `No results found` is rendered when the resulting grouped option list is empty and the filter is non-empty. Therefore that screen text alone cannot distinguish an entry omitted during command-to-option conversion from a candidate rejected by fuzzy matching.

The prior probe's live SDK command-view sample established that the global fixture is in the modal reachable view, while the actual palette returned no result. It did not capture the full `Keymap.useCommands()` output or the derived palette options at the same moment. Thus source inspection narrows the unobserved boundary: either the TUI accessor/mapping does not yield the expected `id`/`palette` data in that host path, the reactive palette options do not reflect the accessor at the relevant time, or the candidate is lost during palette filtering/search. The source and available run evidence do not select among these possibilities. The base/global source mismatch explains the base-vs-modal reachability distinction but is not a sufficient explanation for the global palette miss.

**Conclusion:** the upstream test proves the fixture's global palette command is searchable and invocable in its own app/config harness; the completed isolated probe proves only that the global command appeared in the sampled modal keymap view while the palette showed no matching result. The host-path difference is a concrete coverage gap, not a demonstrated root cause. No production correction is validated or proposed as ready to apply.

**Smallest probe for separate owner approval, if desired:** adapt the existing isolated, loopback-only run to record, without factory side effects, the exact TUI `Keymap.useCommands()` entry fields and the command-palette option/filter result for the global candidate after opening the palette and before typing. Keep the existing no-invocation/no-prompt assertions, credential exclusion, network-namespace verification, and cleanup. Expected distinctions: missing/malformed accessor entry isolates registration-to-SDK adaptation; a correct accessor entry but absent option isolates palette conversion/reactivity/filtering; a present option before typing but absent after typing isolates query matching. No such probe was run or authorized by this source-only investigation.

### Owner decision — suspend TUI qualification investigation — 2026-12-04

The owner suspends further TUI qualification investigation. Preserve the findings and proposed probe above; do not perform further source investigation or runtime probes without new owner authorization. This administrative decision does not reopen or change the accepted status of this Story.

Current TUI evidence and limits:

- Native plugin discovery and activation succeeded for both the disposable candidate and Reasoning Router in the recorded isolated comparison.
- Command registration/reachability was observed in the live keymap command view: the base command appeared in base mode only; the global command appeared in both base and modal mode, in both repetitions.
- The palette still returned no results for either command, including the global command. Palette visibility remains unresolved; `mode: "global"` alone is not a validated fix.
- TUI command execution and user feedback remain unqualified. No palette action was invoked in the qualifying reachability runs.
- The historical Bubblewrap isolation evidence, zero-message/execution observations, cleanup record, and earlier `Ctrl+G` incident and uncertainty remain preserved above.

The unresolved TUI palette issue does not block Desktop usage or packaging delivery. TUI investigation and qualification remain suspended; Story status and prior acceptance are unchanged.

The owner separately authorized preserving this TUI evidence and its proposed future probe in a documentation-only delivery, while keeping the remaining TUI runner changes on a dedicated local investigation branch. Packaging delivery is independent and may proceed without reopening or qualifying this TUI work. The exact consolidation approval and validation scope are recorded in Story 0009. Neither delivery pull request is to be merged before owner review.

The owner has now reviewed and approved packaging PR #9 and documentation PR #10 for delivery. This acceptance does not resume TUI investigation, qualify palette visibility, validate `mode: "global"` as a fix, or change any accepted Story status. Desktop packaging delivery proceeds independently; the suspended TUI limits remain non-blocking.
