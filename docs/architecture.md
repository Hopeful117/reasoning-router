# Architecture overview

## Initial boundaries

The initial design separates policy from platform-specific request handling:

- **Core policy (planned):** deterministic classification, capability-aware mapping, and conservative fallback. It should not depend on OpenCode SDK types.
- **OpenCode adapter:** a fixed-effort PoC exists for OpenAI GPT-6 Luna; the general adapter behavior remains future work.
- **Observability:** the PoC's temporary local lifecycle diagnostics were removed after owner-led validation; production observability remains future work.

There is no platform-neutral classification core yet. The fixed PoC is not a verified serialized-provider integration.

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

The fixed PoC targets the OpenAI-direct GPT-6 Luna record (`openai` / `gpt-6-luna`) using the primary `session.context` hook. Owner-led diagnostics confirmed hook entry and mutation of request-scoped `reasoningEffort` from `medium` to `high`. Serialized provider output and provider acceptance remain unverified. See [Story 0001](stories/0001-opencode-native-reasoning-override-poc.md) for evidence boundaries and limitations, and [the report availability note](feasibility/README.md).

## Cross-platform evolution

Keep policy independent of platform SDK types where practical. Do not build a generic adapter framework until a second platform is implemented. Claude Code remains a possible future target only.
