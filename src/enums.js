/**
 * Official Rubika Bot API v3 Enumerations.
 * Frozen plain objects for zero-overhead runtime compatibility across Node.js & Cloudflare Workers.
 */

export const ChatType = Object.freeze({
  USER: "User",
  BOT: "Bot",
  GROUP: "Group",
  CHANNEL: "Channel",
});

export const ForwardedFrom = Object.freeze({
  USER: "User",
  CHANNEL: "Channel",
  BOT: "Bot",
});

export const PaymentStatus = Object.freeze({
  PAID: "Paid",
  NOT_PAID: "NotPaid",
});

export const PollStatus = Object.freeze({
  OPEN: "Open",
  CLOSED: "Closed",
});

export const LiveLocationStatus = Object.freeze({
  STOPPED: "Stopped",
  LIVE: "Live",
});

export const ButtonSelectionType = Object.freeze({
  TEXT_ONLY: "TextOnly",
  TEXT_IMG_THU: "TextImgThu",
  TEXT_IMG_BIG: "TextImgBig",
});

export const ButtonSelectionSearch = Object.freeze({
  NONE: "None",
  LOCAL: "Local",
  API: "Api",
});

export const ButtonSelectionGet = Object.freeze({
  LOCAL: "Local",
  API: "Api",
});

export const ButtonCalendarType = Object.freeze({
  DATE_PERSIAN: "DatePersian",
  DATE_GREGORIAN: "DateGregorian",
});

export const ButtonTextboxKeypad = Object.freeze({
  STRING: "String",
  NUMBER: "Number",
});

export const ButtonTextboxLine = Object.freeze({
  SINGLE_LINE: "SingleLine",
  MULTI_LINE: "MultiLine",
});

export const ButtonLocationType = Object.freeze({
  PICKER: "Picker",
  VIEW: "View",
});

export const ButtonType = Object.freeze({
  SIMPLE: "Simple",
  SELECTION: "Selection",
  CALENDAR: "Calendar",
  NUMBER_PICKER: "NumberPicker",
  STRING_PICKER: "StringPicker",
  LOCATION: "Location",
  PAYMENT: "Payment",
  CAMERA_IMAGE: "CameraImage",
  CAMERA_VIDEO: "CameraVideo",
  GALLERY_IMAGE: "GalleryImage",
  GALLERY_VIDEO: "GalleryVideo",
  FILE: "File",
  AUDIO: "Audio",
  RECORD_AUDIO: "RecordAudio",
  MY_PHONE_NUMBER: "MyPhoneNumber",
  MY_LOCATION: "MyLocation",
  TEXTBOX: "Textbox",
  LINK: "Link",
  ASK_MY_PHONE_NUMBER: "AskMyPhoneNumber",
  ASK_LOCATION: "AskLocation",
  BARCODE: "Barcode",
});

export const ButtonLinkType = Object.freeze({
  URL: "url",
  JOIN_CHANNEL: "joinchannel",
});

export const MessageSender = Object.freeze({
  USER: "User",
  BOT: "Bot",
});

export const UpdateType = Object.freeze({
  NEW_MESSAGE: "NewMessage",
  UPDATED_MESSAGE: "UpdatedMessage",
  REMOVED_MESSAGE: "RemovedMessage",
  STARTED_BOT: "StartedBot",
  STOPPED_BOT: "StoppedBot",
  UPDATED_PAYMENT: "UpdatedPayment",
});

export const ChatKeypadType = Object.freeze({
  NONE: "None",
  NEW: "New",
  REMOVE: "Remove",
});

export const UpdateEndpointType = Object.freeze({
  RECEIVE_UPDATE: "ReceiveUpdate",
  RECEIVE_INLINE_MESSAGE: "ReceiveInlineMessage",
  RECEIVE_QUERY: "ReceiveQuery",
  GET_SELECTION_ITEM: "GetSelectionItem",
  SEARCH_SELECTION_ITEMS: "SearchSelectionItems",
});
