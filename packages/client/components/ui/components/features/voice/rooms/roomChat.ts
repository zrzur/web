import type { Channel } from "@zrzur/sdk/solid";

/**
 * The chat of a voice room (proposal 0004, DECISIONS K10): one chat per room,
 * chosen by the server owner, the same for everyone in the call, here and in
 * Zrzur Voice.
 *
 * - default: the room's own messages (a voice room is a text channel too)
 * - or a text channel of the same server linked to the room (`voice.chat`)
 *
 * A link the reader cannot follow (the channel is gone, not loaded, not
 * visible to them, or no longer a plain text channel) falls back to the
 * room's own messages, and the app says so.
 */

/**
 * The voice information with the linked chat. The SDK hydrates the API's
 * `voice.chat` as `voice.chat` once it knows the field (sdk-js, proposal
 * 0004 step 2); until then this reads `undefined`, the room's own messages.
 */
type VoiceWithChat = NonNullable<Channel["voice"]> & { chat?: string | null };

/** The id of the text channel linked to the room, if any */
export function linkedChatId(room: Channel): string | undefined {
  const chat = (room.voice as VoiceWithChat | undefined)?.chat;
  return typeof chat === "string" && chat ? chat : undefined;
}

/**
 * Whether a channel can be a voice room's chat: a server text channel that
 * holds messages (not a voice room, a thread or a forum), other than the
 * room, in the room's server
 */
export function isChatCandidate(room: Channel, channel: Channel): boolean {
  return (
    channel.type === "TextChannel" &&
    channel.id !== room.id &&
    !!room.serverId &&
    channel.serverId === room.serverId &&
    !channel.isVoice &&
    !channel.isThread &&
    !channel.isForum
  );
}

/**
 * The channels the settings offer as the room's chat: the candidates the
 * editor can see, in the server's order
 */
export function chatChoices(room: Channel, channels: Channel[]): Channel[] {
  return channels.filter(
    (channel) =>
      isChatCandidate(room, channel) && channel.havePermission("ViewChannel"),
  );
}

export interface RoomChat {
  /** The channel whose messages are shown and written to */
  channel: Channel;
  /** A linked text channel is shown (not the room's own messages) */
  linked: boolean;
  /** A chat is linked, but this reader cannot be shown it */
  fallback: boolean;
}

/**
 * The chat to show for a voice room
 * @param room Voice room
 * @param lookup Finds a channel the session knows
 */
export function roomChat(
  room: Channel,
  lookup: (id: string) => Channel | undefined,
): RoomChat {
  const id = linkedChatId(room);
  if (!id) return { channel: room, linked: false, fallback: false };

  const target = lookup(id);
  if (
    target &&
    isChatCandidate(room, target) &&
    target.havePermission("ViewChannel")
  ) {
    return { channel: target, linked: true, fallback: false };
  }

  return { channel: room, linked: false, fallback: true };
}

/** Rooms made by a room maker follow its chat: no setting of their own */
export function hasChatSetting(room: Channel): boolean {
  return (
    room.type === "TextChannel" &&
    !!room.serverId &&
    room.isVoice &&
    !room.temporaryForId
  );
}
