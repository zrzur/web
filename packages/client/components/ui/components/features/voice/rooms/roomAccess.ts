import type { Channel, Client } from "@zrzur/sdk/solid";

/**
 * Who may do what in a member's temporary room, as the server decides it
 * (`crates/delta/src/routes/channels/voice_rooms.rs`):
 *
 * - its owner (`voice.temporary`, which moves with a hand-over) controls it
 * - a moderator, someone who manages permissions in it, controls it too
 * - everyone else, also the people inside, controls nothing
 *
 * A locked room takes Connect from every role, a hidden one View as well;
 * only the owner, the people let in, and moderators (Move Members in the
 * server) still get in. The SDK's calculator does not know that rule yet,
 * so the app asks here before it offers a join.
 */

const CONNECT = 1n << 30n;
const SPEAK = 1n << 31n;

/** The owner's say, a moderator's, or none */
export type RoomRole = "owner" | "moderator";

export function roomRole(
  channel: Channel | undefined,
  userId: string | undefined,
): RoomRole | undefined {
  if (!channel?.temporaryForId || !userId) return;
  if (channel.temporaryForId === userId) return "owner";
  if (channel.havePermission("ManagePermissions")) return "moderator";
}

/** Someone's own override in the room, as bits */
function overrideOf(channel: Channel, userId: string) {
  const entry = channel.memberPermissions?.[userId];
  return { a: BigInt(entry?.a ?? 0), d: BigInt(entry?.d ?? 0) };
}

/** Let in: may see and join the room while it is locked or hidden */
export function isLetIn(channel: Channel, userId: string) {
  return (overrideOf(channel, userId).a & CONNECT) !== 0n;
}

/** Removed by the room's owner: kept out until let in again */
export function isRemoved(channel: Channel, userId: string) {
  return (overrideOf(channel, userId).d & CONNECT) !== 0n;
}

/** Muted in this room only */
export function isRoomMuted(channel: Channel, userId: string) {
  return (overrideOf(channel, userId).d & SPEAK) !== 0n;
}

/** Everyone the room was opened to, its owner aside */
export function roomGuests(channel: Channel): string[] {
  return Object.keys(channel.memberPermissions ?? {}).filter(
    (id) => id !== channel.temporaryForId && isLetIn(channel, id),
  );
}

/** Everyone removed from the room */
export function roomRemoved(channel: Channel): string[] {
  return Object.keys(channel.memberPermissions ?? {}).filter(
    (id) => id !== channel.temporaryForId && isRemoved(channel, id),
  );
}

/**
 * Whether this user can join the voice channel. For a temporary room the
 * server's lock rule is applied on top of what the SDK works out.
 */
export function canJoinVoice(channel: Channel, userId: string | undefined) {
  if (!channel.havePermission("Connect")) return false;
  const voice = channel.voice;
  if (!channel.temporaryForId || !userId || !(voice?.locked || voice?.hidden))
    return true;
  if (channel.temporaryForId === userId) return true;
  if (isRemoved(channel, userId)) return false;
  if (isLetIn(channel, userId)) return true;
  // the server's owner, administrators and moderators still get in
  return !!channel.server?.havePermission("MoveMembers");
}

/** What a person found by the room's search is, seen from this room */
export type FoundState =
  | { kind: "owner" }
  | { kind: "here" }
  | { kind: "letIn" }
  | { kind: "removed" }
  | { kind: "elsewhere"; room: string }
  | { kind: "free" };

/**
 * Where someone is, for the search in the room's controls. Only rooms this
 * user can see are named: a hidden room another member is in stays unnamed
 * (the client is never told about it).
 */
export function foundState(
  channel: Channel,
  userId: string,
  others: Channel[],
): FoundState {
  if (userId === channel.temporaryForId) return { kind: "owner" };
  if (channel.voiceParticipants.has(userId)) return { kind: "here" };
  if (isRemoved(channel, userId)) return { kind: "removed" };
  const elsewhere = others.find(
    (other) =>
      other.id !== channel.id &&
      other.isVoice &&
      other.havePermission("ViewChannel") &&
      other.voiceParticipants.has(userId),
  );
  if (elsewhere) return { kind: "elsewhere", room: elsewhere.name ?? "" };
  if (isLetIn(channel, userId)) return { kind: "letIn" };
  return { kind: "free" };
}

/** The room's own controls the SDK has no methods for yet */
export function roomActions(client: Client, channel: Channel) {
  const base = `/channels/${channel.id}/room`;
  // routes newer than the SDK's route list
  const api = client.api as unknown as {
    put(path: string): Promise<unknown>;
    delete(path: string): Promise<unknown>;
  };
  return {
    /** out of the call, and kept out until let in again */
    remove: (userId: string) => api.put(`${base}/removed/${userId}`),
    mute: (userId: string) => api.put(`${base}/muted/${userId}`),
    unmute: (userId: string) => api.delete(`${base}/muted/${userId}`),
  };
}

/**
 * Why this user can't join: no Connect at all, or a room its owner locked
 * (and did not let them into). Nothing when they can.
 */
export function joinRefusal(
  channel: Channel,
  userId: string | undefined,
): "permission" | "locked" | undefined {
  if (!channel.havePermission("Connect")) return "permission";
  if (!canJoinVoice(channel, userId)) return "locked";
}
