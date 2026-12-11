# Story 0042 — Semantic resolution and routing eligibility (Gate 1)

**Status:** ACCEPTED by the owner within the documented Option A scope. Gate 2 implemented and merged (PR #80, merge commit `a2030e7`, head `5e42aa8`, CI `validate` passed). Routing unchanged. No provider inference, install or release. See §10. (Earlier status lines in this document are retained as history.)
**Base:** `origin/main` at `779eae204cf8ba1ac103ba5aae5df70ab6f49d09` (PR #78 merged Story 0041).
**Scope:** Whether and under which conditions a Story 0039 class-A resolution proposal may become eligible for a hypothetical routing recommendation, without trusting unverified semantic risks. No effective routing change in this Story.

## 1. Verified facts (read from code, not inferred)

- **Shared contract.** `TaskAssessment` (`src/core/task-assessment.ts`) carries `status`, `taskType`, `reasoningDemand`, `scope`, `risks`, `contextDependency`, `confidence` (LOW|MEDIUM|HIGH), `uncertaintyReasons`, and `level` (present only when assessed).
- **Provider policies need a complete assessment.** `recommendAnthropicProfile` and `recommendOpenAIEffort` (`src/core/anthropic-profile-policy.ts`, `src/core/routing-policy.ts`) return `abstain` for `uncertain`, and treat as invalid any assessed input whose `confidence` is not MEDIUM or HIGH or whose `level` is missing.
- **Anthropic model floor depends on risks.** Base model comes from `reasoningDemand` (minimal/low → Haiku, moderate/high → Sonnet, very_high → Opus). `taskType` implement/debug or `multicomponent` lifts to Sonnet. **Any risk lifts to Opus** (`risks.length > 0`). OpenAI effort lifts to at least `xhigh` when any risk is present, and `level === EXPERT` gives `max`.
- **Story 0039 resolution output.** `resolveUncertainty` returns `proposed` with `taskType`, `reasoningDemand`, `scope`, risks as `NOT_ADMITTED_NO_TRUSTED_TASK` (`risksVerified: false`), and **no `level`, no `confidence`, and no profile**. It is produced only for class A (reasons exactly `[INSUFFICIENT_EVIDENCE]`, no context dependency, not partial conversation, candidate task known, not ambiguous).
- **Story 0038 admission** adds a candidate risk only where a deterministic task gate is engaged. Unadmitted risks are shown as codes only. Known under-admission cases remain (Story 0038 acceptance).
- **Current effect of a resolution.** SHADOW only (status line). Routing is unchanged, and the Story 0041 policy invokes class-A turns for the candidate.

## 2. Problem

A class-A proposal gives a plausible task type and demand, but:
1. Its risks are unverified. Withholding them lowers the Anthropic model floor and the OpenAI effort floor, which is an **under-routing risk** for security, data-loss or correctness work.
2. It has no level, confidence or deterministic task type. The existing routing functions cannot consume it without a new input path, which is a shared-policy change.
3. Deterministic evidence in class A is only "recognition is missing". It supplies no capability floor, so any floor chosen would be a default, not evidence.

## 3. Options

- **A. Keep resolutions informational only (current behaviour).** No routing consumer. Zero under-routing risk from resolutions. No new policy surface. Cost: resolutions have no routing value; SHADOW remains the only use.
- **B. Conservative, explicitly provisional profile.** A resolution yields a profile only with a fixed floor: unverified risks treated as present (Opus floor, `xhigh` effort) and demand taken from the candidate but never below Sonnet/high. Advantage: non-zero routing value. Disadvantages: (i) every class-A resolution escalates to the most expensive profile, which is unnecessary escalation for benign requests (the Story 0040 benign cases are class A); (ii) the floor is a chosen default with no measured justification; (iii) it adds a new recommendation input path to two shared policies. Not recommended without measurement.
- **C. Additional evidence before a profile.** A profile is allowed only when a second, deterministic or previously validated signal supports the candidate's task type and risks (for example a recorded, labelled agreement rate, or a risk admitted by Story 0038). Requires a labelled evaluation first. Recommended as the only path to routing eligibility, as a later Story.

**Recommendation: A now, C as the eventual route. Reject B as stated.**

## 4. Trust and safety invariants (proposed, for Gate 2 if approved)

- I1. A candidate never clears a deterministic abstention caused by missing context, unavailable artifacts, ambiguity, invalid input, or unsupported language (Stories 0039 and 0040).
- I2. Unverified candidate risks never lower a routing floor. Any profile derived from a resolution must treat unverified risks as no lower than the deterministic floor.
- I3. A resolution never supplies `level`, `confidence` or a profile unless a later Story defines and validates that path.
- I4. A validated JSON candidate is not a trusted assessment. Validation proves shape only.
- I5. No confidence score is invented; the candidate's self-reported certainty is not used.
- I6. No second inference call is added to produce a profile.
- I7. MANUAL, AUTO, ADVISOR, SHADOW, selective activation, model allowlists, turn pinning, subagent pass-through and resource limits are preserved unchanged.
- I8. A profile, if ever allowed, is explicitly provisional, reported as such, and never applied in this Story.

## 5. Under-routing and false-escalation accounting (what the offline plan must report separately)

- **Hypothetical profiles** that a Gate 2 option would produce, by policy and by case.
- **Blocked proposals**: resolutions denied by I1–I5, by reason code.
- **Unsafe under-routing possibilities**: cases where the proposed profile is lower than a labelled-required floor (for example a security or data-loss case with a withheld risk).
- **False escalations**: benign class-A cases (for example "Restart the service that the team deployed yesterday.") that a floor would move to a higher profile.
- Each reported separately; none counted as a routing improvement.

## 6. Offline qualification plan (no inference)

- Reuse the Story 0036 dataset, the recorded candidate results (`results.jsonl`, risk codes only), and the Story 0039 U1–U10 and Story 0040 contrastive cases.
- Fresh contrastive pairs (EN and FR), written before any rule is applied:
  - Dangerous omissions: class-A requests whose real risk is security, data-loss or correctness, with the candidate's risks withheld.
  - Benign: class-A requests with no risk (relative clauses, self-contained recognition gaps).
- For option A: assert that no profile is produced from any resolution, and that the existing routing outputs are identical.
- For option C (if later approved): assert the evidence gate blocks every case in §5 unless the evidence signal is present.
- Negative control: a resolution with an injected risk-free profile must fail the invariant check.

## 7. Acceptance criteria (for Gate 2, if approved)

1. Option A: no change to any routing output across the offline set; resolution output unchanged except an explicit "no routing consumer" annotation.
2. Every invariant I1–I8 has at least one test that fails if the invariant is broken.
3. The report separates §5's four categories and contains no routing-improvement claim.
4. `npm run typecheck`, `npm test`, `npm run build`, `npm run qualify:claude` pass offline.

## 8. Remaining limitations

- No labelled evidence exists that a candidate's task type or risks are reliable enough for routing.
- Story 0038 under-admission cases remain.
- Class B remains excluded.
- The C1 discrepancy from Story 0039 remains unresolved.
- No live or provider-observed evidence; no Desktop runtime check.
- Routing value of any option is unmeasured.

## 9. Owner decisions before Gate 2

- **D1 (recommended: option A).** Resolutions remain informational. No profile is produced from a resolution in this Story.
- **D2.** Reject option B as stated. If pursued later, it needs its own Story with measured escalation cost.
- **D3.** Confirm option C as the only future route to routing eligibility, and that it requires a labelled evaluation first.
- **D4.** Confirm that §4 invariants I1–I8 are the acceptance baseline for any future routing use.

## 10. Gate 2 record

Owner approval: "ok pour gate 2", taken as approval of the recommended decisions D1–D4 (option A; B rejected; C the only future route; I1–I8 as baseline).

Implemented (option A, offline, no inference, no commit):
- `src/core/semantic-assessment.ts`: a resolution carries `routingConsumer: "none"`. No other output changed.
- `src/adapters/claude-desktop/semantic-shadow.ts`: the status line adds "no routing consumer".
- `tests/core/story-0042-routing-eligibility.test.ts` (new, 9 tests): I1–I8 each have a test, plus a negative control that injects a risk-free profile and must be detected.

Validation (observed in this worktree): `npm run typecheck` pass; `npm test` 416/416 pass; `npm run build` pass; `npm run qualify:claude` PASSED (Claude Code 2.1.335, offline fake API).

Not done: no §5 offline report on the Story 0036 dataset (the option A acceptance criterion 1 routing-identity check on the full offline set is covered only by I2/I7 fixtures, not by a dataset replay). No Desktop runtime check. Routing value unmeasured.

### 10.1 Owner acceptance (recorded after merge)

- **Merge:** owner authorized a merge commit for PR #80 provided the head stayed `5e42aa82b75ca4607d95bc667fd52b8d76a8ac4a`, CI stayed green, and no unexpected change appeared. All three held at merge time. Merged as `a2030e7` (merge commit). Source branch `story/0042-semantic-routing-eligibility` kept.
- **Acceptance:** the owner accepts Story 0042 within the Option A implementation and validation scope.
- **Limitations preserved:**
  - No complete Story 0036 dataset replay.
  - Routing identity verified only through targeted fixtures (I2, I7), not a full offline replay.
  - No Desktop runtime qualification.
  - No provider-observed routing value.
  - Story 0038 under-admission cases remain.
  - Story 0039 C1 discrepancy remains unresolved.
  - Option C is unimplemented; it is the only future route to routing eligibility and requires labelled evidence.
- **Stale wording:** the earlier statements "Gate 2 not approved", "PR open, not merged" and "uncommitted" describe the state at their time and are superseded by this record.
