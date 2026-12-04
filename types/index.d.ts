export declare const ChatType: Readonly<{
  USER: "User";
  BOT: "Bot";
  GROUP: "Group";
  CHANNEL: "Channel";
}>;

export declare const ForwardedFrom: Readonly<{
  USER: "User";
  CHANNEL: "Channel";
  BOT: "Bot";
}>;

export declare const PaymentStatus: Readonly<{
  PAID: "Paid";
  NOT_PAID: "NotPaid";
}>;

export declare const PollStatus: Readonly<{
  OPEN: "Open";
  CLOSED: "Closed";
}>;

export declare const LiveLocationStatus: Readonly<{
  STOPPED: "Stopped";
  LIVE: "Live";
}>;

export declare const ButtonSelectionType: Readonly<{
  TEXT_ONLY: "TextOnly";
  TEXT_IMG_THU: "TextImgThu";
  TEXT_IMG_BIG: "TextImgBig";
}>;

export declare const ButtonSelectionSearch: Readonly<{
  NONE: "None";
  LOCAL: "Local";
  API: "Api";
}>;

export declare const ButtonSelectionGet: Readonly<{
  LOCAL: "Local";
  API: "Api";
}>;

export declare const ButtonCalendarType: Readonly<{
  DATE_PERSIAN: "DatePersian";
  DATE_GREGORIAN: "DateGregorian";
}>;

export declare const ButtonTextboxKeypad: Readonly<{
  STRING: "String";
  NUMBER: "Number";
}>;

export declare const ButtonTextboxLine: Readonly<{
  SINGLE_LINE: "SingleLine";
  MULTI_LINE: "MultiLine";
}>;

export declare const ButtonLocationType: Readonly<{
  PICKER: "Picker";
  VIEW: "View";
}>;

export declare const ButtonType: Readonly<{
  SIMPLE: "Simple";
  SELECTION: "Selection";
  CALENDAR: "Calendar";
  NUMBER_PICKER: "NumberPicker";
  STRING_PICKER: "StringPicker";
  LOCATION: "Location";
  PAYMENT: "Payment";
  CAMERA_IMAGE: "CameraImage";
  CAMERA_VIDEO: "CameraVideo";
  GALLERY_IMAGE: "GalleryImage";
  GALLERY_VIDEO: "GalleryVideo";
  FILE: "File";
  AUDIO: "Audio";
  RECORD_AUDIO: "RecordAudio";
  MY_PHONE_NUMBER: "MyPhoneNumber";
  MY_LOCATION: "MyLocation";
  TEXTBOX: "Textbox";
  LINK: "Link";
  ASK_MY_PHONE_NUMBER: "AskMyPhoneNumber";
  ASK_LOCATION: "AskLocation";
  BARCODE: "Barcode";
}>;

export declare const ButtonLinkType: Readonly<{
  URL: "url";
  JOIN_CHANNEL: "joinchannel";
}>;

export declare const MessageSender: Readonly<{
  USER: "User";
  BOT: "Bot";
}>;

export declare const UpdateType: Readonly<{
  UPDATED_MESSAGE: "UpdatedMessage";
  NEW_MESSAGE: "NewMessage";
  REMOVED_MESSAGE: "RemovedMessage";
  STARTED_BOT: "StartedBot";
  STOPPED_BOT: "StoppedBot";
  UPDATED_PAYMENT: "UpdatedPayment";
}>;

export declare const ChatKeypadType: Readonly<{
  NONE: "None";
  NEW: "New";
  REMOVE: "Remove";
}>;

export declare const UpdateEndpointType: Readonly<{
  RECEIVE_UPDATE: "ReceiveUpdate";
  RECEIVE_INLINE_MESSAGE: "ReceiveInlineMessage";
  RECEIVE_QUERY: "ReceiveQuery";
  GET_SELECTION_ITEM: "GetSelectionItem";
  SEARCH_SELECTION_ITEMS: "SearchSelectionItems";
}>;

export declare class RubixoError extends Error {
  details: Record<string, unknown>;
  constructor(message: string, details?: Record<string, unknown>);
}

export declare class RubixoApiError extends RubixoError {
  status: number;
  method: string;
  payload: unknown;
  constructor(message: string, options?: { status?: number; method?: string; payload?: unknown });
}

export declare class RubixoRateLimitError extends RubixoApiError {
  retryAfter: number;
  constructor(message: string, options?: { status?: number; method?: string; payload?: unknown; retryAfter?: number });
}

export declare class RubixoNetworkError extends RubixoError {
  cause?: unknown;
  constructor(message: string, options?: { cause?: unknown; details?: Record<string, unknown> });
}

export declare class RubixoTimeoutError extends RubixoNetworkError {
  timeoutMs: number;
  constructor(message: string, options?: { timeoutMs?: number; cause?: unknown });
}

export declare const fmt: Readonly<{
  bold(text: string): string;
  italic(text: string): string;
  code(text: string): string;
  pre(text: string, lang?: string): string;
  strike(text: string): string;
  underline(text: string): string;
  spoiler(text: string): string;
  quote(text: string): string;
  link(text: string, url: string): string;
  mention(text: string, userId: string): string;
}>;

export interface RubikaButton {
  id: string;
  type: string;
  button_text: string;
  [key: string]: unknown;
}

export interface RubikaKeypad {
  rows: Array<{ buttons: RubikaButton[] }>;
  resize_keyboard?: boolean;
  on_time_keyboard?: boolean;
}

export declare const ButtonBuilder: Readonly<{
  simple(id: string, text: string): RubikaButton;
  link(id: string, text: string, url: string): RubikaButton;
  joinChannel(id: string, text: string, username: string, askJoin?: boolean): RubikaButton;
  selection(id: string, text: string, options?: Record<string, unknown>): RubikaButton;
  calendar(id: string, text: string, options?: Record<string, unknown>): RubikaButton;
  numberPicker(id: string, text: string, options?: Record<string, unknown>): RubikaButton;
  stringPicker(id: string, text: string, items?: string[], options?: { defaultValue?: string; title?: string }): RubikaButton;
  textbox(id: string, text: string, options?: Record<string, unknown>): RubikaButton;
  location(id: string, text: string, options?: Record<string, unknown>): RubikaButton;
  payment(id: string, text: string): RubikaButton;
  cameraImage(id: string, text: string): RubikaButton;
  cameraVideo(id: string, text: string): RubikaButton;
  galleryImage(id: string, text: string): RubikaButton;
  galleryVideo(id: string, text: string): RubikaButton;
  file(id: string, text: string): RubikaButton;
  audio(id: string, text: string): RubikaButton;
  recordAudio(id: string, text: string): RubikaButton;
  myPhoneNumber(id: string, text: string): RubikaButton;
  askPhoneNumber(id: string, text: string): RubikaButton;
  myLocation(id: string, text: string): RubikaButton;
  askLocation(id: string, text: string): RubikaButton;
  barcode(id: string, text: string): RubikaButton;
}>;

export declare class Keyboard {
  row(...buttons: RubikaButton[]): this;
  add(button: RubikaButton): this;
  resize(flag?: boolean): this;
  oneTime(flag?: boolean): this;
  build(): RubikaKeypad;
}

export declare class MessageBuilder {
  constructor(initialText?: string);
  text(value: string): this;
  line(value?: string): this;
  bold(value: string): this;
  italic(value: string): this;
  code(value: string): this;
  pre(value: string, lang?: string): this;
  link(label: string, url: string): this;
  inlineKeypad(keypad: Keyboard | RubikaKeypad): this;
  chatKeypad(keypad: Keyboard | RubikaKeypad, keypadType?: string): this;
  removeChatKeypad(): this;
  replyTo(messageId: string): this;
  silent(flag?: boolean): this;
  toPayload(chatId: string): Record<string, unknown>;
  send(bot: BotClient, chatId: string): Promise<Record<string, unknown>>;
}

export type FilterFn = (ctx: UpdateContext) => boolean | Promise<boolean>;

export declare const filters: Readonly<{
  any(): FilterFn;
  text(exact?: string): FilterFn;
  command(name: string | string[]): FilterFn;
  regex(pattern: RegExp | string): FilterFn;
  button(id: string | string[] | RegExp): FilterFn;
  chatType(type: string | string[]): FilterFn;
  privateOnly(): FilterFn;
  groupOnly(): FilterFn;
  channelOnly(): FilterFn;
  hasFile(): FilterFn;
  hasLocation(): FilterFn;
  hasContact(): FilterFn;
  sender(id: string | string[]): FilterFn;
  and(...fns: FilterFn[]): FilterFn;
  or(...fns: FilterFn[]): FilterFn;
  not(fn: FilterFn): FilterFn;
}>;

export interface FSMStorage {
  getState(key: string): Promise<string | null> | string | null;
  setState(key: string, state: string | null): Promise<void> | void;
  getData(key: string): Promise<Record<string, unknown>> | Record<string, unknown>;
  setData(key: string, data: Record<string, unknown>): Promise<void> | void;
  updateData(key: string, patch: Record<string, unknown>): Promise<Record<string, unknown>> | Record<string, unknown>;
  clear(key: string): Promise<void> | void;
}

export declare class MemoryStorage implements FSMStorage {
  getState(key: string): Promise<string | null>;
  setState(key: string, state: string | null): Promise<void>;
  getData(key: string): Promise<Record<string, unknown>>;
  setData(key: string, data: Record<string, unknown>): Promise<void>;
  updateData(key: string, patch: Record<string, unknown>): Promise<Record<string, unknown>>;
  clear(key: string): Promise<void>;
}

export declare class TTLMemoryStorage implements FSMStorage {
  constructor(options?: { ttlMs?: number; maxEntries?: number });
  getState(key: string): Promise<string | null>;
  setState(key: string, state: string | null): Promise<void>;
  getData(key: string): Promise<Record<string, unknown>>;
  setData(key: string, data: Record<string, unknown>): Promise<void>;
  updateData(key: string, patch: Record<string, unknown>): Promise<Record<string, unknown>>;
  clear(key: string): Promise<void>;
}

export interface CloudflareKVNamespace {
  get(key: string, type?: string): Promise<unknown>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
}

export declare class KVStorage implements FSMStorage {
  constructor(kv: CloudflareKVNamespace, options?: { prefix?: string; ttlSeconds?: number });
  getState(key: string): Promise<string | null>;
  setState(key: string, state: string | null): Promise<void>;
  getData(key: string): Promise<Record<string, unknown>>;
  setData(key: string, data: Record<string, unknown>): Promise<void>;
  updateData(key: string, patch: Record<string, unknown>): Promise<Record<string, unknown>>;
  clear(key: string): Promise<void>;
}

export interface CloudflareD1Database {
  prepare(query: string): {
    bind(...values: unknown[]): {
      first<T = Record<string, unknown>>(): Promise<T | null>;
      run(): Promise<unknown>;
    };
    run(): Promise<unknown>;
  };
}

export declare class D1Storage implements FSMStorage {
  constructor(db: CloudflareD1Database, options?: { table?: string; ttlSeconds?: number; autoCreate?: boolean });
  ensureTable(): Promise<void>;
  getState(key: string): Promise<string | null>;
  setState(key: string, state: string | null): Promise<void>;
  getData(key: string): Promise<Record<string, unknown>>;
  setData(key: string, data: Record<string, unknown>): Promise<void>;
  updateData(key: string, patch: Record<string, unknown>): Promise<Record<string, unknown>>;
  clear(key: string): Promise<void>;
}

export declare class FSMContext {
  storage: FSMStorage;
  key: string;
  constructor(storage: FSMStorage, key: string);
  getState(): Promise<string | null>;
  setState(state: string | null): Promise<void>;
  getData(): Promise<Record<string, unknown>>;
  setData(data: Record<string, unknown>): Promise<void>;
  updateData(patch: Record<string, unknown>): Promise<Record<string, unknown>>;
  clear(): Promise<void>;
}

export type UpdateHandler = (ctx: UpdateContext) => unknown | Promise<unknown>;
export type MiddlewareFn = (ctx: UpdateContext, next: () => Promise<void>) => unknown | Promise<unknown>;

export declare class Router {
  name: string;
  constructor(name?: string);
  use(middleware: MiddlewareFn): this;
  onUpdate(filterOrHandler: FilterFn | UpdateHandler, handler?: UpdateHandler): this;
  onInline(filterOrHandler: FilterFn | UpdateHandler, handler?: UpdateHandler): this;
  command(name: string | string[], handler: UpdateHandler): this;
  button(id: string | string[] | RegExp, handler: UpdateHandler): this;
  includeRouter(router: Router): this;
}

export declare class UpdateContext {
  bot: BotClient;
  raw: Record<string, unknown>;
  isInline: boolean;
  env: Record<string, unknown> | null;
  executionCtx: unknown;
  state: Record<string, unknown>;
  readonly updateType: string | null;
  readonly message: Record<string, unknown>;
  readonly chatId: string | null;
  readonly chatType: string | null;
  readonly messageId: string | null;
  readonly senderId: string | null;
  readonly text: string;
  readonly buttonId: string | null;
  readonly isCommand: boolean;
  readonly command: string | null;
  readonly args: string[];
  constructor(
    bot: BotClient,
    raw: Record<string, unknown>,
    options?: { isInline?: boolean; env?: Record<string, unknown> | null; executionCtx?: unknown }
  );
  fsm(customKey?: string): FSMContext;
  reply(text: string, options?: Record<string, unknown>): Promise<Record<string, unknown>>;
  replyKeypad(text: string, keypad: Keyboard | RubikaKeypad, options?: Record<string, unknown>): Promise<Record<string, unknown>>;
  edit(text: string, options?: Record<string, unknown>): Promise<Record<string, unknown>>;
  delete(messageId?: string): Promise<Record<string, unknown>>;
  forward(toChatId: string, options?: Record<string, unknown>): Promise<Record<string, unknown>>;
  pin(options?: Record<string, unknown>): Promise<Record<string, unknown>>;
}

export declare class MetricsRegistry {
  inc(name: string, by?: number): void;
  setGauge(name: string, value: number): void;
  getCounter(name: string): number;
  getGauge(name: string): number;
  snapshot(): { counters: Record<string, number>; gauges: Record<string, number>; uptimeSeconds: number };
  reset(): void;
  toPrometheus(prefix?: string): string;
}

export interface BotClientOptions {
  baseUrl?: string;
  timeoutMs?: number;
  maxRetries?: number;
  retryBaseDelayMs?: number;
  storage?: FSMStorage | null;
  metrics?: MetricsRegistry | null;
  fetchImpl?: typeof fetch | null;
  pollIntervalMs?: number;
}

export declare function timingSafeEqual(a: string, b: string): boolean;

export declare class BotClient {
  token: string;
  baseUrl: string;
  timeoutMs: number;
  maxRetries: number;
  retryBaseDelayMs: number;
  storage: FSMStorage | null;
  metrics: MetricsRegistry;
  router: Router;
  pollIntervalMs: number;
  constructor(token: string, options?: BotClientOptions);
  use(middleware: MiddlewareFn): this;
  onUpdate(filterOrHandler: FilterFn | UpdateHandler, handler?: UpdateHandler): this;
  onInline(filterOrHandler: FilterFn | UpdateHandler, handler?: UpdateHandler): this;
  command(name: string | string[], handler: UpdateHandler): this;
  button(id: string | string[] | RegExp, handler: UpdateHandler): this;
  includeRouter(router: Router): this;
  onError(handler: (err: unknown, ctx: UpdateContext) => unknown | Promise<unknown>): this;
  registerPlugin(plugin: ((bot: BotClient) => unknown) | { install(bot: BotClient): unknown }): this;
  request(method: string, payload?: Record<string, unknown>): Promise<Record<string, unknown>>;
  getMe(): Promise<Record<string, unknown>>;
  sendMessage(params: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendSticker(params: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendFile(params: Record<string, unknown>): Promise<Record<string, unknown>>;
  requestSendFile(type: string): Promise<Record<string, unknown>>;
  uploadFileBytes(uploadUrl: string, bytes: Uint8Array | ArrayBuffer, filename: string, mimeType?: string): Promise<Record<string, unknown>>;
  getFile(fileId: string): Promise<Record<string, unknown>>;
  downloadFileBytes(fileId: string): Promise<Uint8Array>;
  sendPoll(params: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendLocation(params: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendContact(params: Record<string, unknown>): Promise<Record<string, unknown>>;
  getUpdates(params?: { offsetId?: string | null; limit?: number }): Promise<Record<string, unknown>>;
  getChat(chatId: string): Promise<Record<string, unknown>>;
  forwardMessage(params: Record<string, unknown>): Promise<Record<string, unknown>>;
  editMessageText(params: Record<string, unknown>): Promise<Record<string, unknown>>;
  editMessageKeypad(params: Record<string, unknown>): Promise<Record<string, unknown>>;
  deleteMessage(params: Record<string, unknown>): Promise<Record<string, unknown>>;
  setCommands(commands: Array<{ command: string; description: string }>): Promise<Record<string, unknown>>;
  updateBotEndpoints(url: string, type: string): Promise<Record<string, unknown>>;
  pinChatMessage(params: Record<string, unknown>): Promise<Record<string, unknown>>;
  unpinChatMessage(params: Record<string, unknown>): Promise<Record<string, unknown>>;
  unpinAllChatMessages(chatId: string): Promise<Record<string, unknown>>;
  getChatAdministrators(chatId: string): Promise<Record<string, unknown>>;
  getChatMemberCount(chatId: string): Promise<Record<string, unknown>>;
  banChatMember(params: Record<string, unknown>): Promise<Record<string, unknown>>;
  unbanChatMember(params: Record<string, unknown>): Promise<Record<string, unknown>>;
  verifyWebhookSecret(provided: string | null | undefined, expected: string): boolean;
  processUpdate(rawUpdate: Record<string, unknown>, options?: { isInline?: boolean; env?: Record<string, unknown> | null; executionCtx?: unknown }): Promise<boolean>;
  startPolling(options?: { limit?: number; offsetId?: string | null }): Promise<void>;
  stop(): void;
  health(): {
    ok: true;
    sdk: string;
    version: string;
    running: boolean;
    uptimeMs: number;
    handlers: { update: number; inline: number };
    metrics: ReturnType<MetricsRegistry["snapshot"]>;
  };
}

export interface CloudflareHandlerOptions {
  webhookPath?: string;
  inlinePath?: string;
  healthPath?: string;
  metricsPath?: string;
  secretEnvKey?: string;
  secret?: string;
  secretHeader?: string;
  useWaitUntil?: boolean;
}

export declare function createCloudflareHandler<Env = Record<string, unknown>>(
  botOrFactory: BotClient | ((env: Env) => BotClient | Promise<BotClient>),
  options?: CloudflareHandlerOptions
): {
  fetch(request: Request, env?: Env, ctx?: unknown): Promise<Response>;
};

export declare class FakeBot extends BotClient {
  calls: Array<{ method: string; payload: Record<string, unknown> }>;
  readonly lastCall: { method: string; payload: Record<string, unknown> } | null;
  constructor(options?: Partial<BotClientOptions> & { token?: string });
  registerFakeFile(fileId: string, bytes: Uint8Array | string): void;
  clearCalls(): void;
}

export declare function makeUpdate(options?: {
  text?: string;
  chatId?: string;
  chatType?: string;
  senderId?: string;
  messageId?: string;
  buttonId?: string;
  type?: string;
}): Record<string, unknown>;

export declare function makeInlineUpdate(options?: {
  text?: string;
  chatId?: string;
  senderId?: string;
  messageId?: string;
  buttonId?: string;
}): Record<string, unknown>;

export declare class RubikaCrypto {
  static AES_IV: Uint8Array;
  static decodeAuth(auth: string): string;
  static passphrase(auth: string): string;
  static secret(length?: number): string;
  static encrypt(data: string | Record<string, unknown>, key: string): Promise<string>;
  static decrypt(data: string, key: string): Promise<Record<string, unknown>>;
  static createKeys(modulusLength?: number): Promise<{ publicKey: string; privateKeyPem: string; publicPem: string }>;
  static sign(privateKeyPem: string, data: string): Promise<string>;
  static decryptRsaOaep(privateKeyPem: string, base64Ciphertext: string, hash?: string): Promise<string>;
}

export declare class StringSession {
  data: unknown[] | null;
  constructor(encoded?: string | null);
  static load(encoded: string): unknown[] | null;
  static dump(data: unknown[]): string;
  insert(fields: { phoneNumber?: string; auth: string; guid?: string; userAgent?: string; privateKey?: string }): this;
  information(): unknown[] | null;
  toString(): string;
}

export declare class KVSession {
  constructor(kv: CloudflareKVNamespace, key?: string);
  load(): Promise<unknown[] | null>;
  save(data: unknown[]): Promise<void>;
  clear(): Promise<void>;
}

export declare class D1Session {
  constructor(db: CloudflareD1Database, options?: { table?: string; key?: string });
  ensureTable(): Promise<void>;
  load(): Promise<unknown[] | null>;
  save(data: unknown[]): Promise<void>;
  clear(): Promise<void>;
}

export declare class Markdown {
  static toMetadata(input: string): { text: string; metadata?: { meta_data_parts: Array<Record<string, unknown>> } };
}

export declare class Scheduler {
  constructor(options?: { onError?: ((err: unknown, job: { name: string }) => void) | null });
  every(options: { seconds?: number; minutes?: number; hours?: number; name?: string }, fn: () => unknown | Promise<unknown>): this;
  once(options: { delaySeconds: number; name?: string }, fn: () => unknown | Promise<unknown>): this;
  readonly jobs: Array<{ name: string; intervalMs: number; once: boolean }>;
  start(): this;
  stop(): this;
}

export declare class BasePlugin {
  name: string;
  version: string;
  constructor(name?: string, version?: string);
  install(bot: BotClient): void;
  uninstall(bot: BotClient): void;
}

export declare class PluginManager {
  bot: BotClient;
  constructor(bot: BotClient);
  register(plugin: BasePlugin | ((bot: BotClient) => void)): this;
  unregister(name: string): boolean;
  get(name: string): BasePlugin | null;
  list(): string[];
}

export declare class AccountClient {
  constructor(options?: {
    session?: StringSession | string | null;
    auth?: string | null;
    privateKey?: string | null;
    apiUrl?: string | null;
    userAgent?: string;
    clientMeta?: Record<string, string>;
    timeoutMs?: number;
    fetchImpl?: typeof fetch | null;
  });
  discoverEndpoint(): Promise<string>;
  call(method: string, input?: Record<string, unknown>, options?: Record<string, unknown>): Promise<Record<string, unknown>>;
  sendCode(phoneNumber: string, passKey?: string | null): Promise<Record<string, unknown>>;
  signIn(phoneCode: string, phoneNumber: string, phoneCodeHash: string): Promise<Record<string, unknown>>;
  registerDevice(deviceModel?: string, systemVersion?: string): Promise<Record<string, unknown>>;
  getMe(): Promise<Record<string, unknown>>;
  getChats(startId?: string | null): Promise<Record<string, unknown>>;
  sendMessage(objectGuid: string, text: string, options?: { replyToMessageId?: string | null; parseMarkdown?: boolean }): Promise<Record<string, unknown>>;
  editMessage(objectGuid: string, messageId: string, text: string): Promise<Record<string, unknown>>;
  deleteMessages(objectGuid: string, messageIds: string | string[], type?: string): Promise<Record<string, unknown>>;
  forwardMessages(fromObjectGuid: string, toObjectGuid: string, messageIds: string | string[]): Promise<Record<string, unknown>>;
  createPoll(objectGuid: string, question: string, options: string[], opts?: Record<string, unknown>): Promise<Record<string, unknown>>;
}

export declare class RubinoClient {
  account: AccountClient;
  url: string;
  constructor(accountClient: AccountClient, options?: { url?: string });
  call(method: string, input?: Record<string, unknown>): Promise<Record<string, unknown>>;
  getProfileList(options?: { limit?: number; sort?: string; equal?: boolean }): Promise<Record<string, unknown>>;
  getMyProfileInfo(profileId?: string | null): Promise<Record<string, unknown>>;
  follow(followeeId: string, profileId: string): Promise<Record<string, unknown>>;
  unfollow(followeeId: string, profileId: string): Promise<Record<string, unknown>>;
  likePost(options: { postId: string; postProfileId: string; profileId: string }): Promise<Record<string, unknown>>;
  addComment(options: { text: string; postId: string; postProfileId: string; profileId: string }): Promise<Record<string, unknown>>;
}

export type ProxyInput =
  | string
  | { type: "relay"; url: string; secret?: string | null; headerName?: string }
  | ProxyPool;

export declare function parseProxyUrl(input: ProxyInput): Record<string, unknown> | null;

export declare class ProxyPool {
  proxies: Array<Record<string, unknown>>;
  cooldownMs: number;
  constructor(proxies: ProxyInput | ProxyInput[], options?: { cooldownMs?: number; fetchImpl?: typeof fetch | null });
  fetch(url: string | URL, init?: RequestInit): Promise<Response>;
}

export declare function createProxyFetch(
  proxyOrList: ProxyInput | ProxyInput[],
  options?: { cooldownMs?: number; fetchImpl?: typeof fetch | null }
): typeof fetch;
