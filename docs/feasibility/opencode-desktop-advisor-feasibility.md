# OpenCode Desktop Advisor feasibility

**Status:** Source-based feasibility assessment; owner review required
**Runtime:** OpenCode Desktop/CLI 2.4.2
**Installed GUI/client SDK:** `@opencode/plugin` and `@opencode/client` 2.4.0
**Pinned host source:** OpenCode commit `fc31a485317970bcf6be7b431a9830aaef875731`

## Executive summary

The three Advisor modes have different feasibility:

| Mode | Assessment | Bounded conclusion |
|---|---|---|
| **Passive** | **GO, with a narrow scope** | A local, non-blocking recommendation can be displayed in a native composer pill using draft text and existing deterministic classification. It must disclose that it sees text only, not the complete submitted content, and cannot claim to control or verify the request profile. |
| **Interactive** | **NO-GO for applying a recommended profile; conditional GO for advice only** | Native model/variant controls exist, but the inspected API changes the session's next-prompt selection and exposes no documented reasoning-effort semantics or atomic request-scoped profile operation. An advice-only interaction that leaves native selection untouched has the same feasibility as Passive. |
| **Automatic** | **NO-GO** | No pre-submit gate or supported turn-scoped bridge was established. Applying model/variant in response to draft changes would mutate session selection, not reliably bind a profile to the submitted turn; existing server AUTO may also independently alter effort. This would not satisfy deterministic profile consistency or preserve native user choice. |

This assessment does **not** reopen Story 0010's server-side model-resolution investigation. Its NO-GO conclusion remains: the current model-resolution contract lacks trustworthy user-turn/execution correlation. No code, configuration, runtime activation, inference, or tests were performed for this assessment. This document does not authorize implementation or a new Story.

## Scope and evidence

The investigation was limited to installed SDK declarations, existing repository code, and pinned OpenCode 2.4.2 host source. Desktop runtime behavior, rendered UI, request serialization, and provider acceptance remain unverified. Context7's current OpenCode documentation was supplementary and was not indexed specifically for 2.4.2; installed declarations and pinned source anchor the version-specific findings.

DevLog applicability was checked for project slug `reasoning-router`; the Story Agent returned terminal `ENTITY_NOT_FOUND`. Repository sources were used instead. The worktree also contains pre-existing uncommitted changes to `docs/roadmap.md` and an untracked Story 0010 draft; both were preserved.

### Relevant GUI and composer contracts

- Installed `@opencode/plugin` 2.4.0 declares `Composer.text()`, `Composer.model()`, `Composer.setModel()`, and `Composer.setVariant()`. The composer text accessor is not a complete representation of a submitted prompt: it omits attachments and other non-text parts.
- `ComposerPill` is a native contribution rendered in the composer lane above the composer. It supports a view and menu actions, but the inspected GUI contracts do not expose a submit interception/pre-submit gate.
- `setModel()` updates the session's model choice; `setVariant()` selects a variant of the current model. They are not documented as request-scoped overrides. Both can fail (including for unavailable/invalid selections and subagent sessions), and there is no documented atomic method to apply a complete profile.
- The client model catalog represents variants by ID and generic settings/body data. The inspected declarations do not define a standard reasoning-effort field or map variant IDs to reasoning effort. Variant names or opaque settings therefore cannot be treated as an effort contract.
- Pinned host `packages/app/src/composer/submit.ts` captures selection as part of submission. The reviewed composer flow does not provide a GUI plugin a supported callback to atomically validate and change a profile immediately before admission.

### Existing Reasoning Router boundary

- `src/core/classification.ts` provides deterministic local classification and an uncertain result. It can be reused without transmitting or persisting raw prompt text.
- Existing routing changes only `reasoningEffort` for the supported OpenAI `gpt-6-luna` route. It does not choose a model or define a Desktop variant-to-effort mapping.
- Existing AUTO/MANUAL behavior is session-scoped. MANUAL is strict preservation; AUTO may adjust effort on supported, positively correlated server requests.
- `src/adapters/opencode/gui-experimental.ts` exposes a native status/mode pill, not a prompt-aware advisor. The existing bounded RPC snapshot does not contain composer text.
- Story 0009 prohibits selected-model/variant changes in its UI scope. Story 0010 remains an owner-review draft and its Gate 2 implementation is not authorized.

## Mode assessments

### Passive Advisor — GO, narrowly bounded

**Feasible behavior:** observe the available draft text locally, run the existing deterministic classifier, and display a clearly labeled estimate or guidance in a native composer pill. A non-interactive or informational pill does not need to alter model selection, variant, effort, prompt, or permissions.

**Conditions and limits:**

1. Treat the result as an estimate based on available text, not the whole request. Attachments and other composer parts are not represented by `text()`.
2. Keep uncertain, empty, stale, or unsupported input visibly non-prescriptive; do not imply that a profile was applied.
3. Do not transmit or persist prompt text. Avoid logging raw content.
4. Do not claim provider-received settings or request-level behavior. No submission gate has been established.
5. Preserve the existing MANUAL/AUTO semantics and selected model/variant.

This is a feasibility finding, not approval to add UI or modify Story 0009's scope.

### Interactive Advisor — NO-GO for profile application; advice-only is feasible

An interactive suggestion can be displayed, but applying a suggested `{model, effort}` profile through the inspected GUI contract is not safely established:

- `setModel()` and `setVariant()` affect native session selection rather than a documented one-turn request override.
- The API offers no atomic profile update, no documented effort setter, and no standard mapping from a model's variant ID to reasoning effort.
- A model and its variant could be changed separately, fail independently, or conflict with a user's subsequent native choice. The API does not establish a safe rollback/commit transaction for these steps.
- A session model choice can affect later prompts, exceeding an advisor action that is expected to apply only to the current request.
- Server-side AUTO can independently adjust reasoning effort. There is no established GUI contract coordinating an interactive model/variant choice with that server decision.

An interaction limited to explaining a recommendation while leaving all native settings unchanged is feasible, but is advice-only and does not apply a profile. Any profile-application design requires a supported request-scoped, atomic operation and explicit owner approval of how it interacts with native choice and server AUTO/MANUAL.

### Automatic Advisor — NO-GO

The exposed draft text is reactive, but the reviewed GUI contract provides no submit interception or admission gate. Automatically calling `setModel()`/`setVariant()` as the draft changes would mutate session-level selection before it is known which exact submission will be admitted. It cannot guarantee that:

- the classified draft equals the eventual submitted content, including non-text parts;
- the selection is applied only to the intended submission;
- a queued, steered, or concurrent turn will use that profile;
- the complete model/variant/effort profile remains consistent across that turn; or
- a user's native selection is not overwritten.

The current server AUTO path is effort-only and has its own identity and eligibility constraints. Combining a GUI-side model/variant change with server-side effort mutation would create two independently acting decision points without a proven shared profile or turn identity. Disabling, bypassing, or changing either path is outside this assessment and is not an acceptable workaround.

Automatic application should be reconsidered only if the host offers a supported pre-submit/request-scoped mechanism with complete submitted content, reliable turn identity, atomic profile semantics, and explicit coordination with server AUTO/MANUAL. Story 0010's separate server-side model-resolution blocker remains unchanged.

## Owner decisions and constraints

No product or architecture decision is made here. Before any implementation, the owner would need to approve:

- whether Passive recommendations are in scope for the existing UI Story or require a separately approved scope;
- what “interactive” means if it cannot apply a profile (advice-only versus a future request-scoped native operation);
- whether an Automatic Advisor is deferred until the missing host contract exists;
- how any future advisor is coordinated with MANUAL/AUTO, without weakening MANUAL preservation or silently overriding user selection.

Do not create a Story or proceed to implementation based only on this report. Story 0010's status and roadmap entry are unchanged.

## Validation and limitations

- Evidence is static inspection of installed SDK declarations, repository code, and pinned host source.
- No local tests, typecheck, or build were run because no functional code changed.
- No Desktop/plugin runtime was launched or activated; no UI behavior, request serialization, provider acceptance, or subscription access was evaluated.
- The failed `unzip` attempt to inspect `app.asar` was not used as evidence; pinned host source and installed declarations were used instead.
- No production code, Desktop configuration, dependency, test harness, prompt content, or provider request was changed or created.

## Source references

- Installed declarations: `node_modules/@opencode/plugin/dist/gui/host-apis.d.ts`, `node_modules/@opencode/plugin/dist/gui/registries.d.ts`, and `node_modules/@opencode/client/dist/promise/generated/types.d.ts`.
- Existing integration and policy: `src/adapters/opencode/gui-experimental.ts`, `src/adapters/opencode/reasoning-override.ts`, `src/adapters/opencode/mode-control.ts`, `src/core/classification.ts`, and `src/core/routing-policy.ts`.
- Pinned host source at `fc31a485317970bcf6be7b431a9830aaef875731`: [`composer.tsx`](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/app/src/composer/composer.tsx), [`submit.ts`](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/app/src/composer/submit.ts), [`plugin-pills.tsx`](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/app/src/session/composer/plugin-pills.tsx), and [`host-apis.ts`](https://github.com/anomalyco/opencode/blob/fc31a485317970bcf6be7b431a9830aaef875731/packages/plugin/src/gui/host-apis.ts).
- Existing scope: `docs/stories/0009-native-ui-and-practical-usage.md` and `docs/stories/0010-openai-model-catalog-native-model-selection.md`.
