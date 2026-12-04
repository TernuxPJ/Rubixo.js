/**
 * Rubixo.js — Multi-Step Shop Order FSM Bot Example
 * Demonstrates FSMContext, ButtonBuilder (numberPicker/textbox/payment), and MessageBuilder.
 */

import {
  BotClient,
  ButtonBuilder,
  Keyboard,
  MessageBuilder,
  TTLMemoryStorage,
  filters,
  fmt,
} from "../src/index.js";

export function createShopBot(token, storage = new TTLMemoryStorage(), options = {}) {
  const bot = new BotClient(token, { storage, ...options });

  const PRODUCTS = {
    prod_vpn: { name: "Oryvex Pro 1M", price: 150000 },
    prod_dns: { name: "Smart DNS 1M", price: 85000 },
  };

  bot.command("shop", async (ctx) => {
    const fsm = ctx.fsm();
    await fsm.setState("choose_product");

    const kb = new Keyboard()
      .row(ButtonBuilder.simple("prod_vpn", "Oryvex Pro — 150,000 T"))
      .row(ButtonBuilder.simple("prod_dns", "Smart DNS — 85,000 T"))
      .row(ButtonBuilder.simple("cancel", "Cancel"));

    await new MessageBuilder()
      .bold("Rubixo Shop")
      .line()
      .text("Select a product to order:")
      .inlineKeypad(kb)
      .send(bot, ctx.chatId);
  });

  bot.button("cancel", async (ctx) => {
    await ctx.fsm().clear();
    await ctx.reply("Order cancelled.");
  });

  bot.button(/^prod_/, async (ctx) => {
    const product = PRODUCTS[ctx.buttonId];
    if (!product) return;

    const fsm = ctx.fsm();
    await fsm.setState("enter_qty");
    await fsm.updateData({ productId: ctx.buttonId, productName: product.name, unitPrice: product.price });

    const kb = new Keyboard().row(
      ButtonBuilder.numberPicker("qty_pick", "Choose quantity (1-10)", {
        minValue: 1,
        maxValue: 10,
        defaultValue: 1,
        title: "Quantity",
      }),
    );

    await ctx.replyKeypad(`Selected ${fmt.bold(product.name)}. Enter quantity (1-10):`, kb);
  });

  bot.onUpdate(filters.text(), async (ctx) => {
    const fsm = ctx.fsm();
    const state = await fsm.getState();

    if (state === "enter_qty") {
      const qty = Number.parseInt(ctx.text, 10);
      if (!Number.isFinite(qty) || qty < 1 || qty > 10) {
        await ctx.reply("Please enter a number between 1 and 10.");
        return;
      }
      const data = await fsm.updateData({ qty });
      await fsm.setState("confirm");
      const total = data.unitPrice * qty;

      const kb = new Keyboard().row(
        ButtonBuilder.simple("confirm_order", `Pay ${total.toLocaleString()} T`),
        ButtonBuilder.simple("cancel", "Cancel"),
      );

      await ctx.replyKeypad(
        `Summary:\n• Item: ${fmt.bold(data.productName)}\n• Qty: ${qty}\n• Total: ${fmt.bold(`${total.toLocaleString()} T`)}`,
        kb,
      );
    }
  });

  bot.button("confirm_order", async (ctx) => {
    const fsm = ctx.fsm();
    const data = await fsm.getData();
    await fsm.clear();
    await ctx.reply(`Order confirmed for ${data.qty}x ${data.productName}. Thank you!`);
  });

  return bot;
}
