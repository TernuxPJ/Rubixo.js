/**
 * Finite State Machine (FSM) with 4 zero-dependency storage backends:
 * - MemoryStorage        (Node.js / dev / testing)
 * - TTLMemoryStorage     (in-memory with automatic expiry)
 * - KVStorage            (Cloudflare Workers KV namespace binding)
 * - D1Storage            (Cloudflare Workers D1 SQLite database binding)
 */

function makeKey(prefix, chatId, userId) {
  return `${prefix}:${chatId}:${userId}`;
}

export class MemoryStorage {
  constructor() {
    this._states = new Map();
    this._data = new Map();
  }

  async getState(chatId, userId) {
    return this._states.get(makeKey("fsm", chatId, userId)) ?? null;
  }

  async setState(chatId, userId, state) {
    const k = makeKey("fsm", chatId, userId);
    if (state == null) this._states.delete(k);
    else this._states.set(k, String(state));
  }

  async getData(chatId, userId) {
    const val = this._data.get(makeKey("fsm", chatId, userId));
    return val ? { ...val } : {};
  }

  async setData(chatId, userId, data) {
    this._data.set(makeKey("fsm", chatId, userId), { ...(data || {}) });
  }

  async clear(chatId, userId) {
    const k = makeKey("fsm", chatId, userId);
    this._states.delete(k);
    this._data.delete(k);
  }
}

export class TTLMemoryStorage {
  constructor({ ttlMs = 30 * 60 * 1000 } = {}) {
    this._ttlMs = ttlMs;
    this._entries = new Map();
  }

  _read(chatId, userId) {
    const k = makeKey("fsm", chatId, userId);
    const entry = this._entries.get(k);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this._entries.delete(k);
      return null;
    }
    return entry;
  }

  _write(chatId, userId, state, data) {
    const k = makeKey("fsm", chatId, userId);
    this._entries.set(k, {
      state,
      data: { ...(data || {}) },
      expiresAt: Date.now() + this._ttlMs,
    });
  }

  async getState(chatId, userId) {
    return this._read(chatId, userId)?.state ?? null;
  }

  async setState(chatId, userId, state) {
    const cur = this._read(chatId, userId);
    this._write(chatId, userId, state == null ? null : String(state), cur?.data ?? {});
  }

  async getData(chatId, userId) {
    const cur = this._read(chatId, userId);
    return cur ? { ...cur.data } : {};
  }

  async setData(chatId, userId, data) {
    const cur = this._read(chatId, userId);
    this._write(chatId, userId, cur?.state ?? null, data);
  }

  async clear(chatId, userId) {
    this._entries.delete(makeKey("fsm", chatId, userId));
  }
}

/**
 * Cloudflare Workers KV Storage adapter.
 * Pass `env.BOT_KV` (any KVNamespace with `get`, `put`, `delete`).
 */
export class KVStorage {
  constructor(kvNamespace, { prefix = "rubixo_fsm", expirationTtl = 86400 } = {}) {
    if (!kvNamespace || typeof kvNamespace.get !== "function") {
      throw new TypeError("KVStorage requires a valid Cloudflare KVNamespace binding");
    }
    this._kv = kvNamespace;
    this._prefix = prefix;
    this._ttl = expirationTtl;
  }

  async _read(chatId, userId) {
    const raw = await this._kv.get(makeKey(this._prefix, chatId, userId));
    if (!raw) return { state: null, data: {} };
    try {
      const parsed = JSON.parse(raw);
      return { state: parsed.state ?? null, data: parsed.data ?? {} };
    } catch {
      return { state: null, data: {} };
    }
  }

  async _write(chatId, userId, record) {
    const opts = this._ttl && this._ttl >= 60 ? { expirationTtl: this._ttl } : undefined;
    await this._kv.put(makeKey(this._prefix, chatId, userId), JSON.stringify(record), opts);
  }

  async getState(chatId, userId) {
    return (await this._read(chatId, userId)).state;
  }

  async setState(chatId, userId, state) {
    const cur = await this._read(chatId, userId);
    await this._write(chatId, userId, { state: state == null ? null : String(state), data: cur.data });
  }

  async getData(chatId, userId) {
    return { ...(await this._read(chatId, userId)).data };
  }

  async setData(chatId, userId, data) {
    const cur = await this._read(chatId, userId);
    await this._write(chatId, userId, { state: cur.state, data: { ...(data || {}) } });
  }

  async clear(chatId, userId) {
    await this._kv.delete(makeKey(this._prefix, chatId, userId));
  }
}

/**
 * Cloudflare Workers D1 SQLite Storage adapter.
 * Table schema:
 *   CREATE TABLE IF NOT EXISTS rubixo_fsm (
 *     key TEXT PRIMARY KEY,
 *     state TEXT,
 *     data TEXT NOT NULL DEFAULT '{}',
 *     updated_at INTEGER NOT NULL
 *   );
 */
export class D1Storage {
  constructor(d1Database, { table = "rubixo_fsm", prefix = "fsm" } = {}) {
    if (!d1Database || typeof d1Database.prepare !== "function") {
      throw new TypeError("D1Storage requires a valid Cloudflare D1Database binding");
    }
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(table)) {
      throw new TypeError("D1Storage table name must be a valid SQL identifier");
    }
    this._db = d1Database;
    this._table = table;
    this._prefix = prefix;
  }

  async ensureSchema() {
    await this._db
      .prepare(
        `CREATE TABLE IF NOT EXISTS ${this._table} (key TEXT PRIMARY KEY, state TEXT, data TEXT NOT NULL DEFAULT '{}', updated_at INTEGER NOT NULL)`
      )
      .run();
  }

  async _read(chatId, userId) {
    const row = await this._db
      .prepare(`SELECT state, data FROM ${this._table} WHERE key = ?`)
      .bind(makeKey(this._prefix, chatId, userId))
      .first();
    if (!row) return { state: null, data: {} };
    let data = {};
    try {
      data = row.data ? JSON.parse(row.data) : {};
    } catch {
      data = {};
    }
    return { state: row.state ?? null, data };
  }

  async _write(chatId, userId, state, data) {
    await this._db
      .prepare(
        `INSERT INTO ${this._table} (key, state, data, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET state = excluded.state, data = excluded.data, updated_at = excluded.updated_at`
      )
      .bind(makeKey(this._prefix, chatId, userId), state, JSON.stringify(data || {}), Date.now())
      .run();
  }

  async getState(chatId, userId) {
    return (await this._read(chatId, userId)).state;
  }

  async setState(chatId, userId, state) {
    const cur = await this._read(chatId, userId);
    await this._write(chatId, userId, state == null ? null : String(state), cur.data);
  }

  async getData(chatId, userId) {
    return { ...(await this._read(chatId, userId)).data };
  }

  async setData(chatId, userId, data) {
    const cur = await this._read(chatId, userId);
    await this._write(chatId, userId, cur.state, data);
  }

  async clear(chatId, userId) {
    await this._db
      .prepare(`DELETE FROM ${this._table} WHERE key = ?`)
      .bind(makeKey(this._prefix, chatId, userId))
      .run();
  }
}

export class FSMContext {
  constructor(storage, chatId, userId) {
    this.storage = storage;
    this.chatId = String(chatId);
    this.userId = String(userId);
  }

  getState() {
    return this.storage.getState(this.chatId, this.userId);
  }

  setState(state) {
    return this.storage.setState(this.chatId, this.userId, state);
  }

  getData() {
    return this.storage.getData(this.chatId, this.userId);
  }

  setData(data) {
    return this.storage.setData(this.chatId, this.userId, data);
  }

  async updateData(patch) {
    const cur = await this.getData();
    const next = { ...cur, ...(patch || {}) };
    await this.setData(next);
    return next;
  }

  clear() {
    return this.storage.clear(this.chatId, this.userId);
  }
}
