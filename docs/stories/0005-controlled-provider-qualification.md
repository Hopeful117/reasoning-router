# Story 0005 — Controlled Provider Qualification

**Status:** SUSPENDED — RUNTIME QUALIFICATION BLOCKED
**Depends on:** Story 0003 — ACCEPTED WITH DOCUMENTED LIMITATIONS; Story 0004 — ACCEPTED WITH DOCUMENTED LIMITATIONS

## Objective

Determine whether the real OpenCode 2.4.2 request path serializes the reasoning-effort option produced by Reasoning Router as expected, using a deterministic local provider endpoint. The evidence must observe the outgoing request after the production adapter/provider serialization path, not infer serialization from a hook mutation or a synthetic adapter fixture.

This proposal does not claim that a provider accepts or honors the value, that reasoning behavior changes, or that quality, latency, or token usage improves.

## Proposed bounded scope

- Reuse `npm run test:integration:server`'s isolated OpenCode server lifecycle, exact runtime selection, disposable project and XDG roots, whitelisted credential-free environment, loopback binding, bounded timeouts, process-group cleanup, deterministic evidence, and repeated execution pattern.
- Prefer a provider fixture, mock transport, or local provider mechanism already supported by the pinned OpenCode runtime. If none can exercise the production request path without weakening guards or replacing production components, stop and return for owner review rather than implementing a synthetic substitute as equivalent evidence.
- Run a local deterministic loopback endpoint that returns a fixed success response using the actual transport and framing selected by the pinned runtime (HTTP SSE or WebSocket, subject to the Gate 2 feasibility check). It must not proxy to the network or invoke a model.
- Execute the entire proof-owned endpoint and OpenCode runtime inside a verifiably isolated network namespace that permits loopback but has no external interfaces/routes. If a lightweight unprivileged mechanism cannot be established and verified, stop before provider execution; do not substitute credential-free environment or baseURL redirection as network isolation.
- Observe the request emitted by the real OpenCode provider implementation after production request construction/serialization. This is the qualification boundary; tests that call `routeRequest`, a policy function, or a mocked adapter in isolation remain synthetic adapter evidence and cannot satisfy this objective.
- Keep the test server and OpenCode process isolated to loopback and proof-owned temporary state. Run the same deterministic scenario at least twice without owner interaction.

## Proposed scenarios and assertions

1. **Exact route and version guard:** exercise the real production guard with provider ID `openai`, model ID `gpt-6-luna`, and the exact supported OpenCode runtime/SDK versions declared by the implementation. The local endpoint may replace only the transport destination through an established test/provider configuration mechanism; it must not change the provider/model identity observed by the production guard. Assert requests outside the exact production provider/model/version tuple do not receive a Reasoning Router override. Do not broaden or weaken production allowlists to make the fixture pass.
2. **MANUAL preservation:** start in MANUAL and send an eligible request through the actual runtime. Capture the safe serialized reasoning field and relevant model identity; verify MANUAL leaves reasoning configuration unchanged, including when the field is absent. Compare the final serialized field to the expected native/provider configuration, not solely to an in-memory hook object.
3. **AUTO modification:** switch the test session to AUTO using the native command API, send a deterministic eligible request through the runtime, and verify the real outgoing serialized request contains the expected mapped effort for the exact route and runtime.
4. **Uncertain classification preservation:** in AUTO, use a deterministic ambiguous/uncertain case and verify the outgoing reasoning setting is preserved rather than overwritten. Keep test inputs synthetic, fixed, and local; do not record raw request content in evidence.
5. **Mode commands do not infer:** invoke AUTO and MANUAL commands and verify they produce no provider request, no persisted prompt message, and no `session.execution.started` event. Provider requests attributable to the subsequent explicit qualification scenarios must be distinguished from command-only intervals.
6. **Reproducibility and cleanup:** run the identical scenario twice with bounded request/startup deadlines. Emit per-run PASS/FAIL/NOT EVALUATED assertions, record safe evidence only, terminate proof-owned processes, and verify removal of temporary roots.

## Safe request evidence

Capture only an allowlist needed to establish serialization, such as selected transport, method when applicable, normalized local path, expected content type, provider/model identifiers, and the single reasoning-effort field (including whether it is absent). Parse the JSON body in memory and write only the allowlisted values to bounded evidence. Never persist or print authorization headers, cookies, API keys, full request/response bodies, prompts, messages, tool arguments, private paths, or unrelated provider options. The deterministic endpoint must return fixed response content that contains no user or private data.

## Production-equivalent versus synthetic evidence

- **Production-equivalent for this objective:** the installed/pinned real OpenCode runtime loads the actual Reasoning Router plugin and its actual production hook, then its actual provider implementation serializes and sends the request to the local deterministic endpoint. The captured outgoing request is the evidence.
- **Synthetic adapter evidence:** unit tests, SDK contract fixtures, direct calls into routing functions, or a mocked OpenCode adapter can validate policy and guard logic, but cannot establish the outgoing serialized request. Preserve such tests as complementary evidence only.
- Neither boundary establishes that an external provider accepts the value or changes model behavior. No external request is in scope.

## Gate 1 decisions

1. Approve or revise the exact OpenCode runtime, SDK, provider, and model version tuple that the qualification will treat as production-supported.
2. Approve the local endpoint/test-provider mechanism only if it is already supported by the pinned runtime and does not weaken production guards or change provider/model identity. Otherwise stop and present alternatives.
3. Approve the safe evidence allowlist and retention policy; default to ephemeral evidence removed during cleanup.
4. Approve the deterministic test inputs and expected MANUAL/AUTO/uncertain serialized outcomes.
5. Confirm that external provider acceptance and actual reasoning behavior remain outside this Story and require a separately approved method.

## Gate 1 owner approval

Gate 1 is approved for OpenCode `2.4.2`, Plugin SDK `2.4.0`, Client SDK `2.4.0`, and the exact route `openai / gpt-6-luna`, grounded in host source commit `fc31a485317970bcf6be7b431a9830aaef875731`. The owner conditionally approved Gate 2 and authorized implementation plus isolated runtime qualification subject to the refinements and Increment A exit condition recorded below. Use the real production provider/request path and redirect only the transport destination through the supported provider-level `baseURL` setting; provider/model identity, native capabilities and variants, production guards, and serialization must remain production-equivalent. If a genuine production defect is found, document reproducible evidence and request separate approval for a focused correction; do not silently change production behavior.

External provider acceptance, actual reasoning behavior, quality, latency, and token savings are explicitly outside scope. Safe evidence is ephemeral and allowlisted; no credentials, raw bodies, prompts, messages, or unrelated options may be retained.

## Gate 2 source investigation

**Evidence boundary:** static inspection of this repository, installed SDK declarations, and the pinned OpenCode source tree at `/tmp/opencode/story0004-desktop-proof/source`, identified by the repository's approved commit reference above. DevLog history synchronization resolved `main` to merge `28847ff8ee73e3ab1b6d9f3604893c13c7e43480` and imported two commits; the Story Agent and direct engineering-context lookup both returned `ENTITY_NOT_FOUND` for `reasoning-router`. No conclusions below rely on DevLog context. No provider scenario had been run at the time of the source investigation; the subsequent Increment A result is recorded below.

### Findings

- **Supported destination override exists:** the OpenAI provider accepts `baseURL` in provider settings; its provider configuration applies that URL to both OpenAI Responses and Chat routes. The host's `session.model.request` hook can also change the route endpoint, but the qualification should prefer an isolated provider configuration over changing production plugin behavior. A provider-level `baseURL` override changes the destination, not the configured provider/model IDs. The exact-route production guard can therefore continue to see `openai / gpt-6-luna`; the isolated configuration must be inspected to ensure the catalog entry, capabilities, and variants are not replaced.
- **Request-option precedence is downstream of the hook:** primary request preparation starts hook options with `maxTokens`; after hooks, generation keys are separated from provider options and passed into `ai.request`. Model/variant settings are resolved separately. OpenAI Responses resolves provider options and serializes `reasoningEffort` as `reasoning.effort`; it omits the `reasoning` object when neither effort nor summary is present. Therefore a hook-boundary absence is not a reliable MANUAL baseline. The implementation plan must select a known native variant and assert its effective serialized baseline, then compare MANUAL, AUTO, and uncertain outcomes at the endpoint.
- **Transport selection:** OpenAI Responses lowers requests with `stream: true` and declares channel/WebSocket support. The pinned OpenAI provider plugin resolves `provider.settings.transport` and defaults it to `"websocket"`; the primary request path enables the session channel only when the resolved model transport is `"websocket"`. An isolated provider setting `transport: "http"` therefore selects native HTTP SSE execution without replacing the OpenAI provider, model identity, or serializer. The qualification will use that setting with the supported provider-level `baseURL`; it will not implement WebSocket unless runtime evidence contradicts this source-backed selection.
- **OpenAI serialization form:** the pinned Responses lowering emits `reasoning: { effort: <value>, summary?: ... }`, not a top-level `reasoning_effort` field. The qualification must capture this exact field and distinguish an absent `reasoning` object from an object with an absent `effort`.
- **Synthetic upstream fixtures are complementary only:** provider tests use injected request/transport fixtures and fixed Responses stream events, which help establish the minimum valid response framing. They do not prove that the installed OpenCode runtime, loaded Reasoning Router plugin, and production provider path sent the observed request.
- **Repository proof reuse is bounded:** `scripts/story0004-server-proof.mjs` already demonstrates exact runtime selection, disposable HOME/XDG/project roots, credential-free environment, loopback server startup, bounded deadlines, and process-group cleanup. Reuse only the applicable isolation/lifecycle patterns; do not expand that Story 0004 script or build a general qualification framework as part of this plan.

### Proposed implementation lifecycle

1. Verify the exact runtime and SDK versions at the start of each run; fail closed on mismatch. Use a fresh proof-owned temp root and project for each repeat, isolated HOME/XDG roots, a minimal environment allowlist with no provider credentials, and a fixed dummy API key only if the host requires one.
2. Configure only the exact `openai / gpt-6-luna` route's local base URL using the pinned runtime's supported provider configuration. Preserve the original model catalog/capabilities/variants and the exact provider/model identifiers checked by production guards. Do not register a custom provider or change production code to force transport behavior.
3. Start a proof-owned deterministic endpoint on loopback before the isolated OpenCode server. Bound both startup and request deadlines; reject unexpected paths, methods, content types, authorization shape, excess request count, and requests from non-loopback clients. Return only a fixed protocol-valid response and never proxy or call a model.
4. Start the actual pinned OpenCode server with the real production plugin source loaded by native project-local discovery. Use supported Client SDK APIs to create a disposable session, choose a known model variant/baseline, change mode through the native command API, and send only the fixed qualification prompts.
5. Observe the outgoing provider request at the local endpoint after provider lowering/serialization. Parse in memory; persist only bounded allowlisted evidence. Separate mode-command-only intervals from explicit prompt requests. Assert the endpoint actually received the request on the transport selected by production routing.
6. Run the identical scenario matrix twice in fresh roots without owner interaction. Emit per-assertion PASS/FAIL/NOT EVALUATED; terminate only proof-owned process groups, close the endpoint, and verify all temporary roots are removed even after failures.
7. Run focused policy/guard tests and repository validation only after Gate 2 approval. Report source inspection, synthetic tests, and endpoint-observed runtime evidence as distinct boundaries.

### Scenario and assertion matrix

| Scenario | Setup/input | Endpoint assertion |
|---|---|---|
| Exact supported route | Exact host/SDK versions, `openai / gpt-6-luna`, known native baseline variant | Provider/model IDs and expected Responses path/body are present; expected reasoning shape is observed. |
| Route/version guard | Unsupported provider, model, or host version in a separate isolated guard test/run | No Reasoning Router override; do not send a request unless needed to establish unchanged native behavior. No allowlist relaxation. |
| MANUAL, effort present | Native variant establishes a known effort before explicit request | Serialized effort equals that native baseline; MANUAL makes no mutation. |
| MANUAL, effort absent | Configuration with no native effort, if supported without altering capabilities | Serialized `reasoning`/`effort` absence is preserved; document if runtime defaults make this state unrepresentable. |
| AUTO, eligible | Deterministic eligible single identified text-only user request | Captured `reasoning.effort` equals the approved class-to-effort mapping for the exact route. |
| AUTO, uncertain | Fixed ambiguous/uncertain request | Native serialized baseline remains unchanged; test both present and absent baseline where supported. |
| Commands do not infer | Invoke AUTO/MANUAL command, inspect only the bounded command interval, then issue a separate explicit request | No endpoint request, persisted prompt, or `session.execution.started` attributable to command-only intervals. |
| Repeat and cleanup | Run all applicable cases twice with new roots | Same assertions/outcomes; safe evidence only; all proof-owned processes and temp roots are gone. |

Do not interpret an unrepresentable absent-effort case as a pass; mark it NOT EVALUATED and return to the owner if it is required for the approved acceptance boundary.

### Minimum endpoint contract

- Bind only to loopback and accept only the exact route/method selected by OpenCode 2.4.2.
- Support HTTP SSE selected by isolated native `transport: "http"` configuration, with the smallest valid deterministic event sequence.
- Validate request framing and JSON without retaining the full body. Extract only the configured model ID and `reasoning.effort` presence/value plus safe method/path/content-type metadata.
- Return a fixed successful completion with no tools, no reasoning content, no external calls, and no user-derived data. Bound response size and duration.
- Fail closed on unexpected routes, transports, request count, model IDs, malformed JSON, credential-shaped material beyond the expected dummy auth, or oversized input. Diagnostics must be sanitized.
- The pinned host source supports HTTP selection through provider settings. Verify that the resolved request actually uses HTTP SSE; if runtime evidence contradicts this and requires WebSocket, stop and return to the owner before expanding the endpoint implementation.

### Isolation, files, effort, and risks

- **Isolation:** follow the proven Story 0004 runner pattern for runtime pinning, temporary project and XDG roots, credential-free env, loopback binding, timeouts, and cleanup. The provider endpoint, evidence file, and OpenCode process must share only the fresh proof-owned root; use restrictive directory/file permissions and remove evidence on completion.
- **Expected files if approved:** likely one new focused runner under `scripts/` and one package script entry in `package.json`, plus narrowly scoped tests only if required by an identified behavior change. Do not modify the production hook, routing policy, provider/model capability table, or Story 0004 runner absent a demonstrated necessity and renewed owner approval.
- **Effort estimate:** medium, approximately 1–2 engineering days after transport feasibility is established; add time if a bounded WebSocket fixture is required. This estimate excludes host builds, runtime installation, provider credentials/inference, and UI work.
- **Primary risks:** production route selects WebSocket rather than ordinary HTTP; provider config resolution accidentally changes model capabilities or variants; native model/variant defaults confound the MANUAL baseline; command and prompt intervals are not attributable; stream response framing causes retries or extra requests; endpoint evidence leaks sensitive body data; SDK/runtime mismatch.
- **Stop conditions:** no supported endpoint redirection that preserves identity and production guards; inability to establish an actual serialized baseline; transport cannot be implemented safely within bounded scope; extra/unexpected network traffic; unsafe evidence requirements; or any need to change production behavior. Stop without implementing a synthetic substitute.

### Gate 2 decision and approved implementation scope

**Owner decision: CONDITIONALLY APPROVED.** The owner authorized implementation and isolated runtime qualification subject to the refinements below. This approval applies only to this refined scope and does not authorize provider credentials, external inference, runtime installation, Desktop/TUI work, permanent plugin activation, production guard relaxation, unrelated production behavior changes, or Story 0006.

#### Increment A execution result — 2026-11-30

**Result: FAIL / BLOCKED at exact-route preflight; Increment B was not started.** The focused runner `scripts/story0005-provider-proof.mjs` was invoked with `npm run test:integration:provider`. Both fresh Increment A runs verified OpenCode `2.4.2`, Plugin SDK `2.4.0`, and Client SDK `2.4.0`, then failed because the isolated runtime's native model list did not expose exact `openai / gpt-6-luna`. The pinned source catalog does contain that exact route; why the isolated runtime model API does not expose it is UNKNOWN. This is an unresolved source/runtime discrepancy, not evidence that the production guard or provider route failed. The runner stopped before creating a qualification session or submitting a provider prompt. Each run recorded zero requests at the local provider endpoint. Consequently no provider serialization, transport selection at runtime, MANUAL baseline, AUTO mapping, command-only interval, or endpoint completion was evaluated.

An earlier launcher invocation failed before entering the network namespace because the runner initially read the `/proc` namespace link as a regular file. That harness defect was corrected by using `readlinkSync` and reading the host namespace before creating the disposable root; the empty root left by that first invocation was removed. No OpenCode process or provider scenario ran in that invocation.

The Bubblewrap `--unshare-net` preflight passed in both runs: the runtime namespace differed from the host namespace, its network view exposed only loopback, it had no IPv4 route or IPv6 default route, and the runner's local loopback check succeeded. This establishes the configured namespace boundary for these runs; it is not evidence of a provider request, and no external destination was contacted. The runner removed both fresh scenario roots and the parent removed the sandbox root.

**Stop condition applied:** do not broaden environment setup or proceed to Increment B. Owner review is required to decide whether to investigate why this exact route is absent from the isolated runtime model list or revise the approved qualification precondition. No provider-observed result is claimed.

#### Owner authorization — runtime model catalog investigation

The owner accepts the Increment A blocker, keeps Story 0005 open, and authorizes a focused investigation of why the pinned source catalog contains `openai / gpt-6-luna` while the isolated OpenCode 2.4.2 model-list API did not expose it. Do not change the exact target model or revise the production qualification precondition.

Authorization is limited to tracing pinned-source catalog construction, cache use, provider registration/authentication/configuration and filtering, offline startup, and the model-list API; inspecting and correcting the runner's model-list preflight only if evidence establishes a defect; and bounded catalog-only runtime diagnostics inside the existing Bubblewrap network namespace. Diagnostics may record only safe provider/model availability, exact target presence before/after filtering where supported, native capabilities/variants, and whether supported `baseURL` configuration changes catalog resolution. Do not submit prompts, inspect or copy owner credentials/authentication files, expose private cache contents, or record complete provider configuration.

A qualification-only correction is permitted only when the cause is established and an existing supported runtime mechanism suffices. A fixed synthetic API key or supported offline catalog source may be used if necessary, but no model definition or capabilities/variants may be fabricated. Preserve provider/model identity, native capabilities and variants, actual production provider code, Reasoning Router guards, and the existing external network boundary. No production behavior, upstream code, runtime installation, or isolation mechanism may be changed.

If the target route cannot be exposed through a supported proportionate mechanism, stop for owner review. Resume the existing Increment A automatically only after the catalog blocker is resolved and its original preconditions can be verified. Proceed to Increment B only if every Increment A exit condition passes. Serialization, runtime transport selection, and MANUAL/AUTO provider behavior remain **NOT EVALUATED** until then. All other Gate 2 boundaries remain unchanged.

#### Runtime catalog investigation — 2026-11-30

**Confirmed qualification-runner defect:** `writeProjectConfig()` originally emitted the provider override under singular `provider`. In the pinned source revision `fc31a485317970bcf6be7b431a9830aaef875731`, the canonical config schema exposes `providers` (plural), at `packages/schema/src/config.ts:119`; provider definitions are read from `entry.info.providers` by `packages/core/src/config/plugin/provider.ts:47-63`. The project config was therefore not applying the fixed dummy key, loopback `baseURL`, or `transport: "http"` as intended. The runner now writes `providers.openai` and its catalog-only mode confirms through the supported config API that the project provider entry is visible. This is a qualification-only configuration correction; production code and the exact target are unchanged.

**Source catalog and resolution trace:** `packages/core/src/models-dev/snapshot.txt` in the pinned source contains `openai.models["gpt-6-luna"]` with chat type, reasoning support, efforts `none/low/medium/high/xhigh/max`, and APIs including `responses`. `packages/core/src/models-dev.ts:688-705` imports and memoizes the bundled snapshot; `:824-840` resolves from file, persistent catalog cache, then bundled snapshot before considering fetch. Thus a cold offline startup is designed to use the embedded snapshot. `packages/core/src/plugin/models-dev.ts:43-45, 69-75` loads and registers those catalog provider/model definitions; `:96-115` filters deprecated providers/models and certain non-text/Bedrock entries, not OpenAI. `packages/core/src/config/plugin/provider.ts:75-82` says a configured provider `baseURL` replaces per-model catalog endpoints; it does not remove catalog models. `packages/core/src/provider.ts:473-485` determines provider availability: explicit `activation: "enabled"` is available without requiring an integration connection; auto-activated providers depend on connection presence. `packages/core/src/model.ts:299-305` exposes enabled models. The public `model.list` handler at `packages/server/src/handlers/model.ts:7-15` returns `Model.available(types)`, not the pre-filter catalog; the public provider-list handler returns `Provider.available()` (`packages/server/src/handlers/provider.ts:8-16`). No supported public endpoint exposes an unfiltered catalog.

**Bounded catalog-only runtime evidence:** the existing Bubblewrap runner was reused with `--catalog-only`; it verified the isolated namespace, loopback, and exact runtime/SDK versions, and submitted zero prompts. With no provider config, `provider.list` did not expose OpenAI and `model.list` did not expose the target (expected for this comparison). With the corrected `providers.openai` project config, `config.get` confirmed the provider entry was loaded, but `provider.list` still did not expose OpenAI and `model.list` still did not expose `gpt-6-luna`. The safe `baseURL` override therefore did not make the model available. The snapshot’s source-side native capability/effort metadata is confirmed, but runtime capabilities and variants are **NOT EVALUATED** because no model was returned. No private cache, credentials, or full provider configuration were inspected or emitted.

**Conclusion / remaining blocker:** the original exact-route preflight was using the correct model API (`client.model.list`, whose result is in `.data`) and correctly checked provider/model identity; the source-confirmed config-key error explains why the original provider override was ignored. After correcting that key, the isolated runtime still does not expose the configured provider/model. The pinned source says an explicitly configured provider should be available independently of account authentication, but the runtime did not show it. Whether this is an authentication-state issue, an embedded-catalog/runtime revision difference, provider initialization/filtering divergence, or another runtime-specific cause is **UNKNOWN**. The supported API cannot distinguish registration from availability or expose pre-filter models. Do not proceed to Increment A: its catalog precondition remains unmet, so serialization, transport selection, MANUAL/AUTO behavior, and Increment B remain **NOT EVALUATED**. Stop for owner review rather than adding setup, fetching a catalog, or broadening the runner.

**Validation after the qualification-only correction:** `npm test` passed (36/36); `npm run typecheck` passed; `npm run build` passed; runner `node --check` and `git diff --check` passed. `npm run test:integration:server` was attempted but failed because native plugin listing timed out after 8 seconds; its report confirms its final server process group stopped and runtime root was removed. No provider qualification was run after the correction because the catalog-only diagnostic still failed the exact-route precondition. Catalog-only diagnostic cleanup passed for both scenario roots and the outer sandbox root; Bubblewrap isolation/loopback checks and exact runtime/SDK version checks passed. No external destination or provider request was made.

#### Owner suspension decision and preservation authorization — 2026-11-30

The owner acknowledges the unresolved isolated runtime model-catalog discrepancy and suspends further catalog investigation. Story 0005 remains open, is not accepted as completed or passed, and its canonical status is **SUSPENDED — RUNTIME QUALIFICATION BLOCKED**.

Preserved evidence boundaries:

- Exact OpenCode runtime and SDK version verification: **PASS**.
- Bubblewrap network isolation and local loopback connectivity: **PASS**.
- Provider config-key defect (`provider` versus supported `providers`): **IDENTIFIED AND CORRECTED** in the qualification runner.
- Exact target model availability after the correction: **BLOCKED**.
- Remaining runtime catalog discrepancy: **UNKNOWN**.
- Runtime model capabilities and variants: **NOT EVALUATED**.
- Provider transport selection and serialized reasoning effort: **NOT EVALUATED**.
- MANUAL/AUTO provider behavior: **NOT EVALUATED**.
- Increment B: **NOT STARTED**.
- External provider requests: **ZERO OBSERVED**.
- Unit tests, typecheck, and build: **PASS**.
- Latest server regression: **FAIL**, native plugin listing timed out after 8 seconds; cleanup was reported successful.

The owner authorizes preservation of the existing Story 0005 work, verification of the unchanged-`main` server baseline, and preparation of Story 0006 Gate 1 only. The owner explicitly authorizes committing this suspended Story 0005 work on `story/0005-controlled-provider-qualification` with a suspension-oriented message and pushing that branch for preservation. Do not merge it or open a pull request. Do not investigate the provider catalog further, alter the production qualification precondition, or convert blocked/unevaluated results into passes.

**Unchanged-main server baseline:** on detached `main` at `28847ff8ee73e3ab1b6d9f3604893c13c7e43480`, `npm run test:integration:server` **PASSED** with its two internal repetitions. Both runs verified OpenCode `2.4.2`, all server assertions, and cleanup. The suspended branch had one prior failed invocation at native plugin listing timeout (8 seconds). This establishes a discrepancy between the branch observation and the unchanged-main result, not that Story 0005 caused a regression; the failure may be intermittent. Main was not modified, and the Story 0005 work remains isolated.

Story 0006 authorization is limited to a proposal-only Gate 1 document at `docs/stories/0006-conversation-and-turn-awareness.md`. No Story 0006 implementation, commit, or push is authorized before owner review. The proposal must be grounded in the current production implementation and pinned OpenCode SDK/source contracts, preserve the existing classifier, exact-route guards, and AUTO/MANUAL semantics unless separately justified for approval, and avoid assuming a stable turn identifier exists.

DevLog Story Agent applicability check for project slug `reasoning-router` returned terminal `ENTITY_NOT_FOUND` (Project not found). This limitation contributes no project-memory evidence; the canonical repository Story and current source remain the available authorities.

#### Increment A — minimal transport and serialization proof

Before implementing the complete matrix, establish the smallest executable production-equivalent exchange. Use the isolated OpenAI provider settings `baseURL: <loopback endpoint>` and `transport: "http"` to select native HTTP SSE. Verify the resolved model still has exact provider/model identity and native capabilities/variants, and that production guard and serializer remain unchanged. Reuse the smallest applicable pinned upstream HTTP SSE response fixture. Do not implement WebSocket unless runtime evidence contradicts this source-backed selection; do not implement both transports or build a general-purpose provider.

Use Bubblewrap's unprivileged `--unshare-net` network namespace for the endpoint and proof-owned OpenCode process. The runner must verify its namespace identity differs from the host namespace, inspect network-visible interfaces and IPv4/IPv6 routes, and prove local loopback connectivity before starting OpenCode. In this environment the namespace exposes only `lo`, no IPv4 route, and a successful local Node loopback exchange; host-mounted `/sys/class/net` is not authoritative and must not be used for that check. A credential-free environment or local `baseURL` alone is insufficient. Do not introduce containers, VMs, privileged system changes, upstream modifications, or environment engineering. Stop for owner review if the runner cannot verify these conditions.

Increment A uses the actual isolated OpenCode runtime and production plugin. Start the deterministic local endpoint, then the isolated server; verify exact `openai / gpt-6-luna` identity and unmodified native variants. Create a fresh MANUAL session with a known native reasoning variant and submit a deterministic eligible prompt. Capture the serialized effort at the endpoint. Create an equivalent fresh AUTO session with the same variant, enable AUTO through the native command API, and submit the identical prompt. Choose a classification whose mapped effort differs from the native baseline. Verify the expected MANUAL/AUTO difference, successful deterministic completion, bounded request attribution, network isolation, and cleanup. Do not infer serialization from hook mutation.

Proceed to Increment B automatically only if the actual production transport is established, the endpoint receives the real serialized request, MANUAL preserves the native baseline, AUTO produces the expected different serialized effort, attribution is reliable, external network protection is established, and cleanup succeeds. Otherwise stop and report the exact blocker; do not expand into environment engineering.

#### Increment B — complete qualification matrix

After Increment A passes, test the six AUTO mappings using deterministic synthetic prompts grounded in existing classifier tests, verify each classification before its runtime scenario, and use fresh sessions where current production eligibility requires them. Choose native baseline variants that differ from mapped outcomes wherever supported.

| Classification | Expected serialized `reasoning.effort` |
|---|---|
| TRIVIAL | `none` |
| SIMPLE | `low` |
| STANDARD | `medium` |
| COMPLEX | `high` |
| ADVANCED | `xhigh` |
| EXPERT | `max` |

Explicitly distinguish an absent `reasoning` object, a `reasoning` object with absent `effort`, and an explicit `effort: "none"`. Verify MANUAL with effort present and absent (if representable); AUTO uncertain classification with effort present and absent (if representable); and unsupported provider/model preservation. Unsupported runtime-version guard remains supported by existing synthetic tests unless a compatible runtime is already available; do not install another runtime. Mark unsupported or unrepresentable scenarios NOT EVALUATED with reasons. Synthetic guard evidence is not provider-observed evidence.

For command-only AUTO and MANUAL intervals, verify zero provider requests, zero persisted prompt messages, and zero attributable `session.execution.started` events. Run scenarios sequentially with isolated session state and bounded observation windows. Distinguish primary requests from auxiliary requests, retries, and unrelated runtime traffic; unattributed requests cannot pass an assertion, and unexpected requests fail closed.

#### Qualification runner, evidence, and validation

Create a focused repository-owned runner exposed as `npm run test:integration:provider`, reusing applicable lifecycle/isolation patterns from Story 0004 without refactoring its runner or adding a shared framework. Prefer Node built-ins and existing dependencies. If a new development dependency appears necessary, stop and request owner approval before installation.

The runner must verify runtime/SDK versions; use fresh disposable roots; load the actual production plugin; require no owner interaction; prevent and verify external network traffic; bound startup, request, and completion deadlines; produce individually attributable PASS, FAIL, and NOT EVALUATED results; exit nonzero on required failure; and verify cleanup on success and failure. Run the complete qualification twice.

Evidence may contain only scenario ID, transport, safe normalized endpoint path, HTTP method/content type where applicable, expected model identity, reasoning-object and effort presence/value, bounded request counts, and assertion results. Never persist or print raw request/response bodies, prompts, messages, authorization headers, credentials, tool arguments, or private session identifiers. Use synthetic authentication only if required. Evidence remains bounded and ephemeral.

After implementation run `npm test`, `npm run typecheck`, `npm run build`, `npm run test:integration:server`, `npm run test:integration:provider` twice, relevant script syntax checks, and `git diff --check`. Update this Story and `CONTRIBUTING.md` with actual results, reproduction instructions, prerequisites, and evidence limitations. The expected implementation is one focused runner and package script, with narrowly scoped tests only if needed; do not modify production hook, policy, capability table, or Story 0004 runner without demonstrated necessity and renewed approval. Estimated effort remains 1–2 engineering days after transport feasibility, with additional bounded effort if WebSocket is unavoidable.

#### Refined risks and stop conditions

Principal risks are runtime-selected WebSocket transport; provider configuration altering native model capabilities/variants; variant defaults confounding the MANUAL baseline; unattributable command/prompt intervals; retries or auxiliary requests; endpoint evidence leakage; SDK/runtime mismatch; or ineffective external network isolation. Stop for owner review if transport cannot be exercised without changing the production path, external egress cannot be effectively and proportionately prevented, endpoint attribution is unreliable, safe evidence cannot be maintained, cleanup fails, or a production defect requires a behavior change. Do not silently correct a defect or proceed with incomplete Increment A.

## Constraints and non-goals

- No real provider credentials, paid inference, network proxying, or external model requests.
- No weakening, bypassing, or test-only relaxation of production provider/model/version guards.
- No production behavior changes merely to make a test pass.
- No complete mock provider if pinned upstream mechanisms suffice; no custom provider framework, container, VM, or broad qualification framework.
- No prompt/request-body logging or persistent private evidence.
- No Story 0006 conversation/turn-awareness work, calibration claim, native UI qualification, permanent plugin installation, or changes to Story 0004 acceptance.
- Implementation is authorized only within the conditionally approved Gate 2 scope above and remains subject to the Increment A exit condition. Increment A is currently blocked as recorded above; Increment B must not begin until the blocker is resolved under owner direction.

## Risks and stop conditions

- OpenCode may not expose a supported local destination override while preserving the exact provider/model identity required by production guards. If so, the required production-equivalent boundary is not demonstrated; stop rather than bypassing the guard.
- A request observed at the local endpoint proves serialization by the tested runtime path only, not acceptance or semantic effect by any external provider.
- If safe field-level observation requires storing raw bodies or credentials, stop and revise the evidence design.
- If the pinned runtime sends unbounded, nondeterministic, or unexpected requests, fail closed, retain only sanitized diagnostics, and stop for owner review.

## Validation plan (proposal)

After Gate 1 and Gate 2 approval, and only after Increment A passes: run focused policy/guard tests, `npm test`, `npm run typecheck`, `npm run build`, the complete isolated provider qualification twice, `npm run test:integration:server`, relevant script syntax checks, and `git diff --check`. Report each evidence boundary separately. The Increment A preflight currently fails before provider execution; do not claim complete qualification.
