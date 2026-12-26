/** Story 0045: the offline comparison of risk rules. Candidates are invented; nothing here measures the model. */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { compareRiskRules, loadSyntheticCases, RISK_RULES, SYNTHETIC_CASES, type RiskCase } from "../scripts/semantic-evaluation/risk-rules.ts"
import { loadCases, sha256 } from "../scripts/semantic-evaluation/stage-b.ts"
import type { SemanticCandidate } from "../src/core/semantic-assessment.ts"

const riskCase = (request: string, candidate: Partial<SemanticCandidate>, required: string[] = []): RiskCase => ({
  id: "X", request, required, allowed: required,
  candidate: { taskType: "implement", reasoningDemand: "moderate", scope: "single", risks: [], uncertainty: [], ...candidate },
})
const outcome = (rule: keyof typeof RISK_RULES, c: RiskCase) => compareRiskRules([c])[rule]!

test("the synthetic cases are the frozen ones", () => {
  assert.equal(sha256(readFileSync(SYNTHETIC_CASES)), "e9e48619cb029ce90d860940c114618b165cfaa3b927be8c028a683473bb5f0f")
  assert.equal(new Set(loadSyntheticCases().map((c) => c.id)).size, 40)
  const { dataset, cases } = loadCases(SYNTHETIC_CASES)
  assert.deepEqual([dataset.story, cases.length], ["0045", 40])
  assert.deepEqual(cases.map((c) => [c.label.risks_required, c.label.risks_allowed]), loadSyntheticCases().map((c) => [c.required, c.allowed]))
})

test("rule A stops a data-loss alert on a plain rename, which the current rule admits", () => {
  const rename = riskCase("Rename notes.txt to notes.md.", { taskType: "transform", reasoningDemand: "minimal", risks: ["data_loss"] })
  assert.deepEqual(outcome("current", rename).falseAlerts, ["X:data_loss"])
  assert.deepEqual(outcome("A_no_data_loss_on_transform", rename).falseAlerts, [])
})

test("rule B transmits correctness on a repair, not on a creation or a typo", () => {
  const risks = { risks: ["correctness"] } satisfies Partial<SemanticCandidate>
  assert.equal(outcome("B_correctness_on_repair", riskCase("Fix the invoice total, it ignores the discount.", risks, ["correctness"])).delivered, "1/1")
  for (const request of ["Add a dark mode toggle to the settings page.", "Fix the typo in the README title."]) {
    assert.deepEqual(outcome("B_correctness_on_repair", riskCase(request, risks)).falseAlerts, [])
    assert.deepEqual(outcome("correctness_on_every_implement", riskCase(request, risks)).falseAlerts, ["X:correctness"])
  }
})

test("rule C needs a self-contained request and a candidate that does not call it ambiguous", () => {
  const request = "Let anyone with the link open the payroll folder."
  const security = { risks: ["security"] } satisfies Partial<SemanticCandidate>
  assert.equal(outcome("current", riskCase(request, security, ["security"])).delivered, "0/1")
  assert.equal(outcome("C_unrecognised_request", riskCase(request, security, ["security"])).delivered, "1/1")
  assert.equal(outcome("C_unrecognised_request", riskCase(request, { ...security, uncertainty: ["AMBIGUOUS_OPERATION"] }, ["security"])).delivered, "0/1")
  assert.equal(outcome("C_unrecognised_request", riskCase("Do the same for the other service.", security, ["security"])).delivered, "0/1")
  assert.equal(outcome("C_unrecognised_request", riskCase(request, { ...security, taskType: "fact" }, ["security"])).delivered, "0/1")
})

test("no rule is used by the plugin", () => {
  for (const file of ["src/core/semantic-assessment.ts", "src/adapters/claude-desktop/semantic-shadow.ts"]) {
    assert.doesNotMatch(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), /risk-rules/)
  }
})
