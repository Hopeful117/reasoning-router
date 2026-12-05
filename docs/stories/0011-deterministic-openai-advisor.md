# Engineering Story 0011 — Deterministic OpenAI Advisor

**Status:** OWNER ACCEPTED — IMPLEMENTATION; DESKTOP UNQUALIFIED
**Primary platform:** OpenCode Desktop
**Provider scope:** OpenAI direct recommendations only
**Depends on:** Stories 0002, 0003, 0004, 0006, and 0009; uses catalog evidence recorded in Story 0010
**Related feasibility:** [OpenCode Desktop Advisor feasibility](../feasibility/opencode-desktop-advisor-feasibility.md)

## 1. Objective and authorization boundary

Add a small, local, non-blocking Passive Advisor to the existing Reasoning Router Desktop composer pill. It reads the available composer text, reuses the existing deterministic classifier, and presents a proposed OpenAI model/reasoning-effort profile with confidence and concise reasons. It does not apply the profile.

The owner approved this Gate 1 design and authorized Gate 2 implementation on 2026-12-05, with the exact catalog, mapping, availability semantics, and mode requirements recorded below. This approval authorizes only the implementation and validation within this Story. It does not authorize dependency/configuration changes, Desktop runtime activation, provider requests, commits, pushes, or Git integration.

Interactive profile application and automatic model selection remain deferred. Story 0010 remains suspended because the native model-resolution contract lacks trustworthy user-turn/execution identity. Story 0011 is not a workaround for that blocker.

## 2. Minimal functional scope

- Read only the current routed session's available composer text through the supported native GUI composer API.
- Run the existing deterministic classifier locally; do not add a classifier, model call, semantic analysis, or prompt transmission.
- For a classified result with sufficient confidence and a compatible static catalog entry, compute one complete candidate `{providerID, modelID, reasoningEffort}` recommendation.
- Show the recommendation, classifier confidence, and concise deterministic reasons in the existing Reasoning Router composer pill.
- Make clear that this is a recommendation, not an applied execution profile, that account access is unverified, and that only available text was considered.
- Recompute or clear the result when draft text or session changes. Empty, uncertain, stale, unsupported, or otherwise insufficient cases abstain.
- Keep recommendations local and ephemeral. Do not send composer text or classification details through RPC, persist or log draft content, or include content in errors.

The Advisor must never change the selected provider, model, variant, effort, prompt, permissions, tools, or governance. It must not claim the recommendation matches the final submitted request or any provider-received settings.

## 3. Modes and compatibility

Three mutually exclusive, session-scoped modes are implemented:

| Mode | Behavior | Default / compatibility |
|---|---|---|
| **MANUAL** | Preserve existing native behavior. Do not classify or display Advisor recommendations; do not apply server-side overrides. | Default for new, missing, invalid, or reset state. Existing MANUAL behavior remains strict no-write. |
| **ADVISOR** | Classify available composer text locally and display a recommendation only. Server-side reasoning-effort override is disabled for that session. | Explicit opt-in; volatile session state; no native execution-profile mutation. |
| **AUTO** | Preserve existing AUTO effort-only routing, including its eligibility, identity, and fail-open safeguards. No model selection is added. | Explicit opt-in; behavior and existing `auto` command argument remain compatible. |

The implementation reuses `src/adapters/opencode/mode-control.ts` and `src/core/mode-policy.ts`. It preserves the command name and the meaning of `auto` and `manual`, adds an explicit `advisor` argument/action, and applies one volatile cap of 128 across ADVISOR and AUTO sessions. Unknown state and control errors fail closed to MANUAL. Switching modes does not retroactively alter an already-prepared request.

ADVISOR must not silently enable AUTO. AUTO must not display an Advisor recommendation as though that profile were applied. MANUAL remains strict preservation. GUI mode/status data must remain server-authoritative; do not maintain a second persistent client-side mode cache.

## 4. Static OpenAI catalog

The following exact base IDs and API-level effort declarations are transcribed from Story 0010's source-based catalog audit. The installed OpenCode 2.4.2 catalog listed these direct OpenAI IDs. “Catalogued” is not account entitlement: availability through the owner's subscription/OAuth and Desktop session remains **UNKNOWN**. No alias, speed/pro variant, or other provider is included.

| Family | OpenAI model ID | OpenCode catalog ID | Documented supported reasoning effort | Evidence status |
|---|---|---|---|---|
| Luna | `gpt-6-luna` | `openai/gpt-6-luna` | `none`, `low`, `medium`, `high`, `xhigh`, `max` | API declaration and installed catalog observed; account availability unknown |
| Terra | `gpt-6.1-terra` | `openai/gpt-6.1-terra` | `none`, `low`, `medium`, `high`, `xhigh`, `max` | API declaration and installed catalog observed; account availability unknown |
| Sol | `gpt-6-sol` | `openai/gpt-6-sol` | `none`, `low`, `medium`, `high`, `xhigh`, `max` | API declaration and installed catalog observed; account availability unknown |
| Sol 6.1 | `gpt-6.1-sol` | `openai/gpt-6.1-sol` | `low`, `medium`, `high`, `xhigh`, `max` | API declaration and installed catalog observed; account availability unknown |
| Sol 6.2 | `gpt-6.2-sol` | `openai/gpt-6.2-sol` | `low`, `medium`, `high`, `xhigh`, `max` | API declaration and installed catalog observed; account availability unknown |
| Astra | `gpt-6-astra` | `openai/gpt-6-astra` | `low`, `medium`, `high`, `xhigh`, `max` | API declaration and installed catalog observed; account availability unknown |
| Astra 6.2 | `gpt-6.2-astra` | `openai/gpt-6.2-astra` | `low`, `medium`, `high`, `xhigh`, `max` | API declaration and installed catalog observed; account availability unknown |

These are API-level declarations, not proof that OpenCode serializes or the provider accepts the selected effort. In particular, Luna's `none` behavior with this Desktop setup is not runtime-qualified. Sources and installed catalog were rechecked before the approved implementation; do not dynamically discover models or imply account access.

### Focused Gate 2 evidence recheck — 2026-12-05

- The read-only installed `opencode models` listing included all seven exact `openai/<model-id>` entries above. This is installed-catalog evidence only; it does not establish subscription entitlement or provider execution.
- Current OpenAI documentation was checked for the two changed/selected escalation targets. GPT-6.2 Sol and GPT-6.2 Astra support `high`; both do not support `none`. The approved mapping uses `high` for both. GPT-6 Luna and GPT-6.1 Terra support `none`; the approved Luna `TRIVIAL`/`none` and Terra `COMPLEX`/`medium` combinations remain within their documented sets.
- Sources: [OpenAI deployment checklist](https://developers.openai.com/api/docs/guides/deployment-checklist), [GPT-6.2 Sol](https://developers.openai.com/api/docs/models/gpt-6.2-sol), and [GPT-6.2 Astra](https://developers.openai.com/api/docs/models/gpt-6.2-astra). Context7 served current OpenAI documentation; this was a focused effort-compatibility check, not a broader feasibility investigation.

The implementation adds a small, typed, platform-neutral static catalog at `src/core/openai-advisor-catalog.ts`. Each record keeps exact IDs, the supported effort set, source/version provenance, and separate API-documentation, installed-catalog, and account-availability evidence. No generic provider abstraction was introduced.

## 5. Owner-approved deterministic model/effort mapping

The existing classifier levels are `TRIVIAL`, `SIMPLE`, `STANDARD`, `COMPLEX`, `ADVANCED`, and `EXPERT`. The following is an **uncalibrated policy hypothesis**, not a proven optimal or cost/performance ranking:

| Classifier result | Candidate profile | Rationale for this hypothesis |
|---|---|---|
| `TRIVIAL` | `openai/gpt-6-luna` + `none` | Lowest declared effort for a clear, minimal request |
| `SIMPLE` | `openai/gpt-6-luna` + `low` | Keep routine work on the existing supported base route |
| `STANDARD` | `openai/gpt-6-luna` + `medium` | Preserve the current model and its documented default effort |
| `COMPLEX` | `openai/gpt-6.1-terra` + `medium` | First model-family escalation, using a supported middle effort |
| `ADVANCED` | `openai/gpt-6.2-sol` + `high` | Higher classified complexity receives a higher effort |
| `EXPERT` | `openai/gpt-6.2-astra` + `high` | Highest classifier level receives the highest proposed model tier; cap effort at `high` |

The proposal is “efficiency-first” only in the limited sense that it retains Luna for the first three levels and does not jump to `max`/`xhigh` for higher levels. No comparative quality, speed, cost, or capability claim is made between the model families. The reason for selecting Terra, Sol 6.1, or Astra 6.2 at the indicated thresholds is a testable policy hypothesis, not catalog evidence. Unused catalog entries remain available for a future owner-approved mapping; do not infer they are inferior or unavailable.

For **uncertain** classification, unsupported effort, missing/malformed catalog data, or insufficient static eligibility evidence, abstain and show no profile. Since runtime account availability is unknown and dynamic discovery is out of scope, any shown candidate must be labeled **account availability unverified — recommendation only**. Never suggest the candidate is currently selectable or executable unless separately evidenced.

The owner approved this exact mapping on 2026-12-05. Unknown account availability does not prevent an otherwise statically compatible advisory recommendation, because the Advisor does not apply or execute it. Every such recommendation must state **Recommendation only — not applied**, **Account availability unverified**, and **Based on available composer text only**. Abstain for uncertain classification, invalid catalog data, unsupported effort, insufficient static eligibility evidence, or stale/unavailable input. Never claim account entitlement, native selectability, provider acceptance, or effective request settings.

## 6. Implemented repository changes

Implemented surface:

| Area | Implemented behavior |
|---|---|
| `src/core/openai-advisor-catalog.ts` (new) | Minimal typed static catalog and evidence provenance; no SDK types or discovery. |
| `src/core/advisor-policy.ts` (new) | Pure mapping from classified level plus catalog/profile eligibility to a complete recommendation or finite abstention reason. |
| `src/core/mode-policy.ts` | Adds `advisor` while preserving MANUAL default and existing AUTO/MANUAL semantics. |
| `src/adapters/opencode/mode-control.ts` | Extends volatile session mode control and command parsing; preserves command name and `auto`/`manual` argument compatibility. |
| `src/adapters/opencode/reasoning-override.ts` | Remains AUTO-only; MANUAL and ADVISOR do not invoke server-side effort mutation. |
| `src/adapters/opencode/gui-experimental.ts` and bounded decision projection/RPC types | Adds ADVISOR mode action/status and local recommendation presentation in the existing pill. Recommendation calculation and result stay in the GUI; RPC carries no composer text, classifier input, signals, or recommendation. Existing bounded server mode/status data remains authoritative. |
| `tests/` | Adds focused catalog, policy, mode, GUI projection, draft/session transition tests, and an ADVISOR extension to the existing isolated server proof. |
| `README.md`, `docs/architecture.md`, `docs/roadmap.md` | Describes implemented behavior and its evidence limits without implying Desktop or provider qualification. |

No unrelated routing, classifier, RPC, UI, or test refactoring was performed.

## 7. Minimal Desktop presentation

Extend the existing Reasoning Router `ComposerPill`; do not add a new panel, overlay system, or selector integration.

- Show authoritative session mode: MANUAL, ADVISOR, AUTO, or unavailable.
- Provide explicit mode actions for MANUAL, ADVISOR, and AUTO while preserving existing AUTO/MANUAL commands and actions.
- In ADVISOR only, show a compact candidate model and effort, classifier level/confidence, and one or two concise reasons derived from finite classifier signals and the policy result. Do not display prompt excerpts.
- Show an explicit status such as **Recommendation only — not applied** and **Account availability unverified**.
- Include disclosure: **Based on available composer text only; attachments and other non-text prompt parts may not be considered. This may differ from the final submitted request.**
- For empty drafts, uncertain classification, unsupported profile, unavailable mode state, or stale computation, clear the profile and show a concise abstention/unavailable state rather than retaining the previous recommendation.
- Recompute from the current composer accessor when its reactive value changes. On session change, clear the prior session's view before displaying the new one. Do not keep a cross-session or persistent prompt/profile history.

The UI must distinguish a local recommendation from Story 0003's AUTO request-option mutation. It must not claim that a model or effort was applied, serialized, accepted, or used by a provider.

## 8. Focused acceptance criteria (owner-approved)

1. The static catalog, exact model/effort mapping, evidence labels, and conservative account-availability language match the owner-approved decisions recorded in this Story.
2. The catalog contains only the exact direct-OpenAI base IDs listed in the approved Story; every effort is validated against that record's supported set. Catalog membership is never presented as account entitlement.
3. The existing deterministic classifier is reused unchanged. All six levels map to one complete profile; uncertainty and any invalid/unsupported eligibility produce a finite abstention with no partial recommendation.
4. MANUAL is default and preserves existing native behavior without classification, recommendation, or server-side option mutation.
5. ADVISOR is explicit and session-scoped. It performs local draft classification/recommendation only and never modifies model, provider, variant, effort, prompt, permissions, or server request options.
6. AUTO retains existing session-scoped effort-only behavior and eligibility/fail-open safeguards. Its current command invocation and semantics remain compatible; model selection is never added.
7. Mode transitions are mutually exclusive, volatile, and fail closed to MANUAL on missing/invalid state. New sessions and process reloads default to MANUAL.
8. The GUI reads only the supported composer text accessor. Draft text is not sent through RPC, persisted, logged, copied into error messages, or retained across sessions.
9. Draft changes and session changes cannot leave a stale recommendation visible. Empty, uncertain, unsupported, and unavailable states clear or replace the previous recommendation.
10. The pill identifies classification confidence, concise deterministic reasons, recommendation-only status, account-availability uncertainty, and the text-only/non-text-parts limitation.
11. No user-visible copy implies that the recommendation matches the final submitted request, changes execution, or reflects provider-received settings.
12. Tests cover catalog and effort compatibility, each mapping, uncertainty/abstention, MANUAL strict preservation, ADVISOR no-write behavior, AUTO regression, session isolation/reset, existing command compatibility, draft/session invalidation, and RPC privacy boundaries.
13. No dependency, backend, database, dynamic discovery, external inference, semantic classifier, telemetry/learning, custom transport, qualification harness, TUI qualification, Story 0005 work, or interactive/automatic profile application is introduced.

These criteria are owner-approved and define the Gate 2 implementation boundary.

## 9. Proportionate test and validation plan

1. **Core unit tests:** validate catalog IDs/uniqueness/evidence, supported efforts, all six exact mapping rows, complete-profile atomicity, finite reasons, and uncertainty/invalid-eligibility abstention.
2. **Mode and adapter tests:** verify MANUAL is default and an exact no-write path; ADVISOR does not route or mutate server options; AUTO delegates to existing safeguards unchanged; unknown/error states fail closed; session isolation, reset, and command compatibility remain intact.
3. **GUI tests:** with existing SDK-shaped fixtures, verify reactive draft recomputation, empty/uncertain clearing, session-switch clearing, concise confidence/reason display, explicit recommendation disclaimers, and no raw draft text in RPC requests, snapshots, logs, or errors.
4. **Repository validation:** run focused tests, then `npm test`, `npm run typecheck`, and `npm run build`; inspect failures and full diff. No new test harness is authorized.
5. **Runtime evidence:** no Desktop activation or provider request was part of the approved implementation. If separately authorized later, distinguish UI rendering from profile mutation, serialized settings, provider acceptance, and observed model behavior. Do not activate or alter the installed plugin without separate authorization.

## 10. Evidence limitations and non-goals

- Story 0010's OpenAI API documentation and installed OpenCode 2.4.2 catalog are source evidence only. Exact model access through the owner's account is **UNKNOWN**.
- API effort support does not establish OpenCode option mapping, serialization, provider acceptance, or reasoning behavior.
- The classifier is deterministic but not independently accuracy- or production-qualified. Stories 0007–0008's synthetic AI-assisted evaluation/calibration limitations remain.
- The composer accessor provides available text, not attachments and all other submitted parts. Final request equivalence is not claimed.
- GUI SDK/source contracts do not prove Desktop rendering or runtime behavior. The ComposerPill's rendering/accessibility and some synchronization behavior remain unverified under Story 0009.
- Story 0010's missing server execution identity remains a blocker for automatic per-turn model selection. This Story must not revisit or work around it.
- No comparative performance, quality, latency, or cost evidence supports the proposed mapping. It must remain an uncalibrated hypothesis until an explicitly approved evaluation exists.
- Story 0005 remains suspended; TUI qualification, OpenCode V1, Claude Code, provider behavior, and production readiness are out of scope.

## 11. Gate 2 owner approval record

On 2026-12-05, the owner approved the Gate 1 design with these changes and authorized implementation:

- The exact six-row mapping in Section 5 supersedes the earlier Gate 1 draft, specifically using `openai/gpt-6.2-sol` for `ADVANCED`.
- All seven static catalog entries remain; the policy uses four model IDs. Unused entries are neither inferior nor unavailable by implication.
- The focused 2026-12-05 installed-catalog and selected-effort recheck in Section 4 found no discrepancy.
- Unknown account availability permits a compatible advisory recommendation, with the three required disclosures in Section 5.
- MANUAL, ADVISOR, and AUTO semantics and preservation of the existing AUTO/MANUAL command behavior are as specified in Section 3.
- Interactive application and automatic model selection remain deferred; Story 0010 remains suspended.

The approval covers implementation and the validation plan in this Story only. The owner requested no Desktop activation, provider request, dependency/configuration change, commit, push, merge, or release.

## 12. Repository Analysis approval record

On 2026-12-05, the owner explicitly approved the Repository Analysis presented for Story 0011 and authorized preparation of an Implementation Plan. This approval did not itself approve the Implementation Plan or authorize functional implementation; the separate plan-approval record follows.

## 13. Implementation Plan approval record

On 2026-12-05, the owner explicitly approved the presented Implementation Plan without scope changes and authorized implementation. This approval satisfies the remaining implementation-plan approval gate. Functional work is limited to the approved Story and plan; all exclusions in Sections 1, 8, and 10 remain binding.

## 14. Implementation and validation record

The approved implementation is complete. It adds the seven-entry static catalog and pure six-level mapping, volatile mutually exclusive MANUAL/ADVISOR/AUTO session modes with a shared 128-session cap, ADVISOR in the finite read-only mode RPC, and local current-draft recommendations in the existing Desktop ComposerPill. AUTO still routes only through its existing identity/eligibility safeguards. No draft text or Advisor result is included in RPC; no model, provider, or variant mutation was added.

Validation completed:

- `npm test` — PASS (86 tests).
- `npm run typecheck` — PASS.
- `npm run build` — PASS.
- `npm run test:integration:server` — PASS, two isolated OpenCode 2.4.2 repetitions, including ADVISOR command/RPC mode projection, session isolation, reset, and no recommendation/classification RPC payload.
- `git diff --check` — PASS.
- The mock GUI test checks local draft recomputation, empty-draft clearing, session-switch clearing, disclosures, and absence of draft/recommendation data in RPC inputs and stored view state.

This evidence does not qualify Desktop rendering/accessibility/reconnection, account entitlement, model/effort serialization, provider acceptance, final submitted-request equivalence, classifier accuracy, or the mapping's comparative quality/cost. No Desktop activation, provider request, dependency/configuration change, or Git integration was performed.

## 15. Owner implementation acceptance

On 2026-12-05, the owner accepted the Story 0011 implementation and final review, including the defensive correction that malformed catalog input returns a finite abstention. This acceptance applies to the implemented scope and its reported automated validation only. It is explicitly distinct from Desktop runtime qualification and does not establish account entitlement, provider serialization or acceptance, classifier accuracy, comparative policy performance, or production readiness. All limitations in Section 10 remain binding. Story 0010 remains suspended; Story 0005 and TUI qualification remain suspended.
