# Changelog

Notable changes to Reasoning Router will be documented here. The Claude Desktop plugin (`packaging/claude-desktop/`) has its own version, independent of the npm package version in `package.json`.

## Unreleased

- Claude Desktop plugin 0.2.2 (corrective release in preparation): bundles the Story 0015 shared classifier safety corrections ([Story 0015](docs/stories/0015-shared-classifier-safety-hardening.md), PR #22). Acknowledgement prefixes no longer lower substantive requests; restructuring code or systems is no longer treated as a simple transformation; inflected destructive verbs reach the data-loss floor; audit and investigation phrasing is recognized; routine fixes are no longer treated as debugging; bare assent without context preserves the native request. Provider mappings, routing guards, configuration, and the adapter are unchanged.

## Claude Desktop plugin 0.2.1 — 2026-12-08

Git tag `claude-desktop-v0.2.1` (on `56820cc`) and [GitHub release](https://github.com/Hopeful117/reasoning-router/releases/tag/claude-desktop-v0.2.1). Built from `main` at `56820cc` and qualified with `npm run qualify:claude` on that build; installed locally and checked by the owner in Desktop with `/reasoning-router status` (no inference).

- Fix the 0.2.0 known issue: the bundled marketplace entry now describes AUTO as model and effort routing for owner-enabled Claude 5.5 targets, matching `plugin.json`.
- Metadata only: `hooks/register.js`, hooks, and types are byte-identical to 0.2.0; no behavior change. The 0.2.0 evidence boundary is unchanged.

## Claude Desktop plugin 0.2.0 — 2026-12-08 (first package release)

The owner declared this the project's first published package. It is distributed as a Claude Code plugin built from this repository (`npm run build:claude` → `dist/claude-desktop/`) and installed through a local directory marketplace. It is not published to npm or to a public plugin marketplace. Git tag `claude-desktop-v0.2.0` (on `e14f8fd`) and [GitHub release](https://github.com/Hopeful117/reasoning-router/releases/tag/claude-desktop-v0.2.0). Reference build: `main` at `e14f8fd`; reference runtime: Claude Desktop 6.28899.6 with embedded Claude Code 2.1.330.

- MANUAL (default), post-submission observational ADVISOR, and opt-in AUTO, with an `AbovePrompt` band and a display-only `/reasoning-router` command ([Story 0013](docs/stories/0013-claude-desktop-native-adapter-foundation.md)).
- AUTO routes model and effort among the exact Claude 5.5 IDs (Haiku, Sonnet, Opus) only for targets the user enables in the plugin's `userConfig` (all off by default), behind a model-switch context guard (100,000 tokens by default), with effort-only fallback on native Opus 5.5. Fable and `max` are never chosen automatically ([Story 0014](docs/stories/0014-anthropic-model-effort-routing.md)). With every target disabled it behaves like 0.1.3.
- Fail open: uncertain classification, unknown capability, or lost state preserves the native request.
- Evidence: unit tests and `npm run qualify:claude` (serialized model and effort against a local fake API, no paid inference); one owner-run Desktop turn routed to Haiku 5.5 and answered by `claude-haiku-5-5`.
- Not established: provider-applied effort, Opus and Sonnet as targets, task quality, cache and cost effects, and behavior on other Claude Code versions.
- Known issue: the bundled marketplace entry still describes AUTO as effort-only; the plugin's own description is correct.

## Before the first package release

- Initialize the project documentation, governance baseline, TypeScript tooling, and CI workflow.
- Accept Story 0001 as a partial pass after owner-led confirmation of native hook execution and request-option mutation; provider serialization and acceptance remain unverified.
- Retain the minimal OpenCode adapter and focused regression tests; remove temporary file-based lifecycle diagnostics after runtime validation.
- Implement Story 0002's bounded, provider-independent deterministic classifier and public-contract tests; correct French negation/transformation cues, typographic quotation boundaries, complementary-operation precedence, and the uncertain confidence contract. Provider mapping, runtime routing, adapter integration, and per-turn reuse remain deferred.
- Complete Story 0003's exact-route adaptive effort mapping and conservative primary-hook integration; owner accepted with documented limitations. Desktop hook registration/execution and hook-option mutation/preservation were observed. Effective outgoing effort, serialization, provider acceptance, actual reasoning behavior, reliable existing-conversation follow-up exclusion, and Code Mode continuation behavior remain unverified or unevaluated.
- Close Story 0004 as ACCEPTED WITH DOCUMENTED LIMITATIONS: isolated server transitions, isolation, invalid command rejection, and volatile reset passed; Desktop palette discovery was observed but success notifications failed; TUI automation feasibility was demonstrated but plugin activation remained blocked. TUI actions/feedback are not evaluated, packaged Release qualification is not established, and permanent installation is not authorized. See the Story for evidence and the revised proposed roadmap.
- Stories 0005–0012: provider qualification suspended (0005); conversation and turn awareness, classification calibration, classifier improvements, native OpenCode UI, deterministic OpenAI Advisor, and reproducible classification regression delivered within their documented limits; native OpenAI model selection suspended (0010). See the [roadmap](docs/roadmap.md).
- Claude Desktop plugin 0.1.0–0.1.3 (Story 0013): local installations for owner verification, not releases.
