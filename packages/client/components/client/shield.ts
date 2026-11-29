import { createSignal } from "solid-js";

import type { AccountAge, Channel, Message } from "@zrzur/sdk/solid";

import { accountAge } from "./age";

/**
 * Zrzur Shield: protections for the person receiving a message, not rules
 * for the sender. Nothing here warns, limits or reports anyone; it only
 * decides what the signed-in person sees.
 *
 * - Message requests: a direct message someone who isn't a friend started
 *   waits in "Message requests" until it is accepted (the server marks it,
 *   see `Channel.requestFor`).
 * - Media from people who aren't friends, in direct messages and groups,
 *   is blurred or hidden. On by default under 18 (blur or hide, never
 *   shown as is); off by default for adults, who may turn it on.
 */

/**
 * Whether the signed-in person is under 18 (or below the minimum age), as
 * the server worked it out from their stated age
 */
export function isUnder18(age: AccountAge | null | undefined = accountAge()) {
  return age?.band === "teen" || age?.band === "under_minimum";
}

/**
 * Whether a conversation waits in Message requests for the signed-in person.
 * Once they are friends it is an ordinary conversation, accepted or not.
 */
export function isPendingRequest(channel: Channel) {
  return (
    channel.type === "DirectMessage" &&
    channel.isMessageRequest &&
    channel.recipient?.relationship !== "Friend"
  );
}

/** What Zrzur Shield does with media from people who aren't friends */
export type MediaShieldMode = "off" | "blur" | "block";

/** Kept on this device, like the other media choices of Privacy */
const KEY = "zrzur:shield-media";

function read(): MediaShieldMode | undefined {
  try {
    const value = globalThis.localStorage?.getItem(KEY);
    return value === "off" || value === "blur" || value === "block"
      ? value
      : undefined;
  } catch {
    return undefined;
  }
}

const [saved, setSaved] = createSignal(read());

/**
 * The media choice in force: under 18 it is blur unless hiding was chosen
 * (it can't be turned off); adults have it off until they choose
 * @param minor Whether the person is under 18
 */
export function mediaShieldMode(minor = isUnder18()): MediaShieldMode {
  const value = saved();
  if (minor) return value === "block" ? "block" : "blur";
  return value ?? "off";
}

/**
 * Change the media choice (on this device)
 * @param mode New choice
 */
export function setMediaShieldMode(mode: MediaShieldMode) {
  setSaved(mode);
  try {
    globalThis.localStorage?.setItem(KEY, mode);
  } catch {
    // storage blocked: the choice lasts until the page closes
  }
}

/**
 * How media is shown, from what is known about where it was sent and who
 * sent it: covered only in direct messages and groups, and never for your
 * own media or a friend's
 */
export function mediaShield(options: {
  mode: MediaShieldMode;
  /** Type of the channel it was sent in */
  channelType?: string;
  /** Sent by the signed-in person */
  fromSelf: boolean;
  /** Sent by a friend */
  fromFriend: boolean;
}): "blur" | "block" | undefined {
  if (options.mode === "off") return undefined;
  if (
    options.channelType !== "DirectMessage" &&
    options.channelType !== "Group"
  )
    return undefined;
  if (options.fromSelf || options.fromFriend) return undefined;
  return options.mode;
}

/**
 * How the media of a message is shown to the signed-in person
 * @param message Message, when the media belongs to one
 */
export function mediaShieldFor(message?: Message) {
  if (!message) return undefined;
  return mediaShield({
    mode: mediaShieldMode(),
    channelType: message.channel?.type,
    fromSelf: !!message.author?.self,
    fromFriend: message.author?.relationship === "Friend",
  });
}
