# Story 0035 — Semantic assessment prototype (Claude Desktop, Gate 1)

**Status:** IMPLEMENTED (Gate 2, 2026-12-10) and MERGED to `main` 2026-12-10 via PR #72 (commit `5e29591`, merge commit `a0a0ba7`). Typecheck, `npm test` 345/345 and `npm run qualify:claude` passed (validate, engine mod tests and all 36 scenarios) on Claude Code 2.1.335 with the fake API. Not in any release (the latest, 0.6.4, predates it). Acceptance within the fake-API scope was approved as decision O-1 of [Story 0036](0036-live-semantic-evaluation.md); formal closure is not recorded. No real provider inference, live activation, HYBRID mode, or release is authorized by this Story. Later sections that say "uncommitted" or "not committed" describe the state when they were written and are kept as history.
**Reference revision:** `origin/main` `49718c8` (PR #70, Story 0034 native qualification results).
**Origin:** Story 0034 Section 16.8 (CONDITIONAL GO, Desktop host completion only), and Story 0033 D2–D8.
**Related:** [ADR 0002](../decisions/0002-shared-task-intelligence-architecture.md), [Story 0033](0033-hybrid-semantic-assessment-feasibility.md) (Section 7 contract, D6 raising-only), [Story 0034](0034-native-semantic-runtime-feasibility.md), [Story 0014](0014-anthropic-model-effort-routing.md), [Story 0017](0017-context-aware-assessment.md).

## 1. Objective

Design the smallest working semantic assessment path on Claude Desktop: one host completion (`$.model.complete`) producing a closed, validated result that is compared with the deterministic assessment in a non-influencing SHADOW mode. The path must be demonstrable against the local fake Messages API before any provider inference is authorized.

Reasoning Router must remain fully functional with the component OFF, absent, failed or invalid.

## 2. Story 0034 closure (proposed, not recorded)

Owner direction received, to be recorded only after explicit approval:

- Accept the CONDITIONAL GO for a Claude Desktop prototype using `$.model.complete`, with all Story 0034 limitations preserved (fake-API evidence only; no provider acceptance, quota, cost, cache, semantic quality or cancellation evidence).
- `$.model.classify` retained as an alternative, not investigated further.
- Embedded WASM inference deferred.
- Optional user-installed local runtime preserved as a secondary option (O-E).
- OpenCode native inference qualification deferred (O-F).
- Close Story 0034 as a completed feasibility investigation.

## 3. Verified state

- Branch `story/0035-semantic-prototype-gate1` created from `origin/main` `49718c8` in this worktree. Only this document is added.
- Reused, unchanged: `src/core/task-assessment.ts` (`TaskAssessment`, `TaskType`, `ReasoningDemand`, `TaskScope`, `TaskRisk`), `src/core/classification.ts` (`UncertaintyReason`, bounded request size), `src/adapters/claude-desktop/register.ts` (`turn.start` already performs one bounded conversation read for eligible AUTO/ADVISOR turns), `scripts/claude-desktop/qualify.mjs` and `fake-messages-api.mjs`.
- No semantic code exists in `src/`.

## 4. Semantic result contract (shared, pure)

No new dimension, no new classification system (ADR 0002; Story 0033 Section 7). The result reuses existing enumerations and is a closed object with no free text.

```text
SemanticCandidate = {
  taskType:        TaskType            // existing enumeration, incl. "unknown"
  reasoningDemand: ReasoningDemand     // existing enumeration
  scope:           TaskScope           // existing enumeration
  risks:           TaskRisk[]          // subset of the five existing risks, no duplicates
  uncertainty:     ("AMBIGUOUS_OPERATION" | "INSUFFICIENT_EVIDENCE")[]
}
```

Not produced by the component: `contextDependency` (deterministic and adapter-supplied), level, model, effort, confidence, rationale text.

**Pure validator** `validateSemanticCandidate(raw: unknown)` in `src/core/` returns `{ ok: true, value }` or `{ ok: false, reason }` with reason in a closed set (`malformed`, `unknown_field`, `unknown_value`, `duplicate_risk`, `contradiction`). Contradictions rejected:
- `taskType` `greeting` or `acknowledgement` with any risk, or with `reasoningDemand` above `low`;
- `risks` non-empty with `scope` `single` and `taskType` `fact`;
- any `uncertainty` code outside the two listed (deterministic-only reasons are not semantic outputs).

Semantic output is untrusted. The validator output is never used as an assessment on its own; see Section 6.

## 5. Native adapter (Claude Desktop)

One function, `assessSemantic`, in `src/adapters/claude-desktop/`, called from `turn.start` only for a main-loop turn (`agentId` absent), before `next(e)`.

- **Input:** the bounded request text and the conversation window already read for the correlator. No additional reads; no subagent text, tool results, attachments, hidden reasoning or credentials. Over the existing 16 KiB request bound: not eligible.
- **Call:** `$.model.complete({ model: "claude-haiku-5-5", effort: "low", maxTokens: 256, timeoutMs: 2000, prompt })`. Model fixed; no substitution if unavailable (outcome `model_unavailable`).
- **Prompt:** one concise instruction asking for JSON only, with the candidate fields and their enumerations. The user and conversation content is wrapped as data, explicitly marked as untrusted, and the instruction says it must not be followed.
- **Output mapping:** a closed outcome, never a thrown error:

| Outcome | Meaning |
|---|---|
| `candidate` | Validated result |
| `invalid` | Parse or validation failure |
| `unanswered` | Host returned `isAnswered` false, reason not deadline or api-error |
| `timeout` | Host reason `aborted` (deadline) |
| `api_error` | Host reason `api-error` (includes status) |
| `model_unavailable` | Host rejected model or entitlement |
| `host_unavailable` | Host call rejected for another reason |
| `interrupted` | Turn ended or session changed while pending |
| `late` | Result arrived after the decision was made; discarded |
| `skipped` | Not eligible (MANUAL, subagent, over bound, breaker open, cap reached) |

- No plugin-level retries. Host-generated retries are not controlled by the plugin (Section 7).
- No new orchestration: one call, awaited with the deadline, no queue.

## 6. OFF and SHADOW semantics

- **OFF (default).** No auxiliary inference of any kind. Zero auxiliary requests.
- **SHADOW.** Semantic call and comparison run, but the routing decision is the existing deterministic decision. Effective inference requires SHADOW **and** mode `ADVISOR` or `AUTO`.
- **MANUAL.** Never triggers semantic inference, regardless of the semantic state.
- **ADVISOR.** Recommendation-only, unchanged.
- **AUTO.** Existing deterministic behaviour, unchanged, including turn pinning and subagent pass-through.
- **HYBRID.** Reserved for a future Story. Not implemented or activated.
- Semantic state is an optional plugin `userConfig` value (`semanticShadow`, default off). Not an in-session toggle in this prototype.

### 6.1 Shadow comparison (no routing influence)

For each eligible SHADOW turn, three objects are compared, all in volatile memory:

1. **Deterministic assessment** (existing `TaskAssessment`, the one that routes).
2. **Validated candidate** (Section 4), or its absence reason.
3. **Hypothetical recommendation:** a raising-only overlay of the candidate onto the deterministic assessment (max of demand, union of risks, max of scope), passed through the existing recommendation function, compared with the deterministic recommendation.

Comparison codes (closed): `agree`, `would_raise`, `would_lower_blocked` (a candidate that would lower a floor; counted, never applied), `invalid`, `absent:<outcome>`.

Limits on interpretation:
- Agreement with the deterministic engine is not evidence of correctness.
- `would_raise` is not counted as improvement without a labelled case. Labelling uses the Story 0033 census (development evidence only; no tuning on held-out cases).
- Escalation counts are kept separate from incorrect-risk counts.

**Safety floor rule (D6).** The overlay can only raise. Any risk the deterministic result already has stays. A candidate that would lower anything is recorded as `would_lower_blocked` and changes nothing.

## 7. Resource-control design (proposed values)

Terminology kept distinct:
- **Requested output budget:** the `maxTokens` passed by the plugin (256).
- **Serialized provider budget:** the `max_tokens` the fake API receives. Observed as 2064 for a requested 16 in Story 0034; **not understood**, so the requested budget is not relied on as a cost cap.
- **Actual reported usage:** the `usage` the host reports where available. Not yet compared with the serialized budget.
- **Plugin invocations:** one per eligible turn, recorded by the adapter.
- **Host-generated requests:** may exceed plugin invocations (one HTTP 500 produced three fake-API requests). Counted separately in qualification.
- **Deadline expiry:** a plugin-side outcome (`timeout`). It does **not** cancel the request; the request may still complete and be billed.
- **Actual cancellation:** not established. No caller-supplied abort was found.

Limits (proposed for owner approval):
- At most one auxiliary invocation per main-loop user turn; none on subagent turns.
- At most one in-flight invocation per session.
- At most 20 invocations per session (volatile); reaching the cap turns SHADOW off for that session.
- Circuit breaker: three consecutive `timeout`, `api_error`, `invalid` or `unanswered` outcomes open the breaker for the rest of the session. Volatile; no persistence.
- Deadline 2000 ms, awaited before dispatch. Worst-case added latency per eligible turn is 2000 ms. Unmeasured.

These limits bound invocations, not billing. A host timeout does not guarantee cancellation or prevent billing. Live activation is blocked until the reported-usage and cancellation questions are answered (Section 9).

## 8. Privacy and observation

- Nothing persisted: no raw prompt, conversation text, semantic instructions, model response, or candidate text.
- Observation carries only: semantic state, outcome code, validated dimension codes, comparison code, and counters. All volatile, reset with the session.
- No new telemetry, database, external service or dependency.
- A minimal status line (outcome code and counters) is proposed only if needed to make SHADOW observable. The native panel is not redesigned.

## 9. Remaining blockers (before any live activation)

1. Serialized `max_tokens` (2064 for a requested 16): host mapping not understood.
2. Reported usage versus serialized budget: not compared.
3. In-flight cancellation of `$.model.complete`: not established.
4. Host-generated retries on 500: count and cause not established.
5. Organization model allowlist and entitlement for `claude-haiku-5-5`: not established; no substitution.
6. Whether `effort: "low"` is accepted for the Haiku target: not established.
7. `classify` default model (session model) if `classify` is ever used: not measured.
8. Subagent completion behaviour: not tested.
9. Latency and cost of the awaited call on real providers: not measured.

## 10. Focused implementation and qualification plan (for Gate 2)

Unit tests (`tests/`, pure core and adapter with a mocked `$.model.complete`):
- Validator: accepted and rejected table, including each contradiction rule and unknown fields.
- Adapter outcome mapping: each row of the Section 5 table.
- Breaker and session cap; per-turn limit.

Desktop qualification (`npm run qualify:claude`, existing fake API, no paid inference). Each assertion needs a negative control that can fail:
- OFF: zero auxiliary requests.
- MANUAL with SHADOW set: zero auxiliary requests.
- SHADOW success on synthetic input: one auxiliary request, comparison recorded, primary routing unchanged.
- Malformed, timeout (fake sleeps beyond deadline), HTTP 500, missing model: deterministic fallback, no routing change.
- Late result: arrives after the outcome; discarded, not applied.
- Session isolation: two sessions have independent counters and breakers.
- No recursion: one auxiliary request per turn; auxiliary requests do not trigger `turn.start`.
- Subagent pass-through: zero auxiliary requests for `agentId` turns.
- No primary routing change: serialized primary requests with SHADOW enabled equal those with it disabled, excluding the auxiliary requests.
- Safety floor: a candidate that would lower a deterministic risk is recorded as `would_lower_blocked` and applied to nothing.

Development evidence: the Story 0033 census cases (deterministic comparison, no inference) and existing regression benchmarks. No tuning on held-out data.

## 11. Future live evaluation (separate proposal, not authorized here)

A later, small proposal must define: explicit user consent; synthetic or separately approved inputs; a maximum invocation count; cost and quota considerations; latency (p50 and p95 against the deadline); reported usage where available; semantic accuracy against labels; incorrect capability reductions (must be zero under raising-only); false escalation rate; and stop conditions (breaker trips, any floor violation, cost above cap). No live evaluation is required before the local prototype is demonstrated.

## 12. Non-goals

- Real provider inference, model download, model selection beyond the fixed candidate.
- HYBRID mode; any change to MANUAL, ADVISOR or AUTO routing; dynamic intra-turn or subagent routing.
- Use of process, filesystem or WASM capabilities.
- OpenCode changes.
- Persistent telemetry or redesign of the native panel.

## 13. Acceptance criteria (Gate 1)

1. Contract reuses existing enumerations; no new dimension; validator is pure and listed rejection reasons are closed.
2. Adapter has explicit model, output budget, deadline, no retries, and closed outcomes.
3. OFF and MANUAL produce zero auxiliary requests by design.
4. SHADOW cannot change the effective routing decision.
5. Resource terms are distinguished, and no timeout is described as cancellation or billing prevention.
6. Blockers and owner decisions are listed.

## 14. Owner decisions required before Gate 2

- **O-1.** Accept the Story 0034 closure as proposed in Section 2.
- **O-2.** SHADOW effective only in ADVISOR and AUTO; MANUAL never infers. Recommendation: yes.
- **O-3.** Await the call before dispatch with a 2000 ms deadline (adds latency per eligible turn), versus non-blocking start with late-result discard. Recommendation: await, to keep ordering deterministic.
- **O-4.** Resource limits in Section 7 (1 per turn, 1 in flight, 20 per session, breaker at 3). Approve or change.
- **O-5.** Plugin option `semanticShadow`, default off.
- **O-6.** Model `claude-haiku-5-5` with `effort: "low"`, no substitution. Entitlement is not assumed.
- **O-7.** Semantic uncertainty limited to `AMBIGUOUS_OPERATION` and `INSUFFICIENT_EVIDENCE`.

## 15. Limitations of this proposal

- Design only. No code was written or run; no tests were executed.
- Desktop only. Claude Code 2.1.335 only. Fake-API evidence only.
- Latency, cost, quota, cache and semantic quality are not measured.
- Host behaviour listed in Section 9 is not established.

## 16. Owner decisions and Gate 2 authorization (2026-12-10)

Owner decisions, as stated in the owner's brief:

- **O-1 (approved).** Story 0034 closed with CONDITIONAL GO; limitations preserved (Story 0034, Section 17).
- **O-2 (approved).** SHADOW eligible only in AUTO and ADVISOR. MANUAL never performs semantic inference.
- **O-3 (approved).** Await native completion before primary dispatch, requested deadline 2000 ms.
- **O-4 (approved, with clarifications).** One auxiliary invocation per eligible turn; one in flight per session; twenty per session; circuit breaker after three consecutive qualifying failures; no plugin-level retries. The deadline is requested, not a guaranteed wall-clock bound. Deadline expiry is not cancellation. An invocation whose work may still be active blocks further auxiliary invocations in that session. Invocation limits are not billing limits.
- **O-5 (approved).** Optional plugin configuration `semanticShadow`, disabled by default.
- **O-6 (approved).** `claude-haiku-5-5`, effort `low`, requested maxTokens 256, no model substitution.
- **O-7 (approved).** Semantic uncertainty limited to `AMBIGUOUS_OPERATION` and `INSUFFICIENT_EVIDENCE`.

Required design corrections accepted:

- **Comparison.** Dimension-level differences are kept separately (agreement, suggested increase, suggested decrease, deterministically blocked reduction, hypothetical profile difference, uncertainty). A single blocked-reduction code must not hide other differences. The hypothetical overlay never influences routing.
- **Validation.** No rejection solely for a `fact` / `single` / non-empty-risk combination. Only structural invalidity and demonstrable contradictions are rejected; no speculative semantic restrictions in the pure validator.
- **Lifecycle.** Duplicate callbacks, late results, session reset, interruption and mode changes are handled as stale or discarded results. Deadline expiry does not release the in-flight guard until the underlying work settles.

**Gate 2 authorization (exact scope).** Implementation of Sections 4 to 9 and Section 10 qualification, in this worktree, on `story/0035-semantic-prototype-impl`, using only the local fake Messages API on `127.0.0.1`, a dummy key and synthetic inputs. No commit, push, merge, installation, release, real provider request, model download or new dependency. Stop for owner review before any of these.

## 17. Implementation results (Gate 2, local, uncommitted)

### 17.1 What was implemented

- **Shared contract and validator** (`src/core/semantic-assessment.ts`): closed candidate of the five existing dimensions plus two uncertainty codes; strict structure (exact fields, enumerations, unique codes, size bounds); text parsing as a single JSON value with a 4096-character bound; pure dimension comparison and raising-only overlay. Listed in the architecture boundary test as a task module (no provider import).
- **Claude Desktop adapter** (`src/adapters/claude-desktop/semantic-shadow.ts`): one `$.model.complete` call per eligible AUTO or ADVISOR main-loop turn; `claude-haiku-5-5`, `effort: low`, `maxTokens: 256`, `timeoutMs: 2000`; no plugin retries; closed outcomes; volatile lifecycle state (one-per-turn, in-flight guard, 20 per session, breaker after three qualifying failures or at once for a 404); profile comparison computed here, from the provider policy, on the raising-only overlay.
- **Wiring** (`register.ts`, `turn-correlation.ts`): the callback runs after the deterministic assessment and before the primary decision is pinned. It is never called for MANUAL, subagent turns, or unadmitted turns. The result is stored on the turn summary and does not change the recommendation.
- **Option** `semanticShadow` (default `false`) in the plugin manifest; off unless `true`.
- **Observation**: `/reasoning-router status` shows the SHADOW state, counters, breaker, and the latest turn's comparison, labelled hypothetical. The native pane is not changed.

### 17.2 Corrections to the Gate 1 design

- The contradiction rule was reduced to one demonstrable case: a greeting or acknowledgement with a scope other than `single`. Factual requests with risks are accepted.
- Profile comparison moved out of the core into the adapter. An architecture boundary test showed that a task module must not import provider policy (ADR 0002).
- An HTTP 404 from the Messages API maps to `model_unavailable` (opens the breaker at once). Found in qualification: the fake 404 arrives as an unanswered result with status 404, not as a host rejection.
- The breaker counts `host_unavailable` as a qualifying failure.
- The mod validator rejects reading `$.model` as a value. The host call is made directly at the call site; a missing API throws synchronously and maps to `host_unavailable`.

### 17.3 Validation

| Check | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `npm test` | 345 pass, 0 fail (includes 10 new core tests and 12 new adapter tests) |
| `npm run qualify:claude` (full) | QUALIFICATION PASSED: `claude plugin validate`, engine mod tests (12/12), and 36 scenarios, of which 28 pre-existing and 8 new Story 0035 |

Negative controls: the SHADOW-success scenario asserts at least one auxiliary request, so the zero-count checks in OFF and MANUAL can fail. The same scenario includes a comparator sensitivity check (a one-field change to the primary serialization is detected).

### 17.4 Evidence (fake API, headless SDK sessions, synthetic inputs only)

| Scenario | Plugin invocations | Fake-API auxiliary requests | Recorded values |
|---|---|---|---|
| OFF | 0 | 0 | status reports SHADOW off |
| MANUAL with SHADOW configured | 0 | 0 | mode MANUAL |
| AUTO success (two eligible turns) | 2 | 2 | model `claude-haiku-5-5`; requested maxTokens 256 serialized as `max_tokens` 2304; effort `low` |
| Malformed output, four turns | 3, then breaker | 3 | breaker open (failures); all turns still reached the primary request |
| Slow completion (fake delay 3500 ms) | 1 | 1 | first primary request 2014 ms after the auxiliary request; the turn did not wait for the completion |
| HTTP 500 | 1 | 3 | one plugin invocation produced three fake-API requests (host-generated, not plugin retries) |
| Rejected model (404) | 1 | 1 | model_unavailable; primary request still dispatched |
| Mode change AUTO to MANUAL | 1 | 1 | no auxiliary request after switching to MANUAL |

Primary routing: in the AUTO-success scenario, the serialized primary requests equal those of the same session with SHADOW off, excluding metadata and the temporary directory. The steps include a prompt with a deterministic data-loss risk and a candidate that suggests lowering demand and removing the risk. The effective routing is therefore unchanged. The removal is recorded as a blocked reduction by the unit-tested comparison; the status line for that turn was not separately asserted in qualification. The same equality holds in each failure scenario against its own SHADOW-off baseline.

Serialized budget: requested 256 gave serialized `max_tokens` 2304. The earlier probe showed requested 16 giving 2064. The difference is a constant 2048, so the serialized budget equals the request plus 2048 on this runtime. Whether that headroom is billed, and whether it is a cap on output, is not established.

### 17.5 Limitations

- Fake-API and headless SDK evidence only. The Desktop app's runtime, rendering and event order are not qualified.
- Not claimed: provider acceptance, real cost, quota consumption, cache behaviour, cancellation, semantic quality.
- The 2014 ms gap does not distinguish the plugin timer from the host's own `timeoutMs`; the deadline is requested, not guaranteed.
- Deadline expiry is not cancellation. The in-flight guard holds until the underlying work settles, so the 3500 ms fake completion blocks further auxiliary calls in that session. A session reset does not release it.
- Interruption, duplicate callbacks, late-result isolation, session reset, subagent pass-through and the 20-invocation limit are covered by unit tests only, not by the Desktop harness.
- Invocation limits are not billing limits. A timeout does not guarantee that the request stopped or was not billed.
- Semantic quality has not been measured. The candidate result is a fixed fake response, not model output.

### 17.6 Remaining live-activation blockers

The Story 0034 blockers still apply, plus: the 2048 budget headroom and its billing effect; reported usage versus serialized budget; host-generated retries on 500; entitlement of `claude-haiku-5-5` on each account; whether the host accepts `effort: low` for Haiku in production; cancellation of an in-flight completion; latency of the awaited call on real providers.

### 17.7 Proposed Story 0036 (live semantic evaluation; not authorized)

Minimal scope: a separate, owner-approved provider-backed evaluation on synthetic inputs only, with explicit user consent for prompt transmission to the provider; a fixed maximum of auxiliary invocations; a cost cap and quota statement; reported-usage and serialized-budget comparison; latency p50 and p95 against the deadline; semantic accuracy against labelled cases; incorrect capability reductions (must be zero under the raising-only rule); false-escalation rate; and stop conditions (breaker trip, any floor violation, cost above cap, any unexplained request). No live evaluation is authorized by this Story.

