# Contributing

Reasoning Router is in initial development. A deterministic classifier, exact-route adaptive router, and AUTO/MANUAL controls are implemented as an unactivated development capability; runtime/provider behavior remains unverified. Please discuss substantial product or architecture changes before investing in implementation.

## Local setup

Requirements: Git, Node.js 26.x for the initial development baseline, and npm.

```sh
git clone https://github.com/Hopeful117/reasoning-router.git
cd reasoning-router
npm ci
npm run typecheck
npm test
npm run build
```

Use `npm ci` to honor the committed lockfile. Do not commit credentials, local OpenCode configuration, generated files, or `node_modules`.

## OpenCode runtime qualification

The bounded OpenCode 2.4.2 server integration proof is run with:

```sh
npm run test:integration:server
```

It requires the installed compatible runtime at `/opt/OpenCode/resources/opencode-cli`, or an explicit compatible binary path via `OPENCODE_242_BIN`. The runner verifies the binary reports exactly `opencode v2.4.2`; it does not search `PATH` or fall back to the shell `opencode`. Each scenario uses disposable HOME/XDG roots, a credential-free environment, a loopback server, and native project-local plugin loading; proof-owned server process groups and temporary roots are cleaned up. The test-only state observer instruments a disposable source copy because no supported mode-state read API exists. It does not change production behavior or establish provider-hook behavior.

### Story 0005 provider qualification

The Increment A preflight runner is invoked with:

```sh
npm run test:integration:provider
```

It requires Node.js 26.x, the exact OpenCode 2.4.2 runtime at `/opt/OpenCode/resources/opencode-cli` (or `OPENCODE_242_BIN`), the installed `@opencode/plugin` and `@opencode/client` SDKs at 2.4.0, Bubblewrap (`/usr/bin/bwrap` or `BWRAP_BIN`), and `iproute2` (`/usr/sbin/ip` or `STORY0005_IP_BIN`). The runner starts itself in Bubblewrap's unprivileged `--unshare-net` namespace, verifies the namespace differs from the host, checks that only loopback and no external routes are visible, and tests a local loopback exchange before starting OpenCode. The project override uses the supported `providers.openai` config key and a dummy local API key; no provider or external network request is made. The bounded endpoint only records allowlisted serialized fields and returns a fixed OpenAI Responses SSE completion; temporary evidence and roots are removed during cleanup.

**Current result: blocked before any provider request.** The original runner used the wrong singular `provider` config key; this was corrected to `providers`. Catalog-only diagnostics in the existing network namespace confirm the corrected project config is loaded, but the runtime still exposes neither OpenAI in `provider.list` nor `gpt-6-luna` in `model.list`. No prompts were submitted. The public model-list API is the enabled/available model list, not the unfiltered catalog; why the configured provider remains unavailable is UNKNOWN. Runtime capabilities/variants, serialization, transport selection, MANUAL/AUTO behavior, and Increment B are NOT EVALUATED. Stop for owner review; do not treat this as provider-observed evidence or attempt environment expansion.

For catalog-only diagnostics (no prompts), run `node --experimental-strip-types scripts/story0005-provider-proof.mjs --catalog-only`. It compares an isolated offline-default startup with a dummy-key/loopback-baseURL startup and reports only provider/model availability plus target reasoning metadata if returned. The diagnostic confirms project config visibility through the native config API but does not inspect private cache contents or owner authentication files.

The separate Story 0004 TUI proof is run with:

```sh
npm run test:integration:tui
```

It uses the same compatible runtime and isolated-server boundary, plus `tmux` PTY and rendered-screen capture. The runner requires an explicitly selected Bun 1.4.5 JS host for the remote TUI process: set `OPENCODE_QUALIFICATION_BUN` to an absolute Bun 1.4.5 executable path. In the qualifying environment it was installed outside the repository and normal OpenCode configuration at `$HOME/.cache/opencode-qualification/bun-v1.4.5/bun`; the runner sets `OPENCODE_BUN` only for its isolated TUI process and verifies the exact version. The TUI currently remains blocked: both repeated runs discovered the local Reasoning Router entry in the native plugin manager, but it remained `inactive, local` after the automated activation attempt, and the palette actions were absent. TUI command execution and feedback assertions are `NOT EVALUATED`; the runner exits nonzero. Stop rather than expanding into upstream rebuilding/patching or substantial infrastructure. TUI evidence does not qualify Desktop behavior. Both qualification commands are local runtime experiments, not provider-observed routing evidence.

## Conventions

- Use strict TypeScript and keep platform-specific APIs at adapter boundaries.
- Keep changes focused, deterministic where possible, and fail open.
- Preserve the selected model/provider and avoid persistent configuration changes.
- Do not transmit or persist raw prompts for classification.
- Avoid adding dependencies without a clear need and a review of version, license, and security posture.
- Do not advertise unverified provider support or measured benefits.

## Issues and pull requests

Use the issue templates for bugs and feature proposals. For substantial changes, first agree on scope and acceptance criteria in an Engineering Story. Include motivation, relevant constraints, tests, and documentation changes in pull requests.

Pull requests should be focused, pass CI, describe behavior and limitations, and identify any runtime validation performed. Do not claim provider-side behavior based solely on a requested hook option.

Contributions are reviewed by maintainers before merge. Submission does not guarantee acceptance or a release.
