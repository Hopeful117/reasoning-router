import assert from "node:assert/strict"
import test from "node:test"
import { register } from "../src/adapters/claude-desktop/register.ts"
import { bandDetail } from "../src/adapters/claude-desktop/band.ts"
import { describeSummary, parseCommand, statusText } from "../src/adapters/claude-desktop/mode-commands.ts"
import type { ModApi, On } from "../src/adapters/claude-desktop/mod-types.ts"

// Story 0021: a COMPLEX task whose high reasoning demand keeps a `high` target effort.
const COMPLEX = "Implement offline sync for the payment module; decide how to resolve conflicting edits between devices."

type Element = { type: unknown; props: Record<string, unknown> | null; children: unknown[] }
Object.assign(globalThis, { h: (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]): Element => ({
  type,
  props,
  children,
}) })

function harness(options?: unknown) {
  const hooks = new Map<string, (...args: unknown[]) => unknown>()
  const on = ((event: string, matcherOrHook: unknown, maybeHook?: unknown) => {
    hooks.set(event, (maybeHook ?? matcherOrHook) as (...args: unknown[]) => unknown)
  }) as unknown as On
  const state = new Map<string, unknown>()
  const clock = { now: 1_000_000 }
  const commands: unknown[] = []
  const $: ModApi = {
    state: {
      get: async (ref) => (state.has(ref.key) ? { value: state.get(ref.key), version: 1 } : { version: 0 }),
      set: async (ref, value) => {
        state.set(ref.key, value)
        return { isSet: true }
      },
    },
    command: { register: async (spec) => void commands.push(spec) },
    ui: { resolve: () => ({ Box: "Box", Text: "Text", Button: "Button" }) },
    clock: { now: async () => clock.now },
  }
  register(on, options)
  const call = (event: string, e: unknown, next: (e: unknown) => unknown = async (x) => x) => {
    const hook = hooks.get(event)
    assert.ok(hook, event)
    return hook($, e, next)
  }
  /** Runs a turn.step hook and returns the event the engine would have sent. */
  const step = async (e: Record<string, unknown>, response: unknown = { usage: null }) => {
    let sent: unknown
    const next = async function* (event: unknown) {
      sent = event
      yield { kind: "text", text: "" }
      return response
    }
    const generator = call("turn.step", e, next as never) as AsyncGenerator
    for await (const _chunk of generator) {
      // drain the stream
    }
    return sent
  }
  /** Submits a composer prompt whose turn starts inside `prompt.submit`'s `next`, as documented. */
  const submit = async (text: string, extra: Record<string, unknown> = {}, turnId = "t1") => {
    const e = { text, origin: { kind: "composer" }, wait: false, ...extra }
    let forwarded: unknown
    const result = await call("prompt.submit", e, async (event) => {
      forwarded = event
      await call("turn.start", { text, turnId })
      return { text }
    })
    return { e, forwarded, result }
  }
  /** The observed Desktop order: `prompt.submit` settles (queued) before `turn.start`. */
  const submitQueued = async (text: string, extra: Record<string, unknown> = {}, turnId = "t1", response: unknown = { text }) => {
    const e = { text, origin: { kind: "sdk" }, wait: false, ...extra }
    const result = await call("prompt.submit", e, async () => response)
    await call("turn.start", { text, turnId })
    return result
  }
  return { hooks, state, commands, call, step, submit, submitQueued, clock }
}

const stepEvent = (overrides: Record<string, unknown> = {}) => ({
  turnId: "t1",
  index: 0,
  model: "claude-opus-5-5",
  effort: "medium",
  messageCount: 1,
  ...overrides,
})

test("registers exactly the Story 0013 hooks, the Story 0017 compaction observer, and the local command", async () => {
  const h = harness()
  assert.deepEqual([...h.hooks.keys()].sort(), [
    "command.run",
    "prompt.submit",
    "session.compact",
    "session.end",
    "session.start",
    "turn.complete",
    "turn.start",
    "turn.step",
    "ui.render",
  ])
  await h.call("session.start", { cwd: "/", surface: null, isInteractive: false })
  assert.deepEqual(h.commands, [
    { name: "reasoning-router", description: "Reasoning Router mode: manual, advisor, auto, status, or probe", argumentHint: "[status|manual|advisor|auto|probe|observe on|observe off]" },
  ])
})

test("MANUAL is the default and forwards every event object unchanged", async () => {
  const h = harness()
  const { e, forwarded } = await h.submit(COMPLEX)
  assert.equal(forwarded, e)
  const event = stepEvent()
  assert.equal(await h.step(event), event)
  assert.equal(h.state.has("latest"), false)
})

test("mode commands are display-only, change only state, and never call next", async () => {
  const h = harness()
  for (const [args, mode] of [["auto", "auto"], [" advisor ", "advisor"], ["manual", "manual"]] as const) {
    const result = (await h.call("command.run", { command: "reasoning-router", args }, () => assert.fail("next must not run"))) as {
      text: string
      isTextDisplayOnly: boolean
    }
    assert.equal(result.isTextDisplayOnly, true)
    assert.equal(h.state.get("mode"), mode)
  }
  const usage = (await h.call("command.run", { command: "reasoning-router", args: "AUTO" })) as { text: string }
  assert.match(usage.text, /Usage/)
  assert.equal(h.state.get("mode"), "manual")
})

test("Desktop order: a queued sdk prompt correlates its later turn and is AUTO-routed (0.1.3)", async () => {
  const h = harness()
  await h.call("command.run", { command: "reasoning-router", args: "auto" })
  await h.submitQueued(COMPLEX)
  assert.deepEqual(await h.step(stepEvent()), { ...stepEvent(), effort: "high" })
  assert.equal((h.state.get("latest") as { correlation: string }).correlation, "queued")
})

test("a prompt dropped by a later hook, or a turn after the TTL, is not correlated", async () => {
  const dropped = harness()
  await dropped.call("command.run", { command: "reasoning-router", args: "auto" })
  await dropped.submitQueued(COMPLEX, {}, "t1", { drop: "blocked" })
  const event = stepEvent()
  assert.equal(await dropped.step(event), event)
  assert.equal((dropped.state.get("latest") as { eligibility: string }).eligibility, "NO_ADMISSION")

  const late = harness()
  await late.call("command.run", { command: "reasoning-router", args: "auto" })
  await late.call("prompt.submit", { text: COMPLEX, origin: { kind: "sdk" }, wait: false }, async () => ({ text: COMPLEX }))
  late.clock.now += 60_001
  await late.call("turn.start", { text: COMPLEX, turnId: "t1" })
  assert.equal(await late.step(event), event)
})

test("a Desktop sdk-origin prompt is eligible and AUTO-routed (D2 option a)", async () => {
  const h = harness()
  await h.call("command.run", { command: "reasoning-router", args: "auto" })
  await h.submit(COMPLEX, { origin: { kind: "sdk" } })
  assert.deepEqual(await h.step(stepEvent()), { ...stepEvent(), effort: "high" })
})

test("AUTO rewrites only effort on eligible main-loop steps and publishes a prompt-free summary", async () => {
  const h = harness()
  await h.call("command.run", { command: "reasoning-router", args: "auto" })
  const { e, forwarded } = await h.submit(COMPLEX)
  assert.equal(forwarded, e, "the prompt itself is never rewritten")
  const sent = (await h.step(stepEvent())) as Record<string, unknown>
  assert.deepEqual(sent, { ...stepEvent(), effort: "high" })
  const subagent = stepEvent({ agentId: "a1" })
  assert.equal(await h.step(subagent), subagent)
  await h.call("turn.complete", { turnId: "t1", reason: "answer", answer: "", durationMs: 1, isAborted: false })
  const latest = h.state.get("latest") as Record<string, unknown>
  assert.equal(latest.lastStep, "OVERRIDE_REQUESTED")
  assert.equal(latest.ended, "answer")
  for (const value of h.state.values()) assert.equal(JSON.stringify(value).includes("payment"), false)
})

test("each overridden step records API-reported model and cache usage for status (Q6/Q8/Q10)", async () => {
  const h = harness()
  await h.call("command.run", { command: "reasoning-router", args: "auto" })
  await h.submit(COMPLEX, { origin: { kind: "sdk" } })
  const usage = (read: number, written: number) => ({
    usage: { model: "claude-opus-5-5", input_tokens: 1, output_tokens: 1, cache_read_input_tokens: read, cache_creation_input_tokens: written },
  })
  assert.deepEqual(await h.step(stepEvent({ index: 0 }), usage(100, 10)), { ...stepEvent({ index: 0 }), effort: "high" })
  assert.deepEqual(await h.step(stepEvent({ index: 1 }), usage(200, 5)), { ...stepEvent({ index: 1 }), effort: "high" })
  await h.step(stepEvent({ index: 0, agentId: "sub" }), usage(999, 999))
  await h.call("turn.complete", { turnId: "t1", reason: "answer" })
  const latest = h.state.get("latest") as Record<string, unknown>
  assert.equal(latest.stepsSeen, 2)
  assert.equal(latest.stepsOverridden, 2)
  assert.equal(latest.answeringModel, "claude-opus-5-5")
  assert.equal(latest.cacheReadTokens, 300)
  assert.equal(latest.cacheCreationTokens, 15)
  const status = (await h.call("command.run", { command: "reasoning-router", args: "status" })) as { text: string }
  assert.match(status.text, /2 step\(s\) seen, 2 with override requested, answering model claude-opus-5-5, cache read 300 \/ written 15 tokens over 2 step\(s\), correlated in-flight, ended answer/)
  assert.match(status.text, /not evidence of provider-side effort/)
})

test("malformed usage is ignored without affecting the response", async () => {
  const h = harness()
  await h.call("command.run", { command: "reasoning-router", args: "auto" })
  await h.submit(COMPLEX)
  for (const response of [undefined, null, { usage: "x" }, { usage: { model: 5, cache_read_input_tokens: -1, cache_creation_input_tokens: Number.NaN } }]) {
    assert.deepEqual(await h.step(stepEvent(), response), { ...stepEvent(), effort: "high" })
  }
  await h.call("turn.complete", { turnId: "t1", reason: "answer" })
  const latest = h.state.get("latest") as Record<string, unknown>
  assert.equal(latest.answeringModel, undefined)
  assert.equal(latest.cacheReadTokens, 0)
})

test("ADVISOR displays a recommendation but forwards step events unchanged", async () => {
  const h = harness()
  await h.call("command.run", { command: "reasoning-router", args: "advisor" })
  await h.submit(COMPLEX)
  const event = stepEvent()
  assert.equal(await h.step(event), event)
  assert.match(describeSummary(h.state.get("latest") as never), /after submission .* recommends Sonnet 5\.5 \/ high \(not applied\)$/)
  await h.call("turn.complete", { turnId: "t1", reason: "answer" })
  assert.match(describeSummary(h.state.get("latest") as never), /after submission .* recommends Sonnet 5\.5 \/ high \(not applied\) · AUTO would: effort only/)
})

const HAIKU = "claude-haiku-5-5"
const ENABLED = { enableHaiku55: true, enableSonnet55: true, enableOpus55: true, modelSwitchContextLimit: 100_000 }
const warmUsage = { usage: { model: "claude-opus-5-5", input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 20_000, cache_creation_input_tokens: 0 } }

test("AUTO with an enabled target rewrites model and effort together and keeps the pinned profile for the turn (D6)", async () => {
  const h = harness(ENABLED)
  await h.step(stepEvent({ turnId: "t0" }), warmUsage) // an earlier main-loop step makes the context known
  await h.call("command.run", { command: "reasoning-router", args: "auto" })
  await h.submitQueued("hi")
  const routed = { ...stepEvent(), model: HAIKU, effort: "low" }
  assert.deepEqual(await h.step(stepEvent(), { usage: { ...warmUsage.usage, model: HAIKU } }), routed)
  await h.call("command.run", { command: "reasoning-router", args: "manual" })
  assert.deepEqual(await h.step(stepEvent({ index: 1 })), { ...routed, index: 1 }, "a mode change applies from the next turn")
  const subagent = stepEvent({ agentId: "a1" })
  assert.equal(await h.step(subagent), subagent)
  await h.call("turn.complete", { turnId: "t1", reason: "answer" })
  const latest = h.state.get("latest") as Record<string, unknown>
  assert.equal(latest.decision, "PROFILE")
  assert.equal(latest.requestedModel, HAIKU)
  const status = (await h.call("command.run", { command: "reasoning-router", args: "status" })) as { text: string }
  assert.match(status.text, /Haiku 5\.5 \/ low requested \(native Opus 5\.5 \/ medium\)/)
  assert.match(status.text, /targets Haiku 5\.5 on, Sonnet 5\.5 on, Opus 5\.5 on/)
  assert.match(status.text, /1 model-switch turn\(s\)/)
})

test("malformed userConfig values leave every target off", async () => {
  for (const options of [undefined, null, "x", { enableHaiku55: "true", modelSwitchContextLimit: -5 }, { enableHaiku55: 1, modelSwitchContextLimit: 1.5 }]) {
    const h = harness(options)
    await h.step(stepEvent({ turnId: "t0" }), warmUsage)
    await h.call("command.run", { command: "reasoning-router", args: "auto" })
    await h.submitQueued("hi")
    assert.deepEqual(await h.step(stepEvent()), { ...stepEvent(), effort: "low" }, JSON.stringify(options))
  }
})

test("an unqualified origin preserves even in AUTO", async () => {
  const h = harness()
  await h.call("command.run", { command: "reasoning-router", args: "auto" })
  await h.submit(COMPLEX, { origin: { kind: "task-notification" } })
  const event = stepEvent()
  assert.equal(await h.step(event), event)
  assert.equal((h.state.get("latest") as { eligibility: string }).eligibility, "UNQUALIFIED_ORIGIN")
})

test("the one-shot probe drops one prompt and records origin metadata only (D4)", async () => {
  const h = harness()
  await h.call("command.run", { command: "reasoning-router", args: "probe" })
  assert.equal(h.state.get("isProbeArmed"), true)
  const result = await h.call("prompt.submit", { text: COMPLEX, origin: { kind: "sdk" }, wait: false }, () => assert.fail("next must not run"))
  assert.deepEqual(result, { drop: "Reasoning Router probe: origin metadata recorded; this prompt was not sent." })
  assert.deepEqual(h.state.get("probe"), { originKind: "sdk", isMeta: false, hasAttachments: false })
  assert.equal(h.state.get("isProbeArmed"), false)
  const { e, forwarded } = await h.submit(COMPLEX)
  assert.equal(forwarded, e, "the probe is one-shot")
})

test("session.end resets mode, summary, and probe state", async () => {
  const h = harness()
  await h.call("command.run", { command: "reasoning-router", args: "auto" })
  await h.submit(COMPLEX)
  await h.call("session.end", { reason: "clear", sessionId: "s" })
  assert.equal(h.state.get("mode"), "manual")
  assert.equal(h.state.get("latest"), null)
  const event = stepEvent()
  assert.equal(await h.step(event), event, "turn records were cleared")
})

test("the band shows mode and decision, yields to surveys, and its buttons change mode", async () => {
  const h = harness()
  const tree = (await h.call("ui.render", { component: "AbovePrompt", props: { hasSurvey: false } })) as Element
  assert.equal(tree.type, "Box")
  const [title, detail, ...buttons] = tree.children as Element[]
  assert.deepEqual(title?.children, ["Reasoning Router · MANUAL"])
  assert.deepEqual(detail?.children, ["native settings preserved"])
  assert.deepEqual(buttons.map((b) => b.props?.label), ["Manual ✓", "Advisor", "Auto"])
  await (buttons[2]?.props?.onPress as () => Promise<void>)()
  assert.equal(h.state.get("mode"), "auto")

  const passed = { component: "AbovePrompt", props: { hasSurvey: true } }
  assert.equal(await h.call("ui.render", passed, async (x) => x), passed)
})

test("wording separates requested from effective effort and never includes prompt text", () => {
  const summary = {
    modeAtStart: "auto" as const,
    eligibility: "ELIGIBLE" as const,
    level: "COMPLEX" as const,
    confidence: "HIGH" as const,
    recommendedModel: "claude-sonnet-5-5" as const,
    recommendedEffort: "high" as const,
    targetEffort: "high" as const,
    decision: "EFFORT_ONLY" as const,
    nativeModel: "claude-opus-5-5",
    nativeEffort: "medium",
    requestedEffort: "high" as const,
    stepsSeen: 2,
    stepsOverridden: 2,
    lastStep: "OVERRIDE_REQUESTED" as const,
  }
  assert.equal(
    describeSummary(summary),
    "COMPLEX · HIGH confidence · recommends Sonnet 5.5 / high · effort only: Opus 5.5 / high · override requested (provider effect unverified)",
  )
  assert.equal(
    describeSummary({ ...summary, decision: "PROFILE", requestedModel: "claude-sonnet-5-5" }),
    "COMPLEX · HIGH confidence · recommends Sonnet 5.5 / high · Sonnet 5.5 / high requested (native Opus 5.5 / medium) · override requested (provider effect unverified)",
  )
  assert.equal(
    describeSummary({ ...summary, decision: "PRESERVE", decisionReason: "EXPLICIT_MAX", stepsOverridden: 0 }),
    "COMPLEX · HIGH confidence · recommends Sonnet 5.5 / high · preserved: native max",
  )
  // Story 0021 D7: the reasoning demand appears as an enum next to the level, never as text from the prompt.
  assert.equal(
    describeSummary({ ...summary, reasoningDemand: "very_high" }),
    "COMPLEX · HIGH confidence · demand very high · recommends Sonnet 5.5 / high · effort only: Opus 5.5 / high · override requested (provider effect unverified)",
  )
  assert.match(statusText("auto", summary, null), /not evidence of provider-side effort/)
  assert.equal(describeSummary({ ...summary, eligibility: "UNQUALIFIED_ORIGIN" }), "preserved: ineligible origin")
  assert.equal(describeSummary({ ...summary, abstention: "UNCERTAIN" }), "preserved: uncertain classification")
  assert.equal(bandDetail({ mode: "auto", summary: null, probe: null, isProbeArmed: true }), "probe armed: next prompt will not be sent")
  assert.deepEqual(parseCommand(""), { kind: "status" })
  assert.deepEqual(parseCommand(undefined), { kind: "usage" })
})
