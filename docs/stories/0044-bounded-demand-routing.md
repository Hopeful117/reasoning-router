# Story 0044 — Bounded hybrid routing: demand and scope only (Gate 1)

**Status:** GATE 1 PROPOSAL (2026-12-26). The owner chose to open the narrow path of Story 0043 §18.4. Gate 2 is **not authorized**. No code, inference, install, release or activation.
**Base:** `main` at `4e62880`, plus Story 0043 §18.
**Scope:** Let a validated Haiku candidate raise the **reasoning demand** and **scope** used for Anthropic routing, on turns the activation policy already selects. Semantic risks never reach routing.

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
- **At most 2 of the 25 cases would change profile** (A1 and A2), and only if Haiku answered `very_high` for them. The aggregate report cannot tell; the raw candidates can. `very_high` is within the labels of both cases, so neither would be an unnecessary escalation.
- The one useful scope finding (A2) changes no profile by itself.
- **The dataset has no assessed case whose deterministic demand is too low.** The four wrong ones are too high, and this path can only raise. Stage B therefore shows no harm and **no demonstrated benefit**.

## 3. Proposed behaviour

1. A new option, `semanticRouting`, **off by default** and separate from `semanticShadow`. Only an explicit `true` enables it. It applies in AUTO; ADVISOR shows the result; MANUAL is unchanged.
2. The candidate is used only when the deterministic result is `assessed`, the policy invokes the model, and the candidate is valid and on time.
3. Only demand and scope are raised. Task type, risks, confidence, level, status and context dependency stay deterministic. Candidate risks are shown as codes, as today.
4. The result goes through the existing `recommendAnthropicProfile` and every existing guard: enabled targets, context limit, native `max`, model change, per-turn pinning, subagent pass-through.
5. Any other outcome (timeout, late, invalid, error, breaker, limit, policy skip) gives exactly today's deterministic profile.
6. The status line says when a turn's profile was raised by the candidate, with the values before and after.

**Cost of enabling it.** One Haiku call, and a wait before the turn starts, on the selected turns: median about 1.1 s in Story 0036, up to the 2 s deadline. SHADOW has the same cost today. A raise also means a more expensive primary turn.

## 4. Invariants

- I1. No candidate risk reaches a profile. A test must show that changing only the candidate's risks never changes the profile.
- I2. The profile is never below the deterministic one, in model or effort.
- I3. With the option off, routing is byte-identical to today.
- I4. An uncertain deterministic result still abstains.
- I5. No second call, no retry, no new data stored. The prompt, model, effort and limits of Story 0035 are unchanged.

## 5. Increments

| Increment | Content | Authorization |
|---|---|---|
| **0. Measure the benefit** | Read the A1 and A2 demand from the recorded candidates. Write about 20 labelled cases, including requests whose demand the rules underestimate and benign requests that must not be raised. Run the deterministic side offline. | Offline: covered by a Gate 2 approval of Increment 0. The Haiku calls need a separate approval. |
| **1. Implement, off by default** | A core function without risks, the option, the status line, tests and `npm run qualify:claude` against the fake API | Separate |
| **2. Live qualification** | A few real turns in Claude Desktop, then the owner's decision on a release | Separate |

**Stop rule for Increment 0 (proposed).** Continue to Increment 1 only if the candidate corrects at least 5 underestimated cases, with no benign case raised. Otherwise close the Story and keep SHADOW.

## 6. Out of scope

Risk admission and the F5 gap (6 of 9 required risks not delivered in Stage B), routing of uncertain results, OpenAI routing, lowering a profile, prompt or model changes, release.

**F5 stays open.** This path does not improve security, data-loss or correctness cases.

## 7. Owner decisions before Gate 2

- **D1.** Start with Increment 0 (recommended), or go straight to Increment 1.
- **D2.** Accept the stop rule of §5, or set another one.
- **D3.** Raise demand and scope (as chosen), or demand only (simpler, almost the same effect).
