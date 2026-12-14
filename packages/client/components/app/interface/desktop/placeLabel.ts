import { Channel } from "@zrzur/sdk/solid";

import { useLingui } from "@lingui/solid/macro";

import { conversationName } from "@revolt/app/interface/channels/conversationName";
import { useClient } from "@revolt/client";
import { paramsFromPathname } from "@revolt/routing";
import {
  browseFromPath,
  isBrowsePath,
  pageHost,
} from "@revolt/state/stores/browsePlace";
import { videoFromPath, videoSiteName } from "@revolt/state/stores/videoPlace";
import type { IconName } from "@revolt/ui/icons/Icon";

/** How a place is shown: in the title bar, and on a tab */
export type PlaceLabel = {
  name: string;
  image?: string;
  icon?: IconName;
  group?: Channel;
  /** A tab on a server's channel: the server it is in */
  serverName?: string;
  /** A tab on a server's channel: a voice channel (a speaker, not #) */
  voice?: boolean;
};

/**
 * The name and picture of the place an address stands for. The title bar
 * shows the server for a server's channel; a tab (`tab`) shows the channel.
 */
export function usePlaceLabel() {
  const client = useClient();
  const { t } = useLingui();

  return (pathname: string, tab = false): PlaceLabel => {
    const c = client();
    const { serverId, channelId } = paramsFromPathname(pathname);
    const server = serverId ? c?.servers.get(serverId) : undefined;
    const inServer = channelId ? c?.channels.get(channelId) : undefined;
    // a tab names the channel, with its server's picture
    if (tab && server && inServer)
      return {
        name: inServer.name ?? server.name,
        image: server.animatedIconURL,
        serverName: server.name,
        voice: !!inServer.isVoice,
      };
    if (server) return { name: server.name, image: server.animatedIconURL };

    const channel = channelId ? c?.channels.get(channelId) : undefined;
    if (channel) {
      return channel.type === "SavedMessages"
        ? { name: t`Saved notes`, icon: "notebook" }
        : {
            // a direct message goes by the person's name, as in the sidebar
            name: conversationName(channel) ?? "",
            image: channel.animatedIconURL,
            // a group (a team chat too) is drawn as in the sidebar
            group: channel.type === "Group" ? channel : undefined,
          };
    }

    if (pathname.startsWith("/friends"))
      return { name: t`Friends`, icon: "users" };
    const video = videoFromPath(pathname);
    if (video) return { name: videoSiteName(video), icon: "play" };
    if (/^\/video\/?$/.test(pathname)) return { name: t`Video`, icon: "play" };
    if (isBrowsePath(pathname)) {
      const page = browseFromPath(pathname);
      return { name: page ? pageHost(page) : t`Web page`, icon: "globe" };
    }
    if (pathname.startsWith("/discover"))
      return { name: t`Discover`, icon: "compass" };
    if (pathname.startsWith("/events"))
      return { name: t`My events`, icon: "calendar" };
    if (pathname.startsWith("/admin"))
      return { name: t`Admin panel`, icon: "shield-check" };
    if (pathname.startsWith("/designs/studio"))
      return { name: t`Creator Studio`, icon: "upload-simple" };
    if (pathname.startsWith("/designs"))
      return { name: t`Designs`, icon: "palette" };
    // the Teams pages said "Home" (owner test, 2026-12-08)
    if (/^\/teams?(\/|$)/.test(pathname))
      return { name: t`Teams`, icon: "users-three" };
    if (pathname.startsWith("/leagues"))
      return { name: t`Leagues`, icon: "trophy" };
    if (pathname.startsWith("/you"))
      return { name: t`You`, icon: "user-circle" };
    return { name: t`Home`, icon: "house" };
  };
}
