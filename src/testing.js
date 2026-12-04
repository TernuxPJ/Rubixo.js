import { BotClient } from "./client.js";
import { ChatType, MessageSender, UpdateType } from "./enums.js";

/**
 * Zero-network FakeBot for unit-testing Rubixo.js bots and Cloudflare Workers.
 * Records every outgoing API call in `bot.calls` without touching the internet.
 */
export class FakeBot extends BotClient {
  constructor(options = {}) {
    super(options.token || "TEST_TOKEN_0000000000", {
      ...options,
      fetchImpl: async () => {
        throw new Error("FakeBot must never perform live network requests");
      },
    });
    this.calls = [];
    this._fakeFiles = new Map();
    this._msgSeq = 1;
  }

  async request(method, payload = {}) {
    this.metrics.inc("api_requests_total");
    this.metrics.inc(`api_method_${method}`);
    this.calls.push({ method, payload: structuredClone(payload) });

    if (method === "getMe") {
      return { bot_id: "bot_test", bot_title: "Rubixo Test Bot", username: "rubixo_test_bot" };
    }
    if (method === "sendMessage" || method === "sendFile" || method === "sendSticker" || method === "sendPoll") {
      return { message_id: `msg_${this._msgSeq++}`, chat_id: payload.chat_id };
    }
    if (method === "getFile") {
      return { download_url: `fake://files/${payload.file_id}` };
    }
    return { ok: true };
  }

  registerFakeFile(fileId, bytes) {
    this._fakeFiles.set(String(fileId), bytes instanceof Uint8Array ? bytes : new TextEncoder().encode(String(bytes)));
  }

  async downloadFileBytes(fileId) {
    const data = this._fakeFiles.get(String(fileId));
    if (!data) throw new Error(`Fake file not registered: ${fileId}`);
    return new Uint8Array(data);
  }

  get lastCall() {
    return this.calls.length ? this.calls[this.calls.length - 1] : null;
  }

  clearCalls() {
    this.calls.length = 0;
  }
}

/** Helper to construct a realistic Rubika NewMessage update for tests. */
export function makeUpdate({
  chatId = "u0_test_chat",
  chatType = ChatType.USER,
  senderId = "u0_test_user",
  messageId = "m_100",
  text = "",
  buttonId = undefined,
  type = UpdateType.NEW_MESSAGE,
} = {}) {
  const msg = {
    message_id: messageId,
    text,
    time: String(Math.floor(Date.now() / 1000)),
    is_edited: false,
    sender_type: MessageSender.USER,
    sender_id: senderId,
  };
  if (buttonId) msg.aux_data = { button_id: buttonId };
  return {
    type,
    chat_id: chatId,
    chat_type: chatType,
    new_message: msg,
  };
}

/** Helper to construct a realistic Rubika InlineMessage update for tests. */
export function makeInlineUpdate({
  chatId = "u0_test_chat",
  senderId = "u0_test_user",
  messageId = "m_inline_1",
  text = "",
  buttonId = "btn_1",
} = {}) {
  return {
    inline_message: {
      sender_id: senderId,
      text,
      message_id: messageId,
      chat_id: chatId,
      aux_data: { button_id: buttonId },
    },
  };
}
