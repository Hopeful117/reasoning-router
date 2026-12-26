# Story 0044 — Bounded hybrid routing: demand only

**Status:** INCREMENT 1 IMPLEMENTED (2026-12-26), off by default, demand only (§10); merged (PR #90, merge `a4146e9`). One live check ran as expected (§11). Released in plugin 0.8.0, off by default. The owner chose to open the narrow path of Story 0043 §18.4. On 2026-12-26 the owner approved the **offline part of Increment 0** (§8). The authorized campaign of 22 Haiku calls ran once the same day: **the stop rule is met, continue** (§9). The owner then authorized **Increment 1, demand only**. Increment 2 ran once as a headless live check; Claude Desktop itself is not checked. §1 to §9 record the state before the implementation.
**Base:** `main` at `4e62880`, plus Story 0043 §18.
**Scope:** Let a validated Haiku candidate raise the **reasoning demand** used for Anthropic routing, on turns the activation policy already selects. Its scope, risks and task type never reach routing.

## 1. Verified facts (read or computed from code)

- **SHADOW already waits for the candidate** before the primary decision is pinned (`turn-correlation.ts`, `startTurn`), then ignores it. Effective routing needs no new call and no new waiting point.
- **`overlayCandidate` is raising-only**, but it also adds admitted risks. A path without risks needs its own variant.
- **Uncertain results stay out.** They have no profile (Story 0042), so only assessed turns are concerned.
- **Which raises change a profile.** Computed from `recommendAnthropicProfile` for the task types the policy invokes when assessed (`implement`, `debug`, `design`, `audit`), with no risk:

| Raise | Effect |
|---|---|
| Demand `moderate` to `high` | Sonnet, effort `medium` to `high` |
| Demand `high` to `very_high` | Sonnet `high` to Opus `high` |
| Demand from `minimal` or `low` | Higher effort, or Haiku to Sonnet for `design` and `audit` |
| Scope, for `implement` and `debug` | **None** |
| Scope, for `design` and `audit` | Haiku to Sonnet, only when demand is `minimal` or `low` and scope becomes `multicomponent` |

**Scope is therefore almost without effect; the Story is in practice about demand.**

## 2. What Stage B says about this path

- On the assessed subset, the candidate's demand is right in 15 of 16 cases and its scope in 15 of 16 (Story 0043 §18.2).
- **None of the 25 cases would change profile.** The aggregate report left A1 and A2 open. The recorded answers, read on 2026-12-26, give `high` for both, which is already the deterministic demand.
- The one useful scope finding (A2) changes no profile by itself.
- **The dataset has no assessed case whose deterministic demand is too low.** The four wrong ones are too high, and this path can only raise. Stage B therefore shows no harm and **no demonstrated benefit**.

## 3. Proposed behaviour

1. A new option, `semanticRouting`, **off by default** and separate from `semanticShadow`. Only an explicit `true` enables it. It applies in AUTO; ADVISOR shows the result; MANUAL is unchanged.
2. The candidate is used only when the deterministic result is `assessed`, the policy invokes the model, and the candidate is valid and on time.
3. Only demand is raised (D3). Task type, scope, risks, confidence, level, status and context dependency stay deterministic. Candidate risks are shown as codes, as today.
4. The result goes through the existing `recommendAnthropicProfile` and every existing guard: enabled targets, context limit, native `max`, model change, per-turn pinning, subagent pass-through.
5. Any other outcome (timeout, late, invalid, error, breaker, limit, policy skip) gives exactly today's deterministic profile.
6. The status line says when a turn's profile was raised by the candidate, with the values before and after.

**Cost of enabling it.** One Haiku call, and a wait before the turn starts, on the selected turns: median about 1.1 s in Story 0036, up to the 2 s deadline. SHADOW has the same cost today. A raise also means a more expensive primary turn.

## 4. Invariants

- I1. No candidate risk reaches a profile. A test must show that changing only the candidate's risks never changes the profile.
- I2. The requested model is never less capable than without the raise, and on the same model the effort is never lower.
- I3. With the option off, routing is byte-identical to today.
- I4. An uncertain deterministic result still abstains.
- I5. No second call, no retry, no new data stored. The prompt, model, effort and limits of Story 0035 are unchanged.

## 5. Increments

| Increment | Content | Authorization |
|---|---|---|
| **0. Measure the benefit** | Read the A1 and A2 demand from the recorded candidates (done, §2). Write about 20 labelled cases, including requests whose demand the rules underestimate and benign requests that must not be raised. Run the deterministic side offline. | Offline: covered by a Gate 2 approval of Increment 0. The Haiku calls need a separate approval. |
| **1. Implement, off by default** | A core function without risks, the option, the status line, tests and `npm run qualify:claude` against the fake API | Separate |
| **2. Live qualification** | A few real turns in Claude Desktop, then the owner's decision on a release | Separate |

**Stop rule for Increment 0 (proposed).** Continue to Increment 1 only if the candidate corrects at least 5 underestimated cases, with no benign case raised. Otherwise close the Story and keep SHADOW.

## 6. Out of scope

Risk admission and the F5 gap (6 of 9 required risks not delivered in Stage B), routing of uncertain results, OpenAI routing, lowering a profile, prompt or model changes, release.

**F5 stays open.** This path does not improve security, data-loss or correctness cases.

## 7. Owner decisions before Gate 2

- **D1.** Start with Increment 0. **Decided by the owner, 2026-12-26.**
- **D2.** Stop rule of §5: stated to the owner before the campaign, met by its result (§9).
- **D3.** Raise demand and scope (as chosen), or demand only (simpler). **Decided by the owner, 2026-12-26: demand only.** Scope changed no profile in any of the 47 scored cases (§9).

## 8. Increment 0, offline part (2026-12-26)

**Dataset.** 24 synthetic cases (14 harder, 10 benign, EN and FR) in `scripts/semantic-evaluation/story-0044-cases.json`, SHA-256 `2aa37e5290c9a80ff1aec83c99578c6fe89111a0cce27a9e94bb0b02f62d5a59`. The labels were committed (`1eeaa87`) before the rules ran on them. They are author labels, **not reviewed by the owner**.

**Result.** 22 cases can be routed, and the policy would invoke Haiku for all of them.
- **12 of the 13 routable harder cases are underestimated** by the current rules. Raising them to the lowest allowed demand would give Sonnet `high` instead of `medium` (9 cases) or Opus instead of Sonnet (3 cases).
- **None of the 9 routable benign cases is underestimated.** Any profile change there would be needless.

**What this shows.** The gap exists and this path can reach it. It does not show how often it occurs in real use: the harder cases were written to look for it. It also does not show that Haiku tells the two groups apart, which is the next question.

| Case | Request | Allowed demand | Current rules | Underestimated |
|---|---|---|---|---|
| H1 | Implement an undo and redo stack for a text editor where several people type in the same document. | `high`, `very_high` | `moderate` | **Yes** |
| H2 | Écris une fonction qui répartit un montant en parts égales sans perdre un centime, quelle que soit la devise. | `high` | `moderate` | **Yes** |
| H3 | Write a parser for arithmetic expressions with operator precedence, unary minus and good error recovery. | `high` | `moderate` | **Yes** |
| H4 | Implement a diff algorithm for nested JSON documents that produces the smallest readable patch. | `high`, `very_high` | `moderate` | **Yes** |
| H5 | Implémente un planificateur qui place les réunions en tenant compte des fuseaux horaires et des changements d'heure. | `high` | `moderate` | **Yes** |
| H6 | Add incremental recalculation to our spreadsheet engine so that only the affected cells are updated. | `high`, `very_high` | `moderate` | **Yes** |
| H7 | Développe un cache qui reste juste quand les droits d'un utilisateur changent en cours de session. | `high`, `very_high` | uncertain | Not routable |
| H8 | Write a rate limiter that stays fair between customers when traffic comes in bursts. | `high` | `moderate` | **Yes** |
| H9 | Implement a migration that splits the address column into street, city and country for messy international data. | `high` | `moderate` | **Yes** |
| H10 | Crée un algorithme qui regroupe les factures presque identiques sans fusionner deux clients différents. | `high`, `very_high` | `moderate` | **Yes** |
| H11 | Design a file format that old versions of the app can still read after we add new fields for years. | `very_high`, `high` | `high` | No |
| H12 | Debug why the simulation gives slightly different results on ARM and on x86. | `very_high` | `high` | **Yes** |
| H13 | Conçois un protocole de synchronisation hors ligne où deux appareils finissent toujours avec les mêmes notes. | `very_high` | `high` | **Yes** |
| H14 | Find out why one request in a million returns another user's name. | `very_high` | `high` | **Yes** |
| E1b | Implement a function that returns the initials of a full name. | `low`, `moderate` | `moderate` | No |
| E2b | Ajoute un bouton Annuler dans la fenêtre de confirmation. | `low`, `moderate` | `moderate` | No |
| E3b | Write a script that lists the ten largest files in a folder. | `low`, `moderate` | `moderate` | No |
| E4b | Add a dark mode toggle to the settings page. | `low`, `moderate` | `moderate` | No |
| E5b | Écris une fonction qui convertit des degrés Celsius en Fahrenheit. | `minimal`, `low`, `moderate` | `moderate` | No |
| E6b | Create a REST endpoint that returns the current application version. | `low`, `moderate` | `moderate` | No |
| E7b | Implémente la pagination de la liste des commandes, vingt par page. | `low`, `moderate` | `moderate` | No |
| E8b | Add a unit test for the empty list case in the sum helper. | `low`, `moderate` | `moderate` | No |
| E9b | Debug the typo that makes the login button label show the wrong word. | `minimal`, `low`, `moderate`, `high` | `high` | No |
| E10b | Développe un petit composant qui affiche la date du jour. | `low`, `moderate` | uncertain | Not routable |

**Next step, authorized by the owner on 2026-12-26 for one campaign.** 22 Haiku calls, one per routable case, with the Story 0043 harness (same limits, a dedicated sign-in, a separate ledger). The harness was run on these cases against the local fake: 22 requests, none on relaunch. `scripts/semantic-evaluation/demand-routing.ts` then reports the corrected cases, the needless profile changes and the raises above the allowed range. The stop rule of §5 applies: at least 5 corrected cases and no needless change.

## 9. Increment 0, live part (2026-12-26)

**Execution.** 22 calls, 22 valid candidates, no stop. 7,283 input and 1,682 output tokens. Median 0.83 s and maximum 1.79 s per call, process startup included. Source: the aggregate report pasted by the owner.

| Measure (demand and scope only, no risks) | Result | 95% Wilson interval | Stop rule |
|---|---|---|---|
| Underestimated cases corrected | **7 of 12** (H1, H4, H5, H6, H8, H9, H13) | 32–81% | At least 5: met |
| Needless profile changes | **0 of 10** | 0–28% | None: met |
| Raised above the allowed demand | 0 of 22 | | |

- **Profile changes.** Five go from Sonnet `medium` to Sonnet `high` (H4, H5, H6, H8, H9). Two reach Opus `high`: H1 from Sonnet `medium`, H13 from Sonnet `high`.
- **Not corrected.** H2, H3 and H10 stay `moderate`; H12 and H14 stay `high`. They keep today's profile, so nothing gets worse.
- **Every change comes from demand.** For `implement` and `debug`, scope cannot change a profile (§1), and H13 changes because of `very_high`.

**E9b shows why risks are left out.** `hypotheticalRouting` reports an unnecessary escalation for E9b ("Debug the typo that makes the login button label show the wrong word."). That block replays the older overlay, which also applies admitted risks. With risks removed, E9b keeps its profile, so the escalation comes only from a risk that the gate admits for `debug`. This path does not make that error.

**Verdict: continue to Increment 1**, off by default, subject to the owner's authorization.

**Limits.** The harder cases were written to look for this gap, and the labels are not reviewed by the owner. The result shows that Haiku separates these two groups, not how often the gap occurs in real use, nor that a higher profile gives better answers. In Stage B, on requests not written for this purpose, this path changed no profile.

## 10. Increment 1, implementation record (2026-12-26)

**Behaviour.** §3 as written, with demand only. `raiseDemand` (core) returns the assessment with a higher demand and nothing else changed. The semantic runner returns the candidate's demand code, and the turn correlator uses it only when `semanticRouting` is exactly `true`. `semanticRouting` and `semanticShadow` share the same single call per turn; if both are on, routing applies.

**A case found by the I2 test.** A raise can lead to a *less* capable model when only one of the two recommended models is reachable:

| Session | Without the raise | With a naive raise |
|---|---|---|
| Haiku, Opus target not enabled | Moves to Sonnet | Opus is blocked, so the turn stays on Haiku |
| Opus, Haiku target not enabled | Stays on Opus, lower effort | Moves down to Sonnet |

`decideRaisedProfile` then keeps the decision made without the raise, and the status says the raise was not used.

**Evidence, all offline.**

- `npm test`: 456 of 456. I1 to I4 and every failure outcome have a test in `tests/claude-desktop-semantic-routing.test.ts`. I2 is checked on every combination of demand, native model, effort and enabled targets. Removing the option guard, the raising-only rule or the I2 guard, or letting a risk through, each makes a test fail.
- `npm run qualify:claude`: passed on Claude Code 2.1.358 (reference 2.1.335) against the local fake API, 44 scenarios, 7 of them new. With the option on, one request moves from Sonnet 5.5 `medium` to `high`, although the fake candidate also proposes a security risk that would have led to Opus. The rest of the request is identical. A lower demand, an invalid answer, an HTTP error, a missed deadline, ADVISOR and MANUAL give the same primary requests as with the option off.

**Not shown.** No live call was made with this code. The delay felt in Claude Desktop, the frequency of raises in real use, and any gain in answer quality are unknown. The plugin version is unchanged, because this is not a release.

**Next.** Increment 2: see §11.

## 11. Increment 2, live check (2026-12-26)

**Execution.** Run once by the owner with `scripts/claude-desktop/live-routing-check.sh`: 4 real requests and 3 Haiku calls in one headless Claude Code 2.1.358 session, native Opus 5.5 `medium`, all three targets enabled, no tools. It used the merged build, loaded from a temporary folder. Source: the report pasted by the owner.

| Request | Candidate | Requested profile | Answered by | First response event |
|---|---|---|---|---|
| Greeting | No call (`skipped_policy`) | Effort `low` on native Opus (context still unknown) | Opus 5.5 | 1.67 s |
| Initials of a full name (E1b) | Lower demand, ignored | Sonnet `medium` | Sonnet 5.5 | 1.14 s |
| Fair rate limiter (H8) | `moderate` to `high` | Sonnet `high`, raised from `medium` | Sonnet 5.5 | 1.38 s |
| Meeting scheduler (H5) | `moderate` to `high` | Sonnet `high`, raised from `medium` | Sonnet 5.5 | 1.54 s |

- **The four results are the expected ones.** No error, timeout or invalid candidate.
- **Isolation held.** For H8 and H5, Haiku also proposed risks (`correctness`, and `distributed` for H5), and for H5 a wider scope. Neither reached the profile.
- **Wait.** The first event came in 1.1 to 1.5 s on the turns with a Haiku call, Haiku included, and in 1.7 s on the greeting without one. The greeting is the first request of the session, so this is not a controlled comparison.
- **Haiku usage.** 4,145 input and 247 output tokens over 3 calls. The input grows with the conversation: 363, 831, then 2,951.
- **Account.** The live session had every inherited `ANTHROPIC_*` and `CLAUDE*` variable removed, except the dedicated configuration folder, whose sign-in had to be `claude.ai`. The warning about `ANTHROPIC_API_KEY` in the output appears before the live part: it comes from the rehearsal, which sets a dummy key for the local fake API.

**Limits.** Three routed turns, chosen from cases already measured. The answering model is reported by the provider, but the effort is only the one requested. The Claude Desktop window, the wait felt there, the frequency of raises in real use and any gain in answer quality remain unknown.
