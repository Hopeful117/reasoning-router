/**
 * Story 0044 Increment 0: what routing would do if a candidate could raise demand and scope, never risks.
 * Offline scoring of recorded candidates; nothing here is used by the product.
 */
import { recommendAnthropicProfile } from "../../src/core/anthropic-profile-policy.ts"
import { decideSemanticActivation } from "../../src/core/semantic-activation.ts"
import { overlayCandidate, parseSemanticCandidate } from "../../src/core/semantic-assessment.ts"
import { assessTask, type ReasoningDemand, type TaskAssessment } from "../../src/core/task-assessment.ts"
import type { Ratio } from "./replay.ts"
import type { EvaluationCase } from "./stage-b.ts"

const ORDER: readonly string[] = ["minimal", "low", "moderate", "high", "very_high"] satisfies ReasoningDemand[]
const rank = (demand: string | undefined) => ORDER.indexOf(demand ?? "")

function profileOf(assessment: TaskAssessment): string {
  const result = recommendAnthropicProfile(assessment)
  return result.kind === "recommend" ? `${result.profile.model} ${result.profile.effort}` : "abstain"
}

/** Only cases that could be routed count: assessed, selected by the policy, with a demand label and a valid candidate. */
export function scoreDemandRouting(cases: readonly EvaluationCase[], texts: ReadonlyMap<string, string>) {
  const rows = cases.flatMap(({ id, request, label }) => {
    const before = assessTask({ request: { text: request } })
    const parsed = parseSemanticCandidate(texts.get(id))
    if (!parsed.ok || before.status !== "assessed" || label.demand_allowed === null || decideSemanticActivation(before).kind !== "invoke") return []
    const after = overlayCandidate(before, { ...parsed.value, risks: [] })
    const ranks = label.demand_allowed.map(rank)
    return [{
      id, before, after, lowest: Math.min(...ranks), highest: Math.max(...ranks),
      change: { id, demand: `${before.reasoningDemand} -> ${after.reasoningDemand}`, profile: `${profileOf(before)} -> ${profileOf(after)}` },
      changed: profileOf(before) !== profileOf(after),
    }]
  })
  type Row = (typeof rows)[number]
  const ratio = (items: readonly Row[], matches: (row: Row) => boolean): Ratio => {
    const ids = items.filter(matches).map((row) => row.id)
    return { n: ids.length, of: items.length, ids }
  }
  const underestimated = rows.filter((row) => rank(row.before.reasoningDemand) < row.lowest)
  const sufficient = rows.filter((row) => rank(row.before.reasoningDemand) >= row.lowest)
  return {
    routable: rows.length,
    /** The demand was too low and the candidate brings it into the allowed range. */
    corrected: ratio(underestimated, (row) => rank(row.after.reasoningDemand) >= row.lowest && rank(row.after.reasoningDemand) <= row.highest),
    /** The demand was already enough and the profile still changes. */
    needlessChanges: ratio(sufficient, (row) => row.changed),
    aboveAllowed: ratio(rows, (row) => rank(row.after.reasoningDemand) > row.highest && rank(row.after.reasoningDemand) > rank(row.before.reasoningDemand)),
    changes: rows.filter((row) => row.changed).map((row) => row.change),
  }
}
