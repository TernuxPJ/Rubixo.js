/**
 * Demo 03 — Support Ticket (`bot.ask()`) & Poll Bot (Rubixo.js)
 */
import { BotClient, fmt } from "../src/index.js";

export function createSupportBot(token) {
  const bot = new BotClient(token);

  bot.command("ticket", async (ctx) => {
    const subjectCtx = await bot.ask(ctx.chatId, "Enter your support ticket subject:");
    const detailsCtx = await bot.ask(ctx.chatId, "Now describe your issue in detail:");
    await ctx.reply(
      `${fmt.bold("Ticket Created!")}\nSubject: ${subjectCtx.text}\nDetails: ${detailsCtx.text}`,
    );
  });

  bot.command("poll", async (ctx) => {
    await bot.sendPoll({
      chat_id: ctx.chatId,
      question: "Which runtime do you deploy Rubixo.js on?",
      options: ["Cloudflare Workers", "Node.js 20+", "Bun", "Deno"],
    });
  });

  return bot;
}
