import assert from "node:assert/strict"
import test from "node:test"
import plugin, * as adapter from "../src/adapters/opencode/reasoning-override.ts"
import {
  routeRequest,
  TARGET_MODEL_ID,
  TARGET_PROVIDER_ID,
} from "../src/adapters/opencode/reasoning-override.ts"
import { classify, type ReasoningLevel } from "../src/core/classification.ts"
import {
  CAPABILITY_ROUTE,
  decideRouting,
  LEVEL_TO_EFFORT,
} from "../src/core/routing-policy.ts"

const levelRequests: Record<ReasoningLevel, string> = {
  TRIVIAL: "Hello",
  SIMPLE: "What is the capital of France?",
  STANDARD: "Explain closures in JavaScript.",
  COMPLEX: "Debug this parser failure and explain why it occurs.",
  ADVANCED: "Audit authentication security and authorization boundaries.",
  EXPERT: "Formally prove the invariant across distributed services under retries.",
}

function request(
  text: string,
  options: Record<string, unknown> = { reasoningEffort: "medium", temperature: 0.25 },
  messages?: unknown[],
) {
  return {
    sessionID: "ses_test",
    model: { providerID: TARGET_PROVIDER_ID, id: TARGET_MODEL_ID, variant: "medium" },
    options,
    messages: messages ?? [{
      id: "source-supported-user-message-id",
      role: "user",
      content: [{ type: "text", text }],
    }],
  }
}

function route(current: unknown) {
  return routeRequest(current, CAPABILITY_ROUTE.hostVersion)
}

test("route and classify all six levels using the exact source-supported route", () => {
  for (const [level, text] of Object.entries(levelRequests) as [ReasoningLevel, string][]) {
    const currentEffort = level === "EXPERT" ? "low" : "max"
    const current = request(text, { reasoningEffort: currentEffort, temperature: 0.25 })
    const modelBefore = structuredClone(current.model)
    const optionsBefore = structuredClone(current.options)
    const result = route(current)

    assert.equal(result.eligibility, "ELIGIBLE_INITIAL_USER_REQUEST")
    assert.equal(result.classification?.status, "classified")
    assert.equal(result.classification?.level, level)
    assert.deepEqual(result.decision, {
      kind: "override",
      effort: LEVEL_TO_EFFORT[level],
      reason: "OVERRIDE_MAPPED_LEVEL",
    })
    assert.equal(current.options.reasoningEffort, LEVEL_TO_EFFORT[level])
    assert.equal(current.options.temperature, optionsBefore.temperature)
    assert.deepEqual(current.model, modelBefore)
  }
})

test("uncertain classification preserves every option and leaves absent effort absent", () => {
  const options = { temperature: 0.25, custom: { keep: true } }
  const before = structuredClone(options)
  const result = route(request("unrecognized words", options))
  assert.equal(result.classification?.status, "uncertain")
  assert.deepEqual(result.decision, { kind: "preserve", reason: "PRESERVE_UNCERTAIN" })
  assert.deepEqual(options, before)
  assert.equal(Object.hasOwn(options, "reasoningEffort"), false)
})

test("already matching effort is a no-op; both downward and upward changes are allowed", () => {
  const matching = request(levelRequests.STANDARD, { reasoningEffort: "medium", topP: 0.8 })
  const matchingBefore = structuredClone(matching.options)
  assert.deepEqual(route(matching).decision, {
    kind: "preserve",
    reason: "NOOP_ALREADY_MATCHING",
  })
  assert.deepEqual(matching.options, matchingBefore)

  const downward = request(levelRequests.TRIVIAL, { reasoningEffort: "max" })
  assert.equal(route(downward).decision.kind, "override")
  assert.equal(downward.options.reasoningEffort, "none")

  const upward = request(levelRequests.EXPERT, { reasoningEffort: "none" })
  assert.equal(route(upward).decision.kind, "override")
  assert.equal(upward.options.reasoningEffort, "max")
})

test("unsupported route, effort, malformed, oversized, and ambiguous requests preserve options", () => {
  const cases = [
    {
      label: "provider",
      make: () => ({ ...request(levelRequests.COMPLEX), model: { providerID: "other", id: TARGET_MODEL_ID } }),
      reason: "PRESERVE_UNSUPPORTED_PROVIDER",
    },
    {
      label: "model",
      make: () => ({ ...request(levelRequests.COMPLEX), model: { providerID: TARGET_PROVIDER_ID, id: "gpt-6-luna-alias" } }),
      reason: "PRESERVE_UNSUPPORTED_MODEL",
    },
    {
      label: "unsupported current effort",
      make: () => request(levelRequests.COMPLEX, { reasoningEffort: "experimental", temperature: 0.2 }),
      reason: "PRESERVE_UNSUPPORTED_EFFORT",
    },
    {
      label: "multiple transcript messages",
      make: () => request(levelRequests.COMPLEX, undefined, [
        { id: "prior", role: "user", content: [{ type: "text", text: "previous request" }] },
        { id: "current", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
      ]),
      reason: "PRESERVE_INELIGIBLE",
    },
    {
      label: "assistant continuation",
      make: () => request(levelRequests.COMPLEX, undefined, [
        { id: "assistant", role: "assistant", content: [{ type: "text", text: levelRequests.COMPLEX }] },
      ]),
      reason: "PRESERVE_INELIGIBLE",
    },
    {
      label: "tool continuation",
      make: () => request(levelRequests.COMPLEX, undefined, [
        { id: "tool", role: "tool", content: [{ type: "text", text: levelRequests.COMPLEX }] },
      ]),
      reason: "PRESERVE_INELIGIBLE",
    },
    {
      label: "unidentified user message",
      make: () => request(levelRequests.COMPLEX, undefined, [
        { role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
      ]),
      reason: "PRESERVE_INELIGIBLE",
    },
    {
      label: "non-text content",
      make: () => request(levelRequests.COMPLEX, undefined, [
        { id: "image-user", role: "user", content: [{ type: "media", media: {} }] },
      ]),
      reason: "PRESERVE_INELIGIBLE",
    },
    {
      label: "oversized current request",
      make: () => request("a".repeat(16 * 1024 + 1)),
      reason: "PRESERVE_INVALID_INPUT",
    },
  ]

  for (const item of cases) {
    const current = item.make()
    const before = structuredClone(current.options)
    const result = route(current)
    assert.equal(result.decision.reason, item.reason, item.label)
    assert.deepEqual(current.options, before, item.label)
  }
})

test("policy preserves when capability or mapping is unavailable", () => {
  const classified = classify({ requestText: levelRequests.COMPLEX })
  assert.equal(classified.status, "classified")
  const common = {
    eligible: true,
    validInput: true,
    providerID: TARGET_PROVIDER_ID,
    modelID: TARGET_MODEL_ID,
    classification: classified,
    currentEffort: "medium",
  }
  assert.deepEqual(decideRouting({ ...common, capabilitiesAvailable: false }), {
    kind: "preserve",
    reason: "PRESERVE_CAPABILITY_UNAVAILABLE",
  })
  assert.deepEqual(decideRouting({ ...common, supportedEfforts: ["low", "medium"] }), {
    kind: "preserve",
    reason: "PRESERVE_MAPPING_UNAVAILABLE",
  })
  assert.deepEqual(decideRouting({ ...common, eligible: false }), {
    kind: "preserve",
    reason: "PRESERVE_INELIGIBLE",
  })

  const hostMismatch = request(levelRequests.COMPLEX)
  const hostMismatchBefore = structuredClone(hostMismatch.options)
  assert.equal(routeRequest(hostMismatch, "2.4.3").decision.reason, "PRESERVE_CAPABILITY_UNAVAILABLE")
  assert.deepEqual(hostMismatch.options, hostMismatchBefore)
})

test("invalid requests and thrown option access fail open without writes", () => {
  assert.deepEqual(route(null).decision, {
    kind: "preserve",
    reason: "PRESERVE_INVALID_INPUT",
  })

  const options = Object.defineProperty({ temperature: 0.2 }, "reasoningEffort", {
    get() {
      throw new Error("synthetic access failure")
    },
  })
  assert.deepEqual(route(request(levelRequests.COMPLEX, options)).decision, {
    kind: "preserve",
    reason: "PRESERVE_ROUTING_ERROR",
  })
  assert.equal(options.temperature, 0.2)
})

test("primary context hook honors MANUAL default, AUTO routing, and MANUAL disable", async () => {
  const hooks: string[] = []
  let callback: ((request: unknown) => void) | undefined
  let commands: Array<{ name: string; description?: string }> = []
  let executeCommand: ((input: never) => Promise<void>) | undefined
  const cleanup = await plugin.setup({
    app: { version: "2.4.2" },
    command: {
      list: async () => ({ location: {}, data: commands }),
      transform: async (register: (editor: { add(definition: {
        name: string
        description?: string
        execute(input: never): Promise<void>
      }): void }) => void) => {
        register({
          add(definition) {
            executeCommand = definition.execute
            commands = [{
              name: definition.name,
              ...(definition.description === undefined ? {} : { description: definition.description }),
            }]
          },
        })
        return { dispose: async () => undefined }
      },
    },
    event: {
      subscribe: ({ signal }: { signal: AbortSignal }) => ({
        async *[Symbol.asyncIterator]() {
          await new Promise<void>((resolve) => signal.addEventListener("abort", () => resolve(), { once: true }))
        },
      }),
    },
    session: {
      hook: async (name: string, fn: typeof callback) => {
        hooks.push(name)
        callback = fn
        return { dispose: async () => undefined }
      },
    },
  } as never)
  assert.deepEqual(hooks, ["context"])
  assert.ok(callback)

  const manualDefault = request(levelRequests.COMPLEX, { temperature: 0.4 })
  const manualDefaultBefore = structuredClone(manualDefault.options)
  callback(manualDefault)
  assert.deepEqual(manualDefault.options, manualDefaultBefore)

  assert.ok(executeCommand)
  await executeCommand({
    sessionID: "ses_test",
    prompt: { text: "auto" },
  } as never)

  const eligible = request(levelRequests.COMPLEX, { temperature: 0.4 })
  callback(eligible)
  assert.equal(eligible.options.reasoningEffort, "high")
  assert.equal(eligible.options.temperature, 0.4)

  const continuation = request(levelRequests.EXPERT, { reasoningEffort: "low" }, [
    { id: "user", role: "user", content: [{ type: "text", text: levelRequests.SIMPLE }] },
    { id: "assistant", role: "assistant", content: [{ type: "text", text: "tool call" }] },
    { id: "tool", role: "tool", content: [{ type: "text", text: "tool result" }] },
  ])
  const before = structuredClone(continuation.options)
  callback(continuation)
  assert.deepEqual(continuation.options, before)

  const throwingOptions = Object.defineProperty({}, "reasoningEffort", {
    set() {
      throw new Error("synthetic mutation failure")
    },
  })
  assert.doesNotThrow(() => callback?.(request(levelRequests.COMPLEX, throwingOptions)))

  await executeCommand({
    sessionID: "ses_test",
    prompt: { text: "manual" },
  } as never)
  const manualAfterAuto = request(levelRequests.EXPERT, { reasoningEffort: "low", custom: true })
  const manualAfterAutoBefore = structuredClone(manualAfterAuto.options)
  callback(manualAfterAuto)
  assert.deepEqual(manualAfterAuto.options, manualAfterAutoBefore)
  await cleanup?.()
})

test("mapping capability is exact-route scoped and no fixed PoC fallback remains", () => {
  assert.deepEqual(CAPABILITY_ROUTE, {
    providerID: "openai",
    modelID: "gpt-6-luna",
    hostVersion: "2.4.2",
    pluginVersion: "2.4.0",
    catalogCommit: "fc31a485317970bcf6be7b431a9830aaef875731",
  })
  assert.equal("OVERRIDE_EFFORT" in adapter, false)
})
