/**
 * In-app tabs (P7-19): what place an address stands for, so a tab can show
 * a name, a picture and the activity of its channel without drawing it.
 */

import { browseFromPath, isBrowsePath } from "./browsePlace";
import { type Video, videoFromPath } from "./videoPlace";

export type TabPlace =
  | { kind: "channel"; channelId: string; serverId?: string }
  | { kind: "server"; serverId: string }
  | { kind: "friends" }
  | { kind: "home" }
  /** the video page (proposal 0040) */
  | { kind: "video"; video?: Video }
  /** the browser tab (proposal 0041): a web page, or the start page */
  | { kind: "browse"; page?: string }
  | { kind: "other"; path: string };

const ID = "([0-9A-HJKMNP-TV-Z]{26})";
const SERVER_CHANNEL = new RegExp(`^/server/${ID}/channel/${ID}(?:/|$)`);
const SERVER = new RegExp(`^/server/${ID}(?:/|$)`);
const CHANNEL = new RegExp(`^/channel/${ID}(?:/|$)`);

/** The place of an address (pathname only) */
export function tabPlace(path: string): TabPlace {
  let m = SERVER_CHANNEL.exec(path);
  if (m) return { kind: "channel", serverId: m[1], channelId: m[2] };
  m = CHANNEL.exec(path);
  if (m) return { kind: "channel", channelId: m[1] };
  m = SERVER.exec(path);
  if (m) return { kind: "server", serverId: m[1] };
  if (/^\/friends\/?$/.test(path)) return { kind: "friends" };
  if (path === "/" || /^\/app\/?$/.test(path)) return { kind: "home" };
  if (/^\/video\/?$/.test(path)) return { kind: "video" };
  const video = videoFromPath(path);
  if (video) return { kind: "video", video };
  if (isBrowsePath(path)) return { kind: "browse", page: browseFromPath(path) };
  return { kind: "other", path };
}

/**
 * An address from a link that can open in a tab: one of this app's own
 * places, on this page's origin. Anything else (another site, a file, a
 * dialog address such as /settings or an invite) is left to the link.
 */
export function tabbablePath(href: string, origin: string): string | undefined {
  let url: URL;
  try {
    url = new URL(href, origin);
  } catch {
    return undefined;
  }
  if (url.origin !== origin) return undefined;
  const path = url.pathname;
  return tabPlace(path).kind === "other" ? undefined : path;
}
