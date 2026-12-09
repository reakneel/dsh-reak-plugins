/** Composition root and lifecycle of the fat-fish super agent host plugin. */
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { Store } from './store.js'
import { Effects } from './effects.js'
import { Engine } from './engine.js'
import { Sessions } from './sessions.js'
import { Executor } from './executor.js'
import { registerHttp } from './http.js'
import { key } from './util.js'

const defaultDir = () => join(process.env.DSH_HOME ?? join(homedir(), '.dsh'), 'state', 'fat-fish-superagent')

export class Runtime {
  constructor(ctx, config = {}) {
    this.ctx = ctx
    const configured = typeof config.stateDir === 'string' ? config.stateDir.trim() : ''
    this.stateDir = resolve(configured || defaultDir())
    this.configured = false
    this.stopping = undefined
    this.disposers = []
    this.controller = new AbortController()
    const report = (error) => ctx.logger?.warn?.('fat-fish: %s', String(error))
    this.store = new Store(join(this.stateDir, 'fat-fish.sqlite'))
    this.store.report = report
    this.effects = new Effects(this.store, report)
    this.masterId = `fatfish-orchestrator-${key(this.stateDir)}`
    this.engine = new Engine({ store: this.store, effects: this.effects, emit: (event) => this.emit(event) })
    this.sessions = new Sessions({
      ctx,
      store: this.store,
      engine: this.engine,
      effects: this.effects,
      masterId: this.masterId,
      lifetime: this.controller.signal,
    })
    this.executor = new Executor({
      ctx,
      store: this.store,
      engine: this.engine,
      effects: this.effects,
      sessions: this.sessions,
      stateDir: this.stateDir,
      report,
    })
    this.ready = this.initialize()
  }

  get lifetime() { return this.controller.signal }

  receive(input) { return this.engine.receive(input) }

  emit(event) {
    if (event.type === 'ticket.created') this.sessions.notify(event.ticketId, `新工单 ${event.ticketId} 已创建`)
    else if (event.type === 'ticket.ended' || (event.type === 'ticket.reported' && event.cancelWorker)) this.sessions.cancelTicket(event.ticketId)
    else if (event.type === 'ticket.answered') this.sessions.notify(event.ticketId, `工单 ${event.ticketId} 收到人工回复`)
    else if (event.type === 'ticket.handback') this.sessions.relay(`handback:${event.ticketId}:${event.triggerId}`,
      `工单 ${event.ticketId} 把触发 ${event.triggerId} 交回：${event.reason ?? ''}`)
  }

  async recoverAssignments() {
    // A process restart makes an in-flight tool outcome uncertain. Cancel any restored
    // Agent turn, wait for it to settle, then expose the assignment as retryable failure.
    for (const ticket of this.store.tickets.open()) {
      const active = ticket.assignments.filter((item) => item.state === 'starting' || item.state === 'running')
      if (!active.length) continue
      this.sessions.cancelTicket(ticket.id)
      await this.sessions.waitTicketIdle(ticket.id)
      for (const assignment of active) {
        this.engine.assignmentFailed(ticket.id, assignment.id, 'DSH 宿主重启，执行状态无法确认，请检查后重试')
      }
    }
  }

  async initialize() {
    const runtime = this
    const host = {
      store: this.store,
      engine: this.engine,
      effects: this.effects,
      executor: this.executor,
      sessions: this.sessions,
      configured: () => this.configured,
      receive: (input) => this.receive(input),
      key,
      get ready() { return runtime.ready ?? Promise.resolve() },
    }
    this.disposers.push(registerHttp(this.ctx, host))
    this.sessions.install()
    this.effects.handle('launch', ({ ticketId, assignmentId }) => this.executor.launch(ticketId, assignmentId), { limit: () => 4 })
    this.effects.handle('delivery', ({ ticketId }) => this.executor.deliver(ticketId), { limit: () => 4 })
    this.effects.handle('assessment', async ({ triggerId }) => {
      const trigger = this.store.triggers.get(triggerId)
      if (!trigger) return
      await this.sessions.prompt(this.masterId, `assess:${triggerId}`,
        `请研判候选触发 ${triggerId}：\n${trigger.text}\n用 fatfish_decide 给出 accept / stop / ignore。`, 'queue')
    }, { limit: () => 2 })
    const master = await this.sessions.ensure(this.masterId, this.stateDir, '肥鱼 super agent 主 Session', 'orchestrator')
    if (!master) throw new Error('DSH orchestrator Session could not be created; plugin initialization aborted')
    await this.recoverAssignments()
    this.effects.start()
    this.configured = true
    this.ctx.logger?.info?.('fat-fish super agent ready at %s', this.stateDir)
  }

  stop() {
    return this.stopping ??= (async () => {
      this.controller.abort()
      this.configured = false
      // Cancel active Agent turns before waiting for durable side effects to drain.
      await this.sessions.dispose()
      await this.effects.drain()
      for (const dispose of this.disposers.reverse()) {
        try { dispose() } catch { /* nothing to dispose */ }
      }
      this.store.close()
    })()
  }
}
