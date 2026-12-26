# Story 0046 — Claude 5.6 models in Claude Desktop routing

**Status:** IMPLEMENTED (2026-12-26), not released. The owner authorized the work ("Oui, préparer le support 5.6") and chose the version rule of §3 on 2026-12-26. Acceptance is not recorded.
**Extends:** Story 0014 (catalog, targets, guards), Story 0021 (mapping), Story 0044 (raise).

## 1. Problem

The catalog held only the three Claude 5.5 IDs. On a native Opus 5.6 or Sonnet 5.6 session, AUTO preserved every turn (`NATIVE_MODEL_UNSUPPORTED`): no model change and no effort change. Confirmed by running the new qualification scenarios against a build of `main` (`fb463f3`): all six fail there.

## 2. Models (documentation checked 2026-12-26)

| Model | Exact ID | Efforts | Default effort | Price per MTok, input / output |
|---|---|---|---|---|
| Opus 5.6 | `claude-opus-5-6` | `low`, `medium`, `high`, `xhigh`, `max` | `medium` | $4 / $20, same as Opus 5.5 |
| Sonnet 5.6 | `claude-sonnet-5-6` | `low`, `medium`, `high`, `xhigh`, `max` | `medium` | $2 / $10, same as Sonnet 5.5 |

There is no Haiku 5.6; Haiku 5.5 is the current Haiku. Claude Code needs 2.1.354 or later for both models. Sources: [models overview](https://platform.claude.com/docs/en/about-claude/models/overview), [effort](https://platform.claude.com/docs/en/build-with-claude/effort), [Claude Code model configuration](https://code.claude.com/docs/en/model-config).

## 3. Behavior

- **Options:** `enableSonnet56` and `enableOpus56`, off by default. The 5.5 options keep their meaning.
- **Tier first, then version.** The Story 0021 mapping still chooses Haiku, Sonnet or Opus. The version is then:
  1. the native model, when it is already of that tier: AUTO never swaps 5.5 and 5.6 by itself, and adjusts effort only;
  2. otherwise the newest enabled version (**owner decision, 2026-12-26**: 5.6 before 5.5 when both are enabled);
  3. the other enabled version when the newest is latched unavailable for the session.
- **Native 5.6 sessions** get the same guards and the same effort-only fallback as 5.5. Native `max` is still preserved.
- **Unchanged:** with both new options off, a 5.5 session routes as before. `semanticShadow` and `semanticRouting` still call Haiku 5.5. A raise still never leads to a less capable tier. Fable and `max` are still never requested.

## 4. Limits

- **Effort is not recalibrated.** Both versions of a tier share the Story 0021 effort row. Anthropic states that an effort level does not produce the same amount of thinking on 5.6 as on 5.5. Whether the row suits 5.6 is not measured.
- **Reasoning is lost on some model changes.** Per Anthropic's migration guide, only Opus 5.6 among the routed models reads Opus 5.6 thinking blocks. A turn routed from Opus 5.6 to Sonnet or Haiku runs without the earlier reasoning blocks; the request still succeeds.
- **Safety fallbacks.** Claude Code can answer a flagged Opus 5.6 or Sonnet 5.6 request with an older model. The existing check then stops overriding for that turn, and latches the target if the model was routed.
- No live model call was made. Provider acceptance, account entitlement and Desktop rendering are not verified.

## 5. Acceptance criteria and evidence

| Criterion | Evidence |
|---|---|
| Exact IDs only; aliases, `[1m]` variants and a Haiku 5.6 stay outside the catalog | `tests/core/anthropic-profile-policy.test.ts` |
| 5.6 requested only when enabled; preferred over 5.5; native tier kept; latch falls back to 5.5 | Same file, and `tests/claude-desktop-profile-routing.test.ts` |
| A raise never lowers the tier, over every native model and every set of enabled targets | `tests/claude-desktop-semantic-routing.test.ts` (I2) |
| Serialized requests name the 5.6 model and effort, with the shape of a native session | `npm run qualify:claude`, six `0046` scenarios on Claude Code 2.1.358, local fake API |

## 6. Non-goals

Release or tag, live evaluation, effort recalibration, upgrading a native 5.5 session to 5.6, Fable, OpenCode.
