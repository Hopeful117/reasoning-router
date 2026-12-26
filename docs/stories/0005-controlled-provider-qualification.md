# Story 0005 — Controlled Provider Qualification

**Status:** SUSPENDED — RUNTIME QUALIFICATION BLOCKED. This file on `main` is the original Gate 1 proposal; the later record is on the unmerged branch `story/0005-controlled-provider-qualification` (`587101f`).
**Depends on:** Story 0003 — ACCEPTED WITH DOCUMENTED LIMITATIONS; Story 0004 — ACCEPTED WITH DOCUMENTED LIMITATIONS

## Objective

Determine whether the real OpenCode 2.4.2 request path serializes the reasoning-effort option produced by Reasoning Router as expected, using a deterministic local provider endpoint. The evidence must observe the outgoing request after the production adapter/provider serialization path, not infer serialization from a hook mutation or a synthetic adapter fixture.

This proposal does not claim that a provider accepts or honors the value, that reasoning behavior changes, or that quality, latency, or token usage improves.

## Proposed bounded scope

- Reuse `npm run test:integration:server`'s isolated OpenCode server lifecycle, exact runtime selection, disposable project and XDG roots, whitelisted credential-free environment, loopback binding, bounded timeouts, process-group cleanup, deterministic evidence, and repeated execution pattern.
- Prefer a provider fixture, mock transport, or local provider mechanism already supported by the pinned OpenCode runtime. If none can exercise the production request path without weakening guards or replacing production components, stop and return for owner review rather than implementing a synthetic substitute as equivalent evidence.
- Run a local deterministic HTTP endpoint that returns fixed, non-streaming success responses. The endpoint must not proxy to the network or invoke a model.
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

Capture only an allowlist needed to establish serialization, such as HTTP method, normalized local path, expected content type, provider/model identifiers, and the single reasoning-effort field (including whether it is absent). Parse the JSON body in memory and write only the allowlisted values to bounded evidence. Never persist or print authorization headers, cookies, API keys, full request/response bodies, prompts, messages, tool arguments, private paths, or unrelated provider options. The deterministic endpoint must return fixed response content that contains no user or private data.

## Production-equivalent versus synthetic evidence

- **Production-equivalent for this objective:** the installed/pinned real OpenCode runtime loads the actual Reasoning Router plugin and its actual production hook, then its actual provider implementation serializes and sends the request to the local deterministic endpoint. The captured outgoing request is the evidence.
- **Synthetic adapter evidence:** unit tests, SDK contract fixtures, direct calls into routing functions, or a mocked OpenCode adapter can validate policy and guard logic, but cannot establish the outgoing serialized request. Preserve such tests as complementary evidence only.
- Neither boundary establishes that an external provider accepts the value or changes model behavior. No external request is in scope.

## Proposed Gate 1 decisions for owner review

1. Approve or revise the exact OpenCode runtime, SDK, provider, and model version tuple that the qualification will treat as production-supported.
2. Approve the local endpoint/test-provider mechanism only if it is already supported by the pinned runtime and does not weaken production guards or change provider/model identity. Otherwise stop and present alternatives.
3. Approve the safe evidence allowlist and retention policy; default to ephemeral evidence removed during cleanup.
4. Approve the deterministic test inputs and expected MANUAL/AUTO/uncertain serialized outcomes.
5. Confirm that external provider acceptance and actual reasoning behavior remain outside this Story and require a separately approved method.

## Constraints and non-goals

- No real provider credentials, paid inference, network proxying, or external model requests.
- No weakening, bypassing, or test-only relaxation of production provider/model/version guards.
- No production behavior changes merely to make a test pass.
- No complete mock provider if pinned upstream mechanisms suffice; no custom provider framework, container, VM, or broad qualification framework.
- No prompt/request-body logging or persistent private evidence.
- No Story 0006 conversation/turn-awareness work, calibration claim, native UI qualification, permanent plugin installation, or changes to Story 0004 acceptance.
- No implementation until Gate 1 is explicitly approved and a separate implementation plan is approved.

## Risks and stop conditions

- OpenCode may not expose a supported local destination override while preserving the exact provider/model identity required by production guards. If so, the required production-equivalent boundary is not demonstrated; stop rather than bypassing the guard.
- A request observed at the local endpoint proves serialization by the tested runtime path only, not acceptance or semantic effect by any external provider.
- If safe field-level observation requires storing raw bodies or credentials, stop and revise the evidence design.
- If the pinned runtime sends unbounded, nondeterministic, or unexpected requests, fail closed, retain only sanitized diagnostics, and stop for owner review.

## Validation plan (proposal)

After Gate 1 and implementation-plan approval: run focused policy/guard tests, `npm test`, `npm run typecheck`, `npm run build`, the isolated provider qualification twice, `npm run test:integration:server`, relevant script syntax checks, and `git diff --check`. Report each evidence boundary separately. This proposal itself authorizes none of those provider scenarios.
