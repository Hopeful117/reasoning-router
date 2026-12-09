/**
 * Story 0017 Section 4.3: OpenCode bounded prior-conversation extraction and its use by routing.
 */
import assert from "node:assert/strict"
import test from "node:test"
import {
  priorConversation,
  routeRequest,
  TARGET_MODEL_ID,
  TARGET_PROVIDER_ID,
} from "../src/adapters/opencode/reasoning-override.ts"
import { classify } from "../src/core/classification.ts"
import { CAPABILITY_ROUTE } from "../src/core/routing-policy.ts"

const text = (value: string) => [{ type: "text", text: value }]
const user = (id: string, value: string) => ({ id, role: "user", content: text(value) })
const assistant = (id: string, value: string) => ({ id, role: "assistant", content: text(value) })
const TASK = "Audit authentication security and authorization boundaries."

function request(current: string, options: Record<string, unknown> = { reasoningEffort: "none" }) {
  return {
    sessionID: "ses_ctx",
    model: { providerID: TARGET_PROVIDER_ID, id: TARGET_MODEL_ID },
    options,
    messages: [user("msg_current", current)],
  }
}

test("maps user and assistant text, flags tool activity, never reads tool or reasoning content", () => {
  const messages = [
    user("u1", TASK),
    { id: "a1", role: "assistant", content: [
      { type: "reasoning", text: "SECRET-REASONING" },
      { type: "text", text: "Starting." },
      { type: "tool-call", id: "c1", name: "read", input: { path: "SECRET-PATH" } },
    ] },
    { id: "t1", role: "tool", content: [{ type: "tool-result", id: "c1", name: "read", result: { type: "text", value: "SECRET-RESULT" } }] },
    user("current", "go ahead"),
  ]
  const layers = priorConversation(messages, 3)
  assert.deepEqual(layers, {
    conversation: {
      availability: "provided",
      value: [
        { role: "user", text: TASK },
        { role: "assistant", text: "Starting." },
        { role: "tool", text: "" },
        { role: "tool", text: "" },
      ],
    },
    turn: { kind: "continuation" },
  })
  assert.ok(!JSON.stringify(layers).includes("SECRET"))
})

test("keeps the window plus one entry signalling older history, and reports an initial turn when nothing precedes", () => {
  const long = Array.from({ length: 9 }, (_, index) => index % 2 ? assistant(`a${index}`, `Reply ${index}`) : user(`u${index}`, `Note ${index}`))
  const layers = priorConversation(long, 9)
  assert.equal(layers.conversation?.availability, "provided")
  assert.equal(layers.conversation?.availability === "provided" ? layers.conversation.value.length : 0, 5)
  assert.deepEqual(priorConversation([user("u", "x")], 0), { conversation: { availability: "provided", value: [] }, turn: { kind: "initial" } })
})

test("an uncharacterizable history is unavailable, never partial", () => {
  const cases: unknown[] = [
    { id: "s", role: "system", content: text("instructions") },
    { id: "m", role: "user", content: [{ type: "media", mediaType: "image/png", data: { type: "url", url: "x" } }] },
    { id: "c", role: "assistant", content: text("Summary of earlier work."), metadata: { compaction: true } },
    { id: "u", role: "user", content: "not an array" },
    { id: "r", role: "user", content: [{ type: "reasoning", text: "x" }] },
    { id: "x", role: "user", content: [{ type: "unknown-part" }] },
    null,
  ]
  for (const bad of cases) {
    const layers = priorConversation([user("u0", TASK), bad, user("current", "go ahead")], 2)
    assert.deepEqual(layers.conversation, { availability: "unavailable" }, JSON.stringify(bad))
  }
})

test("routing uses the supplied conversation and reports only its availability label", () => {
  const layers = priorConversation([user("u1", TASK), assistant("a1", "Shall I start?")], 2)
  const followUp = request("go ahead")
  const result = routeRequest(followUp, CAPABILITY_ROUTE.hostVersion, layers)
  assert.equal(result.classification?.status, "classified")
  assert.equal(result.conversation, "provided")
  const expected = classify({
    requestText: "go ahead",
    context: { messages: [{ role: "user", text: TASK }, { role: "assistant", text: "Shall I start?" }], incomplete: false },
  })
  assert.deepEqual(result.classification, expected)
  // Story 0022: the security task's engaged risk floors AUTO effort at xhigh.
  assert.deepEqual(result.assessment?.risks, ["security"])
  assert.equal(followUp.options.reasoningEffort, "xhigh")
  assert.ok(!JSON.stringify(result).includes("authorization boundaries"))

  // Without context the approval abstains and the request is preserved unchanged.
  const alone = request("go ahead", { reasoningEffort: "medium" })
  const aloneResult = routeRequest(alone, CAPABILITY_ROUTE.hostVersion)
  assert.equal(aloneResult.classification?.status, "uncertain")
  assert.equal(aloneResult.conversation, "unavailable")
  assert.equal(alone.options.reasoningEffort, "medium")

  // An unavailable history routes exactly like request-only.
  const unavailable = routeRequest(request("go ahead", { reasoningEffort: "medium" }), CAPABILITY_ROUTE.hostVersion, { conversation: { availability: "unavailable" } })
  assert.deepEqual(unavailable.classification, aloneResult.classification)
})

test("a request with a standalone operation is unaffected by an unavailable history", () => {
  const standalone = request(TASK)
  const base = routeRequest(request(TASK), CAPABILITY_ROUTE.hostVersion)
  const withUnavailable = routeRequest(standalone, CAPABILITY_ROUTE.hostVersion, { conversation: { availability: "unavailable" } })
  assert.deepEqual(withUnavailable.classification, base.classification)
  assert.deepEqual(withUnavailable.decision, base.decision)
})
