/**
 * First-class Cloudflare Workers Adapter for Rubixo.js.
 * Zero Node.js dependencies — runs natively on the Cloudflare Workers Fetch runtime.
 *
 * Features:
 *   - POST /webhook (configurable): receives Rubika Bot API v3 updates & inline messages
 *   - Timing-safe webhook secret verification via header (`X-Rubixo-Secret`) or `?secret=...`
 *   - Optional `waitUntil` background dispatch so Rubika receives an instant 200 OK
 *   - Built-in GET /health JSON endpoint and GET /metrics Prometheus endpoint
 */

function jsonRes(obj, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...extraHeaders,
    },
  });
}

/**
 * Creates a Cloudflare Worker module handler (`{ fetch(request, env, ctx) }`).
 *
 * @param {import('./client.js').BotClient | ((env: any) => import('./client.js').BotClient)} botOrFactory
 *   Pass a BotClient instance or a factory `(env) => BotClient` when reading `env.RUBIXO_BOT_TOKEN`
 *   or binding `KVStorage(env.BOT_KV)` / `D1Storage(env.DB)` per request.
 */
export function createCloudflareHandler(botOrFactory, {
  webhookPath = "/webhook",
  inlinePath = "/inline",
  healthPath = "/health",
  metricsPath = "/metrics",
  secretEnvKey = "WEBHOOK_SECRET",
  secret = undefined,
  secretHeader = "x-rubixo-secret",
  useWaitUntil = false,
} = {}) {
  return {
    async fetch(request, env = {}, ctx = null) {
      const bot = typeof botOrFactory === "function" ? await botOrFactory(env) : botOrFactory;
      const url = new URL(request.url);
      const path = url.pathname.replace(/\/+$/, "") || "/";

      if (request.method === "GET" && (path === healthPath || path === "/")) {
        return jsonRes(bot.health(), 200);
      }

      if (request.method === "GET" && path === metricsPath) {
        return new Response(bot.metrics.toPrometheus(), {
          status: 200,
          headers: {
            "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
          },
        });
      }

      const isWebhook = path === webhookPath;
      const isInline = path === inlinePath;
      if (isWebhook || isInline) {
        if (request.method !== "POST") {
          return jsonRes({ ok: false, error: "Method Not Allowed" }, 405, { Allow: "POST" });
        }

        const expectedSecret = secret !== undefined ? secret : env?.[secretEnvKey];
        if (expectedSecret) {
          const provided =
            request.headers.get(secretHeader) ||
            url.searchParams.get("secret") ||
            "";
          if (!bot.verifyWebhookSecret(provided, expectedSecret)) {
            bot.metrics.inc("webhook_auth_failures_total");
            return jsonRes({ ok: false, error: "Forbidden" }, 403);
          }
        }

        let body;
        try {
          body = await request.json();
        } catch {
          return jsonRes({ ok: false, error: "Invalid JSON payload" }, 400);
        }

        // Rubika may wrap payloads in `{ update: {...} }` or `{ inline_message: {...} }` or send raw objects
        const rawUpdate = body?.update || (body?.inline_message ? body : body);
        const inlineFlag = isInline || Boolean(body?.inline_message);

        const task = bot.processUpdate(rawUpdate, {
          isInline: inlineFlag,
          env,
          executionCtx: ctx,
        });

        if (useWaitUntil && ctx && typeof ctx.waitUntil === "function") {
          ctx.waitUntil(task);
          return jsonRes({ ok: true, queued: true }, 200);
        }

        const matched = await task;
        return jsonRes({ ok: true, matched }, 200);
      }

      return jsonRes({ ok: false, error: "Not Found" }, 404);
    },
  };
}
