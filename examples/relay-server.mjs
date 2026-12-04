/**
 * Rubixo.js — Minimal Zero-Dependency HTTPS Relay Server for Cloudflare Workers
 *
 * Run this on any Iran VPS or reachable Node 18+ server if Cloudflare Workers
 * cannot reach Rubika directly:
 *
 *   RELAY_SECRET="my-strong-secret" PORT=8787 node examples/relay-server.mjs
 *
 * Then in your Cloudflare Worker:
 *   const bot = new BotClient(env.RUBIKA_BOT_TOKEN, {
 *     proxy: { type: "relay", url: "https://relay.yourdomain.ir", secret: env.RELAY_SECRET }
 *   });
 */

import http from "node:http";

const PORT = Number(process.env.PORT || 8787);
const SECRET = process.env.RELAY_SECRET || "";
const ALLOWED_HOSTS = new Set(["botapi.rubika.ir", "getdcmess.iranlms.ir", "rubino1.iranlms.ir"]);

const server = http.createServer(async (req, res) => {
  if (SECRET && req.headers["x-rubixo-relay-secret"] !== SECRET) {
    res.writeHead(403, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: "Forbidden" }));
    return;
  }

  const target = req.headers["x-rubixo-target"];
  if (!target || typeof target !== "string") {
    res.writeHead(400, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: "Missing x-rubixo-target header" }));
    return;
  }

  let parsed;
  try {
    parsed = new URL(target);
  } catch {
    res.writeHead(400, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: "Invalid target URL" }));
    return;
  }

  if (!ALLOWED_HOSTS.has(parsed.hostname) && !parsed.hostname.endsWith(".iranlms.ir")) {
    res.writeHead(403, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: "Target host not allowed" }));
    return;
  }

  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);

  const fwdHeaders = new Headers();
  if (req.headers["content-type"]) fwdHeaders.set("content-type", String(req.headers["content-type"]));
  if (req.headers["user-agent"]) fwdHeaders.set("user-agent", String(req.headers["user-agent"]));

  try {
    const upstream = await fetch(target, {
      method: req.method,
      headers: fwdHeaders,
      body: ["GET", "HEAD"].includes(req.method || "") ? undefined : body,
    });
    const outBuf = Buffer.from(await upstream.arrayBuffer());
    res.writeHead(upstream.status, {
      "content-type": upstream.headers.get("content-type") || "application/json",
    });
    res.end(outBuf);
  } catch (err) {
    res.writeHead(502, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: false, error: String(err?.message || err) }));
  }
});

server.listen(PORT, () => {
  console.log(`Rubixo.js Relay listening on http://0.0.0.0:${PORT}`);
});
