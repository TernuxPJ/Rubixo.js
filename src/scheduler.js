/**
 * Lightweight zero-dependency async task Scheduler for Rubixo.js bots.
 */

export class Scheduler {
  constructor({ onError = null } = {}) {
    this._jobs = [];
    this._running = false;
    this._timers = new Set();
    this._onError = onError;
  }

  every({ seconds = 0, minutes = 0, hours = 0, name = null } = {}, fn) {
    const intervalMs = (Number(seconds) + Number(minutes) * 60 + Number(hours) * 3600) * 1000;
    if (!Number.isFinite(intervalMs) || intervalMs <= 0) {
      throw new RangeError("Scheduler.every() requires a positive interval");
    }
    if (typeof fn !== "function") throw new TypeError("Job handler must be a function");
    const job = { name: name || fn.name || "job", intervalMs, once: false, fn };
    this._jobs.push(job);
    if (this._running) this._scheduleJob(job);
    return this;
  }

  once({ delaySeconds = 0, name = null } = {}, fn) {
    const intervalMs = Number(delaySeconds) * 1000;
    if (!Number.isFinite(intervalMs) || intervalMs < 0) {
      throw new RangeError("Scheduler.once() requires delaySeconds >= 0");
    }
    if (typeof fn !== "function") throw new TypeError("Job handler must be a function");
    const job = { name: name || fn.name || "once_job", intervalMs, once: true, fn };
    this._jobs.push(job);
    if (this._running) this._scheduleJob(job);
    return this;
  }

  get jobs() {
    return [...this._jobs];
  }

  _scheduleJob(job) {
    const run = async () => {
      if (!this._running) return;
      try {
        await job.fn();
      } catch (err) {
        if (this._onError) this._onError(err, job);
      }
      if (!job.once && this._running) {
        const id = setTimeout(run, job.intervalMs);
        this._timers.add(id);
      }
    };
    const id = setTimeout(run, job.intervalMs);
    this._timers.add(id);
  }

  start() {
    if (this._running) return this;
    this._running = true;
    for (const job of this._jobs) this._scheduleJob(job);
    return this;
  }

  stop() {
    this._running = false;
    for (const id of this._timers) clearTimeout(id);
    this._timers.clear();
    return this;
  }
}
