# Story 0034 — Native semantic runtime feasibility

**Status:** CLOSED (2026-12-10) as a completed feasibility investigation with verdict **CONDITIONAL GO** for a Claude Desktop prototype using `$.model.complete` only (Section 17). All documented limitations are preserved. Embedded WASM inference deferred; `$.model.classify` retained as an alternative without further investigation; optional local runtime preserved as a secondary option (O-E); OpenCode native inference qualification deferred (O-F). Gate 2 for the prototype is recorded in [Story 0035](0035-semantic-assessment-prototype.md). No provider inference, cache, quota, cancellation or semantic-quality evidence exists.
**Origin:** Story 0033 decision D4 (native semantic runtime feasibility), after Story 0033 was closed as a completed feasibility investigation (Story 0033, Section 17).
**Reference revision:** `origin/main` `226f2bb` (PR #68).
**Related:** [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md) (Sections 3, 4, 5), [ADR 0001](../decisions/0001-claude-desktop-second-platform.md), [Story 0013](0013-claude-desktop-native-adapter-foundation.md), [Story 0014](0014-anthropic-model-effort-routing.md), [Story 0023](0023-routing-observability.md), [Story 0031](0031-dynamic-routing-feasibility.md), [Story 0032](0032-subagent-routing-feasibility.md), [Story 0033](0033-hybrid-semantic-assessment-feasibility.md).

## 1. Objective

Determine whether an **optional** semantic assessment component can be integrated into Reasoning Router without excessive operational complexity, mandatory infrastructure, or unacceptable privacy and resource costs. Claude Desktop remains the current priority. OpenCode is a first-class platform and is included in the capability inventory.

Reasoning Router must remain fully functional without the component.

## 2. Verified repository state

- `origin/main` is `226f2bb` (PR #68). The worktree was detached at it. No commit or push was made.
- Story numbering: 0034 is free. Stories 0031–0033 are on `main`.
- `@opencode/plugin` `2.4.0` is installed in `node_modules` (declarations inspected, not modified).
- No semantic component exists in `src/`.

## 3. Evidence grades

Each finding carries one of four grades:

- **D** — documented support (SDK declarations, the bundled runtime's own help or error strings).
- **S** — source evidence (declarations, validator messages, or strings in the installed runtime).
- **O** — locally observed behaviour in a minimal probe.
- **U** — unknown or not established.

## 4. Claude Desktop native capability inventory

Runtime inspected: Claude Code `2.1.335` (`$CLAUDE_CODE_EXECPATH`, ELF bundle with embedded JavaScript), and the repository's mod declarations (`packaging/claude-desktop/reasoning-router/types/index.d.ts`).

| Capability | Grade | Evidence | Notes |
|---|---|---|---|
| Mod imports | O | `claude plugin validate` rejected `node:fs`: a hooks module may import only its own relative files and `claude-code` | Blocks direct Node modules, including `fs`, `child_process`, `http` |
| Async hooks awaited before dispatch | O | Probe 0034: a `turn.start` hook awaited `$.http.fetch`; the log shows that call before the first main-loop request. The repository adapter already awaits bounded context reads in `turn.start` | Pre-dispatch asynchronous work is possible |
| Host HTTP | O, S | `$.http.fetch(url, init)` returned status 200 from `127.0.0.1` (probe 0034). Runtime strings show refusals for body size and redirect count | Global `fetch` was not the channel. Host allowlist for non-local hosts: **U** |
| Host model completion | S | Runtime strings: `$.model.complete` (`timeoutMs` must be a positive integer, `effort` one of low, medium, high, xhigh, max, `model` must be in the organization's allowlist, `maxTokens` bound), and "model.complete deadline reached" | Not completed in a probe (see below). Uses the user's session model and quota: **not free** |
| Host classification | S, O | `$.model.classify` takes at least two labels and text; the runtime's system prompt marks the text as data, not instructions. Probe 0034 reached the host check and was rejected for argument shape. No model request was observed | Argument contract not resolved; **U** whether it completes |
| Host model fork and stream | S | `$.model.fork`, `$.model.stream` present | Not probed |
| In-sandbox WebAssembly | S | `$.wasm.compile(bytes)`, `options.signal` (AbortSignal) for cancellation, a size cap check through `validate(bytes)`; runs without threads | Cap value not extracted: **U**. Not probed |
| Process execution | S | `$.process.run` and `$.process.spawn`, with `init { cwd, env, stdin, timeoutMs }`; an entry must carry a declared helper executable path or script | Permission gating for plugins: **U**. Not probed, deliberately, to avoid process execution |
| Filesystem | S | `$.fs.read`, `write`, `stat`, `rename`, `remove`, `ancestors` | Access scope: **U**. Not probed |
| Session and agents | S | `$.session.messages`, `usage`, `compact`, `authorize`; `$.agent.call`, `$.agent.list`; `$.mcp.call`; `$.tool.list` | `$.session.messages` is already used (bounded context) |
| Timeouts | S, D | `timeoutMs` on `$.model.complete` and `$.process`; a deadline message for model completion | Model completion timeout not observed |
| Cancellation | S | `AbortSignal` option on `$.wasm.compile`; no equivalent confirmed for `$.model.complete` | **U** for model completion |
| Local inter-process communication | O (localhost HTTP only) | Probe 0034 loopback HTTP | Not a process IPC channel. Spawned-process IPC not tested |
| Sandbox restrictions | S | Validator refusals; WASM without threads; import restriction | Full sandbox policy: **U**. Not attempted to bypass, as required |
| Distribution | S, D | Plugin = folder with `plugin.json`, `hooks/hooks.json` with one `modules` entry, optional `userConfig`; the plugin must be enabled to register | Validator asks for a README and icon for directory submission (not blocking for local use) |

**Probe limits.** One probe run on Claude Code 2.1.335. The `$.model.classify` call was rejected at the host check, so no model completion was observed. No process, filesystem or WASM probe was run.

## 5. OpenCode capability inventory

Runtime declarations: `@opencode/plugin` `2.4.0` (installed, `dist/promise/plugin.d.ts`, `dist/promise/shell.d.ts`, `dist/promise/model.d.ts`, `dist/promise/session.d.ts`), client declarations `@opencode/client` `2.4.0`.

| Capability | Grade | Evidence | Notes |
|---|---|---|---|
| Plugin contract | D, S | `define({ id, setup(context) })`; a `Context` with `app`, `location`, `options`, `agent`, `aisdk`, `command`, `event`, `experimental`, `integration`, `mcp`, `model`, `permission`, `provider`, `reference`, `rpc`, `session`, `shell`, `skill`, `storage`, `tool`, `vcs`, `websearch`, `worktree` | The repository adapter imports `Plugin` from `@opencode/plugin` |
| Stateless host generation | D, S | `context.experimental.generate.text`: "stateless generation with a model and a prompt: no session, history or tools" (marked experimental) | Uses the user's configured provider. Cost, quota, timeouts and cancellation: **U** |
| Model catalogue | D | `context.model.get(providerID, modelID)`, update and set operations | Read-only use is enough for selection |
| Shell | D | `shell.create.before` hook with `command`, `cwd`, `timeout`, `shell`, `env` | A hook, not a general exec API. Not used for inference |
| Permission domain | D | `permission` domain "evaluates the session's permission rules and, when approval is required, prompts the user" | Relevant to any new capability: a user prompt would be an explicit consent point |
| Loader | S | `prepareSource` (node, bun, package sources) | Plugins run in the host's Node or Bun process. **Sandbox restrictions: U** |
| Existing adapter use | S (repository grep) | `src/adapters/opencode/` imports the plugin SDK; no use of `generate`, network, process or filesystem APIs found | The current adapter needs no new capability |
| Runtime observation | U | No OpenCode runtime probe was run in this Story. Story 0009 records isolated server integration only | Required before any OpenCode GO |

## 6. Candidate integration strategies

Preference order from the brief. No model is selected in this Story.

### A. Supported native host inference

- **Claude Desktop:** `$.model.complete` / `$.model.classify` (Section 4). Available before the first main-loop request: **O** (async hooks awaited before dispatch). Quota: the user's session quota, not free (**S**). Privacy: the prompt goes to the host's model provider, a **second** transmission of prompt content beyond the main request.
- **OpenCode:** `experimental.generate.text` (Section 5). Experimental; cost, timeouts and cancellation unknown.
- **Key issue — D5 scope.** Host-provider inference is remote inference relative to the universal baseline. Under Story 0033 D5 it is outside the currently authorized enrichment scope unless the owner rules otherwise. See owner decision O-A.
- **Other issues:** organization model allowlist applies (**S**); effort and model are chosen by the host call, so any use must go through the existing provider-independent boundary, with no provider IDs in the shared core.
- **Verdict: CONDITIONAL GO** as a candidate architecture, **pending O-A**. Not GO until a completion probe is run (fake API only) and O-A is decided.

### B. Lightweight embedded local semantic inference

- **Claude Desktop:** in-sandbox WebAssembly (`$.wasm.compile`, cancellable). It keeps inference local and needs no process, network or service. Unknowns: the size cap, memory and time limits, and whether a multilingual model fits. No model is selected.
- **OpenCode:** the Node or Bun host could in principle load a module, but no sandbox was inspected and no probe was run. **U**.
- **Distribution:** a model artifact would ship inside the plugin, which changes packaging size and review. Not established.
- **Verdict: CONDITIONAL GO for a size-cap and load probe only**, on Claude Desktop, with no model chosen. OpenCode: **U**, needs its own probe.

### C. Optional existing local inference runtime

- Requires a user-installed local server or process. Desktop: localhost HTTP is observed (**O**), so the transport is possible; process spawn is not verified (**U**).
- Conflicts with the product constraint against a mandatory local inference server, but would be acceptable as a user-enabled option.
- Setup and maintenance are high-friction for normal plugin users.
- **Verdict: CONDITIONAL GO as an optional, user-installed opt-in only; not for the default path.** Lowest priority.

### D. Optional remote inference (architecture comparison only)

- Same transport as A, but with a separate provider. Prompt transmission, cost and quota apply. Excluded from the baseline and from the authorized scope by Story 0033 D5.
- **Verdict: NO-GO for the current scope.** Recorded for comparison only. Any future use needs separate approval, cost constraints and explicit prompt-transmission consent.

### Comparison summary

| Strategy | Native feasibility | Available before routing decision | Semantic capability | FR/EN | Resources | Latency | Token and quota | Privacy | Cancel and timeout | Portability | Failure handling | User config | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A. Host inference | Desktop: O/S; OpenCode: D (experimental) | Yes (O on Desktop) | Good; model chosen by host | Host-dependent (U) | Host-side | Round trip (U) | Counts against user quota | Second prompt transmission; D5 applies | Desktop: timeoutMs documented (S); model cancel U | Both, with host differences | Timeouts, allowlist refusals | Little, but org allowlist | CONDITIONAL GO (pending O-A) |
| B. Embedded local (WASM) | Desktop: S; OpenCode: U | Yes, if synchronous in hook (U) | Small models only (U) | Needs a multilingual model (U) | Memory, CPU, artifact size (U) | U | None per call | Local | Signal supported (S) | Desktop first | Cap refusals | Little | CONDITIONAL GO (size probe only) |
| C. Local runtime | Desktop: localhost O, spawn U | Depends on server start | Model-dependent | Model-dependent | User machine | Server start and inference (U) | None | Local | U | Varies | Server down | High | CONDITIONAL GO, opt-in, lowest priority |
| D. Remote | Same as A | Yes | Highest | Good | Remote | Network (U) | Paid | Prompt transmitted | U | Both | Outages | Keys, consent | NO-GO for scope |

## 7. Recommended minimal integration architecture

Consistent with Story 0033 (D2–D7) and ADR 0002:

1. **Baseline (required).** `assessTask()` is unchanged and remains the universal path. It is used when the component is absent, disabled, slow, errored, or returns invalid output.
2. **Optional boundary.** One function supplied by the adapter, returning a closed enumeration result for the existing `TaskAssessment` dimensions (Story 0033 Section 7). No provider IDs, no effort values, no free text.
3. **Core validation.** A pure function in `src/core/` validates the result. It may raise risk or demand floors and may not lower any deterministic risk or safety-relevant abstention (Story 0033 D6).
4. **Timeout and cancellation.** The adapter enforces a short deadline (`timeoutMs` where supported; otherwise a host-side timer) and treats expiry as absence. Cancellation follows the host's signal where available.
5. **No new orchestration.** One adapter function and one validator. No registry, no queue, no service.
6. **Per-platform implementation stays in adapters.** Claude Desktop: the host model call or WASM, depending on the gate outcomes. OpenCode: `experimental.generate.text` only after its own probe.
7. **Off by default.** The component is an explicit opt-in in the plugin's `userConfig`, with a cost statement. It is not enabled until the owner decides.

## 8. Resource, latency and quota considerations (not measured)

- Host inference: adds one model call per enriched turn, against the user's quota. Latency: unmeasured. Enrichment must be triggered selectively (Story 0033 Section 6, item 2).
- WASM: memory and CPU on the user's machine, plus artifact size in the plugin. Unmeasured.
- Local runtime: start-up and memory footprint. Unmeasured.
- Any saving or efficiency claim requires the measurements in Story 0033 Section 9. None exist.

## 9. Privacy, safety and failure handling

- **Prompt transmission.** Host inference sends prompt content to the host's model provider a second time. This needs owner consent under D5 and is recorded as O-A.
- **Prompt injection.** Structured output validation does **not** establish semantic correctness or prompt-injection resistance. The host's data-not-instructions framing (`$.model.classify`) is a mitigation, not a guarantee. The validator must limit effects to enumerated, raising-only changes (Story 0033 D6).
- **False escalation and resource amplification.** An enrichment that raises a level increases cost. Its trigger must be measured for false escalation rate and frequency. Not measured.
- **Unsafe capability reduction.** Prevented by the raising-only rule, not by validation alone.
- **Failure handling.** Timeouts, refusals, allowlist errors, malformed output and host unavailability all fall back to the deterministic result. This must be tested, not assumed.
- **MANUAL, ADVISOR, AUTO.** MANUAL does no semantic call. ADVISOR is recommendation-only. AUTO is opt-in; existing guards, pinning and subagent pass-through are unchanged (Stories 0014, 0031, 0032).
- **Session isolation and bounded context.** Only the bounded window already read (Story 0017) may be sent. No persistence.

## 10. Remaining blockers

1. **O-A (decision).** Whether host-provider inference counts as remote inference under Story 0033 D5. This decides whether strategy A is in scope at all.
2. **Completion probe (Desktop).** `$.model.complete` has not completed in any probe. A fake-API probe is needed to show the call path, timeout and cancellation. The fake API is not paid inference.
3. **`$.model.classify` argument contract.** Rejected at the host check. Resolution requires the host's exact argument shape.
4. **WASM size cap and load.** The cap value and the load path are unknown. A probe is needed with a trivial module, not a model.
5. **Plugin permission gating.** Whether `$.http.fetch` to non-local hosts, `$.process` and `$.fs` require user or organization permission. Not established. Process probing was deliberately not run.
6. **OpenCode runtime.** `experimental.generate.text` cost, timeout, cancellation and permission behaviour are unknown. No OpenCode runtime probe exists.
7. **Native mod sandbox.** Full restrictions not established; not attempted to bypass.

## 11. Proposed first semantic prototype (only if justified)

**Not proposed for implementation now.** The first step is inference-free and native only:

- **P1 (Desktop, fake API, no paid inference).** Show that `$.model.complete` can be called from a mod in `turn.start`, returns to the hook before dispatch, and honours `timeoutMs` against the local fake Messages API. Negative control: a deliberately slow fake response must trigger the timeout path.
- **P2 (Desktop, WASM).** Compile a trivial module with `$.wasm.compile` in a hook, and report the size cap. No model.
- **P3 (OpenCode).** Only after O-A and an owner decision: confirm `experimental.generate.text` against a local fake provider, if available without paid calls.

A shadow measurement (Story 0033 Section 9) would follow only after P1 and O-A are resolved, under a separate Gate 2.

## 12. Acceptance criteria (for this Gate 1 investigation)

1. Each capability in Sections 4 and 5 carries a grade (D, S, O or U).
2. Each strategy in Section 6 has a verdict (GO, CONDITIONAL GO or NO-GO), with its open conditions.
3. No model is selected. No model is downloaded. No inference is made.
4. No dependency, installation, commit, push, merge or release.
5. Remaining blockers are listed (Section 10) with the probe or decision that resolves each.

## 13. Owner decisions required before Gate 2

- **O-A.** Does host-provider inference (Strategy A) count as remote inference under Story 0033 D5? Options: (a) yes, excluded from current scope; (b) no, allowed for enrichment under cost and consent constraints. Recommendation: (a) until a cost and consent design exists.
- **O-B.** Authorize the Desktop fake-API completion probe P1 (no paid inference, local only). Recommendation: approve.
- **O-C.** Authorize the WASM size and load probe P2. Recommendation: approve, with no model.
- **O-D.** Confirm that process execution (`$.process`) and filesystem access (`$.fs`) are not used by any candidate unless separately approved. Recommendation: confirm.
- **O-E.** Decide whether strategy C (user-installed local runtime) remains a future option. Recommendation: keep it as a documented, lowest-priority option.
- **O-F.** Confirm that OpenCode's `experimental.generate.text` is not used before a separate OpenCode runtime probe. Recommendation: confirm.

## 14. Limitations

- One Claude Code 2.1.335 runtime and one OpenCode SDK version (2.4.0). Other versions are not covered.
- Declaration and string evidence is not behaviour. Behaviour was observed only for the cases marked O.
- No model completion, classification completion, WASM load, process, or filesystem behaviour was observed.
- Sandbox policy is not fully determined, and was not probed beyond the validator and runtime messages.
- Numbers for latency, memory, cost and quota are not measured.

## 15. Owner decisions and Gate 2 authorization (2026-12-10)

The owner approved the following. These are recorded as stated in the owner's brief.

- **O-A (approved).** Host-provider inference remains remote inference when it uses a cloud provider. The current enrichment scope is amended to permit its **investigation** as an optional candidate. Any actual provider inference requires separate authorization, explicit consent, resource limits and a cost design.
- **O-B (approved).** The bounded Desktop fake-API completion probe P1 is authorized.
- **O-C (approved).** The inference-free WASM capability probe P2 is authorized.
- **O-D (approved).** Process execution and filesystem access remain outside the authorized candidate scope.
- **O-E (approved).** An optional user-installed local runtime is a secondary candidate, never a mandatory dependency.
- **O-F (approved).** OpenCode host generation requires separate runtime qualification before integration.

**Gate 2 authorization (exact scope).** Increment A (Claude Desktop native host inference, `$.model.classify` and `$.model.complete`) and Increment B (embedded WASM, trivial module only), both under these limits:
- every request targets the isolated local fake Messages API on `127.0.0.1`, with a dummy key and no real provider credentials;
- synthetic inputs only; no real prompts or user data;
- no paid inference, no external provider requests, no model download, no model execution;
- no dependency change, no installation, no production code change, no commit, push, merge or release;
- probes are disposable, kept outside the repository, and not committed;
- no claim of provider acceptance, semantic quality, quota consumption or cache behaviour from fake-API evidence.

**Not in this authorization:** OpenCode runtime qualification (O-F), process or filesystem probes (O-D), and any semantic model selection.

## 16. Qualification results

Recorded after the probes run under Section 15. Evidence is fake-API and local only (Claude Code 2.1.335). Probe sources and logs are kept outside the repository (`/tmp/rr-probe-0034a`, `/tmp/rr-probe-0034b`, `/tmp/rr-probe-0034c`) and are not committed.

### 16.1 Verified state

- Worktree at `origin/main` `dcd1594` (PR #69 merged). The only uncommitted change is this file. No production code, dependency, commit, push, merge or release.
- Fake Messages API on `127.0.0.1:47329` used for all requests; a dummy key; isolated `HOME`. The server was stopped by PID after the runs and the temporary home removed.

### 16.2 Native contracts (Increment A)

- `$.model.complete(args)`: `model`, `prompt`, `maxTokens`, `timeoutMs`. Resolves to a result with `isAnswered`, `reason`, `status`, `text`. Missing `model` is rejected by the host check before any request.
- `$.model.classify(text, labels, options?)`: positional arguments. `options.model` selects the target (verified: `claude-haiku-5-5` reached the fake API). Resolved a label string (`alpha`).

### 16.3 Fake-API evidence (Increment A)

Negative-control run (`0034c`, five cases in one `turn.start`):

| Case | Host outcome | Fake-API requests | Elapsed |
|---|---|---|---|
| Success | `isAnswered` true, `text` `pong` | 1 | 37 ms |
| Deadline (`timeoutMs` 1000; fake sleeps 4000 ms) | `isAnswered` false, `reason` `aborted` | 1 | 1003 ms |
| HTTP 500 | `isAnswered` false, `reason` `api-error`, `status` 500 | 3 logged for one call | 1446 ms |
| Malformed 200 body | `isAnswered` false, `reason` `api-error`, `status` null | 1 | 4 ms |
| Missing `model` | rejected at the host check | 0 | 1 ms |

Success run (`0034a`): classify with `options.model` reached the fake API as `claude-haiku-5-5`; complete reached it as `claude-haiku-5-5`.

Ordering and pinning, both runs: all auxiliary requests were logged before the first main-loop request, and the main `turn.step` fired after them. The main loop stayed on `claude-opus-5-5` at `medium`. No recursion into `turn.start` was observed.

Observations not explained by the probes:
- The fake API received `max_tokens` 2064 (complete) and 2068 (classify) although `maxTokens` 16 was passed. The host bound is not understood; it is not claimed to be a limit the caller can set.
- A single HTTP 500 produced three logged requests. This is probably SDK retry behaviour; not verified.

### 16.4 Cancellation

- `$.model.complete` exposes only `timeoutMs` in the contract. No caller-supplied abort signal was found. Cancellation of an in-flight completion is **not established**; the deadline path (`aborted`) is observed.

### 16.5 WASM (Increment B)

- A trivial module shipped as a plugin file (`./add.wasm`, 41 bytes): compiles, instantiates, `add(2, 3)` = 5. The path must be a relative string literal.
- A 64 KB padded module (65,585 bytes): accepted, `add(40, 2)` = 42. The size cap was **not reached**; behaviour above 64 KB is unknown.
- `compile` called with an already-aborted `AbortSignal` returned ok with an empty result. This does not show that an in-flight compile can be cancelled. Not established.
- An initial run failed only because the module was not in `plugin/hooks/`; this was corrected before the recorded run.

### 16.6 Remaining unknowns

- Provider acceptance, real quota and cost, cache behaviour, semantic quality and latency under real load: not measured, and not claimed.
- Whether `classify` without `options.model` uses the session's primary model (structurally implied; not measured).
- Cancellation of `$.model.complete`; the `max_tokens` discrepancy; the cause of three requests per 500 response.
- WASM size cap above 64 KB; memory and CPU; load time.
- Plugin permission gating for `$.http.fetch` to non-local hosts.
- Subagent isolation of host completion calls: not tested.
- OpenCode `experimental.generate.text`: not probed (O-F).

### 16.7 Recommended integration strategy

- **Strategy A (Claude Desktop host completion, `$.model.complete`)** is the only candidate for a semantic prototype. It is available before the first main-loop request, it has a deadline, and its failure modes map to the deterministic fallback.
- Strategy B (WASM) stays a separate size and load probe. Model selection is not part of this Story.
- Strategy C stays optional and lowest priority (O-E). OpenCode waits for its own runtime probe (O-F).

### 16.8 Verdict for a semantic prototype

**CONDITIONAL GO** for a Claude Desktop prototype using Strategy A only. It is not an unconditional GO because:
- no provider-backed completion has been run and no cost, quota, latency or semantic-quality evidence exists;
- cancellation of in-flight completion is not established;
- the second prompt transmission (O-A) means a provider call needs its own Gate 2 with explicit consent and a cost design.

Conditions: off by default; the deterministic result is the fallback for deadline, `api-error`, malformed output, missing model and host unavailability; the validator is raise-only (Story 0033 D6); no provider inference in the qualification run.

### 16.9 Proposed scope for Story 0035 (for owner decision; not approved)

- Claude Desktop only. One adapter function calling `$.model.complete` with a fixed deadline, behind an off-by-default plugin option.
- One pure validator in `src/core/` for a closed enumeration, raise-only.
- Automated fail-open tests against the fake API (`npm run qualify:claude`): success, deadline, HTTP 500, malformed body, missing model.
- No provider contact in qualification. Any provider-backed or shadow measurement needs a separate Gate 2.
- No OpenCode, no WASM, no process or filesystem access (O-D).

## 17. Closure record (2026-12-10)

Owner decision O-1 (approved): Story 0034 is closed as a completed feasibility investigation with the CONDITIONAL GO verdict for a Claude Desktop prototype using `$.model.complete`. Preserved limitations: fake-API evidence only; no provider acceptance, real cost, quota, cache behaviour, cancellation or semantic quality; host `max_tokens` serialization (2064 for a requested 16) unexplained; HTTP 500 produced three fake-API requests; WASM size cap above 64 KB unknown; OpenCode not probed. Deferred: WASM inference (Strategy B beyond the size probe), OpenCode native inference (O-F), local runtime (O-E, secondary). `$.model.classify` retained as an alternative, not investigated further.
