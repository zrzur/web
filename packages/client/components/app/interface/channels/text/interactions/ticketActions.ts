import type { Client } from "@zrzur/sdk/solid";

import { saveText, ticketTranscript } from "../../../../../../src/interface/tickets/transcript";
import type { useModals } from "@revolt/modal";
import { serverTickets } from "@revolt/app/interface/settings/server/tickets/store";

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
};

/**
 * A button or menu of a ticket panel or a ticket's first message, used:
 * - `zt:open:<kind>` (button) or `zt:open` (menu, the value is the kind):
 *   opens a ticket of that kind and goes to it
 * - `zt:close`, `zt:claim`, `zt:transcript` or the `zt:actions` menu: the
 *   same as the ticket's own header actions, in the ticket the message is in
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
    // the kinds as the API has them: the app's server model has no questions
    const types: { id: string; questions?: string[] }[] =
      serverTickets(client, server)?.types ?? server.tickets?.types ?? [];
    // a server with kinds needs one: a plain "zt:open" button lets the
    // member pick, as the server menu's entry does
    if (!kind && types.length > 1) {
      modals.openModal({ type: "open_ticket", server });
      return;
    }
    // a kind with questions asks them first
    const chosen = types.find(
      (type) => type.id === (kind ?? (types.length === 1 ? types[0].id : "")),
    );
    if (chosen?.questions?.length) {
      modals.openModal({ type: "open_ticket", server, kind: chosen.id });
      return;
    }
    const channel = await server.openTicket(
      undefined,
      kind ?? (types.length === 1 ? types[0].id : undefined),
    );
    navigate?.(`/server/${serverId}/channel/${channel.id}`);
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
  }
}
