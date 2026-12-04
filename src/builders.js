import {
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
} from "./enums.js";

/** Formatting helpers compatible with Rubika Markdown / HTML parse modes. */
export const fmt = Object.freeze({
  bold: (text) => `**${text}**`,
  italic: (text) => `__${text}__`,
  code: (text) => `\`${text}\``,
  pre: (text, lang = "") => `\`\`\`${lang}\n${text}\n\`\`\``,
  strike: (text) => `~~${text}~~`,
  underline: (text) => `--${text}--`,
  spoiler: (text) => `||${text}||`,
  quote: (text) =>
    String(text)
      .split("\n")
      .map((line) => `> ${line}`)
      .join("\n"),
  link: (label, url) => `[${label}](${url})`,
  mention: (label, userId) => `[${label}](${userId})`,
});

/**
 * Factory for all 21 official Rubika Bot API v3 Keypad Button types.
 */
export const ButtonBuilder = Object.freeze({
  simple(id, buttonText) {
    return { id, type: ButtonType.SIMPLE, button_text: buttonText };
  },

  link(id, buttonText, url) {
    return {
      id,
      type: ButtonType.LINK,
      button_text: buttonText,
      button_link: { type: ButtonLinkType.URL, link_url: url },
    };
  },

  joinChannel(id, buttonText, username, askJoin = true) {
    return {
      id,
      type: ButtonType.LINK,
      button_text: buttonText,
      button_link: {
        type: ButtonLinkType.JOIN_CHANNEL,
        joinchannel_data: { username: String(username).replace(/^@/, ""), ask_join: Boolean(askJoin) },
      },
    };
  },

  selection(id, buttonText, {
    selectionId = id,
    title = buttonText,
    items = [],
    columnsCount = 1,
    isMultiSelection = false,
    searchType = ButtonSelectionSearch.NONE,
    getType = ButtonSelectionGet.LOCAL,
  } = {}) {
    return {
      id,
      type: ButtonType.SELECTION,
      button_text: buttonText,
      button_selection: {
        selection_id: selectionId,
        title,
        search_type: searchType,
        get_type: getType,
        items: items.map((item) =>
          typeof item === "string"
            ? { text: item, type: ButtonSelectionType.TEXT_ONLY }
            : { type: ButtonSelectionType.TEXT_ONLY, ...item }
        ),
        is_multi_selection: Boolean(isMultiSelection),
        columns_count: String(columnsCount),
      },
    };
  },

  calendar(id, buttonText, {
    title = buttonText,
    type = ButtonCalendarType.DATE_PERSIAN,
    defaultValue = undefined,
    minYear = undefined,
    maxYear = undefined,
  } = {}) {
    const cal = { title, type };
    if (defaultValue !== undefined) cal.default_value = String(defaultValue);
    if (minYear !== undefined) cal.min_year = String(minYear);
    if (maxYear !== undefined) cal.max_year = String(maxYear);
    return { id, type: ButtonType.CALENDAR, button_text: buttonText, button_calendar: cal };
  },

  numberPicker(id, buttonText, minValue, maxValue, { defaultValue = undefined, title = buttonText } = {}) {
    const picker = {
      title,
      min_value: String(minValue),
      max_value: String(maxValue),
    };
    if (defaultValue !== undefined) picker.default_value = String(defaultValue);
    return { id, type: ButtonType.NUMBER_PICKER, button_text: buttonText, button_number_picker: picker };
  },

  stringPicker(id, buttonText, items = [], { defaultValue = undefined, title = buttonText } = {}) {
    const picker = { title, items: items.map(String) };
    if (defaultValue !== undefined) picker.default_value = String(defaultValue);
    return { id, type: ButtonType.STRING_PICKER, button_text: buttonText, button_string_picker: picker };
  },

  textbox(id, buttonText, {
    title = buttonText,
    placeHolder = "",
    defaultValue = "",
    typeLine = ButtonTextboxLine.SINGLE_LINE,
    typeKeypad = ButtonTextboxKeypad.STRING,
  } = {}) {
    return {
      id,
      type: ButtonType.TEXTBOX,
      button_text: buttonText,
      button_textbox: {
        title,
        type_line: typeLine,
        type_keypad: typeKeypad,
        place_holder: placeHolder,
        default_value: defaultValue,
      },
    };
  },

  location(id, buttonText, {
    title = buttonText,
    type = ButtonLocationType.PICKER,
    defaultPointerLocation = undefined,
    defaultMapLocation = undefined,
  } = {}) {
    const loc = { title, type };
    if (defaultPointerLocation) loc.default_pointer_location = defaultPointerLocation;
    if (defaultMapLocation) loc.default_map_location = defaultMapLocation;
    return { id, type: ButtonType.LOCATION, button_text: buttonText, button_location: loc };
  },

  payment(id, buttonText, paymentId, description = undefined) {
    const btn = { id, type: ButtonType.PAYMENT, button_text: buttonText, payment_id: paymentId };
    if (description !== undefined) btn.description = description;
    return btn;
  },

  cameraImage: (id, buttonText) => ({ id, type: ButtonType.CAMERA_IMAGE, button_text: buttonText }),
  cameraVideo: (id, buttonText) => ({ id, type: ButtonType.CAMERA_VIDEO, button_text: buttonText }),
  galleryImage: (id, buttonText) => ({ id, type: ButtonType.GALLERY_IMAGE, button_text: buttonText }),
  galleryVideo: (id, buttonText) => ({ id, type: ButtonType.GALLERY_VIDEO, button_text: buttonText }),
  file: (id, buttonText) => ({ id, type: ButtonType.FILE, button_text: buttonText }),
  audio: (id, buttonText) => ({ id, type: ButtonType.AUDIO, button_text: buttonText }),
  recordAudio: (id, buttonText) => ({ id, type: ButtonType.RECORD_AUDIO, button_text: buttonText }),
  myPhoneNumber: (id, buttonText) => ({ id, type: ButtonType.MY_PHONE_NUMBER, button_text: buttonText }),
  askPhoneNumber: (id, buttonText) => ({ id, type: ButtonType.ASK_MY_PHONE_NUMBER, button_text: buttonText }),
  myLocation: (id, buttonText) => ({ id, type: ButtonType.MY_LOCATION, button_text: buttonText }),
  askLocation: (id, buttonText) => ({ id, type: ButtonType.ASK_LOCATION, button_text: buttonText }),
  barcode: (id, buttonText) => ({ id, type: ButtonType.BARCODE, button_text: buttonText }),
});

/**
 * Fluent Keyboard / Keypad composer.
 */
export class Keyboard {
  constructor({ resizeKeyboard = true, onTimeKeyboard = false } = {}) {
    this._rows = [];
    this._resize = Boolean(resizeKeyboard);
    this._oneTime = Boolean(onTimeKeyboard);
  }

  row(...buttons) {
    const clean = buttons.flat().filter(Boolean);
    if (clean.length) this._rows.push({ buttons: clean });
    return this;
  }

  add(button) {
    return this.row(button);
  }

  resize(enabled = true) {
    this._resize = Boolean(enabled);
    return this;
  }

  oneTime(enabled = true) {
    this._oneTime = Boolean(enabled);
    return this;
  }

  build() {
    return {
      rows: this._rows,
      resize_keyboard: this._resize,
      on_time_keyboard: this._oneTime,
    };
  }
}

/**
 * Fluent MessageBuilder for rich formatted messages + keypads.
 */
export class MessageBuilder {
  constructor(initialText = "") {
    this._parts = initialText ? [String(initialText)] : [];
    this._inlineKeypad = null;
    this._chatKeypad = null;
    this._chatKeypadType = null;
    this._replyToMessageId = null;
    this._disableNotification = false;
  }

  text(value) {
    this._parts.push(String(value));
    return this;
  }

  line(value = "") {
    if (this._parts.length) this._parts.push("\n");
    if (value) this._parts.push(String(value));
    return this;
  }

  bold(value) {
    this._parts.push(fmt.bold(value));
    return this;
  }

  italic(value) {
    this._parts.push(fmt.italic(value));
    return this;
  }

  code(value) {
    this._parts.push(fmt.code(value));
    return this;
  }

  pre(value, lang = "") {
    this._parts.push(fmt.pre(value, lang));
    return this;
  }

  link(label, url) {
    this._parts.push(fmt.link(label, url));
    return this;
  }

  inlineKeypad(keypad) {
    this._inlineKeypad = keypad instanceof Keyboard ? keypad.build() : keypad;
    return this;
  }

  chatKeypad(keypad) {
    this._chatKeypad = keypad instanceof Keyboard ? keypad.build() : keypad;
    this._chatKeypadType = ChatKeypadType.NEW;
    return this;
  }

  removeChatKeypad() {
    this._chatKeypad = null;
    this._chatKeypadType = ChatKeypadType.REMOVE;
    return this;
  }

  replyTo(messageId) {
    this._replyToMessageId = String(messageId);
    return this;
  }

  silent(enabled = true) {
    this._disableNotification = Boolean(enabled);
    return this;
  }

  toPayload(chatId) {
    const payload = {
      chat_id: chatId,
      text: this._parts.join(""),
    };
    if (this._inlineKeypad) payload.inline_keypad = this._inlineKeypad;
    if (this._chatKeypad) payload.chat_keypad = this._chatKeypad;
    if (this._chatKeypadType) payload.chat_keypad_type = this._chatKeypadType;
    if (this._replyToMessageId) payload.reply_to_message_id = this._replyToMessageId;
    if (this._disableNotification) payload.disable_notification = true;
    return payload;
  }

  async send(bot, chatId) {
    return bot.sendMessage(this.toPayload(chatId));
  }
}
