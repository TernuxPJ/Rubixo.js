/**
 * Portable Rubika Account Sessions for Node.js & Cloudflare Workers.
 * Supports Base64 StringSession (compatible with Python Rubixo), KVSession, and D1Session.
 */

export class StringSession {
  constructor(encoded = null) {
    this.data = encoded ? StringSession.load(encoded) : null;
  }

  static load(encoded) {
    if (!encoded || typeof encoded !== "string") return null;
    const json = atob(encoded.trim());
    return JSON.parse(json);
  }

  static dump(data) {
    if (!data) return "";
    return btoa(JSON.stringify(data));
  }

  insert({ phoneNumber = "", auth, guid = "", userAgent = "", privateKey = "" }) {
    this.data = [phoneNumber, auth, guid, userAgent, privateKey];
    return this;
  }

  information() {
    return this.data;
  }

  toString() {
    return this.data ? StringSession.dump(this.data) : "";
  }
}

export class KVSession {
  constructor(kv, key = "rubixo:session") {
    this.kv = kv;
    this.key = key;
  }

  async load() {
    const raw = await this.kv.get(this.key, "json");
    return raw || null;
  }

  async save(data) {
    await this.kv.put(this.key, JSON.stringify(data));
  }

  async clear() {
    await this.kv.delete(this.key);
  }
}

export class D1Session {
  constructor(db, { table = "rubixo_sessions", key = "default" } = {}) {
    this.db = db;
    this.table = table;
    this.key = key;
    this._ready = false;
  }

  async ensureTable() {
    if (this._ready) return;
    await this.db.prepare(
      `CREATE TABLE IF NOT EXISTS ${this.table} (key TEXT PRIMARY KEY, payload TEXT NOT NULL)`,
    ).run();
    this._ready = true;
  }

  async load() {
    await this.ensureTable();
    const row = await this.db
      .prepare(`SELECT payload FROM ${this.table} WHERE key = ?`)
      .bind(this.key)
      .first();
    return row ? JSON.parse(row.payload) : null;
  }

  async save(data) {
    await this.ensureTable();
    await this.db
      .prepare(`INSERT INTO ${this.table} (key, payload) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET payload = excluded.payload`)
      .bind(this.key, JSON.stringify(data))
      .run();
  }

  async clear() {
    await this.ensureTable();
    await this.db.prepare(`DELETE FROM ${this.table} WHERE key = ?`).bind(this.key).run();
  }
}
