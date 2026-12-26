# AI agent working agreement

This file governs AI-assisted work in Reasoning Router. Keep process proportional to the project. The repository is authoritative for current code and Git state; do not assume DevLog registration or mandatory DevLog integration.

## Before implementation

1. Inspect the current branch, worktree, relevant files, tests, and project instructions.
2. Identify the canonical Engineering Story and acceptance criteria for non-trivial implementation. If none exists, propose one; do not invent approval or silently broaden scope.
3. Check relevant architecture documentation and ADRs. Record material uncertainty and contradictions for the owner.
4. Make a concise plan for work with multiple steps. Keep unrelated work out of scope.

## Architecture and decisions

- OpenCode and Claude Desktop (Claude Code mods) are first-class platforms ([ADR 0001](docs/decisions/0001-claude-desktop-second-platform.md)). Keep classification provider-independent and policy independent of platform types. Do not introduce a generic adapter framework; share only pure core functions.
- MANUAL and ADVISOR never change model or effort. AUTO changes are explicit opt-in, request-scoped, and exact-target-qualified, never persistent global configuration. OpenCode preserves the selected model/provider.
- Classification is planned to be deterministic, conservative, lightweight, and testable.
- Fail open: classification, capability, or routing errors preserve the original request.
- Do not rewrite user prompts or change permissions, tool execution, preflight gates, or governance.
- Document significant architectural choices as ADRs under `docs/decisions/`. ADRs should state context, options, consequences, and status. Seek human approval for significant decisions; agents do not make product or architecture decisions on the owner's behalf.
- Task understanding is shared and provider-independent ([ADR 0002](docs/decisions/0002-shared-task-intelligence-architecture.md)). Task modules must not import provider-policy or adapter modules; context is supplied by adapters from supported native contracts only, with explicit availability, and is never persisted. Deterministic classification is the universal baseline; keep `classify()` level-equivalent to the assessment projection until an approved Story changes behavior.
- Model selection is an opt-in, request-scoped AUTO parameter. On Claude Desktop, Stories 0014 and 0046 route model and effort only to exact Claude 5.5 and 5.6 targets the owner enabled in the plugin's `userConfig` (all off by default), behind a model-switch context guard, with effort-only fallback on native catalog models. Never route to Fable or `max` automatically; never bypass engine or organization model restrictions.

## Boundaries

- `src/core/`: platform-neutral policy and domain logic.
- `src/adapters/opencode/`: OpenCode-specific plugin integration and SDK mapping.
- `src/adapters/claude-desktop/`: Claude Code mod integration and mod-API mapping; `packaging/claude-desktop/` holds its static plugin files.
- `tests/`: automated tests mirroring source boundaries where useful.
- `docs/`: product, architecture, feasibility, roadmap, stories, and decisions.
- Do not create empty abstractions, placeholder implementations, or unrelated infrastructure.

## Coding conventions

- TypeScript with strict compiler settings; prefer explicit types at public boundaries.
- Keep functions small and deterministic where possible. Avoid hidden global mutable state; key any request state by reliable session/turn identifiers.
- Do not couple core policy to SDK objects. Validate inputs at adapter boundaries using existing project capabilities; do not add custom validation frameworks.
- Avoid unsupported provider-value assumptions. Model capabilities and provider semantics vary.
- Comments explain non-obvious constraints, not line-by-line behavior.

## Privacy and security

- Do not transmit prompts to an additional classifier or persist raw prompt content in the initial design.
- Never log credentials, request headers containing secrets, raw prompts, or private file contents.
- Do not weaken host permissions or bypass governance to make a test pass.
- Review dependencies for necessity, exact version, license, maintenance, and security findings. Do not force upgrades to clear audit output.
- Public repository changes must not contain user-specific paths, credentials, or unrelated proprietary code.

## Dependencies and tooling

- Use npm and a committed `package-lock.json`; pin direct dependencies exactly.
- Prefer Node built-ins and existing dependencies. Avoid backends, databases, Docker, monorepos, frontend frameworks, orchestration frameworks, and external classification services.
- Explain any new runtime dependency and its security/privacy implications.

## Testing and evidence

- Add focused automated tests for behavior changed and regression risks.
- Run relevant tests, type checking, and build before reporting completion.
- Inspect failures; do not report only exit codes.
- Distinguish static inspection, mocked tests, local runtime experiments, and provider-observed behavior.
- Distinguish requested effort, serialized request options, and provider acceptance. Never claim successful routing without evidence at the appropriate boundary.
- Do not launch/restart OpenCode, alter active configuration, or trigger paid inference unless explicitly authorized for that experiment.
- Prefer reproducible automated qualification over manual runtime procedures. For the Claude Desktop mod, run `npm run qualify:claude`: engine-level mod tests plus headless `claude -p` sessions against a local fake Messages API, with an isolated config and a dummy key, so it cannot perform paid inference. Its loopback endpoint is configuration, not enforced network isolation, and headless SDK qualification is not Desktop runtime qualification: Desktop rendering and the app's own event order still need owner-led checks. Keep its negative controls meaningful: a qualification that cannot fail proves nothing.

## Documentation

- Update product, architecture, roadmap, or security documentation when approved behavior changes.
- Capture significant decisions as ADRs. Keep Engineering Stories canonical and traceable; stories must include scope, acceptance criteria, constraints, validation, and non-goals.
- Keep public claims accurate: the project is initial development; routing/control code is an unactivated development capability, runtime/provider behavior is unverified, and benefits are unmeasured.

## Git and delivery

- Use focused changes and clear commit messages.
- Do not commit, push, merge, rebase, create pull requests, or rewrite history unless the owner explicitly authorizes that action for the current task.
- For authorized delivery, inspect the full diff, remote, branch, and working tree first. Never force-push or overwrite existing work.
- Report changed files, validation evidence, uncertainties, blockers, deviations, and any owner decision needed.

## Story lifecycle and Definition of Done

An implementation Story proceeds through proposal, owner approval, implementation, validation/review, and human acceptance. Do not implement a proposal merely because it is written down.

Definition of Done:

- Approved scope and acceptance criteria are met.
- Focused tests, typecheck, and build pass, or failures are explicitly explained.
- Relevant security/privacy and compatibility implications are reviewed.
- Documentation matches behavior and claims remain evidence-based.
- Full diff and Git state are reviewed; no unauthorized files or artifacts are included.
- Completion report states what was and was not validated.
