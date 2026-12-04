import { createProxyFetch } from "./proxy.js";
import { ChatKeypadType } from "./enums.js";
import {
  RubixoApiError,
  RubixoNetworkError,
  RubixoRateLimitError,
  RubixoTimeoutError,
} from "./errors.js";
import { Keyboard } from "./builders.js";
import { UpdateContext } from "./context.js";
import { MetricsRegistry } from "./metrics.js";
import { Router } from "./router.js";

const DEFAULT_BASE_URL = "https://botapi.rubika.ir/v3";

/**
 * Timing-safe string comparison using Web Crypto / constant-time XOR.
 * Works identically in Node.js 18+, Cloudflare Workers, Bun, and Deno.
 */
export function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const enc = new TextEncoder();
  const ba = enc.encode(a);
  const bb = enc.encode(b);
  if (ba.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ba.length; i++) diff |= ba[i] ^ bb[i];
  return diff === 0;
}

/**
 * Official Rubika Bot API v3 Client — works identically on Node.js 18+ and Cloudflare Workers.
 */
export class BotClient {
  constructor(token, {
    baseUrl = DEFAULT_BASE_URL,
    timeoutMs = 20000,
    maxRetries = 3,
    retryBaseDelayMs = 400,
    fetchImpl = null,
    proxy = null,
    storage = null,
    metrics = null,
    pollIntervalMs = 800,
  } = {}) {
    if (!token || typeof token !== "string") {
      throw new TypeError("BotClient requires a non-empty Rubika Bot API token");
    }
    this.token = token.trim();
    this.baseUrl = baseUrl.replace(/\/+$/, "");
    this.timeoutMs = timeoutMs;
    this.maxRetries = maxRetries;
    this.retryBaseDelayMs = retryBaseDelayMs;
    this.proxy = proxy;
    this._fetch = fetchImpl || (proxy ? createProxyFetch(proxy) : globalThis.fetch.bind(globalThis));
    this.storage = storage;
    this.metrics = metrics || new MetricsRegistry();
    this.pollIntervalMs = pollIntervalMs;

    this.router = new Router("root");
    this._errorHandlers = [];
    this._plugins = [];
    this._running = false;
    this._startedAt = Date.now();
    this._pollAbort = null;
    this._waiters = new Map();
  }

  // ---- Routing & Middleware ----

  use(middleware) {
    this.router.use(middleware);
    return this;
  }

  onUpdate(filterOrHandler, maybeHandler = undefined) {
    this.router.onUpdate(filterOrHandler, maybeHandler);
    return this;
  }

  onInline(filterOrHandler, maybeHandler = undefined) {
    this.router.onInline(filterOrHandler, maybeHandler);
    return this;
  }

  command(names, handler, opts = {}) {
    this.router.command(names, handler, opts);
    return this;
  }

  button(ids, handler) {
    this.router.button(ids, handler);
    return this;
  }

  includeRouter(subRouter) {
    this.router.includeRouter(subRouter);
    return this;
  }

  onError(handler) {
    if (typeof handler !== "function") throw new TypeError("onError expects a function (err, ctx) => void");
    this._errorHandlers.push(handler);
    return this;
  }

  registerPlugin(plugin) {
    if (typeof plugin === "function") {
      plugin(this);
      this._plugins.push(plugin);
    } else if (plugin && typeof plugin.setup === "function") {
      plugin.setup(this);
      this._plugins.push(plugin);
    } else {
      throw new TypeError("Plugin must be a function (bot) => void or an object with .setup(bot)");
    }
    return this;
  }

  // ---- Core Transport (100% Web-Standard Fetch) ----

  async request(method, payload = {}, { timeoutMs = this.timeoutMs } = {}) {
    const url = `${this.baseUrl}/${encodeURIComponent(this.token)}/${method}`;
    let lastError = null;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      this.metrics.inc("api_requests_total");
      this.metrics.inc(`api_method_${method}`);

      try {
        const res = await this._fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json",
            "User-Agent": "Rubixo.js/1.0.0",
          },
          body: JSON.stringify(payload || {}),
          signal: controller.signal,
        });
        clearTimeout(timer);

        const rawText = await res.text();
        let json = null;
        try {
          json = rawText ? JSON.parse(rawText) : {};
        } catch {
          json = null;
        }

        if (res.status === 429) {
          const retryAfter = Number(res.headers.get("retry-after") || 1) * 1000;
          const err = new RubixoRateLimitError(`Rate limited on ${method}`, {
            method,
            status: res.status,
            retryAfterMs: retryAfter,
            payload: json,
          });
          this.metrics.inc("api_rate_limits_total");
          if (attempt < this.maxRetries) {
            await this._sleep(Math.max(retryAfter, this.retryBaseDelayMs * (attempt + 1)));
            continue;
          }
          throw err;
        }

        if (!res.ok) {
          const err = new RubixoApiError(`HTTP ${res.status} on ${method}`, {
            method,
            status: res.status,
            payload: json || rawText,
          });
          if (res.status >= 500 && attempt < this.maxRetries) {
            await this._sleep(this.retryBaseDelayMs * Math.pow(2, attempt));
            continue;
          }
          this.metrics.inc("api_errors_total");
          throw err;
        }

        if (json && typeof json === "object" && "status" in json && json.status !== "OK") {
          this.metrics.inc("api_errors_total");
          throw new RubixoApiError(
            `Rubika API error on ${method}: ${json.status} (${json.status_det || "unknown"})`,
            {
              method,
              status: res.status,
              statusDet: String(json.status_det || ""),
              payload: json,
            }
          );
        }

        return json && typeof json === "object" && "data" in json ? json.data : json;
      } catch (err) {
        clearTimeout(timer);
        if (err instanceof RubixoApiError) throw err;
        if (err?.name === "AbortError") {
          lastError = new RubixoTimeoutError(`Timeout (${timeoutMs}ms) on ${method}`, { cause: err });
        } else {
          lastError = new RubixoNetworkError(`Network error on ${method}: ${err?.message || err}`, {
            cause: err,
          });
        }
        this.metrics.inc("api_errors_total");
        if (attempt < this.maxRetries) {
          await this._sleep(this.retryBaseDelayMs * Math.pow(2, attempt));
          continue;
        }
        throw lastError;
      }
    }
    throw lastError;
  }

  _sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  // ---- Official Bot API v3 Methods ----

  getMe() {
    return this.request("getMe", {});
  }

  sendMessage(paramsOrChatId, maybeText = undefined, maybeOptions = {}) {
    const payload =
      typeof paramsOrChatId === "string"
        ? { chat_id: paramsOrChatId, text: String(maybeText ?? ""), ...maybeOptions }
        : { ...paramsOrChatId };
    if (payload.inline_keypad instanceof Keyboard) payload.inline_keypad = payload.inline_keypad.build();
    if (payload.chat_keypad instanceof Keyboard) {
      payload.chat_keypad = payload.chat_keypad.build();
      payload.chat_keypad_type ||= ChatKeypadType.NEW;
    }
    return this.request("sendMessage", payload);
  }

  sendSticker(chatId, stickerId, options = {}) {
    return this.request("sendSticker", { chat_id: chatId, sticker_id: stickerId, ...options });
  }

  sendFile(chatId, fileId, options = {}) {
    return this.request("sendFile", { chat_id: chatId, file_id: fileId, ...options });
  }

  requestSendFile(type = "File") {
    return this.request("requestSendFile", { type });
  }

  async uploadFileBytes(uploadUrl, bytes, fileName = "file.bin", contentType = "application/octet-stream") {
    const form = new FormData();
    const blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type: contentType });
    form.append("file", blob, fileName);
    const res = await this._fetch(uploadUrl, { method: "POST", body: form });
    if (!res.ok) {
      throw new RubixoApiError(`Upload failed with HTTP ${res.status}`, {
        method: "uploadFileBytes",
        status: res.status,
      });
    }
    const json = await res.json();
    return json?.data?.file_id || json?.file_id || json;
  }

  getFile(fileId) {
    return this.request("getFile", { file_id: fileId });
  }

  async downloadFileBytes(fileId) {
    const info = await this.getFile(fileId);
    const downloadUrl = typeof info === "string" ? info : info?.download_url;
    if (!downloadUrl) throw new RubixoApiError("Missing download_url from getFile", { method: "getFile" });
    const res = await this._fetch(downloadUrl);
    if (!res.ok) throw new RubixoApiError(`Download failed with HTTP ${res.status}`, { method: "downloadFileBytes", status: res.status });
    return new Uint8Array(await res.arrayBuffer());
  }

  sendPoll(chatId, question, optionsList = [], extra = {}) {
    return this.request("sendPoll", { chat_id: chatId, question, options: optionsList, ...extra });
  }

  sendLocation(chatId, latitude, longitude, extra = {}) {
    return this.request("sendLocation", {
      chat_id: chatId,
      latitude: String(latitude),
      longitude: String(longitude),
      ...extra,
    });
  }

  sendContact(chatId, firstName, phoneNumber, { lastName = "", ...extra } = {}) {
    return this.request("sendContact", {
      chat_id: chatId,
      first_name: firstName,
      last_name: lastName,
      phone_number: phoneNumber,
      ...extra,
    });
  }

  getUpdates({ offsetId = undefined, limit = 50 } = {}) {
    const data = { limit };
    if (offsetId) data.offset_id = offsetId;
    return this.request("getUpdates", data);
  }

  getChat(chatId) {
    return this.request("getChat", { chat_id: chatId });
  }

  forwardMessage(fromChatId, messageId, toChatId, options = {}) {
    return this.request("forwardMessage", {
      from_chat_id: fromChatId,
      message_id: messageId,
      to_chat_id: toChatId,
      ...options,
    });
  }

  editMessageText(chatId, messageId, text) {
    return this.request("editMessageText", { chat_id: chatId, message_id: messageId, text: String(text) });
  }

  editMessageKeypad(chatId, messageId, inlineKeypad) {
    const built = inlineKeypad instanceof Keyboard ? inlineKeypad.build() : inlineKeypad;
    return this.request("editMessageKeypad", {
      chat_id: chatId,
      message_id: messageId,
      inline_keypad: built,
    });
  }

  deleteMessage(chatId, messageId) {
    return this.request("deleteMessage", { chat_id: chatId, message_id: messageId });
  }

  setCommands(commands) {
    return this.request("setCommands", { bot_commands: commands });
  }

  updateBotEndpoints(url, type = "ReceiveUpdate") {
    return this.request("updateBotEndpoints", { url, type });
  }

  pinChatMessage(chatId, messageId, disableNotification = false) {
    return this.request("pinChatMessage", {
      chat_id: chatId,
      message_id: messageId,
      disable_notification: Boolean(disableNotification),
    });
  }

  unpinChatMessage(chatId, messageId) {
    return this.request("unpinChatMessage", { chat_id: chatId, message_id: messageId });
  }

  unpinAllChatMessages(chatId) {
    return this.request("unpinAllChatMessages", { chat_id: chatId });
  }

  getChatAdministrators(chatId) {
    return this.request("getChatAdministrators", { chat_id: chatId });
  }

  getChatMemberCount(chatId) {
    return this.request("getChatMemberCount", { chat_id: chatId });
  }

  banChatMember(chatId, userId) {
    return this.request("banChatMember", { chat_id: chatId, user_id: userId });
  }

  unbanChatMember(chatId, userId) {
    return this.request("unbanChatMember", { chat_id: chatId, user_id: userId });
  }

  // ---- Update Dispatch & Webhook Security ----

  verifyWebhookSecret(providedSecret, expectedSecret) {
    if (!expectedSecret) return true;
    return timingSafeEqual(String(providedSecret || ""), String(expectedSecret));
  }

  /**
   * Interactive conversation helper matching Python Rubixo `bot.ask()`.
   * Sends a prompt (optional) and resolves with the next matching UpdateContext for `chatId`.
   */
  async ask(chatId, promptText = null, { timeoutMs = 60000, filter = null, ...sendOptions } = {}) {
    if (promptText) {
      await this.sendMessage({ chat_id: chatId, text: promptText, ...sendOptions });
    }
    return new Promise((resolve, reject) => {
      const key = String(chatId);
      const entry = {
        filter,
        resolve: (ctx) => { clearTimeout(timer); resolve(ctx); },
        reject: (err) => { clearTimeout(timer); reject(err); },
      };
      const timer = setTimeout(() => {
        const list = this._waiters.get(key) || [];
        const idx = list.indexOf(entry);
        if (idx >= 0) list.splice(idx, 1);
        reject(new RubixoTimeoutError(`ask() timed out after ${timeoutMs}ms`, { timeoutMs }));
      }, timeoutMs);
      if (!this._waiters.has(key)) this._waiters.set(key, []);
      this._waiters.get(key).push(entry);
    });
  }

  async processUpdate(rawUpdate, { isInline = false, env = null, executionCtx = null } = {}) {
    const ctx = new UpdateContext(this, rawUpdate, { isInline, env, executionCtx });

    // Resolve pending bot.ask() conversation waiter first if present
    if (!isInline && ctx.chatId && this._waiters.has(String(ctx.chatId))) {
      const list = this._waiters.get(String(ctx.chatId));
      for (let i = 0; i < list.length; i++) {
        const w = list[i];
        if (!w.filter || (await w.filter(ctx))) {
          list.splice(i, 1);
          w.resolve(ctx);
          return true;
        }
      }
    }
    this.metrics.inc(isInline ? "inline_updates_total" : "updates_total");

    const entries = this.router._collect(isInline ? "inline" : "update");
    for (const entry of entries) {
      let matched = false;
      try {
        matched = Boolean(await entry.filter(ctx));
      } catch (err) {
        await this._dispatchError(err, ctx);
        continue;
      }
      if (!matched) continue;

      const chain = entry.middlewares;
      let idx = -1;
      const dispatch = async (i) => {
        if (i <= idx) throw new Error("next() called multiple times in middleware");
        idx = i;
        if (i < chain.length) {
          await chain[i](ctx, () => dispatch(i + 1));
        } else {
          await entry.handler(ctx);
        }
      };

      try {
        await dispatch(0);
        this.metrics.inc("handlers_matched_total");
        return true;
      } catch (err) {
        this.metrics.inc("handler_errors_total");
        await this._dispatchError(err, ctx);
        return false;
      }
    }
    return false;
  }

  async _dispatchError(err, ctx) {
    if (!this._errorHandlers.length) {
      throw err;
    }
    for (const fn of this._errorHandlers) {
      await fn(err, ctx);
    }
  }

  // ---- Node.js Long-Polling Runner ----

  async startPolling({ offsetId = undefined, limit = 50 } = {}) {
    this._running = true;
    this._pollAbort = new AbortController();
    let nextOffset = offsetId;

    while (this._running && !this._pollAbort.signal.aborted) {
      try {
        const res = await this.getUpdates({ offsetId: nextOffset, limit });
        const updates = Array.isArray(res?.updates) ? res.updates : [];
        if (res?.next_offset_id) nextOffset = res.next_offset_id;
        for (const upd of updates) {
          await this.processUpdate(upd);
        }
      } catch (err) {
        if (this._errorHandlers.length) {
          await this._dispatchError(err, new UpdateContext(this, {}));
        }
      }
      if (this._running) await this._sleep(this.pollIntervalMs);
    }
  }

  stop() {
    this._running = false;
    if (this._pollAbort) this._pollAbort.abort();
  }

  health() {
    return {
      ok: true,
      sdk: "Rubixo.js",
      version: "1.0.0",
      running: this._running,
      uptimeMs: Date.now() - this._startedAt,
      handlers: {
        update: this.router._collect("update").length,
        inline: this.router._collect("inline").length,
      },
      metrics: this.metrics.snapshot(),
    };
  }
}
