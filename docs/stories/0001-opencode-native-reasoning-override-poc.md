# Story 0001 proposal — OpenCode Native Reasoning Override Proof of Concept

**Status:** Proposal only — not approved for implementation.
**Phase:** 2 — Native reasoning override proof of concept.

## Objective

Establish whether the OpenCode host actually serializes a plugin-modified reasoning effort into the provider request while preserving the user's selected model and provider.

## Proposed scope

1. Inspect the host source matching the intended OpenCode target and the corresponding plugin SDK declarations.
2. Trace request option precedence from configured provider/model defaults and selected variant through plugin hooks, protocol lowering, and provider request construction.
3. Inspect the relevant OpenAI and Anthropic provider paths and identify model-specific constraints.
4. Identify reliable correlation for one user turn, tool continuations, subagents, and concurrent sessions.
5. Determine whether an explicit manual variant can be distinguished from a default.
6. Define the smallest safe runtime proof. Execute it only with owner authorization; do not use paid inference or modify active OpenCode configuration without separate authorization.

## Success criteria

- Evidence identifies exact host and SDK versions, symbols, source locations, and relevant limitations.
- A minimal request-specific override is shown to reach the provider serialization boundary.
- The selected provider and model remain unchanged.
- Unsupported models and hook/classification failures preserve the original request.
- Per-turn isolation and applicable continuation behavior are demonstrated or explicitly documented as unresolved.
- Requested effort is distinguished from serialized and provider-accepted behavior.
- No permissions, tools, user prompt text, persistent global configuration, or governance behavior is changed.

## Explicit non-goals

- Implementing classification or the Reasoning Router core.
- Shipping AUTO/MANUAL controls or UI.
- Provider/model switching.
- Paid model requests, broad integration tests, runtime harness infrastructure, or production readiness claims.
- Claude Code integration.

## Approval gate

This document is a proposal, not an Engineering Story approved for implementation. The owner must approve scope and any required runtime experiment before work starts.
