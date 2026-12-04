/**
 * Demo 05 — Rubika User Account Client & Rubino Assistant (Rubixo.js)
 */
import { AccountClient, RubinoClient, StringSession } from "../src/index.js";

export async function runUserbotDemo(encodedSession) {
  const account = new AccountClient({ session: new StringSession(encodedSession) });
  const rubino = new RubinoClient(account);
  const me = await account.getMe();
  const profiles = await rubino.getProfileList({ limit: 5 });
  return { me, profiles };
}
