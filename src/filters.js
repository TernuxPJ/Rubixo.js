import { ChatType } from "./enums.js";

/**
 * Composable update filter predicates for BotClient and Router handlers.
 * Every filter accepts an UpdateContext and returns boolean | Promise<boolean>.
 */
export const filters = Object.freeze({
  any: () => () => true,

  text: (expected = undefined) => (ctx) => {
    const t = ctx.text;
    if (typeof t !== "string" || !t.length) return false;
    if (expected === undefined) return true;
    return t === expected;
  },

  command: (names, { prefix = "/" } = {}) => {
    const list = (Array.isArray(names) ? names : [names]).map((n) =>
      String(n).replace(/^\//, "").toLowerCase()
    );
    return (ctx) => {
      const t = (ctx.text || "").trim();
      if (!t.startsWith(prefix)) return false;
      const first = t.slice(prefix.length).split(/\s+/)[0].toLowerCase();
      return list.includes(first);
    };
  },

  regex: (pattern) => {
    const re = pattern instanceof RegExp ? pattern : new RegExp(pattern);
    return (ctx) => {
      if (typeof ctx.text !== "string") return false;
      const m = ctx.text.match(re);
      if (m) ctx.match = m;
      return Boolean(m);
    };
  },

  button: (ids = undefined) => {
    if (ids instanceof RegExp) {
      return (ctx) => {
        const bid = ctx.buttonId;
        if (!bid) return false;
        const m = String(bid).match(ids);
        if (m) ctx.buttonMatch = m;
        return Boolean(m);
      };
    }
    const set =
      ids === undefined
        ? null
        : new Set((Array.isArray(ids) ? ids : [ids]).map(String));
    return (ctx) => {
      const bid = ctx.buttonId;
      if (!bid) return false;
      return set ? set.has(String(bid)) : true;
    };
  },

  chatType: (types) => {
    const allowed = new Set(Array.isArray(types) ? types : [types]);
    return (ctx) => allowed.has(ctx.chatType);
  },

  privateOnly: () => (ctx) => ctx.chatType === ChatType.USER,
  groupOnly: () => (ctx) => ctx.chatType === ChatType.GROUP,
  channelOnly: () => (ctx) => ctx.chatType === ChatType.CHANNEL,

  hasFile: () => (ctx) => Boolean(ctx.message?.file_inline || ctx.message?.file),
  hasLocation: () => (ctx) => Boolean(ctx.message?.location || ctx.message?.live_location),
  hasContact: () => (ctx) => Boolean(ctx.message?.contact_message),

  sender: (ids) => {
    const allowed = new Set((Array.isArray(ids) ? ids : [ids]).map(String));
    return (ctx) => Boolean(ctx.senderId && allowed.has(String(ctx.senderId)));
  },

  and: (...preds) => async (ctx) => {
    for (const p of preds) {
      if (!(await p(ctx))) return false;
    }
    return true;
  },

  or: (...preds) => async (ctx) => {
    for (const p of preds) {
      if (await p(ctx)) return true;
    }
    return false;
  },

  not: (pred) => async (ctx) => !(await pred(ctx)),
});
