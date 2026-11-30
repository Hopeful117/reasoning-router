# Architecture overview

## Initial boundaries

The initial design separates policy from platform-specific request handling:

- **Core classification (implemented; Story 0002):** a pure provider-independent classifier with six reasoning levels and a separate discriminated uncertain result. It does not depend on OpenCode SDK types.
- **Provider policy/mapping (Story 0003):** exact-route capability-backed translation of a classified level to an effort; all preservation decisions leave the original options unchanged.
- **OpenCode adapter:** connects Story 0002 classification to the primary `session.context` hook for the exact OpenAI-direct `openai / gpt-6-luna` route. It is an unactivated development capability, not an active configuration.
- **Observability:** the PoC's temporary local lifecycle diagnostics were removed after owner-led validation; production observability remains future work.

The platform-neutral core in `src/core/classification.ts` applies a bounded bilingual rule tree, including bounded negation handling and ASCII/typographic quote boundaries, and does not perform provider mapping. Its lexical rules are intentionally compact heuristics, not a calibrated model; ambiguous or unsupported evidence can remain uncertain. Story 0003 uses no per-turn cache or hook-to-hook transfer. The adapter routes only a primary callback whose supplied transcript has exactly one identified text-only user message; it never infers the latest message from a multi-message transcript. The inspected evidence does not prove that all existing-conversation follow-ups must arrive as multi-message arrays, so reliable follow-up exclusion is unestablished. Initial and later calls in one turn may receive different efforts.

The initial capability table is based on the exact `openai / gpt-6-luna` catalog entry at OpenCode host `2.4.2` source commit `fc31a485317970bcf6be7b431a9830aaef875731`, with `@opencode/plugin` `2.4.0` and `@opencode/ai` `2.4.0`. All six mappings also have synthetic test coverage. Desktop diagnostics observed native hook registration/execution and adaptive hook-option mutation/preservation. The hook runs before downstream provider-option resolution: an absent `reasoningEffort` at `session.context` does not establish that the selected Desktop variant was absent. Effective outgoing effort and final option precedence remain unevaluated; serialization, provider acceptance, and actual reasoning behavior remain unverified. Do not generalize to other model aliases, routes, providers, endpoints, or host versions.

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
- A decision is made only for a callback with the adapter's exact one-user-message shape; the host's reliable current-turn identity for existing-conversation follow-ups is not established. Ambiguous/multi-message turns preserve options. No cache or cross-hook state exists.
- An `uncertain` classifier result is not a reasoning level; future routing preserves the original selected effort.
- Classification and capability failures preserve the original request.
- Auxiliary requests are not hooked. Multi-message continuations preserve options; Code Mode continuation behavior was not runtime-evaluated, and consistent per-turn effort is not claimed.

## User control — Gate 1 and Gate 2 approved

[Story 0004](stories/0004-auto-manual-controls.md) implements explicit session-scoped AUTO/MANUAL mode. MANUAL is represented by absence from a bounded process-local AUTO-session set (maximum 128); reload resets all sessions to MANUAL. The server command is `reasoning-router`; GUI/TUI palette actions call it through the supported session-command API and are intended to provide transient result feedback. MANUAL bypasses classification and routing without changing request options; AUTO delegates to Story 0003 unchanged. A persistent mode indicator is deferred. Server command behavior passed isolated runtime qualification. Desktop palette discovery was observed, but the required success notifications failed. TUI plugin activation remains blocked and its actions/feedback were not evaluated. Native UI feedback is deferred, not accepted as passed; packaged Release behavior is not established. Permanent installation is not authorized.

## Open questions

Story 0001 established hook execution and fixed `medium` → `high` option mutation only. Story 0003 replaces that fixed override with adaptive source-level routing; it does not qualify serialization, provider acceptance, or reasoning behavior. See [Story 0001](stories/0001-opencode-native-reasoning-override-poc.md) and [Story 0003](stories/0003-adaptive-reasoning-routing.md) for evidence boundaries.

## Cross-platform evolution

Keep policy independent of platform SDK types where practical. Do not build a generic adapter framework until a second platform is implemented. Claude Code remains a possible future target only.
