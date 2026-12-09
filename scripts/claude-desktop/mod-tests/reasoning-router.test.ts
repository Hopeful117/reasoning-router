// Engine-level tests for the Reasoning Router mod, run by `claude plugin test` against the built
// artifact (staged by scripts/claude-desktop/qualify.mjs). Hooks registered here stand for the engine
// beneath the mod; no model is called.
import { expect, test } from 'claude-code/testing'

const PRESENTATION = { layout: 'main', columns: 80 }
// Story 0021: a COMPLEX task whose high reasoning demand keeps a `high` target effort.
const COMPLEX = 'Implement offline sync for the payment module; decide how to resolve conflicting edits between devices.'
const TARGET = 'claude-opus-5-5'

type Sent = { model: unknown; effort: unknown; agentId?: unknown }

function engine(on: any) {
  const clock = { now: 1_000 }
  const sent: Sent[] = []
  const submit: { inner?: (e: any) => unknown } = {}
  // The model the engine reports as answering; by default the one each request named.
  const answer: { as?: string } = {}
  on('clock.now', () => ({ value: clock.now }))
  on('command.register', () => ({ value: { command: 'reasoning-router' } }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('command.run', () => ({ text: 'engine' }))
  on('prompt.submit', async (_: unknown, e: any) => (submit.inner ? submit.inner(e) : { text: e.text }))
  on('turn.start', (_: unknown, e: any) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('turn.step', async function* (_: unknown, e: any) {
    sent.push({ model: e.model, effort: e.effort, ...(e.agentId === undefined ? {} : { agentId: e.agentId }) })
    const usage = { model: answer.as ?? e.model, input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 1_000, cache_creation_input_tokens: 0 }
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage }
  })
  return { clock, sent, submit, answer }
}

async function command($: any, args: string) {
  return $.command.run({ command: 'reasoning-router', args, origin: { kind: 'sdk' }, presentation: PRESENTATION })
}

async function step($: any, turnId: string, extra: Record<string, unknown> = {}) {
  const stream = $.turn.step({ turnId, index: 0, model: TARGET, effort: 'medium', messageCount: 1, ...extra })
  for await (const _ of stream) {}
  await stream.result
}

async function start($: any) {
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
}

test('MANUAL is the default and leaves model and effort untouched', async ($, on) => {
  const e = engine(on)
  await start($)
  await $.prompt.submit({ text: COMPLEX, wait: false, origin: { kind: 'sdk' } })
  await $.turn.start({ text: COMPLEX, turnId: 't1' })
  await step($, 't1')
  expect(e.sent).toEqual([{ model: TARGET, effort: 'medium' }])
})

test('AUTO: a prompt queued before turn.start (the Desktop order) gets the mapped effort on every step', async ($, on) => {
  const e = engine(on)
  await start($)
  await command($, 'auto')
  await $.prompt.submit({ text: COMPLEX, wait: false, origin: { kind: 'sdk' } })
  e.clock.now += 50
  await $.turn.start({ text: COMPLEX, turnId: 't1' })
  await step($, 't1')
  await step($, 't1', { index: 1 })
  await step($, 't1', { agentId: 'sub-1' })
  expect(e.sent).toEqual([
    { model: TARGET, effort: 'high' },
    { model: TARGET, effort: 'high' },
    { model: TARGET, effort: 'medium', agentId: 'sub-1' },
  ])
  const status = await command($, 'status')
  expect(status.text).toContain('correlated queued')
})

test('AUTO: a turn that starts while prompt.submit is pending correlates in-flight', async ($, on) => {
  const e = engine(on)
  await start($)
  await command($, 'auto')
  e.submit.inner = async (event: any) => {
    await $.turn.start({ text: event.text, turnId: 't1' })
    return { text: event.text }
  }
  await $.prompt.submit({ text: COMPLEX, wait: false, origin: { kind: 'sdk' } })
  await step($, 't1')
  expect(e.sent).toEqual([{ model: TARGET, effort: 'high' }])
  expect((await command($, 'status')).text).toContain('correlated in-flight')
})

test('AUTO: a prompt dropped beneath the mod, an unqualified origin, or an expired admission is preserved', async ($, on) => {
  const e = engine(on)
  await start($)
  await command($, 'auto')
  e.submit.inner = () => ({ drop: 'blocked by policy' })
  await $.prompt.submit({ text: COMPLEX, wait: false, origin: { kind: 'sdk' } })
  e.submit.inner = undefined
  await $.turn.start({ text: COMPLEX, turnId: 't1' })
  await step($, 't1')

  await $.prompt.submit({ text: COMPLEX, wait: false, origin: { kind: 'task-notification' } })
  await $.turn.start({ text: COMPLEX, turnId: 't2' })
  await step($, 't2')

  await $.prompt.submit({ text: COMPLEX, wait: false, origin: { kind: 'sdk' } })
  e.clock.now += 60_001
  await $.turn.start({ text: COMPLEX, turnId: 't3' })
  await step($, 't3')
  expect(e.sent.map((s) => s.effort)).toEqual(['medium', 'medium', 'medium'])
})

test('ADVISOR recommends after submission and never changes effort', async ($, on) => {
  const e = engine(on)
  await start($)
  await command($, 'advisor')
  await $.prompt.submit({ text: COMPLEX, wait: false, origin: { kind: 'sdk' } })
  await $.turn.start({ text: COMPLEX, turnId: 't1' })
  await step($, 't1')
  expect(e.sent).toEqual([{ model: TARGET, effort: 'medium' }])
  expect((await command($, 'status')).text).toContain('recommends Sonnet 5.5 / high (not applied)')
})

// Story 0014: model and effort routing for owner-enabled targets (userConfig).
const HAIKU = 'claude-haiku-5-5'
const ENABLED = { options: { enableHaiku55: true, enableSonnet55: true, enableOpus55: true, modelSwitchContextLimit: 100000 } }

/** One main-loop step outside any tracked turn, so the context estimate is known. */
async function warm($: any) {
  await step($, 'warm-up')
}

async function routedTurn($: any, e: any, text: string, turnId: string) {
  await $.prompt.submit({ text, wait: false, origin: { kind: 'sdk' } })
  e.clock.now += 50
  await $.turn.start({ text, turnId })
}

test('AUTO with Haiku enabled: model and effort together on every main-loop step, subagents untouched', ENABLED, async ($, on) => {
  const e = engine(on)
  await start($)
  await warm($)
  await command($, 'auto')
  await routedTurn($, e, 'hi', 't1')
  await step($, 't1')
  await step($, 't1', { index: 1 })
  await step($, 't1', { agentId: 'sub-1' })
  expect(e.sent.slice(1)).toEqual([
    { model: HAIKU, effort: 'low' },
    { model: HAIKU, effort: 'low' },
    { model: TARGET, effort: 'medium', agentId: 'sub-1' },
  ])
})

test('AUTO without enabled targets stays effort-only on native Opus 5.5 (0.1.3 behavior)', async ($, on) => {
  const e = engine(on)
  await start($)
  await warm($)
  await command($, 'auto')
  await routedTurn($, e, 'hi', 't1')
  await step($, 't1')
  expect(e.sent.slice(1)).toEqual([{ model: TARGET, effort: 'low' }])
})

test('a different answering model stops routing; a mode change mid-turn keeps the pinned profile', ENABLED, async ($, on) => {
  const e = engine(on)
  await start($)
  await warm($)
  await command($, 'auto')
  await routedTurn($, e, 'hi', 't1')
  await step($, 't1')
  await command($, 'manual')
  await step($, 't1', { index: 1 })
  e.answer.as = 'claude-sonnet-5-5'
  await step($, 't1', { index: 2 })
  await step($, 't1', { index: 3 })
  expect(e.sent.slice(1).map((s) => s.model)).toEqual([HAIKU, HAIKU, HAIKU, TARGET])
  await $.turn.complete({ turnId: 't1', reason: 'answer', answer: '', durationMs: 1, isAborted: false })
  const status = (await command($, 'status')).text
  expect(status).toContain('stopped: answering model differed')
  expect(status).toContain('unavailable targets Haiku 5.5')
})

test('a routed turn that ends in error latches the target; the next turn is effort-only', ENABLED, async ($, on) => {
  const e = engine(on)
  await start($)
  await warm($)
  await command($, 'auto')
  await routedTurn($, e, 'hi', 't1')
  await step($, 't1')
  await $.turn.complete({ turnId: 't1', reason: 'error', answer: '', durationMs: 1, isAborted: false })
  await routedTurn($, e, 'hi', 't2')
  await step($, 't2')
  expect(e.sent.slice(1)).toEqual([{ model: HAIKU, effort: 'low' }, { model: TARGET, effort: 'low' }])
  await $.turn.complete({ turnId: 't2', reason: 'answer', answer: '', durationMs: 1, isAborted: false })
  expect((await command($, 'status')).text).toContain('unavailable targets Haiku 5.5')
})

test('commands are display-only answers', async ($, on) => {
  engine(on)
  await start($)
  const auto = await command($, 'auto')
  expect(auto.isTextDisplayOnly).toBe(true)
  expect(auto.text).toContain('AUTO')
  const usage = await command($, 'AUTO')
  expect(usage.text).toContain('Usage')
})

// Story 0017: the engine's transcript stands beneath `$.session.messages()`.
test('AUTO: an approval follow-up is assessed from the prior task in the transcript', async ($, on) => {
  const e = engine(on)
  const transcript: Array<{ role: string; text: string; toolUses: unknown[] }> = []
  const reads: unknown[] = []
  on('session.messages', (_: unknown, args: unknown) => {
    reads.push(args)
    return { value: transcript.slice(-6) }
  })
  await start($)
  await command($, 'auto')
  transcript.push({ role: 'user', text: COMPLEX, toolUses: [] })
  await $.prompt.submit({ text: COMPLEX, wait: false, origin: { kind: 'sdk' } })
  await $.turn.start({ text: COMPLEX, turnId: 't1' })
  await step($, 't1')
  transcript.push({ role: 'assistant', text: 'Shall I start?', toolUses: [] }, { role: 'user', text: 'go ahead', toolUses: [] })
  await $.prompt.submit({ text: 'go ahead', wait: false, origin: { kind: 'sdk' } })
  await $.turn.start({ text: 'go ahead', turnId: 't2' })
  await step($, 't2')
  expect(e.sent).toEqual([{ model: TARGET, effort: 'high' }, { model: TARGET, effort: 'high' }])
  expect(reads.length).toBe(2)
  const status = await command($, 'status')
  expect(status.text).toContain('conversation context: provided')
})

test('MANUAL never reads the transcript; a compaction makes the follow-up preserve', async ($, on) => {
  const e = engine(on)
  let reads = 0
  on('session.messages', () => {
    reads += 1
    return { value: [{ role: 'user', text: COMPLEX, toolUses: [] }, { role: 'user', text: 'go ahead', toolUses: [] }] }
  })
  const summaryRow = { role: 'user', text: 'Summary of the earlier conversation.', toolUses: [] }
  on('session.compact', () => ({ messages: [summaryRow] }))
  await start($)
  await $.prompt.submit({ text: COMPLEX, wait: false, origin: { kind: 'sdk' } })
  await $.turn.start({ text: COMPLEX, turnId: 't1' })
  await step($, 't1')
  expect(reads).toBe(0)
  await command($, 'auto')
  await $.session.compact({ trigger: 'manual', messages: [{ role: 'user', text: COMPLEX, toolUses: [] }] })
  await $.prompt.submit({ text: 'go ahead', wait: false, origin: { kind: 'sdk' } })
  await $.turn.start({ text: 'go ahead', turnId: 't2' })
  await step($, 't2')
  expect(e.sent).toEqual([{ model: TARGET, effort: 'medium' }, { model: TARGET, effort: 'medium' }])
  const status = await command($, 'status')
  expect(status.text).toContain('conversation context: partial')
})
