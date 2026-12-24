import type { Client } from "@zrzur/sdk/solid";

/**
 * Is "Move your server from Discord" switched on on this Zrzur server, and
 * do members get their roles back? Its own small file, so the entry points
 * (Home, the create-server dialog, settings) load nothing more of the move.
 */
export function moveAvailability(client: Client | undefined) {
  const features = client?.configuration?.features as
    | { discord_move?: boolean; discord_move_carry_over?: boolean }
    | undefined;
  return {
    open: features?.discord_move === true,
    carryOver: features?.discord_move_carry_over === true,
  };
}
