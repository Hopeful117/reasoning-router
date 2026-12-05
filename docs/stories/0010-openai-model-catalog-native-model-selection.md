# Engineering Story 0010 — OpenAI Model Catalog & Native Model Selection

**Status:** **SUSPENDED — NO-GO FOR GATE 2** — missing native execution identity contract

**Baseline:** `e6384339d6e63c7a8334906d8a6751453ff1eb39`
**Primary platform:** OpenCode Desktop
**Provider scope:** OpenAI direct only
**Depends on:** Stories 0002, 0003, 0004, 0006, and 0009; Story 0005 remains suspended and is not reopened.

## 1. Objective and authorization boundary

Move Reasoning Router from reasoning-effort selection toward joint model and reasoning-effort selection, with an efficiency-first, deterministic, OpenAI-only implementation for OpenCode Desktop.

This artifact records the authorized Gate 1 audit and proposed Gate 2 scope. It authorizes no functional implementation, dependency or configuration change, plugin activation, provider request, commit, push, or Git integration. Stop for owner review.

Long-term adaptive learning, semantic classification, autonomous model discovery, experimentation, dynamic mid-execution model switching, and other providers/platforms are non-goals.

## 2. Gate 1 repository audit

### Reusable implementation

| Area | Current implementation and reuse boundary |
|---|---|
| Classification | `src/core/classification.ts` is a deterministic, local, provider-independent classifier with six levels (`TRIVIAL` through `EXPERT`) plus an explicit uncertain result. Reuse unchanged. Stories 0007–0008 are accepted as evaluation/calibration and classifier-improvement milestones only; the heuristic is not independently accuracy- or production-qualified. |
| Effort policy | `src/core/routing-policy.ts` contains the exact OpenAI-direct `gpt-6-luna` / OpenCode 2.4.2 / plugin 2.4.0 capability record and six-level effort map. It currently does not select models and must not be generalized to other IDs without per-model evidence. |
| Turn identity | `src/adapters/opencode/turn-identity.ts` and Story 0006 provide bounded admission-to-context correlation for supported primary requests. Identity is not universal; ambiguous paths fail open. |
| OpenCode adapter | `src/adapters/opencode/reasoning-override.ts` registers `session.prompt` and `session.context`; it classifies after a positive context-message correlation and mutates only `reasoningEffort`. The context request's `model` is readonly and already resolved by that stage. |
| AUTO/MANUAL | `src/adapters/opencode/mode-control.ts` and `src/core/mode-policy.ts` implement session-scoped, volatile AUTO/MANUAL. MANUAL is default and must remain a strict no-write/no-model-change path. AUTO may route only within explicit guards. |
| Decision projection / Desktop GUI | `src/core/decision-projection.ts`, `src/adapters/opencode/decision-state.ts`, `decision-rpc.cjs`, and `src/adapters/opencode/gui-experimental.ts` provide a bounded latest-decision projection and experimental Desktop UI. Story 0009 explicitly prohibits changing selected model/variant in that UI increment; no selector UX is authorized here. |
| TUI / provider qualification | TUI qualification remains suspended (Stories 0004/0009). Story 0005 remains suspended and blocked. Neither is reopened or a prerequisite for this Gate 1 audit. |

### Relevant architecture constraints

- Preserve the selected provider/model in MANUAL; model and effort changes are request-scoped, never persistent global configuration.
- Reuse the classifier; errors, uncertainty, unsupported routes, and ambiguous identity preserve the original request.
- Do not rewrite prompts or change permissions, tools, preflight gates, or governance.
- Keep core policy free of OpenCode SDK types. Do not introduce a provider framework before a second provider exists.
- There are no ADR files in `docs/decisions/` on the audited baseline. The established boundaries are in `docs/architecture.md`, product principles, and accepted Stories 0001–0009. No architectural choice is accepted by this Gate 1 proposal.
- Roadmap continues to identify OpenCode V1 as a future milestone, and Story 0005 as suspended.

## 3. OpenAI catalog and compatibility evidence

### Evidence sources and confidence

1. **OpenAI official API docs:** current model pages and reasoning guide, retrieved 2026-12-04. These establish documented API identifiers, API-level reasoning-effort support, and documented modality/tool/endpoint limitations. They do not prove access through the owner's subscription or OpenCode OAuth.
2. **Installed OpenCode runtime catalog:** `/opt/OpenCode/resources/opencode-cli` reports OpenCode `2.4.2`; read-only `opencode models` listed the exact `openai/<model-id>` entries below. This confirms presence in that runtime's model catalog, not account-specific entitlement or successful provider execution.
3. **Owner environment metadata:** read-only `opencode auth list` reported an OpenAI OAuth credential as stored. The global configuration has no explicit provider/model selection. Credential presence does not establish access to any specific model.
4. **Not performed:** no external inference, API availability/pricing probe, credentials inspection, or provider request. API prices and API entitlement are not used to infer subscription access.

**Confidence:** HIGH for the documented API model IDs and effort declarations; HIGH that the installed CLI catalog lists the exact IDs; UNKNOWN for whether each is actually usable under the owner's OpenAI OAuth/account and Desktop session.

### Base model matrix

Effort values below are OpenAI API documentation, not confirmed OpenCode request behavior. “Catalogued” means present in the installed OpenCode 2.4.2 model list; it is not an entitlement claim.

| OpenAI family / exact API ID | OpenCode catalog ID | Reasoning effort documented by OpenAI | Relevant documented characteristics | Owner-account availability |
|---|---|---|---|---|
| GPT-6 Luna — `gpt-6-luna` | `openai/gpt-6-luna` | `none`, `low`, `medium`, `high`, `xhigh`, `max` (`medium` default) | Text/image input, text output; Responses and Chat Completions. Chat Completions function calling is limited to effort `none`; use Responses for built-in tools/function calling. | UNKNOWN |
| GPT-6 Terra — `gpt-6.1-terra` | `openai/gpt-6.1-terra` | `none`, `low`, `medium`, `high`, `xhigh`, `max` (`medium` default) | Text/image input, text output; no audio/video. Tool calling requires Responses API. No unversioned `gpt-6-terra` was found in the official catalog or installed OpenCode list. | UNKNOWN |
| GPT-6 Sol — `gpt-6-sol` | `openai/gpt-6-sol` | `none`, `low`, `medium`, `high`, `xhigh`, `max` (`medium` default) | Text/image input, text output; Responses and Chat Completions. Chat Completions function calling is limited to effort `none`; use Responses for built-in tools/function calling. Superseded in OpenAI docs by GPT-6.1 Sol. | UNKNOWN |
| GPT-6.1 Sol — `gpt-6.1-sol` | `openai/gpt-6.1-sol` | `low`, `medium`, `high`, `xhigh`, `max`; `none` and `minimal` unsupported | Text/image input, text output; tool calling requires Responses API. | UNKNOWN |
| GPT-6.2 Sol — `gpt-6.2-sol` | `openai/gpt-6.2-sol` | `low`, `medium`, `high`, `xhigh`, `max`; `none` rejected | Text/image input, text output; Responses and Chat Completions documented. | UNKNOWN |
| GPT-6 Astra — `gpt-6-astra` | `openai/gpt-6-astra` | `low`, `medium`, `high`, `xhigh`, `max`; `none` unsupported | Text/image input, text output; Responses and Chat Completions documented. | UNKNOWN |
| GPT-6.2 Astra — `gpt-6.2-astra` | `openai/gpt-6.2-astra` | `low`, `medium`, `high`, `xhigh`, `max`; `none` rejected | Text/image input, text output; Responses and Chat Completions documented. | UNKNOWN |

The installed model list also contains speed/pro variants and additional OpenRouter aliases. These are deliberately excluded from the initial direct-OpenAI base catalog; names or similar display labels are not interchangeable identifiers. Catalog entries must be rechecked immediately before any implementation because model catalogs and effort support change.

**Practical compatibility caveat:** the existing six-level Luna mapping includes `TRIVIAL → none`. That value is invalid for Astra and the Sol 6.1/6.2 models. A joint policy must use a per-model mapping or preserve the request when a target effort is unsupported; it must not copy Luna's mapping across the family. `minimal` is documented as unsupported on GPT-6.1 Sol and is not an assumed substitute for `none`.

Official source pages:

- [OpenAI model catalog](https://developers.openai.com/api/docs/models)
- [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna)
- [GPT-6.1 Terra](https://developers.openai.com/api/docs/models/gpt-6.1-terra)
- [GPT-6 Sol](https://developers.openai.com/api/docs/models/gpt-6-sol)
- [GPT-6.1 Sol](https://developers.openai.com/api/docs/models/gpt-6.1-sol)
- [GPT-6.2 Sol](https://developers.openai.com/api/docs/models/gpt-6.2-sol)
- [GPT-6 Astra](https://developers.openai.com/api/docs/models/gpt-6-astra)
- [GPT-6.2 Astra](https://developers.openai.com/api/docs/models/gpt-6.2-astra)
- [Reasoning guide](https://developers.openai.com/api/docs/guides/reasoning)

### Installed catalog model IDs observed

The read-only OpenCode 2.4.2 list included these direct OpenAI base IDs: `openai/gpt-6-luna`, `openai/gpt-6.1-terra`, `openai/gpt-6-sol`, `openai/gpt-6.1-sol`, `openai/gpt-6.2-sol`, `openai/gpt-6-astra`, and `openai/gpt-6.2-astra`. It also listed speed/pro variants. This is catalog evidence only, not per-account/provider access.

## 4. Native model-selection feasibility

### Source- and SDK-confirmed mechanism

The installed `@opencode/plugin` 2.4.0 declares `session.hook("experimental.model.resolve", ...)`. The exact OpenCode 2.4.2 host source at commit `fc31a485317970bcf6be7b431a9830aaef875731` confirms `SessionRunnerModel.resolve` triggers it after the user's/agent's model is selected and before model resolution/request construction. It supplies `sessionID`, `agent`, request `kind` (`primary`, `compaction`, `title`, or `generate`), and a mutable `Model.Ref`.

- The selected `Session.model` is not overwritten; the resolved request and records use the hook's chosen model.
- The hook is explicitly experimental and the host source restricts replacement to the same provider. This supports a candidate model within direct `openai`, not switching to another provider.
- A replacement is resolved against OpenCode's runtime model catalog. An unavailable model fails resolution; the hook must validate catalog presence and preserve the original reference rather than select an unavailable target.
- The hook runs before `session.context`. The latter sees a readonly model after model resolution; it is too late to select a different model there.
- OpenCode resolves the model before every primary step. Agent-loop tool/Code Mode continuations and retry/context refresh paths can resolve again. To keep one stable profile across a correlated user turn, the selector needs a reliable turn-scoped profile identity across those resolutions.
- `experimental.model.resolve` has no user `messageID`, turn ID, delivery, or prompt content. It does expose session and request kind. The `session.prompt` contract has `sessionID`, `messageID`, prompt text, attachments, agents, skills, metadata, and delivery, but its `Prompt` schema has no model field; the pinned `SessionPrompt.prepare` source persists the resulting user payload without a request-model override field.
- Existing Story 0006 identity correlation is completed in the later `session.context` hook. It cannot prove which message a preceding `model.resolve` callback is serving. A session-only “latest profile” risks applying a newly queued prompt's profile to an earlier turn continuation. Do not assume one profile per session is equivalent to one per positively correlated user turn.
- The OpenAI request's reasoning effort is a separate setting. Existing `session.context` logic is downstream of model resolution and can adjust effort only after positive turn correlation. Its current routing guard is Luna-only. A combined selector would need one coherent model/profile decision and a model-specific effort mapping, with unsupported effort preserving the exact selected model/effort.

### Evidence boundary

**Source-confirmed:** hook existence and mutability, request-kind field, same-provider constraint, resolution before request construction, selection retention, and repeated model resolution per primary step are grounded in the installed SDK declaration and pinned host source.

**Not runtime-confirmed:** Desktop hook registration/invocation for `experimental.model.resolve`, whether all relevant model catalog entries are enabled/resolvable under the active OAuth connection, interaction with user's selected variant and provider settings for every target, final serialized model/effort, provider acceptance, and actual behavior. No plugin activation or runtime experiment was performed.

### Feasibility conclusion

There is a native, pre-inference, request-scoped model-resolution hook, so changing a request model without persisting a global selection is technically supported by this exact host source. However, the supported hook does not expose the user-turn identity needed to guarantee a stable joint profile for the Story's required positively correlated turn. The prompt hook does expose message identity but its input contract has no model override, and context correlation occurs too late to change the resolved model.

**Current blocker:** no source-backed bridge associates an `experimental.model.resolve` callback with the same positively correlated user message that Story 0006 validates later. A profile keyed only by session can drift across queued input and continuations. This blocks implementation of automatic per-turn model selection under the stated stable-profile requirement unless the owner approves a narrower policy or a future host contract supplies the missing association. It does not block continued use of current effort-only behavior.

### MANUAL and unavailable model behavior

MANUAL must return before model or effort mutation and preserve the full selected `Model.Ref` (provider, model, and variant) and request options exactly. AUTO must be explicit, preserve the current selected model on uncertainty, unsupported identity, capability/catalog failure, and all errors, and never write persistent global configuration. If an OpenAI target is not in the live available model catalog, do not attempt it or silently substitute another target.

## 5. Minimal design proposal for owner consideration

If the identity blocker is resolved and Gate 2 is approved:

1. Add one small, typed, static OpenAI base-model catalog in platform-neutral core. Each record contains exact provider/model IDs, documented supported effort set, and bounded evidence provenance/version. Capability claims remain explicit and reviewed; no autonomous discovery or network fetch.
2. Keep the existing classifier unchanged. Add one deterministic joint policy that returns either a complete `{modelID, effort}` profile or `preserve`; it must not return partial mutations. Keep OpenCode SDK types in the adapter.
3. In the OpenCode adapter, use only `experimental.model.resolve` for request-scoped, same-provider model replacement, and the existing primary context hook for effort mutation only after positive correlation. Require a proven mechanism that both hooks use the same per-turn profile, including retries and tool/Code Mode continuations. If that cannot be established, do not implement per-turn joint selection.
4. Preserve selected variant deliberately. Do not carry a variant ID to another model unless the target catalog confirms it is valid and the owner approves its semantics. Do not synthesize UI variants, mutate the user's persistent model, or switch providers.
5. Keep AUTO/MANUAL unchanged: MANUAL is strict no-write; AUTO is explicit and fail-open. Do not add a generic provider framework, new dependency, database, external service, inference call, learning state, or telemetry.

**Policy choice still requiring owner approval:** exact classifier-level-to-model/effort mapping. Efficiency-first suggests lower-cost/faster eligible models for routine work and stronger models only when complexity supports them, but the audit does not establish quality, performance, or subscription cost. Do not treat API pricing or a candidate mapping as product approval. Any mapping must account for unsupported `none`, preserve an effort the target does not support, and document why a selected profile is preferred.

## 6. Proposed focused acceptance criteria (Gate 2 draft)

1. The owner approves exact base model IDs, an efficiency-first deterministic level-to-model-and-effort table, and the boundaries for unsupported or uncertain cases.
2. Every catalog record identifies exact provider/model ID, supported effort set, capability evidence source/date, and evidence status; no alias, speed variant, or provider route is inferred.
3. The existing deterministic classifier, six levels, uncertain result, AUTO/MANUAL defaults and semantics, and Story 0006 identity contract remain unchanged.
4. A supported and positively correlated AUTO turn selects one complete stable model/effort profile before primary inference and keeps it unchanged across retries and eligible tool/Code Mode continuations. No mid-execution switching is introduced.
5. MANUAL, uncertainty, unsupported or ambiguous identity, unsupported current model/variant, unavailable catalog entry, unsupported effort, and routing errors preserve the complete selected model/provider/variant and all request options exactly.
6. Model selection is request-scoped. The persisted OpenCode session selection and global configuration remain unchanged. No cross-provider switch, prompt rewrite, permission/tool/governance change, logging of request content, or persistent prompt/profile history is added.
7. Agent/model resolution for title, compaction, and generate requests is excluded unless independently and explicitly approved; model selection applies only to positively correlated primary work.
8. Tests cover every mapping, complete-profile atomicity, model-specific effort validation, MANUAL strict preservation, unavailable/unsupported targets, exception fail-open, variant behavior, identity mismatch, and stable profile sequence across retries/continuations.
9. Qualification evidence distinguishes unit/SDK-shaped tests, pinned-source confirmation, actual OpenCode Desktop hook observation, serialized request model/effort, provider acceptance, and observed behavior. No provider-success claim follows solely from mutation or UI completion.
10. No new runtime dependency, external classifier/inference, model discovery service, database, adaptive learning, TUI qualification, Story 0005 work, or unrelated functionality is introduced.

These are proposed criteria only. Gate 2 and implementation are not approved.

## 7. Proportionate qualification plan

1. **Catalog regression (no runtime):** test static IDs, unique entries, effort-set validation, and each deterministic policy branch.
2. **Existing automated suite:** run focused classifier/routing/adapter tests plus `npm test`, `npm run typecheck`, and `npm run build`; preserve Story 0002, 0003, 0004, and 0006 contracts.
3. **Contract/source tests:** use the installed SDK 2.4.0 type to verify hook event shape and request-kind filtering; use pinned 2.4.2 source for exact ordering. Synthetic fixtures do not count as runtime proof.
4. **Minimal isolated Desktop qualification, only after separate authorization:** reuse the existing isolated Desktop/server approach if it can observe the real `experimental.model.resolve` hook without modifying the owner's normal configuration, installing/upgrading dependencies, or invoking an external model. First establish model reference mutation, selection/variant preservation, and continuation stability with bounded local instrumentation. If safe serialized-request observation cannot be made without provider inference, mark serialization NOT EVALUATED rather than introducing a new harness.
5. **Provider acceptance/behavior:** out of scope for this Gate 1 authorization. Any owner-approved future request would be separately gated and must distinguish OpenAI OAuth/subscription access from API account access and API pricing. No autonomous or paid inference.

No Story 0005, TUI, Desktop installation, normal configuration, or runtime activation was touched during this audit.

## 8. Gate 1 recommendation and owner decisions requested

### Recommendation: NO-GO for Gate 2 implementation under the current contract

The catalog and native pre-inference hook are sufficiently established to support a future narrowly scoped design. The stable per-correlated-turn profile requirement is not currently met by the model-resolution hook contract: model resolution lacks a message/turn identifier, while Story 0006 correlation happens later. Choosing a profile from a per-session “latest prompt” value could misroute an earlier turn's continuation when input is queued. This is a material safety/correctness blocker, not a catalog or classifier limitation.

Before any Gate 2 implementation, the owner must decide whether to:

- keep the stable positively correlated per-turn profile requirement and defer implementation until an adequate host identity bridge is supported; or
- explicitly revise the product scope/behavior to an alternative that does not make an unproven per-turn claim.

Also approve or revise the candidate model IDs, profile mapping, treatment of variants, and fallback semantics. This report does not select a mapping on the owner's behalf.

## 9. Owner-authorized focused feasibility reconsideration

**Scope:** one bounded, source-only pass authorized after the original Gate 1 NO-GO. It considers only the five alternatives specified by the owner. It does not change code, Desktop configuration, dependencies, Story 0005 status, TUI scope, or the Gate 2 authorization boundary.

### Findings against the five alternatives

1. **Prompt admission to model resolution — no reliable bridge found.** At pinned host commit `fc31a485317970bcf6be7b431a9830aaef875731`, `SessionPrompt` carries `sessionID`, `messageID`, mutable prompt/metadata, and `delivery`. `Session.prompt` prepares the item, admits it to the durable inbox, then wakes execution. The `experimental.model.resolve` event contains only `sessionID`, `agent`, `kind`, and mutable `model`; it contains no prompt/message/inbox ID or metadata. Admission metadata therefore cannot be joined to resolution through the declared hook contract. Capturing a “latest prompt” profile in plugin memory would depend on temporal ordering and can mismatch queued admissions or an already-running turn.
2. **Ordinary non-concurrent turn identity before resolution — not established.** A prompt can be positively identified at admission by its `messageID`, but the model-resolution callback has no such identifier and no execution/run ID. Restricting `delivery` to `queue` would exclude ordinary/default `steer` delivery; accepting `steer` does not prove that the prompt starts a fresh execution rather than joining active work. A session ID identifies the session, not the turn. No reliable pre-resolution discriminator for a single ordinary turn is exposed to the plugin.
3. **Initial execution versus continuation — insufficient exposed lifecycle.** The pinned internal `SessionRunCoordinator` has a process-local active execution per session, a pending-wake doorbell, repeated drains in one busy period, and optional `started`/`settled` callbacks. These are internal host services, not fields or callbacks in the plugin SDK. The exposed `experimental.idle` hook runs only when work is finished with no pending input just before idle; it does not run after interruption, failure, or control-only work, and input admitted from it continues in the same execution. It provides session/background information, not an execution token attached to the next model-resolution event. `kind: "primary"` distinguishes primary agent work from auxiliary requests, but is shared by initial model calls, tool/Code Mode steps, retries, and continuations.
4. **Early detection of unsupported scenarios — partial but not sufficient.** `kind` allows the selector to preserve the original model for `compaction`, `title`, and `generate`; known prompt `delivery` can identify queue versus steer at admission. However, at model resolution the plugin cannot determine which admitted prompt is being serviced, whether a `steer` joined active execution, whether another prompt arrived, or whether the current primary call is an initial call or continuation. Thus the listed exclusions (queued, steering/interruption, concurrency, ambiguous identity) cannot all be recognized reliably before an override. A fail-open check after resolution cannot undo the already selected model.
5. **Resolved model observable at context — yes, compatibility only.** `SessionContext` has a readonly `model: Model.Ref`; pinned host ordering confirms context is triggered after model resolution. The adapter can observe which model was resolved and select a compatible effort mapping or preserve effort if unsupported. But this is too late to revert an incorrectly selected model based on turn identity. Model observation solves model/effort compatibility, not execution correlation.

### Smallest viable scope

**None under the current native plugin contract** for automatic per-turn joint model/effort routing while retaining the specified safeguards. Restricting to “ordinary, non-concurrent” work does not resolve identity: the host's internal execution state is not conveyed to `experimental.model.resolve`, and prompt admission identity is not conveyed there either. Limiting to `kind === "primary"` only excludes auxiliary request kinds; it does not identify a new user turn.

The exact missing SDK capability is a trustworthy correlation value (for example, an admitted user `messageID` or host-issued execution/turn ID) made available to `experimental.model.resolve` for each primary execution, with stable semantics across retries and tool/Code Mode continuations and a way to distinguish a new user turn from joined/queued/steered work. Without it, a session-local “latest profile,” `experimental.idle` state, or callback order is not a safe substitute.

### Consequences and fallback

- Keep current effort-only behavior unchanged; do not make a model override.
- Any future selector must preserve the native selected provider/model/variant and effort whenever correlation is missing or ambiguous.
- `kind !== "primary"` can be excluded safely, but that restriction alone does not establish eligible primary-turn identity.
- The context hook can use the actual resolved model to avoid an unsupported effort value, but must not claim this makes a model choice safe.
- Do not add a new harness, event polling, prompt rewrite, inference request, or undocumented dependency on internal host services to manufacture the missing identity.

### Reconsidered recommendation: NO-GO

The focused pass does not find a narrower safely identifiable execution scope in the current SDK. Joint model/effort selection is **not achievable without an unreliable correlation assumption** under the requested Desktop hooks. This is a source-contract blocker, not a request for exhaustive scenario coverage. Stop here; no Gate 2 implementation is authorized. Reconsider only if the host exposes the missing turn/execution correlation capability or the owner explicitly revises the safety requirement.

### Reconsideration evidence boundary

Evidence uses the pinned host source files [`runner/model.ts`](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/core/src/session/runner/model.ts), [`session.ts`](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/core/src/session/session.ts), [`prompt.ts`](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/core/src/session/prompt.ts), [`inbox.ts`](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/core/src/session/inbox.ts), and [`run-coordinator.ts`](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/core/src/session/run-coordinator.ts), plus the installed `@opencode/plugin` 2.4.0 declaration `node_modules/@opencode/plugin/dist/promise/session.d.ts`. The run coordinator's active/draining/doorbell state is internal source evidence only, not a plugin-accessible contract. Context7 returned current OpenCode docs but explicitly had no indexed 2.4.2 version; no current-doc claim substitutes for the pinned-source review. No runtime, inference, Desktop configuration, or production code was touched.

## 10. Audit record

- Repository baseline and worktree: clean `main` at `e6384339d6e63c7a8334906d8a6751453ff1eb39` at audit start.
- Installed runtime: OpenCode `2.4.2`; plugin SDK/dependencies `@opencode/plugin`, `@opencode/ai`, and `@opencode/schema` `2.4.0`.
- Pinned host sources: [`SessionRunnerModel`](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/core/src/session/runner/model.ts), [`SessionModelRequest`](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/core/src/session/model-request.ts), [`SessionPrompt`](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/core/src/session/prompt.ts), and [`SessionPromptInput`](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/schema/src/prompt-input.ts), all at `fc31a485317970bcf6be7b431a9830aaef875731`; the installed plugin SDK contract is `node_modules/@opencode/plugin/dist/promise/session.d.ts`.
- DevLog applicability preflight: attempted using `devlog_story_agent` for project slug `reasoning-router`; terminal `ENTITY_NOT_FOUND` (project not found). No DevLog context is available; repository sources were used.
- Context7: current OpenCode docs explicitly note that no 2.4.2-specific docs are indexed; exact runtime claims above instead use installed SDK declarations and pinned host source. OpenAI facts use current official docs retrieved 2026-12-04.
- No local tests were run because no functional code changed. No runtime was launched, activated, or modified; no provider request or external inference was made.
- Initial Gate 1 authorization created this canonical Story 0010 draft and updated its roadmap entry. The focused reconsideration authorization updated this Story draft only.

## 11. Owner disposition

**Disposition:** Story 0010's proposed joint model-and-effort selection is suspended. The pinned OpenCode 2.4.2 model-resolution contract does not expose a trustworthy user-turn/execution identity that can be joined to the positive correlation established later by Story 0006. A session-local “latest profile” is not an acceptable substitute. This is the previously documented blocker, not a new investigation.

The NO-GO findings, catalog evidence, proposed criteria, qualification limitations, and focused reconsideration above remain part of the audit record. Story 0010 Gate 2 and implementation are not authorized. Do not reopen this investigation or treat Story 0011's local, non-blocking recommendation as a workaround for server-side model selection.

Story 0011 is a separate owner-approved product direction for a Passive Desktop Advisor. It must not change the selected model, variant, effort, prompt, or permissions. Its recommendations are not applied execution profiles and do not resolve Story 0010's identity blocker.
