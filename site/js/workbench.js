'use strict';

(() => {
  const SNIPPETS = {
    'bot_fsm.py': {
      title: 'demobot/02_interactive_shop_fsm_bot.mjs',
      meta: 'Bot API v3 · SQLite FSM + 21-Button Keypads',
      code: `import os
import { BotClient } from "rubixo.js";, Keyboard, ButtonBuilder, MessageBuilder, filters
from rubixo.fsm import FSMContext, State, StatesGroup, SQLiteStorage

bot = BotClient(token=os.environ.get("RUBIXO_BOT_TOKEN", "YOUR_BOT_TOKEN"))
storage = SQLiteStorage("shop_orders.sqlite3")

class OrderFlow(StatesGroup):
    choosing_plan = State()
    choosing_qty = State()

@bot.on_update(filters.command("start"))
async def start_shop(client, update):
    ctx = FSMContext(storage, update.chat_id, update.new_message.sender_id)
    await ctx.set_state(OrderFlow.choosing_plan)

    kb = (
        Keyboard()
        .row(
            ButtonBuilder.string_picker("plan", "Select Plan", ["Pro", "Team", "Enterprise"]),
            ButtonBuilder.number_picker("qty", "Quantity", 1, 20, default_value=1),
        )
        .row(
            ButtonBuilder.calendar("date", "Delivery Date"),
            ButtonBuilder.link("docs", "Rubixo Docs", "https://ternuxpj.github.io/Rubixo.js/"),
        )
        .build()
    )
    await (
        MessageBuilder()
        .bold("Welcome to Rubixo Store")
        .line()
        .text("Pick a plan and quantity below to start your order.")
        .chat_keypad(kb)
        .send(client, update.chat_id)
    )

bot.run()`,
    },
    'router_ask.py': {
      title: 'demobot/03_support_ask_poll_bot.mjs',
      meta: 'Nested Router · bot.ask() + on_error + Polls',
      code: `import asyncio
import os
import { BotClient } from "rubixo.js";, Router, MessageBuilder, filters

bot = BotClient(token=os.environ.get("RUBIXO_BOT_TOKEN", "YOUR_BOT_TOKEN"))
support = Router("support")

@bot.on_error()
async def handle_errors(client, update, exc):
    print(f"[ERROR] chat={getattr(update, 'chat_id', '?')}: {exc!r}")

@support.on_update(filters.command("ticket"))
async def open_ticket(client, update):
    try:
        name = await client.ask(update.chat_id, "What is your full name?", timeout=60)
        issue = await client.ask(update.chat_id, "Briefly describe your issue:", timeout=120)
    except asyncio.TimeoutError:
        await update.reply("Ticket timed out. Send /ticket to try again.")
        return

    await (
        MessageBuilder()
        .bold("Support Ticket Created")
        .line()
        .line(f"From: {name.new_message.text}")
        .text(f"Issue: {issue.new_message.text}")
        .send(client, update.chat_id)
    )

@support.on_update(filters.command("poll"))
async def create_poll(client, update):
    await client.send_poll(
        chat_id=update.chat_id,
        question="Favorite Rubixo feature?",
        options=["Bot API v3 + Keypads", "SQLite FSM", "Async Scheduler", "Rubino API"],
    )

bot.include_router(support)
bot.run()`,
    },
    'group_mod.py': {
      title: 'demobot/01_group_manager_bot.mjs',
      meta: 'Group Manager · Anti-Link + Moderation',
      code: `import os
import re
import { BotClient } from "rubixo.js";, Router, filters
from rubixo.utils import is_rubika_link

bot = BotClient(token=os.environ.get("RUBIXO_BOT_TOKEN", "YOUR_BOT_TOKEN"))
mod = Router("moderation")
URL_RE = re.compile(r"https?://|t\\.me/|rubika\\.ir/", re.IGNORECASE)

@mod.on_update(filters.command("pin"))
async def pin_msg(client, update):
    reply_id = getattr(update.new_message, "reply_to_message_id", None)
    if not reply_id:
        await update.reply("Reply to a message with /pin to pin it.")
        return
    await client.pin_chat_message(update.chat_id, reply_id)
    await update.reply("Message pinned.")

@mod.on_update(filters.command("ban"))
async def ban_user(client, update):
    parts = (update.new_message.text or "").split()
    if len(parts) < 2:
        await update.reply("Usage: /ban <user_id>")
        return
    await client.ban_chat_member(update.chat_id, parts[1])
    await update.reply(f"Banned user {parts[1]}.")

@mod.on_update(filters.text)
async def anti_link(client, update):
    text = update.new_message.text or ""
    if is_rubika_link(text) or URL_RE.search(text):
        await client.delete_message(update.chat_id, update.new_message.message_id)
        await client.send_message(update.chat_id, "Links are not allowed in this group.")

bot.include_router(mod)
bot.run()`,
    },
    'scheduler.py': {
      title: 'demobot/07_scheduler_broadcast_bot.mjs',
      meta: 'Async Scheduler · Webhook Secret + FSM Filter',
      code: `import os
from rubixo import Scheduler
import { BotClient } from "rubixo.js";, MessageBuilder, filters
from rubixo.fsm import FSMContext, MemoryStorage, State, StatesGroup

bot = BotClient(token=os.environ.get("RUBIXO_BOT_TOKEN", "YOUR_BOT_TOKEN"))
bot.set_webhook_secret(os.environ.get("RUBIXO_WEBHOOK_SECRET", "my-secret"))
scheduler = Scheduler()
storage = MemoryStorage()

class Broadcast(StatesGroup):
    waiting_text = State()

@scheduler.every(minutes=30)
async def periodic_heartbeat():
    snap = bot.metrics.snapshot()
    print(f"Uptime: {snap['uptime_seconds']}s | Handled: {snap['updates_handled']}")

@bot.on_start()
async def start_jobs(client):
    await scheduler.start()

@bot.on_shutdown()
async def stop_jobs(client):
    await scheduler.stop()

@bot.on_update(filters.command("broadcast"))
async def ask_broadcast(client, update):
    ctx = FSMContext(storage, update.chat_id, update.new_message.sender_id)
    await ctx.set_state(Broadcast.waiting_text)
    await update.reply("Send the announcement text to broadcast:")

@bot.on_update(filters.state(storage, Broadcast.waiting_text))
async def confirm_broadcast(client, update):
    ctx = FSMContext(storage, update.chat_id, update.new_message.sender_id)
    await ctx.clear()
    await MessageBuilder().bold("Broadcast Queued").line().text(update.new_message.text).send(client, update.chat_id)

bot.run()`,
    },
    'downloader.py': {
      title: 'demobot/04_media_downloader_bot.mjs',
      meta: 'Pooled HTTP · Byte-Range Resumable Downloads',
      code: `import os
from pathlib import Path
import { BotClient } from "rubixo.js";, Keyboard, ButtonBuilder, filters

bot = BotClient(token=os.environ.get("RUBIXO_BOT_TOKEN", "YOUR_BOT_TOKEN"))
DOWNLOAD_DIR = Path("downloads")

@bot.on_update(filters.command("start"))
async def start_cmd(client, update):
    kb = Keyboard().row(
        ButtonBuilder.file("btn_file", "Upload File"),
        ButtonBuilder.gallery_image("btn_img", "Upload Photo"),
    ).build()
    await client.send_message(
        chat_id=update.chat_id,
        text="Send any file and I will download it with byte-range resume support.",
        chat_keypad=kb,
    )

@bot.on_update(filters.file)
async def on_file(client, update):
    f = update.new_message.file
    dest = DOWNLOAD_DIR / (f.file_name or f"{f.file_id}.bin")

    async def on_progress(done, total):
        if total:
            print(f"Downloaded {done}/{total} bytes ({int(done * 100 / total)}%)")

    saved = await client.download_file(f.file_id, dest, resume=True, progress=on_progress)
    await update.reply(f"Saved {saved.name} ({saved.stat().st_size:,} bytes)")

bot.run()`,
    },
    'userbot.py': {
      title: 'demobot/05_rubika_userbot_and_rubino.mjs',
      meta: 'Rubika User Client · StringSession + Handlers',
      code: `import os
import { AccountClient } from "rubixo.js";, filters
from rubixo.sessions import StringSession
from rubixo.types import Update

session_str = os.environ.get("RUBIXO_SESSION", "")
session = StringSession(session_str) if session_str else "rubixo_userbot"
client = Client(name=session)

@client.on_message_updates(filters.text)
async def userbot_commands(update: Update):
    text = (update.raw_text or "").strip()

    if text == ".ping":
        await update.reply("**Pong!** Running Rubixo Userbot v1.0")
    elif text == ".me":
        me = await client.get_me()
        await update.reply(f"Signed in as {me.user.first_name}")
    elif text == ".chats":
        dialogs = await client.get_chats(limit=10)
        await update.reply(f"Loaded {len(dialogs.chats)} recent chats.")

client.run()`,
    },
    'rubino.py': {
      title: 'examples/rubino_social.py',
      meta: 'Rubino Social API · Profile, Explore & Likes',
      code: `import asyncio
import { AccountClient } from "rubixo.js";

async def main():
    async with Client(name="rubixo_account") as client:
        me = await client.rubino.get_my_profile_info()
        profile_id = me["profile"]["id"]
        print("Rubino Username:", me["profile"].get("username"))

        explore = await client.rubino.get_explore_posts(profile_id=profile_id, limit=10)
        for post in explore.get("posts", [])[:3]:
            print("Post:", post.get("id"), "-", post.get("caption", "")[:40])

asyncio.run(main())`,
    },
    'testing.py': {
      title: 'tests/test_bot_offline.py',
      meta: 'Offline Testing Kit · Zero Token & Zero Network',
      code: `import asyncio
from rubixo import BotClient, FSMContext, MemoryStorage, Router, State, StatesGroup
from rubixo.testing import FakeBot, make_message

class Flow(StatesGroup):
    waiting_name = State()

async def test_bot_offline():
    # 1. Test message sending with FakeBot (no token, no internet)
    fake = FakeBot()
    update = make_message("/start", chat_id="u0_demo", sender_id="u42", bot=fake)
    await fake.send_message(update.chat_id, "Welcome to Rubixo!")
    assert fake.calls[0].kwargs["text"] == "Welcome to Rubixo!"

    # 2. Test FSM state transitions offline
    storage = MemoryStorage()
    ctx = FSMContext(storage, update.chat_id, "u42")
    await ctx.set_state(Flow.waiting_name)
    await ctx.update_data(step=1)
    assert await ctx.get_state() == "Flow:waiting_name"
    await ctx.clear()

    # 3. Test BotClient ask() + Router offline
    bot = BotClient(token="offline_test_token", persist_offset=False)
    router = Router("demo")
    bot.include_router(router)
    assert bot.health()["status"] == "ok"

asyncio.run(test_bot_offline())`,
    },
  };

  const wbCode = document.getElementById('wb-code');
  const wbTitle = document.getElementById('wb-title');
  const wbMeta = document.getElementById('wb-meta');
  const wbCopy = document.getElementById('wb-copy');
  const wbFiles = document.querySelectorAll('.wb-file[data-file]');

  if (wbCode && wbFiles.length) {
    function loadFile(key) {
      const item = SNIPPETS[key];
      if (!item) return;
      wbCode.classList.remove('code-fade');
      void wbCode.offsetWidth;
      if (window.rubixoHighlight) window.rubixoHighlight(wbCode, item.code, 'python');
      else wbCode.textContent = item.code;
      wbCode.classList.add('code-fade');
      if (wbTitle) wbTitle.textContent = item.title;
      if (wbMeta) wbMeta.textContent = item.meta;
      if (wbCopy) wbCopy.setAttribute('data-copy', item.code);
      wbFiles.forEach((b) => b.classList.toggle('active', b.dataset.file === key));
    }
    wbFiles.forEach((btn) => btn.addEventListener('click', () => loadFile(btn.dataset.file)));
    loadFile('bot_fsm.py');
  }

  const catBtns = document.querySelectorAll('.pill-btn[data-cat]');
  const searchInput = document.getElementById('filter-search');
  let activeCat = 'all';

  function applyFilter() {
    const q = (searchInput?.value || '').trim().toLowerCase();
    document.querySelectorAll('[data-searchable]').forEach((card) => {
      const cat = card.getAttribute('data-cat') || 'all';
      const hay = (card.getAttribute('data-searchable') || '').toLowerCase();
      const show = (activeCat === 'all' || cat === activeCat) && (!q || hay.includes(q));
      if (show) {
        card.style.display = '';
        card.classList.add('in');
        card.classList.remove('filter-fade');
        void card.offsetWidth;
        card.classList.add('filter-fade');
      } else {
        card.style.display = 'none';
        card.classList.remove('filter-fade');
      }
    });
  }

  catBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCat = btn.dataset.cat;
      catBtns.forEach((b) => b.classList.toggle('active', b === btn));
      applyFilter();
    });
  });
  searchInput?.addEventListener('input', applyFilter);
})();
