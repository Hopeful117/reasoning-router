# Architecture overview

## Initial boundaries

The initial design separates policy from platform-specific request handling:

- **Core policy (planned):** deterministic classification, capability-aware mapping, and conservative fallback. It should not depend on OpenCode SDK types.
- **OpenCode adapter (planned):** translates OpenCode prompt/session context and model capability metadata into core inputs, then applies an eligible decision to request-scoped options.
- **Observability (planned):** report the router's requested effort without claiming provider acceptance.

No runtime modules are implemented yet. This document describes boundaries, not a verified host integration.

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

- The selected provider and model remain unchanged.
- No global model configuration is changed for an individual request.
- A decision is scoped to the correct session and user turn; no cross-session mutable singleton state.
- Classification and capability failures preserve the original request.
- Primary agent-loop work and auxiliary requests (compaction, title, transient generation) are handled deliberately rather than conflated.
- Tool continuations should remain consistent with their originating turn, subject to proof against the actual host lifecycle.

## Open questions

The Phase 2 proof of concept must resolve host/SDK compatibility, option precedence, provider serialization, manual variant detection, Code Mode continuation behavior, and plugin coexistence. The preliminary investigation is not runtime validation. See [the report availability note](feasibility/README.md) and [Story 0001 proposal](stories/0001-opencode-native-reasoning-override-poc.md).

## Cross-platform evolution

Keep policy independent of platform SDK types where practical. Do not build a generic adapter framework until a second platform is implemented. Claude Code remains a possible future target only.
