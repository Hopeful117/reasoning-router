# Story 0009 — Native UI and Practical Usage

**Status:** OWNER ACCEPTED FOR INTEGRATION (2026-12-04, Section 24), WITH DOCUMENTED DESKTOP LIMITATIONS — MERGED to `main` 2026-12-04 via PR #8 (merge commit `5ec6f16`)
**Depends on:** Story 0004 — ACCEPTED WITH DOCUMENTED LIMITATIONS; Story 0006 — ACCEPTED WITHIN NARROW FUNCTIONAL SCOPE; Story 0008 — OWNER-ACCEPTED CLASSIFIER IMPROVEMENT MILESTONE
**Primary platform:** OpenCode Desktop
**Independent of:** Story 0005 — SUSPENDED; no provider qualification is in scope

## 1. Objective

Make the existing AUTO/MANUAL control and latest request-scoped routing outcome understandable in OpenCode Desktop, using supported native extension surfaces and only bounded, non-prompt state.

The UI must distinguish the classifier's recommendation, routing-policy decision, request-option mutation, native effort preservation, and unverified provider behavior. It must not change model, agent, or variant selection. MANUAL remains the server-side default.

This Story began as a proposal for a compact product-facing increment, not a classifier, routing, provider, or production-readiness qualification. Gate 1 and final Gate 2 approval are recorded below; implementation is authorized only within the approved scope.

## 2. Repository and evidence status

### Repository synchronization

- The reported Story 0008 merge commit `e335d368ecd722f1bad0ed3142120f40a0f38e47` was verified as `origin/main`.
- The prior Story 0008 branch was clean. Local `main` was safely fast-forwarded from `b7ab97860294674d031ae5d10a238f2d3b4ef023` to the merge commit; no local changes were discarded.
- At synchronization, `HEAD` and `origin/main` were both `e335d368ecd722f1bad0ed3142120f40a0f38e47` and the worktree was clean. The only subsequent local change is this proposed Story 0009 artifact.

### Installed versions

- OpenCode CLI and bundled runtime: **2.4.2** (`opencode --version` and `/opt/OpenCode/resources/opencode-cli --version`).
- `@opencode/plugin`: **2.4.0**, exact direct dependency and installed package.
- `@opencode/client`: **2.4.0**, exact direct dependency and installed package.
- Transitive `@opencode/schema`: **2.4.0**.
- Node.js: **26.10.0**.

The installed declarations are the version-specific SDK evidence used below. Current official OpenCode documentation was also consulted, but Context7 reported that its OpenCode index has no 2.4.2-specific documentation and served current documentation instead. Therefore current-doc examples are not treated as proof of behavior in the installed 2.4.2 Desktop runtime. The previous pinned-host evidence in Story 0004 remains version-scoped to OpenCode 2.4.2 at commit `fc31a485317970bcf6be7b431a9830aaef875731`.

DevLog applicability was checked through its Story Agent. The service returned `ENTITY_NOT_FOUND` for project slug `reasoning-router`; no DevLog project context was available. This proposal is grounded in the synchronized repository, installed SDK declarations, and official documentation.

### Evidence labels

- **SOURCE / SDK:** contract or capability present in installed declarations or pinned source.
- **AUTOMATED:** covered by existing tests or integration scripts; not equivalent to observing the Desktop UI.
- **OBSERVED:** directly reported/observed host behavior.
- **UNVERIFIED:** not established by this investigation.

No OpenCode process was launched or restarted, no plugin was installed or activated, and no provider request or calibration run was made.

## 3. Existing implementation and constraints

### Server-side controls and routing

- `src/adapters/opencode/mode-control.ts` owns process-local AUTO membership keyed by OpenCode session ID. Absence, invalid state, or control failure means MANUAL. AUTO is capped at 128 sessions; session deletion and plugin cleanup clear state.
- The server command `reasoning-router` changes mode for the command's target session. `src/adapters/opencode/client-mode-action.ts` calls the native `session.command` API with only the session ID, command name, and `auto`/`manual`; it does not submit a prompt. Desktop and TUI retain separate native command entrypoints.
- `src/adapters/opencode/reasoning-override.ts` classifies only the supported, positively correlated current user message in the primary context hook. `routeRequest` returns eligibility, optional `ClassificationResult`, and `RoutingDecision`. The hook currently discards that return value.
- `src/core/classification.ts` exposes six levels, confidence, finite `SignalCode`s, finite `UncertaintyReason`s, and context-dependency information. An uncertain result has LOW confidence and no level.
- `src/core/routing-policy.ts` maps levels to recommended effort values and returns a finite `RoutingDecision`: either an override with a mapped effort or preserve with a `RoutingReason`. The adapter mutates only `options.reasoningEffort` for an override. The policy does not establish what is ultimately serialized or accepted by a provider.

### Story 0004 — controls and UI evidence

Story 0004 established supported server commands and native GUI/TUI command contributions. Its final disposition is **ACCEPTED WITH DOCUMENTED LIMITATIONS**:

- Desktop palette actions were observed.
- Desktop AUTO and MANUAL server transitions succeeded, but their required success notifications were **not visible** in the observed run. The root cause remained **UNKNOWN** after the bounded static investigation; no speculative correction was authorized.
- The GUI SDK's toast API and existing callback path are source-confirmed; synthetic callback tests do not establish that a toast appears in Desktop.
- TUI plugin activation remains blocked; TUI command execution and feedback were not evaluated.
- Packaged Release qualification is not established, and permanent plugin installation is not authorized.
- Story 0004 explicitly stops further Desktop renderer/CDP and TUI plugin-host investigation. Story 0009 must not restart that investigation or claim it was resolved.

### Story 0006 — identity and lifecycle

Story 0006 accepts a narrow functional scope only. The prompt-admission hook and bounded identity registry positively correlate supported user message IDs with primary context callbacks. Unsupported or ambiguous callbacks preserve options. There is no universal current-turn attribution guarantee, decision cache, or persistent metadata. Advanced queue/steer/compaction/fork/transformed-history paths remain unqualified or out of scope.

Decision visibility must follow that boundary: call a record the **latest observed routing evaluation**, not a universal “current turn decision.” When no positive identity/evaluation exists, show “no decision available” or a finite no-route reason rather than attributing stale state to a prompt.

### Story 0008 — classifier limitations

Story 0008 is a classifier improvement milestone based on the existing synthetic, AI-assisted calibration set. Independent accuracy, real-world generalization, provider qualification, and production readiness remain unestablished. Four one-level underclassifications, 30 unexpected abstentions, and zero EXPERT reference coverage remain. No calibration or held-out work is in scope here.

## 4. Native OpenCode UI capability investigation

The installed `@opencode/plugin` 2.4.0 GUI declarations provide:

- **Commands** (`dist/gui/registries.d.ts`, `Command`): native command-palette actions with session-scoped targeting available through the GUI context. The current AUTO/MANUAL palette contributions already use this path.
- **Toasts** (`dist/gui/host-apis.d.ts`, `Toasts`/`ToastOptions`): native success/error feedback. This is SDK feasibility only; Story 0004's observed missing Desktop toasts remain a blocking runtime limitation for any claim of reliable feedback.
- **ComposerPill** (`dist/gui/registries.d.ts`, `ComposerPill`): a compact pill above a session's composer, with session-specific content and a native popover/menu. It is not shown in subagent sessions. This appears the smallest fit for a current mode label and a compact latest-decision summary.
- **Slot** (`dist/gui/registries.d.ts`, `SlotMap`): includes a `session.header` slot receiving the session and screen. This is an alternative place for compact status, but may compete with the host's session title and actions.
- **Panel** (`dist/gui/registries.d.ts`, `Panel`): a supported session side-panel contribution. It can provide details but is larger than the requested compact UX and should not be the default P0 surface.
- **GUI client** (`dist/gui/core.d.ts`, `BaseContext.client`): a client for the OpenCode server running the GUI plugin.
- **GUI storage** (`dist/gui/host-apis.d.ts`, `Storage`): it provides a durable store and window-local memory that survives plugin reloads. Neither is the server's authoritative state, and copying server mode/decisions there could drift; do not use it as the source of truth.

The installed TUI 2.4.0 declarations provide palette commands, toast, panels, and status/composer slots. This confirms API-level capability only; Story 0004's TUI activation blocker still prevents claims of observed TUI behavior. This Story prioritizes Desktop and requires preserving current TUI command behavior, not achieving TUI visual parity.

No supported API was found in the installed SDK or Story 0004 evidence to synchronize AUTO/MANUAL as a separate value inside OpenCode's native model/variant/reasoning selector. Model catalog/variant facilities are not a safe independent mode control. Do not synthesize variants, change selected models, agents, or variants, or claim a native selector remains synchronized.

Official documentation consulted:

- [OpenCode GUI plugins](https://opencode.ai/docs/build/plugins/gui)
- [OpenCode plugin RPC](https://opencode.ai/docs/build/plugins/rpc)
- [OpenCode plugin overview](https://opencode.ai/docs/build/plugins)

The installed SDK declarations provide additional version-specific source evidence under `node_modules/@opencode/plugin/dist/gui/` and `node_modules/@opencode/plugin/dist/promise/`.

## 5. Decision truth model

The visible UI must keep these stages separate:

1. **Classifier recommendation:** classified reasoning level and confidence, or explicit uncertainty and finite uncertainty reason codes.
2. **Mapped recommended effort:** the policy's level-to-effort recommendation, when a classified level exists. This is a recommendation, not an applied value.
3. **Routing-policy decision:** override or preserve, with the finite policy reason.
4. **Plugin request-option effect:** whether the adapter actually applied the mapped `reasoningEffort` override in the OpenCode context hook, or preserved the incoming value/options.
5. **Effective serialized/provider effort:** **UNVERIFIED**. The UI must not say or imply that an override was serialized, received, accepted, or used by a provider.

Example truthful phrasing: “Classifier: COMPLEX (HIGH confidence). Recommended: high. Router: override applied to OpenCode request options. Provider-received effort: not verified.”

For MANUAL, do not run classification or routing merely to populate the UI. Show the server-confirmed mode as MANUAL and state that Reasoning Router did not make a routing decision for that evaluation. Do not infer the host's selected native effort.

For uncertainty, unsupported route, no-op, ineligible input, or unavailable capability, show a finite preserve/no-decision explanation. A preservation result means the plugin did not apply its override; it does not claim what a provider ultimately used.

## 6. Proposed minimal architecture

### Desktop UX

Prefer one session-scoped `ComposerPill` as the compact primary surface:

- Show server-confirmed `AUTO` or `MANUAL` for the currently routed session. While the server state cannot be read, show an unavailable/unknown UI state; routing itself still defaults to MANUAL.
- Provide AUTO and MANUAL actions in the pill popover and retain the existing command-palette actions.
- Show the latest observed routing evaluation in the popover: classifier level/uncertainty, recommended effort when available, request-option override/preserve outcome, and finite reason text.
- Use a native toast after a server command completes as supplemental feedback. The always-visible, server-confirmed mode indicator is the primary feedback path because prior Desktop toast visibility failed.
- Keep the panel as a possible later accessibility/detail refinement, not a required dashboard.
- Use fixed, reviewed human-readable text for finite reason codes. Never interpolate prompt text, transcript text, tool output, model request bodies, workspace paths, or credentials.

Do not add persistent decision history, token/cost estimates, latency analytics, dashboards, or model/variant selector integration.

### State sharing — Gate 1 authorized, Gate 2 design required

The server plugin owns the authoritative mode and routing result, while the Desktop GUI extension is a separate client. Existing GUI actions can write mode through `session.command`, but there is no supported read API for the server's private mode Set or latest route result. The server's existing `ctx.event` is a read-only subscription to host events; it does not publish this plugin's private decision. GUI-local storage would either persist state or duplicate it and can drift.

The installed SDK contains a supported **typed plugin RPC** path:

- Server: `ctx.rpc.register(definition, handlers)` and a registration-owned event emitter (`@opencode/plugin/dist/promise/rpc.d.ts`).
- GUI: `ctx.client.rpc(definition)` with typed methods and event subscriptions (`@opencode/client/dist/promise/rpc.d.ts`).
- The RPC contract is importable by both parts and does not require a separate server or database. Current official documentation describes plugin RPC as the method/event bridge between server and GUI clients. The installed v2.4.0 declarations confirm the relevant client/server types.
- RPC events are live, not a history store; disconnected clients can miss events. A snapshot read on session mount/reconnect is therefore needed, with a monotonically increasing per-session revision to ignore stale updates.

**Design direction:** add one narrowly scoped, versioned RPC contract for (a) reading the requested session's latest bounded snapshot and (b) publishing server-originated changes. The GUI subscribes before taking a snapshot, filters by its active `{server, session}` identity, fetches a fresh snapshot on session/server change and reconnect, and applies only strictly newer revisions. The server remains the only source of truth. Gate 1 authorizes investigation and planning, not implementation.

The projection should contain only finite, bounded fields: mode, an availability/no-decision state, revision, classification status/level/confidence, finite signal/uncertainty codes, recommended effort if any, routing outcome/reason, and whether the plugin override was applied. Do not include raw user text, message content, tool output, provider bodies, file paths, or credentials. Pass the session ID only as an opaque correlation key; never display or persist it.

### Bounded state and lifecycle

- Keep at most the latest projection for sessions already admitted to AUTO, bounded by the existing 128-session limit. No decision history or unbounded queue.
- On a new positively observed prompt, clear the prior decision and expose “awaiting routing evaluation”; publish the result only when the corresponding supported context callback is positively correlated.
- For an unsupported/unmatched callback, publish only a finite no-decision/preserve state if its session and callback can be safely attributed. Otherwise leave the UI at “no decision available”; do not reuse an old result as if it belonged to the new request.
- On MANUAL, clear the latest AUTO decision; report MANUAL. On session deletion and plugin cleanup/reload, clear the session projection. Reload starts in MANUAL.
- No `session.prompt.metadata`, plugin persistent storage, local database, polling loop, custom HTTP endpoint, or additional server.
- RPC/capacity/client failures must fail open in routing and show unavailable/unknown UI status. They must never turn on AUTO or change provider/model/agent/variant selection.

### Cross-platform boundary

Keep the finite decision-view contract independent of OpenCode SDK types so another adapter could map it later. Keep RPC registration and GUI rendering in the OpenCode adapter. Do not begin Claude Code support or create a general cross-platform UI framework.

## 7. Proposed scope and non-goals

### In scope

1. Desktop current-session AUTO/MANUAL visibility and reliable, server-confirmed mode-change feedback.
2. Desktop visibility of the latest safely attributable routing evaluation, including recommended effort and request-option override/preserve result.
3. P1 confidence, explicit uncertainty/unsupported-route state, and human-readable explanations derived only from finite codes.
4. A bounded, process-local, session-scoped decision projection and lifecycle cleanup.
5. Preserve existing TUI commands and mode behavior; reuse current integration infrastructure for approved server-side contract validation.
6. Focused tests for the platform-neutral projection, server state/RPC contract, session isolation, GUI state rendering/actions, and privacy boundaries.

### Non-goals

- Any classifier, routing map, eligibility, hook registration, or AUTO/MANUAL semantic change.
- Provider requests, serialization qualification, provider behavior claims, token measurement, latency measurement, or cost estimates.
- Held-out evaluation, calibration, corpus work, or additional classifier targets.
- Reopening Story 0005.
- Repeating Story 0004's Desktop Debug/CDP, renderer-startup, or TUI plugin-host investigation.
- New dependencies, custom RPC infrastructure beyond the single owner-approved typed projection contract, custom HTTP/RPC servers, databases, persistent UI state, containers, VMs, or a general test harness.
- Changing selected model, agent, native variant, or native effort selector.
- Persistent history, telemetry, raw prompt/transcript storage, or a settings dashboard.
- Claude Code implementation or TUI decision-visibility parity.
- Plugin installation, active configuration changes, commit, push, or PR under this proposal.

## 8. Approved acceptance criteria

1. The Desktop UI uses the installed documented GUI plugin surface and remains compact, session-scoped, keyboard-accessible, and consistent with native OpenCode controls.
2. The currently routed session displays only its server-confirmed AUTO/MANUAL mode. MANUAL remains the server default; missing/unavailable state never appears as confirmed AUTO.
3. Mode controls target only the currently routed session and call the existing server command. They do not submit `session.prompt` or alter model, agent, variant, or composer selection.
4. Successful mode changes receive visible, truthful confirmation only after the server transition completes. A failure is visible as a failure and does not claim the requested mode was set. The visible status reflects server state, not a client-side mode cache.
5. The latest view distinguishes classifier result, mapped recommendation, routing-policy decision, actual plugin request-option effect, and unverified effective provider effort.
6. The UI never describes the recommended effort or applied OpenCode option as provider-confirmed. Any provider-facing statement explicitly remains “not verified.”
7. An uncertain or unsupported result shows finite uncertainty/preservation/no-decision reasons; no raw request content is needed to explain it.
8. The visible record is the latest safely attributable routing evaluation only. Unsupported turn identity cannot cause a previous decision to be shown as belonging to a new request.
9. State is bounded, process-local, session-isolated, and contains only the finite decision projection. New prompts invalidate the old display until a new safely correlated evaluation arrives. MANUAL, session deletion, plugin cleanup, and reload clear AUTO decision state; reload starts in MANUAL.
10. GUI disconnection, missed events, RPC failure, or stale revisions result in a fresh snapshot attempt or an unavailable/unknown display; they never enable AUTO, change routing policy, or show stale cross-session data.
11. Automated tests prove session isolation, lifecycle cleanup, revision ordering, finite-field projection, and absence of prompt/transcript/tool/provider-body data. Existing classifier and routing outputs remain unchanged.
12. Existing TUI commands and server behavior remain compatible. TUI activation and UI behavior are reported as blocked/not evaluated where applicable; no TUI parity claim is made.
13. Automated contract tests, server integration evidence, source feasibility, and directly observed Desktop behavior are reported as distinct evidence categories.
14. No classifier, calibration, held-out, provider, dependency, model-selection, or permanent installation scope is added.

## 9. Proposed validation strategy

### Automated contract validation

- Add pure tests for projection construction and fixed copy from finite `SignalCode`, `UncertaintyReason`, `RoutingReason`, and eligibility values. Verify that raw user text, context messages, tool output, provider request fields, and workspace data cannot enter the projection.
- Add SDK-shaped tests for the typed RPC definition, snapshot response, session-filtered events, revision ordering, missed-event recovery by snapshot, unknown/unavailable state, and cleanup. These establish contract behavior, not Desktop rendering.
- Extend existing mode/adapter tests to verify route results are recorded only after the existing positive session/message correlation, are replaced by the latest supported evaluation, and do not change the result/options contract. Verify MANUAL bypasses route recording and resets state as approved.
- Extend/reuse `npm run test:integration:server` only if later authorized, using the existing isolated OpenCode 2.4.2 server proof. Assert mode and decision projection per session, no prompt submission for mode actions, session deletion/reload cleanup, and no provider access. Do not add a provider mock or broaden the qualification harness.
- Run `npm test`, `npm run typecheck`, `npm run build`, and `git diff --check` for implementation.

### UI/runtime evidence boundary

- Static SDK types establish that GUI commands, toasts, session-specific `ComposerPill`/slots, and typed RPC client calls are source-feasible.
- Automated GUI contract fixtures establish callback and state behavior only; they do not prove a native pill appears or a toast is visible.
- Story 0004's Desktop toast failure remains unresolved. Reliable visible feedback cannot be claimed from existing tests or SDK types.
- Any later requirement for observed Desktop appearance/interaction must return for explicit owner approval and use a proportionate, already-supported validation path. Do not restart the suspended Debug/CDP/Desktop-renderer investigation or modify the owner's configuration in this Story preparation.
- Do not rerun or expand the blocked TUI plugin-host investigation. Preserve `npm run test:integration:tui` as a separately blocked command, not part of baseline pass claims.
- No OpenCode process, plugin installation, prompt, or provider request is authorized by this proposal.

## 10. Risks, blockers, and unresolved assumptions

- **RPC authorization:** Gate 1 approves the typed plugin RPC mechanism for planning. It does not provide per-session caller identity in the inspected handler contract. The location-bound session guard remains to be proven before any per-session snapshot is exposed; see §14.2.
- **Desktop toast reliability:** Story 0004 observed that both mode-change success toasts failed to appear. The cause remains unknown. A server-backed persistent status can provide a second confirmation surface, but does not by itself prove the toast defect is fixed.
- **Runtime compatibility:** SDK type support at `@opencode/plugin` 2.4.0 is not observed Desktop behavior for OpenCode 2.4.2. Current public docs are not version-pinned to this runtime.
- **Session/turn attribution:** Story 0006 supports only positively correlated paths. A latest evaluation cannot be promoted into universal current-turn status.
- **Events are ephemeral:** clients can miss them while disconnected. Snapshot-on-connect/reconnect plus revision ordering is required; no event history is proposed.
- **Mode truth:** the GUI must not cache the requested mode as if it were the server's mode. A completed command is evidence that its callback returned; the server snapshot/event is the display source of truth.
- **Privacy and process state:** only finite decision fields and an opaque session correlation key may cross the server/GUI boundary. A state cap and deletion/cleanup behavior are required.
- **TUI:** native TUI extension types exist, but activation remains blocked; there is no evidence that the planned UX works in TUI.
- **Provider boundary:** no effective serialized/provider effort is available. The UI must preserve this as unknown/unverified rather than infer it from a mutated options object.

## 11. Effort estimate

**Estimated implementation:** 3–5 engineer-days for the small platform-neutral view contract, bounded server projection and typed RPC, Desktop pill/actions, and focused tests.

**Review and validation:** 1–2 additional engineer-days for integration and review. Any separately approved directly observed Desktop validation is not included because its route and environment must be agreed first.

This estimate assumes the installed SDK's typed RPC and `ComposerPill` are accepted; no upstream host change or new dependency is required. If the owner declines RPC, changes the status semantics, or requires a new Desktop automation environment, stop and re-estimate rather than expanding scope.

## 12. Gate 1 owner decisions (superseded by approval below)

1. **Approve, amend, or reject** the objective and P0/P1 priorities, with Desktop as the primary target and no calibration/provider work.
2. **Approve or reject one narrow typed plugin RPC** for server-owned session mode/latest-decision snapshots and ephemeral updates. Approval would be limited to this data contract; no custom HTTP server, database, general RPC framework, or prompt content.
3. **Approve the state boundary:** latest-only, bounded to existing AUTO sessions, process-local, keyed by session ID, reset on new prompt until a correlated result, cleared on MANUAL/deletion/cleanup/reload, with MANUAL default.
4. **Approve the truth language:** classifier recommendation, mapped effort, policy outcome, applied OpenCode option, and provider-effective effort remain distinct; provider-effective effort is always unverified.
5. **Approve a compact Desktop surface** using the session ComposerPill as the first choice, retaining existing palette commands; do not integrate with native model/variant selectors. Is a session-header slot acceptable fallback if the pill is not visible in the owner's primary layout?
6. **Approve the feedback criterion:** server-confirmed mode status is primary; native toast is supplemental and must not be claimed reliable until visibly observed. Does the unresolved Story 0004 toast failure require a separate owner-approved correction story if it persists?
7. **Approve validation limits:** automated tests plus reuse of current isolated server integration; no Desktop Debug/CDP investigation, no TUI host investigation, and any owner-observed Desktop validation requires separate authorization.
8. **Approve the estimate** and the explicit non-goals, stop conditions, and evidence boundaries above.

## 13. Gate 1 owner approval — 2026-12-04

The owner approves Gate 1 and authorizes detailed implementation planning, including source investigation of the native OpenCode plugin RPC mechanism. **Production implementation is not authorized.**

Approved direction:

- Prioritize compact native OpenCode Desktop UX; prefer `ComposerPill` for session mode and latest routing visibility. Investigate native detail interactions and use another supported surface only if the pill cannot meet the interaction need. No custom overlay or separate application.
- Use only the documented typed OpenCode plugin RPC methods/events, subject to source verification and a minimal design. RPC is a transport for session-scoped state projection; no custom HTTP/WebSocket, extra server, external networking, persistent storage, general event bus, or custom RPC infrastructure.
- Reuse existing mode-control commands for mutations where possible. Prefer read-only snapshot RPC and server-originated state-change notifications.
- Project only bounded, finite session state. Do not retain prompts, transcripts, tool output, credentials, provider request bodies, or arbitrary diagnostic strings. Do not duplicate mode as an independent source of truth.
- Investigate synchronization, ordering, reconnect/reload, session deletion, disposal, stale decisions, and RPC authorization. Session identifiers alone do not authorize a read.
- Preserve the distinctions between classifier result, mapped effort, policy decision, applied request-option override, native preservation, and unqualified provider-effective effort. Preserve Story 0006's limits; never claim an uncorrelated result belongs to a user turn.
- The server-confirmed mode indicator may provide authoritative mode-change feedback even if transient toast visibility remains unresolved. Do not claim the historical Desktop toast defect is fixed without evidence.
- P0 is mode visibility/feedback and latest observable outcome with effort and override/preserve. P1 is level/confidence, finite-code explanations, uncertainty, and unsupported-route feedback. History, statistics, token savings, and cost analytics are deferred.
- Prefer focused tests and reuse server integration only where useful. Do not restart Desktop automation, investigate TUI activation, reopen Story 0005, install the plugin, add dependencies, or make provider requests.

Gate 1 does not authorize implementation, plugin installation, changes to routing/classification, calibration, held-out evaluation, Desktop automation infrastructure, or Git delivery.

## 14. Gate 2 implementation plan — 2026-12-04

**Historical status:** PREPARED FOR OWNER REVIEW before Gate 2; implementation is authorized by §17.

### 14.1 Exact installed SDK and pinned runtime source findings

The following links target the pinned OpenCode runtime source reported by Story 0004, commit `fc31a485317970bcf6be7b431a9830aaef875731`. Installed package declarations were inspected for `@opencode/plugin` 2.4.0 and `@opencode/client` 2.4.0; the SDK types corroborate but do not replace the pinned runtime source:

| Capability / boundary | Exact pinned source |
|---|---|
| ComposerPill inputs, view, rows, popover callback, reactive show | [`packages/plugin/src/gui/registries.ts` lines 626–710](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/plugin/src/gui/registries.ts#L626-L710) |
| Host pill rendering, menu/popover, menu close, reactive render | [`packages/app/src/session/composer/plugin-pills.tsx` lines 72–145](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/app/src/session/composer/plugin-pills.tsx#L72-L145) |
| GUI/server client and session references; session key unique across servers | [`packages/plugin/src/gui/host-apis.ts` lines 12–55, 751–785](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/plugin/src/gui/host-apis.ts#L12-L55) |
| Typed server RPC registration and method handler shape | [`packages/plugin/src/promise/rpc.ts` lines 5–29](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/plugin/src/promise/rpc.ts#L5-L29) |
| RPC definition validation, method/event schemas, event payload names | [`packages/schema/src/rpc.ts` lines 1–150](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/schema/src/rpc.ts#L1-L150) |
| RPC registration lifecycle, dispatch, validation, ephemeral event emission and client subscription | [`packages/core/src/rpc.ts` lines 69–200](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/core/src/rpc.ts#L69-L200) |
| RPC HTTP route and location query; handler dispatch | [`packages/protocol/src/groups/rpc.ts` lines 1–30](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/protocol/src/groups/rpc.ts#L1-L30), [`packages/server/src/handlers/rpc.ts` lines 1–30](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/server/src/handlers/rpc.ts#L1-L30) |
| Plugin context exposes location and `rpc`; location-specific service node | [`packages/plugin/src/promise/plugin.ts` lines 24–60](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/plugin/src/promise/plugin.ts#L24-L60), [`packages/core/src/location.ts` lines 39–46](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/core/src/location.ts#L39-L46) |

**Confirmed source capabilities:** ComposerPill supports a label, icon/tone and native popover containing arbitrary plugin-rendered content, plus native rows with callbacks. The pill is session-composer scoped and omitted in subagent sessions. The host owns popover frame, focus, placement, and dismissal. The server RPC supports schema-typed methods/events, disposal, API client subscriptions, and ephemeral event transport. It is not a durable queue.

**Not demonstrated:** the GUI API is marked experimental; source and declaration evidence do not establish that the packaged OpenCode 2.4.2 Desktop runtime renders this plugin's pill or successfully bridges this RPC. Per the owner boundary, no Desktop renderer/CDP investigation is authorized here.

### 14.2 RPC security and session-isolation analysis

- The pinned endpoint is `POST /api/rpc/:rpcID/:method` with an OpenCode `LocationQuery`. `RpcHandler` dispatches the RPC identifier, method, and input. `Rpc.call` validates schema and dispatches to the active registration, but the plugin handler receives only decoded input plus abort/error context; it receives no authenticated principal, GUI window identity, or host-verified session identity.
- The runtime associates location services with a location reference, and RPC events are published with the registration's location. The GUI `SessionRef.key` is documented as `${server id}\n${session id}` and is unique across GUI-connected servers. These mechanisms aid routing and isolation but do **not** make a supplied session ID an authorization credential.
- **Security constraint:** implementation must not return a projection solely because the caller supplied a syntactically valid or hard-to-guess session ID. The RPC read must verify session existence and bind the session to the relevant authorized OpenCode location/server context before returning state. If the pinned runtime's location/session contract cannot establish that binding, do not expose the per-session snapshot via RPC; return to the owner with a narrow alternative/blocker. Do not invent a separate identity system.
- Only the finite projection is exposed. It carries no prompt-derived strings. No endpoint may enumerate all session IDs or all projections. RPC input is exactly one session identifier; output is exactly that session's current projection or an unavailable/not-found result that does not reveal other sessions.
- GUI cache key is `{server identity, session ID}` (SDK's session key), never session ID alone across multiple server sources. On route change, clear visible values synchronously before attaching to the new source. Events with a different server/session key are discarded. Session IDs are not displayed or persisted.
- Server API authentication behavior is inherited from the OpenCode server transport/configuration; the RPC handler itself does not add a per-session principal check. This Story must not claim stronger authentication than the host actually provides.

**Remaining authorization question for Gate 2:** approve location-bound host session validation as the minimum RPC read guard only if implementation can prove it from the pinned runtime and existing server integration. Otherwise no RPC decision projection is exposed until an approved host-level authorization mechanism is identified. Session IDs alone are explicitly insufficient.

### 14.3 Minimal projection contract

The projection is a derived view, not classification or routing business logic and not an independent mode store:

```ts
type DecisionSnapshot = {
  schemaVersion: 1
  revision: number                 // monotonic, per server process and session
  mode: "auto" | "manual"
  status: "idle" | "awaiting" | "evaluated" | "unavailable"
  evaluation?: {
    classificationStatus: "classified" | "uncertain" | "not_run"
    level?: ComplexityLevel
    confidence?: Confidence
    recommendedEffort?: ReasoningEffort
    outcome: "override" | "preserve" | "not_evaluated"
    reason: RoutingReason | EligibilityReason | "AWAITING_EVALUATION"
    optionEffect: "applied" | "preserved" | "not_applicable"
    signalCodes?: readonly SignalCode[] // include only if needed for P1 copy
    uncertaintyReasons?: readonly UncertaintyReason[]
  }
}
```

Contract rules:

- The server mode remains `AutoSessionModes` membership; snapshot reads derive `AUTO`/`MANUAL` from that source. Do not add a parallel mode map.
- The latest record exists only for an AUTO session. On a prompt-admission event, publish `awaiting` and discard the previous evaluation before any later context callback. Record an evaluation only after the existing positive message-ID correlation succeeds and `routeRequest` returns. Capture `optionEffect` from the exact policy result and actual adapter mutation; do not infer it from recommendation alone.
- For a preserved incoming `reasoningEffort`, avoid displaying the raw value as a provider result. “Native effort preserved” means this plugin made no override; the actual serialized/provider value remains unqualified.
- `status: idle` means AUTO but no observed evaluation yet. MANUAL has no routing evaluation. RPC transport failure is GUI-local `unavailable`, not a server mode; never synthesize MANUAL from failure.
- `revision` increments whenever the projection changes, including `awaiting`, mode changes, deletion/tombstone, and result publication. It is not a timestamp or turn identity.
- Arrays and enum strings are copied from allow-listed finite types; strings are not accepted from request content or error messages. Exclude `eligibility` detail when a finite routing reason alone suffices.
- Session identity is envelope/correlation metadata for transport, not part of rendered content. No raw message ID is included.

The exact field set is a proposal: P0 requires mode/status/outcome/recommended effort/option effect/reason; P1 adds classification level/confidence and finite reason/signal codes.

### 14.4 Synchronization and lifecycle design

1. **Subscribe before snapshot.** When a pill is shown for a routed session, create an abortable RPC event subscription for that server. Then call `getSnapshot(sessionID)`. Keep the greatest revision seen; if an event races ahead of an older snapshot, ignore the snapshot. If events arrive during the snapshot, compare revisions rather than assuming delivery order.
2. **Session/server switch.** Immediately clear the displayed projection, abort/unsubscribe the previous source, and bind to the new session's `server.client` and compound key. The host creates new `MountedSession` references on route changes; read current getters instead of retaining stale session objects. Never reuse old state when a session is unavailable or pending.
3. **Reconnect.** Treat the stream as ephemeral. On disconnect/reconnect or an event-stream error, mark projection unavailable and re-subscribe, then fetch a fresh snapshot. A missing event cannot be repaired by event replay because no history exists.
4. **Mode command.** Invoke the existing `session.command` path. Do not optimistically change displayed mode. On command completion, refetch the authoritative snapshot; an emitted mode event may update first. Show success only when snapshot confirms the target mode, otherwise show failure/unknown.
5. **Prompt/evaluation.** Prompt admission in AUTO clears the prior evaluation and publishes `awaiting`; a correlated context result publishes the new finite evaluation. If no supported correlation/result arrives, remain awaiting/no decision. Do not label an old evaluation as belonging to the current prompt.
6. **MANUAL/deletion/cleanup.** MANUAL removes latest evaluation and publishes the derived MANUAL snapshot. `session.deleted` removes mode and identity state; emit a deletion/tombstone revision if subscribers can receive it, otherwise snapshot returns unavailable/not-found. RPC registration disposal aborts the event subscription path and removes handlers. Plugin reload reconstructs an empty mode set, so AUTO does not survive reload.
7. **Capacity.** Keep state bounded by the existing maximum of 128 AUTO sessions. For each AUTO session, retain one latest projection only. Never evict or alter the existing AUTO mode policy silently; capacity and projection failures fail open as today.
8. **Failure.** RPC/event failure affects UI availability only. It cannot change mode, routing outcome, request options, or native selector state.

Subscription disposal is through `AbortSignal`/async iterator cancellation on the GUI side and the RPC registration's `dispose()`/plugin cleanup on the server side. Runtime timing details remain source-based until existing server integration confirms them.

### 14.5 Interaction design

- `ComposerPill.show` renders a compact label such as `Reasoning: AUTO` or `Reasoning: MANUAL`, with an unknown/unavailable variant when no authoritative snapshot is available. The mode indicator is persistent within the supported session composer and is not a toast.
- `ComposerPill.menu` opens the native pill popover. It can contain mode actions and detail text; use existing `session.command` mode actions. The menu receives a reactive session/screen and `close()`. After action, close only after the command operation resolves; snapshot, not dispatch, establishes resulting mode.
- P0 popover: current mode, latest observable status (awaiting/no decision/evaluated), mapped effort if present, override applied vs preserved, and a concise finite reason.
- P1 adds classification level/confidence and finite-code explanation. Keep human copy table-driven in adapter/UI code. Unknown codes render generic “Details unavailable,” never raw fallback strings.
- Use a native session panel only if owner review finds the popover too constrained for the agreed accessibility/detail need. The source supports panel tabs, but a panel is not required for the proposed summary. No custom overlay.
- TUI remains outside this UI implementation; retain its existing commands and report its activation/visual behavior as blocked/not evaluated.

### 14.6 File-level implementation plan (proposed, not created)

| File | Planned responsibility |
|---|---|
| `src/core/decision-projection.ts` (or equivalent existing core module after inspection) | Platform-neutral finite projection types and pure allow-list conversion; no SDK/RPC dependency. |
| `src/adapters/opencode/decision-state.ts` | Latest per-AUTO-session projection alongside the existing mode owner, revision allocation, prompt invalidation, cleanup, and event notification callback. Avoid duplicate mode truth. |
| `src/adapters/opencode/reasoning-override.ts` | Capture the already-returned `RouteResult` and actual override/preserve effect after existing identity match; no changes to classification/policy semantics. |
| `src/adapters/opencode/decision-rpc.ts` | Shared typed RPC definition and server handlers/event registration; validate one session and host location binding before returning a snapshot; disposal with plugin lifecycle. |
| `src/adapters/opencode/index.ts` or existing plugin setup composition | Register/dispose the server RPC with the same plugin lifecycle as mode control. Exact composition point to confirm before implementation. |
| `src/adapters/opencode/gui-experimental.cjs` or a focused GUI module | ComposerPill contribution, snapshot/subscription state keyed by `{server, session}`, finite copy, reuse existing command action, cleanup on route/reconnect. Keep export unchanged unless project build constraints require a separate file. |
| `tests/core/decision-projection.test.ts` | Finite projection, no raw strings, status transitions, reason allow-list, revision behavior. |
| `tests/adapters/opencode/decision-state.test.ts` | Session isolation, mode derivation, invalidation, latest-only, deletion/reload/cleanup and capacity behavior. |
| `tests/adapters/opencode/decision-rpc.test.ts` | Schema validation, session/location authorization guard, event/snapshot shape, failures and disposal. |
| `tests/adapters/opencode/gui-decision-view.test.ts` | GUI callback contracts, session switch, snapshot/event race, reconnection, command confirmation, stale state clearing; source-level fixtures only. |
| Existing `tests/adapters/opencode/*` integration runner | Extend only its existing server qualification when appropriate; no new host automation. |

These are planning placeholders, not approved artifacts or implementation changes. Reuse an existing test path if repository inspection finds a closer established pattern.

### 14.7 Focused validation plan

- **Core:** prove every projected field is finite/allow-listed; unknown classification/reason data cannot pass arbitrary strings. Verify effort mapping reflects the existing policy without changing it.
- **Adapter:** fake two sessions and verify no state cross-contamination; mode derives from the existing set; MANUAL, prompt admission, session deletion, disable, plugin cleanup, and reload clear or invalidate exactly as specified. Confirm the hook's options and returned route behavior are unchanged.
- **RPC:** exercise typed schema input/output and event payload, method disposal, unauthorized/missing session, wrong location, unknown session, handler error, and no-enumeration behavior. Verify events contain only one session's finite projection and use monotonic revisions.
- **GUI model:** prove subscribe-before-snapshot ordering under both event-before-snapshot and snapshot-before-event; reject stale revisions, wrong session/server events, and late responses after session switch; clear on reconnect and disposal; command dispatch alone never changes confirmed UI state.
- **Existing server integration:** if useful, extend only the current isolated server runner to exercise actual RPC method/event calls and location scoping. Do not add a new server, provider mock, fixture framework, or dependency. No provider request.
- **Standard checks:** `npm test`, `npm run typecheck`, `npm run build`, `git diff --check`; run the existing server integration only if its prerequisites are already satisfied and owner-approved under Gate 2.
- **Evidence reporting:** separate type/source inspection, mocked/unit contract tests, isolated-server runtime behavior, and directly observed Desktop behavior. Desktop visual behavior remains unvalidated unless a separately approved existing validation route is available; TUI remains blocked/not evaluated.

### 14.8 Historical implementation acceptance criteria (revised by §16.5 and §17)

1. A native ComposerPill persistently shows the authoritative mode for its own session; an unavailable state never appears as confirmed AUTO or MANUAL.
2. Its native popover displays P0 outcome details and the P1 finite classifier details without a custom overlay.
3. Mode actions reuse the existing server command; the GUI does not optimistically claim a mode or infer it from successful dispatch.
4. Server state is single-source: mode derives from existing AUTO membership; decision is a bounded latest-only projection, not classifier/policy state duplication.
5. **Superseded:** RPC accepts a single-session snapshot request within the approved server-wide native trust boundary; session IDs are selectors, not authorization credentials. It returns finite allow-listed fields and cannot enumerate sessions.
6. Events and snapshots synchronize by per-session revision. Snapshot/event races, missed events, stale responses, session/server switches, reconnect, deletion, and disposal cannot show another session or stale evaluation.
7. Prompt admission clears prior result. Only the positively correlated supported callback publishes an evaluation; all unsupported/uncorrelated paths show awaiting/no decision, never prior result as current.
8. Classification recommendation, mapped effort, policy result, actual option effect/native preservation, and unqualified provider-effective effort remain distinct in wording and types.
9. RPC/UI failures do not change routing or mode and yield unavailable/unknown state. MANUAL remains the default after plugin reload.
10. Tests prove privacy projection excludes prompt/transcript/tool/provider/body/credential/path content; no persistent storage, external network, custom server, new dependency, analytics, or history is added.
11. Existing TUI command behavior, classifier output, routing policy, mode semantics, and model/agent/variant selection remain unchanged.
12. Validation claims do not elevate SDK declarations or mocked callback tests into proof of packaged Desktop visibility or provider behavior.

### 14.9 Estimate and Gate 2 decisions

**Implementation estimate:** 4–6 engineer-days, assuming the server location-bound session guard is supported by existing APIs and the pinned 2.4.2 runtime implements the installed SDK bridge.

**Review and validation:** 1–2 additional engineer-days for security review, focused tests, existing isolated-server integration, and code review. Directly observed Desktop validation remains separately constrained and is not included.

Gate 2 owner decisions requested before implementation:

1. Approve the proposed minimal projection fields and P0/P1 split, especially that `awaiting` clears the prior decision at prompt admission.
2. Approve the synchronization design: subscribe then snapshot, per-session monotonic revision, reconnect snapshot, and UI-local unavailable state.
3. Approve the proposed authorization condition only if implementation proves the host session exists and is bound to the RPC registration/location; if not, should Story 0009 pause for a stronger host authorization mechanism rather than expose the projection?
4. Approve the ComposerPill popover as the sole initial detail surface, with a native panel only if the owner later requires additional accessibility/detail space.
5. Approve the file-level plan and revised 4–6 day implementation estimate.
6. Confirm whether Gate 2 approval, if granted, will authorize production implementation and focused tests only, while still excluding Desktop automation, plugin installation, provider requests, TUI investigation, Story 0005, and Git delivery.

**Stop condition:** Gate 2 planning is complete. No production files were changed; no SDK dependency was installed; no plugin was installed or activated; no OpenCode process, provider, or Desktop automation environment was started.

## 15. Conditional Gate 2 approval and implementation authorization — 2026-12-04

The owner conditionally approves Gate 2 and authorizes implementation according to this plan, **after the mandatory RPC authorization checkpoint establishes the actual host-backed authorization boundary**. The four-to-six-day estimate is indicative, not a required duration. Prioritize a focused, usable native Desktop feature.

Execution order and conditions:

1. Verify remote `main`, preserve this Story and unrelated work, and use branch `story/0009-native-ui-and-practical-usage` from expected base `e335d368ecd722f1bad0ed3142120f40a0f38e47`.
2. Before any session projection is exposed over RPC, complete a focused, indicative one-hour investigation of caller identity, RPC scope, host-enforced location scope, trusted session access checks, event authorization, and cross-session retrieval. Session ID possession, session existence, and location match alone are not authorization.
3. If authorization is established, document evidence here and proceed with the bounded volatile projection, typed read-only RPC, revision synchronization, ComposerPill, and focused tests.
4. If authorization cannot be established, do not register an unsafe RPC method or event stream, do not expose the projection, report the limitation and smallest supported native alternative, and stop for owner review.

Approved boundaries remain: no classifier or routing-policy changes, provider requests, calibration, held-out evaluation, custom RPC infrastructure, persistence, new dependencies, Desktop automation infrastructure, TUI activation work, Story 0005 work, plugin installation/activation, or Git delivery. Gate 2 approval authorizes the remaining increments after the checkpoint without separate inter-increment approval. Stop for unresolved authorization, a concrete SDK/runtime blocker, material security/correctness regression, required scope expansion, or inability to meet acceptance criteria. After implementation and validation, stop for final owner review.

### 15.1 Mandatory RPC authorization checkpoint — FAILED

**Outcome:** the inspected pinned host source does not establish a per-session caller authorization boundary for plugin RPC methods or their event stream. The conditional authorization has therefore **not activated**. No projection RPC method or event was registered, and implementation stopped here.

Evidence from the exact pinned runtime commit `fc31a485317970bcf6be7b431a9830aaef875731`:

| Question | Finding |
|---|---|
| Authenticated caller identity available to RPC handler? | **No per-caller identity is passed.** `RpcHandlers` receive only decoded input and `RpcCallContext` (`signal`, declared error factory): [`packages/plugin/src/promise/rpc.ts` lines 5–15](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/plugin/src/promise/rpc.ts#L5-L15). The core dispatcher invokes the handler with parsed input and a shared context, not a principal: [`packages/core/src/rpc.ts` lines 108–141](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/core/src/rpc.ts#L108-L141). |
| What host authentication exists? | The API-level authorization middleware checks the configured server-wide Basic credential/session cookie; when no password is configured it allows the request. This is a server access boundary, not a distinct user or session principal: [`packages/server/src/middleware/authorization.ts` lines 60–117](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/server/src/middleware/authorization.ts#L60-L117). The middleware is applied to API routes, including RPC: [`packages/protocol/src/api.ts` lines 183–208](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/protocol/src/api.ts#L183-L208). |
| How are RPC methods scoped? | RPC is registered in the current location service. The endpoint accepts a caller-selected `LocationQuery`; location middleware resolves that directory to location services. This selects a location context, but does not prove that the caller owns a session within it: [`packages/protocol/src/groups/rpc.ts` lines 1–30](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/protocol/src/groups/rpc.ts#L1-L30), [`packages/server/src/location.ts` lines 53–96](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/server/src/location.ts#L53-L96). |
| Does host session lookup establish access? | No. `sessionInfo` validates/loads the supplied ID; session-location middleware then provides that session's instance. The inspected path establishes existence and context, not caller-to-session authorization: [`packages/server/src/location.ts` lines 47–53](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/server/src/location.ts#L47-L53), [`packages/server/src/middleware/session-location.ts` lines 15–31](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/server/src/middleware/session-location.ts#L15-L31). Matching a directory or possessing a session ID would not close this gap. |
| Does the RPC event stream share a session authorization boundary? | **No session-specific boundary is established.** RPC events are ephemeral and carry the registration location when published: [`packages/core/src/rpc.ts` lines 69–106](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/core/src/rpc.ts#L69-L106). The public event endpoint documents that subscriptions receive events across all server locations; its handler subscribes to the event feed, which observes the server bus: [`packages/protocol/src/groups/event.ts` lines 50–78](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/protocol/src/groups/event.ts#L50-L78), [`packages/server/src/handlers/event.ts` lines 8–42](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/server/src/handlers/event.ts#L8-L42), [`packages/server/src/event-feed.ts` lines 36–92](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/server/src/event-feed.ts#L36-L92). Location metadata is not a subscriber authorization check. |
| Can arbitrary session IDs retrieve another session projection? | **Not safely rejectable from inspected host authorization APIs.** A method could compare an ID against state, but that would make possession/guessing of an ID the gate. Location and session lookup do not add a per-session principal. An event containing session-specific projections could likewise reach other authenticated event-stream clients. |

This is a source-level determination, not a live attack test. No session projection was registered, and no RPC method/event or event-stream cross-session test was run because doing so with the proposed projection before authorization would itself expose data. The focused checkpoint ended after the pinned auth, RPC, location, session lookup, and event-feed paths were inspected; it was not expanded into infrastructure work.

**Smallest supported native alternative for owner review:** retain the existing command-palette AUTO/MANUAL commands and avoid exposing any server mode or decision projection. If a compact ComposerPill is still desired, it may display only a fixed “session status unavailable” explanation and link users to the existing commands; it must not claim AUTO/MANUAL or show a routing result. Existing command toasts remain supplemental and their historical visibility defect remains unresolved. This alternative does **not** satisfy the approved P0 persistent authoritative status/latest-decision criteria; a host-supported session-scoped authorization mechanism or a different approved product direction is required.

**Stop:** no projection, RPC registration, event stream, ComposerPill implementation, or additional validation was performed after this finding. Await owner review of the limitation and alternative.

## 16. Owner-authorized host trust-boundary reassessment — 2026-12-04

The owner authorizes a focused reassessment of the failed per-session authorization checkpoint against OpenCode's existing native server trust model. Preserve the checkpoint findings in §15.1; this reassessment does not authorize projection exposure, RPC registration, or implementation. Reuse the pinned source evidence already gathered and limit further inspection to session API access, location middleware, API authentication, and native event delivery. Do not investigate custom auth/transports or add infrastructure.

### 16.1 Host session trust model and source evidence

Pinned source remains OpenCode commit `fc31a485317970bcf6be7b431a9830aaef875731`; the owner-authorized timeboxed review reused the auth/RPC/event findings in §15.1 and added the native session and message routes.

- **Sessions are functional isolation boundaries, not per-caller security principals, in this server implementation.** `GET /api/session` accepts optional list filters; `directory` and `project` are optional, not mandatory access scopes. The handler calls `session.list(ctx.query)` without tying results to an authenticated caller. The global session store's `ListAllInput` has no directory/project restriction, and its query adds those filters only when supplied: [`packages/protocol/src/groups/session.ts` lines 115–157](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/protocol/src/groups/session.ts#L115-L157), [`packages/schema/src/session.ts` lines 70–106](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/schema/src/session.ts#L70-L106), [`packages/server/src/handlers/session.ts` lines 68–83](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/server/src/handlers/session.ts#L68-L83), [`packages/core/src/session/store.ts` lines 39–43, 153–170](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/core/src/session/store.ts#L39-L43).
- **Known-session reads are not caller-owned.** `GET /api/session/:sessionID` calls `session.get(sessionID)` and its endpoint does not attach `sessionLocationMiddleware`; the public description is “Retrieve a session by ID”: [`packages/protocol/src/groups/session.ts` lines 277–288](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/protocol/src/groups/session.ts#L277-L288), [`packages/server/src/handlers/session.ts` lines 165–181](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/server/src/handlers/session.ts#L165-L181).
- **Conversation reads are likewise by session ID.** `GET /api/session/:sessionID/message` lists that session's messages, and the message handler invokes `session.messages` for the supplied session ID; the route is part of the same API authorization middleware: [`packages/protocol/src/groups/message.ts` lines 100–122](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/protocol/src/groups/message.ts#L100-L122), [`packages/server/src/handlers/message.ts` lines 38–100](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/server/src/handlers/message.ts#L38-L100).
- **Native session APIs, plugin RPC, and native/plugin event subscriptions share the same server-wide Authorization middleware.** When a server password is configured, it validates the shared Basic credential/session cookie. With no password configured, this middleware permits API calls. It does not create per-session or per-user principals: [`packages/server/src/middleware/authorization.ts` lines 60–117](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/server/src/middleware/authorization.ts#L60-L117), [`packages/protocol/src/api.ts` lines 183–208](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/protocol/src/api.ts#L183-L208).
- **Location is context selection, not an access-control identity.** RPC resolves a caller-supplied location reference into location services; session list/read APIs described above are not restricted to the active GUI tab or a caller-owned session. The session-location middleware loads the referenced session and provides its instance for selected session operations, but does not check caller ownership. Location scoping can provide functional/plugin-instance separation; it is not evidence of a distinct authenticated audience: [`packages/server/src/location.ts` lines 47–96](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/server/src/location.ts#L47-L96), [`packages/server/src/middleware/session-location.ts` lines 16–31](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/server/src/middleware/session-location.ts#L16-L31).
- **Native and plugin RPC event audiences are both server-wide authenticated event-stream clients.** `/api/event` explicitly subscribes to native and plugin RPC events across all server locations. The event handler serves the EventFeed, which observes the server bus; RPC event location metadata does not filter recipients. This is the same API-level authentication as native session events, not a narrower session-owned stream: [`packages/protocol/src/groups/event.ts` lines 50–78](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/protocol/src/groups/event.ts#L50-L78), [`packages/server/src/handlers/event.ts` lines 8–42](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/server/src/handlers/event.ts#L8-L42), [`packages/server/src/event-feed.ts` lines 36–92](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/server/src/event-feed.ts#L36-L92).

**Answer to the host-model questions:** any native client holding the server's accepted credential (or able to reach an unauthenticated server) can use native APIs to list sessions and fetch a known session and its messages. The inspected APIs enforce no caller-specific ownership. Plugin RPC has no stronger or weaker middleware authentication; it is on the same protected API. Plugin RPC events have the same global event-stream audience as native events. Location does not narrow that audience. Session IDs select functional records; they do not authenticate.

### 16.2 Access expansion analysis

Under the pinned host model, a session projection retrieved through the existing RPC endpoint does **not** create access for a client that lacks native session access: an API-authorized client can already list sessions, fetch a session by ID, and read its messages. RPC uses the same server Authorization middleware and existing server; it neither bypasses host authentication nor adds a new network path. Location selection is not an authorization boundary and must not be presented as one.

This conclusion compares authorization audiences, not data minimization. A summary can make facts easier to see than reading a conversation, and event clients may passively observe changes without first requesting that session's transcript. It is still within the current host-wide trust audience, but creates additional derived metadata and a cross-session observation path for clients already authorized to the server. An unauthenticated network-exposed OpenCode server remains a host deployment risk; RPC would inherit, not repair or bypass, that same configuration.

### 16.3 Revised projection and event safeguards

Revised trust model for owner consideration: operate **inside the existing server-wide native trust boundary**, with functional session isolation in the GUI and projection API. Do not claim per-session security authorization that OpenCode does not provide.

- Keep the projection read-only, one requested session per snapshot call, finite, latest-only, volatile, bounded by the existing AUTO session cap, and deleted with session/plugin lifecycle. No list-all-projections RPC.
- Preserve host API authentication unchanged. The session ID is a selector/correlation key only, not a credential. The RPC must validate its shape and resolve only the requested session state; it must not treat a directory match or existence check as authorization. GUI state remains keyed by server identity plus session ID and is synchronously cleared on switch.
- **Reduced snapshot shape:** `{ schemaVersion, revision, mode, status, evaluation? }`. `evaluation` is limited to `{ classificationStatus: classified|uncertain|not_run, level?, confidence?, mappedEffort?, outcome: override|preserve|not_evaluated, optionEffect: applied|preserved|not_applicable, reasonCategory? }`. `reasonCategory` is an allow-listed coarse value such as `UNCERTAIN`, `UNSUPPORTED_ROUTE`, `INELIGIBLE`, `CAPABILITY_UNAVAILABLE`, or `NONE`; detailed source reason codes are converted to these categories before transport. No reason strings.
- P0 snapshot exposes only mode, status, latest observable outcome, mapped effort, and option effect. P1 may add classification status, level, confidence, and the coarse reason category above.
- **Remove `SignalCode[]` from the proposed projection.** Codes such as `RISK_SECURITY_ENGAGED`, `RISK_DATA_LOSS_ENGAGED`, `INTENT_AUDIT`, and `ARTIFACT_TOOL_OUTPUT` can reveal specific prompt characteristics and add little user value. Do not send classifier signal arrays or context-dependency internals.
- Keep uncertainty/preservation reasons finite and coarse, with fixed reviewed UI copy. Do not expose detailed `EligibilityReason`, `RoutingReason`, or `UncertaintyReason` identifiers; map them to the coarse categories. No arbitrary error text, prompt-derived phrases, raw model/provider fields, message IDs, paths, or credentials. Classification level/confidence still reveal a compact derived assessment; this is acceptable only within the same authenticated server trust boundary and must be clearly labeled as the router's estimate, not fact about user intent.
- **Prefer invalidation over full projection events.** RPC event payload should be empty (or a fixed protocol version only); do not include session ID, mode, reason, classification, or revision in the event data. The event envelope still carries event type, creation time, and location, and the global event stream reveals that a plugin invalidation occurred. Those are residual metadata disclosures, not inherently safe; they remain within the same globally authenticated event audience and are less informative than a full decision payload.
- After any invalidation, a GUI client refreshes only the snapshot for its currently routed session through the native server client, then applies the returned per-session revision. Snapshot/event race handling remains as §14.4. Since the invalidation has no session ID, other clients cannot learn which session changed from its payload; the host envelope's location and timing can still reveal activity at that location.
- Native event subscriptions already expose events across locations, including session identifiers and location metadata. This broad existing scope supports equivalence of audience but does not justify adding transcript, tool, or full projection content to the plugin event.
- Continue explicit unknown/unavailable UI state on failed snapshot, disconnect, plugin reload, or stale response. Do not infer mode from command dispatch success. Preserve MANUAL as server default and do not persist projection history.

### 16.4 Recommendation — GO, native host trust boundary

**Recommendation: GO — Native host trust boundary**. Under the pinned runtime source, sessions are not caller-specific authorization boundaries: any client with the shared server credential can already list and read other sessions, and session/event APIs share the same API authentication audience as plugin RPC. The proposal therefore does not materially expand the *authorized audience* or bypass host authentication.

This is not a claim that the projection has no privacy cost. It adds convenient derived classification metadata and global event timing/location signals for existing server-authorized clients. Remove high-specificity signal codes, use an empty invalidation event, keep snapshots one-session-at-a-time, and retain host authentication and UI session isolation. If the owner requires per-session confidentiality between clients sharing one OpenCode server credential, the native host model cannot meet that requirement through this RPC contract; this recommendation would then change to **NO-GO** without a host-supported authorization mechanism.

### 16.5 Acceptance-criteria amendments requiring owner approval

Replace the previous requirement that RPC must establish a per-session host ownership check (§14.8 criterion 5) with:

1. The feature explicitly adopts OpenCode's server-wide native trust boundary; it does not claim per-session caller authorization.
2. RPC requires the same native server authentication as other API routes, makes no new transport, and returns only the requested session's finite snapshot. Session IDs and location matching are never described or used as credentials.
3. Full projection data is returned only by the read-only snapshot method. Events are minimal invalidations with no session identifier or projection fields; their global location/timing envelope is documented as residual metadata.
4. The projection omits classifier signals and context internals; detailed classifier/policy reason codes map to the reduced coarse reason-category allow-list.
5. GUI state remains functionally session-isolated by `{server identity, session ID}` and is cleared on switch; this is UI correctness, not a security guarantee between clients sharing server credentials.

No code, RPC, event, UI, test, or runtime configuration was changed during this reassessment. The branch `story/0009-native-ui-and-practical-usage` and expected base `e335d368ecd722f1bad0ed3142120f40a0f38e47` are preserved.

**Historical stop:** this recommendation was returned for explicit owner approval. The owner has since approved it as recorded below.

## 17. Final Gate 2 approval and implementation authorization — 2026-12-04

The owner explicitly approves the revised native OpenCode host trust model and accepts the residual risks documented in §16. The owner authorizes implementation of increments B–E on the existing branch `story/0009-native-ui-and-practical-usage`.

This decision **supersedes** the prior per-session authorization requirement and failed checkpoint gate in §15.1. The accepted boundary is OpenCode's existing server-wide native authentication/trust boundary. No new caller/session identity or per-session confidentiality is claimed. Do not reopen the authorization investigation unless new evidence contradicts this approved model.

Implementation must preserve the revised safeguards and criteria in §16.3–§16.5: read-only one-session snapshots; coarse reason categories with no classifier signals/context internals; empty invalidation event payloads; bounded volatile state; functional GUI session isolation; explicit unavailable status; lifecycle cleanup; no raw prompts, transcripts, tool output, credentials, or provider request data. Prevent uncontrolled concurrent snapshot requests.

The estimate remains indicative. No classifier/routing-policy changes, dependencies, custom infrastructure, plugin activation, commit, push, or PR are authorized. All remaining increments are approved without intermediate gates. Stop for final owner review after implementation and validation.

## 18. Implementation and validation outcome — 2026-12-04

### Implemented increments B–D

- Added the platform-neutral finite decision projection in `src/core/decision-projection.ts`. It derives a mapped-effort recommendation from the existing level map and maps internal eligibility, classifier, and routing reasons to the five coarse categories. It includes no signals, context internals, source reason identifiers, prompt content, or arbitrary strings.
- Added `DecisionState` in `src/adapters/opencode/decision-state.ts`. It holds at most one latest snapshot for each current AUTO session (bounded by `MAX_AUTO_SESSIONS`), assigns increasing revisions, transitions prompt admissions to `awaiting`, clears projection data on MANUAL/deletion/cleanup, and retains no decision history.
- Added the shared, closed-schema contract in `decision-rpc.cjs` and registered one read-only `getSnapshot({sessionID})` method in the server plugin. Input is constrained to one session selector; there is no enumeration method. State changes publish only `invalidated` with `{}` data. RPC registration failure is isolated from mode and routing behavior.
- Updated the AUTO context hook to record the already-computed `RouteResult` and actual request-option effect only after the existing positive session/message correlation. The context hook now permits `routeRequest` to report finite unsupported-route/capability outcomes instead of leaving those supported correlations indefinitely awaiting; classifier and routing policy code and request mutation semantics are unchanged.
- Added mode-change observation to `AutoSessionModes` so projection lifecycle follows existing mode membership without becoming a second mode source.
- Reworked `gui-experimental.cjs` to add a native ComposerPill with finite text rows and existing command-palette actions. It uses server snapshots as authority, shows unavailable/loading states, confirms mode only after a snapshot, keys its volatile GUI cache by the host `{server, session}` key, and clears on switch/setup/cleanup. Its `SnapshotCoordinator` permits at most one in-flight request, coalesces invalidations, serializes queued refreshes, rejects stale revisions, and ignores responses for a previous session.

### Automated evidence

- `npm test`: **PASS**, 80 tests. Added coverage for finite projection/privacy, coarse reason mapping, latest-only bounded state, session isolation and lifecycle cleanup, empty RPC invalidations, registration failure preserving routing, ComposerPill mode confirmation, stale/mismatched snapshots, session switches, and single-flight/coalesced GUI snapshots.
- `npm run typecheck`: **PASS**.
- `npm run build`: **PASS** (`tsc --noEmit`, as configured).
- `node --check` on the GUI entrypoint, RPC contract, and snapshot coordinator: **PASS**.
- `git diff --check`: **PASS**.

### Evidence not obtained / boundaries

- The existing isolated OpenCode server integration was **not run**. That runner starts OpenCode and loads a temporary plugin; the owner explicitly excluded plugin activation for this implementation. Therefore RPC dispatch/event behavior inside the actual OpenCode 2.4.2 server is not runtime-verified.
- No OpenCode Desktop was launched and the GUI plugin was not installed or activated. ComposerPill visibility, native popover rendering, event reconnection behavior, and toast visibility remain **unverified at host runtime**; GUI callback/state behavior was mocked. Story 0004's prior toast visibility limitation remains unresolved.
- No provider request, classifier change, dependency, custom infrastructure, active configuration change, or TUI investigation was made.
- DevLog context applicability was attempted before implementation; DevLog returned `ENTITY_NOT_FOUND` because project slug `reasoning-router` is not registered. Repository and canonical Story context were used.

The implementation remains on `story/0009-native-ui-and-practical-usage` at base/HEAD `e335d368ecd722f1bad0ed3142120f40a0f38e47`; no commit, push, merge, or PR was made. This Story is returned for **final owner review**. Desktop/runtime limitations above remain explicit; do not treat automated GUI fixtures as observed host behavior.

## 19. Final technical review authorization — 2026-12-04

The owner authorizes a focused technical review of the complete Story 0009 worktree diff against base `e335d368ecd722f1bad0ed3142120f40a0f38e47`, including source inspection against the approved criteria in §8, §16.3–§16.5, and §17.

The owner explicitly authorizes temporary activation of the Story 0009 plugin **only inside the existing disposable server integration environment** so `npm run test:integration:server` may be executed. Existing isolation, credential exclusion, bounded deadlines, and cleanup safeguards must remain. This does not authorize permanent installation, activation in the owner's daily OpenCode environment, or production configuration changes.

The owner also authorizes narrow corrections for concrete defects discovered in this review. This does not authorize speculative refactoring, dependencies, custom infrastructure, classifier/routing-policy changes, external provider requests, Desktop automation, TUI investigation, Story 0005 work, or Git delivery. Stop for a material security issue or any required scope expansion.

## 20. Final technical review and isolated integration — 2026-12-04

### Review findings and correction

1. **Concrete RPC registration defect — corrected.** The first authorized isolated server run showed OpenCode 2.4.2 rejects JSON Schema `pattern` constraints by default (“Patterns may block validation and are disabled”). The `sessionID` pattern in the RPC schema caused native RPC registration to fail; the plugin intentionally swallowed that transport setup failure and continued routing without projection RPC. Removed the unsupported pattern while retaining the closed input object and 4–128 character bounds. Added a contract test to prevent reintroduction. The subsequent actual-server run passed native RPC calls. No other concrete defect or material security issue was found in the reviewed diff.

### Technical review outcomes

- **Routing non-regression — source and automated-test evidence:** MANUAL still returns before request mutation; AUTO still delegates to the existing `routeRequest` path and positive turn-identity correlation. The classifier, mapping, capability route, and routing policy are unchanged. Story 0006 attribution safeguards remain in the untouched turn-identity implementation and existing regression tests. Projection writes, listeners, and RPC invalidation are isolated behind catches and do not supply routing inputs. No provider request was made.
- **Projection/privacy — source, contract, and integration evidence:** State is latest-only, volatile, bounded by `MAX_AUTO_SESSIONS`, keyed per session, and cleared on MANUAL, session deletion, setup failure, and disposal. Snapshots expose only the closed finite contract; invalidation data is `{}`. Actual isolated RPC calls confirmed independent snapshots for two sessions in the same project/location, and the actual event stream confirmed the empty invalidation payload. The approved server-wide native trust boundary remains the trust model; session IDs are selectors, not credentials.
- **GUI synchronization and native semantics — source and mocked-test evidence:** The GUI subscribes before the initial snapshot, supplies the current session directory as RPC location, clears state on binding changes, rejects previous-session responses and stale revisions, and serializes/coalesces requests. A rejected RPC clears the view without wedging subsequent refreshes (covered by a focused test). Mode confirmation requires a matching server snapshot. UI copy labels classifier output as an estimate, separates mapped recommendation from request-option effect, says provider-received effort is unverified, and does not touch model/agent/variant selection.
- **Location isolation:** The host call is location-scoped using `session.directory`, and the coordinator/cache key is the host server/session key. Runtime integration verified session isolation within a shared location. A cross-location hostile-client test was not added: the approved trust model explicitly treats location as context, not authorization, and the existing runner loads one project-local plugin. No per-session or cross-client confidentiality is claimed.

### Isolated OpenCode server integration

`npm run test:integration:server` — **PASS, 2/2 repetitions**, on OpenCode 2.4.2 using the existing disposable runner and temporary project-local plugin copy. Native client RPC checks verified MANUAL/idle snapshots, AUTO/MANUAL transitions, two-session isolation, empty `rpc.reasoning-router.invalidated` event data, session-deletion cleanup, and MANUAL/idle reset after process restart. The runner also verified plugin loading, existing mode-control behavior, and invalid-command rejection. Both runs reported zero persisted prompt messages and zero `session.execution.started` events.

Isolation/cleanup evidence: each run used loopback on an ephemeral port, separate HOME/XDG directories, a whitelisted environment containing only the proof-local password, and temporary plugin/runtime copies. Both first and final server process groups terminated, and each temporary runtime root was removed. The first run failed at RPC schema registration, cleaned up successfully, and was followed by the narrowly authorized correction; the final two repeated runs passed.

The existing SDK event stream supports observing the custom invalidation event, so the runner now checks its event name and empty `data`. This integration does not submit prompts and therefore does not exercise evaluated projection contents through a real inference context; finite shape/privacy and projected decision semantics remain covered by unit/contract tests.

### Final validation

- `npm test`: **PASS**, 81 tests.
- `npm run typecheck`: **PASS**.
- `npm run build`: **PASS** (`tsc --noEmit`, as configured).
- `node --check` for `gui-experimental.cjs`, `decision-rpc.cjs`, `decision-view.cjs`, and the existing server integration runner: **PASS**.
- `git diff --check`: **PASS**.
- `npm run test:integration:server`: **PASS**, both isolated repetitions, as detailed above.

## 21. Post-review Desktop bundle correction — 2026-12-04

The owner authorized a focused correction after the installed Desktop package was found in the global plugin configuration but the ComposerPill remained absent.

- **Finding:** the package exported the raw `gui-experimental.cjs` source. The OpenCode 2.4.0 GUI SDK exposes `@opencode/plugin/gui` as an ESM-only package subpath, while the Desktop host expects a prebuilt CommonJS GUI bundle and supplies its own SDK modules.
- **Correction:** GUI implementation now has an ESM TypeScript source entry. The official `@opencode/plugin/gui/vite` helper emits `dist/gui-experimental.cjs`, externalizing host-provided SDK modules and bundling local RPC/view modules. Package exports and files point to/include this generated artifact. The existing server integration fixture copies the bundle.
- **Build tooling:** owner approved exact build-only dependencies `vite@7.3.7` and `vite-plugin-solid@2.11.10`, matching the versions used by the installed OpenCode plugin package. No new runtime dependency was added by this correction.
- **Validation:** `npm test` passed (81 tests), `npm run build`, `npm run typecheck`, `node --check dist/gui-experimental.cjs`, `npm pack --dry-run`, and the existing isolated server integration passed twice. The GUI callback test now evaluates the generated bundle and verifies the ComposerPill registration.
- **Not validated:** Desktop visual rendering remains unverified. The active plugin installation and OpenCode configuration were not changed, and Desktop was not launched or restarted.
- **Dependency audit:** `npm audit --omit=dev` reports 20 advisories in the existing runtime dependency tree rooted at `@opencode/plugin`; they were not changed as part of this focused correction.

## 22. Owner-authorized package installation and Desktop observation — 2026-12-04

- The owner authorized installation of the corrected package. A versioned copy was installed at `~/.local/share/opencode/plugins/reasoning-router/0.1.0-gui-c5d19cec` with its runtime dependencies. The previous installed copy was retained.
- The single Reasoning Router entry in the global `opencode.jsonc` plugin list was switched to the new package path; all other config content was preserved. The OpenCode server log subsequently showed the new server entrypoint loaded and the generated `dist/gui-experimental.cjs` watched. No Desktop process was restarted by the agent.
- **Owner-observed Desktop result:** the owner reported that the ComposerPill is now visible. This establishes direct Desktop visibility for the owner's current installation; it does not qualify every layout, accessibility, reconnection behavior, packaged-release distribution, or provider behavior.
- No corresponding entry was added to the TUI `cli.json` configuration. TUI activation remains a separate unresolved qualification path.

## 23. Owner-authorized TUI activation diagnostic — 2026-12-04

The owner requested a bounded diagnosis of the isolated OpenCode 2.4.2 TUI activation failure. Pinned TUI source and the installed `@opencode/plugin` 2.4.0 contract were inspected. The manager status `inactive, local` represents an inactive, locally discovered entry; import/setup errors are separately surfaced as `failed`. The repository entrypoint has the expected default-exported `{ id, setup }` shape, and the SDK declarations support the API calls it makes.

The isolated runner's local directory plus `cli.json` approach is a documented CLI plugin discovery method. However, the previous runs did not capture a loader error, and source inspection alone cannot establish why activation remained inactive. The diagnostic did not run a minimal known-good plugin comparison or a new runtime scenario. **Root cause remains unknown; no code correction was applied or claimed.**

The previously observed two repetitions still fail activation; AUTO/MANUAL discovery, transitions, and notifications remain unevaluated. Cleanup passed in those runs. TUI end-to-end behavior remains blocked and this Story is not marked complete. DevLog applicability returned project-not-found for `reasoning-router`; no global Desktop/TUI config, DevLog Companion, or daily service was modified.

### Owner authorization — isolated TUI activation investigation — 2026-12-04

The owner reports the experimental Desktop version is working and explicitly authorizes a parallel, isolated TUI plugin comparison, without changing or interrupting Desktop. The accepted status and qualification limitations of Stories 0004 and 0009 remain unchanged.

The authorized comparison uses the existing runner, OpenCode 2.4.2, SDK 2.4.0, the canonical repository package's TUI export, and a disposable minimal plugin outside the repository. Repeat both candidates under the same isolated discovery, activation, PTY, and cleanup conditions; collect bounded state/errors without prompts, credentials, conversation data, or provider requests. No production fix is authorized unless a concrete root cause is established and returned for owner review. No daily configuration, Desktop installation, DevLog Companion, dependencies, Story 0005, or Git delivery may be changed. Timebox: indicative 60–90 minutes; stop at owner review.

#### Side-by-side outcome

Two repetitions per candidate used OpenCode `2.4.2`, `@opencode/plugin` `2.4.0`, Bun `1.4.5`, and tmux `3.4`.

- The disposable minimal V2 TUI plugin was discovered, imported, initialized, and became **active** through the native manager. Its keymap layer factory executed, but palette search returned **No results found** for its command.
- The canonical Reasoning Router package and its repository `./tui` export were discovered and became **active**. Palette search returned **No results found** for AUTO; MANUAL was not invoked. No activation error was surfaced.
- Both results reproduced twice. Final guarded runs recorded no prompt messages or `session.execution.started` events; all proof-owned process groups and temporary roots were removed.
- This excludes a demonstrated Reasoning Router-specific activation/setup defect in this harness, but leaves the shared keymap/palette availability failure unresolved. The upstream fixture uses a local app/config path; this runner uses CLI-only `cli.json` plugins while attaching to an isolated remote server. That difference is a hypothesis, not a confirmed root cause.

An earlier exploratory `Ctrl+G` probe produced unexpected isolated-TUI activity and a non-empty test-session message count. No content or credentials were inspected; the isolated processes and data were cleaned up. A provider request was not confirmed but cannot be excluded. The keypress was removed, and no further action was invoked in the final guarded repetitions.

No production change is proposed. TUI transitions, session isolation via TUI, feedback, and provider behavior remain unqualified. The accepted status and limitations of this Story remain unchanged; stop for owner review before investigating the combined server-plugin/TUI-export loading path.

### Remaining limitations and recommendation

- OpenCode Desktop was not launched. ComposerPill display/rendering, accessibility in the packaged host, Desktop event reconnection, and visible toast behavior remain unverified at host runtime. GUI tests are mocked; server RPC/event integration is actual OpenCode server evidence, not Desktop evidence.
- The server integration validates idle/mode snapshots and session lifecycle, but intentionally does not issue inference requests. Actual routed-decision projection behavior is unit/adapter tested only.
- No daily-environment or permanent activation, production configuration change, external provider request, TUI activation, commit, push, or PR occurred.

**Final recommendation: CONDITIONAL GO for Git delivery**, subject to owner acceptance of the explicit Desktop/runtime validation limitation. The reviewed implementation and isolated server integration are technically passing after the bounded schema correction, but native Desktop behavior is not established. This report does not authorize Git delivery; stop for final owner review.

## 24. Final owner acceptance and Git delivery authorization — 2026-12-04

The owner accepts Story 0009 for integration and explicitly accepts the documented limitations in §20 concerning actual OpenCode Desktop rendering, accessibility, and runtime reconnection behavior. This acceptance **does not** constitute full Desktop runtime qualification or production release approval.

The owner authorizes Git delivery, including commit, push, pull request creation, and merge only after required CI and repository requirements are satisfied. Do not bypass branch protection or required checks. Record the final delivery outcome after these gates complete.

Preserve the qualification boundaries in §18 and §20: unit/contract results, actual isolated OpenCode server integration, mocked GUI synchronization, and unverified Desktop behavior are distinct evidence classes. Keep the approved native server-wide trust model and residual risks explicit. Do not claim provider-confirmed reasoning behavior or resolution of Story 0004's historical toast visibility limitation. Story 0005 remains suspended.

The accepted implementation scope remains increments B–E, including bounded session projection, read-only snapshot RPC, empty invalidation events, ComposerPill synchronization and lifecycle handling, and the narrowly scoped OpenCode 2.4.2 schema compatibility correction. Do not add functional scope, change classifier/routing policy, activate a permanent plugin, investigate TUI/Story 0005, add Desktop automation, bump versions, or publish a release.

## 25. Owner authorization — native TUI command-registration source investigation — 2026-12-04

The owner accepts the controlled comparison: the disposable minimal plugin and Reasoning Router both reached active state, but their TUI commands were unavailable in the command palette. No Reasoning Router-specific activation defect has been established. The owner now authorizes a focused **source-only** investigation of the native OpenCode TUI command-registration lifecycle against OpenCode `2.4.2` and `@opencode/plugin` SDK `2.4.0`. This newer bounded authorization supersedes the earlier prohibition on TUI investigation only for this work; it does not change Story 0009's status, authorize runtime qualification, or alter any previously recorded evidence.

Investigate package discovery and TUI export resolution, module loading, extension activation, initialization, command registration and ownership/lifetime, palette population/filtering/contextual visibility, disposal, combined server-and-TUI package loading versus TUI-only packages, and upstream examples/tests. Compare the existing minimal plugin and Reasoning Router TUI adapter with a known-working upstream native example, if available, and inspect DevLog Companion's adapter without changing its installation or treating it as runtime-qualified.

Maximum investigation timebox: 60 minutes. Source inspection is authorized immediately. Do not launch any runtime scenario unless a specific discriminating hypothesis and proposed smallest observable probe—including expected outcomes, effective prevention of external provider requests, isolation, and cleanup—are returned for owner approval first. No production code, dependency, packaging, test infrastructure, Desktop installation, daily TUI configuration, classifier/routing behavior, or DevLog Companion installation changes; no Story 0005 investigation, provider inference, commit, or push. Preserve all pre-existing work. The earlier exploratory `Ctrl+G` incident and its uncertainty remain documented in §20 and Story 0004.

### Source investigation outcome

OpenCode `v2.4.2` tag resolves to [`fc31a485317970bcf6be7b431a9830aaef875731`](https://github.com/anomalyco/opencode/tree/fc31a485317970bcf6be7b431a9830aaef875731); the installed project SDK is `@opencode/plugin` `2.4.0`, checked from local declarations. The host pins `@opentui/keymap` `0.9.9`, tag commit [`c93d6f5a57c6d206399d2506aa7e05153b88ffd5`](https://github.com/anomalyco/opentui/tree/c93d6f5a57c6d206399d2506aa7e05153b88ffd5). Context7 had no archived 2.4.2 docs; this finding is grounded in exact tagged host source and installed SDK declarations.

- `PluginProvider` loads a TUI module's default V2 `{ id, setup }` export and marks its row active after setup resolves. Active does not mean every keymap command is reachable or visible in the palette.
- The SDK layer registration is host-owned and reactive; it has no disposer return. The host validates the factory, creates an activation-owned Solid root, registers via the keymap provider, and disposes that root on plugin deactivation (or earlier if the creating component owner is disposed). Factories must be pure.
- The palette queries `Keymap.useCommands()` with `visibility: "reachable"`, then filters for named `palette: true` commands and fuzzy-matches title/category/search text. It does not query merely registered commands.
- Opening any dialog pushes keymap mode `modal`; a layer with no explicit mode is scoped to `base`. Reasoning Router's TUI adapter omits `mode`, explaining why its palette commands are unavailable while the palette is open. The upstream passing fixture explicitly uses `mode: "global"` and its test verifies palette discovery, invocation, and lifecycle across disable/enable.
- `bind: false` only suppresses keyboard binding; it does not disable palette registration. Neither route/session context nor a reactive subscription is required for palette listing; Reasoning Router checks for a session only inside the command callback.
- Combined-package loading is separate from TUI-only discovery: server inventory contributes a package to TUI discovery only when that server plugin is active and advertises `features.tui`; the TUI host independently resolves the `./tui` export. Explicitly configured TUI packages can load without an active server entry.

**Root cause:** source establishes a mode-scope mismatch in Reasoning Router: default `base` command layer versus the palette's `modal` mode. No production change or runtime correction test was made. This explains the Reasoning Router source implementation and is consistent with the observed empty palette; it does not by itself prove the CLI-only runner's plugin layer was installed in every repeated run.

**Qualification correction:** the minimal plugin's prior layer-factory marker was inside the factory. The host invokes that factory for initial untracked validation before the reactive registration path, and the SDK requires pure factories. Therefore the marker proves factory evaluation but not actual keymap registration. Previous “layer evaluated” evidence is narrowed accordingly; the previous visible palette outcomes themselves are unchanged.

DevLog Companion source was inspected read-only from local deploy snapshot commit `0526f34ea35b59567448b17fbad6743d64d1b321`. Its named `palette: true`, `bind: false` command also omits layer mode, so it shares the same source-level modal/base concern. This is not a claim about its installed copy or runtime behavior.

**Proposed runtime probe for owner approval (not run):** use the existing isolated runner and a side-effect-free temporary plugin, comparing only default/base versus global mode for one named palette command. Confirm the palette is open, search without Enter, and observe visibility. Expected: base absent, global present; both absent implicates registration/ownership or runner path; both present implies a different transient/path cause. Prevent external provider requests with proof-owned server and TUI processes in an OS network namespace allowing loopback only, no provider credentials, and fail closed if network isolation cannot be established. Use existing cleanup; no execution/action dispatch. Owner approval is required before running.

## 26. Owner authorization — isolated TUI command reachability probe — 2026-12-04

The owner accepts the source-level findings and explicitly authorizes the focused runtime comparison of default/base versus explicit global command reachability. This supersedes the prior runtime approval gate only for this probe; it does not approve any production correction.

The authorized probe reuses the existing runner with OpenCode `2.4.2` and SDK `2.4.0`. It loads two temporary otherwise-identical TUI fixtures through the same native discovery/activation path, differing only in layer mode; uses distinct command IDs/labels, `palette: true`, `bind: false`, and pure factories; verifies activation and actual palette-open state; searches without selection or invocation; and repeats twice. Registration evidence must come from the keymap's command view outside the factory, not factory invocation alone. Verify no session messages and no `session.execution.started` events.

Both server and TUI must be launched in a verified loopback-only network namespace. Exclude inherited provider credentials and provider configuration. Fail closed if isolation or exclusion cannot be established before launching a scenario. Retain the documented Ctrl+G incident and uncertainty.

Boundaries: no production changes, command invocation, provider inference, dependencies, new test infrastructure, daily configuration changes, Desktop investigation, DevLog Companion changes, Story 0005 work, commit, or push. Preserve every pre-existing worktree change. Timebox is at most 45 minutes; update Stories 0004 and 0009 with the actual results and stop for owner review.

### Runtime result — 2026-12-04

The isolated comparison used OpenCode `2.4.2`, installed SDK `@opencode/plugin`/`@opencode/client` `2.4.0`, Bun `1.4.5`, and tmux `3.4`. Two repetitions activated separate temporary fixtures through the same native `cli.json` TUI discovery and plugin-manager path. Each fixture was otherwise identical: one named command, `palette: true`, `bind: false`, pure layer factory; default mode (base) versus explicit `mode: "global"`. Each candidate was reported active.

The native palette was visibly open and searched by label in all four runs. Both base searches and both global searches displayed `No results found`. However, a live SDK keymap command-view sampler outside the factory showed the base ID in `base` mode but not `modal`, while the global ID appeared in both `base` and `modal` views, consistently in both repetitions. Therefore the source hypothesis is supported for keymap reachability, but this probe does **not** show global mode sufficient to make a command visible in the command palette. Do not treat `mode: "global"` as a runtime-qualified production fix.

Every valid run had zero session messages and zero `session.execution.started` events; no command was selected or invoked. Bubblewrap isolation evidence: distinct network namespace, loopback-only interface, no routes, successful local loopback bind, and external route connect rejected with `ENETUNREACH` (101). The environment was cleared, runner subprocesses used allow-listed variables and isolated HOME/XDG roots, and no provider credentials/configuration were inherited. All four runs cleaned up server process groups, tmux groups/sessions, and temporary roots. One earlier harness iteration used a mismatched fixture ID and stopped before activation; cleanup succeeded and the corrected four runs are the qualifying comparison.

No Reasoning Router production source or persistent runner code was changed. No Desktop or DevLog Companion runtime was used; Companion applicability remains a source-only concern, not a runtime finding. The proposed minimal code change (`mode: "global"` on the Reasoning Router keymap layer) remains unapproved and is not sufficient on this evidence. Stop for owner review before further investigation or implementation. Full run evidence, exact command, and cleanup record are in Story 0004.

## 27. Owner authorization — source investigation of command palette visibility — 2026-12-04

The owner accepts the prior runtime result: command reachability differs between base and global modes, but global mode alone did not resolve palette visibility. This authorization is for a bounded **source-only** investigation of the remaining gap against OpenCode `2.4.2`, exact commit `fc31a485317970bcf6be7b431a9830aaef875731`.

Start with `packages/tui/test/plugin-keymap.test.tsx` and `packages/tui/test/fixture/plugin/setup-keymap/tui.tsx`. Establish what they exercise versus mock/substitute; trace fixture setup, layer activation/reactivity, command view and palette registry paths, palette opening, search, assertions, metadata and contextual visibility. Compare actual registry queries, reachability options, additional filters, reactive invalidation/snapshot timing, normalization/matching, and how “No results found” is determined. Reconcile concrete differences with the completed global comparison fixture and isolated TUI runner.

Do not repeat the base/global probe, run any further runtime scenario without separate owner approval, change production source, add dependencies or test infrastructure, submit prompts, modify Desktop or DevLog Companion, investigate Story 0005, commit, or push. Preserve all existing work and qualification history. If source work yields a concrete discriminating hypothesis, propose the smallest next test, preferably reusing the exact upstream fixture/test and preserving the proven Bubblewrap loopback-only isolation and cleanup. Maximum timebox 45 minutes; stop for owner review.

### Source investigation outcome

The upstream `plugin-keymap.test.tsx` exercises the real OpenCode TUI app and palette under a test renderer and in-process fixture server. Its plugin is copied into a temporary directory, loaded via `config.plugins`, and setup completion is awaited before the palette search. The fixture's global palette command has a reactive title; the test searches and invokes it, then verifies removal on disable and restoration on re-enable. Separate cases cover component-layer disposal, reload cleanup, and setup errors. The test harness substitutes a test renderer, mockable fetch/local server, temporary global directories, and an empty prepared package directory. It does not duplicate the packaged TUI plus isolated remote-server CLI-only `cli.json` path used by the prior runtime comparison.

In the pinned host source, `Keymap.useCommands()` queries reachable entries and maps keymap namespace metadata to the OpenCode `palette` flag. `CommandPaletteDialog` reacts to that accessor, then excludes commands missing an ID or `palette: true` (and excludes itself). `DialogSelect` searches title, category, command ID, and description with its fuzzy filter and a `0.7` threshold. Its `No results found` state means the post-filter option groups are empty for a non-empty query; it does not identify which upstream stage excluded the candidate.

The prior sampler observed the global command in the modal keymap view, but did not capture `Keymap.useCommands()`'s mapped command or the derived palette options during the same run. Consequently, source now identifies the remaining boundary—engine view to TUI command mapping, reactive palette option construction, or query filtering—but does not determine which stage failed. The source-level base/modal mismatch remains insufficient to explain the global palette miss. The upstream test validates only its own app/config harness; the host-path difference is a coverage gap, not an established root cause.

No runtime scenario or code correction was made. For separate owner approval, the smallest discriminating probe is to record the exact `Keymap.useCommands()` entry fields and derived palette option/filter result in the existing isolated run, after opening the palette and before typing, with no selection/invocation. Missing/malformed accessor data would locate the issue before palette mapping; correct accessor data but absent options would locate it in conversion/reactivity/filtering; an option present before typing but absent after typing would isolate matching. Retain the proven loopback-only network isolation, cleared/allow-listed environment, no-provider-credential condition, zero-message checks, and cleanup. Stop for owner review.

### Owner decision — suspend TUI qualification investigation — 2026-12-04

The owner suspends further TUI qualification investigation. The evidence and proposed future probe above are preserved; no further source investigation or runtime probe is authorized by this decision. This note does not reopen or change any previously accepted Story status.

Recorded qualification status: native plugin discovery and activation succeeded; command registration/reachability was observed in the live keymap view; base-versus-global reachability was runtime-confirmed; command-palette visibility remains unresolved; and global mode alone is not a validated fix. TUI command execution and user feedback remain unqualified. The historical isolation evidence, zero-message/execution observations, cleanup record, and `Ctrl+G` incident and uncertainty remain in Story 0004 and are preserved.

The unresolved TUI palette issue does not block Desktop usage or packaging delivery. TUI investigation and qualification are suspended pending a new owner decision. No accepted Story status is changed.

### Owner authorization — packaging and documentation consolidation — 2026-12-04

The owner authorizes separating the existing work into two focused deliveries: (1) the previously validated Desktop GUI packaging correction, including only its required generated-bundle integration-runner change; and (2) a documentation-only delivery of the preserved TUI investigation findings and suspension record in Stories 0004 and 0009. The TUI investigation runner changes unrelated to packaging are to be preserved on a dedicated local investigation branch and excluded from both deliveries.

The owner approves validation against the repository lockfile, review of the installed artifact's five differing transitive lockfile versions, and the specified unit, typecheck, build, bundle syntax, package-content, isolated server-integration, and Git diff checks. No dependency upgrade or installed Desktop/configuration change is authorized or needed to resolve the provenance discrepancy. The packaging work is considered separately from suspended TUI qualification; no new functional Story work is authorized.

Both delivery branches may be committed, pushed, and opened as pull requests under this approval. Neither pull request may be merged before owner review. Previously accepted Story statuses remain unchanged.

## 28. Owner acceptance — final delivery consolidation — 2026-12-04

The owner confirms review and approves Desktop packaging PR #9 and the documentation-only PR #10 for merge. The owner accepts the documented five-package transitive lockfile difference as a reproducibility/provenance limitation: the installed Desktop source, package manifest, and generated bundle match the repository artifact, while its local dependency lock differs from the repository-lock validation reference. Do not reconcile this difference by changing or upgrading dependencies or modifying the installed Desktop package.

Merge the two approved PRs using the repository's merge-commit convention, then synchronize local `main`. Preserve `investigation/tui-suspended` and `story/0005-controlled-provider-qualification`. The TUI investigation remains suspended, its unresolved palette/execution/feedback limitations do not block Desktop packaging, and no accepted Story status is reopened or changed. This records delivery approval; it does not claim either PR has already merged.
