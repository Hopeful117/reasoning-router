import assert from "node:assert/strict"
import test from "node:test"
import { createRequire } from "node:module"

const require = createRequire(import.meta.url)
const { DecisionRouterRpc } = require("../src/adapters/opencode/decision-rpc.cjs")

test("RPC contract exposes only one snapshot method and an empty invalidation event", () => {
  assert.equal(DecisionRouterRpc.id, "reasoning-router")
  assert.deepEqual(Object.keys(DecisionRouterRpc.methods), ["getSnapshot"])
  assert.deepEqual(Object.keys(DecisionRouterRpc.events), ["invalidated"])
  assert.deepEqual(DecisionRouterRpc.events.invalidated.schema, {
    type: "object",
    properties: {},
    required: [],
    additionalProperties: false,
  })

  const input = DecisionRouterRpc.methods.getSnapshot.input
  assert.deepEqual(input.required, ["sessionID"])
  assert.equal(input.additionalProperties, false)
  assert.equal(input.properties.sessionID.pattern, undefined)
  assert.equal(input.properties.sessionID.minLength, 4)
  assert.equal(input.properties.sessionID.maxLength, 128)
  assert.equal(DecisionRouterRpc.methods.getSnapshot.output.additionalProperties, false)
  assert.deepEqual(DecisionRouterRpc.methods.getSnapshot.output.properties.mode.enum, [
    "auto",
    "advisor",
    "manual",
  ])
  assert.equal("recommendation" in DecisionRouterRpc.methods.getSnapshot.output.properties, false)
  assert.equal("classification" in DecisionRouterRpc.methods.getSnapshot.output.properties, false)
  assert.equal("message" in DecisionRouterRpc.methods, false)
})
