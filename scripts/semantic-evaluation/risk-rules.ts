/**
 * Story 0045: offline comparison of candidate rules for transmitting semantic risks. Nothing here is used by the
 * plugin: production admission stays `admitSemanticRisks` (Story 0038). No network, no inference.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { admitSemanticRisks, resolveUncertainty, type SemanticCandidate } from "../../src/core/semantic-assessment.ts"
import { assessTask, type TaskAssessment, type TaskRisk } from "../../src/core/task-assessment.ts"

/** Returns the candidate risks a rule adds to the deterministic ones. */
export type RiskRule = (deterministic: TaskAssessment, candidate: SemanticCandidate) => TaskRisk[]

const added = (deterministic: TaskAssessment, candidate: SemanticCandidate) =>
  candidate.risks.filter((risk) => !deterministic.risks.includes(risk))

const current: RiskRule = (deterministic, candidate) => deterministic.status !== "assessed" ? []
  : admitSemanticRisks(deterministic, candidate).filter((a) => a.outcome === "ADMITTED").map((a) => a.risk)

const union = (...rules: RiskRule[]): RiskRule => (deterministic, candidate) =>
  [...new Set(rules.flatMap((rule) => rule(deterministic, candidate)))]

const correctnessOnImplement = (when: (deterministic: TaskAssessment) => boolean): RiskRule => (deterministic, candidate) =>
  deterministic.status === "assessed" && deterministic.taskType === "implement" && when(deterministic)
    ? added(deterministic, candidate).filter((risk) => risk === "correctness") : []

/** Rule A: a recognised transformation is not enough to admit a data-loss risk. */
const withoutTransform: RiskRule = (deterministic, candidate) =>
  deterministic.taskType === "transform" ? [] : current(deterministic, candidate)

/** Rule B: the classifier already records that a repair verb was read as `implement`; a typo fix is `mechanical`. */
const repair = correctnessOnImplement((deterministic) =>
  deterministic.confidenceLimiters.includes("repair_demotion") && !deterministic.reasoningDemandDrivers?.includes("mechanical"))

/**
 * Rule C: on a self-contained request the classifier does not recognise, and that the candidate does not call ambiguous
 * (Story 0039 class A), apply the Story 0038 table to the candidate's own task type and scope.
 */
const unrecognised: RiskRule = (deterministic, candidate) =>
  resolveUncertainty(deterministic, candidate, 0).kind !== "proposed" ? []
    : withoutTransform({ ...deterministic, status: "assessed", taskType: candidate.taskType, scope: candidate.scope }, candidate)

const LOW_DEMAND: ReadonlySet<string> = new Set(["minimal", "low"])
/** Variant written after seeing the synthetic results: on recognised transformations and repairs, a low candidate demand blocks the risk. */
const unlessLowDemand = (rule: RiskRule): RiskRule => (deterministic, candidate) =>
  LOW_DEMAND.has(candidate.reasoningDemand) ? [] : rule(deterministic, candidate)
const transformOnly: RiskRule = (deterministic, candidate) => deterministic.taskType === "transform" ? current(deterministic, candidate) : []

export const RISK_RULES = {
  current,
  everything: added,
  /** The simplest answer to D2: admit `correctness` on every `implement` task. */
  correctness_on_every_implement: union(current, correctnessOnImplement(() => true)),
  A_no_data_loss_on_transform: withoutTransform,
  B_correctness_on_repair: union(current, repair),
  C_unrecognised_request: union(current, unrecognised),
  A_B_C: union(withoutTransform, repair, unrecognised),
  A_B_C_demand_guard: union(withoutTransform, unlessLowDemand(transformOnly), unlessLowDemand(repair), unrecognised),
} satisfies Record<string, RiskRule>

export type RuleName = keyof typeof RISK_RULES
export const RULE_NAMES = Object.keys(RISK_RULES) as RuleName[]

export type RiskCase = { id: string; request: string; required: readonly string[]; allowed: readonly string[]; candidate: SemanticCandidate }

/**
 * For each rule: required risks present in the end (deterministic or transmitted), and transmitted risks outside the
 * allowed set. A false alert on a case with no required risk is counted apart: only that one invents a risky request.
 */
export function compareRiskRules(cases: readonly RiskCase[], rules: Readonly<Record<string, RiskRule>> = RISK_RULES) {
  const assessed = cases.map((c) => ({ ...c, deterministic: assessTask({ request: { text: c.request } }) }))
  const required = cases.reduce((n, c) => n + c.required.length, 0)
  return Object.fromEntries(Object.entries(rules).map(([name, rule]) => {
    const missing: string[] = []
    const falseAlerts: string[] = []
    const extraOnRiskyCases: string[] = []
    for (const c of assessed) {
      const transmitted = rule(c.deterministic, c.candidate)
      const present: readonly string[] = [...c.deterministic.risks, ...transmitted]
      missing.push(...c.required.filter((risk) => !present.includes(risk)).map((risk) => `${c.id}:${risk}`))
      const wrong = transmitted.filter((risk) => !c.allowed.includes(risk)).map((risk) => `${c.id}:${risk}`)
      ;(c.required.length > 0 ? extraOnRiskyCases : falseAlerts).push(...wrong)
    }
    return [name, { delivered: `${required - missing.length}/${required}`, missing, falseAlerts, extraOnRiskyCases }]
  }))
}

type SyntheticCase = RiskCase & { tempting: TaskRisk[] }
export const SYNTHETIC_CASES = join(import.meta.dirname, "../../data/semantic-evaluation/story0045/risk-transmission-cases-v1.json")

/** Invented candidates: each names the required risks and one or two false ones, so a rule is tested at its worst. */
export function loadSyntheticCases(): RiskCase[] {
  const cases = JSON.parse(readFileSync(SYNTHETIC_CASES, "utf8")) as SyntheticCase[]
  return cases.map((c) => ({ ...c, candidate: { ...c.candidate, risks: [...c.candidate.risks, ...c.tempting] } }))
}
