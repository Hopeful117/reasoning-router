# Architecture overview

## Initial boundaries

The initial design separates policy from platform-specific request handling:

- **Core classification (implemented; Story 0002):** a pure provider-independent classifier with six reasoning levels and a separate discriminated uncertain result. It does not depend on OpenCode SDK types.
- **Provider policy/mapping (deferred):** capability-aware translation of a classified level to an effort; uncertain results preserve the original effort. This is not part of Story 0002.
- **OpenCode adapter:** a fixed-effort PoC exists for OpenAI GPT-6 Luna; the general adapter behavior remains future work.
- **Observability:** the PoC's temporary local lifecycle diagnostics were removed after owner-led validation; production observability remains future work.

The platform-neutral core in `src/core/classification.ts` applies a bounded bilingual rule tree, including bounded negation handling and ASCII/typographic quote boundaries, and does not perform provider mapping. Its lexical rules are intentionally compact heuristics, not a calibrated model; ambiguous or unsupported evidence can remain uncertain. Per-user-turn reuse is a product objective but is deferred from classifier acceptance: the pinned host exposes a turn message ID at `session.prompt`, while `session.context` is per model call; metadata can cross the hooks but is persisted with the session message. A volatile cache would need separate lifecycle and eviction design. The fixed PoC is not a verified serialized-provider integration.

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
- An `uncertain` classifier result is not a reasoning level; future routing preserves the original selected effort.
- Classification and capability failures preserve the original request.
- Primary agent-loop work and auxiliary requests (compaction, title, transient generation) are handled deliberately rather than conflated.
- Tool continuations should remain consistent with their originating turn, subject to proof against the actual host lifecycle.

## Open questions

The fixed PoC targets the OpenAI-direct GPT-6 Luna record (`openai` / `gpt-6-luna`) using the primary `session.context` hook. Owner-led diagnostics confirmed hook entry and mutation of request-scoped `reasoningEffort` from `medium` to `high`. Serialized provider output and provider acceptance remain unverified. See [Story 0001](stories/0001-opencode-native-reasoning-override-poc.md) for evidence boundaries and limitations, and [the report availability note](feasibility/README.md).

## Cross-platform evolution

Keep policy independent of platform SDK types where practical. Do not build a generic adapter framework until a second platform is implemented. Claude Code remains a possible future target only.
