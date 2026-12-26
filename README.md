# Reasoning Router

Adaptive reasoning effort routing for AI coding agents, starting with OpenCode.

> **Status: initial development; first package released.** The first package is the **Claude Desktop plugin 0.2.0** (2026-12-08, see [CHANGELOG](CHANGELOG.md)): MANUAL by default, observational ADVISOR, and opt-in AUTO that routes model and effort among the exact Claude 5.5 IDs for targets you enable (all off by default). It is built from this repository and installed through a local marketplace; it is not on npm or a public marketplace. Its serialized model and effort are qualified against a local fake API (`npm run qualify:claude`, no paid inference), and one live Desktop turn was routed to Haiku 5.5 and answered by `claude-haiku-5-5`. On OpenCode, Stories 0002–0004 implement a deterministic classifier, exact-route adaptive routing, and explicit AUTO/MANUAL controls, extended by Stories 0009 and 0011; this adapter remains an unreleased development capability. Story 0004's required Desktop success notifications failed, TUI plugin activation is blocked, and the npm package is not published. The plugin is not permanently installed in OpenCode. Corrective release 0.2.2 bundles the Story 0015 shared classifier safety corrections. Story 0016 adds a shared, versioned task-assessment contract. Plugin **0.3.0** (2026-12-09) bundles Story 0017: both adapters supply bounded, volatile conversation context, so follow-ups such as approvals are assessed from the task they continue (on OpenCode this remains an unreleased development capability). Plugin **0.3.1** (2026-12-09) bundles Story 0018: a generic French–English language gate replaces corpus-specific language keywords, so requests in other languages abstain instead of being guessed. Story 0019 (merged, assessment-only) gives the shared assessment's reasoning demand precise semantics for provider policies; the Anthropic policy has consumed it since 0.4.0 (Story 0021) and the OpenAI policies since Story 0022. Plugin **0.3.2** (2026-12-09) bundles Story 0020, which corrects bounded level-projection defects on both platforms, such as mechanical renames, criteria-free comparisons, and approvals of higher-level tasks. Plugin **0.4.0** (2026-12-09) bundles Story 0021, which makes Claude Desktop AUTO and ADVISOR choose model and effort from separate assessment dimensions: effort from reasoning demand, model from capability need. Plugin **0.5.1** (2026-12-10) adds `/reasoning-router help` and is the first release with Story 0023 (0.5.0 was a release candidate and was never tagged or released): opt-in, volatile, session-only observation of routed turns through `/reasoning-router observe on|off`, with counts shown by `status` and no routing change. Plugin **0.6.1** (2026-12-10) bundles Story 0024 Increment 1 and Story 0025: a one-row band and a native pane. Plugin **0.6.2** (2026-12-10) bundles Story 0026: Overview, Efficiency and Activity sections in that pane. Plugin **0.6.3** (2026-12-10) bundles Story 0029: a short choice of a numbered option resolves to the prior request, and the effort-only fallback covers native Opus, Sonnet and Haiku 5.5. Plugin **0.6.4** (2026-12-10) bundles Story 0030: approvals that name the proposed action resolve to the prior request. Plugin **0.7.0** (2026-12-26) bundles Stories 0035 to 0042: short follow-ups keep the prior task when command or empty rows sit in between, and an experimental semantic comparison (`semanticShadow`), off by default, never changes routing. Plugin **0.8.0** (2026-12-26, the latest release) bundles Stories 0044 and 0046: AUTO supports Opus 5.6 and Sonnet 5.6, and an experimental option (`semanticRouting`), off by default, lets a Haiku 5.5 assessment raise the reasoning demand. Story 0022 (unreleased) applies the same dimensional approach to the OpenAI policies on OpenCode: AUTO effort follows reasoning demand with an engaged-risk floor, and ADVISOR's recommended model follows capability need; OpenCode runtime behavior is not qualified. Provider-applied effort, reasoning behavior, quality, latency, and token savings are not established for either platform.

Reasoning Router explores how an AI coding agent can select an appropriate reasoning effort for a request's complexity, ambiguity, scope, and risk. On OpenCode it never switches the model or provider chosen by the user; on Claude Desktop, AUTO may also switch among Claude 5.5 models, but only to targets the user explicitly enabled.

## Why

Routine requests may not need the same reasoning budget as a complex architectural or high-risk engineering task. Manually choosing a model variant adds friction; always choosing a high setting may add avoidable latency and token use. The project aims to find a conservative, measurable balance while keeping users in control.

## Concept

```mermaid
flowchart LR
  U[User request] --> A[Platform adapter]
  A --> C[Local deterministic classifier]
  C --> P[Capability-aware policy]
  P -->|supported and confident| R[Request-scoped effort override]
  P -->|unknown or unsupported| F[Preserve original request]
  R --> M[Original model and provider]
  F --> M
```

Policy examples—not universal provider values or runtime/provider guarantees:

| Request shape | Possible policy outcome |
|---|---|
| Simple factual or mechanical request | Preserve default or choose a lower supported effort |
| Multi-step implementation with clear requirements | Choose a moderate supported effort |
| Ambiguous, broad, architectural, or high-risk request | Choose a higher supported effort |
| Unknown model capability or uncertain classification | Preserve the original request |

Actual values depend on the selected model and provider. Labels such as `low`, `medium`, `high`, `max`, and `xhigh` are not interchangeable across models.

## Modes and control

The session-scoped modes are:

- **AUTO** — adapt effort for eligible requests.
- **ADVISOR** — locally recommend a static OpenAI model/effort profile from available composer text; never apply it.
- **MANUAL** — leave the user's selected reasoning configuration unchanged.

The implementation exposes session-scoped AUTO/ADVISOR/MANUAL server and Desktop GUI actions. MANUAL is the default; AUTO is opt-in and may override the selected reasoning effort for eligible requests. ADVISOR is local and passive: its draft and recommendation do not enter RPC, and it does not change model, provider, or effort. The experimental ComposerPill displays server-confirmed mode and a bounded AUTO decision summary through a read-only snapshot RPC. GUI synchronization is mocked-test validated, but rendering, accessibility, and runtime reconnection have not been verified in Desktop. The plugin remains inactive unless explicitly configured by the owner.

## Platforms

- **OpenCode:** primary target; source implementation is limited to the exact `openai / gpt-6-luna` route and pinned host/SDK version. Story 0009's ComposerPill and server snapshot RPC are implemented; the isolated OpenCode 2.4.2 server integration verified RPC snapshots, empty invalidations, session isolation, and lifecycle reset. Desktop rendering/accessibility/reconnection remain unverified. Story 0004's required success notifications were not visible and that limitation remains unresolved. TUI plugin activation is blocked and its actions/feedback are unevaluated. Permanent installation and packaged Release qualification are not established.
- **Claude Desktop (Code tab):** second first-class platform per [ADR 0001](docs/decisions/0001-claude-desktop-second-platform.md); first released as plugin 0.2.0, latest release 0.8.0 ([Story 0013](docs/stories/0013-claude-desktop-native-adapter-foundation.md), [Story 0014](docs/stories/0014-anthropic-model-effort-routing.md)). A Claude Code mod built with `npm run build:claude` into `dist/claude-desktop/`. AUTO requests a model and effort among Haiku 5.5, Sonnet 5.5, and Opus 5.5 (and, since 0.8.0, Sonnet 5.6 and Opus 5.6, [Story 0046](docs/stories/0046-claude-5-6-models.md)) only for targets enabled in the plugin's configuration, behind a model-switch context guard, and otherwise routes effort only on those native models or preserves the request. Fable and `max` are never chosen automatically. `npm run qualify:claude` verifies the engine hook chain and the serialized request options through headless `claude -p` sessions against a local fake API; that is not full Desktop runtime qualification. Pinned to Claude Code 2.1.330; the mod API is early access and may change.

## Installing the Claude Desktop plugin

Requires Claude Desktop with Claude Code 2.1.330 (the reference runtime for 0.2.0 through 0.4.0) or 2.1.335 (the runtime on which 0.3.0 through 0.8.0 are qualified, and the qualification reference since 0.5.1; the 5.6 models need 2.1.354 or later) and a checkout of this repository. To build exactly the released version, check out the latest release tag first (`claude-desktop-v0.8.0` for 0.8.0).

```sh
npm ci
npm run build:claude
claude plugin validate dist/claude-desktop/reasoning-router
claude plugin marketplace add "$(pwd)/dist/claude-desktop"
claude plugin install reasoning-router@reasoning-router-local
```

Start a new Code tab session and run `/reasoning-router status`.

**Observation (since 0.5.1, optional).** `/reasoning-router observe on` starts volatile, session-only statistics about routed turns; `/reasoning-router observe off` stops them and clears the counters. Observation is off by default, nothing is written to disk, and it changes no routing decision. `/reasoning-router status` then shows counts with their denominators. Those counts are not savings, cost, quality, or task-success measurements: turn completion is not task success. MANUAL is the default and nothing changes until you select AUTO. To let AUTO switch models, enable `enableHaiku55`, `enableSonnet55`, or `enableOpus55` (since 0.8.0, also `enableSonnet56` and `enableOpus56`, which need Claude Code 2.1.354 or later) in the plugin's configuration, only for models available in your model picker. Disable with `claude plugin disable reasoning-router@reasoning-router-local`. The marketplace reads the build directory in place: for a stable installation, copy the build to a versioned directory outside the checkout and add that directory instead.

## Privacy and safety

The initial design is local and deterministic: no additional classification service, no raw prompt persistence, no provider switching, model switching only through Claude Desktop AUTO to targets the user enabled, and no changes to permissions, tools, or engineering governance. Opt-in exceptions exist: the Claude Desktop plugin option `semanticShadow` (from 0.7.0, off by default) sends the current request and the bounded conversation to `claude-haiku-5-5` for a comparison that never changes routing. The option `semanticRouting` (from 0.8.0, also off by default) makes the same call, and its answer may only raise the reasoning demand used for routing. If classification, capability detection, or routing fails, preserve the original request.

The project distinguishes the effort it requests from options serialized into a provider request and behavior accepted by the provider. A successful hook call alone is not evidence of effective provider-side routing.

## Architecture

See [architecture](docs/architecture.md), [product vision](docs/product-vision.md), and [roadmap](docs/roadmap.md). Platform-specific SDK types stay at adapter boundaries; the two adapters share only pure core functions, without a generic integration framework.

## Development

Requirements: Node.js 26.x (initial local reference), npm, and Git.

```sh
npm ci
npm run typecheck
npm test
npm run build
```

The repository contains classifier, adaptive-routing, mode-control, and passive Advisor implementations with focused deterministic tests. They are development capabilities, not an active OpenCode configuration. See [Story 0001](docs/stories/0001-opencode-native-reasoning-override-poc.md), [Story 0003](docs/stories/0003-adaptive-reasoning-routing.md), [Story 0004](docs/stories/0004-auto-manual-controls.md), and [Story 0011](docs/stories/0011-deterministic-openai-advisor.md) for evidence boundaries.

## Contributing

Please read [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md). Significant architectural changes require an approved decision; implementation work should be scoped through an approved Engineering Story.

## License

MIT. See [LICENSE](LICENSE).
