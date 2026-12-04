/**
 * Demo 04 — Media Downloader & Echo File Bot (Rubixo.js)
 */
import { BotClient, filters } from "../src/index.js";

export function createMediaBot(token) {
  const bot = new BotClient(token);

  bot.onUpdate(filters.hasFile(), async (ctx) => {
    const fileId = ctx.message?.file_inline?.file_id || ctx.message?.file?.file_id;
    if (!fileId) return;
    const bytes = await bot.downloadFileBytes(fileId);
    await ctx.reply(`Downloaded file (${bytes.byteLength.toLocaleString()} bytes) successfully.`);
  });

  return bot;
}
