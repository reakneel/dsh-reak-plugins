/** SQLite persistence for domain aggregates, settings and durable effects. */
import { DatabaseSync } from 'node:sqlite'
import { chmodSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DEFAULT_POLICY, normalizePolicy } from './policy.js'

/**
 * Opening the store creates the schema. Writes go through `atomic`, which uses savepoints so a nested
 * command can join the caller's transaction; after-commit callbacks survive a successful commit only.
 */
export class Store {
  constructor(path) {
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
    this.db = new DatabaseSync(path)
    try {
      chmodSync(path, 0o600)
      this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;')
      this.db.exec(`
        CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS trigger (id TEXT PRIMARY KEY, value TEXT NOT NULL, at TEXT NOT NULL, source TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS thread (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS ticket (id TEXT PRIMARY KEY, value TEXT NOT NULL, open INTEGER NOT NULL, updated TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS decision (id TEXT PRIMARY KEY, value TEXT NOT NULL, thread TEXT NOT NULL, at TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS effect (
          kind TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, seq INTEGER NOT NULL,
          generation INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0,
          error TEXT NOT NULL DEFAULT '', due INTEGER NOT NULL, since TEXT NOT NULL,
          PRIMARY KEY (kind, key)
        );
        CREATE INDEX IF NOT EXISTS trigger_at ON trigger(at);
        CREATE INDEX IF NOT EXISTS decision_thread ON decision(thread);
        CREATE INDEX IF NOT EXISTS effect_due ON effect(kind, due, seq);
      `)
    } catch (error) {
      this.db.close()
      throw error
    }
    this.depth = 0
    this.committed = []
  }

  close() { this.db.close() }

  atomic(operation) {
    const level = this.depth++
    const name = `fatfish_atomic_${level}`
    this.committed[level] = []
    this.db.exec(`SAVEPOINT ${name}`)
    let value
    try {
      value = operation()
      this.db.exec(`RELEASE ${name}`)
    } catch (error) {
      this.db.exec(`ROLLBACK TO ${name}`)
      this.db.exec(`RELEASE ${name}`)
      throw error
    } finally {
      this.depth--
    }
    const actions = this.committed.splice(level)[0] ?? []
    if (level) this.committed[level - 1].push(...actions)
    else for (const action of actions) {
      try { action() } catch (error) { this.report?.(error) }
    }
    return value
  }

  afterCommit(action) {
    if (this.depth) this.committed[this.depth - 1].push(action)
    else action()
  }

  get(name) {
    const row = this.db.prepare('SELECT value FROM kv WHERE key=?').get(name)
    return row === undefined ? undefined : JSON.parse(String(row.value))
  }

  set(name, value) {
    this.db.prepare('INSERT INTO kv VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
      .run(name, JSON.stringify(value))
  }

  delete(name) { this.db.prepare('DELETE FROM kv WHERE key=?').run(name) }

  keys(prefix) {
    const pattern = prefix.replace(/[\\%_]/g, (c) => `\\${c}`) + '%'
    return this.db.prepare("SELECT key FROM kv WHERE key LIKE ? ESCAPE '\\'").all(pattern).map((row) => String(row.key))
  }

  policy() {
    return normalizePolicy(this.get('fatfish.policy') ?? DEFAULT_POLICY)
  }

  savePolicy(policy) {
    const value = normalizePolicy(policy)
    this.set('fatfish.policy', value)
    return value
  }

  static read(row) { return row ? JSON.parse(String(row.value)) : undefined }

  triggers = {
    get: (id) => Store.read(this.db.prepare('SELECT value FROM trigger WHERE id=?').get(id)),
    save: (trigger) => {
      this.db.prepare('INSERT INTO trigger (id,value,at,source) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value')
        .run(trigger.id, JSON.stringify(trigger), trigger.at, trigger.source)
    },
    list: () => this.db.prepare('SELECT value FROM trigger ORDER BY rowid').all().map((row) => Store.read(row)),
  }

  threads = {
    get: (key) => Store.read(this.db.prepare('SELECT value FROM thread WHERE key=?').get(key)),
    save: (thread) => {
      this.db.prepare('INSERT INTO thread (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
        .run(thread.key, JSON.stringify(thread))
    },
    list: () => this.db.prepare('SELECT value FROM thread ORDER BY rowid').all().map((row) => Store.read(row)),
  }

  tickets = {
    get: (id) => Store.read(this.db.prepare('SELECT value FROM ticket WHERE id=?').get(id)),
    save: (ticket) => {
      this.db.prepare(`INSERT INTO ticket (id,value,open,updated) VALUES (?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET value=excluded.value, open=excluded.open, updated=excluded.updated`)
        .run(ticket.id, JSON.stringify(ticket), ticket.status === 'open' ? 1 : 0, ticket.updatedAt ?? ticket.createdAt)
    },
    list: () => this.db.prepare('SELECT value FROM ticket ORDER BY rowid DESC').all().map((row) => Store.read(row)),
    open: () => this.db.prepare('SELECT value FROM ticket WHERE open=1 ORDER BY rowid DESC').all().map((row) => Store.read(row)),
  }

  decisions = {
    get: (id) => Store.read(this.db.prepare('SELECT value FROM decision WHERE id=?').get(id)),
    getByTrigger: (trigger) => Store.read(this.db.prepare('SELECT value FROM decision WHERE id=?').get(`dec-${trigger}`)),
    save: (decision) => {
      this.db.prepare('INSERT INTO decision (id,value,thread,at) VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value')
        .run(decision.id, JSON.stringify(decision), decision.thread ?? '', decision.at)
    },
    list: () => this.db.prepare('SELECT value FROM decision ORDER BY rowid DESC').all().map((row) => Store.read(row)),
  }
}
