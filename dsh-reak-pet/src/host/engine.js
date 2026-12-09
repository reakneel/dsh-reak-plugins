/**
 * The domain Engine: the only writer of Trigger, Thread, Decision, Ticket and Assignment aggregates.
 * Every public mutator runs in one SQLite transaction and queues durable side effects for after commit.
 */
import { assignmentId as makeAssignmentId, now, threadOf, ticketId as makeTicketId, UserError } from './util.js'
import { policyVersion, sourceAllowed } from './policy.js'

const open = (ticket) => ticket?.status === 'open'

function makeInput(trigger) {
  return {
    id: `in-${trigger.id}`,
    triggerId: trigger.id,
    text: trigger.text,
    at: trigger.at,
    from: trigger.actor?.kind === 'bot' ? 'bot' : 'human',
    delivered: false,
    read: false,
  }
}

function runningAssignment(ticket) {
  return ticket.assignments.find((assignment) => assignment.state === 'running')
}

function newAssignment(ticket) {
  const seq = ticket.assignments.length + 1
  return {
    id: makeAssignmentId(ticket.id, seq),
    seq,
    state: 'pending',
    sessionId: `fatfish-worker-${ticket.id}`,
    createdAt: now(),
  }
}

export function stageOf(ticket) {
  if (!open(ticket)) return 'ended'
  if (ticket.attention) return 'person/answer'
  const report = ticket.latestReport
  if (report?.state === 'ready') return 'person/review'
  if (report?.state === 'blocked') return 'person/blocked'
  if (report?.state === 'failed') return 'person/failed'
  const assignment = ticket.assignments.at(-1)
  if (!assignment || assignment.state === 'pending') return 'working/queued'
  if (report?.state === 'waiting' || assignment.state === 'ended') return 'idle'
  return 'working'
}

export class Engine {
  constructor({ store, effects, emit = () => {} }) {
    this.store = store
    this.effects = effects
    this.emit = emit
  }

  policy() { return this.store.policy() }

  // Sources ---------------------------------------------------------------

  /** Record one Trigger once, fan it out to subscribed tickets, then admit it for Eval. */
  receive(input) {
    const at = input.at ?? now()
    const scope = String(input.scope ?? input.actor ?? 'default')
    const threadKey = input.thread ?? threadOf(input.source, scope)
    const trigger = {
      id: input.id,
      source: input.source,
      kind: input.kind ?? 'request',
      text: String(input.text ?? '').trim(),
      actor: input.actor ?? { kind: 'human', id: 'unknown' },
      at,
      threads: [threadKey],
      externalId: input.externalId ?? input.id,
    }
    if (!trigger.text) throw new UserError('emptyRequest', '请求内容不能为空')
    return this.store.atomic(() => {
      if (this.store.triggers.get(trigger.id)) {
        const existing = this.store.decisions.getByTrigger(trigger.id)
        return { triggerId: trigger.id, ticketId: existing?.ticketId, duplicate: true }
      }
      this.store.triggers.save(trigger)
      const thread = this.store.threads.get(threadKey) ?? {
        key: threadKey,
        source: trigger.source,
        scope,
        triggers: [],
        subscriptions: [],
        createdAt: at,
      }
      thread.triggers.push(trigger.id)
      const entry = makeInput(trigger)
      for (const ticketId of thread.subscriptions) {
        const ticket = this.store.tickets.get(ticketId)
        if (!open(ticket) || ticket.stopped) continue
        if (!ticket.inputs.some((item) => item.id === entry.id)) ticket.inputs.push(entry)
        ticket.updatedAt = at
        this.store.tickets.save(ticket)
        if (runningAssignment(ticket)) this.effects.enqueue('delivery', ticket.id, { ticketId: ticket.id })
      }
      this.store.threads.save(thread)
      this.emit({ type: 'trigger.received', triggerId: trigger.id, thread: threadKey })

      const policy = this.policy()
      if (!sourceAllowed(policy, trigger.source)) {
        this.recordDecision(trigger, threadKey, 'ignore', policy, 'sourceDisabled')
        return { triggerId: trigger.id, ticketId: undefined, duplicate: false, ignored: true }
      }
      const strength = trigger.kind === 'request' ? 'explicit' : 'inferred'
      if (strength === 'explicit' && policy.acceptMode === 'auto') {
        const decision = this.accept(trigger, threadKey, policy, strength)
        return { triggerId: trigger.id, ticketId: decision.ticketId, duplicate: false }
      }
      if (policy.acceptMode === 'observe' || (strength === 'inferred' && policy.acceptMode === 'auto')) {
        this.effects.enqueue('assessment', trigger.id, { triggerId: trigger.id, thread: threadKey })
        return { triggerId: trigger.id, ticketId: undefined, duplicate: false, assessing: true }
      }
      this.recordDecision(trigger, threadKey, 'ignore', policy, `acceptMode:${policy.acceptMode}`)
      return { triggerId: trigger.id, ticketId: undefined, duplicate: false, ignored: true }
    })
  }

  recordDecision(trigger, thread, kind, policy, reason, ticketId) {
    const decision = {
      id: `dec-${trigger.id}`,
      triggerId: trigger.id,
      thread,
      kind,
      reason,
      policyVersion: policyVersion(policy),
      at: now(),
      ...(ticketId ? { ticketId } : {}),
    }
    this.store.decisions.save(decision)
    return decision
  }

  accept(trigger, threadKey, policy, strength) {
    const existing = this.store.decisions.getByTrigger(trigger.id)
    if (existing) return { ...existing, ticketId: existing.ticketId }
    const ticket = makeTicketId(trigger.id)
    const at = now()
    const mandate = {
      policyVersion: policyVersion(policy),
      strength,
      scope: trigger.text,
      originTriggerId: trigger.id,
      source: trigger.source,
      actor: trigger.actor,
      createdAt: at,
    }
    const value = {
      id: ticket,
      source: trigger.source,
      title: trigger.text.length > 80 ? trigger.text.slice(0, 79) + '…' : trigger.text,
      status: 'open',
      stopped: false,
      createdAt: at,
      updatedAt: at,
      origin: { triggerId: trigger.id, thread: threadKey, actor: trigger.actor },
      mandate,
      channels: [threadKey],
      subscriptions: [threadKey],
      inputs: [makeInput(trigger)],
      assignments: [newAssignment({ id: ticket, assignments: [] })],
      latestReport: null,
      attention: null,
      deliveryError: null,
    }
    this.store.tickets.save(value)
    const thread = this.store.threads.get(threadKey)
    if (thread && !thread.subscriptions.includes(ticket)) {
      thread.subscriptions.push(ticket)
      this.store.threads.save(thread)
    }
    const decision = this.recordDecision(trigger, threadKey, 'accept', policy, `admitted:${strength}`, ticket)
    this.effects.enqueue('launch', ticket, { ticketId: ticket, assignmentId: value.assignments[0].id })
    this.emit({ type: 'ticket.created', ticketId: ticket, triggerId: trigger.id })
    return { ...decision, ticketId: ticket }
  }

  /** The main Session's structured decision on a candidate. */
  decide(triggerId, outcome) {
    return this.store.atomic(() => {
      const trigger = this.store.triggers.get(triggerId)
      if (!trigger) throw new UserError('triggerMissing', '触发事件不存在')
      const existing = this.store.decisions.getByTrigger(triggerId)
      if (existing) return existing
      const policy = this.policy()
      const threadKey = trigger.threads[0]
      if (outcome.kind === 'accept') return this.accept(trigger, threadKey, policy, outcome.strength ?? 'inferred')
      if (outcome.kind === 'stop' && outcome.ticketId) this.stopTicket(outcome.ticketId, outcome.reason ?? '人工停止')
      return this.recordDecision(trigger, threadKey, outcome.kind ?? 'ignore', policy, outcome.reason ?? '')
    })
  }

  /** Attach a follow-up to a ticket instead of opening a new one. */
  attach(ticketId, triggerId, note) {
    return this.store.atomic(() => {
      const ticket = this.store.tickets.get(ticketId)
      const trigger = this.store.triggers.get(triggerId)
      if (!open(ticket)) throw new UserError('ticketEnded', '工单已结束')
      if (!trigger) throw new UserError('triggerMissing', '触发事件不存在')
      const input = { ...makeInput(trigger), id: `in-${trigger.id}-${ticketId}`, text: note ? `${trigger.text}\n\n${note}` : trigger.text }
      if (!ticket.inputs.some((item) => item.id === input.id)) ticket.inputs.push(input)
      for (const threadKey of trigger.threads) if (!ticket.subscriptions.includes(threadKey)) ticket.subscriptions.push(threadKey)
      ticket.updatedAt = now()
      this.store.tickets.save(ticket)
      const running = runningAssignment(ticket)
      if (running) this.effects.enqueue('delivery', ticket.id, { ticketId: ticket.id })
      else this.wake(ticket)
      return ticket
    })
  }

  wake(ticket) {
    const assignment = newAssignment(ticket)
    ticket.assignments.push(assignment)
    ticket.updatedAt = now()
    this.store.tickets.save(ticket)
    this.effects.enqueue('launch', ticket.id, { ticketId: ticket.id, assignmentId: assignment.id })
    return assignment
  }

  // People through the panel ---------------------------------------------

  /** A person continues an existing ticket without a new evaluation. */
  answer(ticketId, text) {
    return this.store.atomic(() => {
      const ticket = this.store.tickets.get(ticketId)
      if (!open(ticket)) throw new UserError('ticketEnded', '工单已结束')
      const body = String(text ?? '').trim()
      if (!body) throw new UserError('emptyRequest', '回复内容不能为空')
      ticket.inputs.push({ id: `in-answer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, text: body, at: now(),
        from: 'human', delivered: false, read: false })
      ticket.attention = null
      ticket.deliveryError = null
      ticket.updatedAt = now()
      this.store.tickets.save(ticket)
      const running = runningAssignment(ticket)
      if (running) this.effects.enqueue('delivery', ticket.id, { ticketId: ticket.id })
      else this.wake(ticket)
      this.emit({ type: 'ticket.answered', ticketId })
      return ticket
    })
  }

  stopTicket(ticketId, reason) {
    return this.store.atomic(() => {
      const ticket = this.store.tickets.get(ticketId)
      if (!ticket) throw new UserError('ticketMissing', '工单不存在')
      if (!open(ticket)) return ticket
      ticket.status = 'ended'
      ticket.endedAt = now()
      ticket.endedBy = 'person'
      ticket.stopReason = reason ?? '人工停止'
      ticket.mandateWithdrawnAt = now()
      ticket.updatedAt = now()
      for (const assignment of ticket.assignments) if (assignment.state !== 'ended') assignment.state = 'ended'
      this.store.tickets.save(ticket)
      this.effects.cancel('launch', ticketId)
      this.effects.cancel('delivery', ticketId)
      this.emit({ type: 'ticket.ended', ticketId, outcome: 'stopped' })
      return ticket
    })
  }

  retryTicket(ticketId) {
    return this.store.atomic(() => {
      const ticket = this.store.tickets.get(ticketId)
      if (!open(ticket)) throw new UserError('ticketEnded', '工单已结束')
      const current = ticket.assignments.at(-1)
      if (!current || current.state !== 'ended' || !['failed', 'blocked'].includes(ticket.latestReport?.state)) {
        throw new UserError('notRetryable', '只有失败或受阻的工单可以重试')
      }
      current.state = 'ended'
      current.endedAt = now()
      const assignment = newAssignment(ticket)
      ticket.assignments.push(assignment)
      ticket.latestReport = null
      ticket.attention = null
      ticket.deliveryError = null
      ticket.updatedAt = now()
      this.store.tickets.save(ticket)
      this.effects.enqueue('launch', ticketId, { ticketId, assignmentId: assignment.id })
      return ticket
    })
  }

  requestStatus(ticketId) {
    return this.store.atomic(() => {
      const ticket = this.store.tickets.get(ticketId)
      if (!open(ticket)) return false
      const running = runningAssignment(ticket)
      if (!running) return false
      ticket.inputs.push({ id: `in-status-${Date.now()}`, text: '请报告当前进度。', at: now(), from: 'system', delivered: false, read: false })
      this.store.tickets.save(ticket)
      this.effects.enqueue('delivery', ticketId, { ticketId })
      return true
    })
  }

  // Executor facts --------------------------------------------------------

  /** Atomically reserve a worker slot before any asynchronous session creation. */
  reserveAssignment(ticketId, assignmentId) {
    return this.store.atomic(() => {
      const ticket = this.store.tickets.get(ticketId)
      if (!open(ticket)) return false
      const assignment = ticket.assignments.find((item) => item.id === assignmentId)
      if (!assignment || assignment.state !== 'pending') return false
      const policy = this.policy()
      if (policy.paused || !policy.sources[ticket.source]?.enabled) return false
      const active = this.store.tickets.open().reduce((count, item) => count + item.assignments.filter((a) => a.state === 'starting' || a.state === 'running').length, 0)
      if (active >= policy.maxWorkers) return false
      assignment.state = 'starting'
      assignment.reservedAt = now()
      ticket.updatedAt = now()
      this.store.tickets.save(ticket)
      return true
    })
  }

  assignmentStarted(ticketId, assignmentId) {
    return this.store.atomic(() => {
      const ticket = this.store.tickets.get(ticketId)
      if (!open(ticket)) return false
      const assignment = ticket.assignments.find((item) => item.id === assignmentId)
      if (!assignment || !['pending', 'starting'].includes(assignment.state)) return false
      assignment.state = 'running'
      assignment.startedAt = now()
      ticket.updatedAt = now()
      this.store.tickets.save(ticket)
      return true
    })
  }

  assignmentFailed(ticketId, assignmentId, error) {
    return this.store.atomic(() => {
      const ticket = this.store.tickets.get(ticketId)
      if (!open(ticket)) return false
      const assignment = ticket.assignments.find((item) => item.id === assignmentId)
      if (!assignment || !['pending', 'starting', 'running'].includes(assignment.state)) return false
      assignment.state = 'ended'
      assignment.endedAt = now()
      assignment.error = String(error ?? 'Worker 启动失败').slice(0, 1000)
      ticket.latestReport = { state: 'failed', summary: `Worker 启动失败：${assignment.error}`, at: assignment.endedAt }
      ticket.attention = null
      ticket.updatedAt = assignment.endedAt
      this.store.tickets.save(ticket)
      this.emit({ type: 'assignment.failed', ticketId, assignmentId, error: assignment.error })
      return true
    })
  }

  inputsDelivered(ticketId, assignmentId, inputIds) {
    return this.store.atomic(() => {
      const ticket = this.store.tickets.get(ticketId)
      if (!open(ticket)) return
      const assignment = ticket.assignments.find((item) => item.id === assignmentId)
      if (!assignment || assignment.state !== 'running') return
      const ids = new Set(inputIds)
      for (const input of ticket.inputs) if (ids.has(input.id)) input.delivered = true
      ticket.deliveryError = null
      ticket.updatedAt = now()
      this.store.tickets.save(ticket)
    })
  }

  inputsRead(ticketId, inputIds) {
    return this.store.atomic(() => {
      const ticket = this.store.tickets.get(ticketId)
      if (!ticket) return
      const ids = new Set(inputIds)
      for (const input of ticket.inputs) if (ids.has(input.id)) input.read = true
      this.store.tickets.save(ticket)
    })
  }

  turnEnded(ticketId, assignmentId) {
    return this.store.atomic(() => {
      const ticket = this.store.tickets.get(ticketId)
      if (!open(ticket)) return
      const assignment = ticket.assignments.find((item) => item.id === assignmentId)
      if (assignment?.state === 'running') assignment.lastTurnAt = now()
      ticket.updatedAt = now()
      this.store.tickets.save(ticket)
    })
  }

  deliveryFailed(ticketId, assignmentId, error) {
    return this.store.atomic(() => {
      const ticket = this.store.tickets.get(ticketId)
      if (!open(ticket)) return
      ticket.deliveryError = String(error ?? '投递失败')
      ticket.updatedAt = now()
      this.store.tickets.save(ticket)
    })
  }

  handback(ticketId, triggerId, reason) {
    return this.store.atomic(() => {
      const ticket = this.store.tickets.get(ticketId)
      if (!ticket) return false
      ticket.inputs = ticket.inputs.filter((input) => input.triggerId !== triggerId)
      ticket.updatedAt = now()
      this.store.tickets.save(ticket)
      this.emit({ type: 'ticket.handback', ticketId, triggerId, reason })
      return true
    })
  }

  /** A structured report from the worker tool. */
  report(ticketId, report) {
    return this.store.atomic(() => {
      const ticket = this.store.tickets.get(ticketId)
      if (!open(ticket)) throw new UserError('ticketEnded', '工单已结束')
      const state = report.state
      if (!['progress', 'waiting', 'ready', 'blocked', 'failed', 'dropped'].includes(state)) {
        throw new UserError('badReport', '未知的报告状态')
      }
      const entry = {
        state,
        summary: String(report.summary ?? '').slice(0, 4000),
        at: now(),
      }
      ticket.latestReport = entry
      ticket.attention = report.question ? {
        question: String(report.question).slice(0, 2000),
        at: entry.at,
        triggerId: report.questionForTriggerId,
      } : state === 'progress' ? ticket.attention : null
      ticket.updatedAt = entry.at
      if (['waiting', 'failed', 'blocked'].includes(state) || Boolean(report.question)) {
        const active = ticket.assignments.find((item) => item.state === 'running' || item.state === 'starting')
        if (active) { active.state = 'ended'; active.endedAt = entry.at }
      }
      if (state === 'ready' || state === 'dropped') {
        ticket.status = 'ended'
        ticket.endedAt = entry.at
        ticket.endedBy = 'worker'
        ticket.outcome = state
        for (const assignment of ticket.assignments) if (assignment.state !== 'ended') { assignment.state = 'ended'; assignment.endedAt = entry.at }
      }
      this.store.tickets.save(ticket)
      if (state !== 'progress') {
        this.effects.enqueue('notice', ticketId, {
          summary: `工单 ${ticket.id} 报告 ${state}：${entry.summary}`,
        })
      }
      this.emit({
        type: 'ticket.reported', ticketId, state, summary: entry.summary,
        cancelWorker: ['ready', 'dropped', 'waiting', 'failed', 'blocked'].includes(state) || Boolean(report.question),
      })
      return ticket
    })
  }

  // Views -----------------------------------------------------------------

  view(ticket) {
    return {
      id: ticket.id,
      title: ticket.title,
      source: ticket.source,
      stage: stageOf(ticket),
      status: ticket.status,
      createdAt: ticket.createdAt,
      updatedAt: ticket.updatedAt,
      endedAt: ticket.endedAt,
      outcome: ticket.outcome,
      sessionId: ticket.assignments.at(-1)?.sessionId,
      summary: ticket.latestReport?.summary ?? '',
      reportState: ticket.latestReport?.state ?? null,
      attention: ticket.attention?.question ?? null,
      deliveryError: ticket.deliveryError,
      unread: ticket.inputs.filter((input) => input.from === 'human' && !input.read).length,
      mandate: ticket.mandate,
      mandateWithdrawnAt: ticket.mandateWithdrawnAt,
    }
  }

  stateView() {
    const policy = this.policy()
    const tickets = this.store.tickets.list().map((ticket) => this.view(ticket))
    const openTickets = tickets.filter((ticket) => ticket.status === 'open')
    const stages = openTickets.reduce((acc, ticket) => {
      acc[ticket.stage] = (acc[ticket.stage] ?? 0) + 1
      return acc
    }, {})
    return {
      tickets,
      stages,
      waiting: openTickets.filter((ticket) => ticket.stage.startsWith('person/')).length,
      working: openTickets.filter((ticket) => ticket.stage.startsWith('working')).length,
      paused: policy.paused,
      acceptMode: policy.acceptMode,
      maxWorkers: policy.maxWorkers,
      sources: policy.sources,
      policyVersion: policyVersion(policy),
    }
  }
}
