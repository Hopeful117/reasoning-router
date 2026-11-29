# Story 0004 — AUTO / MANUAL Controls

**Status:** GATE 1 PROPOSAL — NOT APPROVED; no implementation authorized
**Depends on:** Story 0003 — ACCEPTED WITH DOCUMENTED LIMITATIONS

## Product objective

Give the user an explicit, understandable choice between:

- **AUTO:** Reasoning Router may adapt reasoning effort on requests that satisfy the existing route, capability, eligibility, classification, and fail-open safeguards.
- **MANUAL:** Reasoning Router does not modify request options; OpenCode's normal selected model/variant and provider behavior remain in control.

The user remains in control. MANUAL is not a new effort value and does not replace OpenCode's native effort/variant selection. This proposal is a Gate 1 artifact only. Story 0004 production implementation, plugin activation, and runtime experiments are not authorized.

## Current evidence and native integration options

The repository currently targets OpenCode host `2.4.2` with `@opencode/plugin` `2.4.0`. Context7 documentation lookup was attempted but unavailable because its monthly quota was exceeded. The findings below are therefore grounded in the installed SDK declarations and pinned host source at `anomalyco/opencode` commit `fc31a485317970bcf6be7b431a9830aaef875731`; they are not runtime UI validation.

### 1. Native reasoning-effort selector / model variants

The installed `@opencode/schema` model contract includes model variants, and `Model.Ref` carries an optional selected `variant`. The plugin SDK exposes `model.transform` and a `ModelEditor` that can update model catalog entries. These are supported SDK capabilities for editing model metadata/catalog inputs. The pinned host also resolves the selected variant into model settings/body/provider options before model construction.

This is **not established as a supported mode-control integration**. No SDK declaration provides an API to add an independent AUTO/MANUAL setting to the native reasoning-effort selector. Reusing or synthesizing model variants as mode labels could change provider options, confuse effort selection, or rely on Desktop presentation behavior not validated here. Do not implement this path unless pinned host/UI evidence and owner-approved semantics prove the selector can represent a non-provider mode without changing the selected effort.

### 2. Native OpenCode command

The installed SDK explicitly exposes `ctx.command.transform`, a command editor, and command invocations containing `sessionID`; the plugin context exposes session operations. This is the smallest currently supported interaction surface identified for an explicit user choice. A command is not a dedicated graphical toggle, but can expose clear AUTO/MANUAL actions in OpenCode's command UX without patching host internals. Desktop is the primary target. TUI use through the same host command facility is plausible from the shared plugin API, but visual parity and actual invocation must be validated separately.

### 3. Independent plugin UI/control

The SDK exposes a command extension and plugin storage API (`get`, `set`, `remove`, `scan`), but the inspected SDK contract does not establish a supported plugin-owned Desktop toggle/panel. Introducing a separate application or unsupported UI injection is out of scope. The command surface is preferable to a separate UI.

## Recommended initial UX

Offer two discoverable commands, for example `/reasoning-router auto` and `/reasoning-router manual`, scoped to the current session. Each command should acknowledge the resulting mode in the UI without sending a provider request or exposing prompt content. The active mode should be shown in command help and in the acknowledgement for each change.

Prefer this over trying to modify the native effort selector: the host already offers a supported command extension and a session identity on command invocation, whereas an independent AUTO/MANUAL value inside the native effort selector has not been established as supported.

## Proposed mode semantics — owner decision required

- **Default:** MANUAL. Missing, unreadable, malformed, or unrecognized mode state also means MANUAL. AUTO is opt-in.
- **Scope:** current OpenCode session. A setting applies to the session named by the command invocation and must not leak to another session.
- **Selection/visibility:** explicit AUTO and MANUAL commands; report the active value when set and document that a new session starts in MANUAL.
- **Persistence:** initial proposal is process-local, session-keyed memory only. It introduces no persisted preference and resets to MANUAL after plugin/host reload or process restart. Do not use plugin storage until the owner approves a persistence scope and reload/migration behavior. The SDK exposes storage methods, but this proposal does not assume more durability semantics than the installed contract establishes.
- **Reloads:** after reload, all sessions safely begin in MANUAL unless the owner later approves a persistent preference.
- **Native effort interaction:** MANUAL performs no request-option writes, preserving OpenCode's native selected variant/effort behavior exactly. In AUTO, the existing Story 0003 safeguards remain in force and a qualifying route may override the request-scoped effort. The command acknowledgement must warn that AUTO may override a manually selected effort for eligible requests. Switching to MANUAL affects the next not-yet-prepared request; it cannot undo a request already prepared or transmitted.
- **Immediate disable:** the command updates the session mode synchronously before acknowledging; subsequent hook executions in that session observe MANUAL. In-flight/prepared requests are not retroactively changed.
- **Mode boundary:** mode-control policy is a separate core policy from classification and provider-specific mapping. The adapter reads mode, asks the policy whether routing is enabled, then uses the unchanged Story 0003 route/classification policy only in AUTO.
- **Fail open:** any absent or invalid mode, storage/state error, or control-path failure is MANUAL/no-write. Never silently turn on AUTO.
- **Compatibility:** command names must be namespaced and avoid collision with DevLog Companion. Do not alter or replace its plugin registration/configuration. Validate that both plugins register and that the command remains uniquely discoverable.

These semantics are a proposal, not approved product decisions. In particular, default, scope, process-local versus persistent preference, and command UX require owner approval at Gate 1.

## Architecture boundaries

- Keep AUTO/MANUAL evaluation in a small policy boundary separate from `src/core/classification.ts` and `src/core/routing-policy.ts`.
- Keep command registration, session-scoped mode lookup, and hook integration in the OpenCode adapter.
- MANUAL is a strict no-write path: no field normalization, default materialization, or other request-option edits.
- AUTO reuses Story 0003's exact route/version mapping, one-message structural eligibility, uncertainty handling, and fail-open behavior. It does not broaden conversation eligibility or infer current-turn identity.
- No prompt persistence, routing history, telemetry, additional inference, new providers, or provider/model switching.
- No OpenCode internal patch, unsupported Desktop UI injection, or separate application.
- No Story 0005 turn-awareness, cache, or per-turn reuse work is included.

## Proposed acceptance criteria

1. The chosen control is exposed through a documented, supported OpenCode plugin capability; unsupported native-selector assumptions are not used.
2. User can explicitly select AUTO or MANUAL for the approved scope and receives a clear acknowledgement.
3. Default and all missing/invalid/error states resolve to MANUAL.
4. MANUAL leaves the complete request options object unchanged, including absent fields and unrelated options.
5. AUTO invokes existing Story 0003 safeguards without changing classifier or mapping policy.
6. Mode state is isolated to the approved scope; a session setting cannot affect another session.
7. Disabling AUTO takes effect for subsequent hook executions and does not claim to reverse in-flight requests.
8. Reload behavior matches the owner-approved persistence decision; no preference is persisted without explicit approval.
9. Command registration coexists with DevLog Companion and does not modify active OpenCode configuration.
10. Desktop behavior is validated; TUI compatibility is reported separately and is not assumed to require an identical visual control.
11. No prompt data, routing history, telemetry, extra inference, broader eligibility, per-turn cache, calibration, or additional provider support is introduced.

## Test strategy

- Unit-test mode normalization/defaulting, AUTO/MANUAL decisions, scope isolation, and error-to-MANUAL behavior.
- Verify MANUAL preserves the request object and every option exactly (including key absence).
- Verify AUTO delegates unchanged to the existing route and mapping safeguards.
- Test command registration, command acknowledgement, duplicate-name handling, and plugin coexistence using deterministic SDK contract fixtures.
- Test mode transitions across requests within one session and isolation across two sessions.
- Verify reload semantics using the selected persistence policy; do not activate the plugin or modify user configuration for synthetic tests.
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

## Decisions requiring Gate 1 owner approval

1. Approve or revise the AUTO/MANUAL product semantics.
2. Approve MANUAL as the safe default and AUTO as opt-in.
3. Approve session scope and process-local-only preference for the first implementation, including reset to MANUAL after reload.
4. Approve the namespaced OpenCode command UX in place of native-selector integration or a graphical plugin control.
5. Decide whether a later persistent preference is desired; no persistence is authorized by this proposal.
6. Confirm Desktop-first validation and whether TUI compatibility is an acceptance requirement for the first increment.
7. Confirm Story 0005 turn awareness, Story 0006 calibration/real usage, OpenCode V1, and future Claude Code adapter remain separately scoped roadmap proposals.
