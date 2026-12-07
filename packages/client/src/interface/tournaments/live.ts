import {
  type Accessor,
  createEffect,
  createSignal,
  on,
  onCleanup,
} from "solid-js";

import type { Client } from "@zrzur/sdk/solid";

import {
  type Match,
  type Participant,
  type ServerStanding,
  type Tournament,
  type TournamentView,
  allParticipants,
  tournamentApi,
} from "./tournamentApi";

/**
 * Live updates: the four gateway events of proposal 0006
 * (`TournamentUpdate`, `TournamentDelete`, `TournamentParticipantUpdate`,
 * `TournamentMatchUpdate`). Their payload is read leniently: a whole object
 * is merged in place, anything else makes the page load that part again.
 */
export type TournamentEvent =
  | {
      kind: "tournament";
      tournament?: string;
      server?: string;
      object?: Tournament;
      partial?: Partial<Tournament>;
    }
  | { kind: "delete"; tournament?: string; server?: string }
  | {
      kind: "participant";
      tournament?: string;
      server?: string;
      object?: Participant;
    }
  | { kind: "match"; tournament?: string; server?: string; object?: Match }
  | {
      /** The time limit closes the commentary room at `closesAt` (ms) */
      kind: "closing";
      tournament?: string;
      server?: string;
      closesAt?: number;
    };

type Raw = Record<string, unknown>;

const idOf = (value: unknown): string | undefined =>
  typeof value === "string"
    ? value
    : value &&
        typeof value === "object" &&
        typeof (value as Raw)._id === "string"
      ? ((value as Raw)._id as string)
      : undefined;

/** One gateway event as a tournament event; undefined for any other event */
export function readEvent(event: unknown): TournamentEvent | undefined {
  const e = (event ?? {}) as Raw;
  const data = (e.data && typeof e.data === "object" ? e.data : undefined) as
    | Raw
    | undefined;
  switch (e.type) {
    case "TournamentUpdate": {
      const whole = [e.tournament, data, e].find(
        (value) =>
          value &&
          typeof value === "object" &&
          "format" in (value as Raw) &&
          "status" in (value as Raw) &&
          "_id" in (value as Raw),
      ) as Tournament | undefined;
      return {
        kind: "tournament",
        tournament: whole?._id ?? idOf(e.tournament) ?? idOf(e.id),
        server: (whole?.server ?? e.server) as string | undefined,
        object: whole,
        partial: whole ? undefined : (data as Partial<Tournament> | undefined),
      };
    }
    case "TournamentDelete":
      return {
        kind: "delete",
        tournament: idOf(e.tournament) ?? idOf(e.id),
        server: e.server as string | undefined,
      };
    case "TournamentParticipantUpdate": {
      const object = [e.participant, data].find(
        (value) =>
          value && typeof value === "object" && "captain" in (value as Raw),
      ) as Participant | undefined;
      return {
        kind: "participant",
        tournament: (object?.tournament ?? idOf(e.tournament)) as
          | string
          | undefined,
        server: (object?.server ?? e.server) as string | undefined,
        object,
      };
    }
    case "TournamentCommentaryClosing": {
      const raw = (data?.closes_at ?? e.closes_at) as unknown;
      const at =
        typeof raw === "number"
          ? raw
          : typeof raw === "string"
            ? Date.parse(raw)
            : Number.NaN;
      return {
        kind: "closing",
        tournament: idOf(e.id) ?? idOf(e.tournament) ?? idOf(data?.id),
        server: (e.server ?? data?.server) as string | undefined,
        closesAt: Number.isFinite(at) ? at : undefined,
      };
    }
    case "TournamentMatchUpdate": {
      const object = [e.match, data].find(
        (value) =>
          value && typeof value === "object" && "round" in (value as Raw),
      ) as Match | undefined;
      return {
        kind: "match",
        tournament: (object?.tournament ?? idOf(e.tournament)) as
          | string
          | undefined,
        server: e.server as string | undefined,
        object,
      };
    }
  }
  return undefined;
}

/** Listen to tournament events while the calling component lives */
export function onTournamentEvent(
  client: Client,
  listener: (event: TournamentEvent) => void,
) {
  const handler = (event: unknown) => {
    const read = readEvent(event);
    if (read) listener(read);
  };
  client.events.on("event", handler);
  onCleanup(() => client.events.off("event", handler));
}

/** Replace one item of a list by id, or add it */
export function upsert<T extends { _id: string }>(list: T[], item: T): T[] {
  const index = list.findIndex((x) => x._id === item._id);
  if (index < 0) return [...list, item];
  const next = [...list];
  next[index] = item;
  return next;
}

/**
 * One tournament with its participants and matches, kept current. The
 * three load on their own, so the page shows the header at once.
 */
export function useTournamentData(
  client: Accessor<Client>,
  serverId: Accessor<string>,
  tournamentId: Accessor<string>,
) {
  const [tournament, setTournament] = createSignal<Tournament>();
  const [view, setView] = createSignal<Omit<TournamentView, "tournament">>({});
  const [standings, setStandings] = createSignal<ServerStanding[][]>([]);
  const [participants, setParticipants] = createSignal<Participant[]>();
  const [matches, setMatches] = createSignal<Match[]>();
  const [error, setError] = createSignal<unknown>();
  const [deleted, setDeleted] = createSignal(false);

  let token = 0;
  const api = () => tournamentApi(client());

  const loadTournament = async () => {
    const mine = token;
    try {
      const { tournament: value, ...rest } = await api().get(
        serverId(),
        tournamentId(),
      );
      if (mine === token) {
        setTournament(value);
        setView(rest);
      }
    } catch (err) {
      if (mine === token) setError(err);
    }
  };
  const loadParticipants = async () => {
    const mine = token;
    try {
      const list = await allParticipants(api(), serverId(), tournamentId());
      if (mine === token) setParticipants(list);
    } catch {
      if (mine === token) setParticipants((now) => now ?? []);
    }
  };
  const loadMatches = async () => {
    const mine = token;
    try {
      const list = await api().matches(serverId(), tournamentId());
      if (mine === token) {
        setMatches(list.matches);
        setStandings(list.standings);
      }
    } catch {
      if (mine === token) setMatches((now) => now ?? []);
    }
  };

  createEffect(
    on([serverId, tournamentId], () => {
      token++;
      setTournament(undefined);
      setView({});
      setStandings([]);
      setParticipants(undefined);
      setMatches(undefined);
      setError(undefined);
      setDeleted(false);
      void loadTournament();
      void loadParticipants();
      void loadMatches();
    }),
  );

  // many events in a row (a round opening) load a part once
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  onCleanup(() => timers.forEach((timer) => clearTimeout(timer)));
  const later = (key: string, load: () => Promise<void>) => {
    clearTimeout(timers.get(key));
    timers.set(
      key,
      setTimeout(() => {
        timers.delete(key);
        void load();
      }, 250),
    );
  };

  onTournamentEvent(client(), (event) => {
    if (event.tournament && event.tournament !== tournamentId()) return;
    if (!event.tournament && event.server !== serverId()) return;
    switch (event.kind) {
      case "tournament":
        if (event.object) {
          // the event carries the tournament only: counts and the viewer's
          // entry come with the next load
          setTournament(event.object);
          later("tournament", loadTournament);
        } else if (event.partial && tournament())
          setTournament({ ...tournament()!, ...event.partial });
        else later("tournament", loadTournament);
        // a step (start, finish) changes entries and matches too
        later("matches", loadMatches);
        return;
      case "delete":
        setDeleted(true);
        return;
      case "participant":
        if (event.object && participants())
          setParticipants(upsert(participants()!, event.object));
        else later("participants", loadParticipants);
        // counts and the viewer's own entry
        later("tournament", loadTournament);
        return;
      case "closing":
        // the commentary room shows it (CommentaryRoom); the page's own
        // copy of the tournament is told by the TournamentUpdate after it
        return;
      case "match":
        if (event.object && matches())
          setMatches(upsert(matches()!, event.object));
        // standings come with the list
        later("matches", loadMatches);
        return;
    }
  });

  return {
    tournament,
    setTournament,
    view,
    standings,
    participants,
    setParticipants,
    matches,
    setMatches,
    error,
    deleted,
    reload: () => {
      void loadTournament();
      void loadParticipants();
      void loadMatches();
    },
    reloadParticipants: loadParticipants,
    reloadMatches: loadMatches,
  };
}

export type TournamentData = ReturnType<typeof useTournamentData>;
