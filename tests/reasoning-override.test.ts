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
  type ReasoningEffort,
} from "../src/core/routing-policy.ts"
import { assessTask } from "../src/core/task-assessment.ts"

const levelRequests: Record<ReasoningLevel, string> = {
  TRIVIAL: "Hello",
  SIMPLE: "What is the capital of France?",
  STANDARD: "Explain closures in JavaScript.",
  COMPLEX: "Debug this parser failure and explain why it occurs.",
  ADVANCED: "Audit authentication security and authorization boundaries.",
  EXPERT: "Formally prove the invariant across distributed services under retries.",
}

/** Story 0022 frozen expectations: each fixture's assessed demand and risk give the same effort as Story 0003. */
const expectedEffort: Record<ReasoningLevel, ReasoningEffort> = {
  TRIVIAL: "none",
  SIMPLE: "low",
  STANDARD: "medium",
  COMPLEX: "high",
  ADVANCED: "xhigh",
  EXPERT: "max",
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

async function setupAdapterHarness(rpcUnavailable = false) {
  const callbacks = new Map<string, (request: unknown) => void>()
  let rpcHandlers: { getSnapshot(input: { sessionID: string }): Promise<unknown> } | undefined
  const rpcEvents: unknown[] = []
  let commands: Array<{ name: string; description?: string }> = []
  let executeCommand: ((input: never) => Promise<void>) | undefined
  const cleanup = await plugin.setup({
    app: { version: CAPABILITY_ROUTE.hostVersion },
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
    rpc: {
      register: async (_definition: unknown, handlers: NonNullable<typeof rpcHandlers>) => {
        if (rpcUnavailable) throw new Error("RPC unavailable")
        rpcHandlers = handlers
        return {
          events: {
            emit: async (name: string, data: unknown) => rpcEvents.push({ name, data }),
          },
          dispose: async () => undefined,
        }
      },
    },
    session: {
      hook: async (name: string, callback: (request: unknown) => void) => {
        callbacks.set(name, callback)
        return { dispose: async () => undefined }
      },
    },
  } as never)
  return {
    context: (request: unknown) => callbacks.get("context")?.(request),
    prompt: (event: unknown) => callbacks.get("prompt")?.(event),
    setMode: async (sessionID: string, text: string) => {
      await executeCommand?.({ sessionID, prompt: { text } } as never)
    },
    snapshot: async (sessionID: string) => rpcHandlers?.getSnapshot({ sessionID }),
    rpcEvents,
    cleanup,
  }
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
      effort: expectedEffort[level],
      reason: "OVERRIDE_MAPPED_LEVEL",
    })
    assert.equal(current.options.reasoningEffort, expectedEffort[level])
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
  const assessed = assessTask({ request: { text: levelRequests.COMPLEX } })
  assert.equal(assessed.status, "assessed")
  const common = {
    eligible: true,
    validInput: true,
    providerID: TARGET_PROVIDER_ID,
    modelID: TARGET_MODEL_ID,
    assessment: assessed,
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
  let contextCallback: ((request: unknown) => void) | undefined
  let promptCallback: ((request: unknown) => void) | undefined
  let commands: Array<{ name: string; description?: string }> = []
  let executeCommand: ((input: never) => Promise<void>) | undefined
  const disposedHooks: string[] = []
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
      hook: async (name: string, fn: (request: unknown) => void) => {
        hooks.push(name)
        if (name === "context") contextCallback = fn
        if (name === "prompt") promptCallback = fn
        return {
          dispose: async () => {
            disposedHooks.push(name)
          },
        }
      },
    },
  } as never)
  assert.deepEqual(hooks, ["prompt", "context"])
  assert.ok(contextCallback)
  assert.ok(promptCallback)

  const manualDefault = request(levelRequests.COMPLEX, { temperature: 0.4 })
  const manualDefaultBefore = structuredClone(manualDefault.options)
  promptCallback({ sessionID: "ses_test", messageID: "msg_manual", prompt: { text: "ignored" } })
  contextCallback(manualDefault)
  assert.deepEqual(manualDefault.options, manualDefaultBefore)

  assert.ok(executeCommand)
  await executeCommand({
    sessionID: "ses_test",
    prompt: { text: "auto" },
  } as never)

  const missingAdmission = request(levelRequests.COMPLEX, { reasoningEffort: "medium" }, [
    { id: "msg_without_admission", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
  ])
  const missingAdmissionBefore = structuredClone(missingAdmission.options)
  contextCallback(missingAdmission)
  assert.deepEqual(missingAdmission.options, missingAdmissionBefore)

  const promptEvent = {
    sessionID: "ses_test",
    messageID: "msg_first",
    prompt: { text: "must not be read" },
    metadata: { callerValue: "unchanged" },
    delivery: "steer",
  }
  const promptEventBefore = structuredClone(promptEvent)
  promptCallback(promptEvent)
  assert.deepEqual(promptEvent, promptEventBefore)
  const eligible = request(levelRequests.COMPLEX, { temperature: 0.4 }, [
    { id: "msg_first", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
  ])
  contextCallback(eligible)
  assert.equal(eligible.options.reasoningEffort, "high")
  assert.equal(eligible.options.temperature, 0.4)

  const continuation = request(levelRequests.EXPERT, { reasoningEffort: "low" }, [
    { id: "msg_first", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
    { id: "msg_assistant", role: "assistant", content: [{ type: "text", text: "tool call" }] },
    { id: "msg_tool", role: "tool", content: [{ type: "text", text: "tool result" }] },
  ])
  const before = structuredClone(continuation.options)
  contextCallback(continuation)
  assert.equal(continuation.options.reasoningEffort, "high")
  assert.equal(before.reasoningEffort, "low")
  assert.deepEqual(continuation.options, { reasoningEffort: "high" })

  const codeModeContinuation = request(levelRequests.EXPERT, { reasoningEffort: "medium" }, [
    { id: "msg_first", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
    { id: "msg_code_assistant", role: "assistant", content: [{ type: "text", text: "Code Mode tool call" }] },
    { id: "msg_code_tool", role: "tool", content: [{ type: "text", text: "synthetic script result" }] },
  ])
  contextCallback(codeModeContinuation)
  assert.equal(codeModeContinuation.options.reasoningEffort, "high")

  promptCallback({ sessionID: "ses_test", messageID: "msg_second", prompt: { text: "ignored mutable draft" } })
  const stillActive = request(levelRequests.COMPLEX, { reasoningEffort: "medium" }, [
    { id: "msg_first", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
    { id: "msg_assistant", role: "assistant", content: [{ type: "text", text: "continuation" }] },
  ])
  contextCallback(stillActive)
  assert.equal(stillActive.options.reasoningEffort, "high")

  const nextTurn = request(levelRequests.COMPLEX, { reasoningEffort: "max" }, [
    { id: "msg_first", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
    { id: "msg_second", role: "user", content: [{ type: "text", text: levelRequests.SIMPLE }] },
  ])
  contextCallback(nextTurn)
  assert.equal(nextTurn.options.reasoningEffort, "low")

  // Story 0017: an approval follow-up is assessed from the nearest prior user task in the transcript.
  promptCallback({ sessionID: "ses_test", messageID: "msg_approval", prompt: { text: "ignored" } })
  const approval = request("go ahead", { reasoningEffort: "none" }, [
    { id: "msg_first", role: "user", content: [{ type: "text", text: levelRequests.SIMPLE }] },
    { id: "msg_second", role: "user", content: [{ type: "text", text: levelRequests.ADVANCED }] },
    { id: "msg_reply", role: "assistant", content: [{ type: "reasoning", text: "never read" }, { type: "text", text: "Shall I start?" }] },
    { id: "msg_approval", role: "user", content: [{ type: "text", text: "go ahead" }] },
  ])
  contextCallback(approval)
  assert.equal(approval.options.reasoningEffort, expectedEffort.ADVANCED)

  const uncertainFollowup = request("Do that.", { temperature: 0.1 }, [
    { id: "msg_second", role: "user", content: [{ type: "text", text: "Do that." }] },
  ])
  contextCallback(uncertainFollowup)
  assert.deepEqual(uncertainFollowup.options, { temperature: 0.1 })

  const throwingOptions = Object.defineProperty({}, "reasoningEffort", {
    set() {
      throw new Error("synthetic mutation failure")
    },
  })
  assert.doesNotThrow(() => contextCallback?.(request(levelRequests.COMPLEX, throwingOptions)))

  await executeCommand({
    sessionID: "ses_test",
    prompt: { text: "manual" },
  } as never)
  const manualAfterAuto = request(levelRequests.EXPERT, { reasoningEffort: "low", custom: true })
  const manualAfterAutoBefore = structuredClone(manualAfterAuto.options)
  contextCallback(manualAfterAuto)
  assert.deepEqual(manualAfterAuto.options, manualAfterAutoBefore)

  await executeCommand({ sessionID: "ses_test", prompt: { text: "advisor" } } as never)
  const advisorRequest = request(levelRequests.EXPERT, { reasoningEffort: "low", custom: true })
  const advisorBefore = structuredClone(advisorRequest.options)
  promptCallback({ sessionID: "ses_test", messageID: "msg_advisor", prompt: { text: "ignored" } })
  contextCallback(advisorRequest)
  assert.deepEqual(advisorRequest.options, advisorBefore)

  await executeCommand({ sessionID: "ses_test", prompt: { text: "auto" } } as never)
  const reactivated = request(levelRequests.EXPERT, { reasoningEffort: "low" }, [
    { id: "msg_first", role: "user", content: [{ type: "text", text: levelRequests.EXPERT }] },
  ])
  const reactivatedBefore = structuredClone(reactivated.options)
  contextCallback(reactivated)
  assert.deepEqual(reactivated.options, reactivatedBefore)
  await cleanup?.()
  assert.deepEqual(disposedHooks, ["context", "prompt"])
})

test("read-only projection RPC tracks only correlated finite session snapshots and emits empty invalidations", async () => {
  const harness = await setupAdapterHarness()
  await harness.setMode("ses_projection", "auto")
  assert.deepEqual(await harness.snapshot("ses_projection"), {
    schemaVersion: 1,
    revision: 1,
    mode: "auto",
    status: "idle",
  })

  harness.prompt({ sessionID: "ses_projection", messageID: "msg_projection" })
  assert.equal((await harness.snapshot("ses_projection") as { status: string }).status, "awaiting")

  const routed = request(levelRequests.COMPLEX, { reasoningEffort: "medium" }, [
    { id: "msg_projection", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
  ])
  routed.sessionID = "ses_projection"
  harness.context(routed)
  const snapshot = await harness.snapshot("ses_projection") as {
    revision: number
    mode: string
    status: string
    evaluation: Record<string, unknown>
  }
  assert.equal(snapshot.mode, "auto")
  assert.equal(snapshot.status, "evaluated")
  assert.equal(snapshot.evaluation.classificationStatus, "classified")
  assert.equal(snapshot.evaluation.level, "COMPLEX")
  assert.equal(snapshot.evaluation.mappedEffort, "high")
  assert.equal(snapshot.evaluation.optionEffect, "applied")
  assert.equal("signals" in snapshot.evaluation, false)
  assert.equal(JSON.stringify(snapshot).includes(levelRequests.COMPLEX), false)
  assert.ok(snapshot.revision > 2)

  await harness.setMode("ses_projection", "advisor")
  const advisor = await harness.snapshot("ses_projection") as {
    revision: number
    mode: string
    status: string
    evaluation?: unknown
  }
  assert.equal(advisor.mode, "advisor")
  assert.equal(advisor.status, "idle")
  assert.equal("evaluation" in advisor, false)
  assert.equal(JSON.stringify(advisor).includes(levelRequests.COMPLEX), false)
  assert.equal("recommendation" in advisor, false)

  harness.prompt({ sessionID: "ses_projection", messageID: "msg_projection_next" })
  assert.equal((await harness.snapshot("ses_projection") as { status: string }).status, "idle")
  await harness.setMode("ses_projection", "manual")
  assert.deepEqual(await harness.snapshot("ses_projection"), {
    schemaVersion: 1,
    revision: advisor.revision + 1,
    mode: "manual",
    status: "idle",
  })
  await Promise.resolve()
  assert.ok(harness.rpcEvents.length > 0)
  assert.ok(harness.rpcEvents.every((event) =>
    JSON.stringify(event) === JSON.stringify({ name: "invalidated", data: {} }),
  ))
  if (typeof harness.cleanup === "function") await harness.cleanup()
})

test("RPC registration failure leaves AUTO routing behavior fail-open and unchanged", async () => {
  const harness = await setupAdapterHarness(true)
  await harness.setMode("ses_rpc_failure", "auto")
  harness.prompt({ sessionID: "ses_rpc_failure", messageID: "msg_rpc_failure" })
  const routed = request(levelRequests.COMPLEX, { reasoningEffort: "medium" }, [
    { id: "msg_rpc_failure", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
  ])
  routed.sessionID = "ses_rpc_failure"
  harness.context(routed)
  assert.equal(routed.options.reasoningEffort, "high")
  assert.equal(await harness.snapshot("ses_rpc_failure"), undefined)
  if (typeof harness.cleanup === "function") await harness.cleanup()
})

test("overlapping admissions block ambiguous transcripts through the adapter until lifecycle reset", async () => {
  const ambiguousTranscripts = [
    [{ id: "msg_b", role: "user", content: [{ type: "text", text: levelRequests.EXPERT }] }],
    [
      { id: "msg_b", role: "user", content: [{ type: "text", text: levelRequests.EXPERT }] },
      { id: "msg_c", role: "user", content: [{ type: "text", text: levelRequests.SIMPLE }] },
    ],
    [
      { id: "msg_a", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
      { id: "msg_b", role: "user", content: [{ type: "text", text: levelRequests.EXPERT }] },
      { id: "msg_c", role: "user", content: [{ type: "text", text: levelRequests.SIMPLE }] },
    ],
  ]

  for (const ambiguousTranscript of ambiguousTranscripts) {
    const harness = await setupAdapterHarness()
    await harness.setMode("ses_sequence", "auto")
    harness.prompt({ sessionID: "ses_sequence", messageID: "msg_a" })
    const first = {
      ...request(levelRequests.COMPLEX, { reasoningEffort: "low" }, [
      { id: "msg_a", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
      ]),
      sessionID: "ses_sequence",
    }
    harness.context(first)
    assert.equal(first.options.reasoningEffort, "high")

    harness.prompt({ sessionID: "ses_sequence", messageID: "msg_b" })
    harness.prompt({ sessionID: "ses_sequence", messageID: "msg_c" })
    const ambiguousPromotion = {
      ...request(levelRequests.SIMPLE, { reasoningEffort: "max" }, [
        { id: "msg_a", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
        { id: "msg_c", role: "user", content: [{ type: "text", text: levelRequests.SIMPLE }] },
      ]),
      sessionID: "ses_sequence",
    }
    const promotionBefore = structuredClone(ambiguousPromotion.options)
    harness.context(ambiguousPromotion)
    assert.deepEqual(ambiguousPromotion.options, promotionBefore)

    const ambiguous = {
      ...request(levelRequests.EXPERT, { reasoningEffort: "medium", custom: "preserve" }, ambiguousTranscript),
      sessionID: "ses_sequence",
    }
    const before = structuredClone(ambiguous.options)
    harness.context(ambiguous)
    assert.deepEqual(ambiguous.options, before)

    harness.prompt({ sessionID: "ses_sequence", messageID: "msg_b" })
    const replay = {
      ...request(levelRequests.SIMPLE, { reasoningEffort: "medium" }, [
        { id: "msg_c", role: "user", content: [{ type: "text", text: levelRequests.SIMPLE }] },
      ]),
      sessionID: "ses_sequence",
    }
    const replayBefore = structuredClone(replay.options)
    harness.context(replay)
    assert.deepEqual(replay.options, replayBefore)

    harness.prompt({ sessionID: "ses_sequence", messageID: "msg_d" })
    const newAdmissionWithoutReset = {
      ...request(levelRequests.COMPLEX, { reasoningEffort: "low" }, [
        { id: "msg_d", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
      ]),
      sessionID: "ses_sequence",
    }
    const blockedBefore = structuredClone(newAdmissionWithoutReset.options)
    harness.context(newAdmissionWithoutReset)
    assert.deepEqual(newAdmissionWithoutReset.options, blockedBefore)

    await harness.setMode("ses_sequence", "manual")
    await harness.setMode("ses_sequence", "auto")
    harness.prompt({ sessionID: "ses_sequence", messageID: "msg_after_reset" })
    const resetRequest = {
      ...request(levelRequests.COMPLEX, { reasoningEffort: "low" }, [
        { id: "msg_after_reset", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
      ]),
      sessionID: "ses_sequence",
    }
    harness.context(resetRequest)
    assert.equal(resetRequest.options.reasoningEffort, "high")

    await harness.setMode("ses_isolated", "auto")
    harness.prompt({ sessionID: "ses_isolated", messageID: "msg_isolated" })
    const isolated = {
      ...request(levelRequests.EXPERT, { reasoningEffort: "low" }, [
        { id: "msg_isolated", role: "user", content: [{ type: "text", text: levelRequests.EXPERT }] },
      ]),
      sessionID: "ses_isolated",
    }
    harness.context(isolated)
    assert.equal(isolated.options.reasoningEffort, "max")
    await harness.cleanup?.()
  }
})

test("adapter routes 20 sequential cumulative turns and repeated continuations without reset", async () => {
  const harness = await setupAdapterHarness()
  await harness.setMode("ses_daily", "auto")
  const history: unknown[] = []

  for (let turn = 0; turn < 20; turn++) {
    const messageID = `msg_daily_${turn}`
    const isSimple = turn % 2 === 0
    const text = isSimple ? levelRequests.SIMPLE : levelRequests.COMPLEX
    const expected = isSimple ? "low" : "high"
    const differentIncoming = isSimple ? "high" : "low"

    harness.prompt({ sessionID: "ses_daily", messageID })
    const currentMessage = { id: messageID, role: "user", content: [{ type: "text", text }] }
    const initial = {
      ...request(text, { reasoningEffort: differentIncoming, temperature: 0.2 }, [
        ...history,
        currentMessage,
      ]),
      sessionID: "ses_daily",
    }
    harness.context(initial)
    assert.equal(initial.options.reasoningEffort, expected, `turn ${turn}: initial override`)
    assert.equal(initial.options.temperature, 0.2)

    history.push(currentMessage)
    const assistant = {
      id: `msg_daily_assistant_${turn}`,
      role: "assistant",
      content: [{ type: "text", text: "synthetic assistant continuation" }],
    }
    history.push(assistant)

    for (let continuation = 0; continuation < 2; continuation++) {
      const repeated = {
        ...request(text, { reasoningEffort: differentIncoming, temperature: 0.3 }, history),
        sessionID: "ses_daily",
      }
      harness.context(repeated)
      assert.equal(
        repeated.options.reasoningEffort,
        expected,
        `turn ${turn}: continuation ${continuation} override`,
      )
      assert.equal(repeated.options.temperature, 0.3)
    }
  }

  await harness.cleanup?.()
})

test("adapter preserves options for uncorrelated, duplicate, missing, and transformed identities", async () => {
  const harness = await setupAdapterHarness()
  await harness.setMode("ses_validation", "auto")

  const withoutAdmission = {
    ...request(levelRequests.COMPLEX, { reasoningEffort: "low" }, [
      { id: "msg_not_observed", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
    ]),
    sessionID: "ses_validation",
  }
  const withoutAdmissionBefore = structuredClone(withoutAdmission.options)
  harness.context(withoutAdmission)
  assert.deepEqual(withoutAdmission.options, withoutAdmissionBefore)

  harness.prompt({ sessionID: "ses_validation", messageID: "msg_active" })
  const first = {
    ...request(levelRequests.COMPLEX, { reasoningEffort: "low" }, [
      { id: "msg_active", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
    ]),
    sessionID: "ses_validation",
  }
  harness.context(first)
  assert.equal(first.options.reasoningEffort, "high")

  const duplicateActive = {
    ...request(levelRequests.COMPLEX, { reasoningEffort: "low" }, [
      { id: "msg_active", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
      { id: "msg_active", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
    ]),
    sessionID: "ses_validation",
  }
  const duplicateActiveBefore = structuredClone(duplicateActive.options)
  harness.context(duplicateActive)
  assert.deepEqual(duplicateActive.options, duplicateActiveBefore)

  await harness.setMode("ses_pending", "auto")
  harness.prompt({ sessionID: "ses_pending", messageID: "msg_pending" })
  const duplicatePending = {
    ...request(levelRequests.COMPLEX, { reasoningEffort: "medium" }, [
      { id: "msg_pending", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
      { id: "msg_pending", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
    ]),
    sessionID: "ses_pending",
  }
  const duplicatePendingBefore = structuredClone(duplicatePending.options)
  harness.context(duplicatePending)
  assert.deepEqual(duplicatePending.options, duplicatePendingBefore)

  await harness.setMode("ses_unrelated_duplicate", "auto")
  harness.prompt({ sessionID: "ses_unrelated_duplicate", messageID: "msg_current" })
  const unrelatedDuplicate = {
    ...request(levelRequests.COMPLEX, { reasoningEffort: "low" }, [
      { id: "msg_historical", role: "user", content: [{ type: "text", text: "historical" }] },
      { id: "msg_current", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
      { id: "msg_historical", role: "assistant", content: [{ type: "text", text: "duplicate ID" }] },
    ]),
    sessionID: "ses_unrelated_duplicate",
  }
  const unrelatedDuplicateBefore = structuredClone(unrelatedDuplicate.options)
  harness.context(unrelatedDuplicate)
  assert.deepEqual(unrelatedDuplicate.options, unrelatedDuplicateBefore)

  await harness.setMode("ses_missing", "auto")
  harness.prompt({ sessionID: "ses_missing", messageID: "msg_missing_active" })
  harness.context({
    ...request(levelRequests.COMPLEX, { reasoningEffort: "low" }, [
      { id: "msg_missing_active", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
    ]),
    sessionID: "ses_missing",
  })
  const missing = {
    ...request(levelRequests.EXPERT, { reasoningEffort: "medium" }, [
      { id: "msg_transformed", role: "user", content: [{ type: "text", text: levelRequests.EXPERT }] },
    ]),
    sessionID: "ses_missing",
  }
  const missingBefore = structuredClone(missing.options)
  harness.context(missing)
  assert.deepEqual(missing.options, missingBefore)

  await harness.setMode("ses_transformed", "auto")
  harness.prompt({ sessionID: "ses_transformed", messageID: "msg_transformed_active" })
  const transformed = {
    ...request(levelRequests.COMPLEX, { reasoningEffort: "low" }, [
      { id: "msg_transformed_active", role: "user", content: [{ type: "image", image: {} }] },
    ]),
    sessionID: "ses_transformed",
  }
  const transformedBefore = structuredClone(transformed.options)
  harness.context(transformed)
  assert.deepEqual(transformed.options, transformedBefore)

  const unsupportedGuard = {
    ...request(levelRequests.COMPLEX, { reasoningEffort: "low" }, [
      { id: "msg_active", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
    ]),
    model: { providerID: "other", id: TARGET_MODEL_ID },
  }
  const unsupportedGuardBefore = structuredClone(unsupportedGuard.options)
  harness.context(unsupportedGuard)
  assert.deepEqual(unsupportedGuard.options, unsupportedGuardBefore)

  await harness.setMode("ses_guard", "auto")
  harness.prompt({ sessionID: "ses_guard", messageID: "msg_guard" })
  const guardInitial = {
    ...request(levelRequests.COMPLEX, { reasoningEffort: "low" }, [
      { id: "msg_guard", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
    ]),
    sessionID: "ses_guard",
  }
  harness.context(guardInitial)
  assert.equal(guardInitial.options.reasoningEffort, "high")
  const wrongGuard = {
    ...guardInitial,
    model: { providerID: "other", id: TARGET_MODEL_ID },
    options: { reasoningEffort: "low" },
  }
  harness.context(wrongGuard)
  assert.deepEqual(wrongGuard.options, { reasoningEffort: "low" })
  const guardContinuation = {
    ...request(levelRequests.EXPERT, { reasoningEffort: "low" }, [
      { id: "msg_guard", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
      { id: "msg_guard_assistant", role: "assistant", content: [{ type: "text", text: "continuation" }] },
    ]),
    sessionID: "ses_guard",
  }
  harness.context(guardContinuation)
  assert.equal(guardContinuation.options.reasoningEffort, "high")
  await harness.cleanup?.()
})

test("pending-candidate overflow fails open without affecting another session", async () => {
  const harness = await setupAdapterHarness()
  await harness.setMode("ses_overflow", "auto")
  harness.prompt({ sessionID: "ses_overflow", messageID: "msg_a" })
  harness.context({
    ...request(levelRequests.COMPLEX, { reasoningEffort: "low" }, [
      { id: "msg_a", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
    ]),
    sessionID: "ses_overflow",
  })
  harness.prompt({ sessionID: "ses_overflow", messageID: "msg_b" })
  harness.prompt({ sessionID: "ses_overflow", messageID: "msg_c" })
  harness.context({
    ...request(levelRequests.SIMPLE, { reasoningEffort: "max" }, [
      { id: "msg_a", role: "user", content: [{ type: "text", text: levelRequests.COMPLEX }] },
      { id: "msg_c", role: "user", content: [{ type: "text", text: levelRequests.SIMPLE }] },
    ]),
    sessionID: "ses_overflow",
  })
  harness.prompt({ sessionID: "ses_overflow", messageID: "msg_d" })
  const overflow = {
    ...request(levelRequests.COMPLEX, { reasoningEffort: "low" }, [
      { id: "msg_c", role: "user", content: [{ type: "text", text: levelRequests.SIMPLE }] },
    ]),
    sessionID: "ses_overflow",
  }
  const overflowBefore = structuredClone(overflow.options)
  harness.context(overflow)
  assert.deepEqual(overflow.options, overflowBefore)

  await harness.setMode("ses_other", "auto")
  harness.prompt({ sessionID: "ses_other", messageID: "msg_other" })
  const other = {
    ...request(levelRequests.EXPERT, { reasoningEffort: "low" }, [
      { id: "msg_other", role: "user", content: [{ type: "text", text: levelRequests.EXPERT }] },
    ]),
    sessionID: "ses_other",
  }
  harness.context(other)
  assert.equal(other.options.reasoningEffort, "max")
  await harness.cleanup?.()
})

test("a fresh plugin setup defaults to MANUAL after disposal", async () => {
  const first = await setupAdapterHarness()
  await first.setMode("ses_reload", "auto")
  first.prompt({ sessionID: "ses_reload", messageID: "msg_before_reload" })
  await first.cleanup?.()

  const reloaded = await setupAdapterHarness()
  const requestAfterReload = {
    ...request(levelRequests.EXPERT, { reasoningEffort: "low" }, [
      { id: "msg_before_reload", role: "user", content: [{ type: "text", text: levelRequests.EXPERT }] },
    ]),
    sessionID: "ses_reload",
  }
  const before = structuredClone(requestAfterReload.options)
  reloaded.context(requestAfterReload)
  assert.deepEqual(requestAfterReload.options, before)
  await reloaded.cleanup?.()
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
