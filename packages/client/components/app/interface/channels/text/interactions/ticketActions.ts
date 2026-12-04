import type { Client } from "@zrzur/sdk/solid";

import { saveText, ticketTranscript } from "../../../../../../src/interface/tickets/transcript";
import type { useModals } from "@revolt/modal";
import {
  type FieldValue,
  type RawKind,
  loadTickets,
  openTicket,
  remindTicket,
} from "@revolt/app/interface/settings/server/tickets/api";
import { serverTickets } from "@revolt/app/interface/settings/server/tickets/store";

import { openLocalForm } from "./store";
import type { Modal } from "./types";

/** The author of messages the server posts itself (ticket panels, welcomes) */
export const SYSTEM_AUTHOR = "00000000000000000000000000";

/** Ids the app handles itself on a server's own messages: no bot involved */
export const isTicketAction = (customId: string) => customId.startsWith("zt:");

type Tools = {
  client: Client;
  serverId: string;
  channelId: string;
  navigate?: (path: string) => void;
  modals: ReturnType<typeof useModals>;
  /**
   * The member already has a ticket open and the server allows one: they
   * are taken to it instead of a new one, and told so
   */
  onExisting?: () => void;
};

/** When a ULID was made, in ms */
const ulidTime = (id: string) => {
  const digits = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  let time = 0;
  for (const char of id.slice(0, 10).toUpperCase())
    time = time * 32 + digits.indexOf(char);
  return time;
};

/**
 * A button or menu of a ticket panel or a ticket's message (the server's,
 * or a bot's), used:
 * - `zt:open:<kind>` (button) or `zt:open` (menu, the value is the kind):
 *   shows the kind's form (or the server's) when there is one, then opens a
 *   ticket of that kind and goes to it
 * - `zt:close`, `zt:claim`, `zt:transcript`, `zt:remind`, `zt:reopen`,
 *   `zt:delete` or the `zt:actions` menu: in the ticket the message is in
 */
export async function runTicketAction(
  tools: Tools,
  customId: string,
  values?: string[],
) {
  const { client, serverId, channelId, navigate, modals } = tools;
  const action =
    customId === "zt:actions" ? `zt:${values?.[0] ?? ""}` : customId;

  if (action === "zt:open" || action.startsWith("zt:open:")) {
    const server = client.servers.get(serverId);
    if (!server) return;
    const kind =
      action === "zt:open"
        ? values?.[0]
        : action.slice("zt:open:".length) || undefined;
    // the kinds and forms as the API has them: the app's server model has
    // no forms
    const tickets = serverTickets(client, server);
    const types: RawKind[] =
      tickets?.types ?? (server.tickets?.types as RawKind[] | undefined) ?? [];
    // a server with kinds needs one: a plain "zt:open" button lets the
    // member pick, as the server menu's entry does
    if (toOpenTicket(tools, tickets?.max_open)) return;
    if (!kind && types.length > 1) {
      modals.openModal({ type: "open_ticket", server });
      return;
    }
    const chosen = kind ?? (types.length === 1 ? types[0].id : undefined);
    await openWithForm(tools, chosen);
    return;
  }

  const channel = client.channels.get(channelId);
  if (!channel?.ticket) return;
  switch (action) {
    case "zt:close":
      if (!channel.ticket.closed)
        modals.openModal({ type: "close_ticket", channel });
      return;
    case "zt:claim":
      if (channel.ticket.claimedById === client.user?.id)
        await channel.unclaimTicket();
      else await channel.claimTicket();
      return;
    case "zt:transcript":
      saveText(`${channel.name}.txt`, await ticketTranscript(channel));
      return;
    case "zt:remind":
      await remindTicket(client, serverId, channel.id);
      return;
    case "zt:reopen":
      if (channel.ticket.closed) await channel.reopenTicket();
      return;
    case "zt:delete":
      modals.openModal({ type: "delete_channel", channel });
      return;
  }
}

/**
 * The member's open ticket, when the server allows one at a time (its
 * default): they are taken to it and told so, instead of a new one
 * @returns They were taken to it
 */
function toOpenTicket(
  tools: Omit<Tools, "modals">,
  maxOpen: number | undefined,
) {
  const { client, serverId, navigate } = tools;
  const server = client.servers.get(serverId);
  if (!server || (maxOpen || 1) > 1) return false;
  const mine = server.channels.find(
    (channel) =>
      channel.ticket &&
      !channel.ticket.closed &&
      channel.ticket.openerId === client.user?.id,
  );
  if (!mine) return false;
  tools.onExisting?.();
  navigate?.(`/server/${serverId}/channel/${mine.id}`);
  return true;
}

/**
 * Open a ticket of this kind: its form first (the kind's, else the
 * server's) when there is one, in the same dialog as a bot's form; then
 * to the new ticket
 */
export async function openWithForm(
  tools: Omit<Tools, "modals">,
  kind: string | undefined,
  subject?: string,
) {
  const { client, serverId, channelId, navigate } = tools;
  const server = client.servers.get(serverId);
  if (!server) return;
  // not loaded yet: asked now, so the form is never skipped
  const tickets =
    serverTickets(client, server) ??
    (await loadTickets(client, serverId).catch(() => undefined));
  // one open ticket per member (the server's default): to it, no form
  if (toOpenTicket(tools, tickets?.max_open)) return;
  const form =
    tickets?.types?.find((type) => type.id === kind)?.form ?? tickets?.form;
  const open = async (fields?: FieldValue[]) => {
    const asked = Date.now();
    const channel = await openTicket(client, serverId, {
      ...(kind ? { kind } : {}),
      ...(subject ? { subject } : {}),
      ...(fields?.length ? { fields } : {}),
    });
    // the server answers with the member's open ticket when they have one
    // (made well before this request): say so
    if (ulidTime(channel._id) < asked - 60_000) tools.onExisting?.();
    navigate?.(`/server/${serverId}/channel/${channel._id}`);
  };
  if (form?.components?.length) {
    openLocalForm(channelId, form as Modal, (fields) =>
      open(fields as FieldValue[]),
    );
    return;
  }
  await open();
}
