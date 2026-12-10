/**
 * Story 0030 D1/D2: a short request that names the action the prior assistant message proposed
 * resolves to the prior request (approval recognition) and takes its level floor. Synthetic fixtures,
 * authored for this Story (not owner-annotated).
 */
import assert from "node:assert/strict"
import test from "node:test"
import { classify, REASONING_LEVELS, type ContextMessage, type ReasoningLevel } from "../../src/core/classification.ts"
import { assessTask, type TaskAssessmentInput } from "../../src/core/task-assessment.ts"

const DESIGN = "Design a faster report export for large tenants that keeps data consistent under concurrent writes."
const DESIGN_REPLY = "I suggest a queue-backed export with snapshot isolation, so writes do not corrupt the output."
const FIX = "Fix the off-by-one error in the pager page count calculation for the last page."
const FIX_REPLY = "I propose to correct the off-by-one in the page count calculation."
const OPEN_REPLY = "The export runs in one pass. Tell me which part you want to change."

const turn = (text: string, value: readonly ContextMessage[]): TaskAssessmentInput => ({
  request: { text },
  conversation: { availability: "provided", value },
  turn: { kind: "continuation" },
})
const pair = (question: string, reply: string): ContextMessage[] => [
  { role: "user", text: question },
  { role: "assistant", text: reply },
]
const rank = (level: ReasoningLevel | undefined) => (level === undefined ? -1 : REASONING_LEVELS.indexOf(level))

const APPROVALS = [
  "On part sur cette approche.", "Proceed with the proposed approach.", "Go with that approach.",
  "Proceed with the proposed correction.", "Applique la correction proposée.", "Apply the proposed fix.",
]

test("AC1: approvals that name the proposed action resolve to the prior request, in French and English", () => {
  for (const text of APPROVALS) {
    const assessed = assessTask(turn(text, pair(DESIGN, DESIGN_REPLY)))
    assert.equal(assessed.status, "assessed", text)
    assert.ok(assessed.risks.includes("concurrency"), `${text}: concurrency inherited`)
  }
})

test("AC2: an explicit operation on the proposal takes the referent's level floor (D2)", () => {
  const referent = assessTask({ request: { text: FIX } })
  const applied = assessTask(turn("Apply the proposed fix.", pair(FIX, FIX_REPLY)))
  assert.equal(applied.status, "assessed")
  assert.ok(rank(applied.level) >= rank(referent.level), `level ${applied.level} not below referent ${referent.level}`)
  assert.ok(rank(applied.level) >= rank("COMPLEX"), `level ${applied.level} reaches COMPLEX`)
})

test("AC3: without a proposal in the nearest assistant message, the same request abstains", () => {
  assert.equal(assessTask(turn("Proceed with the proposed correction.", pair(FIX, OPEN_REPLY))).status, "uncertain")
  assert.equal(assessTask({ request: { text: "Proceed with the proposed correction." } }).status, "uncertain")
})

test("AC4: partial context never resolves a proposal reference", () => {
  const partial: TaskAssessmentInput = {
    request: { text: "Proceed with the proposed correction." },
    conversation: { availability: "partial", reason: "compacted", value: pair(FIX, FIX_REPLY) },
    turn: { kind: "continuation" },
  }
  assert.equal(assessTask(partial).status, "uncertain")
})

test("AC5: long requests and unrelated follow-ups do not inherit the proposal", () => {
  const long = "Please proceed with the proposed correction for the pager page count and then rerun the entire suite and report back."
  assert.equal(assessTask(turn(long, pair(FIX, FIX_REPLY))).status, "uncertain")
  const unrelated = assessTask(turn("Rename the variable count to total in utils.ts.", pair(DESIGN, DESIGN_REPLY)))
  assert.equal(unrelated.status, "assessed")
  assert.deepEqual(unrelated.risks, [])
})

test("AC6: the classifier and the assessment projection agree on proposal references", () => {
  for (const text of APPROVALS) {
    const messages = pair(DESIGN, DESIGN_REPLY)
    const shared = classify({ requestText: text, context: { messages, incomplete: false } })
    const assessed = assessTask(turn(text, messages))
    assert.equal(shared.status === "classified", assessed.status === "assessed", text)
    if (shared.status === "classified" && assessed.status === "assessed") assert.equal(shared.level, assessed.level, text)
  }
})
