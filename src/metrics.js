/**
 * Lightweight zero-dependency metrics registry with Prometheus text exposition.
 * Safe for both long-lived Node.js servers and Cloudflare Workers isolates.
 */

export class MetricsRegistry {
  constructor() {
    this._counters = new Map();
    this._gauges = new Map();
  }

  inc(name, delta = 1) {
    this._counters.set(name, (this._counters.get(name) || 0) + delta);
  }

  setGauge(name, value) {
    this._gauges.set(name, Number(value));
  }

  getCounter(name) {
    return this._counters.get(name) || 0;
  }

  getGauge(name) {
    return this._gauges.get(name) ?? 0;
  }

  snapshot() {
    return {
      counters: Object.fromEntries(this._counters.entries()),
      gauges: Object.fromEntries(this._gauges.entries()),
    };
  }

  reset() {
    this._counters.clear();
    this._gauges.clear();
  }

  /**
   * Formats metrics in Prometheus text exposition format 0.0.4.
   */
  toPrometheus(prefix = "rubixo") {
    const sanitize = (k) => `${prefix}_${String(k).replace(/[^a-zA-Z0-9_]/g, "_")}`;
    const lines = [];
    for (const [k, v] of this._counters.entries()) {
      const m = sanitize(k);
      lines.push(`# TYPE ${m} counter`);
      lines.push(`${m} ${v}`);
    }
    for (const [k, v] of this._gauges.entries()) {
      const m = sanitize(k);
      lines.push(`# TYPE ${m} gauge`);
      lines.push(`${m} ${v}`);
    }
    return lines.join("\n") + (lines.length ? "\n" : "");
  }
}
