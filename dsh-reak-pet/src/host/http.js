/** Loopback-only management API for the fish overlay and handoff plugins. */
import { UserError } from './util.js'

const PREFIX = '/fat-fish'
const API = `${PREFIX}/api/`

function json(res, status, value) {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  res.end(JSON.stringify(value))
}

function sameOrigin(req, port) {
  const host = req.headers.host
  if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return false
  return req.headers['x-fatfish-request'] === '1'
    && (req.headers.origin === undefined || req.headers.origin === `http://${host}`)
}

async function readBody(req, maxBytes = 128 * 1024) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    const bytes = Buffer.from(chunk)
    size += bytes.length
    if (size > maxBytes) throw new RouteError(400, '请求体过大')
    chunks.push(bytes)
  }
  if (!chunks.length) return {}
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) }
  catch { throw new RouteError(400, '请求体不是合法 JSON') }
}

class RouteError extends Error {
  constructor(status, message) { super(message); this.status = status }
}

function failure(error) {
  if (error instanceof RouteError) return [error.status, { error: error.message }]
  if (error instanceof UserError) return [400, { error: error.message, code: error.code, values: error.values }]
  return [500, { error: error instanceof Error ? error.message : String(error) }]
}

function routes(host) {
  const ticket = (id) => {
    const value = host.store.tickets.get(id)
    if (!value) throw new RouteError(404, '工单不存在')
    return value
  }
  return {
    'GET state': () => host.engine.stateView(),
    'POST tickets': async ({ body }) => {
      const input = await body()
      const text = String(input.text ?? '').trim()
      if (!text) throw new RouteError(400, '任务内容不能为空')
      const source = input.source === 'handoff' ? 'handoff' : 'panel'
      const actor = {
        kind: source === 'handoff' ? 'bot' : 'human',
        id: String(input.actor ?? (source === 'handoff' ? 'bilibili-patrol' : 'fish-panel')),
      }
      // Stable fallback makes retries of the same request idempotent. Callers that
      // intentionally submit identical text again should provide a fresh idempotencyKey.
      const scope = String(input.scope ?? text).trim()
      const suppliedKey = typeof input.idempotencyKey === 'string' ? input.idempotencyKey.trim() : ''
      const external = suppliedKey || host.key(`${source}:${actor.id}:${scope}`)
      const result = host.receive({
        id: `trg-${host.key(`${source}:${external}`)}`,
        externalId: external,
        source,
        kind: 'request',
        scope: scope || external,
        text,
        actor,
      })
      return { ...result, ticket: result.ticketId ? host.engine.view(ticket(result.ticketId)) : undefined }
    },
    'GET tickets/:id': ({ params }) => {
      const value = ticket(params.id)
      return {
        ...host.engine.view(value),
        inputs: value.inputs.map((input) => ({ text: input.text, from: input.from, at: input.at, read: input.read })),
        assignments: value.assignments,
        thread: value.origin.thread,
      }
    },
    'POST tickets/:id/stop': async ({ params, body }) => {
      const input = await body()
      return host.engine.view(host.engine.stopTicket(params.id, input.reason ?? '面板停止'))
    },
    'POST tickets/:id/retry': ({ params }) => host.engine.view(host.engine.retryTicket(params.id)),
    'POST tickets/:id/status': ({ params }) => ({ requested: host.engine.requestStatus(params.id) }),
    'POST tickets/:id/answer': async ({ params, body }) => {
      const input = await body()
      return host.engine.view(host.engine.answer(params.id, input.text))
    },
    'POST tickets/:id/handback': async ({ params, body }) => {
      const input = await body()
      const triggerId = String(input.triggerId ?? '').trim()
      if (!triggerId) throw new RouteError(400, 'triggerId 不能为空')
      const ok = host.engine.handback(params.id, triggerId, input.reason ?? '面板交回')
      return { handedBack: ok }
    },
    'POST pause': async ({ body }) => {
      const input = await body()
      const current = host.store.policy()
      const next = host.store.savePolicy({ ...current, paused: Boolean(input.paused) })
      return { paused: next.paused }
    },
    'GET health': () => ({
      ready: host.configured(),
      effects: host.effects.pending('launch') || host.effects.pending('delivery'),
      workers: host.executor.activeCount(),
      maxWorkers: host.store.policy().maxWorkers,
    }),
  }
}

function match(table, method, parts) {
  for (const [route, handler] of Object.entries(table)) {
    const [verb, path] = route.split(' ')
    if (verb !== method) continue
    const pattern = path.split('/')
    if (pattern.length !== parts.length) continue
    const params = {}
    let ok = true
    for (let i = 0; i < pattern.length; i++) {
      if (pattern[i].startsWith(':')) params[pattern[i].slice(1)] = decodeURIComponent(parts[i])
      else if (pattern[i] !== parts[i]) { ok = false; break }
    }
    if (ok) return { handler, params }
  }
  return undefined
}

/** Register the management prefix. Requires the loopback web server, as in dsh-superagent. */
export function registerHttp(ctx, host) {
  if (ctx.webServer.host !== '127.0.0.1') {
    ctx.logger?.warn?.('fat-fish: management API needs a loopback web server; panel will stay offline')
    return () => {}
  }
  const table = routes(host)
  return ctx.webServer.register({ kind: 'prefix', path: PREFIX, handler: async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (!url.pathname.startsWith(API)) { res.writeHead(404); res.end(); return }
    if (!sameOrigin(req, ctx.webServer.port)) { json(res, 403, { error: '需要同源管理请求' }); return }
    try {
      await host.ready
      const route = match(table, req.method ?? 'GET', url.pathname.slice(API.length).split('/').filter(Boolean))
      if (!route) throw new RouteError(404, '未知操作')
      const query = Object.fromEntries(url.searchParams)
      json(res, 200, await route.handler({ params: route.params, query, body: (max) => readBody(req, max) }))
    } catch (error) { json(res, ...failure(error)) }
  } })
}
