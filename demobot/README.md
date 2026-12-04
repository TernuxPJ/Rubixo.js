# Rubixo.js Demo Bots (`demobot/`)

Seven ready-to-run showcase bots covering **Rubika Bot API v3**, **User Accounts**, **Rubino**, **FSM (Memory/KV/D1)**, **22-Button Keypads**, **Scheduler**, and **Cloudflare Workers**.

| File | Description | Key Features |
| :--- | :--- | :--- |
| `01_group_manager_bot.mjs` | Group Manager & Anti-Link Bot | Nested `Router`, anti-link regex, `/pin`, `/stats` |
| `02_interactive_shop_fsm_bot.mjs` | Interactive Store & Checkout Bot | `FSMContext`, `Keyboard` & `ButtonBuilder` |
| `03_support_ask_poll_bot.mjs` | Support Ticket & Poll Bot | `bot.ask()` conversations, `sendPoll` |
| `04_media_downloader_bot.mjs` | Media Downloader Bot | `filters.hasFile()`, `downloadFileBytes()` |
| `05_rubika_userbot_and_rubino.mjs` | Rubika Userbot & Rubino Assistant | `AccountClient`, `StringSession`, `RubinoClient` |
| `06_cloudflare_worker_metrics_bot.mjs` | Production Cloudflare Worker Bot | `createCloudflareHandler`, KV/D1 FSM, `/health` & `/metrics` |
| `07_scheduler_broadcast_bot.mjs` | Scheduled Broadcast & Heartbeat Bot | `Scheduler`, `bot.health()` |
