/**
 * The server's routes for activities. Only the app calls them: an answer
 * reaches a page only through what the bridge makes of it.
 */
import type { Client } from "@zrzur/sdk/solid";

import type {
  ActivityKind,
  ActivityPermission,
  AppAllowed,
  AppCard,
  AppShelf,
  LinkCard,
  RoomActivity,
  RoomActivityInfo,
  StartData,
  Started,
} from "./types";

const at = encodeURIComponent;
const room = (id: string) => `/channels/${at(id)}/activity`;
const inRoom = (id: string, app: string) =>
  `/channels/${at(id)}/room_apps/${at(app)}`;

export type WatchStep =
  | { do: "add"; link: string }
  | { do: "remove" | "pick" | "next"; id: string }
  | { do: "play" | "pause" | "seek"; position_ms: number }
  | { do: "host_only"; on: boolean };

export type Authorized =
  | { result: "code"; code: string }
  | { result: "consent_needed"; scopes: string[] };

export type Authenticated = {
  user?: Record<string, unknown> | null;
  scopes: string[];
  expires_at: number;
};

export const activityApi = (client: Client) => {
  const api = client.api;
  return {
    room: (id: string) => api.raw<RoomActivityInfo>("get", room(id)),
    join: (id: string, kind: Exclude<ActivityKind, "app">) =>
      api.raw<RoomActivityInfo>("put", `${room(id)}/${kind}`, {}),
    leave: (id: string) => api.raw<void>("delete", room(id)),
    steer: (id: string, step: WatchStep) =>
      api.raw<RoomActivityInfo>("post", `${room(id)}/watch`, step),
    ofServer: (id: string) =>
      api.raw<{ activities?: Record<string, never> }>(
        "get",
        `/servers/${at(id)}/activities`,
      ),
    ofChats: () =>
      api.raw<{ activities?: Record<string, never> }>(
        "get",
        "/users/@me/activities",
      ),
    apps: (id: string) =>
      api.raw<{
        enabled?: boolean;
        apps?: AppCard[];
        activity?: RoomActivity | null;
      }>("get", `/channels/${at(id)}/room_apps`),
    shelf: (channel: string | undefined, lang: string) =>
      api.raw<AppShelf>("get", "/room_apps/shelf", {
        channel,
        platform: "web",
        lang,
      }),
    card: (app: string) => api.raw<AppCard>("get", `/room_apps/${at(app)}`),
    linkCard: (app: string, link: string) =>
      api.raw<LinkCard>("get", `/room_apps/${at(app)}/links/${at(link)}`),
    adSeen: (ad: string, what: "shown" | "opened" | "pressed") =>
      api.raw<void>("post", `/room_apps/ads/${at(ad)}/seen`, { what }),
    start: (id: string, app: string, data: StartData) =>
      api.raw<Started>("post", inRoom(id, app), data),
    authorize: (
      id: string,
      app: string,
      data: {
        session: string;
        scopes: string[];
        code_challenge?: string;
        approve: boolean;
      },
    ) => api.raw<Authorized>("post", `${inRoom(id, app)}/authorize`, data),
    authenticate: (
      id: string,
      app: string,
      session: string,
      access_token: string,
    ) =>
      api.raw<Authenticated>("post", `${inRoom(id, app)}/authenticate`, {
        session,
        access_token,
      }),
    friends: (id: string, app: string, session: string) =>
      api.raw<{ friends: { id: string; name: string }[] }>(
        "get",
        `${inRoom(id, app)}/friends`,
        { session },
      ),
    launchToken: (id: string, app: string, session: string) =>
      api.raw<{ launch_token: string }>(
        "post",
        `${inRoom(id, app)}/launch_token`,
        { session },
      ),
    allowed: () => api.raw<AppAllowed[]>("get", "/users/@me/room_apps"),
    takeBack: (app: string) =>
      api.raw<void>("delete", `/users/@me/room_apps/${at(app)}`),
  };
};

export type ActivityApi = ReturnType<typeof activityApi>;

/** What a person was asked and allowed before, for this app or its test */
export function answeredBefore(
  all: AppAllowed[],
  card: AppCard,
  beside: boolean,
): AppAllowed | undefined {
  const test = beside || !!card.test;
  return (
    all.find((a) => a.app_id === card.app_id && !!a.test === test) ??
    (card.test && !beside && !card.can_test
      ? all.find((a) => a.app_id === card.app_id)
      : undefined)
  );
}

/** Something is wanted that the person was never asked for */
export function asksNew(
  wanted: ActivityPermission[],
  asked: ActivityPermission[] | null | undefined,
) {
  return asked ? wanted.some((p) => !asked.includes(p)) : true;
}

/** The kind of an error, `Unknown` when it never reached the server */
export const errorType = (e: unknown) => {
  const type = (e as { type?: unknown } | null)?.type;
  return typeof type === "string" ? type : "Unknown";
};
export const errorStatus = (e: unknown) =>
  (e as { status?: number } | null)?.status;
