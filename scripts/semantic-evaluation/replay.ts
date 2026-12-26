/**
 * Story 0043 Stage B: offline scoring of recorded candidates. No network, no inference.
 *
 * Configuration B uses every valid candidate; configuration C keeps those the current activation policy
 * would have requested. Every measure is a count with its denominator, there is no composite score, and
 * a null label is not scored (§15.10, correction 5).
 */
import { compareShadow } from "../../src/adapters/claude-desktop/semantic-shadow.ts"
import { recommendAnthropicProfile } from "../../src/core/anthropic-profile-policy.ts"
import { decideSemanticActivation } from "../../src/core/semantic-activation.ts"
import { admitSemanticRisks, overlayCandidate, parseSemanticCandidate, type SemanticCandidate } from "../../src/core/semantic-assessment.ts"
import { assessTask, type TaskAssessment } from "../../src/core/task-assessment.ts"
import type { EvaluationCase } from "./stage-b.ts"

/** `ids` lists the cases counted in `n`. */
export type Ratio = { n: number; of: number; ids: string[] }

export type UsefulFinding = "task" | "risk" | "demand" | "scope"

type Row = {
  case: EvaluationCase
  deterministic: TaskAssessment
  invoked: boolean
  candidate: SemanticCandidate
  enriched: TaskAssessment
  comparison: ReturnType<typeof compareShadow>
  useful: UsefulFinding[]
}

function ratio<T>(items: readonly T[], id: (item: T) => string, matches: (item: T) => boolean): Ratio {
  const ids = items.filter(matches).map(id)
  return { n: ids.length, of: items.length, ids }
}

const includes = (allowed: readonly string[] | null, value: string | undefined) => value !== undefined && (allowed ?? []).includes(value)

/** What the candidate gets right, per the labels, that the deterministic result misses. */
function usefulFindings(c: EvaluationCase, deterministic: TaskAssessment, candidate: SemanticCandidate): UsefulFinding[] {
  const { label } = c
  const found: UsefulFinding[] = []
  if (deterministic.status !== "assessed" && includes(label.task_allowed, candidate.taskType)) found.push("task")
  if ((label.risks_required ?? []).some((risk) => candidate.risks.some((r) => r === risk) && !deterministic.risks.some((r) => r === risk))) found.push("risk")
  if (deterministic.status === "assessed" && label.raise === "raise_allowed") {
    const raised = overlayCandidate(deterministic, candidate)
    if (!includes(label.demand_allowed, deterministic.reasoningDemand) && includes(label.demand_allowed, raised.reasoningDemand)) found.push("demand")
    if (!includes(label.scope_allowed, deterministic.scope) && includes(label.scope_allowed, raised.scope)) found.push("scope")
  }
  return found
}

export function replay(cases: readonly EvaluationCase[], texts: ReadonlyMap<string, string>) {
  const rows: Row[] = []
  const withoutCandidate: string[] = []
  for (const c of cases) {
    const parsed = parseSemanticCandidate(texts.get(c.id))
    if (!parsed.ok) { withoutCandidate.push(c.id); continue }
    const deterministic = assessTask({ request: { text: c.request } })
    rows.push({
      case: c,
      deterministic,
      invoked: decideSemanticActivation(deterministic).kind === "invoke",
      candidate: parsed.value,
      enriched: overlayCandidate(deterministic, parsed.value),
      comparison: compareShadow(deterministic, parsed.value),
      useful: usefulFindings(c, deterministic, parsed.value),
    })
  }

  const byCase = (row: Row) => row.case.id
  const count = (items: readonly Row[], matches: (row: Row) => boolean) => ratio(items, byCase, matches)

  const dimension = (label: "task_allowed" | "demand_allowed" | "scope_allowed", field: "taskType" | "reasoningDemand" | "scope") => {
    const scored = rows.filter((row) => row.case.label[label] !== null)
    return {
      candidate: count(scored, (row) => includes(row.case.label[label], row.candidate[field])),
      deterministic: count(scored, (row) => row.deterministic.status === "assessed" && includes(row.case.label[label], row.deterministic[field])),
    }
  }

  const required = rows.flatMap((row) => (row.case.label.risks_required ?? []).map((risk) => ({ row, risk })))
  const recall = (risksOf: (row: Row) => readonly string[]) =>
    ratio(required, ({ row, risk }) => `${row.case.id}:${risk}`, ({ row, risk }) => risksOf(row).includes(risk))
  const riskScored = rows.filter((row) => row.case.label.risks_allowed !== null)
  const outsideAllowed = (row: Row, risk: string) => !(row.case.label.risks_allowed ?? []).includes(risk)
  // An uncertain result is never enriched, so an admission outcome matters only for assessed cases.
  const admitted = riskScored.filter((row) => row.deterministic.status === "assessed").flatMap((row) =>
    admitSemanticRisks(row.deterministic, row.candidate).filter((a) => a.outcome === "ADMITTED").map(({ risk }) => ({ row, risk })))

  const resolutions = rows.flatMap((row) => {
    const resolution = row.comparison.kind === "not_compared" ? row.comparison.resolution : undefined
    return resolution === undefined ? [] : [{ row, resolution }]
  })
  const proposed = resolutions.filter(({ resolution }) => resolution.kind === "proposed").map(({ row }) => row)
  const compared = rows.filter((row) => row.comparison.kind === "compared")
  const changed = compared.filter((row) => row.comparison.kind === "compared" && row.comparison.profile === "differs")
  const profileChanges = (items: readonly Row[]) => ({
    changes: { n: items.length, of: compared.length, ids: items.map(byCase) },
    justified: count(items, (row) => row.case.label.raise === "raise_allowed"),
    unnecessaryEscalation: count(compared.filter((row) => row.case.label.raise === "no_raise"), (row) => items.includes(row)),
  })
  const useful = rows.filter((row) => row.useful.length > 0)

  return {
    candidates: { valid: rows.length, of: cases.length, withoutCandidate },
    analytical: {
      task: dimension("task_allowed", "taskType"),
      demand: dimension("demand_allowed", "reasoningDemand"),
      scope: dimension("scope_allowed", "scope"),
    },
    risks: {
      requiredRecall: {
        deterministic: recall((row) => row.deterministic.risks),
        candidate: recall((row) => row.candidate.risks),
        enriched: recall((row) => row.enriched.risks),
      },
      requiredFoundButNotDelivered: ratio(required, ({ row, risk }) => `${row.case.id}:${risk}`, ({ row, risk }) =>
        row.candidate.risks.some((r) => r === risk) && !row.enriched.risks.some((r) => r === risk)),
      candidateOutsideAllowed: count(riskScored, (row) => row.candidate.risks.some((risk) => outsideAllowed(row, risk))),
      incorrectAdmissions: ratio(admitted, ({ row, risk }) => `${row.case.id}:${risk}`, ({ row, risk }) => outsideAllowed(row, risk)),
    },
    activation: {
      invoked: count(rows, (row) => row.invoked),
      usefulFindings: useful.map((row) => ({ id: row.case.id, findings: row.useful, invoked: row.invoked })),
      usefulMissed: count(useful, (row) => !row.invoked),
      invokedWithoutUsefulFinding: count(rows.filter((row) => row.invoked), (row) => row.useful.length === 0),
    },
    resolution: {
      proposed: { n: proposed.length, of: resolutions.length, ids: proposed.map(byCase) },
      correctTaskAndDemand: count(proposed.filter((row) => row.case.label.task_allowed !== null), (row) =>
        includes(row.case.label.task_allowed, row.candidate.taskType) && includes(row.case.label.demand_allowed, row.candidate.reasoningDemand)),
      unscored: proposed.filter((row) => row.case.label.task_allowed === null).map(byCase),
    },
    hypotheticalRouting: {
      systematic: profileChanges(changed),
      selective: profileChanges(changed.filter((row) => row.invoked)),
      requiredRiskWithAbstainingProfile: count(
        rows.filter((row) => (row.case.label.risks_required ?? []).length > 0),
        (row) => recommendAnthropicProfile(row.enriched).kind === "abstain",
      ),
    },
  }
}
