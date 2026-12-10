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
 * Teams the client has seen (proposal 0008): each team asked for once and
 * kept, the team chats, and the gateway's team events for the pages that
 * show teams. `TeamUpdate` and `TeamDelete` keep them current.
 *
 * The team tag beside names is gone: server tags replaced it (proposal
 * 0025, `serverTags.ts`). A team's short tag stays for tournaments.
 */

type Raw = Record<string, unknown>;

/** team id → the team (null: gone or not visible) */
const [teams, setTeams] = createStore<Record<string, Team | null>>({});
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

/** Keep a team's latest copy (after a page loaded or changed it) */
export function noteTeam(team: Team) {
  if (!team._id) return;
  setTeams(team._id, reconcile(team));
  // only members get `chat`
  if (team.chat) setChats(team.chat, team._id);
}

/** Forget a team (disbanded): its chat too */
export function forgetTeam(team: string) {
  setTeams(team, null);
  asking.delete(team);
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

/** Read the team events from the gateway. Once per client, as it is made. */
export function installTeamCapture(client: Client) {
  if (installed.has(client)) return;
  installed.add(client);

  client.events?.on?.("event", (event: unknown) => {
    const read = readTeamEvent(event);
    if (read) for (const listener of listeners) listener(read);
  });
}

/** Tests: start from nothing */
export function resetTeamTags() {
  setTeams(reconcile({}));
  setChats(reconcile({}));
  mineAsked = new WeakSet<object>();
  asking.clear();
  listeners.clear();
}
