<p align="center">
  <img src="site/assets/icon-512.png" alt="Rubixo.js Logo" width="128" />
</p>

<h1 align="center">Rubixo.js</h1>

<p align="center">
  Complete Zero-Dependency JavaScript &amp; TypeScript SDK built exclusively for <strong>Rubika</strong>, the <strong>Official Bot API v3</strong>, <strong>Rubino</strong>, <strong>Node.js 18+</strong>, and <strong>Cloudflare Workers</strong>.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Version-1.0.0-378eff?style=for-the-badge&labelColor=0b0d13" alt="Version" /> <img src="https://img.shields.io/badge/Node.js-18+-51c672?style=for-the-badge&labelColor=0b0d13" alt="Node.js" /> <img src="https://img.shields.io/badge/Cloudflare-Workers-f38020?style=for-the-badge&labelColor=0b0d13" alt="Cloudflare Workers" /> <img src="https://img.shields.io/badge/Platform-Rubika%20&%20Rubino-f5ae39?style=for-the-badge&labelColor=0b0d13" alt="Platform" />
</p>

<p align="center">
  <a href="https://ternuxpj.github.io/Rubixo.js/"><strong>Documentation Portal</strong></a> ·
  <a href="https://ternuxpj.github.io/Rubixo.js/examples/"><strong>Interactive Examples</strong></a> ·
  <a href="demobot/"><strong>7 Demo Bots</strong></a> ·
  <a href="examples/cloudflare-worker/"><strong>Cloudflare Worker Starter</strong></a>
</p>

## Overview

**Rubixo.js** is the full JavaScript / TypeScript counterpart to [Rubixo (Python)](https://github.com/TernuxPJ/Rubixo), engineered from the ground up with **zero runtime dependencies** on pure Web-Standard APIs (`fetch`, `crypto.subtle`, `FormData`, `AbortController`). Whether you are deploying a serverless Bot API v3 webhook on **Cloudflare Workers**, running a long-polling **Node.js** bot, automating a **Rubika User Account**, or managing **Rubino** pages, Rubixo.js unifies every layer behind one clean, typed ESM interface.

With native Web Crypto **AES-256-CBC** payload encryption, **RSASSA-PKCS1-v1_5** & **RSA-OAEP** signing/decryption, **KV & D1** edge FSM storage, and mobile-verified **22-button** keypad builders, Rubixo.js eliminates protocol boilerplate so you can focus entirely on product logic.

## Core Features

- **Complete Rubika Ecosystem:** Native support for Official Bot API v3 (`BotClient`), User Accounts (`AccountClient`), Rubino social endpoints (`RubinoClient`), and Voice Chat controls.
- **First-Class Cloudflare Workers Adapter:** Drop-in `createCloudflareHandler(botOrFactory)` exposing `/webhook`, `/inline`, `/health`, and Prometheus `/metrics` with constant-time secret verification and `ctx.waitUntil()`.
- **Fluent 22-Button Keypad Builders:** Expressive `Keyboard`, `ButtonBuilder`, and `MessageBuilder` utilities covering Simple, Link, JoinChannel, Selection, Calendar, NumberPicker, StringPicker, Location, Textbox, Payment, Media, Phone, and Barcode buttons.
- **Edge-Ready FSM & Modular Routing:** Declarative `FSMContext` with `MemoryStorage`, `TTLMemoryStorage`, Cloudflare `KVStorage`, and Cloudflare `D1Storage`, plus nested `Router` (with circular inclusion detection), middleware, `bot.ask()` conversations, and `PluginManager`.
- **Web Crypto, Sessions & Markdown:** Built-in `RubikaCrypto` (AES-256-CBC + RSA), portable `StringSession` / `KVSession` / `D1Session`, UTF-16 `Markdown.toMetadata()`, and async `Scheduler`.
- **Offline Testing & Demo Suite:** Zero-network `FakeBot` testing utilities paired with 7 runnable showcase bots in [`demobot/`](demobot/) and a CLI scaffolder (`npx rubixo new my-bot --worker`).

## Quick Start

```bash
# Install directly from GitHub (works immediately):
npm install github:TernuxPJ/Rubixo.js

# Or once published to npmjs.org:
npm install rubixo.js

# Scaffold a Cloudflare Worker / Node.js starter directly:
npx rubixo new my-rubika-bot --worker
```

## Proxy Support (SOCKS4 / SOCKS4a / SOCKS5 / HTTP CONNECT / HTTPS Relay)

If Cloudflare Workers or your server cannot reach Rubika directly, pass `proxy` to `BotClient` or `AccountClient`—with zero external dependencies and automatic failover:

```js
import { BotClient } from "rubixo.js";

// Single SOCKS5, SOCKS4a, HTTP CONNECT, or HTTPS Relay proxy:
const bot = new BotClient(env.RUBIKA_BOT_TOKEN, {
  proxy: "socks5://user:pass@1.2.3.4:1080",
});

// Or multi-proxy failover pool (auto-cooldown on dead proxies):
const resilientBot = new BotClient(env.RUBIKA_BOT_TOKEN, {
  proxy: [
    "socks5h://user:pass@proxy1.example.com:1080",
    "socks4a://proxy2.example.com:1080",
    "http://user:pass@proxy3.example.com:8080",
    { type: "relay", url: "https://relay.yourdomain.ir", secret: env.RELAY_SECRET },
  ],
});
```

- **Node.js 18+:** Native `node:net` + `node:tls` tunneling for SOCKS4/4a, SOCKS5 (with auth), and HTTP/HTTPS CONNECT.
- **Cloudflare Workers:** Native `cloudflare:sockets` (`connect` + `startTls`) for SOCKS4/4a, SOCKS5, and HTTP CONNECT, plus ultra-fast HTTPS Relay mode (see [`examples/relay-server.mjs`](examples/relay-server.mjs)).

### Cloudflare Workers

```js
import { BotClient, ButtonBuilder, KVStorage, Keyboard, createCloudflareHandler } from "rubixo.js";

export default createCloudflareHandler((env) => {
  const bot = new BotClient(env.RUBIKA_BOT_TOKEN, {
    storage: new KVStorage(env.FSM_KV, { ttlSeconds: 3600 }),
  });

  bot.command("start", async (ctx) => {
    const kb = new Keyboard().row(
      ButtonBuilder.simple("ping", "Ping"),
      ButtonBuilder.link("repo", "GitHub", "https://github.com/TernuxPJ/Rubixo.js"),
    );
    await ctx.replyKeypad("Hello from Rubixo.js on Cloudflare Edge!", kb);
  });

  bot.button("ping", (ctx) => ctx.reply("Pong!"));
  return bot;
}, { secretEnvKey: "WEBHOOK_SECRET", useWaitUntil: true });
```

### Node.js 18+ (Polling)

```js
import { BotClient, filters } from "rubixo.js";

const bot = new BotClient(process.env.RUBIKA_BOT_TOKEN);
bot.command("start", (ctx) => ctx.reply("Welcome to Rubixo.js!"));
bot.onUpdate(filters.text(), (ctx) => ctx.reply(`Echo: ${ctx.text}`));
await bot.startPolling();
```

## Design & Architecture

- **Zero Runtime Dependencies:** Runs natively across Cloudflare Workers, Node.js 18+, Bun, and Deno with sub-millisecond cold starts.
- **Full TypeScript Support:** Complete `types/index.d.ts` declarations and clean ESM subpath exports (`rubixo.js/cloudflare`, `rubixo.js/fsm`, `rubixo.js/account`, `rubixo.js/rubino`, `rubixo.js/crypto`, `rubixo.js/scheduler`, `rubixo.js/testing`).
- **Documentation Portal:** Multi-page dark portal in [`site/`](site/) published automatically via GitHub Pages.

## License & Maintainer

Created and maintained by **Muvixo** (`@TernuxPJ`) under the **LGPLv3 License**.
