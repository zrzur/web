import { useLingui } from "@lingui/solid/macro";
import type { Channel, Server } from "@zrzur/sdk/solid";

import { conversationName } from "@revolt/app/interface/channels/conversationName";
import { useClient } from "@revolt/client";
import {
  browseFromPath,
  isBrowsePath,
  pageHost,
} from "@revolt/state/stores/browsePlace";
import type { Part } from "@revolt/state/stores/screenLayoutLogic";
import { videoFromPath, videoSiteName } from "@revolt/state/stores/videoPlace";
import type { IconName } from "@revolt/ui/icons/Icon";

export type PartName = { name: string; sub?: string; icon: IconName };

/** What a part shows, in words, with its icon */
export function usePartName() {
  const { t } = useLingui();
  const client = useClient();
  const placeName = (path?: string): PartName => {
    if (!path) return { name: t`A place`, icon: "compass" };
    const channelId = /\/channel\/([^/]+)/.exec(path)?.[1];
    if (channelId) {
      const channel = client().channels.get(channelId) as Channel | undefined;
      if (channel?.type === "TextChannel")
        return {
          name: channel.name ?? "",
          sub: channel.server?.name,
          icon: channel.isVoice
            ? "speaker-high"
            : channel.isForum
              ? "chats-circle"
              : "hash",
        };
      if (channel)
        return {
          name:
            channel.type === "SavedMessages"
              ? t`Saved notes`
              : (conversationName(channel) ?? t`Conversation`),
          icon: channel.type === "SavedMessages" ? "notebook" : "chat-circle",
        };
      return { name: t`A channel`, icon: "hash" };
    }
    if (path.startsWith("/friends"))
      return { name: t`Friends`, icon: "users-three" };
    if (/^\/video(\/|$)/.test(path)) {
      const video = videoFromPath(path);
      return { name: video ? videoSiteName(video) : t`Video`, icon: "play" };
    }
    if (isBrowsePath(path)) {
      const page = browseFromPath(path);
      return { name: page ? pageHost(page) : t`Web page`, icon: "globe" };
    }
    const serverId = /^\/server\/([^/]+)/.exec(path)?.[1];
    if (serverId)
      return {
        name:
          (client().servers.get(serverId) as Server | undefined)?.name ??
          t`Server`,
        icon: "house",
      };
    return { name: t`Home`, icon: "house" };
  };
  return (part: Part): PartName => {
    switch (part.kind) {
      case "here":
        return { name: t`Where I am`, icon: "compass" };
      case "place":
        return placeName(part.path);
      case "channels":
        return { name: t`Channel list`, icon: "list" };
      case "members":
        return { name: t`Members`, icon: "users-three" };
      case "call":
        return { name: t`The call`, icon: "waveform" };
      case "stage":
        return { name: t`Screen share`, icon: "monitor" };
      case "callchat":
        return { name: t`Call chat`, icon: "chat-centered-text" };
      case "mentions":
        return { name: t`Mentions`, icon: "at" };
      case "chips":
        return { name: t`Channels in one line`, icon: "dots-three" };
      case "clock":
        return { name: t`Clock and date`, icon: "clock" };
      case "picture":
        return { name: t`Picture`, icon: "image" };
      case "shortcuts":
        return { name: t`Shortcuts`, icon: "squares-four" };
      case "voice":
        return { name: t`In voice now`, icon: "speaker-high" };
      case "friends":
        return { name: t`Friends online`, icon: "users" };
      case "chats":
        return { name: t`Conversations`, icon: "chat-circle" };
      case "events":
        return { name: t`Coming events`, icon: "calendar" };
    }
  };
}
