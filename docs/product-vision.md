# Product vision

## Purpose

Reasoning Router is an independent, lightweight plugin intended to adapt an AI coding agent's reasoning effort to the complexity, ambiguity, scope, and risk of each user request.

## Intended outcomes

- Reduce unnecessary reasoning token consumption and inference latency.
- Preserve sufficient reasoning for complex engineering work.
- Reduce manual variant selection.
- Preserve the user's selected model and provider unless the user explicitly opts in to model-selection AUTO (Claude Desktop, enabled targets only).
- Keep explicit user control and fail safely.

These are goals, not measured outcomes or current features.

## Product principles

1. **Native first.** Integrate only through supported native extension points of each platform.
2. **Request-scoped.** Do not mutate persistent global model configuration.
3. **Conservative.** Unknown and ambiguous cases may retain the original reasoning configuration.
4. **Fail open.** Errors leave the original model request intact.
5. **User controlled.** Automatic routing must be disableable and should not silently override an explicit manual choice.
6. **Private by default.** Initial classification is deterministic and local; raw prompts are not persisted or sent to an additional classifier.
7. **Governance preserving.** Do not alter prompts, permissions, tool execution, preflight gates, or repository contents as a routing side effect.
8. **Evidence based.** Requested settings, serialized provider options, and provider-accepted behavior are separate facts.

## Scope boundaries

OpenCode and the Claude Desktop Code tab are the targets ([ADR 0001](decisions/0001-claude-desktop-second-platform.md)); the Claude Desktop adapter is the first released package (plugin 0.2.0, 2026-12-08). No backend, database, or external classification service is part of the product. Model switching exists only in Claude Desktop AUTO, among exact Claude 5.5 targets the user enabled; OpenCode never switches the model.
