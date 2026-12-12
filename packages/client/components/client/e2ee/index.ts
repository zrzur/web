import type { Client } from "@zrzur/sdk/solid";

import { E2ee } from "./E2ee";

export {
  type CallKey,
  type E2eeStatus,
  E2ee,
  E2eeSendError,
  IDLE_LOCK_MS,
} from "./E2ee";
export { encryptedChats } from "./registry";

const attached = new WeakMap<Client, E2ee>();

/**
 * The client's encryption, made on first use. Each time the client is ready
 * it checks whether the account switched encryption on.
 */
export function e2eeOf(client: Client): E2ee {
  let e2ee = attached.get(client);
  if (!e2ee) {
    const made = new E2ee(client);
    e2ee = made;
    attached.set(client, made);
    client.on("ready", () => void made.refresh());
    client.on("logout", () => made.dispose());
    if (client.user) void made.refresh();
  }
  return e2ee;
}

/** Install on a new client (Instance); a stand-in without events is left alone */
export function installE2ee(client: Client) {
  if (typeof (client as Partial<Client>).on !== "function") return;
  e2eeOf(client);
}
