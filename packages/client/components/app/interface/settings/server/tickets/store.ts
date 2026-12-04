/**
 * A server's ticket settings as the API has them, for the parts of the app
 * that need more than the app's server model keeps (the rooms, the kinds'
 * emoji and questions): loaded once per server, kept fresh by the settings.
 */
import { createSignal } from "solid-js";

import type { Client, Server } from "@zrzur/sdk/solid";

import { type RawTickets, loadTickets } from "./api";

const [cache, setCache] = createSignal<Record<string, RawTickets | null>>({});
const asked = new Set<string>();

/** Keep what the settings just loaded or saved */
export function keepTickets(serverId: string, tickets: RawTickets | undefined) {
  asked.add(serverId);
  setCache((now) => ({ ...now, [serverId]: tickets ?? null }));
}

/**
 * The server's ticket settings; undefined until loaded. Asked for servers
 * that have tickets set up, and by the people who manage a server (they
 * may be about to set them up).
 */
export function serverTickets(client: Client, server: Server) {
  if (
    !asked.has(server.id) &&
    (server.tickets || server.havePermission("ManageServer"))
  ) {
    asked.add(server.id);
    loadTickets(client, server.id)
      .then((tickets) => keepTickets(server.id, tickets))
      .catch(() => asked.delete(server.id));
  }
  return cache()[server.id] ?? undefined;
}

/** Whether a channel is one of its server's ticket rooms */
export const isTicketRoom = (
  client: Client,
  server: Server | undefined,
  channelId: string,
) =>
  !!server && (serverTickets(client, server)?.rooms ?? []).includes(channelId);
