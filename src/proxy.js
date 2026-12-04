/**
 * Universal Zero-Dependency Proxy Transport for Rubixo.js (Node.js 18+ & Cloudflare Workers).
 *
 * Supports:
 *   - SOCKS5 / SOCKS5h (`socks5://[user:pass@]host:port`, `socks5h://...`) — RFC 1928 + RFC 1929 auth
 *   - SOCKS4 / SOCKS4a (`socks4://[user@]host:port`, `socks4a://...`) — remote DNS resolution
 *   - HTTP / HTTPS CONNECT (`http://[user:pass@]host:port`, `https://...`) — Proxy-Authorization Basic
 *   - HTTPS Relay (`relay+https://your-relay.example.com`, `relay+http://...`, or `{ type: "relay", url, secret }`)
 *   - Multi-proxy automatic failover (`ProxyPool` or array of proxy URLs)
 *
 * Runtime engines:
 *   - Node.js 18+: uses built-in `node:net` + `node:tls`
 *   - Cloudflare Workers: uses built-in `cloudflare:sockets` (`connect` + `startTls`) for TCP proxies,
 *     and native `fetch()` for HTTPS Relay mode.
 */

const te = new TextEncoder();
const td = new TextDecoder();

export function parseProxyUrl(input) {
  if (!input) return null;
  if (typeof input === "object" && input.type) {
    if (input.type === "relay") {
      return {
        protocol: "relay",
        url: String(input.url).replace(/\/+$/, ""),
        secret: input.secret || null,
        headerName: input.headerName || "x-rubixo-relay-secret",
      };
    }
    return input;
  }

  const raw = String(input).trim();
  if (raw.startsWith("relay+http://") || raw.startsWith("relay+https://")) {
    const cleanUrl = raw.slice("relay+".length);
    const u = new URL(cleanUrl);
    const secret = u.searchParams.get("secret") || (u.password ? decodeURIComponent(u.password) : null);
    u.searchParams.delete("secret");
    u.username = "";
    u.password = "";
    return {
      protocol: "relay",
      url: u.toString().replace(/\/+$/, ""),
      secret,
      headerName: "x-rubixo-relay-secret",
    };
  }

  const u = new URL(raw);
  const proto = u.protocol.replace(/:$/, "").toLowerCase();
  const defaultPort =
    proto === "http" ? 8080 : proto === "https" ? 443 : 1080;

  if (!["http", "https", "socks4", "socks4a", "socks5", "socks5h"].includes(proto)) {
    throw new TypeError(`Unsupported proxy protocol: ${proto}`);
  }

  return {
    protocol: proto,
    host: u.hostname.replace(/^\[|\]$/g, ""),
    port: u.port ? Number(u.port) : defaultPort,
    username: u.username ? decodeURIComponent(u.username) : "",
    password: u.password ? decodeURIComponent(u.password) : "",
    raw,
  };
}

// ---- Wire Protocol Builders (RFC 1928 / RFC 1929 / SOCKS4a / HTTP CONNECT) ----

export function buildSocks5Greeting(hasAuth = false) {
  return hasAuth ? new Uint8Array([0x05, 0x02, 0x00, 0x02]) : new Uint8Array([0x05, 0x01, 0x00]);
}

export function buildSocks5Auth(username, password) {
  const u = te.encode(username);
  const p = te.encode(password);
  const out = new Uint8Array(3 + u.length + p.length);
  out[0] = 0x01;
  out[1] = u.length;
  out.set(u, 2);
  out[2 + u.length] = p.length;
  out.set(p, 3 + u.length);
  return out;
}

export function buildSocks5Connect(targetHost, targetPort) {
  const isIPv4 = /^(\d{1,3}\.){3}\d{1,3}$/.test(targetHost);
  if (isIPv4) {
    const parts = targetHost.split(".").map(Number);
    return new Uint8Array([
      0x05, 0x01, 0x00, 0x01,
      parts[0], parts[1], parts[2], parts[3],
      (targetPort >> 8) & 0xff, targetPort & 0xff,
    ]);
  }
  const hostBytes = te.encode(targetHost);
  const out = new Uint8Array(4 + 1 + hostBytes.length + 2);
  out[0] = 0x05; // VER
  out[1] = 0x01; // CMD CONNECT
  out[2] = 0x00; // RSV
  out[3] = 0x03; // ATYP DOMAINNAME
  out[4] = hostBytes.length;
  out.set(hostBytes, 5);
  out[5 + hostBytes.length] = (targetPort >> 8) & 0xff;
  out[6 + hostBytes.length] = targetPort & 0xff;
  return out;
}

export function buildSocks4aConnect(targetHost, targetPort, userId = "") {
  const userBytes = te.encode(userId);
  const isIPv4 = /^(\d{1,3}\.){3}\d{1,3}$/.test(targetHost);
  if (isIPv4) {
    const ip = targetHost.split(".").map(Number);
    const out = new Uint8Array(8 + userBytes.length + 1);
    out[0] = 0x04;
    out[1] = 0x01;
    out[2] = (targetPort >> 8) & 0xff;
    out[3] = targetPort & 0xff;
    out.set(ip, 4);
    out.set(userBytes, 8);
    out[8 + userBytes.length] = 0x00;
    return out;
  }
  // SOCKS4a: IP 0.0.0.1 + userid\0 + host\0
  const hostBytes = te.encode(targetHost);
  const out = new Uint8Array(8 + userBytes.length + 1 + hostBytes.length + 1);
  out[0] = 0x04;
  out[1] = 0x01;
  out[2] = (targetPort >> 8) & 0xff;
  out[3] = targetPort & 0xff;
  out.set([0x00, 0x00, 0x00, 0x01], 4);
  out.set(userBytes, 8);
  out[8 + userBytes.length] = 0x00;
  out.set(hostBytes, 9 + userBytes.length);
  out[9 + userBytes.length + hostBytes.length] = 0x00;
  return out;
}

export function buildHttpConnect(targetHost, targetPort, username = "", password = "") {
  const lines = [
    `CONNECT ${targetHost}:${targetPort} HTTP/1.1`,
    `Host: ${targetHost}:${targetPort}`,
    "Proxy-Connection: Keep-Alive",
  ];
  if (username || password) {
    const token = btoa(`${username}:${password}`);
    lines.push(`Proxy-Authorization: Basic ${token}`);
  }
  return te.encode(`${lines.join("\r\n")}\r\n\r\n`);
}

// ---- Stream Reader Utility ----

function concatBytes(a, b) {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

function findSequence(buf, seq) {
  outer: for (let i = 0; i <= buf.length - seq.length; i++) {
    for (let j = 0; j < seq.length; j++) {
      if (buf[i + j] !== seq[j]) continue outer;
    }
    return i;
  }
  return -1;
}

function decodeChunked(bodyBytes) {
  const chunks = [];
  let pos = 0;
  const crlf = new Uint8Array([13, 10]);
  while (pos < bodyBytes.length) {
    const idx = findSequence(bodyBytes.subarray(pos), crlf);
    if (idx === -1) break;
    const sizeHex = td.decode(bodyBytes.subarray(pos, pos + idx)).split(";")[0].trim();
    const size = Number.parseInt(sizeHex, 16);
    if (!Number.isFinite(size) || size === 0) break;
    pos += idx + 2;
    chunks.push(bodyBytes.subarray(pos, pos + size));
    pos += size + 2;
  }
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

function parseHttpResponse(rawBytes) {
  const sep = new Uint8Array([13, 10, 13, 10]);
  const headerEnd = findSequence(rawBytes, sep);
  if (headerEnd === -1) throw new Error("Malformed HTTP response from proxy tunnel");
  const headerText = td.decode(rawBytes.subarray(0, headerEnd));
  const lines = headerText.split("\r\n");
  const statusMatch = lines[0].match(/^HTTP\/\d\.\d\s+(\d{3})\s*(.*)$/i);
  if (!statusMatch) throw new Error(`Invalid HTTP status line: ${lines[0]}`);
  const status = Number(statusMatch[1]);
  const statusText = statusMatch[2] || "";
  const headers = new Headers();
  for (let i = 1; i < lines.length; i++) {
    const colon = lines[i].indexOf(":");
    if (colon > 0) {
      headers.append(lines[i].slice(0, colon).trim(), lines[i].slice(colon + 1).trim());
    }
  }
  let body = rawBytes.subarray(headerEnd + 4);
  if ((headers.get("transfer-encoding") || "").toLowerCase().includes("chunked")) {
    body = decodeChunked(body);
  }
  return new Response(body, { status, statusText, headers });
}

async function normalizeBody(body) {
  if (body == null) return { bytes: new Uint8Array(0), contentType: null };
  if (typeof body === "string") return { bytes: te.encode(body), contentType: null };
  if (body instanceof Uint8Array) return { bytes: body, contentType: null };
  if (body instanceof ArrayBuffer) return { bytes: new Uint8Array(body), contentType: null };
  if (typeof FormData !== "undefined" && body instanceof FormData) {
    const tmp = new Response(body);
    return {
      bytes: new Uint8Array(await tmp.arrayBuffer()),
      contentType: tmp.headers.get("content-type"),
    };
  }
  if (typeof Blob !== "undefined" && body instanceof Blob) {
    return { bytes: new Uint8Array(await body.arrayBuffer()), contentType: body.type || null };
  }
  return { bytes: te.encode(String(body)), contentType: null };
}

function buildHttpRequestBytes(targetUrl, init, bodyBytes, inferredContentType) {
  const method = (init?.method || "GET").toUpperCase();
  const headers = new Headers(init?.headers || {});
  if (!headers.has("host")) headers.set("host", targetUrl.host);
  if (!headers.has("connection")) headers.set("connection", "close");
  if (!headers.has("accept-encoding")) headers.set("accept-encoding", "identity");
  if (inferredContentType && !headers.has("content-type")) {
    headers.set("content-type", inferredContentType);
  }
  if (bodyBytes.length > 0 && !headers.has("content-length")) {
    headers.set("content-length", String(bodyBytes.length));
  }

  let head = `${method} ${targetUrl.pathname}${targetUrl.search} HTTP/1.1\r\n`;
  for (const [k, v] of headers.entries()) {
    head += `${k}: ${v}\r\n`;
  }
  head += "\r\n";
  return concatBytes(te.encode(head), bodyBytes);
}

// ---- Generic Handshake Runner over a { readExact, readUntil, write } channel ----

async function performProxyHandshake(channel, proxy, targetHost, targetPort) {
  if (proxy.protocol === "socks5" || proxy.protocol === "socks5h") {
    const hasAuth = Boolean(proxy.username || proxy.password);
    await channel.write(buildSocks5Greeting(hasAuth));
    const greet = await channel.readExact(2);
    if (greet[0] !== 0x05) throw new Error(`Invalid SOCKS5 version: ${greet[0]}`);
    if (greet[1] === 0xff) throw new Error("SOCKS5 proxy rejected authentication methods");
    if (greet[1] === 0x02) {
      await channel.write(buildSocks5Auth(proxy.username, proxy.password));
      const authRes = await channel.readExact(2);
      if (authRes[1] !== 0x00) throw new Error("SOCKS5 username/password authentication failed");
    }
    await channel.write(buildSocks5Connect(targetHost, targetPort));
    const head = await channel.readExact(4);
    if (head[0] !== 0x05 || head[1] !== 0x00) {
      throw new Error(`SOCKS5 CONNECT failed with reply code 0x${head[1].toString(16)}`);
    }
    if (head[3] === 0x01) await channel.readExact(6);
    else if (head[3] === 0x04) await channel.readExact(18);
    else if (head[3] === 0x03) {
      const len = (await channel.readExact(1))[0];
      await channel.readExact(len + 2);
    }
    return;
  }

  if (proxy.protocol === "socks4" || proxy.protocol === "socks4a") {
    await channel.write(buildSocks4aConnect(targetHost, targetPort, proxy.username));
    const res = await channel.readExact(8);
    if (res[1] !== 0x5a) {
      throw new Error(`SOCKS4/4a CONNECT rejected with status 0x${res[1].toString(16)}`);
    }
    return;
  }

  if (proxy.protocol === "http" || proxy.protocol === "https") {
    await channel.write(buildHttpConnect(targetHost, targetPort, proxy.username, proxy.password));
    const headerBytes = await channel.readUntil(new Uint8Array([13, 10, 13, 10]));
    const statusLine = td.decode(headerBytes).split("\r\n")[0] || "";
    if (!/^HTTP\/\d\.\d\s+200\b/i.test(statusLine)) {
      throw new Error(`HTTP CONNECT proxy failed: ${statusLine}`);
    }
  }
}

// ---- Node.js 18+ Raw TCP/TLS Transport ----

async function nodeTunnelFetch(proxy, url, init = {}) {
  const net = await import("node:net");
  const tls = await import("node:tls");

  const targetUrl = new URL(url);
  const isTargetTls = targetUrl.protocol === "https:";
  const targetPort = targetUrl.port ? Number(targetUrl.port) : isTargetTls ? 443 : 80;
  const { bytes: bodyBytes, contentType } = await normalizeBody(init.body);
  const reqBytes = buildHttpRequestBytes(targetUrl, init, bodyBytes, contentType);

  let rawSock = await new Promise((resolve, reject) => {
    const s =
      proxy.protocol === "https"
        ? tls.connect({ host: proxy.host, port: proxy.port, servername: proxy.host })
        : net.connect({ host: proxy.host, port: proxy.port });
    const onErr = (e) => reject(e);
    s.once("error", onErr);
    s.once(proxy.protocol === "https" ? "secureConnect" : "connect", () => {
      s.off("error", onErr);
      resolve(s);
    });
  });

  const onAbort = () => rawSock.destroy(new Error("Aborted"));
  if (init.signal) {
    if (init.signal.aborted) {
      rawSock.destroy();
      const err = new Error("Aborted");
      err.name = "AbortError";
      throw err;
    }
    init.signal.addEventListener("abort", onAbort, { once: true });
  }

  let buf = new Uint8Array(0);
  let waiter = null;
  let sockErr = null;
  let sockEnded = false;

  const attachListeners = (sock) => {
    sock.on("data", (chunk) => {
      buf = concatBytes(buf, new Uint8Array(chunk));
      if (waiter) {
        const w = waiter;
        waiter = null;
        w.resolve();
      }
    });
    sock.on("error", (e) => {
      sockErr = e;
      if (waiter) {
        const w = waiter;
        waiter = null;
        w.reject(e);
      }
    });
    sock.on("end", () => {
      sockEnded = true;
      if (waiter) {
        const w = waiter;
        waiter = null;
        w.resolve();
      }
    });
  };

  const waitMore = () =>
    new Promise((resolve, reject) => {
      if (sockErr) return reject(sockErr);
      if (sockEnded) return resolve();
      waiter = { resolve, reject };
    });

  const channel = {
    async write(data) {
      await new Promise((resolve, reject) => rawSock.write(data, (e) => (e ? reject(e) : resolve())));
    },
    async readExact(n) {
      while (buf.length < n) {
        if (sockEnded) throw new Error("Proxy closed connection prematurely");
        await waitMore();
      }
      const out = buf.subarray(0, n);
      buf = buf.subarray(n);
      return out;
    },
    async readUntil(seq) {
      while (true) {
        const idx = findSequence(buf, seq);
        if (idx !== -1) {
          const end = idx + seq.length;
          const out = buf.subarray(0, end);
          buf = buf.subarray(end);
          return out;
        }
        if (sockEnded) throw new Error("Proxy closed connection before handshake completed");
        await waitMore();
      }
    },
  };

  attachListeners(rawSock);

  try {
    await performProxyHandshake(channel, proxy, targetUrl.hostname, targetPort);

    // Upgrade to TLS if target is HTTPS
    if (isTargetTls) {
      rawSock.removeAllListeners("data");
      rawSock.removeAllListeners("error");
      rawSock.removeAllListeners("end");
      const tlsSock = await new Promise((resolve, reject) => {
        const s = tls.connect({
          socket: rawSock,
          servername: targetUrl.hostname,
          rejectUnauthorized: init.rejectUnauthorized ?? true,
        });
        const onErr = (e) => reject(e);
        s.once("error", onErr);
        s.once("secureConnect", () => {
          s.off("error", onErr);
          resolve(s);
        });
      });
      rawSock = tlsSock;
      sockEnded = false;
      attachListeners(rawSock);
    }

    await channel.write(reqBytes);

    while (!sockEnded) {
      await waitMore();
    }
    return parseHttpResponse(buf);
  } finally {
    if (init.signal) init.signal.removeEventListener("abort", onAbort);
    rawSock.destroy();
  }
}

// ---- Cloudflare Workers `cloudflare:sockets` Raw TCP/TLS Transport ----

async function cloudflareTunnelFetch(proxy, url, init = {}) {
  const { connect } = await import("cloudflare:sockets");
  const targetUrl = new URL(url);
  const isTargetTls = targetUrl.protocol === "https:";
  const targetPort = targetUrl.port ? Number(targetUrl.port) : isTargetTls ? 443 : 80;
  const { bytes: bodyBytes, contentType } = await normalizeBody(init.body);
  const reqBytes = buildHttpRequestBytes(targetUrl, init, bodyBytes, contentType);

  let socket = connect(
    { hostname: proxy.host, port: proxy.port },
    { secureTransport: isTargetTls ? "starttls" : "off", allowHalfOpen: false },
  );

  let reader = socket.readable.getReader();
  let writer = socket.writable.getWriter();
  let buf = new Uint8Array(0);

  const pull = async () => {
    const { value, done } = await reader.read();
    if (done) return false;
    if (value) buf = concatBytes(buf, value);
    return true;
  };

  const channel = {
    async write(data) {
      await writer.write(data);
    },
    async readExact(n) {
      while (buf.length < n) {
        if (!(await pull())) throw new Error("Proxy closed connection prematurely");
      }
      const out = buf.subarray(0, n);
      buf = buf.subarray(n);
      return out;
    },
    async readUntil(seq) {
      while (true) {
        const idx = findSequence(buf, seq);
        if (idx !== -1) {
          const end = idx + seq.length;
          const out = buf.subarray(0, end);
          buf = buf.subarray(end);
          return out;
        }
        if (!(await pull())) throw new Error("Proxy closed connection before handshake completed");
      }
    },
  };

  try {
    await performProxyHandshake(channel, proxy, targetUrl.hostname, targetPort);

    if (isTargetTls) {
      reader.releaseLock();
      writer.releaseLock();
      socket = socket.startTls();
      reader = socket.readable.getReader();
      writer = socket.writable.getWriter();
    }

    await writer.write(reqBytes);
    let respBuf = buf;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value) respBuf = concatBytes(respBuf, value);
    }
    return parseHttpResponse(respBuf);
  } finally {
    try { await socket.close(); } catch { /* ignore */ }
  }
}

// ---- HTTPS Relay Transport (Fastest for Cloudflare Workers & Node.js) ----

async function relayFetch(proxy, url, init = {}, baseFetch = globalThis.fetch.bind(globalThis)) {
  const headers = new Headers(init.headers || {});
  headers.set("x-rubixo-target", String(url));
  if (proxy.secret) headers.set(proxy.headerName || "x-rubixo-relay-secret", proxy.secret);
  return baseFetch(proxy.url, {
    ...init,
    headers,
  });
}

function isCloudflareRuntime() {
  return typeof WebSocketPair !== "undefined" || (typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers");
}

/**
 * Multi-proxy failover pool with automatic cooldown on failed proxies.
 */
export class ProxyPool {
  constructor(proxies, { cooldownMs = 30000, fetchImpl = null } = {}) {
    const list = Array.isArray(proxies) ? proxies : [proxies];
    this.proxies = list.map(parseProxyUrl).filter(Boolean);
    if (!this.proxies.length) throw new TypeError("ProxyPool requires at least one valid proxy URL");
    this.cooldownMs = cooldownMs;
    this._failedUntil = new Map();
    this._cursor = 0;
    this._baseFetch = fetchImpl || globalThis.fetch.bind(globalThis);
  }

  _pickCandidates() {
    const now = Date.now();
    const healthy = [];
    const cooling = [];
    for (let i = 0; i < this.proxies.length; i++) {
      const idx = (this._cursor + i) % this.proxies.length;
      const p = this.proxies[idx];
      const until = this._failedUntil.get(idx) || 0;
      if (until <= now) healthy.push({ idx, p });
      else cooling.push({ idx, p });
    }
    this._cursor = (this._cursor + 1) % this.proxies.length;
    return [...healthy, ...cooling];
  }

  async fetch(url, init = {}) {
    const candidates = this._pickCandidates();
    let lastErr;
    for (const { idx, p } of candidates) {
      try {
        if (p.protocol === "relay") {
          return await relayFetch(p, url, init, this._baseFetch);
        }
        if (isCloudflareRuntime()) {
          return await cloudflareTunnelFetch(p, url, init);
        }
        return await nodeTunnelFetch(p, url, init);
      } catch (err) {
        lastErr = err;
        this._failedUntil.set(idx, Date.now() + this.cooldownMs);
      }
    }
    throw lastErr;
  }
}

/**
 * Creates a drop-in Web `fetch(url, init)` function routed through a proxy or failover list.
 */
export function createProxyFetch(proxyOrList, options = {}) {
  const pool = proxyOrList instanceof ProxyPool ? proxyOrList : new ProxyPool(proxyOrList, options);
  return (url, init) => pool.fetch(url, init);
}
