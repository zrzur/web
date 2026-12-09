import { createStore, reconcile } from "solid-js/store";

import type { Client } from "@zrzur/sdk/solid";

import {
  type Team,
  type TeamRequest,
  teamApi,
  teamFileUrl,
  teamOf,
  teamsAvailable,
} from "./teams";

/**
 * The team tag beside a name (proposal 0008): which team each person shows
 * (`shown_team` on the user) and the tag of each such team.
 *
 * The SDK keeps only the user fields it knows, so `shown_team` is read on
 * the way in: every user the client takes in (Ready, messages, member
 * lists, profiles) passes `users.getOrCreate` or `users.hydrateIfNotHas`,
 * and changes come as `UserUpdate`. A team's tag and colour are asked for
 * once per team and kept; `TeamUpdate` and `TeamDelete` keep them current.
 */

type Raw = Record<string, unknown>;

/** user id → the team they show (null: none; missing: not known yet) */
const [shown, setShown] = createStore<Record<string, string | null>>({});
/** team id → the team (null: gone or not visible) */
const [teams, setTeams] = createStore<Record<string, Team | null>>({});
/** team id → its tag, as users carry it (`shown_team: {id, tag}`) */
const [tags, setTags] = createStore<Record<string, string>>({});
/**
 * user id → the tag they wear as the server shows it (`team_tag`: the
 * team, tag, badge and colour); null: no tag beside their name (none worn,
 * or the team is below the tag's level); missing: not said
 */
const [worn, setWorn] = createStore<Record<string, TeamTagLook | null>>({});

/** The compact tag a user carries (`team_tag`) */
export type TeamTagLook = {
  team: string;
  tag: string;
  badge?: string | null;
  colour?: string | null;
};
/** a team chat's channel id → its team (null: the team is gone) */
const [chats, setChats] = createStore<Record<string, string | null>>({});
/** clients whose own teams were asked for (to know their team chats) */
let mineAsked = new WeakSet<object>();

const asking = new Map<string, Promise<void>>();

/** A gateway event of the feature, for the pages that show teams */
export type TeamEvent =
  | { kind: "team"; team: string; object?: Team; partial?: Partial<Team> }
  | { kind: "delete"; team: string }
  | {
      kind: "member";
      team: string;
      user?: string;
      role?: string;
      left?: boolean;
    }
  | { kind: "request"; request?: TeamRequest; id?: string };

const listeners = new Set<(event: TeamEvent) => void>();

/** Hear the feature's gateway events; returns the way to stop */
export function onTeamEvent(listener: (event: TeamEvent) => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const idOf = (value: unknown): string | undefined =>
  typeof value === "string"
    ? value
    : value &&
        typeof value === "object" &&
        typeof (value as Raw)._id === "string"
      ? ((value as Raw)._id as string)
      : undefined;

/**
 * Take note of the team a user shows, from any copy of the user. The field
 * may be the team's id or the team itself (then its tag is kept too).
 */
export function noteUser(id: string, data: unknown) {
  if (!id || !data || typeof data !== "object") return;
  const raw = data as Raw;
  if ("team_tag" in raw) {
    const look = raw.team_tag as Raw | null;
    if (look && typeof look.team === "string" && typeof look.tag === "string") {
      setWorn(id, {
        team: look.team,
        tag: look.tag,
        badge: typeof look.badge === "string" ? look.badge : null,
        colour: typeof look.colour === "string" ? look.colour : null,
      });
      setTags(look.team, look.tag);
      if (!("shown_team" in raw)) setShown(id, look.team);
    } else setWorn(id, null);
  }
  if (!("shown_team" in raw)) {
    // a whole copy of the user without the field: they show none, unless a
    // newer word (an update) already said otherwise
    if (typeof raw.username === "string" && shown[id] === undefined)
      setShown(id, null);
    return;
  }
  const value = raw.shown_team;
  // a new choice without the server's look of it: the team decides
  if (!("team_tag" in raw)) setWorn(id, undefined!);
  const team =
    idOf(value) ??
    (value && typeof value === "object" && typeof (value as Raw).id === "string"
      ? ((value as Raw).id as string)
      : null);
  setShown(id, team);
  if (!team || !value || typeof value !== "object") return;
  const copy = value as Raw;
  // the server copies the tag onto the user: shown at once, no request
  if (typeof copy.tag === "string") setTags(team, copy.tag);
  if (typeof copy._id === "string" && "captain" in copy) noteTeam(teamOf(copy));
}

/** The tag a team's members carry, before the team itself is known */
export const knownTag = (team: string): string | undefined => tags[team];

/** Keep a team's latest copy (after a page loaded or changed it) */
export function noteTeam(team: Team) {
  if (!team._id) return;
  setTeams(team._id, reconcile(team));
  if (team.tag) setTags(team._id, team.tag);
  // only members get `chat`
  if (team.chat) setChats(team.chat, team._id);
}

/** Forget a team (disbanded): its tag goes from every name, its chat too */
export function forgetTeam(team: string) {
  setTeams(team, null);
  setTags(team, undefined!);
  asking.delete(team);
  for (const [user, value] of Object.entries(shown))
    if (value === team) setShown(user, null);
  for (const [user, value] of Object.entries(worn))
    if (value?.team === team) setWorn(user, null);
  for (const [chat, value] of Object.entries(chats))
    if (value === team) setChats(chat, null);
}

/**
 * A team is gone (you disbanded it): forget it now and tell every page,
 * as the gateway's `TeamDelete` does, without waiting for it
 */
export function teamGone(team: string) {
  forgetTeam(team);
  for (const listener of [...listeners]) listener({ kind: "delete", team });
}

/**
 * The team whose chat a group is (reactive). Your own teams are asked for
 * once per client, so a team chat is known before its team page is opened.
 */
export function teamOfChat(
  client: Client | undefined,
  channel: string,
): Team | undefined {
  const id = chats[channel];
  if (
    id === undefined &&
    client?.user?.id &&
    !mineAsked.has(client) &&
    teamsAvailable(client)
  ) {
    mineAsked.add(client);
    teamApi(client)
      .userTeams(client.user.id)
      .then((mine) => mine.forEach((entry) => noteTeam(entry.team)))
      .catch(() => mineAsked.delete(client));
  }
  return id ? (teams[id] ?? undefined) : undefined;
}

/**
 * The picture of a group: a team chat shows its team's logo, when the team
 * has one; else the group's own icon
 */
export function groupIconURL(
  client: Client | undefined,
  channel: { id: string; type: string; iconURL?: string },
): string | undefined {
  if (channel.type !== "Group") return channel.iconURL;
  const team = teamOfChat(client, channel.id);
  return (
    teamFileUrl(
      client?.configuration?.features.autumn.url,
      team?.logo,
      "icons",
    ) ?? channel.iconURL
  );
}

/**
 * The tag beside a user's name as the server shows it (reactive):
 * undefined when the server did not say (an older one; the team decides)
 */
export const wornTagOf = (user: string): TeamTagLook | null | undefined =>
  worn[user];

/** The team a user shows, if known (reactive) */
export const shownTeamOf = (user: string): string | null | undefined =>
  shown[user];

/** Say which team you show now (after changing it in settings) */
export function setShownTeamOf(
  user: string,
  team: string | null,
  look?: TeamTagLook | null,
) {
  setShown(user, team);
  // what the server will say: the look when it is known, else let the
  // team decide
  if (look !== undefined || !team) setWorn(user, team ? (look ?? null) : null);
  else setWorn(user, undefined!);
}

/**
 * The team behind an id, asked for once and kept (reactive). Undefined
 * while it loads; null when it cannot be seen.
 */
export function cachedTeam(
  client: Client | undefined,
  team: string,
): Team | null | undefined {
  const known = teams[team];
  if (known !== undefined || !client) return known;
  if (!asking.has(team)) {
    asking.set(
      team,
      teamApi(client)
        .get(team)
        .then(noteTeam)
        .catch(() => setTeams(team, null))
        .finally(() => setTimeout(() => asking.delete(team), 60_000)),
    );
  }
  return undefined;
}

/** One gateway event as a team event, keeping the tags current */
export function readTeamEvent(event: unknown): TeamEvent | undefined {
  const e = (event ?? {}) as Raw;
  const data = (e.data && typeof e.data === "object" ? e.data : undefined) as
    | Raw
    | undefined;
  switch (e.type) {
    case "Ready": {
      for (const user of (e.users as Raw[] | undefined) ?? [])
        if (typeof user?._id === "string") noteUser(user._id, user);
      return undefined;
    }
    case "UserUpdate": {
      const id = idOf(e.id);
      if (!id) return undefined;
      if (data && ("shown_team" in data || "team_tag" in data))
        noteUser(id, data);
      if (Array.isArray(e.clear) && e.clear.includes("ShownTeam")) {
        setShown(id, null);
        setWorn(id, null);
      }
      if (Array.isArray(e.clear) && e.clear.includes("TeamTag"))
        setWorn(id, null);
      return undefined;
    }
    case "TeamUpdate": {
      const whole = [e.team, data, e].find(
        (value) =>
          value &&
          typeof value === "object" &&
          "_id" in (value as Raw) &&
          "tag" in (value as Raw) &&
          "captain" in (value as Raw),
      );
      const id = idOf(whole) ?? idOf(e.id) ?? idOf(e.team);
      if (!id) return undefined;
      if (whole) {
        const team = teamOf(whole);
        noteTeam(team);
        return { kind: "team", team: id, object: team };
      }
      const known = teams[id];
      if (known && data) {
        const next = { ...known, ...(data as Partial<Team>) };
        for (const field of (e.clear as string[] | undefined) ?? []) {
          if (field === "Logo") delete next.logo;
          if (field === "Banner") delete next.banner;
          if (field === "TagColour") delete next.tag_colour;
          if (field === "Description") next.description = "";
        }
        noteTeam(next);
      }
      return { kind: "team", team: id, partial: data as Partial<Team> };
    }
    case "TeamDelete": {
      const id = idOf(e.id) ?? idOf(e.team);
      if (!id) return undefined;
      forgetTeam(id);
      return { kind: "delete", team: id };
    }
    case "TeamMemberUpdate": {
      const team = idOf(e.team) ?? (e.id as Raw | undefined)?.team;
      if (typeof team !== "string") return undefined;
      const user =
        idOf(e.user) ?? ((e.id as Raw | undefined)?.user as string | undefined);
      // no `member`: they left or were removed
      const left = !e.member && !data?.role && !e.role;
      // a person who left no longer shows the team (the server says so too)
      if (left && user && shown[user] === team) {
        setShown(user, null);
        setWorn(user, null);
      }
      return {
        kind: "member",
        team,
        user,
        role:
          ((e.member as Raw | undefined)?.role as string | undefined) ??
          ((data?.role ?? e.role) as string | undefined),
        left,
      };
    }
    case "TeamRequestUpdate": {
      const request = [e.request, data, e].find(
        (value) =>
          value &&
          typeof value === "object" &&
          "kind" in (value as Raw) &&
          "status" in (value as Raw) &&
          "_id" in (value as Raw),
      ) as TeamRequest | undefined;
      return { kind: "request", request, id: request?._id ?? idOf(e.id) };
    }
  }
  return undefined;
}

const installed = new WeakSet<object>();

/**
 * Read `shown_team` from every user the client takes in, and the team
 * events from the gateway. Once per client, as it is made.
 */
export function installTeamCapture(client: Client) {
  if (installed.has(client)) return;
  installed.add(client);

  // a stand-in client (tests, an early start) may lack either part
  const users = client.users as typeof client.users | undefined;
  if (typeof users?.getOrCreate === "function") {
    const getOrCreate = users.getOrCreate.bind(users);
    users.getOrCreate = ((id, data, source) => {
      noteUser(id, data);
      return getOrCreate(id, data, source);
    }) as typeof users.getOrCreate;
  }
  if (typeof users?.hydrateIfNotHas === "function") {
    const hydrateIfNotHas = users.hydrateIfNotHas.bind(users);
    users.hydrateIfNotHas = ((id, data, stamp) => {
      noteUser(id, data);
      return hydrateIfNotHas(id, data, stamp);
    }) as typeof users.hydrateIfNotHas;
  }

  client.events?.on?.("event", (event: unknown) => {
    const read = readTeamEvent(event);
    if (read) for (const listener of listeners) listener(read);
  });
}

/** Tests: start from nothing */
export function resetTeamTags() {
  setShown(reconcile({}));
  setTeams(reconcile({}));
  setTags(reconcile({}));
  setWorn(reconcile({}));
  setChats(reconcile({}));
  mineAsked = new WeakSet<object>();
  asking.clear();
  listeners.clear();
}
