/** Durable SQLite-backed side-effect queue with per-kind handlers, coalescing and backoff. */
import { now } from './util.js'

/** Throw from a handler to reschedule the row without counting it as a failure. */
export class Later extends Error {}

export class Effects {
  constructor(store, report = () => {}) {
    this.store = store
    this.report = report
    this.handlers = new Map()
    this.tasks = new Set()
    this.started = false
    this.stopped = false
    this.scheduled = false
    this.seq = Number(store.db.prepare('SELECT IFNULL(MAX(seq),0) AS seq FROM effect').get()?.seq ?? 0)
  }

  /** Upsert a row in the caller's transaction; same kind+key coalesces and keeps its place. */
  enqueue(kind, key, payload) {
    const stamp = now()
    this.store.db.prepare(`INSERT INTO effect (kind,key,value,seq,due,since) VALUES (?,?,?,?,?,?)
      ON CONFLICT(kind,key) DO UPDATE SET value=excluded.value, generation=generation+1,
      attempts=0, error='', due=excluded.due`).run(kind, key, JSON.stringify(payload), ++this.seq, Date.now(), stamp)
    this.kick()
  }

  cancel(kind, key) {
    this.store.db.prepare('DELETE FROM effect WHERE kind=? AND key=?').run(kind, key)
  }

  handle(kind, run, options = {}) {
    if (this.handlers.has(kind)) throw new Error(`Effect ${kind} already has a handler`)
    this.handlers.set(kind, {
      run,
      limit: options.limit ?? (() => 1),
      retry: options.retry ?? [2000, 60_000],
      ordered: options.ordered ?? false,
      quiet: options.quiet ?? false,
    })
    this.kick()
  }

  pending(kind, key) {
    const row = key === undefined
      ? this.store.db.prepare('SELECT 1 FROM effect WHERE kind=? LIMIT 1').get(kind)
      : this.store.db.prepare('SELECT 1 FROM effect WHERE kind=? AND key=?').get(kind, key)
    return Boolean(row)
  }

  start() { this.started = true; this.kick() }

  kick() {
    if (this.scheduled) return
    this.scheduled = true
    queueMicrotask(() => { this.scheduled = false; this.dispatch() })
  }

  async idle(kind) {
    for (;;) {
      this.dispatch()
      const running = [...this.tasks].filter((task) => !kind || task.kind === kind).map((task) => task.done)
      if (!running.length) return
      await Promise.allSettled(running)
    }
  }

  async drain() {
    this.stopped = true
    await Promise.allSettled([...this.tasks].map((task) => task.done))
  }

  dispatch() {
    if (!this.started || this.stopped) return
    for (const [kind, handler] of this.handlers) {
      try {
        const running = new Set([...this.tasks].filter((task) => task.kind === kind).map((task) => task.key))
        const rows = handler.ordered
          ? this.store.db.prepare('SELECT key,value,seq,generation,attempts,due FROM effect WHERE kind=? ORDER BY seq LIMIT 1').all(kind)
          : this.store.db.prepare('SELECT key,value,seq,generation,attempts,due FROM effect WHERE kind=? AND due<=? ORDER BY seq LIMIT 16')
            .all(kind, Date.now())
        const ready = rows.filter((row) => row.due <= Date.now() && !running.has(row.key))
        let room = ready.length ? handler.limit() - running.size : 0
        for (const row of ready) {
          if (room-- <= 0) break
          this.run(kind, handler, row)
        }
      } catch (error) { this.report(error) }
    }
  }

  run(kind, handler, row) {
    const task = { kind, key: row.key, done: Promise.resolve() }
    task.done = this.attempt(kind, handler, row)
      .catch((error) => { if (!handler.quiet) this.report(error) })
      .finally(() => { this.tasks.delete(task); this.kick() })
    this.tasks.add(task)
  }

  async attempt(kind, handler, row) {
    let failure
    try { await handler.run(JSON.parse(row.value), row.key) } catch (error) { failure = error }
    const own = { kind, key: row.key, seq: row.seq, generation: row.generation }
    if (!failure) {
      this.store.db.prepare('DELETE FROM effect WHERE kind=? AND key=? AND seq=? AND generation=?')
        .run(own.kind, own.key, own.seq, own.generation)
    } else if (this.stopped) {
      return
    } else if (failure instanceof Later) {
      this.store.db.prepare('UPDATE effect SET due=? WHERE kind=? AND key=? AND seq=? AND generation=?')
        .run(Date.now() + handler.retry[0], own.kind, own.key, own.seq, own.generation)
    } else {
      const delay = Math.min(handler.retry[1], handler.retry[0] * 2 ** Math.min(row.attempts, 16))
      this.store.db.prepare(`UPDATE effect SET attempts=attempts+1, error=?, due=?
        WHERE kind=? AND key=? AND seq=? AND generation=?`)
        .run(String(failure).slice(0, 1000), Date.now() + delay, own.kind, own.key, own.seq, own.generation)
    }
  }
}
