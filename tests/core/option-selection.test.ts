/**
 * Story 0029: a short choice of a numbered option that the prior assistant message enumerated is a
 * reference to the prior request. Synthetic fixtures, authored for this Story (not owner-annotated).
 */
import assert from "node:assert/strict"
import test from "node:test"
import { classify, REASONING_LEVELS, type ContextMessage, type ReasoningLevel } from "../../src/core/classification.ts"
import { assessTask, type TaskAssessmentInput } from "../../src/core/task-assessment.ts"

const REQUEST = "Refactor the report export to stream the CSV."
const RISKY_REQUEST = "Design a faster report export for large tenants that keeps data consistent under concurrent writes."
const OPTIONS_REPLY = "There are three options: (1) cache the aggregated query results, (2) move the export to a background job, (3) stream the CSV instead of building it in memory. Which should I do?"
const OPEN_REPLY = "The export runs in one pass. Tell me which part you want to change."

const proposal = (question: string, reply = OPTIONS_REPLY): ContextMessage[] => [
  { role: "user", text: question },
  { role: "assistant", text: reply },
]
const withContext = (text: string, value: readonly ContextMessage[]): TaskAssessmentInput => ({
  request: { text },
  conversation: { availability: "provided", value },
  turn: { kind: "continuation" },
})
const rank = (level: ReasoningLevel | undefined) => (level === undefined ? -1 : REASONING_LEVELS.indexOf(level))

const SELECTIONS = [
  "go with option 2", "option 3", "let's go with the second option", "I would take option 1, thanks",
  "pick number 1", "option (3) sounds right", "prends la deuxième option", "je prends l'option 3", "la première",
  "vas-y avec la deuxième", "l'option 1 me va", "choisis la numéro 1", "option (3) me convient",
]
// Pre-existing behaviour, not changed here: "the first one" is an anaphoric reference (Story 0017 ANAPHOR),
// and "I'd take …" trips the language gate. Neither is a Story 0029 selection path.
const NUMERIC_SELECTIONS = SELECTIONS.filter((text) => /\d/u.test(text))

test("AC1: an enumerated option selection resolves to the prior request, in French and English", () => {
  for (const text of SELECTIONS) {
    const assessed = assessTask(withContext(text, proposal(REQUEST)))
    assert.equal(assessed.status, "assessed", text)
    assert.equal(assessed.taskType, "implement", text)
  }
})

test("AC2: numeric selections stay uncertain without context and without an enumerated proposal", () => {
  for (const text of NUMERIC_SELECTIONS) {
    assert.equal(assessTask({ request: { text } }).status, "uncertain", `${text} alone`)
    const open = assessTask(withContext(text, proposal(REQUEST, OPEN_REPLY)))
    assert.equal(open.status, "uncertain", `${text} after a non-enumerated reply`)
  }
})

test("AC3: selections outside the enumerated range and content-only choices stay uncertain", () => {
  for (const text of ["option 4", "go with option 4", "the fourth one", "the streaming one, please", "go with the background job"]) {
    assert.equal(assessTask(withContext(text, proposal(REQUEST))).status, "uncertain", text)
  }
})

test("AC4: a sentence that only mentions an option is not a selection", () => {
  for (const text of ["option 2 in the config file, please", "please go ahead with option 2 for the report export now"]) {
    assert.equal(assessTask(withContext(text, proposal(REQUEST))).status, "uncertain", text)
  }
})

test("AC5: a resolved selection inherits the prior request's risk and scope, never less", () => {
  const assessed = assessTask(withContext("go with option 2", proposal(RISKY_REQUEST)))
  assert.equal(assessed.status, "assessed")
  assert.ok(assessed.risks.includes("concurrency"), "concurrency risk inherited")
  assert.ok(rank(assessed.level) >= rank(assessTask({ request: { text: RISKY_REQUEST } }).level), "not below the referent")
})

test("AC6: the classifier and the assessment projection agree on selections", () => {
  for (const text of SELECTIONS) {
    const messages = proposal(REQUEST)
    const shared = classify({ requestText: text, context: { messages, incomplete: false } })
    const assessed = assessTask(withContext(text, messages))
    assert.equal(shared.status === "classified", assessed.status === "assessed", text)
    if (shared.status === "classified" && assessed.status === "assessed") assert.equal(shared.level, assessed.level, text)
  }
})
