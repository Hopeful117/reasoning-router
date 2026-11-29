# Contributing

Reasoning Router is in initial development. Automatic reasoning routing is not yet implemented; please discuss substantial product or architecture changes before investing in implementation.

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
