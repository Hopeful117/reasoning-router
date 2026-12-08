# Reasoning Router

Adaptive reasoning effort routing for AI coding agents, starting with OpenCode.

> **Status: initial development.** Stories 0002–0004 implement a deterministic classifier, exact-route adaptive routing, and explicit AUTO/MANUAL controls. Story 0011 adds a local ADVISOR mode to the experimental ComposerPill: it recommends a static OpenAI model/effort profile from available draft text, but does not apply it. Account entitlement and Desktop runtime presentation remain unverified. Story 0009's GUI synchronization is mock-tested; Story 0004's required Desktop success notifications failed to appear and that limitation remains unresolved; TUI plugin activation is blocked. The plugin is not permanently installed. Story 0013 adds an in-development Claude Desktop mod adapter (MANUAL, post-submission ADVISOR, opt-in effort-only AUTO for `claude-opus-5-5`); it is covered by unit tests and by a reproducible local qualification (`npm run qualify:claude`, which observes the serialized effort against a fake API, without paid inference). Story 0014 (0.2.0, merged, installed locally; one live Haiku 5.5 routed turn observed in Desktop) extends that AUTO to model and effort routing among the exact Claude 5.5 IDs for targets the owner enables in the plugin's configuration (all off by default), behind a context guard; its serialized model and effort are qualified the same way. Provider behavior is not evaluated. Packaged Release qualification, provider serialization/acceptance, actual reasoning behavior, quality, latency improvement, and token savings are not established.

Reasoning Router explores how an AI coding agent can select an appropriate reasoning effort for a request's complexity, ambiguity, scope, and risk—without switching the model or provider chosen by the user.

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
- **Claude Desktop (Code tab):** second first-class platform per [ADR 0001](docs/decisions/0001-claude-desktop-second-platform.md); in initial development under [Story 0013](docs/stories/0013-claude-desktop-native-adapter-foundation.md) and not currently supported for use. A Claude Code mod built with `npm run build:claude` into `dist/claude-desktop/`. Its band and commands were observed in Desktop (0.1.0). `npm run qualify:claude` verifies the engine hook chain and, through headless `claude -p` sessions, the serialized request options against a local fake API. That is not Desktop runtime qualification: 0.1.3 correlation inside the Desktop app and its band rendering need an owner-led check. Provider-side effect, cache, latency, and cost effects are unverified. AUTO changes effort only, for `claude-opus-5-5` only, and never the model.

## Privacy and safety

The initial design is local and deterministic: no additional classification service, no raw prompt persistence, no model/provider switching (model selection is deferred and requires separate authorization), and no changes to permissions, tools, or engineering governance. If classification, capability detection, or routing fails, preserve the original request.

The project distinguishes the effort it requests from options serialized into a provider request and behavior accepted by the provider. A successful hook call alone is not evidence of effective provider-side routing.

## Architecture

See [architecture](docs/architecture.md), [product vision](docs/product-vision.md), and [roadmap](docs/roadmap.md). Platform-specific SDK types should stay at adapter boundaries where practical, without introducing a general integration framework before a second platform exists.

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
