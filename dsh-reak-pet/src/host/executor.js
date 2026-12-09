/** Launches one worker Session per pending Assignment and feeds it waiting Inputs. */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { Later } from './effects.js'
import { shortName, workerSessionId } from './util.js'

export class Executor {
  constructor({ ctx, store, engine, effects, sessions, stateDir, report = () => {} }) {
    this.ctx = ctx
    this.store = store
    this.engine = engine
    this.effects = effects
    this.sessions = sessions
    this.stateDir = stateDir
    this.report = report
  }

  cwd(ticket) {
    const dir = join(this.stateDir, 'work', shortName(ticket.id))
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    return dir
  }

  activeCount() {
    return this.store.tickets.open().reduce((count, ticket) => count + ticket.assignments.filter((a) => a.state === 'starting' || a.state === 'running').length, 0)
  }

  async launch(ticketId, assignmentId) {
    const ticket = this.store.tickets.get(ticketId)
    if (!ticket || ticket.status !== 'open') return
    const assignment = ticket.assignments.find((item) => item.id === assignmentId)
    if (!assignment || assignment.state !== 'pending') return
    const policy = this.store.policy()
    if (policy.paused || !policy.sources[ticket.source]?.enabled) throw new Later('processing is paused')
    if (!this.engine.reserveAssignment(ticketId, assignmentId)) throw new Later('all worker slots are busy or ticket is no longer launchable')
    const sessionId = workerSessionId(ticket.id)
    this.sessions.prepareTicket(ticket.id)
    try {
      const agent = await this.sessions.ensure(sessionId, this.cwd(ticket), `肥鱼工单 ${shortName(ticket.id)}`, 'worker')
      if (!agent) throw new Error('DSH worker Session could not be created')
      // A stop may have happened while ensure() was awaiting the host.
      if (!this.engine.assignmentStarted(ticketId, assignmentId)) return
      await this.deliver(ticketId)
    } catch (error) {
      this.engine.assignmentFailed(ticketId, assignmentId, error)
      throw error
    }
  }

  async deliver(ticketId) {
    const ticket = this.store.tickets.get(ticketId)
    if (!ticket || ticket.status !== 'open') return
    const assignment = ticket.assignments.find((item) => item.state === 'running')
    if (!assignment) return
    const policy = this.store.policy()
    if (policy.paused || !policy.sources[ticket.source]?.enabled) throw new Later('processing is paused')
    const inputs = ticket.inputs.filter((input) => !input.delivered)
    if (!inputs.length) return
    const text = inputs.map((input, index) => {
      const label = input.from === 'human' ? '人工追问' : input.from === 'bot' ? '巡检信息' : '任务'
      return `[${index + 1}] ${label} · ${input.at}\n${input.text}`
    }).join('\n\n')
    try {
      await this.sessions.prompt(assignment.sessionId, `delivery:${ticket.id}:${inputs.map((i) => i.id).join(',')}`, text, 'queue')
      this.engine.inputsDelivered(ticketId, assignment.id, inputs.map((input) => input.id))
    } catch (error) {
      this.engine.deliveryFailed(ticketId, assignment.id, error)
      throw error
    }
  }
}
