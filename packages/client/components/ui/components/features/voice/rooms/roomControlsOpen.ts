import { createRoot, createSignal } from "solid-js";

import type { Channel } from "@zrzur/sdk/solid";

import { roomRole } from "./roomAccess";

/**
 * Whether the controls of the call's temporary room are open. Shared by the
 * call's button and the panel it opens above the call; closes when the call
 * changes.
 */
export const [roomControlsOpen, setRoomControlsOpen] = createRoot(() =>
  createSignal(false),
);

/**
 * Whether this user controls the room: the member it belongs to now, or a
 * moderator (someone who manages permissions in it). Nobody else, also not
 * the people inside: the server refuses them every control.
 */
export function controlsRoom(
  channel: Channel | undefined,
  userId: string | undefined,
): boolean {
  return !!roomRole(channel, userId);
}
