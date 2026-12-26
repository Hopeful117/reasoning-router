# Story 0045 — Transmitting the risks the candidate finds (Gate 1)

**Status:** GATE 1 PROPOSAL (2026-12-26). The owner asked for this offline study. Gate 2 is **not authorized**. No production code, routing, prompt or inference change.
**Base:** `main` at `4e62880`. Stage B results: Story 0043 §18 (PR #88).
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

## 5. Overfitting

- The rules and the 40 new cases have the same author, who knew the 25 Stage B cases and the rules in mind. Agreement between them is weak evidence.
- Rule A rests on one real case (M2), rule B on one (D2), and rule C on three, plus three from Story 0036.
- The demand guard was added after seeing §4, so its score there is fitted.
- Only new requests answered by Haiku and labelled before the answers can settle it. That needs a separately authorized campaign. The 25 cases must not be used again as proof.

## 6. Recommendation

Keep **A + B + C with the demand guard** as the single candidate to test. Do not put it in the core yet.

1. **Exact replay, offline, no call.** The owner runs `rules --live` on the recorded candidates before their deletion on 2027-01-02. It replaces the bounds of §3 with exact results and says whether the guard and rule C hold on real answers.
2. **One small campaign**, separately authorized: about 40 new cases, half of them benign requests that invite a false alert (repairs of appearance, file moves, vague clean-ups). It can share its calls with Increment 0 of Story 0044.
3. **Only then** a Gate 2 that changes admission in SHADOW, with routing unchanged.

**Proposed stop rule for step 2:** continue only with no false alert on a benign case and at least 80% of required risks delivered. Otherwise keep the current table and close the Story.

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

The rules are in `scripts/semantic-evaluation/risk-rules.ts` and are not imported by the plugin. The enumeration of §3 used a temporary script that is not in the repository; the second command supersedes it.

## 9. Out of scope

E1 and N3: delivering them means calling the model on requests that seem to need context, which OD-1 and OD-2 of Story 0043 decided not to do. Also: routing of risks or of uncertain results, the any-risk Opus floor, prompt changes, OpenAI routing, release.

## 10. Owner decisions

- **D1.** Accept A + B + C with the demand guard as the one candidate to test (recommended), a smaller set, or stop here.
- **D2.** Authorize the campaign of §6 step 2, alone or combined with Story 0044. **Not requested until step 1 is read.**
- **D3.** Accept the stop rule of §6.
