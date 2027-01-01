/**
 * Links to activities, as the desktop app writes and reads them:
 * `/server/…/channel/…?activity=watch|draw|app&app=…` for one in a room,
 * `/activities/<bot>` for one that opens wherever it is pressed. Anybody can
 * write such a link; it only ever leads to a card with a button.
 */
import type { Channel } from "@zrzur/sdk/solid";

import {
  type Came,
  isCustom,
  isId,
  isSealed,
  readCame,
  writeCame,
} from "./known";
import type { ActivityKind } from "./types";

export type InviteLink = {
  server: string;
  channel: string;
  kind: ActivityKind;
  app?: string;
  came: Came;
};
export type AnywhereLink = { app: string; link?: string; came: Came };

export function inviteLink(
  origin: string,
  channel: Pick<Channel, "id" | "serverId">,
  kind: ActivityKind,
  app?: string,
  came: Came = {},
) {
  if (!channel.serverId) return undefined;
  const more = kind === "app" && app ? `&app=${app}${writeCame(came)}` : "";
  return `${origin}/server/${channel.serverId}/channel/${channel.id}?activity=${kind}${more}`;
}

export function anywhereLink(
  origin: string,
  app: string,
  came: Came = {},
  link?: string,
) {
  const more = (link ? `&link=${link}` : "") + writeCame(came);
  return `${origin}/activities/${app}${more && `?${more.slice(1)}`}`;
}

const APPS = ["https://app.zrzur.com", "https://beta.zrzur.com"];
const SHORT = "https://zrzur.cc";

/** A message that is one such link and nothing else */
export function readActivityLink(
  content: string | undefined,
  own: string = location.origin,
): { room: InviteLink } | { anywhere: AnywhereLink } | undefined {
  const text = content?.trim();
  if (!text || text.length > 700 || /\s/.test(text)) return undefined;
  if (!text.includes("activit")) return undefined;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return undefined;
  }
  if (url.username || url.password) return undefined;
  if (![own, SHORT, ...APPS].includes(url.origin)) return undefined;
  const path = url.pathname.split("/").slice(1);
  if (path[0] === "activities" && path.length === 2 && isId(path[1])) {
    const word = (name: string, ok: (s: string) => boolean) => {
      const v = url.searchParams.get(name);
      return v && ok(v) ? v : undefined;
    };
    return {
      anywhere: {
        app: path[1],
        link: word("link", isId),
        came: {
          custom: word("custom", isCustom),
          referrer: word("referrer", isSealed),
        },
      },
    };
  }
  if (
    path.length !== 4 ||
    path[0] !== "server" ||
    path[2] !== "channel" ||
    !isId(path[1]) ||
    !isId(path[3])
  )
    return undefined;
  const at = { server: path[1], channel: path[3] };
  const query = url.search.slice(1);
  if (query === "activity=watch" || query === "activity=draw")
    return {
      room: {
        ...at,
        kind: query === "activity=draw" ? "draw" : "watch",
        came: {},
      },
    };
  // whose activity it is must be said
  if (!query.startsWith("activity=app&app=")) return undefined;
  const rest = query.slice("activity=app&app=".length);
  const app = rest.split("&")[0];
  const came = readCame(rest);
  if (!isId(app) || !came) return undefined;
  return { room: { ...at, kind: "app", app, came } };
}
