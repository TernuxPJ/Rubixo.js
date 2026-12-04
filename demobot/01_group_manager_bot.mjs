/**
 * Demo 01 — Group Manager & Anti-Link Bot (Rubixo.js)
 */
import { BotClient, Router, filters } from "../src/index.js";

export function createGroupManagerBot(token) {
  const bot = new BotClient(token);
  const modRouter = new Router("moderation");

  modRouter.onUpdate(filters.and(filters.groupOnly(), filters.regex(/https?:\/\/|t\.me\/|rubika\.ir\//i)), async (ctx) => {
    await ctx.delete();
    await ctx.reply("Links are not allowed in this group.");
  });

  modRouter.command("pin", async (ctx) => {
    const replyId = ctx.message?.reply_to_message_id;
    if (!replyId) return ctx.reply("Reply to a message to pin it.");
    await bot.pinChatMessage({ chat_id: ctx.chatId, message_id: replyId });
    await ctx.reply("Message pinned.");
  });

  modRouter.command("stats", async (ctx) => {
    const count = await bot.getChatMemberCount(ctx.chatId);
    await ctx.reply(`Members: ${count?.count ?? "unknown"}`);
  });

  bot.includeRouter(modRouter);
  return bot;
}
