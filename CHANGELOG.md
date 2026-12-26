# Changelog

Notable changes to Reasoning Router will be documented here. The Claude Desktop plugin (`packaging/claude-desktop/`) has its own version, independent of the npm package version in `package.json`.

## Unreleased

- [Story 0022](docs/stories/0022-multidimensional-openai-routing.md): multidimensional OpenAI routing in the OpenCode adapter, an unreleased development capability.
  - OpenCode AUTO (effort only, exact Luna route, model preserved): effort follows reasoning demand; any engaged risk keeps at least `xhigh`; `max` stays reserved for the EXPERT projection. Breadth no longer raises effort.
  - OpenAI ADVISOR: the recommended model follows capability need (deliberation base, Sol 6.2 for engaged risk, Astra 6.2 for EXPERT) and effort follows demand on that model's scale, capped at `high`. New rationale text.
  - On the V1.2 calibration and Story 0012 corpora, 12 of 115 classified records change AUTO effort and 12 change ADVISOR profile; no task with an engaged risk gets a lower AUTO effort. OpenCode runtime behavior is not qualified. The Claude Desktop plugin is unchanged (its bundle is byte-identical to 0.4.0).

## Claude Desktop plugin 0.8.0 — 2026-12-26

Bundles [Story 0044](docs/stories/0044-bounded-demand-routing.md) (PR #90) and [Story 0046](docs/stories/0046-claude-5-6-models.md) (PR #92): support for Opus 5.6 and Sonnet 5.6, and experimental demand-only semantic routing. The three new options are off by default.

- **Claude 5.6 sessions are now supported by AUTO.** In 0.7.0, AUTO preserved every turn of a session running on Opus 5.6 or Sonnet 5.6. They now get the same guards, routing and effort-only fallback as 5.5 sessions. **This applies without enabling a new option:** in AUTO, effort can change on these sessions, and a 5.5 target that is already enabled can be requested from them. MANUAL and ADVISOR still change nothing.
- **New options `enableSonnet56` and `enableOpus56`, off by default:** AUTO may request these models. When both versions of a model are enabled, 5.6 is requested first, and 5.5 is used if 5.6 fails during the session. A session already on the recommended tier keeps its own version. With both options off, 5.5 sessions route as before.
  - The 5.6 models need Claude Code 2.1.354 or later.
  - Effort levels are not recalibrated for 5.6. A turn routed from Opus 5.6 to Sonnet or Haiku runs without the earlier reasoning blocks.
- **New option `semanticRouting`, experimental and off by default:** in AUTO, a valid Haiku 5.5 assessment may raise the reasoning demand used to choose the model and effort. It never lowers it, and its scope, risks and task type are never applied. The requested model is never less capable than without the raise. `/reasoning-router status` shows the values before and after.
  - When enabled, it sends the current request and the bounded conversation to `claude-haiku-5-5`, with the same single call, 20-invocation session limit and requested 2-second deadline as `semanticShadow`. Each call counts against the user's usage, and a raised turn uses a more expensive profile. Any failure keeps the routing without the raise.
- Options that existed in 0.7.0 keep their names, meanings and defaults.
- Qualified with `npm run qualify:claude` on Claude Code 2.1.335 (reference) and 2.1.358 (local fake API, no paid inference). The fake API accepts any model, so the 2.1.335 run does not show that this version supports the 5.6 models. `semanticRouting` also gave the expected profile on 4 live requests in one headless Claude Code 2.1.358 session on 2026-12-26 (3 Haiku calls, 2 raises; PR #93).
- Owner's check in the Claude Desktop app (2026-12-26): from a native Opus 5.6 session, AUTO requested Sonnet 5.6 / medium and `claude-sonnet-5-6` answered ([Story 0046](docs/stories/0046-claude-5-6-models.md) §7).
- Not verified: Opus 5.6 as a target outside the fake API, `semanticRouting` in the app, whether the provider applied the requested effort, how often a raise happens in real use, and any gain in answer quality.
- Release record: tag `claude-desktop-v0.8.0` and [GitHub release](https://github.com/Hopeful117/reasoning-router/releases/tag/claude-desktop-v0.8.0) published (merge `8dc1cca`, PR #94). Rebuilt from a clean clone of that commit and requalified on Claude Code 2.1.335 and 2.1.358. Installed by the owner in Claude Desktop.

## Claude Desktop plugin 0.7.0 — 2026-12-26

Bundles Stories 0035 to 0042 (PRs #72 to #80). It fixes conversation context lost before short follow-ups such as "ok, do it", and adds an experimental semantic comparison that is off by default and never changes routing.

- **Context fix** ([Story 0037](docs/stories/0037-conversation-context-reliability.md), PR #74): slash-command rows, empty rows and thinking-only rows no longer push the prior request out of the window. The adapter reads 12 native rows per eligible turn (was 6) and discards the non-conversational ones before selecting entries. Entry and byte bounds are unchanged.
  - Effect on ADVISOR and AUTO: an approval that lost its context in 0.6.4 and preserved the native profile can now inherit the prior request's demand and risk, and receive a recommendation or a route.
- **Reference precision** ([Story 0040](docs/stories/0040-context-reference-precision.md), PR #77): a pronoun whose antecedent is in the same request ("Remove the flag that disables the audit log") no longer reports missing context. Such requests stay uncertain, with a different reason, so routing is unchanged on the recorded cases. The classifier is shared: this also applies to OpenCode.
- **New option `semanticShadow`, off by default** ([Story 0035](docs/stories/0035-semantic-assessment-prototype.md), [0036](docs/stories/0036-live-semantic-evaluation.md), [0038](docs/stories/0038-semantic-risk-admission.md), [0039](docs/stories/0039-semantic-uncertainty-resolution.md), [0041](docs/stories/0041-selective-semantic-activation.md), [0042](docs/stories/0042-semantic-resolution-routing-eligibility.md); PRs #72, #73, #75, #76, #78, #80): compares a Haiku 5.5 assessment with the deterministic one and shows the difference in `/reasoning-router status`.
  - When enabled in ADVISOR or AUTO, it sends the current request and the bounded conversation to `claude-haiku-5-5`. Each call counts against the user's usage and can delay the turn, with a requested deadline of 2 seconds. Calls are limited to turns where a comparison is judged useful, and to 20 invocations per session (the host may retry a failed invocation, so failures can produce more requests).
  - The comparison is never applied to routing. The Story 0036 live evaluation concluded NO-GO for integration on the design it tested; the later corrections have not been evaluated live.
  - When it is off, no auxiliary call is made. `/reasoning-router status` shows one additional line saying so.
- Qualified with `npm run qualify:claude` on Claude Code 2.1.335 (reference) and 2.1.358 (local fake API, no paid inference). The live effect of the context fix, the row shapes returned by the Desktop app, and Desktop rendering are not verified.
- Release record: tag `claude-desktop-v0.7.0` and [GitHub release](https://github.com/Hopeful117/reasoning-router/releases/tag/claude-desktop-v0.7.0) published (merge `ca881c4`, PR #85). Rebuilt from a clean clone of that commit and requalified on Claude Code 2.1.335. Installation into Claude Desktop and an owner-led runtime check are not recorded in this repository.

## Claude Desktop plugin 0.6.4 — 2026-12-10

Bundles [Story 0030](docs/stories/0030-context-reference-defects.md) (merged via PR #63): approvals that name the proposed action now resolve to the prior request.

- Requests such as "Proceed with the proposed correction", "Apply the proposed fix", "Applique la correction proposée" and "On part sur cette approche" inherit the prior request's risk, scope, reasoning demand and level floor when the nearest assistant message proposed something. Without a proposal, with partial context, or in requests longer than 10 words, they stay uncertain.
- Effect on AUTO: an approval of a high-demand proposal keeps its escalation (for example, Sonnet/high instead of Sonnet/medium for "Apply the proposed fix").
- Qualified with `npm run qualify:claude` on Claude Code 2.1.335 (local fake API).
- The same shared classifier change applies to OpenCode. The OpenCode evaluation is deferred by the owner; OpenCode routing for these phrasings is not measured in this release.
- Release record: tag `claude-desktop-v0.6.4` and [GitHub release](https://github.com/Hopeful117/reasoning-router/releases/tag/claude-desktop-v0.6.4) published (merge `3729c9d`, PR #64). Installation into Claude Desktop and an owner-led runtime check are not recorded in this repository.

## Claude Desktop plugin 0.6.3 — 2026-12-10

Bundles the Claude Desktop AUTO change of [Story 0029](docs/stories/0029-option-selection-continuation.md) (owner decision, extends Story 0014 D8). Routing for the other platforms is unchanged by this entry.

- [Story 0029](docs/stories/0029-option-selection-continuation.md) (merged via PR #60): a short choice of a numbered option the prior assistant message enumerated resolves to the prior request.
- Effort-only fallback now covers native Opus, Sonnet and Haiku 5.5 when a model switch is blocked or no target applies; other native models still preserve the request.
- Qualified with `npm run qualify:claude` (two new scenarios for native Sonnet 5.5 and Haiku 5.5) on Claude Code 2.1.335 with a local fake API. Provider acceptance of effort on these models is not verified.
- Release record: tag `claude-desktop-v0.6.3` and GitHub release published (merge `b19b81c`, PR #61). Installation into Claude Desktop and the owner-led runtime check are still pending.

## Claude Desktop plugin 0.6.2 — 2026-12-10

Bundles [Story 0026](docs/stories/0026-native-panel-ux-and-usability.md) (PR #58, merge commit `4517e36`): native panel sections. Presentation only; routing, guards, the band and OpenCode are unchanged.

- The pane has three sections, selected by in-pane buttons: Overview, Efficiency and Activity. The selected section is held in a volatile `section` state key, reset on session end.
- Efficiency shows the observation counters with their denominators, plus completions, token sums, the Story 0024 model-sequence and gap counts, and first and compacted turns. With observation off it shows the enable hint; native usage appears only there.
- Activity shows one compact, prompt-free line per completed turn, newest first, limited to ten.
- Desktop rendering was confirmed by the owner. Qualification passed on Claude Code 2.1.335 with a local fake API.

Release record: the 0.6.1 release (tag `claude-desktop-v0.6.1`, `671d83c`) carries Story 0024 Increment 1 and Story 0025 Increments A to D. Of the 0.5.x candidates, only 0.5.1 was tagged and released; 0.5.0 was not (see their entries below).

## Claude Desktop plugin 0.5.1 — 2026-12-10

Git tag `claude-desktop-v0.5.1` (on `64d1219`, PR #50) and [GitHub release](https://github.com/Hopeful117/reasoning-router/releases/tag/claude-desktop-v0.5.1). First release that contains the 0.5.0 candidate changes below.

- New `/reasoning-router help` lists every subcommand, including `observe on|off`, with one line each. It is display-only: no inference, no state change, and no routing change.
- An invalid argument now points to `help`.
- No routing policy, classifier, guard, `userConfig`, or OpenCode change.

## Claude Desktop plugin 0.5.0 — release candidate, never released

Prepared in PR #49 (merge commit `4a468ea`). It has no tag or GitHub release of its own; its changes were first released in 0.5.1.

Bundles [Story 0023](docs/stories/0023-routing-observability.md) (PR #48, merge commit `9fd5609`): opt-in, volatile routing observation for the current session. Routing is unchanged.

- New session command `/reasoning-router observe on` and `/reasoning-router observe off`. Observation is **off by default** and is never persisted.
- `/reasoning-router status` shows a session block while observation is on: observed main-loop turns, correlated, eligible, override requested, model change, effort-only, and fallback counts, each with its denominator; completions (answered, aborted, errored, refused, unknown); usage sums for reported steps; and cache read share, with turns without usage counted separately.
- The AbovePrompt band adds the observed fact for the latest turn (what the answer reported) next to the recommended and requested profiles, only while observation is on.
- MANUAL turns are not observed. Turning observation off, `/clear`, and session end clear the statistics.
- Duplicate step indices are counted once. A turn that never completes is counted as `unknown`, not as an interruption. A failure while folding statistics drops only the counters, never the response.
- Statistics are volatile and in memory only. Nothing is written to disk, and there is no telemetry or extra inference.
- The statistics report counts with denominators. They make no savings, cost, quality, or task-success claim: turn completion is not task success.
- No routing policy, classifier, guard, or `userConfig` change. Claude Code 2.1.335 is the qualification reference, and the full qualification passes on it locally (fake API, no paid inference). Claude Code 2.1.330 was not run for this release.

## Claude Desktop plugin 0.4.0 — 2026-12-09

Git tag `claude-desktop-v0.4.0` (on `e8742c9`) and [GitHub release](https://github.com/Hopeful117/reasoning-router/releases/tag/claude-desktop-v0.4.0). Built from a clean clone of `main` at `e8742c9` and qualified with `npm run qualify:claude` on that build on Claude Code 2.1.330 and 2.1.335. Installed locally and checked by the owner in Desktop.

- Bundles [Story 0021](docs/stories/0021-multidimensional-anthropic-routing.md) (PR #42; version bump PR #44): multidimensional Anthropic routing in the Claude Desktop policy.
  - Effort now follows reasoning demand on the selected model's own scale; breadth and risk select the model (a Sonnet 5.5 floor for implement, debug, and multi-component work; Opus 5.5 for any engaged risk) and no longer raise effort. Rigor tasks move from Sonnet 5.5 to Opus 5.5.
  - The effort-only fallback on native Opus 5.5 follows the same rule. `xhigh` exposure, guards, the allowlist, the catalog, and modes are unchanged; the band and status show the reasoning demand.
  - On the V1.2 calibration and Story 0012 corpora, 12 of 115 classified records change profile (no model lowered, no abstention change). OpenCode is unchanged. Plugin options are unchanged.
- Only `hooks/register.js` and the `plugin.json` version differ from 0.3.2.

## Claude Desktop plugin 0.3.2 — 2026-12-09

Git tag `claude-desktop-v0.3.2` (on `bbd108f`) and [GitHub release](https://github.com/Hopeful117/reasoning-router/releases/tag/claude-desktop-v0.3.2). Built from a clean clone of `main` at `bbd108f` and qualified with `npm run qualify:claude` on that build on Claude Code 2.1.330 and 2.1.335. Installed locally and checked by the owner in Desktop.

- Bundles [Story 0020](docs/stories/0020-level-projection-corrections.md) (PR #38; version bump PR #40): level projection corrections in the shared classifier, on both platforms.
  - Mechanical-only code edits are STANDARD at any breadth, with no incidental risk, in French and English. A comparison is COMPLEX only with criteria, constraints, or components.
  - Migrate verbs and proof frames are recognized operations, and French rollback wording is a constraint. Approvals and continuations project at least the level of the task they continue.
  - No status or level change on the V1.2 or Story 0012 corpora. Plugin options, routing guards, and provider mappings are unchanged.
- Also contains [Story 0019](docs/stories/0019-reasoning-demand-quality.md) (PR #36): shared reasoning-demand semantics in the task assessment.
  - Reasoning demand now means deliberation, distinct from breadth and consequences. Mechanical edits are `low`, open decisions and interacting constraints `high`, and proofs `very_high`; approvals carry the prior request's demand. Additive `reasoningDemandDrivers` diagnostics.
  - Assessment-only: no policy consumes the field, so it changes no level, model, or effort.
- Only `hooks/register.js` and the `plugin.json` version differ from 0.3.1.

## Claude Desktop plugin 0.3.1 — 2026-12-09

Git tag `claude-desktop-v0.3.1` (on `50c7b19`) and [GitHub release](https://github.com/Hopeful117/reasoning-router/releases/tag/claude-desktop-v0.3.1). Built from a clean clone of `main` at `50c7b19` and qualified with `npm run qualify:claude` on that build on Claude Code 2.1.330 and 2.1.335. Installed locally and checked by the owner in Desktop.

- Bundles [Story 0018](docs/stories/0018-generic-language-handling.md) (PR #32; version bump PR #34): generic, conservative language handling in the shared classifier, on both platforms.
  - Requests without a French or English frame now abstain (`UNSUPPORTED_LANGUAGE`) instead of being guessed through cognates or English loanwords. In AUTO and ADVISOR, those requests preserve the native model and effort.
  - The two Spanish keyword lists are removed. Follow-ups never inherit from a request without a supported-language frame.
  - French, English, mixed, and code requests are unchanged on the V1.2 and Story 0012 corpora. Short cognate-only requests can still be classified.
  - Plugin options, routing guards, and provider mappings are unchanged.
- Only `hooks/register.js` and the `plugin.json` version differ from 0.3.0.

## Claude Desktop plugin 0.3.0 — 2026-12-09

Git tag `claude-desktop-v0.3.0` (on `e0bb753`) and [GitHub release](https://github.com/Hopeful117/reasoning-router/releases/tag/claude-desktop-v0.3.0). Built from a clean checkout of `main` at `e0bb753` and qualified with `npm run qualify:claude` on that build on Claude Code 2.1.330 and 2.1.335. Installed locally and checked by the owner in Desktop.

- Bundles [Story 0017](docs/stories/0017-context-aware-assessment.md) (PR #28; version bump PR #30): context-aware deterministic assessment on both platforms.
  - Approvals and step references are assessed from the nearest prior user task when context is available, and preserved otherwise. An approval is never TRIVIAL.
  - OpenCode reads the transcript before the correlated message. Claude Desktop reads a bounded `$.session.messages()` window once per eligible AUTO or ADVISOR turn. MANUAL never reads.
  - Context is in memory for one assessment only; only its availability label is shown (`/reasoning-router status`: `Latest turn conversation context: …`).
  - Behavior change in AUTO and ADVISOR. Follow-ups that resolve may receive a higher effort or, for owner-enabled targets, a different model, so there may be more model-switch turns. Approvals without usable context now preserve the native request. Cost and cache effects are not measured.
  - Plugin options, routing guards, and provider mappings are unchanged. A new `session.compact` observer only records that a compaction happened.
- Only `hooks/register.js` and the `plugin.json` version differ from 0.2.2.

## Claude Desktop plugin 0.2.2 — 2026-12-08 (corrective release)

Git tag `claude-desktop-v0.2.2` (on `a66307c`) and [GitHub release](https://github.com/Hopeful117/reasoning-router/releases/tag/claude-desktop-v0.2.2). Built from a clean checkout of `main` at `a66307c` and qualified with `npm run qualify:claude` on that build (21/21). Installed locally and checked by the owner in Desktop.

- Bundles the [Story 0015](docs/stories/0015-shared-classifier-safety-hardening.md) shared classifier safety corrections (PR #22):
  - acknowledgement prefixes no longer lower substantive requests, and bare assent without context preserves the native request;
  - restructuring code or systems is no longer treated as a simple transformation;
  - inflected destructive verbs reach the data-loss floor;
  - audit and investigation phrasing is recognized;
  - routine fixes are no longer treated as debugging;
  - confidence is capped for precedence-, prefix-, or demotion-derived results.
- Only `hooks/register.js` and the `plugin.json` version differ from 0.2.1. The adapter, routing policies, guards, and options are unchanged.
- Behavior change in AUTO and ADVISOR: the affected prompts receive different levels. Most move upward or to preserve; routine fixes without a defect symptom move down one level.
- The evidence boundary of 0.2.0 is otherwise unchanged. Classifier evidence is known-set regression and invariant tests, not accuracy or generalization evidence.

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
