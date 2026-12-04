/**
 * Rubixo.js — Cloudflare Workers Production Example
 *
 * Endpoints:
 *   POST /webhook  -> Rubika ReceiveUpdate webhook
 *   POST /inline   -> Rubika ReceiveInlineMessage webhook
 *   GET  /health   -> JSON health status
 *   GET  /metrics  -> Prometheus metrics
 *
 * Supports KVStorage (env.FSM_KV), D1Storage (env.FSM_DB), or TTLMemoryStorage fallback.
 */

import {
  BotClient,
  ButtonBuilder,
  D1Storage,
  KVStorage,
  Keyboard,
  TTLMemoryStorage,
  createCloudflareHandler,
  filters,
  fmt,
} from "../../src/index.js";

function buildBot(env) {
  const storage = env?.FSM_KV
    ? new KVStorage(env.FSM_KV, { prefix: "fsm:", ttlSeconds: 3600 })
    : env?.FSM_DB
      ? new D1Storage(env.FSM_DB, { table: "rubixo_fsm", ttlSeconds: 3600 })
      : new TTLMemoryStorage({ ttlMs: 3600 * 1000 });

  const bot = new BotClient(env.RUBIKA_BOT_TOKEN, { storage });

  bot.command("start", async (ctx) => {
    const kb = new Keyboard()
      .row(
        ButtonBuilder.simple("edge_ping", "Edge Ping"),
        ButtonBuilder.simple("edge_count", "Increment Counter"),
      )
      .row(ButtonBuilder.link("docs", "Rubixo.js Repo", "https://github.com/TernuxPJ/Rubixo.js"));

    await ctx.replyKeypad(
      `${fmt.bold("Rubixo.js on Cloudflare Workers")}\nZero-dependency, pure Web-Standard edge bot.`,
      kb,
    );
  });

  bot.button("edge_ping", async (ctx) => {
    await ctx.reply(`Edge Pong! ${fmt.code(new Date().toISOString())}`);
  });

  bot.button("edge_count", async (ctx) => {
    const fsm = ctx.fsm();
    const data = await fsm.getData();
    const nextCount = (Number(data.count) || 0) + 1;
    await fsm.updateData({ count: nextCount });
    await ctx.reply(`Your edge counter is now ${fmt.bold(String(nextCount))}.`);
  });

  bot.onUpdate(filters.text(), async (ctx) => {
    await ctx.reply(`Worker received: ${ctx.text}`);
  });

  return bot;
}

export default createCloudflareHandler(buildBot, {
  webhookPath: "/webhook",
  inlinePath: "/inline",
  healthPath: "/health",
  metricsPath: "/metrics",
  secretEnvKey: "WEBHOOK_SECRET",
  useWaitUntil: true,
});
