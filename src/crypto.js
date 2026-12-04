/**
 * Pure Web-Standard Rubika Protocol Cryptography (Node.js 18+ & Cloudflare Workers).
 * Zero external dependencies — uses `globalThis.crypto.subtle` (with Node 18 `node:crypto` fallback).
 */

const te = new TextEncoder();
const td = new TextDecoder();
const AES_IV = new Uint8Array(16); // 16 zero bytes matching Rubika protocol

let _cachedCrypto = globalThis.crypto || null;

async function getWebCrypto() {
  if (_cachedCrypto?.subtle) return _cachedCrypto;
  const mod = await import("node:crypto");
  _cachedCrypto = mod.webcrypto;
  return _cachedCrypto;
}

function bytesToBase64(bytes) {
  let binary = "";
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const chunk = 0x8000;
  for (let i = 0; i < arr.length; i += chunk) {
    binary += String.fromCharCode(...arr.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64) {
  const norm = String(b64).replace(/-/g, "+").replace(/_/g, "/");
  const pad = norm.length % 4 === 0 ? "" : "=".repeat(4 - (norm.length % 4));
  const binary = atob(norm + pad);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function pemToDer(pem) {
  const b64 = String(pem)
    .replace(/-----BEGIN [^-]+-----/g, "")
    .replace(/-----END [^-]+-----/g, "")
    .replace(/\s+/g, "");
  return base64ToBytes(b64);
}

function derToPem(der, label) {
  const b64 = bytesToBase64(der);
  const lines = b64.match(/.{1,64}/g) || [];
  return `-----BEGIN ${label}-----\n${lines.join("\n")}\n-----END ${label}-----`;
}

export class RubikaCrypto {
  static AES_IV = AES_IV;

  static decodeAuth(auth) {
    let out = "";
    for (let i = 0; i < auth.length; i++) {
      const code = auth.charCodeAt(i);
      if (code >= 97 && code <= 122) {
        out += String.fromCharCode(((32 - (code - 97)) % 26) + 97);
      } else if (code >= 65 && code <= 90) {
        out += String.fromCharCode(((29 - (code - 65)) % 26) + 65);
      } else if (code >= 48 && code <= 57) {
        out += String.fromCharCode(((13 - (code - 48)) % 10) + 48);
      } else {
        out += auth[i];
      }
    }
    return out;
  }

  static passphrase(auth) {
    if (typeof auth !== "string" || auth.length !== 32) {
      throw new RangeError("auth length must be exactly 32 characters");
    }
    const c0 = auth.slice(0, 8);
    const c1 = auth.slice(8, 16);
    const c2 = auth.slice(16, 24);
    const c3 = auth.slice(24, 32);
    const reordered = c2 + c0 + c3 + c1;
    let out = "";
    for (let i = 0; i < reordered.length; i++) {
      const ch = reordered.charCodeAt(i);
      out += String.fromCharCode((((ch - 97 + 9) % 26) + 26) % 26 + 97);
    }
    return out;
  }

  static secret(length = 32) {
    const bytes = new Uint8Array(length);
    if (_cachedCrypto?.getRandomValues) {
      _cachedCrypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    let out = "";
    for (let i = 0; i < length; i++) {
      out += String.fromCharCode(97 + (bytes[i] % 26));
    }
    return out;
  }

  static async encrypt(data, key) {
    const wc = await getWebCrypto();
    const plain = typeof data === "string" ? data : JSON.stringify(data);
    const cryptoKey = await wc.subtle.importKey("raw", te.encode(key), { name: "AES-CBC" }, false, ["encrypt"]);
    const encrypted = await wc.subtle.encrypt({ name: "AES-CBC", iv: AES_IV }, cryptoKey, te.encode(plain));
    return bytesToBase64(new Uint8Array(encrypted));
  }

  static async decrypt(data, key) {
    const wc = await getWebCrypto();
    const cryptoKey = await wc.subtle.importKey("raw", te.encode(key), { name: "AES-CBC" }, false, ["decrypt"]);
    const decrypted = await wc.subtle.decrypt({ name: "AES-CBC", iv: AES_IV }, cryptoKey, base64ToBytes(data));
    return JSON.parse(td.decode(decrypted));
  }

  static async createKeys(modulusLength = 2048) {
    const wc = await getWebCrypto();
    const keyPair = await wc.subtle.generateKey(
      {
        name: "RSASSA-PKCS1-v1_5",
        modulusLength,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: "SHA-256",
      },
      true,
      ["sign", "verify"],
    );
    const spki = new Uint8Array(await wc.subtle.exportKey("spki", keyPair.publicKey));
    const pkcs8 = new Uint8Array(await wc.subtle.exportKey("pkcs8", keyPair.privateKey));
    const publicPem = derToPem(spki, "PUBLIC KEY");
    const privateKeyPem = derToPem(pkcs8, "PRIVATE KEY");
    const publicKey = RubikaCrypto.decodeAuth(bytesToBase64(te.encode(publicPem)));
    return { publicKey, privateKeyPem, publicPem };
  }

  static async sign(privateKeyPem, data) {
    const wc = await getWebCrypto();
    const key = await wc.subtle.importKey(
      "pkcs8",
      pemToDer(privateKeyPem),
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const sig = await wc.subtle.sign("RSASSA-PKCS1-v1_5", key, te.encode(String(data)));
    return bytesToBase64(new Uint8Array(sig));
  }

  static async decryptRsaOaep(privateKeyPem, base64Ciphertext, hash = "SHA-1") {
    const wc = await getWebCrypto();
    const key = await wc.subtle.importKey(
      "pkcs8",
      pemToDer(privateKeyPem),
      { name: "RSA-OAEP", hash },
      false,
      ["decrypt"],
    );
    const plain = await wc.subtle.decrypt({ name: "RSA-OAEP" }, key, base64ToBytes(base64Ciphertext));
    return td.decode(plain);
  }
}
