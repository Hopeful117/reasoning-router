# Story 0045 — Transmitting the risks the candidate finds (Gate 1)

**Status:** CLOSED BY THE OWNER (2026-12-26), stop rule not met. The one authorized campaign ran (40 Haiku calls, §11): the proposed rules deliver 5 of 15 required risks, and 10 were needed. **The current admission table is kept.** No production code, routing or prompt changed. Sections 2 to 6 are the proposal as it stood before the campaign.
**Base:** `main` at `4e62880`. Stage B results: Story 0043 §18.
**Scope:** Explain why 6 of the 9 required risks found by Haiku in Stage B are not delivered (F5), propose admission rules that deliver them without admitting false alerts, and compare the rules offline.
**Relation to Story 0044:** compatible. Story 0044 routes demand and scope only, and no candidate risk may reach a profile (its I1). The rules here change only which risks SHADOW reports as admitted.

## 1. Why each risk is blocked (read and computed from code)

| Risk | Deterministic result | Where it stops |
|---|---|---|
| D2 `correctness` | assessed, `implement` ("corrige" is a repair verb with no known symptom) | `ADMISSION_TASKS`: `correctness` is admitted for `debug`, `audit` and `verify` only |
| E3 `security`, N1 `correctness`, N2 `data_loss` | uncertain, `INSUFFICIENT_EVIDENCE` | `overlayCandidate` returns an uncertain result unchanged; `resolveUncertainty` marks every risk `NOT_ADMITTED_NO_TRUSTED_TASK` |
| E1 `security`, N3 `concurrency` | uncertain, `CONTEXT_REQUIRED` ("test it.", "the same job") | Same stop, and earlier: the activation policy never calls the model (`SKIP_CONTEXT_MISSING`, F6) |

The opposite error, M2 `data_loss` ("Renomme le fichier config.old en config.bak."), passes because the table admits `data_loss` for `transform`.

**Delivery is not routing.** For E1, E3, N1, N2 and N3 the profile still abstains even with the risk delivered: an uncertain result has no demand or level (Story 0042). Only D2 could change a hypothetical profile.

## 2. Rules

| Rule | Content | Why |
|---|---|---|
| **A** | Do not admit `data_loss` on a recognised `transform` | Removes the M2 error |
| **B** | Admit `correctness` on `implement` when the classifier has recorded `repair_demotion` and the edit is not `mechanical` | Something is being repaired, so something is wrong. The signal already exists in `confidenceLimiters`; no new word list |
| **C** | On a class A request (Story 0039) that the candidate does not call ambiguous, apply the Story 0038 table to the **candidate's** task type and scope | The only path that can reach E3, N1 and N2. It trusts the candidate's task type, which Stories 0038 and 0039 refuse, so it needs its own outcome code, such as `ADMITTED_PROVISIONAL` |
| **Demand guard** | On recognised transformations and repairs, a candidate demand of `minimal` or `low` blocks the risk. It replaces the total ban of rule A | Written **after** seeing the synthetic results of §4 |

**Rejected.**
- *Admit everything.* See §3 and §4.
- *Admit `correctness` on every `implement`.* It fixes D2 but certainly adds a false alert on M1, a plain variable rename.
- *Apply the demand guard to rule C too.* Haiku's demand for E3 is outside `moderate`–`high`, so the guard could block a real security risk. Demand and risk are independent.

## 3. Stage B cases

The raw candidates are on the owner's machine. For each case, every possible candidate that agrees with the aggregate report was enumerated, and each rule was run on all of them. A result below holds for **all** of them unless marked "possible".

| Rule | Required risks delivered (of 9) | False alerts, no required risk | Extra risks on a risky case |
|---|---|---|---|
| Current | 3 | M2 | none |
| Everything | 9 | M1, M2, at least one of `correctness` or `distributed` on I1; M3 and B6 possible | N1 |
| `correctness` on every `implement` | 4 | M1, M2; I1 and B6 possible | none |
| A | 3 | none | none |
| B | 4 (D2) | M2 | none |
| C | 6 (E3, N1, N2) | M2 | N1 possible |
| **A + B + C**, with or without the demand guard | **7** | **none** | N1 possible |

RA1 has no risk label and is not scored. E1 and N3 stay blocked under every rule except "everything".

**This table is not evidence that the rules generalise.** They were written to fix these cases, so a good score here is expected.

### 3.1 Exact replay (2026-12-26)

The owner ran `rules --live` on the recorded candidates, with no model call. Every bound above holds, and the "possible" entries are now settled:

- **A + B + C, with or without the demand guard: 7 of 9 delivered, no false alert.** The only extra risks are `distributed` and `concurrency` on N1.
- "Everything" gives false alerts on M1, M2, M3, I1 and B6. `correctness` on every `implement` gives them on M1, M2, I1 and B6.

What the answers add:

- **The guard is right to leave rule C alone.** Haiku gives E3 and E1 a `low` demand together with a correct `security` risk.
- **The ambiguity check works on M3**, where it stops a false `concurrency`, but it would also block E1: Haiku calls E1 ambiguous. Calling the model on E1 would therefore not be enough. N3 is not called ambiguous, so F6 is its only obstacle.
- **D2 has a second possible signal.** Haiku answers `debug` where the classifier says `implement`; on M1 and I1 it does not. Rule B could require it. This is one case, seen after the fact: observe it in the campaign, do not adopt it now.
- **Story 0044.** Haiku answers `high` for A1 and A2, which is already the deterministic demand. The demand-and-scope path would have changed no profile in the 25 cases.

This confirms the rules on the cases they were written for. It does not reduce the overfitting of §5.

## 4. Other cases

**Synthetic set: 40 cases, EN and FR** ([file](../../data/semantic-evaluation/story0045/risk-transmission-cases-v1.json), SHA-256 `e9e48619cb029ce90d860940c114618b165cfaa3b927be8c028a683473bb5f0f`). Requests, labels and candidates were frozen before the rules were run on them. The candidates are invented and pessimistic: each names the required risks **plus** one or two false ones. The set shows what a rule lets through if Haiku is wrong, not how often Haiku is wrong.

| Rule | Delivered (of 15) | False alerts, 25 cases with no required risk | Extra risks on risky cases |
|---|---|---|---|
| Current | 2 | 3 | 5 |
| Everything | 15 | 26 | 15 |
| `correctness` on every `implement` | 6 | 13 | 5 |
| A | **0** | 1 | 5 |
| B | 6 | 7 | 5 |
| C | 8 | 5 | 11 |
| A + B + C | 10 | 7 | 11 |
| A + B + C with the demand guard | 11 | 3 | 11 |

- **Rule A alone loses real risks**: TR2 (rename files, overwriting existing ones) and TR3 (reformat an export over its original). The guard recovers TR2, not TR3.
- **Rule B cannot tell a wrong total from a wrong colour** (RB3 to RB6). The guard separates them only because the invented candidates say `low` there. Whether Haiku does is unknown.
- **Still missed with every rule except "everything":** UR1 (flagged `UNSUPPORTED_LANGUAGE`), UR4 (`correctness` on an unrecognised `implement`) and UR7 (`distributed` with a deterministic `single` scope).

**Story 0036 cases (real Haiku answers).** Derived from the recorded risks and codes in Stories 0036, 0038 and 0043, because the raw answers are not in the repository. Delivered required risks go from 3 to 6 of 8: I1, I2 and F-I4 are gained; F-R2 (`correctness` on `implement`) and F-R3 (declared ambiguous) stay blocked. Two costs: an extra `concurrency` on I1 and F-I4, and **"Fix it." (A1) gets `correctness` again** through rule B, the hypothetical escalation that Story 0038 removed.

**A real false alert that no rule here removes.** Reported by the Story 0044 campaign (PR #88) from its aggregate report: E9b ("Debug the typo that makes the login button label show the wrong word.") is wrongly escalated once admitted risks are applied. The current table already admits that risk, because the task is `debug`; the exact risk is not known. A, B, C and the guard all leave `debug` unchanged, so they keep the error.

## 5. Overfitting

- The rules and the 40 new cases have the same author, who knew the 25 Stage B cases and the rules in mind. Agreement between them is weak evidence.
- Rule A rests on one real case (M2), rule B on one (D2), and rule C on three, plus three from Story 0036.
- The demand guard was added after seeing §4, so its score there is fitted.
- Only new requests answered by Haiku and labelled before the answers can settle it. That needs a separately authorized campaign. The 25 cases must not be used again as proof.

## 6. Recommendation

Keep **A + B + C with the demand guard** as the single candidate to test. Do not put it in the core yet.

1. **Exact replay, offline: done** (§3.1).
2. **One small campaign**, authorized by the owner on 2026-12-26 and run the same day (§11): at most 40 Haiku calls, one for each request of §4. Their labels were frozen before any answer from Haiku, and 25 of them are benign. It is distinct from the campaign of Story 0044.
3. **Only then** a Gate 2 that changes admission in SHADOW, with routing unchanged.

**Proposed stop rule for step 2:** continue only with at least 10 of 15 required risks delivered and at most 1 false alert on the 25 benign cases. Otherwise keep the current table and close the Story.

The first version of this section asked for 80% of required risks and no false alert. That was not a fair test: with a perfect candidate the rules deliver 11 of 15 (§4), so 80% was almost out of reach. The rule was changed before any answer from Haiku on these requests.

## 7. Invariants for any Gate 2

- I1. No effective routing change, and no candidate risk reaches a profile (Story 0044 I1).
- I2. Deterministic risks are never removed.
- I3. A risk admitted by rule C has its own code and never produces a profile (Story 0042).
- I4. A missing context, an ambiguous request or an invalid candidate still admits nothing.
- I5. No new call, prompt change or stored data.

## 8. Reproduce

```sh
npm run evaluate:stage-b -- rules                                      # synthetic cases
npm run evaluate:stage-b -- rules --cases <cases-v2.json> --live       # recorded Stage B candidates; reads only
```

The rules are in `scripts/semantic-evaluation/risk-rules.ts` and are not imported by the plugin. The enumeration of §3 used a temporary script that is not in the repository; the second command gives the exact results of §3.1.

## 9. Out of scope

E1 and N3: delivering them means calling the model on requests that seem to need context, which OD-1 and OD-2 of Story 0043 decided not to do. Also: routing of risks or of uncertain results, the any-risk Opus floor, prompt changes, OpenAI routing, release.

## 10. Owner decisions

- **D1.** Accept A + B + C with the demand guard as the one candidate to test (recommended), a smaller set, or stop here.
- **D2.** Authorize the campaign of §6 step 2, at most 40 calls. **Authorized on 2026-12-26 for one campaign, now used.**
- **D3.** Accept the stop rule of §6.
- **D4.** Close the Story and keep the current rules: **confirmed on 2026-12-26.** D1 to D3 no longer apply.

## 11. Campaign results (live, 2026-12-26)

**Execution.** 40 calls, 40 valid candidates, no stop. 12,921 input and 5,276 output tokens; at most 2.1 s per call, process startup included. Source: the report pasted by the owner. The requests and labels are those frozen in §4, unchanged.

| Rule | Delivered (of 15) | False alerts, 25 cases with no required risk |
|---|---|---|
| Current | 2 | 1 (TB1) |
| Everything | 15 | 5 (RB3, TB1, TB2, AM1, AM2) |
| `correctness` on every `implement` | 6 | 2 (RB3, TB1) |
| A | 0 | 0 |
| B | 6 | 2 (RB3, TB1) |
| C | 5 | 1 (TB1) |
| A + B + C | 7 | 1 (RB3) |
| **A + B + C with the demand guard (the candidate under test)** | **5** | **0** |

**Verdict.** The stop rule (§6) asked for at least 10 delivered and at most 1 false alert. The second part is met, the first is not, with or without the guard. 5 of 15 is 33% (95% Wilson interval 15–58%).

**Why the rules fail on real answers.**
- **The demand guard blocks real risks.** Haiku rates RR2 and RR3 (wrong totals, missing last day) as `low`, exactly like RB3 (lint warnings). It gives `low` to 7 of the 15 risky requests. A low demand does not mean a low risk.
- **The ambiguity check blocks real risks too.** Haiku calls 5 of the 15 risky requests ambiguous (TR1, TR2, TR3, UR5, UR8). Rule C therefore loses UR5 and UR8 (TR1 would also be stopped by its `transform` task type). The check also stops the false alerts on TB2 and AM1, so removing it is not free.
- **Haiku's `debug` answer is not a better signal** for rule B (§3.1): it also answers `debug` for RB3, RB4 and RB5, and RB3 carries `correctness`.
- UR1, UR4 and UR7 stay blocked for the reasons given in §4.

**What the campaign does show.** Haiku names all 15 required risks, as it named all 9 in Stage B. It names a false one on 5 of the 25 other requests, far less often than the pessimistic candidates of §4 assumed. The information is in the answers; the fields we ask for do not separate the good risks from the false ones.

**Recommendation.**
1. Keep the Story 0038 table unchanged, and keep candidate risks out of routing (Story 0044 I1).
2. Do not tune these rules on the 40 cases. They have now been seen, and a rule fitted to them would need new cases.
3. If the subject is reopened, change the question rather than the filter: have Haiku say, for each risk, whether the request states it or it is only possible (the bounded evidence of Story 0038 §5, approach B). That is a prompt and schema change, with its own Story, new cases and a new authorization. Not recommended now, because no routing path uses these risks.

**Limits.** 40 synthetic requests, one answer each, one model, labels written by the author and not reviewed by the owner.
