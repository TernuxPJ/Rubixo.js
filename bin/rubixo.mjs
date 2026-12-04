#!/usr/bin/env node
/**
 * Rubixo.js CLI — Bootstrap Node.js or Cloudflare Workers Rubika bots in one command.
 * Usage: npx rubixo new <project-name> [--worker | --node]
 */

import fs from "node:fs";
import path from "node:path";

const [, , cmd, target, flag] = process.argv;

if (cmd !== "new" || !target) {
  console.log("Rubixo.js CLI v1.0.0\n\nUsage:\n  npx rubixo new <project-dir> [--worker | --node]");
  process.exit(0);
}

const isWorker = flag !== "--node";
const dir = path.resolve(process.cwd(), target);
fs.mkdirSync(dir, { recursive: true });

if (isWorker) {
  fs.writeFileSync(
    path.join(dir, "wrangler.toml"),
    `name = "${path.basename(dir)}"\nmain = "worker.js"\ncompatibility_date = "2026-01-01"\n`,
  );
  fs.writeFileSync(
    path.join(dir, "worker.js"),
    `import { BotClient, ButtonBuilder, Keyboard, createCloudflareHandler } from "rubixo.js";\n\nexport default createCloudflareHandler((env) => {\n  const bot = new BotClient(env.RUBIKA_BOT_TOKEN);\n  bot.command("start", async (ctx) => {\n    const kb = new Keyboard().row(ButtonBuilder.simple("ping", "Ping"));\n    await ctx.replyKeypad("Hello from Rubixo.js on Cloudflare Workers!", kb);\n  });\n  bot.button("ping", (ctx) => ctx.reply("Pong!"));\n  return bot;\n});\n`,
  );
} else {
  fs.writeFileSync(
    path.join(dir, "bot.mjs"),
    `import { BotClient, filters } from "rubixo.js";\n\nconst bot = new BotClient(process.env.RUBIKA_BOT_TOKEN);\nbot.command("start", (ctx) => ctx.reply("Welcome to Rubixo.js!"));\nbot.onUpdate(filters.text(), (ctx) => ctx.reply(\`Echo: \${ctx.text}\`));\nawait bot.startPolling();\n`,
  );
}

console.log(`Created Rubixo.js ${isWorker ? "Cloudflare Worker" : "Node.js"} starter in ${dir}`);
