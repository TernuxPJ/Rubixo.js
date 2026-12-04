/**
 * Full Rubika User Account Client for Node.js 18+ and Cloudflare Workers.
 * Uses pure Web Crypto (AES-256-CBC + RSASSA-PKCS1-v1_5) and Web Fetch.
 */

import { RubikaCrypto } from "./crypto.js";
import { RubixoApiError, RubixoNetworkError, RubixoTimeoutError } from "./errors.js";
import { Markdown } from "./markdown.js";
import { StringSession } from "./session.js";
import { createProxyFetch } from "./proxy.js";

const DEFAULT_CLIENT_META = Object.freeze({
  app_name: "Main",
  app_version: "4.4.6",
  platform: "Web",
  package: "web.rubika.ir",
  lang_code: "fa",
});

const GET_DCS_URL = "https://getdcmess.iranlms.ir/";

export class AccountClient {
  constructor({
    session = null,
    auth = null,
    privateKey = null,
    apiUrl = null,
    userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36",
    clientMeta = DEFAULT_CLIENT_META,
    timeoutMs = 20000,
    fetchImpl = null,
    proxy = null,
  } = {}) {
    this.session = session instanceof StringSession ? session : session ? new StringSession(session) : null;
    const info = this.session?.information();
    this.phoneNumber = info?.[0] || null;
    this.auth = auth || info?.[1] || null;
    this.guid = info?.[2] || null;
    this.userAgent = info?.[3] || userAgent;
    this.privateKey = privateKey || info?.[4] || null;
    this.apiUrl = apiUrl;
    this.clientMeta = { ...DEFAULT_CLIENT_META, ...clientMeta };
    this.timeoutMs = timeoutMs;
    this.proxy = proxy;
    this._fetch = fetchImpl || (proxy ? createProxyFetch(proxy) : globalThis.fetch.bind(globalThis));
    this._key = this.auth ? RubikaCrypto.passphrase(this.auth) : null;
  }

  async discoverEndpoint() {
    if (this.apiUrl) return this.apiUrl;
    const res = await this._rawPost(GET_DCS_URL, {
      api_version: "4",
      client: this.clientMeta,
      method: "getDCs",
    });
    const defaultApi = res?.data?.default_api_urls?.[0] || Object.values(res?.data?.API || {})[0];
    if (!defaultApi) throw new RubixoNetworkError("Unable to discover Rubika API datacenter URL");
    this.apiUrl = defaultApi.endsWith("/") ? defaultApi : `${defaultApi}/`;
    return this.apiUrl;
  }

  async _rawPost(url, body) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const resp = await this._fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": this.userAgent,
          Origin: "https://web.rubika.ir",
          Referer: "https://web.rubika.ir/",
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      return await resp.json();
    } catch (err) {
      if (err?.name === "AbortError") {
        throw new RubixoTimeoutError(`AccountClient request timed out after ${this.timeoutMs}ms`, {
          timeoutMs: this.timeoutMs,
          cause: err,
        });
      }
      throw new RubixoNetworkError(`AccountClient network error: ${err?.message || err}`, { cause: err });
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Executes any encrypted Rubika Account API v6 method.
   */
  async call(method, input = {}, { tmpSession = false, url = null, apiVersion = "6", client = null } = {}) {
    const endpoint = url || (await this.discoverEndpoint());
    if (!this.auth) {
      this.auth = RubikaCrypto.secret(32);
      this._key = RubikaCrypto.passphrase(this.auth);
    } else if (!this._key) {
      this._key = RubikaCrypto.passphrase(this.auth);
    }

    const innerPayload = {
      method,
      input,
      client: client || this.clientMeta,
    };

    const dataEnc = await RubikaCrypto.encrypt(innerPayload, this._key);
    const envelope = {
      api_version: String(apiVersion),
      [tmpSession ? "tmp_session" : "auth"]: tmpSession ? this.auth : RubikaCrypto.decodeAuth(this.auth),
      data_enc: dataEnc,
    };

    if (!tmpSession && this.privateKey) {
      envelope.sign = await RubikaCrypto.sign(this.privateKey, dataEnc);
    }

    const raw = await this._rawPost(endpoint, envelope);
    if (raw?.data_enc) {
      const decoded = await RubikaCrypto.decrypt(raw.data_enc, this._key);
      if (decoded?.status && decoded.status !== "OK") {
        throw new RubixoApiError(decoded.status_det || decoded.status, { method, payload: decoded });
      }
      return decoded?.data ?? decoded;
    }
    if (raw?.status && raw.status !== "OK") {
      throw new RubixoApiError(raw.status_det || raw.status, { method, payload: raw });
    }
    return raw?.data ?? raw;
  }

  // ---- Auth ----
  async sendCode(phoneNumber, passKey = null) {
    const input = { phone_number: phoneNumber, send_type: "SMS" };
    if (passKey) input.pass_key = passKey;
    return this.call("sendCode", input, { tmpSession: true });
  }

  async signIn(phoneCode, phoneNumber, phoneCodeHash) {
    const { publicKey, privateKeyPem } = await RubikaCrypto.createKeys();
    const res = await this.call(
      "signIn",
      {
        phone_code: String(phoneCode),
        phone_number: phoneNumber,
        phone_code_hash: phoneCodeHash,
        public_key: publicKey,
      },
      { tmpSession: true },
    );
    if (res?.auth) {
      const decryptedAuth = await RubikaCrypto.decryptRsaOaep(privateKeyPem, res.auth);
      this.auth = decryptedAuth;
      this._key = RubikaCrypto.passphrase(decryptedAuth);
      this.privateKey = privateKeyPem;
      this.guid = res?.user?.user_guid || this.guid;
      this.phoneNumber = phoneNumber;
      if (this.session) {
        this.session.insert({
          phoneNumber,
          auth: this.auth,
          guid: this.guid,
          userAgent: this.userAgent,
          privateKey: this.privateKey,
        });
      }
    }
    return res;
  }

  async registerDevice(deviceModel = "Rubixo.js", systemVersion = "Node/Edge") {
    return this.call("registerDevice", {
      token_type: "Web",
      token: "",
      app_version: this.clientMeta.app_version,
      lang_code: this.clientMeta.lang_code,
      system_version: systemVersion,
      device_model: deviceModel,
      device_hash: RubikaCrypto.secret(32),
      is_multi_account: false,
    });
  }

  // ---- Users, Chats, Groups & Channels ----
  getMe() { return this.call("getUserInfo", {}); }
  getUserInfo(userGuid) { return this.call("getUserInfo", { user_guid: userGuid }); }
  getGroupInfo(groupGuid) { return this.call("getGroupInfo", { group_guid: groupGuid }); }
  getChannelInfo(channelGuid) { return this.call("getChannelInfo", { channel_guid: channelGuid }); }
  getChats(startId = null) { return this.call("getChats", startId ? { start_id: startId } : {}); }
  getObjectByUsername(username) { return this.call("getObjectByUsername", { username: String(username).replace(/^@/, "") }); }
  searchGlobalObjects(searchText) { return this.call("searchGlobalObjects", { search_text: searchText }); }
  seenChats(seenList) { return this.call("seenChats", { seen_list: seenList }); }
  sendChatActivity(objectGuid, activity = "Typing") { return this.call("sendChatActivity", { object_guid: objectGuid, activity }); }
  setBlockUser(userGuid, action = "Block") { return this.call("setBlockUser", { user_guid: userGuid, action }); }
  updateProfile(fields) { return this.call("updateProfile", fields); }
  updateUsername(username) { return this.call("updateUsername", { username: String(username).replace(/^@/, "") }); }
  getMySessions() { return this.call("getMySessions", {}); }
  terminateOtherSessions() { return this.call("terminateOtherSessions", {}); }

  // ---- Messages & Polls ----
  async sendMessage(objectGuid, text, { replyToMessageId = null, parseMarkdown = true } = {}) {
    const parsed = parseMarkdown ? Markdown.toMetadata(text) : { text: String(text) };
    const input = {
      object_guid: objectGuid,
      rnd: String(Math.floor(Math.random() * 1e9)),
      text: parsed.text,
    };
    if (parsed.metadata) input.metadata = parsed.metadata;
    if (replyToMessageId) input.reply_to_message_id = String(replyToMessageId);
    return this.call("sendMessage", input);
  }

  editMessage(objectGuid, messageId, text) {
    const parsed = Markdown.toMetadata(text);
    const input = { object_guid: objectGuid, message_id: String(messageId), text: parsed.text };
    if (parsed.metadata) input.metadata = parsed.metadata;
    return this.call("editMessage", input);
  }

  deleteMessages(objectGuid, messageIds, type = "Global") {
    return this.call("deleteMessages", {
      object_guid: objectGuid,
      message_ids: (Array.isArray(messageIds) ? messageIds : [messageIds]).map(String),
      type,
    });
  }

  forwardMessages(fromObjectGuid, toObjectGuid, messageIds) {
    return this.call("forwardMessages", {
      from_object_guid: fromObjectGuid,
      to_object_guid: toObjectGuid,
      message_ids: (Array.isArray(messageIds) ? messageIds : [messageIds]).map(String),
      rnd: String(Math.floor(Math.random() * 1e9)),
    });
  }

  setPinMessage(objectGuid, messageId, action = "Pin") {
    return this.call("setPinMessage", { object_guid: objectGuid, message_id: String(messageId), action });
  }

  getMessages(objectGuid, { maxId = null, minId = null, sort = "FromMax", limit = 20 } = {}) {
    const input = { object_guid: objectGuid, sort, limit };
    if (maxId) input.max_id = maxId;
    if (minId) input.min_id = minId;
    return this.call("getMessages", input);
  }

  getMessagesById(objectGuid, messageIds) {
    return this.call("getMessagesByID", {
      object_guid: objectGuid,
      message_ids: (Array.isArray(messageIds) ? messageIds : [messageIds]).map(String),
    });
  }

  createPoll(objectGuid, question, options, { allowsMultipleAnswers = false, isAnonymous = true, type = "Regular" } = {}) {
    return this.call("createPoll", {
      object_guid: objectGuid,
      question,
      options,
      allows_multiple_answers: allowsMultipleAnswers,
      is_anonymous: isAnonymous,
      type,
      rnd: String(Math.floor(Math.random() * 1e9)),
    });
  }

  votePoll(pollId, selectionIndex) {
    return this.call("votePoll", { poll_id: pollId, selection_index: selectionIndex });
  }

  // ---- Groups, Channels & Voice Chats ----
  joinGroup(hashLink) { return this.call("joinGroup", { hash_link: hashLink }); }
  leaveGroup(groupGuid) { return this.call("leaveGroup", { group_guid: groupGuid }); }
  banGroupMember(groupGuid, memberGuid, action = "Set") { return this.call("banGroupMember", { group_guid: groupGuid, member_guid: memberGuid, action }); }
  getGroupAllMembers(groupGuid, startId = null) { return this.call("getGroupAllMembers", startId ? { group_guid: groupGuid, start_id: startId } : { group_guid: groupGuid }); }
  joinChannelAction(channelGuid, action = "Join") { return this.call("joinChannelAction", { channel_guid: channelGuid, action }); }
  banChannelMember(channelGuid, memberGuid, action = "Set") { return this.call("banChannelMember", { channel_guid: channelGuid, member_guid: memberGuid, action }); }
  getChannelAllMembers(channelGuid, startId = null) { return this.call("getChannelAllMembers", startId ? { channel_guid: channelGuid, start_id: startId } : { channel_guid: channelGuid }); }
  createGroupVoiceChat(chatGuid) { return this.call("createGroupVoiceChat", { chat_guid: chatGuid }); }
  discardGroupVoiceChat(chatGuid, voiceChatId) { return this.call("discardGroupVoiceChat", { chat_guid: chatGuid, voice_chat_id: voiceChatId }); }
}
