/** Lifecycle, prompts, tools and idempotent delivery for the orchestrator and per-ticket workers. */
import { key } from './util.js'

/** DSH messages are branded strings at runtime; clone and freeze locally to stay dependency-free. */
const messageId = (requestId) => `fatfish:${key(requestId)}`
function deepFreeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value)
    for (const child of Object.values(value)) deepFreeze(child)
  }
  return value
}
const freezeMessage = (message) => deepFreeze(structuredClone(message))

const object = (properties, required = []) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
})
const str = (description, maxLength) => ({ type: 'string', description, ...(maxLength ? { maxLength } : {}) })

/**
 * Built-in runtime skill: the dsh `skill` tool is already global, but without a
 * project skill root it has an empty catalog. Registering this gives every
 * worker a concrete playbook via the standard `skill` tool — no duplicate tool.
 */
const WORKER_PLAYBOOK = {
  name: 'fatfish-worker-playbook',
  description: 'How a fat-fish ticket worker executes its mandate: read context, use dsh tools, search the web when facts are needed, and report a clean outcome.',
  whenToUse: 'Load at the start of every fat-fish worker session, before doing any work on the ticket.',
  content: `# Fat-fish worker playbook

You are executing one fat-fish ticket. Follow this loop:

1. **Read the mandate.** Call \`fatfish_ticket_context\` first. The mandate scope is your hard boundary: stay inside it.
2. **Do the work.** Use the full set of dsh tools already available to you — filesystem, shell, code, and skills. Load any other skill via the \`skill\` tool when the task clearly matches one.
3. **Need current facts?** Use \`web_search\` (1–N queries) then \`web_fetch\` to read a specific source. Cite URLs in your answer.
4. **Need a person's decision?** Call \`fatfish_ask\` with exactly one concrete question and stop. Do not guess on their behalf.
5. **Finish cleanly.** Call \`fatfish_report\` exactly once with state \`ready\`, \`blocked\`, \`failed\`, or \`progress\`, and a plain-language summary.

Rules: never modify the host/config files, never start other sessions, never mark \`ready\` while work is still pending. Report \`blocked\` when you need something outside your mandate.`,
}

function mainTools(engine) {
  return [
    {
      name: 'fatfish_decide',
      description: 'Decide a candidate Trigger: accept it into a Ticket, attach it to one, stop work, or ignore it.',
      schema: object({
        trigger_id: str('The candidate trigger id.'),
        kind: { type: 'string', enum: ['accept', 'stop', 'ignore'] },
        reason: str('One short sentence explaining the decision.', 300),
        ticket_id: str('Required only when kind is stop.'),
      }, ['trigger_id', 'kind', 'reason']),
      execute: async (args) => engine.decide(args.trigger_id, args),
    },
    {
      name: 'fatfish_ticket_attach',
      description: 'Attach a follow-up Trigger to an existing Ticket instead of opening new work.',
      schema: object({
        ticket_id: str('Target ticket id.'),
        trigger_id: str('Trigger id to attach.'),
        note: str('Optional routing note for its worker.', 1000),
      }, ['ticket_id', 'trigger_id']),
      execute: async (args) => engine.view(engine.attach(args.ticket_id, args.trigger_id, args.note)),
    },
    {
      name: 'fatfish_ticket_stop',
      description: 'Stop a Ticket on a person’s request. This withdraws its Mandate.',
      schema: object({ ticket_id: str('Ticket id.'), reason: str('Why it is stopped.', 300) }, ['ticket_id']),
      execute: async (args) => engine.view(engine.stopTicket(args.ticket_id, args.reason)),
    },
    {
      name: 'fatfish_ticket_status',
      description: 'Read the current workbench: stages, unread answers and reports.',
      schema: object({ ticket_id: str('Optional ticket id for a single view.') }),
      execute: async (args) => {
        const state = engine.stateView()
        if (!args.ticket_id) return state
        const ticket = engine.store.tickets.get(args.ticket_id)
        return ticket ? engine.view(ticket) : { error: 'ticket not found' }
      },
    },
  ]
}

function workerTools(engine, ticketId, assertActive = () => {}) {
  const ticket = () => engine.store.tickets.get(ticketId)
  return [
    {
      name: 'fatfish_report',
      description: 'Report the outcome of this ticket. Call it once when the work reaches a stopping point.',
      schema: object({
        state: { type: 'string', enum: ['progress', 'waiting', 'ready', 'blocked', 'failed', 'dropped'] },
        summary: str('What was done and what remains, in plain language.', 4000),
        question: str('One concrete question for a person, only when their decision is needed.', 2000),
      }, ['state', 'summary']),
      execute: async (args) => {
        assertActive()
        const current = ticket()
        if (!current) throw new Error('Ticket ended')
        engine.inputsRead(ticketId, current.inputs.filter((input) => !input.read).map((input) => input.id))
        if (args.state === 'ready' || args.state === 'failed' || args.state === 'blocked') {
          const assignment = current.assignments.find((item) => item.state === 'running')
          if (assignment) engine.turnEnded(ticketId, assignment.id)
        }
        return engine.view(engine.report(ticketId, args))
      },
    },
    {
      name: 'fatfish_ask',
      description: 'Ask one concrete question and pause this ticket until a person answers.',
      schema: object({ question: str('The single question to ask.', 2000) }, ['question']),
      execute: async (args) => { assertActive(); return engine.view(engine.report(ticketId, { state: 'progress', summary: '等你回复', question: args.question })) },
    },
    {
      name: 'fatfish_ticket_context',
      description: 'Read this ticket’s mandate, origin and undelivered context.',
      schema: object({}),
      execute: async () => {
        assertActive()
        const current = ticket()
        if (!current) throw new Error('Ticket ended')
        return {
          id: current.id,
          title: current.title,
          mandate: current.mandate,
          inputs: current.inputs.map((input) => ({ text: input.text, from: input.from, at: input.at })),
          latestReport: current.latestReport,
        }
      },
    },
  ]
}

export class Sessions {
  constructor({ ctx, store, engine, effects, masterId, lifetime }) {
    this.ctx = ctx
    this.store = store
    this.engine = engine
    this.effects = effects
    this.masterId = masterId
    this.lifetime = lifetime
    this.bindings = new Map()
    this.workerControllers = new Map()
  }

  install() {
    // register() binds its disposer to the ctx lifecycle internally; no manual cleanup needed.
    try { this.ctx.skills?.register?.(WORKER_PLAYBOOK) } catch (error) { this.ctx.logger?.warn?.('fat-fish: skill register failed: %s', String(error)) }
    this.ctx.on('agent/created', ({ agent }) => {
      void this.decorate(agent).catch((error) => this.ctx.logger?.warn?.('fat-fish: agent decoration failed: %s', String(error)))
    })
    this.ctx.on('agent/disposed', ({ agent }) => { this.release(agent) })
    this.effects.handle('relay', ({ text }, requestId) => this.prompt(this.masterId, requestId, text, 'queue'), { ordered: true })
    this.effects.handle('notice', ({ summary }, name) => this.inject(this.masterId, name, summary), { ordered: true, quiet: true })
  }

  /**
   * Resolve or create a live agent. In real dsh an agent and its session share one id:
   * `ctx.agents.get(id)` is the lookup and `ctx.agents.create({ sessionId, meta })` builds
   * both the event-sourced session and the agent. No sessionController/workspaceRegistry exist.
   */
  async ensure(id, cwd, title, role) {
    const ctx = this.ctx
    if (!ctx.agents?.get || !ctx.agents?.create) {
      throw new Error('DSH agents registry is unavailable; check the dsh-agent and dsh-agent-loop profile rows')
    }
    let agent = ctx.agents.get(id)
    if (!agent) {
      try {
        const handle = await ctx.agents.create({ sessionId: id, meta: { cwd } })
        agent = handle?.agent ?? handle
        if (!agent) throw new Error('ctx.agents.create() returned an empty AgentHandle')
      } catch (error) {
        const detail = error instanceof Error ? error.message : String(error)
        ctx.logger?.error?.('fat-fish: create agent %s failed: %s', id, detail)
        throw new Error(`Fat Fish could not create DSH Agent "${id}": ${detail}`, { cause: error })
      }
    }
    if (!agent?.ctx || !agent?.session) {
      throw new Error(`DSH Agent "${id}" is missing its scoped context or Session; verify the installed dsh-agent-loop version`)
    }
    if (typeof agent.cancel !== 'function' || typeof agent.whenIdle !== 'function') {
      throw new Error('DSH Agent.cancel() and Agent.whenIdle() are required for safe Fat Fish worker shutdown')
    }
    // Pin every session to the confined workspace preset; never inherit an elevated
    // danger-full-access session by accident.
    if (typeof ctx.permissionPresets?.set !== 'function') {
      throw new Error('DSH permission-presets service is required for safe Fat Fish sessions')
    }
    ctx.permissionPresets.set(agent.session, 'workspace-write')
    try { ctx.sessionTitle?.rename?.(agent.session, title) } catch { /* optional */ }
    await this.decorate(agent)
    return agent
  }

  async decorate(agent) {
    if (this.bindings.has(agent)) return
    const master = agent.id === this.masterId
    const ticketId = master ? undefined : String(agent.id).startsWith('fatfish-worker-')
      ? String(agent.id).slice('fatfish-worker-'.length) : undefined
    if (!master && !ticketId) return
    const ticket = ticketId ? this.store.tickets.get(ticketId) : undefined
    if (!master && !ticket) return
    if (typeof this.ctx.permissionPresets?.set !== 'function') throw new Error('DSH permission-presets service is required')
    this.ctx.permissionPresets.set(agent.session, 'workspace-write')
    const disposers = []
    // Restrict inherited/global tools before registering Fat Fish's own scoped tools.
    // Scoped registrations remain available; inherited capabilities are explicitly allowlisted.
    const inherited = agent.ctx.tools.schemas?.()
    if (!Array.isArray(inherited)) throw new Error('DSH scoped tools.schemas() is required to isolate Fat Fish agents')
    const inheritedNames = inherited.map((item) => item?.name).filter((name) => typeof name === 'string')
    if (master) {
      if (!inheritedNames.includes('skill')) throw new Error('Fat Fish orchestrator requires the inherited skill tool')
      disposers.push(agent.ctx.tools.restrict({ allow: ['skill'] }))
    } else {
      const allow = ['bash', 'read', 'write', 'edit', 'skill', 'web_search', 'web_fetch']
        .filter((name) => inheritedNames.includes(name))
      if (!allow.includes('bash')) throw new Error('Fat Fish worker requires the inherited bash tool; refusing an unrestricted Session')
      disposers.push(agent.ctx.tools.restrict({ allow }))
    }
    if (!master && !this.workerControllers.has(ticket.id)) this.workerControllers.set(ticket.id, new AbortController())
    const assertActive = () => {
      this.workerControllers.get(ticketId)?.signal.throwIfAborted()
      const current = ticketId ? this.store.tickets.get(ticketId) : undefined
      if (ticketId && (!current || current.status !== 'open' || !current.assignments.some((item) => item.state === 'starting' || item.state === 'running'))) {
        throw new Error('Ticket mandate or active assignment has been withdrawn')
      }
    }
    this.bindings.set(agent, disposers)
    try {
      disposers.push(agent.ctx.systemPrompt.section({
      name: 'fatfish-superagent',
      order: 9999,
      interpolate: false,
      text: () => master
        ? '# 肥鱼 super agent 主 Session\n你是路由与研判者。用 fatfish_* 工具接收候选、决定接单、把追问挂到工单或停止工单。不要替执行器干活；工作由每个工单的执行 Session 完成。回复简短，只在需要人工决定或结果可用时说话。'
        : `# 肥鱼 super agent 执行器\n工单 ${ticket.id}：${ticket.title}\n授权范围：${ticket.mandate.scope}\n策略版本：${ticket.mandate.policyVersion}\n开始工作前先用 skill 工具加载 fatfish-worker-playbook，它定义了完整的执行流程与工具用法。需要最新事实就用 web_search / web_fetch，并在结论里给出来源链接。你只在这个工单范围内工作。完成后调用 fatfish_report 报告 ready；需要人决定时调用 fatfish_ask；做不到时报告 blocked 或 failed。不要修改配置或启动其他 Session。`,
    }))
      const tools = master ? mainTools(this.engine) : workerTools(this.engine, ticket.id, assertActive)
      for (const tool of tools) {
        disposers.push(agent.ctx.tools.register({
          name: tool.name,
          description: tool.description,
          parameters: tool.schema,
          output: { schema: { type: 'object', additionalProperties: true }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
          execute: (args, execution) => tool.execute(args, execution?.signal),
        }))
      }
    } catch (error) {
      this.release(agent)
      throw error
    }
  }

  holds(sessionId, requestId) {
    const name = `fatfish.delivered.${sessionId}`
    return (this.store.get(name) ?? []).includes(key(requestId))
  }

  mark(sessionId, requestId) {
    const name = `fatfish.delivered.${sessionId}`
    const seen = this.store.get(name) ?? []
    const id = key(requestId)
    if (!seen.includes(id)) this.store.set(name, [...seen, id])
  }

  async prompt(sessionId, requestId, text, mode = 'queue') {
    this.lifetime?.throwIfAborted?.()
    const agent = this.ctx.agents?.get?.(sessionId)
    if (!agent) throw new Error('Delivery target is not live')
    if (this.ctx.agents.get(agent.id) !== agent) throw new Error('Delivery target was disposed')
    if (this.holds(sessionId, requestId)) return
    const id = messageId(requestId)
    const source = typeof mode === 'object'
      ? { kind: 'fatfish', form: 'notice', summary: mode.inject }
      : { kind: 'fatfish', form: 'relay' }
    const message = freezeMessage({ id, role: 'user', content: [{ type: 'text', text }], source })
    if (typeof mode === 'object') agent.inject(message)
    else if (mode === 'steer') agent.steer(message)
    else agent.followup(message)
    this.mark(sessionId, requestId)
    try { await this.ctx.sessions?.flush?.(agent.session) } catch { /* optional */ }
  }

  /** Notice injection: the summary IS the message text. */
  async inject(sessionId, requestId, summary) {
    await this.prompt(sessionId, requestId, summary, { inject: summary })
  }

  relay(requestId, text) { this.effects.enqueue('relay', requestId, { text }) }

  notify(name, summary) { this.effects.enqueue('notice', name, { summary }) }

  prepareTicket(ticketId) {
    const current = this.workerControllers.get(ticketId)
    if (!current || current.signal.aborted) this.workerControllers.set(ticketId, new AbortController())
  }

  async waitTicketIdle(ticketId) {
    const agent = this.ctx.agents?.get?.(`fatfish-worker-${ticketId}`)
    if (!agent) return
    if (typeof agent.whenIdle !== 'function') throw new Error('DSH Agent.whenIdle() is required to recover an interrupted worker safely')
    await agent.whenIdle()
  }

  cancelTicket(ticketId) {
    const controller = this.workerControllers.get(ticketId)
    const shouldCancel = !controller || !controller.signal.aborted
    if (controller && shouldCancel) controller.abort(new Error('Ticket stopped; mandate withdrawn'))
    const agent = this.ctx.agents?.get?.(`fatfish-worker-${ticketId}`)
    // DSH's public Agent.cancel() aborts the active turn and clears queued work.
    if (shouldCancel) {
      try { agent?.cancel?.({ kind: 'parent' }) } catch (error) {
        this.ctx.logger?.warn?.('fat-fish: worker cancellation failed for %s: %s', ticketId, String(error))
      }
    }
    return Boolean(controller || agent)
  }

  release(agent) {
    const ticketId = String(agent?.id ?? '').startsWith('fatfish-worker-')
      ? String(agent.id).slice('fatfish-worker-'.length) : undefined
    if (ticketId) this.cancelTicket(ticketId)
    const disposers = this.bindings.get(agent)
    if (!disposers) return
    this.bindings.delete(agent)
    for (const dispose of disposers.reverse()) {
      try { dispose() } catch { /* nothing to release */ }
    }
  }

  async dispose() {
    const ticketIds = [...this.workerControllers.keys()]
    for (const ticketId of ticketIds) this.cancelTicket(ticketId)
    await Promise.all(ticketIds.map((ticketId) => this.waitTicketIdle(ticketId)))
    for (const agent of [...this.bindings.keys()]) this.release(agent)
  }
}
