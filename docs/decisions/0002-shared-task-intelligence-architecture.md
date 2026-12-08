# ADR 0002 — Shared task intelligence architecture

**Status:** ACCEPTED — owner decision 2026-12-08 (A1–A7 as recommended)
**Date:** 2026-12-08
**Deciders:** Project owner (accepted 2026-12-08); drafted by an AI agent
**Related:** [ADR 0001](0001-claude-desktop-second-platform.md), [Story 0015](../stories/0015-shared-classifier-safety-hardening.md), Task Intelligence Engine assessment (2026-12-08, owner accepted)
**Reference revision:** `origin/main` `154ea8b`

## Context

The next product priority is better task understanding. The aim is that Reasoning Router selects appropriate models and reasoning efforts on both platforms, with efficient successful task completion as the objective. The 2026-12-08 assessment, accepted by the owner, found the following.

**Single result.** `classify()` returns one of six levels or `uncertain`. All four provider policies map that single level and nothing else:

| Policy | Platform | File |
|---|---|---|
| OpenCode AUTO effort | OpenCode | `routing-policy.ts` |
| OpenAI ADVISOR | OpenCode | `advisor-policy.ts` |
| Claude effort-only | Claude Desktop | `anthropic-effort-policy.ts` |
| Claude model and effort | Claude Desktop | `anthropic-profile-policy.ts` |

The level mixes reasoning depth, breadth, risk, and capability need. A policy therefore cannot choose a model and an effort independently. One example: COMPLEX maps to Terra/`medium` for OpenAI and to Sonnet/`high` for Anthropic.

**Implicit dimensions.** Most useful dimensions already exist inside the classifier as signals:
- task type (`INTENT_*`);
- risk (`RISK_*`);
- scope (`SCOPE_*`, `DEPENDENCY_CHAIN`);
- context dependency (`ContextDependency`);
- confidence and uncertainty reasons.

No adapter reads them; adapters read only `status`, `level`, and `confidence`.

**No context.** Neither adapter passes any context to the classifier.
- OpenCode's `context` hook receives the cumulative transcript, but the adapter strips it to the current message.
- Claude Code mods declare `$.session.messages()`. This was observed in the 2.1.306 declarations and is **not verified** on the pinned 2.1.330 runtime.
- An absent `context` today means "standalone". The classifier cannot distinguish "no context needed" from "context unavailable".

**Mixed layering.** `src/core/` holds both provider-independent task understanding and provider-specific policy. `decision-projection.ts`, a shared display projection, imports the OpenAI `LEVEL_TO_EFFORT`. `classification.ts` itself imports nothing provider- or platform-specific.

**Language handling.** It relies partly on corpus-specific keywords, for example the literal Spanish phrases that trigger `UNSUPPORTED_LANGUAGE`.

**Safety baseline.** Story 0015 made the deterministic classifier safe against demonstrated phrasing failures and added an invariant suite. It is released in Claude Desktop plugin 0.2.2 and merged into the shared core for OpenCode.

The owner accepted these directions on 2026-12-08 and required that they be formalized here before implementation:
- Claude Desktop and OpenCode remain equal first-class platforms.
- Task understanding improvements benefit both platforms whenever technically possible.
- Provider-independent task understanding stays separate from provider-specific routing.
- An additive multidimensional assessment is the preferred direction, with the six-level classification kept as a compatibility projection during the transition.
- Bounded, volatile, non-persisted conversation context may be introduced through separately approved work.
- Deterministic classification remains the universal baseline. Local semantic enhancement is deferred. Additional LLM inference is excluded from the baseline.
- Task understanding and provider policy are separated progressively.
- Language handling becomes generic and conservative.

The owner's mandatory cross-platform principles also apply:
- shared intelligence free of SDK types, model identifiers, provider effort values, and platform lifecycle events;
- progressive context enrichment with explicit missing context;
- a universal baseline;
- shared evaluation;
- an architecture review for every change.

## Decision drivers

- One product with two equal native integrations, not two routers.
- Better routing quality for both platforms from the same shared improvement.
- No regression for existing users: MANUAL, ADVISOR, and AUTO semantics, guards, and released behavior must hold during the transition.
- Fail open and abstain under uncertainty; never fabricate context.
- Privacy: local processing, no prompt persistence or transmission.
- Proportionality: no framework, backend, database, telemetry, or dependency without demonstrated need and separate approval.
- Evaluation that does not keep tuning against a small known dataset.

## Options considered

1. **Keep the single six-level result and only improve rules.** Smallest change. Policies still cannot select model and effort independently, and context availability stays implicit.
2. **Additive multidimensional assessment in the shared core, with the level as a compatibility projection and an explicit context representation (proposed).** This makes the existing implicit dimensions explicit and adds what is missing. It keeps `classify()` and every policy working unchanged until each is migrated separately.
3. **Replace the level with dimensions in one step.** A breaking change: all four policies, both adapters, and both benchmarks change together, so regressions cannot be attributed.
4. **Platform-specific classifiers or enrichment inside adapters.** Each platform could use its richer context directly. This duplicates task understanding and splits evaluation, against the owner principles.
5. **A semantic or LLM-based classifier as the core.** Potentially better understanding. It conflicts with the universal-baseline principle: it needs additional inference, a model runtime of uncertain portability, or prompt transmission. It is also unproven against the improved deterministic engine.

## Decision

Adopt **Option 2**, with the following rules.

### 1. Three responsibilities

| Responsibility | Owns | Must not depend on |
|---|---|---|
| **Shared task understanding** (`src/core/`, task modules) | Assessment dimensions, context interpretation, confidence and abstention, the level projection | Platform SDK types, platform lifecycle events, provider or model identifiers, provider effort values, provider policy modules |
| **Provider policy** (one module set per provider) | Mapping an assessment to a provider's model and effort, exact capability records, provider-specific guards | Platform SDK types; other providers' policies |
| **Platform adapter** (`src/adapters/<platform>/`) | Eligibility and turn identity, extracting context from supported native contracts, applying request-scoped decisions, native interface | Classifier internals; other adapters |

Task-understanding modules must not import provider-policy or adapter modules. An automated import check enforces this. Existing violations, such as `decision-projection.ts` importing an OpenAI mapping, are moved to the provider or display layer when the module is next changed, or in the Story that introduces the assessment contract. There is no broad directory reorganization (decision A3).

### 2. Additive task assessment contract

A new shared function (provisionally `assessTask()`) returns a versioned assessment. Story 0016 defines the field names and types. This ADR fixes the content:

- **Task type:** the requested operation family. This is today's intent.
- **Reasoning demand:** how much deliberation the task needs, independent of its breadth.
- **Scope:** single, multi-step, or multi-component breadth. This is today's scope signals.
- **Risk:** the set of engaged risk categories (security, data loss, correctness, concurrency, distributed system), with the existing engagement rules (Story 0015).
- **Context dependency:** whether the request needed context, and whether context was resolved, unavailable, or partial.
- **Confidence and uncertainty sources:** an explicit reason when the engine abstains or lowers confidence, such as missing context, conflicting evidence, unsupported language, or insufficient evidence.
- **Level:** the six-level compatibility projection, computed from the dimensions by one shared function.

Intrinsic complexity is **not** a separate dimension: it would mostly duplicate reasoning demand plus scope. The assessment carries no raw text, no provider value, and no platform value.

During the transition, `classify()` keeps its current signature and semantics. The level projection of `assessTask()` must equal `classify()`'s result on the same input. A projection-equivalence test over the invariant suite and both regression corpora checks this. The projection may diverge only through a separately approved Story that states the behavior change for both platforms.

### 3. Shared context representation with explicit availability

The assessment accepts a context object that each adapter fills only from supported native contracts:

| Layer | Content | Default when not supplied |
|---|---|---|
| Request | Current submitted text (required) | — |
| Conversation | Bounded prior messages (role and text excerpt; tool activity flagged, not reproduced) | `unavailable` |
| Turn | `initial`, `continuation`, or `unknown` | `unknown` |
| Attachments | `none`, `present`, or `unknown` | `unknown` |
| Active task | Reserved: a task or Story reference, if a platform ever exposes one reliably | `unavailable` |
| Execution | Reserved: tool or continuation state, where a contract supports it | `unavailable` |

Rules:
- Every layer states its availability: `provided`, `partial` (with a reason such as `truncated` or `compacted`), or `unavailable`. Missing context is never inferred as "none needed".
- Adapters supply only what a supported native contract provides reliably. They never fabricate, summarize, or reconstruct context.
- When missing context prevents a reliable assessment, the engine lowers confidence or abstains. It must remain functional with the request layer alone.
- Bounds stay at today's limits (at most 4 prior messages, 2 KB each, 8 KB total) until an approved Story changes them.
- Context is processed in memory for one assessment only. It is never persisted, logged, displayed, projected over RPC, or sent anywhere.
- Platforms may differ in what they provide. A platform that provides less must not be mistaken for a limitation of the engine, and the engine must not be restricted to the lowest common denominator.

Current platform facts (to be re-verified by the implementing Story):

| Capability | OpenCode (host 2.4.2) | Claude Desktop (Claude Code 2.1.330) |
|---|---|---|
| Current request | Correlated text-only user message | Digest-correlated `turn.start` text |
| Prior messages | Cumulative transcript at the `context` hook (available, unused) | `$.session.messages()`: declared in 2.1.306; must be verified on 2.1.330 before use |
| Turn kind | Continuations re-enter the `context` hook | Continuations are later `turn.step`s of the same `turnId` |
| Attachments | Non-text parts make the turn ineligible | `prompt.submit` `attachments` flag (presence only) |
| Compaction | Transformed histories unqualified | API form returns the compaction summary in place |

### 4. Deterministic universal baseline

`assessTask()` is deterministic, local, and dependency-free. It requires no paid inference, GPU, backend, database, provider subscription, or platform-specific semantic capability. A future semantic or LLM-assisted enhancement may only be:
- an optional layer, separately approved and evaluated for portability on both platforms, resource use, privacy, and graceful degradation;
- unable to make the baseline unusable when absent.

Additional LLM inference is excluded from the baseline. Local semantic enhancement is deferred until evaluation establishes the limits of the contextual deterministic engine.

### 5. Provider policies migrate separately

Each provider policy keeps consuming the level projection until a provider-specific Story migrates it to assessment dimensions. That Story owns its own mapping, evaluation, and owner gate. Provider model identifiers and effort values appear only in provider-policy modules. No cross-provider effort equivalence is assumed. ADR 0001's guards remain in force: exact targets, the owner allowlist, the context guard, and the never-Fable, never-`max` rule.

### 6. Generic, conservative language handling

Corpus-specific language keywords are replaced by a generic rule. A request without supported-language operation evidence abstains (`UNSUPPORTED_LANGUAGE` or `INSUFFICIENT_EVIDENCE`) and is never guessed. French, English, and mixed French–English requests stay supported. Any new language requires an approved Story with invariant coverage.

### 7. Shared, layered evaluation

Evaluation stays common to both platforms and measures four things separately:
1. **Task understanding:** each assessment dimension against provider-independent reference annotations, plus the invariant and projection-equivalence suites.
2. **Provider model selection quality:** per provider.
3. **Provider effort selection quality:** per provider.
4. **Platform execution correctness:** `npm run qualify:claude`, and OpenCode's existing regression checks and server qualification where authorized.

The V1.2 and Story 0012 corpora remain immutable regression guardrails, not accuracy evidence. The exposed V1.2 held-out partition is not tuned against. Every task-understanding change states its impact on OpenCode AUTO, OpenAI ADVISOR, Claude effort-only, and Claude profile routing.

### 8. Architecture review requirement

Every Story under this ADR identifies:
- its shared, provider-specific, and platform-specific responsibilities;
- the native capabilities it requires;
- its behavior when they are unavailable;
- its compatibility implications for existing users.

A shared core data type for context or assessment is a pure contract, not an adapter framework. ADR 0001 decision 10 (no generic adapter framework) stands.

### 9. Unchanged invariants

ADR 0001 remains in force:
- MANUAL never classifies or changes settings.
- ADVISOR recommends only.
- AUTO is explicit opt-in, request-scoped, exact-target-qualified, and never persistent.
- Errors and uncertainty preserve the original request.
- No prompt persistence or transmission.
- No backend, database, persistent telemetry, external inference, or new dependency without demonstrated need and separate approval.

## Consequences

**Positive**
- One shared improvement benefits both platforms. Each platform contributes richer context where its native contracts allow.
- Policies gain the inputs needed to choose model and effort independently, without forcing any provider to change before it is evaluated.
- Explicit context availability makes abstention honest and lets continuations and approvals be assessed where context exists.
- The projection-equivalence test lets the contract land with zero behavior change, then attributes later behavior changes to specific Stories.

**Negative and risks**
- There are two result shapes to maintain during the transition (`classify()` and `assessTask()`), plus an equivalence test.
- Reading conversation context widens the privacy surface. It stays volatile and bounded, but each adapter's extraction needs its own review and qualification.
- Claude's transcript API is early access and unverified on the pinned runtime. Contract drift must fail open to `unavailable`.
- More dimensions invite more lexical rules. The invariant suite and generality rules from Story 0015 continue to apply.
- Reasoning demand is not measured today, so its first definition is a hypothesis that needs evaluation.

**Neutral**
- Directory layout changes only as modules are touched. The import rule, not folder names, defines the boundary.

## Transition plan (each step separately authorized)

1. **Story 0016 — assessment contract.**
   - `assessTask()` and the context type with explicit availability; the level projection; projection equivalence; the import-boundary check.
   - The `decision-projection.ts` relocation if in scope.
   - No behavior change on either platform.
2. **Story 0017 — context-aware deterministic assessment.**
   - Interpretation of bounded conversation context: approvals, continuations, references.
   - Adapter extraction from the OpenCode transcript and from Claude `$.session.messages()` after verification on the pinned runtime.
   - A behavior change, gated, with impact stated for both platforms.
3. **Generic language handling**, inside Story 0016 or 0017, or on its own.
4. **Provider policy Stories:** one per provider, each consuming assessment dimensions with its own evaluation.
5. **Later, evidence-gated:** an independent evaluation dataset proposal, a local semantic enhancement feasibility study, and opt-in, prompt-free efficiency measurement.

## Documentation amendments (applied when this ADR is accepted)

- **`docs/architecture.md`:** add a "Task intelligence" section summarizing the three responsibilities, the assessment and context contracts, explicit availability, and the deterministic baseline. Reference this ADR from "Cross-platform evolution".
- **`AGENTS.md`, Architecture and decisions:** add the bullet: "Task understanding is shared and provider-independent (ADR 0002). Task modules must not import provider-policy or adapter modules; context is supplied by adapters from supported native contracts only, with explicit availability, and is never persisted."
- **`docs/roadmap.md`:** list ADR 0002 and the transition Stories as proposed.

## Owner decisions requested

| ID | Decision | Options | Recommendation |
|---|---|---|---|
| A1 | Accept Option 2 and decisions 1–9 | Accept / amend / reject | Accept |
| A2 | Dimension set | (a) task type, reasoning demand, scope, risk, context dependency, confidence/uncertainty, plus the level projection; intrinsic complexity excluded; (b) amend | (a) |
| A3 | Layering enforcement | (a) import rule plus automated check now; move modules only when touched; (b) reorganize `src/core/` in Story 0016 | (a): avoids a broad refactor |
| A4 | Transition compatibility | (a) keep `classify()` unchanged and require projection equivalence until a Story explicitly changes behavior; (b) allow projection changes inside Story 0016 | (a) |
| A5 | Context privacy boundary | (a) bounded, volatile, in-memory, one assessment, never persisted or displayed; each adapter's extraction approved in its own Story; (b) amend | (a) |
| A6 | Language handling | (a) generic abstention without supported-language operation evidence; corpus-specific keywords removed; (b) keep current keywords | (a) |
| A7 | Documentation amendments | (a) apply on acceptance as a documentation-only change; (b) defer to the Story 0016 change set | (a): they constrain upcoming work |

## Decision record

- **2026-12-08:** drafted at the owner's request.
- **2026-12-08:** the owner accepted this ADR with the recommended option for every decision:
  - **A1:** Option 2 and decisions 1–9.
  - **A2 (a):** the dimension set, with intrinsic complexity excluded.
  - **A3 (a):** the import rule plus an automated check; modules move only when touched.
  - **A4 (a):** `classify()` unchanged, with projection equivalence until a Story explicitly changes behavior.
  - **A5 (a):** context bounded, volatile, in memory, for one assessment, never persisted or displayed; each adapter's extraction approved in its own Story.
  - **A6 (a):** generic language abstention; corpus-specific keywords to be removed.
  - **A7 (a):** documentation amendments applied on acceptance.

  The amendments to `docs/architecture.md`, `AGENTS.md`, and `docs/roadmap.md` were applied in the same documentation change. Acceptance authorizes no implementation: Story 0016, Story 0017, and the provider policy Stories each require their own proposal and owner gates.
