/**
 * Rubixo.js — Node.js 18+ Long-Polling Bot Example
 *
 * Run:
 *   RUBIKA_BOT_TOKEN="YOUR_TOKEN" node examples/node-polling-bot.mjs
 */

import {
  BotClient,
  ButtonBuilder,
  Keyboard,
  MessageBuilder,
  Router,
  TTLMemoryStorage,
  filters,
  fmt,
} from "../src/index.js";

const token = process.env.RUBIKA_BOT_TOKEN;
if (!token) {
  console.error("Set RUBIKA_BOT_TOKEN environment variable first.");
  process.exit(1);
}

const bot = new BotClient(token, {
  storage: new TTLMemoryStorage({ ttlMs: 30 * 60 * 1000 }),
  pollIntervalMs: 1200,
});

// Logging middleware
bot.use(async (ctx, next) => {
  const start = Date.now();
  await next();
  console.log(`[${ctx.chatId}] ${ctx.text || ctx.buttonId || ctx.updateType} (${Date.now() - start}ms)`);
});

// Modular router
const infoRouter = new Router("info");

infoRouter.command("start", async (ctx) => {
  const kb = new Keyboard()
    .row(
      ButtonBuilder.simple("btn_ping", "Ping"),
      ButtonBuilder.simple("btn_profile", "My Info"),
    )
    .row(ButtonBuilder.link("btn_repo", "Rubixo.js on GitHub", "https://github.com/TernuxPJ/Rubixo.js"))
    .resize(true);

  await new MessageBuilder()
    .bold("Welcome to Rubixo.js!")
    .line()
    .text("Zero-dependency Rubika Official Bot API v3 SDK for Node.js & Cloudflare Workers.")
    .inlineKeypad(kb)
    .send(bot, ctx.chatId);
});

infoRouter.button("btn_ping", async (ctx) => {
  await ctx.reply(`Pong! ${fmt.code(new Date().toISOString())}`);
});

infoRouter.button("btn_profile", async (ctx) => {
  await ctx.reply(
    `Chat: ${fmt.code(ctx.chatId)}\nSender: ${fmt.code(ctx.senderId || "unknown")}\nType: ${fmt.bold(ctx.chatType || "User")}`,
  );
});

bot.includeRouter(infoRouter);

bot.onUpdate(filters.text(), async (ctx) => {
  await ctx.reply(`Echo: ${ctx.text}`);
});

bot.onError(async (err, ctx) => {
  console.error("Unhandled bot error:", err, "chat:", ctx.chatId);
});

process.on("SIGINT", () => bot.stop());
process.on("SIGTERM", () => bot.stop());

console.log("Starting Rubixo.js polling...");
await bot.startPolling();
