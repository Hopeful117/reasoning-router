# Reasoning Router

Adaptive reasoning effort routing for AI coding agents, starting with OpenCode.

> **Status: initial development.** Story 0001's fixed-effort OpenCode PoC is accepted as a partial pass for hook execution and request-option mutation on one model. Automatic reasoning routing is not implemented; provider serialization, provider acceptance, quality, latency improvement, and token savings are not established.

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

Illustrative outcomes—not implemented or universally supported values:

| Request shape | Possible policy outcome |
|---|---|
| Simple factual or mechanical request | Preserve default or choose a lower supported effort |
| Multi-step implementation with clear requirements | Choose a moderate supported effort |
| Ambiguous, broad, architectural, or high-risk request | Choose a higher supported effort |
| Unknown model capability or uncertain classification | Preserve the original request |

Actual values depend on the selected model and provider. Labels such as `low`, `medium`, `high`, `max`, and `xhigh` are not interchangeable across models.

## Modes and control

The planned modes are:

- **AUTO** — adapt effort for eligible requests.
- **MANUAL** — leave the user's selected reasoning configuration unchanged.

These modes are proposed product behavior, not available features. User control, a safe disable path, and respect for explicit manual choices are design requirements.

## Platforms

- **OpenCode:** primary target; a narrow fixed-effort PoC exists, but the general router is not implemented.
- **Claude Code:** planned future integration; not currently supported.

## Privacy and safety

The initial design is local and deterministic: no additional classification service, no raw prompt persistence, no model/provider switching, and no changes to permissions, tools, or engineering governance. If classification, capability detection, or routing fails, preserve the original request.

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

The repository contains the Story 0001 OpenCode PoC and focused tests, but no classifier or functional adaptive router. See [Story 0001](docs/stories/0001-opencode-native-reasoning-override-poc.md) for its evidence limits.

## Contributing

Please read [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md). Significant architectural changes require an approved decision; implementation work should be scoped through an approved Engineering Story.

## License

MIT. See [LICENSE](LICENSE).
