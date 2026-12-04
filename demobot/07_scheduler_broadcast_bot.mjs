/**
 * Demo 07 — Scheduled Broadcast & Heartbeat Bot (Rubixo.js)
 */
import { BotClient, Scheduler } from "../src/index.js";

export function createScheduledBot(token, adminChatId) {
  const bot = new BotClient(token);
  const scheduler = new Scheduler();

  scheduler.every({ minutes: 30, name: "health-heartbeat" }, async () => {
    const h = bot.health();
    await bot.sendMessage({
      chat_id: adminChatId,
      text: `Heartbeat OK — uptime ${Math.round(h.uptimeMs / 1000)}s`,
    });
  });

  return { bot, scheduler };
}
