import { ChatKeypadType } from "./enums.js";
import { FSMContext } from "./fsm.js";
import { Keyboard } from "./builders.js";

/**
 * Ergonomic wrapper around a Rubika Bot API v3 Update or InlineMessage.
 */
export class UpdateContext {
  constructor(bot, rawUpdate, { isInline = false, env = null, executionCtx = null } = {}) {
    this.bot = bot;
    this.raw = rawUpdate || {};
    this.isInline = Boolean(isInline);
    this.env = env;
    this.executionCtx = executionCtx;
    this.match = null;
    this.state = {};
  }

  get updateType() {
    return this.raw.type || (this.isInline ? "InlineMessage" : null);
  }

  get message() {
    return this.raw.new_message || this.raw.updated_message || this.raw.inline_message || null;
  }

  get chatId() {
    return this.raw.chat_id || this.message?.chat_id || null;
  }

  get chatType() {
    return this.raw.chat_type || this.message?.chat_type || null;
  }

  get messageId() {
    return this.message?.message_id || this.raw.removed_message_id || null;
  }

  get senderId() {
    return this.message?.sender_id || this.raw.sender_id || null;
  }

  get text() {
    return typeof this.message?.text === "string" ? this.message.text : "";
  }

  get buttonId() {
    return this.message?.aux_data?.button_id || this.raw.aux_data?.button_id || null;
  }

  get isCommand() {
    return this.text.trim().startsWith("/");
  }

  get command() {
    const t = this.text.trim();
    if (!t.startsWith("/")) return null;
    return t.slice(1).split(/\s+/)[0].toLowerCase();
  }

  get args() {
    const t = this.text.trim();
    if (!t.startsWith("/")) return [];
    return t.split(/\s+/).slice(1);
  }

  fsm(storage) {
    const st = storage || this.bot.storage;
    if (!st) throw new Error("No FSM storage configured on BotClient or passed to ctx.fsm(storage)");
    return new FSMContext(st, this.chatId || "unknown", this.senderId || this.chatId || "unknown");
  }

  async reply(text, options = {}) {
    const payload = {
      chat_id: this.chatId,
      text: String(text),
      ...options,
    };
    if (options.reply !== false && this.messageId && !payload.reply_to_message_id) {
      payload.reply_to_message_id = this.messageId;
    }
    delete payload.reply;
    if (payload.inline_keypad instanceof Keyboard) payload.inline_keypad = payload.inline_keypad.build();
    if (payload.chat_keypad instanceof Keyboard) {
      payload.chat_keypad = payload.chat_keypad.build();
      payload.chat_keypad_type ||= ChatKeypadType.NEW;
    }
    return this.bot.sendMessage(payload);
  }

  async replyKeypad(text, keypad, { inline = false, ...rest } = {}) {
    const built = keypad instanceof Keyboard ? keypad.build() : keypad;
    return this.reply(text, inline
      ? { inline_keypad: built, ...rest }
      : { chat_keypad: built, chat_keypad_type: ChatKeypadType.NEW, ...rest });
  }

  async edit(text, messageId = this.messageId) {
    return this.bot.editMessageText(this.chatId, messageId, text);
  }

  async delete(messageId = this.messageId) {
    return this.bot.deleteMessage(this.chatId, messageId);
  }

  async forward(toChatId, messageId = this.messageId) {
    return this.bot.forwardMessage(this.chatId, messageId, toChatId);
  }

  async pin(messageId = this.messageId, disableNotification = false) {
    return this.bot.pinChatMessage(this.chatId, messageId, disableNotification);
  }
}
