import assert from "node:assert/strict"
import test from "node:test"
import { register } from "../src/adapters/claude-desktop/register.ts"
import { bandDetail } from "../src/adapters/claude-desktop/band.ts"
import { describeSummary, parseCommand, requestedProfileText, statusText } from "../src/adapters/claude-desktop/mode-commands.ts"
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
  // Hooks are keyed by event, and by component for `ui.render` (AbovePrompt and Pane are separate hooks).
  const hooks = new Map<string, (...args: unknown[]) => unknown>()
  const on = ((event: string, matcherOrHook: unknown, maybeHook?: unknown) => {
    const matcher = maybeHook === undefined ? undefined : (matcherOrHook as { component?: string })
    const key = event === "ui.render" && matcher?.component !== undefined ? `ui.render:${matcher.component}` : event
    hooks.set(key, (maybeHook ?? matcherOrHook) as (...args: unknown[]) => unknown)
  }) as unknown as On
  const state = new Map<string, unknown>()
  const writes: string[] = [] // Story 0026: every state key written, in order (render must add none)
  const clock = { now: 1_000_000 }
  const commands: unknown[] = []
  const opened: { id: string; closeOnEscape?: boolean }[] = []
  const closed: string[] = []
  const toasts: string[] = []
  const openResult: { isPlaced: boolean } = { isPlaced: true }
  const $: ModApi = {
    state: {
      get: async (ref) => (state.has(ref.key) ? { value: state.get(ref.key), version: 1 } : { version: 0 }),
      set: async (ref, value) => {
        writes.push(ref.key)
        state.set(ref.key, value)
        return { isSet: true }
      },
    },
    command: { register: async (spec) => void commands.push(spec) },
    ui: {
      resolve: () => ({ Box: "Box", Text: "Text", Button: "Button" }),
      open: async (spec) => {
        opened.push(spec)
        return openResult
      },
      close: async ({ id }) => void closed.push(id),
      toast: async (text) => void toasts.push(text),
    },
    model: { complete: async () => ({ isAnswered: false, reason: "unanswered" }) },
  clock: { now: async () => clock.now },
  }
  register(on, options)
  const call = (event: string, e: unknown, next: (e: unknown) => unknown = async (x) => x) => {
    const component = (e as { component?: unknown } | null)?.component
    const key = event === "ui.render" && typeof component === "string" ? `ui.render:${component}` : event
    const hook = hooks.get(key)
    assert.ok(hook, key)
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
  return { hooks, state, writes, commands, call, step, submit, submitQueued, clock, opened, closed, toasts, openResult }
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
    "ui.render:AbovePrompt",
    "ui.render:Pane",
  ])
  await h.call("session.start", { cwd: "/", surface: null, isInteractive: false })
  assert.deepEqual(h.commands, [
    { name: "reasoning-router", description: "Reasoning Router mode: manual, advisor, auto, status, probe, or panel", argumentHint: "[status|manual|advisor|auto|probe|panel|observe on|observe off]" },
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
  assert.match(status.text, /targets Haiku 5\.5 on, Sonnet 5\.5 on, Sonnet 5\.6 off, Opus 5\.5 on, Opus 5\.6 off/)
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
  assert.deepEqual(buttons.map((b) => b.props?.label), ["Manual ✓", "Advisor", "Auto", "Panel ▸"])
  await (buttons[2]?.props?.onPress as () => Promise<void>)()
  assert.equal(h.state.get("mode"), "auto")
  assert.equal(h.opened.length, 0, "a mode button does not open the pane")
  await (buttons[3]?.props?.onPress as () => Promise<void>)()
  assert.deepEqual(h.opened, [{ id: "reasoning-router", title: "Reasoning Router", closeOnEscape: true }])
  assert.equal(h.state.get("mode"), "auto", "the panel button changes no mode")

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

// Story 0025 Increment A: native pane, panel control, and session disposal.
function strings(node: unknown): string[] {
  if (typeof node === "string") return [node]
  if (Array.isArray(node)) return node.flatMap(strings)
  if (typeof node === "object" && node !== null) {
    const el = node as { props?: Record<string, unknown> | null; children?: unknown[] }
    return [...Object.values(el.props ?? {}).filter((v): v is string => typeof v === "string"), ...strings(el.children ?? [])]
  }
  return []
}

test("the pane opens from the band or the command, reports a waiting surface, and closes on session end", async () => {
  const h = harness()
  const tree = (await h.call("ui.render", { component: "AbovePrompt", props: { hasSurvey: false } })) as Element
  const panel = (tree.children as Element[]).at(-1)
  await (panel?.props?.onPress as () => Promise<void>)()
  assert.equal(h.opened.length, 1)
  h.openResult.isPlaced = false
  await (panel?.props?.onPress as () => Promise<void>)()
  assert.deepEqual(h.toasts, ["Reasoning Router panel is waiting for a Claude Desktop surface; it opens when one attaches."])
  const commanded = (await h.call("command.run", { command: "reasoning-router", args: "panel" })) as { text: string }
  assert.match(commanded.text, /waiting for a Claude Desktop surface/)
  assert.equal(h.state.get("mode"), undefined, "opening the pane changes no mode")
  await h.call("session.end", { reason: "other", sessionId: "s1", resume: false }, async (x) => x)
  assert.deepEqual(h.closed, ["reasoning-router"])
})

test("the pane shows the latest requested profile without any prompt text, and the check can fail", async () => {
  const h = harness()
  const MARKER = "PROMPT-MARKER-7731"
  await h.call("command.run", { command: "reasoning-router", args: "auto" })
  await h.submitQueued(`${COMPLEX} ${MARKER}`)
  await h.step(stepEvent())
  const pane = (await h.call("ui.render", { component: "Pane", requestId: "reasoning-router", props: {} })) as Element
  const shown = strings(pane)
  assert.ok(shown.some((line) => line.startsWith("Assessment: ")), "the pane shows the latest turn's assessment")
  assert.ok(shown.some((line) => line.startsWith("Requested: ")), "the pane labels the requested profile")
  assert.ok(shown.every((line) => !line.includes(MARKER)), "no prompt text reaches the pane")
  // Negative control: the same check must flag a prompt string that a pane might carry.
  assert.ok(strings({ children: [MARKER] }).some((line) => line.includes(MARKER)), "the check can detect the marker")
})

test("the requested profile is labelled as a request, and ADVISOR text is a recommendation", () => {
  const base = {
    eligibility: "ELIGIBLE" as const,
    level: "COMPLEX" as const,
    confidence: "HIGH" as const,
    recommendedModel: "claude-sonnet-5-5" as const,
    recommendedEffort: "high" as const,
    stepsSeen: 1,
    stepsOverridden: 1,
    modeAtStart: "auto" as const,
  }
  assert.equal(requestedProfileText({ ...base, decision: "PROFILE", requestedModel: "claude-sonnet-5-5", requestedEffort: "high" }), "requested Sonnet 5.5 / high")
  assert.equal(
    requestedProfileText({ ...base, decision: "EFFORT_ONLY", requestedEffort: "high", nativeModel: "claude-opus-5-5" }),
    "requested effort high on native Opus 5.5",
  )
  assert.equal(requestedProfileText({ ...base, modeAtStart: "advisor" }), "recommends Sonnet 5.5 / high (not applied)")
})

// Story 0026: the pane's section strip. Buttons write only `section`; rendering writes nothing.
function findButton(node: unknown, key: string): Element | undefined {
  if (typeof node !== "object" || node === null) return undefined
  const el = node as Element
  if (el.props?.key === key) return el
  for (const child of el.children ?? []) {
    const found = findButton(child, key)
    if (found !== undefined) return found
  }
  return undefined
}

const PANE_EVENT = { component: "Pane", requestId: "reasoning-router", props: {} }

test("Story 0026: section buttons write only the section, rendering writes nothing, and the section resets on session end", async () => {
  const h = harness()
  await h.call("command.run", { command: "reasoning-router", args: "auto" })
  h.writes.length = 0
  const pane = (await h.call("ui.render", PANE_EVENT)) as Element
  assert.deepEqual(h.writes, [], "rendering the pane writes no state")
  assert.ok(strings(pane).includes("Overview ✓"), "the Overview is selected by default")
  await (findButton(pane, "section-efficiency")?.props?.onPress as () => Promise<void>)()
  assert.deepEqual(h.writes, ["section"], "a section press writes the section key only")
  assert.equal(h.state.get("mode"), "auto", "a section press changes no mode")
  const after = (await h.call("ui.render", PANE_EVENT)) as Element
  assert.ok(strings(after).includes("Efficiency ✓"), "the selected section is marked")
  assert.ok(!strings(after).some((line) => line.startsWith("Assessment: ")), "the Overview body is not shown")
  await h.call("session.end", { reason: "other", sessionId: "s1", resume: false }, async (x) => x)
  assert.equal(h.state.get("section"), "overview", "session end resets the section")
})

test("Story 0026: a missing or unknown stored section reads as the Overview", async () => {
  const h = harness()
  h.state.set("section", "not-a-section")
  const pane = (await h.call("ui.render", PANE_EVENT)) as Element
  assert.ok(strings(pane).includes("Overview ✓"))
  assert.ok(strings(pane).includes("MANUAL preserves native settings; nothing is classified."), "the default mode is MANUAL")
})
