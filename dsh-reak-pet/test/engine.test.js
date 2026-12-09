import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Store } from '../src/host/store.js'
import { Effects } from '../src/host/effects.js'
import { Engine, stageOf } from '../src/host/engine.js'
import { key, triggerId } from '../src/host/util.js'

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'fatfish-test-'))
  const store = new Store(join(dir, 'test.sqlite'))
  const effects = new Effects(store)
  const events = []
  const engine = new Engine({ store, effects, emit: (event) => events.push(event) })
  return { dir, store, effects, engine, events }
}

const request = (text = '修一下登录页的按钮') => ({
  id: triggerId('panel', key(text)),
  source: 'panel',
  kind: 'request',
  scope: key(text),
  text,
  actor: { kind: 'human', id: 'tester' },
})

test('explicit request becomes a mandated ticket once', () => {
  const f = fixture()
  try {
    const first = f.engine.receive(request())
    const second = f.engine.receive(request())
    assert.equal(first.duplicate, false)
    assert.equal(second.duplicate, true)
    assert.equal(first.ticketId, second.ticketId)
    const ticket = f.store.tickets.get(first.ticketId)
    assert.equal(ticket.status, 'open')
    assert.equal(ticket.mandate.strength, 'explicit')
    assert.equal(ticket.mandate.scope, '修一下登录页的按钮')
    assert.equal(stageOf(ticket), 'working/queued')
    assert.equal(f.effects.pending('launch', first.ticketId), true)
    assert.equal(f.store.decisions.getByTrigger(request().id).kind, 'accept')
  } finally {
    f.store.close(); rmSync(f.dir, { recursive: true, force: true })
  }
})

test('follow-up reaches the ticket without a new evaluation', () => {
  const f = fixture()
  try {
    const first = f.engine.receive(request())
    const follow = f.engine.receive({
      id: triggerId('panel', key('顺便加上测试')),
      source: 'panel', kind: 'request', scope: key('顺便加上测试'), text: '顺便加上测试',
      actor: { kind: 'human', id: 'tester' },
    })
    assert.ok(follow.ticketId, 'a request on a fresh thread opens its own ticket')
    const ticket = f.store.tickets.get(first.ticketId)
    assert.equal(ticket.inputs.length, 1)
    f.engine.answer(ticket.id, '请继续')
    assert.equal(f.store.tickets.get(ticket.id).inputs.length, 2)
    assert.equal(stageOf(f.store.tickets.get(ticket.id)), 'working/queued')
  } finally {
    f.store.close(); rmSync(f.dir, { recursive: true, force: true })
  }
})

test('report with a question waits for a person, ready ends the ticket', () => {
  const f = fixture()
  try {
    const { ticketId } = f.engine.receive(request())
    f.engine.assignmentStarted(ticketId, f.store.tickets.get(ticketId).assignments[0].id)
    f.engine.report(ticketId, { state: 'progress', summary: '做到一半', question: '用哪个方案？' })
    assert.equal(stageOf(f.store.tickets.get(ticketId)), 'person/answer')
    f.engine.answer(ticketId, '用方案 A')
    const resumed = f.store.tickets.get(ticketId)
    assert.equal(resumed.assignments[0].state, 'ended')
    assert.equal(resumed.assignments[1].state, 'pending')
    assert.equal(stageOf(resumed), 'working/queued')
    f.engine.assignmentStarted(ticketId, resumed.assignments[1].id)
    f.engine.report(ticketId, { state: 'ready', summary: '已完成' })
    assert.equal(f.store.tickets.get(ticketId).status, 'ended')
    assert.equal(stageOf(f.store.tickets.get(ticketId)), 'ended')
    assert.ok(f.events.some((event) => event.type === 'ticket.reported'))
  } finally {
    f.store.close(); rmSync(f.dir, { recursive: true, force: true })
  }
})

test('paused policy ignores new explicit requests', () => {
  const f = fixture()
  try {
    f.store.savePolicy({ ...f.store.policy(), acceptMode: 'off' })
    const result = f.engine.receive(request())
    assert.equal(result.ticketId, undefined)
    assert.equal(f.store.decisions.getByTrigger(request().id).kind, 'ignore')
  } finally {
    f.store.close(); rmSync(f.dir, { recursive: true, force: true })
  }
})


test('observe mode records explicit requests for assessment without launching', () => {
  const f = fixture()
  try {
    f.store.savePolicy({ ...f.store.policy(), acceptMode: 'observe' })
    const result = f.engine.receive(request('先观察这个请求'))
    assert.equal(result.ticketId, undefined)
    assert.equal(result.assessing, true)
    assert.equal(f.effects.pending('assessment', result.triggerId), true)
    assert.equal(f.effects.pending('launch', result.triggerId), false)
  } finally {
    f.store.close(); rmSync(f.dir, { recursive: true, force: true })
  }
})

test('worker reservations enforce maxWorkers atomically', () => {
  const f = fixture()
  try {
    f.store.savePolicy({ ...f.store.policy(), maxWorkers: 1 })
    const first = f.engine.receive(request('任务一'))
    const second = f.engine.receive(request('任务二'))
    const firstAssignment = f.store.tickets.get(first.ticketId).assignments[0]
    const secondAssignment = f.store.tickets.get(second.ticketId).assignments[0]
    assert.equal(f.engine.reserveAssignment(first.ticketId, firstAssignment.id), true)
    assert.equal(f.engine.reserveAssignment(second.ticketId, secondAssignment.id), false)
    assert.equal(f.store.tickets.get(first.ticketId).assignments[0].state, 'starting')
    assert.equal(f.store.tickets.get(second.ticketId).assignments[0].state, 'pending')
  } finally {
    f.store.close(); rmSync(f.dir, { recursive: true, force: true })
  }
})

test('failed and blocked reports release the assignment and permit retry', () => {
  const f = fixture()
  try {
    const { ticketId } = f.engine.receive(request('处理一个受阻任务'))
    const first = f.store.tickets.get(ticketId).assignments[0]
    assert.equal(f.engine.reserveAssignment(ticketId, first.id), true)
    assert.equal(f.engine.assignmentStarted(ticketId, first.id), true)
    f.engine.report(ticketId, { state: 'blocked', summary: '需要人工授权' })
    let ticket = f.store.tickets.get(ticketId)
    assert.equal(ticket.status, 'open')
    assert.equal(ticket.assignments[0].state, 'ended')
    assert.equal(stageOf(ticket), 'person/blocked')
    f.engine.retryTicket(ticketId)
    ticket = f.store.tickets.get(ticketId)
    assert.equal(ticket.assignments.length, 2)
    assert.equal(ticket.assignments[1].state, 'pending')
    assert.equal(ticket.latestReport, null)
  } finally {
    f.store.close(); rmSync(f.dir, { recursive: true, force: true })
  }
})

test('effects run after start and retry with backoff', async () => {
  const f = fixture()
  const done = []
  try {
    f.effects.handle('launch', async (payload) => { done.push(payload.ticketId) })
    f.effects.enqueue('launch', 'a', { ticketId: 'a' })
    assert.equal(done.length, 0)
    f.effects.start()
    await f.effects.idle('launch')
    assert.deepEqual(done, ['a'])
    assert.equal(f.effects.pending('launch', 'a'), false)
  } finally {
    await f.effects.drain()
    f.store.close(); rmSync(f.dir, { recursive: true, force: true })
  }
})
