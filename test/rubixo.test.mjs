import test from "node:test";
import assert from "node:assert/strict";

import {
  BotClient,
  ButtonBuilder,
  ButtonCalendarType,
  ButtonLinkType,
  ButtonLocationType,
  ButtonSelectionGet,
  ButtonSelectionSearch,
  ButtonSelectionType,
  ButtonTextboxKeypad,
  ButtonTextboxLine,
  ButtonType,
  ChatKeypadType,
  ChatType,
  D1Storage,
  FSMContext,
  FakeBot,
  KVStorage,
  Keyboard,
  MemoryStorage,
  MessageBuilder,
  MetricsRegistry,
  Router,
  RubixoApiError,
  RubixoRateLimitError,
  RubixoTimeoutError,
  TTLMemoryStorage,
  UpdateEndpointType,
  UpdateType,
  createCloudflareHandler,
  filters,
  fmt,
  makeInlineUpdate,
  makeUpdate,
  timingSafeEqual,
} from "../src/index.js";

import { createShopBot } from "../examples/shop-fsm-bot.mjs";
import workerHandler from "../examples/cloudflare-worker/worker.js";

test("Enums & Formatting helpers", () => {
  assert.equal(ChatType.USER, "User");
  assert.equal(UpdateType.NEW_MESSAGE, "NewMessage");
  assert.equal(ChatKeypadType.NEW, "New");
  assert.equal(UpdateEndpointType.RECEIVE_UPDATE, "ReceiveUpdate");

  assert.equal(fmt.bold("hi"), "**hi**");
  assert.equal(fmt.italic("hi"), "__hi__");
  assert.equal(fmt.code("x"), "`x`");
  assert.equal(fmt.pre("const a = 1;", "js"), "```js\nconst a = 1;\n```");
  assert.equal(fmt.link("Docs", "https://example.com"), "[Docs](https://example.com)");
  assert.equal(fmt.mention("Ali", "u123"), "[Ali](u123)");
});

test("All 22 ButtonBuilder helpers & Keyboard builder", () => {
  const buttons = [
    ButtonBuilder.simple("1", "Simple"),
    ButtonBuilder.link("2", "Site", "https://oryvex.top"),
    ButtonBuilder.joinChannel("3", "Channel", "oryvex", true),
    ButtonBuilder.selection("4", "Pick", {
      selectionId: "sel1",
      searchType: ButtonSelectionSearch.LOCAL,
      getType: ButtonSelectionGet.LOCAL,
      columnsCount: 2,
      multiSelection: true,
      items: [{ text: "A", type: ButtonSelectionType.TEXT_ONLY }],
    }),
    ButtonBuilder.calendar("5", "Date", { type: ButtonCalendarType.DATE_PERSIAN, title: "Select" }),
    ButtonBuilder.numberPicker("6", "Num", { minValue: 1, maxValue: 5, defaultValue: 2 }),
    ButtonBuilder.stringPicker("7", "Str", ["S", "M", "L"], { defaultValue: "M" }),
    ButtonBuilder.textbox("8", "Note", {
      typeKeypad: ButtonTextboxKeypad.STRING,
      typeLine: ButtonTextboxLine.MULTI_LINE,
      placeHolder: "Type here",
    }),
    ButtonBuilder.location("9", "Loc", { type: ButtonLocationType.PICKER, title: "Pin" }),
    ButtonBuilder.payment("10", "Pay"),
    ButtonBuilder.cameraImage("11", "CamImg"),
    ButtonBuilder.cameraVideo("12", "CamVid"),
    ButtonBuilder.galleryImage("13", "GalImg"),
    ButtonBuilder.galleryVideo("14", "GalVid"),
    ButtonBuilder.file("15", "File"),
    ButtonBuilder.audio("16", "Audio"),
    ButtonBuilder.recordAudio("17", "Rec"),
    ButtonBuilder.myPhoneNumber("18", "Phone"),
    ButtonBuilder.askPhoneNumber("19", "AskPhone"),
    ButtonBuilder.myLocation("20", "MyLoc"),
    ButtonBuilder.askLocation("21", "AskLoc"),
    ButtonBuilder.barcode("22", "Scan"),
  ];

  assert.equal(buttons.length, 22);
  assert.equal(buttons[0].type, ButtonType.SIMPLE);
  assert.equal(buttons[1].button_link.type, ButtonLinkType.URL);
  assert.equal(buttons[2].button_link.type, ButtonLinkType.JOIN_CHANNEL);
  assert.equal(buttons[6].button_string_picker.items.length, 3);
  assert.equal(buttons[21].type, ButtonType.BARCODE);

  const kb = new Keyboard()
    .row(buttons[0], buttons[1])
    .add(buttons[2])
    .resize(true)
    .oneTime(true)
    .build();

  assert.equal(kb.rows.length, 2);
  assert.equal(kb.rows[0].buttons.length, 2);
  assert.equal(kb.rows[1].buttons.length, 1);
  assert.equal(kb.resize_keyboard, true);
  assert.equal(kb.on_time_keyboard, true);
});

test("MessageBuilder fluent payload & send", async () => {
  const bot = new FakeBot();
  const kb = new Keyboard().row(ButtonBuilder.simple("ok", "OK"));

  await new MessageBuilder()
    .bold("Hello")
    .line()
    .text("World")
    .inlineKeypad(kb)
    .replyTo("m_0")
    .silent(true)
    .send(bot, "chat_1");

  const call = bot.lastCall;
  assert.ok(call);
  assert.equal(call.method, "sendMessage");
  assert.equal(call.payload.chat_id, "chat_1");
  assert.equal(call.payload.text, "**Hello**\nWorld");
  assert.equal(call.payload.reply_to_message_id, "m_0");
  assert.equal(call.payload.disable_notification, true);
  assert.equal(call.payload.inline_keypad.rows.length, 1);
});

test("Filters, Router, Middleware & Circular Inclusion Detection", async () => {
  const bot = new FakeBot();
  const trace = [];

  bot.use(async (ctx, next) => {
    trace.push("bot_mw_before");
    await next();
    trace.push("bot_mw_after");
  });

  const sub = new Router("sub");
  sub.use(async (ctx, next) => {
    trace.push("sub_mw");
    await next();
  });
  sub.command("hello", async (ctx) => {
    trace.push(`cmd:${ctx.command}:${ctx.args.join(",")}`);
    await ctx.reply(`Hi ${ctx.args[0] || "friend"}`);
  });
  sub.onUpdate(filters.and(filters.privateOnly(), filters.regex(/^price (\d+)$/)), async (ctx) => {
    trace.push("regex_hit");
    await ctx.reply("price ok");
  });

  // Circular inclusion detection
  const loop = new Router("loop");
  assert.throws(() => loop.includeRouter(loop), /circular/i);

  bot.includeRouter(sub);

  await bot.processUpdate(makeUpdate({ text: "/hello Alice Bob", chatId: "c1" }));
  assert.deepEqual(trace, ["bot_mw_before", "sub_mw", "cmd:hello:Alice,Bob", "bot_mw_after"]);
  assert.equal(bot.lastCall.payload.text, "Hi Alice");

  await bot.processUpdate(makeUpdate({ text: "price 42", chatId: "c1", chatType: ChatType.USER }));
  assert.equal(bot.lastCall.payload.text, "price ok");
});

test("FSM Storage: Memory, TTL, Mock Cloudflare KV & Mock Cloudflare D1", async () => {
  // 1. MemoryStorage
  const mem = new MemoryStorage();
  const f1 = new FSMContext(mem, "u1");
  await f1.setState("step1");
  await f1.updateData({ a: 1, b: 2 });
  assert.equal(await f1.getState(), "step1");
  assert.deepEqual(await f1.getData(), { a: 1, b: 2 });
  await f1.clear();
  assert.equal(await f1.getState(), null);

  // 2. TTLMemoryStorage expiration
  const ttl = new TTLMemoryStorage({ ttlMs: 15 });
  const f2 = new FSMContext(ttl, "u2");
  await f2.setState("temp");
  assert.equal(await f2.getState(), "temp");
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(await f2.getState(), null);

  // 3. Mock Cloudflare KVStorage
  const kvMap = new Map();
  const mockKV = {
    async get(k, type) {
      const v = kvMap.get(k);
      if (v === undefined) return null;
      return type === "json" ? JSON.parse(v) : v;
    },
    async put(k, v) {
      kvMap.set(k, v);
    },
    async delete(k) {
      kvMap.delete(k);
    },
  };
  const kvStore = new KVStorage(mockKV, { prefix: "test:", ttlSeconds: 60 });
  const f3 = new FSMContext(kvStore, "u3");
  await f3.setState("kv_step");
  await f3.updateData({ city: "Tehran" });
  assert.equal(await f3.getState(), "kv_step");
  assert.deepEqual(await f3.getData(), { city: "Tehran" });
  await f3.clear();
  assert.equal(await f3.getState(), null);

  // 4. Mock Cloudflare D1Storage
  const d1Rows = new Map();
  const mockD1 = {
    prepare(sql) {
      return {
        async run() {
          return { success: true };
        },
        bind(...args) {
          return {
            async first() {
              const row = d1Rows.get(args[0]);
              return row || null;
            },
            async run() {
              if (sql.includes("INSERT INTO")) {
                d1Rows.set(args[0], { state: args[1], data: args[2], expires_at: args[3] });
              } else if (sql.includes("DELETE FROM")) {
                d1Rows.delete(args[0]);
              }
              return { success: true };
            },
          };
        },
      };
    },
  };
  const d1Store = new D1Storage(mockD1, { table: "rubixo_fsm", ttlSeconds: 120 });
  const f4 = new FSMContext(d1Store, "u4");
  await f4.setState("d1_step");
  await f4.updateData({ plan: "pro" });
  assert.equal(await f4.getState(), "d1_step");
  assert.deepEqual(await f4.getData(), { plan: "pro" });
  await f4.clear();
  assert.equal(await f4.getState(), null);
});

test("Shop FSM Bot end-to-end flow via mock fetch", async () => {
  const sent = [];
  const bot = createShopBot("TOKEN", new MemoryStorage(), {
    fetchImpl: async (url, init) => {
      sent.push({ url, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ status: "OK", data: { message_id: `m_${sent.length}` } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    },
  });

  await bot.processUpdate(makeUpdate({ text: "/shop", chatId: "u9" }));
  await bot.processUpdate(makeUpdate({ buttonId: "prod_vpn", chatId: "u9" }));
  await bot.processUpdate(makeUpdate({ text: "3", chatId: "u9" }));
  await bot.processUpdate(makeUpdate({ buttonId: "confirm_order", chatId: "u9" }));

  assert.equal(sent.length, 4);
  assert.match(sent[3].body.text, /3x Oryvex Pro 1M/);
});

test("BotClient HTTP retry, rate-limit, timeout & timingSafeEqual", async () => {
  assert.equal(timingSafeEqual("secret123", "secret123"), true);
  assert.equal(timingSafeEqual("secret123", "secret124"), false);
  assert.equal(timingSafeEqual("short", "longer"), false);

  // Retry on 429 then succeed
  let attempts = 0;
  const bot = new BotClient("TOK", {
    maxRetries: 2,
    retryBaseDelayMs: 5,
    fetchImpl: async () => {
      attempts++;
      if (attempts === 1) {
        return new Response(JSON.stringify({ status: "ERROR", message: "Too Many Requests" }), {
          status: 429,
          headers: { "retry-after": "0.01", "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ status: "OK", data: { bot: { bot_id: "b1" } } }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    },
  });

  const me = await bot.getMe();
  assert.equal(attempts, 2);
  assert.equal(me.bot.bot_id, "b1");

  // Hard 400 raises RubixoApiError without retry
  const badBot = new BotClient("TOK", {
    maxRetries: 2,
    retryBaseDelayMs: 1,
    fetchImpl: async () =>
      new Response(JSON.stringify({ status: "INVALID_INPUT", message: "Bad chat_id" }), {
        status: 400,
        headers: { "content-type": "application/json" },
      }),
  });
  await assert.rejects(() => badBot.getMe(), RubixoApiError);

  // Exhausted 429 raises RubixoRateLimitError
  const rlBot = new BotClient("TOK", {
    maxRetries: 0,
    fetchImpl: async () =>
      new Response(JSON.stringify({ message: "slow down" }), {
        status: 429,
        headers: { "retry-after": "1" },
      }),
  });
  await assert.rejects(() => rlBot.getMe(), RubixoRateLimitError);

  // Timeout raises RubixoTimeoutError
  const slowBot = new BotClient("TOK", {
    timeoutMs: 20,
    maxRetries: 0,
    fetchImpl: async (_url, init) =>
      new Promise((_res, rej) => {
        init.signal.addEventListener("abort", () => {
          const e = new Error("Aborted");
          e.name = "AbortError";
          rej(e);
        });
      }),
  });
  await assert.rejects(() => slowBot.getMe(), RubixoTimeoutError);
});

test("MetricsRegistry & Prometheus output", () => {
  const m = new MetricsRegistry();
  m.inc("updates_total", 3);
  m.setGauge("active_sessions", 7);
  const prom = m.toPrometheus("rubixo");
  assert.match(prom, /rubixo_updates_total 3/);
  assert.match(prom, /rubixo_active_sessions 7/);
});

test("Cloudflare Workers createCloudflareHandler (/health, /metrics, /webhook, /inline, auth)", async () => {
  const bot = new FakeBot();
  bot.command("ping", async (ctx) => {
    await ctx.reply("pong-edge");
  });
  bot.onInline(async (ctx) => {
    await ctx.reply(`inline:${ctx.text}`);
  });

  const handler = createCloudflareHandler(bot, {
    secret: "topsecret",
    useWaitUntil: false,
  });

  // Health
  const hRes = await handler.fetch(new Request("https://bot.example.com/health"));
  assert.equal(hRes.status, 200);
  const hJson = await hRes.json();
  assert.equal(hJson.ok, true);
  assert.equal(hJson.sdk, "Rubixo.js");

  // Unauthorized webhook -> 403
  const unauthRes = await handler.fetch(
    new Request("https://bot.example.com/webhook", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(makeUpdate({ text: "/ping" })),
    }),
  );
  assert.equal(unauthRes.status, 403);

  // Authorized webhook -> 200
  const okRes = await handler.fetch(
    new Request("https://bot.example.com/webhook", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-rubixo-secret": "topsecret",
      },
      body: JSON.stringify(makeUpdate({ text: "/ping", chatId: "cf_1" })),
    }),
  );
  assert.equal(okRes.status, 200);
  assert.equal(bot.lastCall.payload.text, "pong-edge");

  // Authorized inline via query param -> 200
  const inlineRes = await handler.fetch(
    new Request("https://bot.example.com/inline?secret=topsecret", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(makeInlineUpdate({ text: "search query", chatId: "cf_2" })),
    }),
  );
  assert.equal(inlineRes.status, 200);
  assert.equal(bot.lastCall.payload.text, "inline:search query");

  // Metrics (after webhook traffic recorded)
  const mRes = await handler.fetch(new Request("https://bot.example.com/metrics"));
  assert.equal(mRes.status, 200);
  assert.match(await mRes.text(), /rubixo_api_requests_total/);

  // Example worker.js health smoke test
  const exRes = await workerHandler.fetch(new Request("https://example.workers.dev/health"), {
    RUBIKA_BOT_TOKEN: "TEST_TOKEN",
  });
  assert.equal(exRes.status, 200);
  const exJson = await exRes.json();
  assert.equal(exJson.ok, true);
});

import {
  AccountClient,
  BasePlugin,
  Markdown,
  PluginManager,
  RubikaCrypto,
  RubinoClient,
  Scheduler,
  StringSession,
} from "../src/index.js";

test("RubikaCrypto: decodeAuth, passphrase, AES-256-CBC roundtrip & RSA-PKCS1v1.5 signing", async () => {
  const auth = RubikaCrypto.secret(32);
  assert.equal(auth.length, 32);
  const decoded = RubikaCrypto.decodeAuth(auth);
  assert.equal(decoded.length, 32);
  const key = RubikaCrypto.passphrase(auth);
  assert.equal(key.length, 32);

  const enc = await RubikaCrypto.encrypt({ hello: "rubixo", ok: true }, key);
  const dec = await RubikaCrypto.decrypt(enc, key);
  assert.deepEqual(dec, { hello: "rubixo", ok: true });

  const { publicKey, privateKeyPem } = await RubikaCrypto.createKeys(2048);
  assert.ok(publicKey.length > 100);
  const sig = await RubikaCrypto.sign(privateKeyPem, enc);
  assert.ok(sig.length > 100);
});

test("StringSession & Markdown UTF-16 metadata parser", () => {
  const s = new StringSession().insert({ phoneNumber: "989120000000", auth: "a".repeat(32), guid: "u0_1" });
  const encoded = s.toString();
  const restored = new StringSession(encoded);
  assert.equal(restored.information()[0], "989120000000");

  const parsed = Markdown.toMetadata("Hi **Bold** and `code` [Ali](u0_1) [Site](https://oryvex.top)");
  assert.equal(parsed.text, "Hi Bold and code Ali Site");
  assert.equal(parsed.metadata.meta_data_parts.length, 4);
  assert.equal(parsed.metadata.meta_data_parts[0].type, "Bold");
  assert.equal(parsed.metadata.meta_data_parts[2].type, "MentionText");
  assert.equal(parsed.metadata.meta_data_parts[3].type, "Link");
});

test("Scheduler, PluginManager & bot.ask() interactive conversation", async () => {
  let hits = 0;
  const sched = new Scheduler();
  sched.once({ delaySeconds: 0.01, name: "quick" }, () => { hits++; });
  sched.start();
  await new Promise((r) => setTimeout(r, 40));
  sched.stop();
  assert.equal(hits, 1);

  const bot = new FakeBot();
  const pm = new PluginManager(bot);
  class EchoPlugin extends BasePlugin {
    constructor() { super("echo", "1.0.0"); }
    install(b) { b.command("plug", (ctx) => ctx.reply("from-plugin")); }
  }
  pm.register(new EchoPlugin());
  assert.deepEqual(pm.list(), ["echo"]);
  await bot.processUpdate(makeUpdate({ text: "/plug", chatId: "p1" }));
  assert.equal(bot.lastCall.payload.text, "from-plugin");

  // bot.ask() test
  const askPromise = bot.ask("ask_chat", "What is your name?", { timeoutMs: 2000 });
  await new Promise((r) => setTimeout(r, 10));
  await bot.processUpdate(makeUpdate({ text: "Muvixo", chatId: "ask_chat" }));
  const answerCtx = await askPromise;
  assert.equal(answerCtx.text, "Muvixo");
});

test("AccountClient & RubinoClient encrypted request/response roundtrip", async () => {
  const auth = RubikaCrypto.secret(32);
  const key = RubikaCrypto.passphrase(auth);
  const calls = [];

  const account = new AccountClient({
    auth,
    apiUrl: "https://messengerg2c1.iranlms.ir/",
    fetchImpl: async (url, init) => {
      const body = JSON.parse(init.body);
      const inner = await RubikaCrypto.decrypt(body.data_enc, key);
      calls.push({ url, method: inner.method, input: inner.input });
      const dataEnc = await RubikaCrypto.encrypt({ status: "OK", data: { ok: true, method: inner.method } }, key);
      return new Response(JSON.stringify({ data_enc: dataEnc }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    },
  });

  const sent = await account.sendMessage("u0_target", "Hello **Rubika**!");
  assert.equal(sent.method, "sendMessage");
  assert.equal(calls[0].input.text, "Hello Rubika!");
  assert.equal(calls[0].input.metadata.meta_data_parts[0].type, "Bold");

  const rubino = new RubinoClient(account);
  const profiles = await rubino.getProfileList({ limit: 5 });
  assert.equal(profiles.method, "getProfileList");
  assert.equal(calls[1].url, "https://rubino1.iranlms.ir/");
});

import http from "node:http";
import net from "node:net";
import {
  ProxyPool,
  buildHttpConnect,
  buildSocks4aConnect,
  buildSocks5Auth,
  buildSocks5Connect,
  buildSocks5Greeting,
  createProxyFetch,
  parseProxyUrl,
} from "../src/index.js";

test("Proxy URL parser & wire protocol builders (SOCKS4a / SOCKS5 / HTTP CONNECT / Relay)", () => {
  const s5 = parseProxyUrl("socks5://alice:pass123@1.2.3.4:1080");
  assert.equal(s5.protocol, "socks5");
  assert.equal(s5.username, "alice");
  assert.equal(s5.password, "pass123");
  assert.equal(s5.port, 1080);

  const s4 = parseProxyUrl("socks4a://1.2.3.4:1081");
  assert.equal(s4.protocol, "socks4a");

  const rel = parseProxyUrl("relay+https://relay.example.ir/?secret=xyz");
  assert.equal(rel.protocol, "relay");
  assert.equal(rel.secret, "xyz");

  assert.deepEqual(Array.from(buildSocks5Greeting(true)), [5, 2, 0, 2]);
  assert.equal(buildSocks5Auth("u", "p")[0], 1);
  assert.equal(buildSocks5Connect("botapi.rubika.ir", 443)[3], 3);
  assert.equal(buildSocks4aConnect("botapi.rubika.ir", 443)[7], 1);
  assert.match(new TextDecoder().decode(buildHttpConnect("botapi.rubika.ir", 443, "u", "p")), /Proxy-Authorization: Basic/);
});

test("Real local TCP SOCKS5 (with auth), SOCKS4a, HTTP CONNECT & HTTPS Relay + Failover Pool", async () => {
  // Spin up a local mock Rubika HTTP target server
  const targetServer = http.createServer((req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ status: "OK", data: { path: req.url, via: "target" } }));
  });
  await new Promise((r) => targetServer.listen(0, "127.0.0.1", r));
  const targetPort = targetServer.address().port;

  // 1. Local mock SOCKS5 server with username/password auth (RFC 1928 + 1929)
  const socks5Server = net.createServer((client) => {
    let stage = 0;
    let upstream = null;
    client.on("data", (chunk) => {
      if (stage === 0) {
        // Greeting -> require user/pass (0x02)
        client.write(Buffer.from([0x05, 0x02]));
        stage = 1;
      } else if (stage === 1) {
        // Auth -> accept (0x01, 0x00)
        client.write(Buffer.from([0x01, 0x00]));
        stage = 2;
      } else if (stage === 2) {
        // CONNECT -> connect to targetServer and reply success
        upstream = net.connect({ host: "127.0.0.1", port: targetPort }, () => {
          client.write(Buffer.from([0x05, 0x00, 0x00, 0x01, 127, 0, 0, 1, 0, 0]));
          stage = 3;
          upstream.pipe(client);
        });
      } else if (upstream) {
        upstream.write(chunk);
      }
    });
  });
  await new Promise((r) => socks5Server.listen(0, "127.0.0.1", r));
  const socks5Port = socks5Server.address().port;

  // 2. Local mock SOCKS4a server
  const socks4Server = net.createServer((client) => {
    let stage = 0;
    let upstream = null;
    client.on("data", (chunk) => {
      if (stage === 0) {
        upstream = net.connect({ host: "127.0.0.1", port: targetPort }, () => {
          client.write(Buffer.from([0x00, 0x5a, 0, 0, 127, 0, 0, 1]));
          stage = 1;
          upstream.pipe(client);
        });
      } else if (upstream) {
        upstream.write(chunk);
      }
    });
  });
  await new Promise((r) => socks4Server.listen(0, "127.0.0.1", r));
  const socks4Port = socks4Server.address().port;

  // 3. Local mock HTTP CONNECT server
  const httpProxyServer = net.createServer((client) => {
    let stage = 0;
    let upstream = null;
    client.on("data", (chunk) => {
      if (stage === 0) {
        upstream = net.connect({ host: "127.0.0.1", port: targetPort }, () => {
          client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
          stage = 1;
          upstream.pipe(client);
        });
      } else if (upstream) {
        upstream.write(chunk);
      }
    });
  });
  await new Promise((r) => httpProxyServer.listen(0, "127.0.0.1", r));
  const httpProxyPort = httpProxyServer.address().port;

  try {
    // Test SOCKS5 via BotClient({ proxy })
    const botS5 = new BotClient("TOK", {
      baseUrl: `http://127.0.0.1:${targetPort}`,
      proxy: `socks5://user:pass@127.0.0.1:${socks5Port}`,
    });
    const r5 = await botS5.getMe();
    assert.equal(r5.via, "target");

    // Test SOCKS4a
    const f4 = createProxyFetch(`socks4a://127.0.0.1:${socks4Port}`);
    const r4 = await (await f4(`http://127.0.0.1:${targetPort}/v3/TOK/getMe`, { method: "POST", body: "{}" })).json();
    assert.equal(r4.data.via, "target");

    // Test HTTP CONNECT
    const fHttp = createProxyFetch(`http://u:p@127.0.0.1:${httpProxyPort}`);
    const rHttp = await (await fHttp(`http://127.0.0.1:${targetPort}/v3/TOK/getMe`, { method: "POST", body: "{}" })).json();
    assert.equal(rHttp.data.via, "target");

    // Test ProxyPool failover (first proxy dead port -> seamlessly falls over to live SOCKS5)
    const pool = new ProxyPool([
      "socks5://127.0.0.1:1",
      `socks5://user:pass@127.0.0.1:${socks5Port}`,
    ]);
    const rFailover = await (await pool.fetch(`http://127.0.0.1:${targetPort}/v3/TOK/getMe`, { method: "POST", body: "{}" })).json();
    assert.equal(rFailover.data.via, "target");

    // Test HTTPS Relay mode
    let relayGotTarget = null;
    const fRelay = createProxyFetch(
      { type: "relay", url: "https://relay.example.ir", secret: "s3cr3t" },
      {
        fetchImpl: async (_url, init) => {
          relayGotTarget = init.headers.get("x-rubixo-target");
          assert.equal(init.headers.get("x-rubixo-relay-secret"), "s3cr3t");
          return new Response(JSON.stringify({ status: "OK", data: { relayed: true } }), { status: 200 });
        },
      },
    );
    const rRel = await (await fRelay("https://botapi.rubika.ir/v3/TOK/getMe")).json();
    assert.equal(rRel.data.relayed, true);
    assert.equal(relayGotTarget, "https://botapi.rubika.ir/v3/TOK/getMe");
  } finally {
    socks5Server.close();
    socks4Server.close();
    httpProxyServer.close();
    targetServer.close();
  }
});
