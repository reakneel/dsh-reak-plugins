/** Small pure helpers shared by the fat-fish super agent host. */
import { createHash } from 'node:crypto'

export const now = () => new Date().toISOString()

/** Stable, short, URL-safe identity derived from a value. */
export function key(value) {
  return createHash('sha256').update(String(value)).digest('hex').slice(0, 16)
}

export const triggerId = (source, external) => `trg-${key(`${source}:${external}`)}`
export const ticketId = (trigger) => `tkt-${key(trigger)}`
export const assignmentId = (ticket, seq) => `asg-${key(`${ticket}:${seq}`)}`
export const workerSessionId = (ticket) => `fatfish-worker-${ticket}`
export const shortName = (ticket) => ticket.replace(/^tkt-/, '').slice(0, 8)

export function threadOf(source, scope) {
  return `${source}:${scope}`
}

/** Canonical text for an idempotency key: external callers may send anything. */
export function idempotency(value, fallback) {
  const text = typeof value === 'string' ? value.trim() : ''
  return text ? text : fallback
}

export class UserError extends Error {
  constructor(code, message, values = {}) {
    super(message)
    this.name = 'UserError'
    this.code = code
    this.values = values
  }
}
