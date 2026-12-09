import type { Server } from "@zrzur/sdk/solid";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";

/**
 * Open a ticket with a server's staff, or go to the one already open: the
 * server menu's ticket entry and the Tickets row of the channel list do the
 * same. `mine()` is the ticket this person has open in the server, if any.
 */
export function useOpenTicket(server: () => Server) {
  const client = useClient();
  const { openModal, showError } = useModals();
  const navigate = useNavigate();
  const state = useState();

  const mine = () => {
    const me = client().user?.id;
    return server().channels.find(
      (channel) =>
        channel.ticket?.openerId === me && channel.ticket?.closed === false,
    );
  };

  async function open() {
    const go = (channelId: string) => {
      navigate(`/server/${server().id}/channel/${channelId}`);
      // phones: like a channel, opening it slides the channel list away
      state.appDrawer()?.setShown(true);
    };
    const ticket = mine();
    if (ticket) return go(ticket.id);
    // a server with kinds of ticket asks which one first
    if (server().tickets?.types.length) {
      state.appDrawer()?.setShown(true);
      return openModal({ type: "open_ticket", server: server() });
    }
    try {
      go((await server().openTicket()).id);
    } catch (error) {
      showError(error);
    }
  }

  return { mine, open };
}
