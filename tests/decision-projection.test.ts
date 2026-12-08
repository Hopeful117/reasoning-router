import assert from "node:assert/strict"
import test from "node:test"
import { projectEvaluation } from "../src/adapters/opencode/decision-projection.ts"

test("projects only finite, coarse fields from a routing evaluation", () => {
  const projection = projectEvaluation({
    eligibility: "ELIGIBLE_INITIAL_USER_REQUEST",
    classification: {
      status: "classified",
      level: "COMPLEX",
      confidence: "HIGH",
      signals: ["RISK_SECURITY_ENGAGED", "INTENT_AUDIT"],
      context: { status: "resolved", messagesConsulted: 4, incomplete: false },
      uncertaintyReasons: [],
    },
    decision: {
      kind: "override",
      effort: "high",
      reason: "OVERRIDE_MAPPED_LEVEL",
    },
  }, "applied")

  assert.deepEqual(projection, {
    classificationStatus: "classified",
    level: "COMPLEX",
    confidence: "HIGH",
    mappedEffort: "high",
    outcome: "override",
    optionEffect: "applied",
    reasonCategory: "NONE",
  })
  assert.equal(JSON.stringify(projection).includes("RISK_SECURITY_ENGAGED"), false)
  assert.equal(JSON.stringify(projection).includes("context"), false)
})

test("coarsens uncertain and unsupported reasons without exposing source codes", () => {
  const uncertain = projectEvaluation({
    eligibility: "ELIGIBLE_INITIAL_USER_REQUEST",
    classification: {
      status: "uncertain",
      confidence: "LOW",
      signals: ["ARTIFACT_TOOL_OUTPUT"],
      context: { status: "unresolved", messagesConsulted: 0, incomplete: true },
      uncertaintyReasons: ["AMBIGUOUS_OPERATION"],
    },
    decision: { kind: "preserve", reason: "PRESERVE_UNCERTAIN" },
  }, "preserved")
  assert.deepEqual(uncertain, {
    classificationStatus: "uncertain",
    confidence: "LOW",
    outcome: "preserve",
    optionEffect: "preserved",
    reasonCategory: "UNCERTAIN",
  })

  const unsupported = projectEvaluation({
    eligibility: "ELIGIBLE_INITIAL_USER_REQUEST",
    decision: { kind: "preserve", reason: "PRESERVE_UNSUPPORTED_PROVIDER" },
  }, "preserved")
  assert.equal(unsupported.reasonCategory, "UNSUPPORTED_ROUTE")
  assert.equal("eligibility" in unsupported, false)
})

test("keeps the mapped recommendation visible when policy preserves an already matching option", () => {
  const projection = projectEvaluation({
    eligibility: "ELIGIBLE_INITIAL_USER_REQUEST",
    classification: {
      status: "classified",
      level: "STANDARD",
      confidence: "MEDIUM",
      signals: [],
      context: { status: "none", messagesConsulted: 0, incomplete: false },
      uncertaintyReasons: [],
    },
    decision: { kind: "preserve", reason: "NOOP_ALREADY_MATCHING" },
  }, "preserved")
  assert.equal(projection.mappedEffort, "medium")
  assert.equal(projection.outcome, "preserve")
})
