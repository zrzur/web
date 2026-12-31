/**
 * Whether anything of activities is shown at all. Small on purpose: this is
 * the only part of them in the app's first download. Everything else loads
 * when a server that has them on says so.
 */
import type { Channel, Client } from "@zrzur/sdk/solid";

export type Feature =
  | "room_activities"
  | "room_apps"
  | "room_activity_chats"
  | "room_app_ads";

/** What the server has; missing means off */
export function hasFeature(client: Client | undefined, name: Feature) {
  // the settings are a plain field: this is what tells a screen that they came
  client?.configured?.();
  const features = client?.configuration?.features as
    | Partial<Record<Feature, unknown>>
    | undefined;
  return features?.[name] === true;
}

export const activitiesOn = (client: Client | undefined) =>
  hasFeature(client, "room_activities") || hasFeature(client, "room_apps");

/** Runs in a chat: a text channel, a private chat with a person, a group */
export function isChatPlace(channel: Channel | undefined) {
  if (!channel) return false;
  if (channel.type === "Group") return true;
  if (channel.type === "DirectMessage") return !channel.recipient?.bot;
  // a forum is none, its posts are
  return (
    channel.type === "TextChannel" && !channel.isVoiceRoom && !channel.isForum
  );
}

/** A place in which one may run here, as far as this app knows */
export function mayRunIn(
  client: Client | undefined,
  channel: Channel | undefined,
) {
  if (!channel || !activitiesOn(client)) return false;
  if (channel.isVoiceRoom) return !channel.isStage;
  return hasFeature(client, "room_activity_chats") && isChatPlace(channel);
}
