# ADR 0001 — Claude Desktop as the second first-class platform

**Status:** ACCEPTED — owner decision 2026-12-08 (documentation amendments apply with the Story 0013 implementation change set)
**Date:** 2026-12-08
**Deciders:** Project owner (accepted 2026-12-08); drafted by an AI agent
**Related:** [Claude Desktop native feasibility](../feasibility/claude-desktop-native-feasibility.md), [Story 0013](../stories/0013-claude-desktop-native-adapter-foundation.md)
**Reference runtime:** Claude Desktop 6.28899.6, embedded Claude Code 2.1.330, Agent SDK 0.3.330

## Context

Reasoning Router began with OpenCode. Several current documents treat Claude Code as a future possibility and fix some invariants that a second platform would break:

| Source | Current restriction |
|---|---|
| `AGENTS.md`, Architecture and decisions | "OpenCode is the first platform… do not introduce a general integration framework before a second platform exists." "Claude Code is a future possibility, not current support." |
| `docs/architecture.md`, Invariants | "The selected provider and model remain unchanged." |
| `docs/architecture.md`, Cross-platform evolution | "Claude Code remains a possible future target only." |
| `docs/product-vision.md` | Principle 1 "OpenCode first"; scope boundary "OpenCode is the only current target… no model/provider switching is part of the initial product." |
| `docs/roadmap.md`, Phase 11 | "Future Claude Code Adapter — Exploratory proposal." |
| `README.md`, Platforms | "Claude Code: planned future integration; not currently supported." |

The owner has directed that the Code tab of Claude Desktop become a first-class platform alongside OpenCode. The feasibility assessment found that the installed Claude Code 2.1.330 mod API offers native extension points: `session.start`, `command.run`, `prompt.submit`, `turn.start`/`turn.step`/`turn.complete`, and `ui.render` with `AbovePrompt` and `Pane`. These include a positive turn identity and a documented request-scoped `effort`/`model` rewrite at `turn.step`. Desktop is an SDK host that draws its own composer, so the API does not expose draft text before submission.

Classification already lives in a platform-neutral core (`src/core/classification.ts`). The routing and advisor policies are OpenAI-specific. The adapter code is OpenCode-specific.

## Decision drivers

- Reuse the single deterministic classifier and its regression baseline unchanged.
- Keep each platform's SDK types inside that platform's adapter.
- Preserve working OpenCode behavior and packaging.
- Avoid speculative abstractions. Two concrete adapters do not yet justify a framework.
- Keep the existing safety posture: MANUAL by default, explicit opt-in for AUTO, fail open, local processing, no raw prompt persistence.

## Options considered

1. **Keep Claude a future possibility (status quo).** No architecture change. This contradicts the owner direction.
2. **Add Claude Desktop as a second concrete adapter beside OpenCode, sharing only the core (proposed).** Provider policies stay separate, there is no generic adapter interface, and SDK types stay at each adapter boundary.
3. **Introduce a generic platform-adapter framework first, then port OpenCode and add Claude.** This refactors working OpenCode code, invents an abstraction before two adapters exist, and widens the regression risk.
4. **Build a separate Claude product or repository.** This duplicates the classifier and splits the regression baseline.

## Decision

Adopt **Option 2**.

1. **Claude Desktop (the Code tab, through Claude Code mods) is the second first-class platform.** OpenCode remains first-class. No platform takes precedence.
2. **Classification remains provider-independent.** `src/core/classification.ts`, the Story 0012 regression corpus, the immutable baseline, and the benchmark are shared and are not forked or duplicated. A platform must not change classifier behavior for its own needs.
3. **Provider-specific policies remain separate.** OpenAI policy files are not generalized. Anthropic policy is added as its own small core module with its own explicit, exact capability records. Effort labels are not treated as equivalent across providers.
4. **Platform SDK types remain at adapter boundaries.** `src/adapters/opencode/` holds OpenCode types and `src/adapters/claude-desktop/` holds Claude Code mod types. Core modules never import either.
5. **MANUAL preserves native settings.** It is the default on every platform. It performs no classification and no request-option mutation.
6. **ADVISOR never changes inference settings.** It may classify and display a recommendation only. On Claude Desktop it is observational and runs after submission, because draft text is not available.
7. **AUTO may override supported request-scoped parameters after explicit opt-in.** An override applies only to requests the adapter positively identifies as eligible, only for exact capability-qualified targets, and only within one request (or one turn's steps). Uncertainty, unsupported targets, and errors preserve the original request. AUTO never persists global model or effort configuration.
8. **Future model selection is permitted by the architecture** as a request-scoped AUTO parameter. It requires separate owner implementation authorization (planned as Story 0014) and its own capability and cost evidence. Story 0013 implements effort only.
9. **Existing OpenCode behavior remains unchanged.** This includes the exact `openai / gpt-6-luna` effort-only route, the OpenCode invariant that the selected model is preserved, its packaging, and its tests. No OpenCode refactor is part of this decision.
10. **No generic adapter framework.** Shared code is limited to pure core functions that both adapters already call. Revisit this only if a third platform, or demonstrated duplication between the two adapters, justifies it, and record that in a new ADR.

## Consequences

**Positive**
- Claude Desktop gains native MANUAL, observational ADVISOR, and gated effort-only AUTO without duplicating the classifier.
- Claude's native `turnId` gives a stronger identity contract than OpenCode's prompt-ID registry.
- The regression baseline protects both platforms at once.

**Negative and risks**
- There are two adapters to maintain. Mod API is early access ("may change between releases without notice"), so the adapter is pinned to the reference runtime and must fail open on contract drift.
- Changing effort or model between requests may invalidate prompt-cache entries on models without per-message effort. AUTO could raise cost or latency. This is unmeasured and must not be claimed as a benefit.
- Pre-submission advice is not available on Claude Desktop 2.1.330. ADVISOR there is necessarily retrospective for the current turn.
- A classifier change now affects two platforms. Story 0012's regression gate becomes mandatory for any classifier change.

**Neutral**
- The OpenCode-specific invariant that the selected model is preserved stays in force for OpenCode. The architecture-wide invariant becomes: *AUTO changes are request-scoped, opt-in, and exact-target-qualified; MANUAL and ADVISOR never change model or effort.*

## Documentation amendments

Accepted with this ADR. Per owner decision D7 (Story 0013), they are applied in the same change set as the Story 0013 implementation, not before. Until then, `AGENTS.md`, `docs/architecture.md`, `docs/product-vision.md`, and `README.md` are intentionally unchanged.

- **`AGENTS.md`, Architecture and decisions:** replace the first and last bullets with:
  - "OpenCode and Claude Desktop (Claude Code mods) are first-class platforms (ADR 0001). Keep classification provider-independent and policy independent of platform types. Do not introduce a generic adapter framework; share only pure core functions."
  - "Model selection is architecturally permitted as an opt-in, request-scoped AUTO parameter, but requires separate implementation authorization."
- **`AGENTS.md`, Boundaries:** add "`src/adapters/claude-desktop/`: Claude Code mod integration and mod-API mapping."
- **`docs/architecture.md`:** add a Claude Desktop adapter section. Scope the "selected provider and model remain unchanged" invariant to OpenCode and MANUAL/ADVISOR. Replace the "Cross-platform evolution" paragraph with a reference to this ADR.
- **`docs/product-vision.md`:** replace principle 1 with "Native first: integrate only through supported native extension points of each platform". Amend the scope boundary to list OpenCode and Claude Desktop. State that model switching is deferred and requires authorization.
- **`docs/roadmap.md`** and **`README.md`:** describe Claude Desktop as an in-development platform. Do not claim support until Story 0013 is accepted.

## Validation of this decision

- Story 0013 acceptance criteria require that OpenCode tests, the Story 0012 regression benchmark, typecheck, and build pass unchanged.
- Core modules must not import platform SDK types. This is checked by review and by the absence of such imports.

## Decision record

- **2026-12-08:** the owner accepted this ADR as drafted, together with Story 0013 Gate 1 and the recommended options for decisions D1–D7. Implementation authorization (Story 0013 Gate 2) has not been granted.
- **2026-12-08:** Story 0014 exercises decision 8. The owner approved its Gate 1 (options D1–D9) and authorized Gate 2: request-scoped model and effort routing among the exact Claude 5.5 IDs, bounded by an owner `userConfig` allowlist (targets off by default) and a model-switch context guard, with effort-only fallback on native Opus 5.5. No new ADR was required (Story 0014 Section 15).
