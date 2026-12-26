# Architecture overview

## Initial boundaries

The initial design separates policy from platform-specific request handling:

- **Core classification (implemented; Story 0002):** a pure provider-independent classifier with six reasoning levels and a separate discriminated uncertain result. It does not depend on OpenCode SDK types.
- **Provider policy/mapping (Story 0003, multidimensional since Story 0022):** exact-route capability-backed translation of the shared task assessment to an effort; all preservation decisions leave the original options unchanged.
- **OpenCode adapter:** observes prompt identities through `session.prompt` and connects Story 0002 classification to the primary `session.context` hook for the exact OpenAI-direct `openai / gpt-6-luna` route. It is an unactivated development capability, not an active configuration.
- **Observability:** the PoC's temporary local lifecycle diagnostics were removed after owner-led validation; production observability remains future work.

The platform-neutral core in `src/core/classification.ts` applies a bounded bilingual rule tree, including bounded negation handling and ASCII/typographic quote boundaries, and does not perform provider mapping. Its lexical rules are intentionally compact heuristics, not a calibrated model; ambiguous or unsupported evidence can remain uncertain. Story 0003 has no per-turn decision cache. Story 0006 adds a volatile prompt-ID identity registry: `session.prompt` observes candidate IDs only in AUTO, and the primary context hook classifies only an exact, uniquely correlated ordinary text-user message. It does not classify the mutable admission draft or use prior transcript context. Ordinary retries and tool/Code Mode continuation fixtures can repeat deterministic classification of that stored message when the exact identity remains present. This is source-backed and synthetic-test behavior, not runtime qualification or universal current-turn identification.

The initial capability table is based on the exact `openai / gpt-6-luna` catalog entry at OpenCode host `2.4.2` source commit `fc31a485317970bcf6be7b431a9830aaef875731`, with `@opencode/plugin` `2.4.0` and `@opencode/ai` `2.4.0`. Since Story 0022, `recommendOpenAIEffort` in `src/core/routing-policy.ts` maps the shared assessment instead of the level: effort from reasoning demand (`minimal` → `none`, `low` → `low`, `moderate` → `medium`, `high` → `high`, `very_high` → `xhigh`), at least `xhigh` for any engaged risk because AUTO cannot change the model on this route, and `max` only for the EXPERT projection. Breadth never changes effort. The level table was retired. Every effort has synthetic test coverage. Desktop diagnostics observed native hook registration/execution and adaptive hook-option mutation/preservation. The hook runs before downstream provider-option resolution: an absent `reasoningEffort` at `session.context` does not establish that the selected Desktop variant was absent. Effective outgoing effort and final option precedence remain unevaluated; serialization, provider acceptance, and actual reasoning behavior remain unverified. Do not generalize to other model aliases, routes, providers, endpoints, or host versions.

```mermaid
flowchart TB
  O[OpenCode hook adapter] --> I[Platform-neutral request facts]
  I --> C[Deterministic classifier]
  C --> P[Capability-aware policy]
  P --> D[Decision or preserve-default]
  D --> O
  O --> Q[Request-scoped options only]
  Q --> H[OpenCode host and selected provider]
```

## Invariants

- OpenCode: the selected provider and model remain unchanged. On every platform, MANUAL and ADVISOR never change model or effort; AUTO changes are opt-in, request-scoped, and exact-target-qualified ([ADR 0001](decisions/0001-claude-desktop-second-platform.md)).
- No global model configuration is changed for an individual request.
- A decision is made only for an exact message ID observed at prompt admission and uniquely correlated to ordinary text-user content in the primary context transcript. The bounded registry stores only one active ID, one previous-active admission guard, and at most one unresolved pending ID per session, across at most 128 sessions; it stores no text, metadata, classification, or routing decision. A second overlapping pending admission, duplicate IDs anywhere in the transcript, malformed/missing identity, unsupported matching content, overflow, untracked state, or invalidation preserves options. Previously resolved history does not accumulate or block ordinary cumulative transcripts. Ambiguous state remains blocked until explicit lifecycle reset.
- An `uncertain` classifier result is not a reasoning level; future routing preserves the original selected effort.
- Classification and capability failures preserve the original request.
- Auxiliary requests are not hooked. Context-dependent follow-ups without standalone meaning, compaction/fork/transformed histories, and ambiguous queue/steer cases preserve options when the identity contract detects uncertainty; universal current-turn attribution is not claimed. No decision is cached; classifier uncertainty preserves options. Synthetic retry/tool/Code Mode fixtures do not establish actual runtime continuation behavior.

## User control — Gate 1 and Gate 2 approved

[Story 0004](stories/0004-auto-manual-controls.md) implements explicit session-scoped AUTO/MANUAL mode; [Story 0011](stories/0011-deterministic-openai-advisor.md) adds ADVISOR. MANUAL is represented by absence from a bounded process-local map of non-MANUAL sessions (maximum 128); reload resets all sessions to MANUAL. The server command is `reasoning-router`; Desktop GUI palette actions call it through the supported session-command API. MANUAL bypasses classification and routing without changing request options; AUTO delegates to the Story 0003 routing path (effort mapping per Story 0022); ADVISOR classifies only currently available composer text locally and presents a passive static OpenAI model/effort recommendation. ADVISOR draft and recommendation are not included in RPC or persisted, and no execution setting is changed. The read-only snapshot RPC exposes mode and AUTO decision projection only. The existing GUI is mock-tested; its Desktop rendering/accessibility/reconnection and Story 0004's required success-notification visibility remain unverified or unresolved. TUI plugin activation remains blocked and its actions/feedback were not evaluated. Packaged Release behavior is not established. Permanent installation is not authorized.

The Advisor catalog is explicit in `src/core/openai-advisor-catalog.ts`; policy is a pure mapping in `src/core/advisor-policy.ts`. Since Story 0022 it reads the shared assessment of the draft (request only): the model follows capability need (Luna up to `moderate` demand, Terra for `high`, Sol 6.2 for `very_high`, at least Sol 6.2 for any engaged risk, Astra 6.2 for the EXPERT projection; no breadth floor), and effort follows demand on the selected model's own scale, never above `high` (Terra keeps `medium`). The level table was retired; rationale codes describe the dimensional reason. Catalog membership and API effort declarations are not account entitlement or proof of host serialization/provider acceptance. The mapping is an uncalibrated hypothesis. ADVISOR has a separate local display path; it does not reuse or weaken AUTO's identity and routing safeguards.

## Open questions

Story 0001 established hook execution and fixed `medium` → `high` option mutation only. Story 0003 replaces that fixed override with adaptive source-level routing; it does not qualify serialization, provider acceptance, or reasoning behavior. See [Story 0001](stories/0001-opencode-native-reasoning-override-poc.md) and [Story 0003](stories/0003-adaptive-reasoning-routing.md) for evidence boundaries.

## Claude Desktop adapter (Stories 0013 and 0014)

Released as the project's first package, Claude Desktop plugin 0.2.0 (2026-12-08). The plugin version in `packaging/claude-desktop/` is independent of the npm package version.

[ADR 0001](decisions/0001-claude-desktop-second-platform.md) makes the Claude Desktop Code tab the second first-class platform. `src/adapters/claude-desktop/` is a Claude Code mod built against the Claude Code 2.1.330 mod declarations and bundled into an independent artifact (`npm run build:claude` → `dist/claude-desktop/`) with the single classifier source.

- **Correlation:** `prompt.submit` admits at most one qualified human submission (`composer` and `sdk`; Desktop composer prompts arrive as `sdk`, and app-generated Desktop deliveries may share that origin — owner decision D2), keeping only a SHA-256 digest. Because Desktop can resolve `prompt.submit` when the prompt is queued, an entered admission stays valid for up to 60 seconds until consumed by the next main-loop turn (Story 0013 Section 5 amendment). A main-loop `turn.start` is eligible only if its text digest matches that single, unambiguous, unexpired admission. Subagents, delivered or queued prompts, meta prompts, commands, attachments, `ultrathink`, changed text, and continuations are ineligible or abstain.
- **Decision (Story 0014, 0.2.0):** classified once per eligible turn with `src/core/classification.ts`, then mapped by `src/core/anthropic-profile-policy.ts` to a model and effort among the exact Claude 5.5 IDs (Haiku, Sonnet, Opus) and, since Story 0046, Sonnet 5.6 and Opus 5.6 (never Fable, never `max`). At the first main-loop step, `decideAnthropicProfile` requests the full profile only when the target is enabled in the plugin's `userConfig` allowlist (all off by default), not latched unavailable, no server-side tool has been seen, and the last observed context is known and within the model-switch limit (100,000 tokens by default). Otherwise it falls back to effort only on a native catalog model (the `decideAnthropicEffort` gate in `src/core/anthropic-effort-policy.ts`), or preserves. A native model outside the catalog, unknown effort, or native `max` preserves.
- **Multidimensional mapping (Story 0021):** the recommendation reads the shared task assessment, not the level alone. The model follows capability need:
  - a deliberation base: `minimal` and `low` demand → Haiku 5.5, `moderate` and `high` → Sonnet 5.5, `very_high` → Opus 5.5;
  - at least Sonnet 5.5 for implement, debug, or multi-component work;
  - Opus 5.5 for any engaged risk.

  These names stand for tiers. `resolveTierVersion` (Story 0046) then picks the version: the native model when it is of that tier, otherwise the newest enabled one, skipping a version latched unavailable when another is enabled.

  Effort follows reasoning demand on the selected model's own scale (Haiku `low` demand → `medium`; Sonnet and Opus `low` → `low`, `moderate` → `medium`, `high` → `high`). Breadth and risk change effort only through the model choice. `xhigh` keeps the EXPERT-with-HIGH-confidence gate. The effort-only fallback on native catalog models (Sonnet and Haiku since Story 0029, PR #60; 5.6 since Story 0046) uses the Opus effort for the same demand. The level-based tables were retired. The band and status show the demand next to the level.
- **Application:** in AUTO, the decision is pinned for the turn; `turn.step` rewrites `{ model, effort }` (or effort alone) on each main-loop step of that `turnId`, and a mode change applies from the next turn. A native model change, an answering model (`usage.model`) other than the requested one, unknown or `max` native effort, or lost state stops overriding. A routed turn that ends `error` or `refusal`, or is answered by another model, latches the target unavailable for the session. With every target disabled, behavior equals Story 0013's effort-only AUTO. MANUAL and ADVISOR forward every event unchanged; ADVISOR shows what AUTO would do.
- **State:** mode and one prompt-free turn summary in session `$.state`; turn records, the admission slot, the latch set, the context estimate, and session counters are numbers or IDs only, process-local, and cleared on `session.end` (records also on completion and abandonment).
- **Interface:** one `AbovePrompt` band (mode, latest requested profile, mode buttons, and a `Panel ▸` control), a native `Reasoning Router` pane opened by that control or `/reasoning-router panel` (Story 0025 Increments A–D: Overview, observation-gated Efficiency, and a ten-turn volatile Activity history; Story 0026 adds a three-section layout, Overview, Efficiency and Activity, merged in PR #58 and released in plugin 0.6.2), and the display-only `/reasoning-router` command. None of them triggers inference.

`npm run qualify:claude` provides reproducible evidence without paid inference. It runs engine-level mod tests (`claude plugin test`) and headless `claude -p` sessions, the SDK path Desktop uses, against a local fake Messages API, asserting the serialized `output_config.effort` and `model` of every request, including the Story 0014 model rewrite, its equivalence with a native session on the target model, the guards, the failure latch, and an `availableModels` restriction. Its loopback endpoint and dummy key prevent paid inference but are not enforced network isolation. Headless SDK qualification is not Desktop runtime qualification: Desktop's own event order is inferred from that shared path and from a live observation, and band rendering needs an owner-led check. Account entitlement, provider acceptance of a rewritten model, provider behavior, and cache or efficiency effects are unevaluated.

## Task intelligence (ADR 0002)

[ADR 0002](decisions/0002-shared-task-intelligence-architecture.md) (accepted 2026-12-08) defines the evolution of the shared classifier into a task intelligence engine. Implementation proceeds through separately authorized Stories.

- **Three responsibilities:**
  - *Shared task understanding* (`src/core/` task modules): free of platform SDK types, lifecycle events, provider or model identifiers, and effort values.
  - *Provider policy:* one module set per provider; the only place model IDs and effort values appear.
  - *Platform adapters:* eligibility, turn identity, context extraction, and request-scoped application.

  An automated import check keeps task modules from importing policy or adapter modules. Existing exceptions, such as `decision-projection.ts` importing the OpenAI mapping, move when next changed.
- **Assessment:** an additive, versioned task assessment (task type, reasoning demand, scope, risk, context dependency, confidence and uncertainty sources) with the six levels as a compatibility projection. `classify()` stays unchanged, and its level must equal the projection until an approved Story changes behavior for both platforms.
- **Context:** request, conversation, turn, and attachment layers, plus reserved active-task and execution layers. Each states whether it is `provided`, `partial`, or `unavailable`. Adapters supply only what supported native contracts provide reliably. Context is bounded, processed in memory for one assessment, and never persisted, logged, displayed, or transmitted. With partial context the engine lowers confidence or abstains.
- **Baseline:** deterministic and local, with no paid inference, GPU, backend, database, or dependency. Semantic enhancement is deferred and LLM inference is excluded from the baseline. Language handling is generic and conservative.
- **Language gate (Story 0018):** `src/core/language-gate.ts` checks that a request's prose (code, paths, and identifiers removed) has a supported-language frame, defined from French and English only: script, alphabet, and closed-class frame words. Without one, the request abstains with `UNSUPPORTED_LANGUAGE` before interpretation, and a prior user message without one is never an inheritance referent. No word of any other language is listed.
- **Level projection corrections (Story 0020):** bounded shared-core corrections to the six-level projection, on both platforms.
  - A mechanical-only code edit is implement / STANDARD at any breadth and engages no incidental risk. Examples: a rename, a typo fix, reformatting, sorting imports, a version bump, with reference updates or test runs as companions. Any other verb, destructive verb, operation, or interacting constraint excludes this path.
  - A comparison is COMPLEX only with explicit trade-off or criteria wording, constraints, or multiple components.
  - Migrate verbs are implementation operations. Providing a (formal) proof is verification; a proof of concept is not.
  - `retour arrière` and `plan de reprise` are rollback constraints.
  - A resolved approval or continuation projects at least the level its referent has as a standalone request.
- **Implemented contract (Story 0016):**
  - `src/core/task-assessment.ts` exports `assessTask()`. It shares one analysis with `classify()`, so its level, confidence, and uncertainty equal `classify()` by construction, and a test over all test and corpus inputs checks it.
  - Turn and attachment layers are reported but not yet interpreted. Reasoning demand is an uncalibrated hypothesis that no policy consumes.
- **Reasoning demand (Story 0019):** the deliberation needed to complete a task reliably, ordinal from `minimal` to `very_high`. It is distinct from execution breadth (`scope`), input or context size, duration, consequences of failure (`risks`), and model capability, which provider policies combine. It is derived by an ordered table, not a score:
  - rigor (a proof or formal-verification request) or the EXPERT level gives `very_high`;
  - otherwise demand starts from the operation family;
  - one deliberation driver (interacting constraints, an unresolved decision, concurrency or distributed reasoning, correctness invariants) raises implement, explain, and compare to `high`;
  - a mechanical edit lowers implement to `low`;
  - breadth and security or data-loss risk never change it.

  Resolved approvals and continuations carry the prior request's own demand. The assessment lists the drivers in `reasoningDemandDrivers`. `classify()` and the level projection are unaffected.
  - `tests/architecture-boundaries.test.ts` enforces the import boundary. `decision-projection.ts` now lives in the OpenCode adapter.
  - Adapters call `assessWithProjection()` (Story 0017), which returns the assessment and the `ClassificationResult` projection that provider policies consume.
- **Context-aware assessment (Story 0017):**
  - Approvals and anaphoric references resolve to the nearest prior user task in a complete window, and abstain without it. An explicit operation plus a reference takes that task's risk and scope as floors, never lower.
  - Tool content is flagged, never read. Older history outside the 4-message window is not incompleteness.
  - OpenCode supplies the messages before the correlated current message.
  - Claude Desktop reads `$.session.messages({ last: 12 })` once per eligible AUTO or ADVISOR turn; non-conversational rows are filtered before selection (Story 0037). A conversation is partial after an observed compaction or a resume. MANUAL never reads.
  - Only the availability label appears in diagnostics.
- **Evaluation:** shared and layered. Task understanding, provider model selection, provider effort selection, and platform execution correctness are measured separately. Historical corpora are regression guardrails only.

## Cross-platform evolution

Keep policy independent of platform SDK types. There are two concrete adapters and no generic adapter framework; share only pure core functions and contracts ([ADR 0001](decisions/0001-claude-desktop-second-platform.md), [ADR 0002](decisions/0002-shared-task-intelligence-architecture.md)). Revisit only through a new ADR.
