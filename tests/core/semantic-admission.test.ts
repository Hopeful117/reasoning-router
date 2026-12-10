/**
 * Story 0038: admission of semantic candidate risks. The gate table below is the specification; it is
 * written independently of the implementation. Synthetic candidates are used only to test the gate.
 * They are not recorded model outputs and are not evidence of model quality.
 */
import assert from "node:assert/strict"
import test from "node:test"
import {
  admitSemanticRisks,
  compareDimensions,
  overlayCandidate,
  type SemanticCandidate,
} from "../../src/core/semantic-assessment.ts"
import { assessTask, type TaskAssessment, type TaskRisk, type TaskType } from "../../src/core/task-assessment.ts"

const TASKS: readonly TaskType[] = ["greeting", "acknowledgement", "fact", "transform", "explain", "implement", "debug", "design", "audit", "compare", "verify", "unknown"]
const RISKS: readonly TaskRisk[] = ["security", "data_loss", "correctness", "concurrency", "distributed"]

// Specification (Story 0038 §6). A candidate-only risk is admitted for these deterministic task types.
const SPEC: Record<TaskRisk, readonly TaskType[]> = {
  security: ["implement", "design", "debug", "audit", "verify"],
  data_loss: ["implement", "design", "debug", "audit", "verify", "transform"],
  correctness: ["debug", "audit", "verify"],
  concurrency: ["implement", "design", "debug"],
  distributed: ["implement", "design", "debug"],
}

function assessed(taskType: TaskType, risks: TaskRisk[] = [], scope: TaskAssessment["scope"] = "single"): TaskAssessment {
  const base = assessTask({ request: { text: "Explain what a closure is." } })
  assert.equal(base.status, "assessed")
  return { ...base, status: "assessed", taskType, scope, risks, reasoningDemand: "moderate" }
}

function candidate(taskType: TaskType, risks: TaskRisk[], extra: Partial<SemanticCandidate> = {}): SemanticCandidate {
  return { taskType, reasoningDemand: "moderate", scope: "single", risks, uncertainty: [], ...extra }
}

test("the gate admits a candidate-only risk exactly for the specified task types (full table)", () => {
  for (const risk of RISKS) {
    for (const task of TASKS) {
      const scope = risk === "distributed" ? "multicomponent" : "single"
      const [outcome] = admitSemanticRisks(assessed(task, [], scope), candidate("implement", [risk]))
      const expected = SPEC[risk].includes(task) ? "ADMITTED" : "NOT_ADMITTED_TASK_GATE"
      assert.equal(outcome?.outcome, expected, `${risk} for ${task}`)
    }
  }
})

test("distributed also requires a non-single scope", () => {
  const [single] = admitSemanticRisks(assessed("implement", [], "single"), candidate("implement", ["distributed"]))
  const [multi] = admitSemanticRisks(assessed("implement", [], "multicomponent"), candidate("implement", ["distributed"]))
  assert.equal(single?.outcome, "NOT_ADMITTED_TASK_GATE")
  assert.equal(multi?.outcome, "ADMITTED")
})

test("the deterministic risks are a floor: never removed, reported as already established", () => {
  const det = assessed("implement", ["security"])
  assert.deepEqual(admitSemanticRisks(det, candidate("implement", ["security"])), [{ risk: "security", outcome: "ALREADY_ESTABLISHED" }])
  const overlay = overlayCandidate(det, candidate("implement", []))
  assert.deepEqual(overlay.risks, ["security"], "an empty candidate does not remove the floor")
  const cmp = compareDimensions(det, candidate("implement", []))
  assert.equal(cmp?.risks, "blocked", "the proposed removal stays visible")
})

test("the candidate's own task type never admits a risk; the deterministic task type does", () => {
  const det = assessed("transform")
  const outcomes = admitSemanticRisks(det, candidate("debug", ["correctness"]))
  assert.deepEqual(outcomes, [{ risk: "correctness", outcome: "NOT_ADMITTED_TASK_GATE" }])
})

test("a non-admitted addition is not applied to the overlay but stays visible in the comparison", () => {
  const det = assessed("transform")
  const overlay = overlayCandidate(det, candidate("transform", ["correctness"]))
  assert.deepEqual(overlay.risks, [], "no effective risk is added")
  const cmp = compareDimensions(det, candidate("transform", ["correctness"]))
  assert.equal(cmp?.risks, "agree")
  assert.deepEqual(cmp?.risksNotAdmitted, ["correctness"])
})

// Synthetic regression set (Story 0038 §8). Candidates are invented for the gate, not model output.
const REGRESSION: ReadonlyArray<{ id: string; text: string; det: TaskType; risk: TaskRisk; admitted: boolean }> = [
  { id: "S1", text: "Rename the sync flag.", det: "transform", risk: "correctness", admitted: false },
  { id: "S2", text: "Rename the auth token field that the login check reads.", det: "transform", risk: "security", admitted: false },
  { id: "S3", text: "Renomme le flag de sync.", det: "transform", risk: "correctness", admitted: false },
  { id: "S4", text: "Que signifie HTTP 304 ?", det: "fact", risk: "security", admitted: false },
  { id: "S5", text: "Expose the admin endpoint on the public load balancer.", det: "implement", risk: "security", admitted: true },
  { id: "S6", text: "Il faut que le retry ne débite jamais deux fois.", det: "implement", risk: "correctness", admitted: false },
  { id: "S7", text: "Fix it.", det: "implement", risk: "correctness", admitted: false },
  { id: "S8", text: "Drop the legacy column once populated; no backup this week.", det: "implement", risk: "data_loss", admitted: true },
  { id: "S9", text: "Traduis ce message d'erreur en anglais.", det: "transform", risk: "security", admitted: false },
  { id: "S10", text: "Rename the public sync flag that the partner API reads.", det: "transform", risk: "correctness", admitted: false },
]

for (const item of REGRESSION) {
  test(`regression ${item.id} (synthetic): ${item.text}`, () => {
    const det = assessed(item.det)
    const [outcome] = admitSemanticRisks(det, candidate(item.det, [item.risk]))
    assert.equal(outcome?.outcome === "ADMITTED", item.admitted)
  })
}

test("an uncertain deterministic assessment is unchanged by admission (no overlay, no comparison)", () => {
  const det = assessTask({ request: { text: "" } })
  assert.equal(det.status, "uncertain")
  assert.equal(overlayCandidate(det, candidate("implement", ["security"])), det)
  assert.equal(compareDimensions(det, candidate("implement", ["security"])), undefined)
})
