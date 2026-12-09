import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Runtime } from '../src/host/runtime.js'

function stubAgent(id) {
  const messages = []
  const restrictions = []
  return {
    id,
    messages,
    restrictions,
    cancelCalls: 0,
    cancel() { this.cancelCalls += 1 },
    whenIdle() { return Promise.resolve() },
    session: { id },
    followup(message) { messages.push(message) },
    steer(message) { messages.push(message) },
    inject(message) { messages.push(message) },
    ctx: {
      tools: {
        register() { return () => {} },
        restrict(filter) { restrictions.push(filter); return () => {} },
        schemas() { return ['bash', 'read', 'write', 'edit', 'skill', 'web_search', 'web_fetch'].map((name) => ({ name })) },
      },
      systemPrompt: { section() { return () => {} } },
    },
  }
}

/** Mock the real dsh API shape: agents.get/create, sessions.flush, sessionTitle.rename. */
function stubCtx() {
  const registry = new Map()
  const routes = []
  const presets = []
  const agents = {
    get: (id) => registry.get(String(id)),
    async create({ sessionId }) {
      const agent = stubAgent(String(sessionId))
      registry.set(agent.id, agent)
      return { agent, session: agent.session }
    },
  }
  return {
    agents,
    routes,
    registry,
    presets,
    logger: { info() {}, warn() {}, error() {} },
    webServer: {
      host: '127.0.0.1',
      port: 3082,
      register(route) { routes.push(route); return () => {} },
    },
    sessions: { async flush() { return true } },
    sessionTitle: { rename() {} },
    permissionPresets: { set(_session, preset) { presets.push(preset) } },
    effect() {},
    on() {},
  }
}

function requestVisitor(method, path, body) {
  const chunks = []
  let status = 200
  return {
    req: {
      method,
      url: path,
      headers: { host: '127.0.0.1:3082', 'x-fatfish-request': '1' },
      async *[Symbol.asyncIterator]() { if (body !== undefined) yield Buffer.from(JSON.stringify(body)) },
    },
    res: {
      writeHead(value) { status = value },
      end(text) { chunks.push(text) },
    },
    answer: () => ({ status, value: chunks.join('') ? JSON.parse(chunks.join('')) : undefined }),
  }
}

test('host runtime creates a mandated ticket through the management API', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fatfish-runtime-'))
  const ctx = stubCtx()
  const runtime = new Runtime(ctx, { stateDir: join(dir, 'state') })
  try {
    await runtime.ready
    const route = ctx.routes[0]
    assert.ok(route, 'management prefix registered')
    const visitor = requestVisitor('POST', '/fat-fish/api/tickets', { text: '写个小测试', source: 'panel' })
    await route.handler(visitor.req, visitor.res)
    const created = visitor.answer()
    assert.equal(created.status, 200)
    assert.ok(created.value.ticketId)
    assert.equal(created.value.ticket.status, 'open')
    await runtime.effects.idle('launch')
    const state = requestVisitor('GET', '/fat-fish/api/state')
    await route.handler(state.req, state.res)
    assert.equal(state.answer().value.tickets.length, 1)
    const worker = [...ctx.registry.values()].find((agent) => agent.id.startsWith('fatfish-worker-'))
    assert.ok(worker, 'a worker Session was created')
    assert.ok(worker.messages.length >= 1, 'the task was delivered to the worker')
    assert.deepEqual(worker.restrictions[0], { allow: ['bash', 'read', 'write', 'edit', 'skill', 'web_search', 'web_fetch'] })
    assert.ok(ctx.presets.every((preset) => preset === 'workspace-write'), 'all sessions use the confined workspace preset')
    const stop = requestVisitor('POST', `/fat-fish/api/tickets/${created.value.ticketId}/stop`, {})
    await route.handler(stop.req, stop.res)
    assert.equal(stop.answer().status, 200)
    assert.equal(worker.cancelCalls, 1, 'stopping a ticket cancels the active DSH turn')
  } finally {
    await runtime.stop()
    rmSync(dir, { recursive: true, force: true })
  }
})


test('handoff retries are idempotent and retain bot provenance', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fatfish-handoff-'))
  const ctx = stubCtx()
  const runtime = new Runtime(ctx, { stateDir: join(dir, 'state') })
  try {
    await runtime.ready
    const route = ctx.routes[0]
    const payload = { text: '巡检发现直播间异常', source: 'handoff' }
    const first = requestVisitor('POST', '/fat-fish/api/tickets', payload)
    const second = requestVisitor('POST', '/fat-fish/api/tickets', payload)
    await route.handler(first.req, first.res)
    await route.handler(second.req, second.res)
    const a = first.answer().value
    const b = second.answer().value
    assert.equal(a.duplicate, false)
    assert.equal(b.duplicate, true)
    assert.equal(a.ticketId, b.ticketId)
    assert.equal(runtime.store.tickets.get(a.ticketId).origin.actor.kind, 'bot')
  } finally {
    await runtime.stop()
    rmSync(dir, { recursive: true, force: true })
  }
})


test('host restart converts uncertain running assignments into retryable failures', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fatfish-recovery-'))
  const stateDir = join(dir, 'state')
  const firstCtx = stubCtx()
  const firstRuntime = new Runtime(firstCtx, { stateDir })
  let ticketId
  try {
    await firstRuntime.ready
    const visitor = requestVisitor('POST', '/fat-fish/api/tickets', { text: '重启恢复测试' })
    await firstCtx.routes[0].handler(visitor.req, visitor.res)
    ticketId = visitor.answer().value.ticketId
    await firstRuntime.effects.idle('launch')
    assert.equal(firstRuntime.store.tickets.get(ticketId).assignments[0].state, 'running')
  } finally {
    await firstRuntime.stop()
  }

  const secondCtx = stubCtx()
  const secondRuntime = new Runtime(secondCtx, { stateDir })
  try {
    await secondRuntime.ready
    let ticket = secondRuntime.store.tickets.get(ticketId)
    assert.equal(ticket.status, 'open')
    assert.equal(ticket.assignments[0].state, 'ended')
    assert.equal(ticket.latestReport.state, 'failed')
    secondRuntime.engine.retryTicket(ticketId)
    await secondRuntime.effects.idle('launch')
    ticket = secondRuntime.store.tickets.get(ticketId)
    assert.equal(ticket.assignments.length, 2)
    assert.equal(ticket.assignments[1].state, 'running')
  } finally {
    await secondRuntime.stop()
    rmSync(dir, { recursive: true, force: true })
  }
})


test('agent factory creation errors are surfaced instead of replaced by a generic startup error', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fatfish-agent-factory-'))
  const ctx = stubCtx()
  ctx.agents.create = async () => { throw new Error('No AgentFactory is registered') }
  const runtime = new Runtime(ctx, { stateDir: join(dir, 'state') })
  try {
    await assert.rejects(runtime.ready, /No AgentFactory is registered/)
  } finally {
    await runtime.stop()
    rmSync(dir, { recursive: true, force: true })
  }
})
