// Engine-level tests for the Reasoning Router mod, run by `claude plugin test` against the built
// artifact (staged by scripts/claude-desktop/qualify.mjs). Hooks registered here stand for the engine
// beneath the mod; no model is called.
import { expect, test } from 'claude-code/testing'

const PRESENTATION = { layout: 'main', columns: 80 }
const COMPLEX = 'Refactor the payment module across services, add migrations and tests, and handle rollback safely.'
const TARGET = 'claude-opus-5-5'

type Sent = { model: unknown; effort: unknown; agentId?: unknown }

function engine(on: any) {
  const clock = { now: 1_000 }
  const sent: Sent[] = []
  const submit: { inner?: (e: any) => unknown } = {}
  on('clock.now', () => ({ value: clock.now }))
  on('command.register', () => ({ value: { command: 'reasoning-router' } }))
  on('session.start', (_: unknown, e: any) => ({ cwd: e.cwd }))
  on('command.run', () => ({ text: 'engine' }))
  on('prompt.submit', async (_: unknown, e: any) => (submit.inner ? submit.inner(e) : { text: e.text }))
  on('turn.start', (_: unknown, e: any) => ({ turnId: e.turnId }))
  on('turn.complete', () => ({ text: '' }))
  on('turn.step', async function* (_: unknown, e: any) {
    sent.push({ model: e.model, effort: e.effort, ...(e.agentId === undefined ? {} : { agentId: e.agentId }) })
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [], stopReason: 'end_turn', usage: null }
  })
  return { clock, sent, submit }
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
  expect((await command($, 'status')).text).toContain('recommended effort high (not applied)')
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
