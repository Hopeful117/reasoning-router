const closedObject = (properties, required = []) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
})

const enumSchema = (values) => ({ type: "string", enum: values })

const evaluation = closedObject({
  classificationStatus: enumSchema(["classified", "uncertain", "not_run"]),
  level: enumSchema(["TRIVIAL", "SIMPLE", "STANDARD", "COMPLEX", "ADVANCED", "EXPERT"]),
  confidence: enumSchema(["LOW", "MEDIUM", "HIGH"]),
  mappedEffort: enumSchema(["none", "low", "medium", "high", "xhigh", "max"]),
  outcome: enumSchema(["override", "preserve", "not_evaluated"]),
  optionEffect: enumSchema(["applied", "preserved", "not_applicable"]),
  reasonCategory: enumSchema([
    "UNCERTAIN",
    "UNSUPPORTED_ROUTE",
    "INELIGIBLE",
    "CAPABILITY_UNAVAILABLE",
    "NONE",
  ]),
}, ["classificationStatus", "outcome", "optionEffect"])

const snapshot = closedObject({
  schemaVersion: { type: "integer", const: 1 },
  revision: { type: "integer", minimum: 0 },
  mode: enumSchema(["auto", "advisor", "manual"]),
  status: enumSchema(["idle", "awaiting", "evaluated"]),
  evaluation,
}, ["schemaVersion", "revision", "mode", "status"])

const DecisionRouterRpc = {
  id: "reasoning-router",
  methods: {
    getSnapshot: {
      input: closedObject({
        sessionID: { type: "string", minLength: 4, maxLength: 128 },
      }, ["sessionID"]),
      output: snapshot,
    },
  },
  events: {
    invalidated: {
      schema: closedObject({}),
    },
  },
}

module.exports = { DecisionRouterRpc }
