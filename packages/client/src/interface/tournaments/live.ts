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
  TOURNAMENT_PAGE,
  allParticipants,
  openTournaments,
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
 * An entry from a live update over the one already here: the event may
 * leave out what only organisers and referees see (the answers, when the
 * rules were accepted), which then stays as it was
 */
export function mergeEntry(
  before: Participant | undefined,
  next: Participant,
): Participant {
  if (!before) return next;
  // Live updates go to the whole server, so the server leaves pending
  // invitations out of them; keep the ones already here, less anyone who
  // has joined since
  const joined = new Set([...next.members, ...(next.substitutes ?? [])]);
  const keep = (fresh: string[] | undefined, old: string[] | undefined) =>
    fresh?.length ? fresh : old?.filter((id) => !joined.has(id));
  return {
    ...before,
    ...next,
    answers: next.answers ?? before.answers,
    rules_accepted_at: next.rules_accepted_at ?? before.rules_accepted_at,
    invited: keep(next.invited, before.invited) ?? [],
    invited_substitutes: keep(
      next.invited_substitutes,
      before.invited_substitutes,
    ),
  };
}

/** Merge an entry into a list by id */
export function upsertEntry(list: Participant[], next: Participant) {
  return upsert(
    list,
    mergeEntry(
      list.find((p) => p._id === next._id),
      next,
    ),
  );
}

/**
 * Whether a match update changes more than the match: a result moves the
 * standings and the next round, so the list is loaded again; anything else
 * (ready, a stream, a proposed time) is merged in place
 */
export function matchMoves(before: Match | undefined, next: Match): boolean {
  return !before || before.status !== next.status || next.status === "Done";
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
      const list = await allParticipants(
        api(),
        serverId(),
        tournamentId(),
        // the full list for organisers and referees; the rest read it by
        // status (see allParticipants)
        view().referee === true || view().organiser === true,
      );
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
      // the entries wait for the view: it says who you are there
      void loadTournament().then(loadParticipants);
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
      case "tournament": {
        // updated in place; only a step (open, start, finish) changes the
        // matches and the counts, so only then are they loaded again
        const before = tournament();
        const next = event.object
          ? event.object
          : event.partial && before
            ? { ...before, ...event.partial }
            : undefined;
        if (!next) {
          later("tournament", loadTournament);
          return;
        }
        setTournament(next);
        if (!before || before.status !== next.status) {
          later("tournament", loadTournament);
          later("matches", loadMatches);
          later("participants", loadParticipants);
        }
        return;
      }
      case "delete":
        setDeleted(true);
        return;
      case "participant":
        if (event.object && participants()) {
          const before = participants()!.find(
            (p) => p._id === event.object!._id,
          );
          setParticipants(upsertEntry(participants()!, event.object));
          // the counts move only with a status
          if (before?.status === event.object.status) return;
        } else later("participants", loadParticipants);
        // counts and the viewer's own entry
        later("tournament", loadTournament);
        return;
      case "closing":
        // the commentary room shows it (CommentaryRoom); the page's own
        // copy of the tournament is told by the TournamentUpdate after it
        return;
      case "match": {
        const next = event.object;
        if (!next || !matches()) {
          later("matches", loadMatches);
          return;
        }
        const before = matches()!.find((m) => m._id === next._id);
        setMatches(upsert(matches()!, next));
        // standings and the next round come with the list
        if (matchMoves(before, next)) later("matches", loadMatches);
        return;
      }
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

/** Put a tournament where its status belongs, or take it out */
export function placeTournament(
  lists: { open: Tournament[]; finished: Tournament[] },
  next: Tournament | undefined,
  removed?: string,
) {
  const id = next?._id ?? removed;
  const open = lists.open.filter((item) => item._id !== id);
  const finished = lists.finished.filter((item) => item._id !== id);
  if (!next) return { open, finished };
  return ["Finished", "Cancelled"].includes(next.status)
    ? { open, finished: [next, ...finished] }
    : { open: [...open, next], finished };
}

/**
 * A server's tournaments, kept current: every one that is not over (each
 * status read in full, so the counts and the level's limit are right) and,
 * when asked, the finished ones a page at a time. A live update moves a
 * tournament in place; only an event without the tournament loads again.
 */
export function useServerTournaments(
  client: Accessor<Client>,
  serverId: Accessor<string | undefined>,
  options: { finished?: boolean; enabled?: Accessor<boolean> } = {},
) {
  const [open, setOpen] = createSignal<Tournament[]>([]);
  const [finished, setFinished] = createSignal<Tournament[]>([]);
  const [loaded, setLoaded] = createSignal(false);
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal<unknown>();
  /** Cursors of the finished pages; null once a status has no more */
  const [cursors, setCursors] = createSignal<
    Record<"Finished" | "Cancelled", string | null | undefined>
  >({ Finished: undefined, Cancelled: undefined });

  const api = () => tournamentApi(client());
  // a load for a server left behind never lands on the next one
  let token = 0;

  const finishedPage = async (mine: number, first: boolean) => {
    const server = serverId();
    if (!server) return;
    const now = first
      ? { Finished: undefined, Cancelled: undefined }
      : cursors();
    const pages = await Promise.all(
      (["Finished", "Cancelled"] as const).map(async (status) => {
        if (now[status] === null) return [status, [], null] as const;
        const list = await api().list(server, {
          status,
          before: now[status] ?? undefined,
          limit: TOURNAMENT_PAGE,
        });
        return [
          status,
          list,
          list.length < TOURNAMENT_PAGE ? null : list[list.length - 1]._id,
        ] as const;
      }),
    );
    if (mine !== token) return;
    const added = pages.flatMap(([, list]) => list);
    setFinished((before) => {
      const base = first ? [] : before;
      const seen = new Set(base.map((item) => item._id));
      return [...base, ...added.filter((item) => !seen.has(item._id))];
    });
    setCursors({
      Finished: pages[0][2],
      Cancelled: pages[1][2],
    });
  };

  const load = async () => {
    const server = serverId();
    const mine = ++token;
    if (!server || (options.enabled && !options.enabled())) {
      setOpen([]);
      setFinished([]);
      setLoaded(false);
      return;
    }
    setLoading(true);
    setError(undefined);
    try {
      const list = await openTournaments(api(), server);
      if (mine !== token) return;
      setOpen(list);
      if (options.finished) await finishedPage(mine, true);
      if (mine === token) setLoaded(true);
    } catch (err) {
      if (mine === token) setError(err);
    } finally {
      if (mine === token) setLoading(false);
    }
  };

  createEffect(
    on(
      () => [serverId(), options.enabled?.() ?? true] as const,
      () => {
        setOpen([]);
        setFinished([]);
        setLoaded(false);
        void load();
      },
    ),
  );

  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(timer));
  onTournamentEvent(client(), (event) => {
    if (event.kind !== "tournament" && event.kind !== "delete") return;
    if (event.server && event.server !== serverId()) return;
    if (
      !event.server &&
      (event.kind === "delete" || event.object?.server !== serverId())
    )
      return;
    if (event.kind === "delete") {
      const next = placeTournament(
        { open: open(), finished: finished() },
        undefined,
        event.tournament,
      );
      setOpen(next.open);
      setFinished(next.finished);
      return;
    }
    const before =
      open().find((item) => item._id === event.tournament) ??
      finished().find((item) => item._id === event.tournament);
    const value = event.object
      ? event.object
      : event.partial && before
        ? { ...before, ...event.partial }
        : undefined;
    if (!value) {
      clearTimeout(timer);
      timer = setTimeout(() => void load(), 500);
      return;
    }
    const next = placeTournament({ open: open(), finished: finished() }, value);
    setOpen(next.open);
    setFinished(next.finished);
  });

  return {
    open,
    finished,
    loaded,
    loading,
    error,
    reload: load,
    /** More finished tournaments to read */
    more: () =>
      cursors().Finished !== null || cursors().Cancelled !== null
        ? loaded()
        : false,
    loadMore: async () => {
      const mine = token;
      setLoading(true);
      try {
        await finishedPage(mine, false);
      } catch (err) {
        if (mine === token) setError(err);
      } finally {
        if (mine === token) setLoading(false);
      }
    },
  };
}

/** How a running tournament's play stands: matches in play and played */
export type PlayState = { live: number; played: number; total: number };

/**
 * The matches of a server's running tournaments, asked once a minute while
 * one runs (never for a server with none running): LIVE only while a match
 * is in play (owner, 2026-12-08). Byes are not matches.
 */
export function useLiveMatches(
  client: Accessor<Client>,
  serverId: Accessor<string | undefined>,
  tournaments: Accessor<Tournament[]>,
) {
  const [state, setState] = createSignal<Map<string, PlayState>>(new Map());
  const running = () =>
    tournaments()
      .filter((item) => item.status === "Running")
      .map((item) => item._id)
      .sort()
      .join(",");
  createEffect(
    on([running, serverId], ([ids, server]) => {
      if (!ids || !server) {
        setState(new Map());
        return;
      }
      let stop = false;
      const check = async () => {
        const next = new Map<string, PlayState>();
        await Promise.all(
          ids.split(",").map(async (id) => {
            try {
              const { matches } = await tournamentApi(client()).matches(
                server,
                id,
              );
              // a bye is "Done" with one side: not a match
              const real = matches.filter(
                (m) => !(m.status === "Done" && (!m.a || !m.b)),
              );
              next.set(id, {
                live: real.filter((m) => m.status === "Running").length,
                played: real.filter((m) => m.status === "Done").length,
                total: real.length,
              });
            } catch {
              // unknown: the tournament shows no play state
            }
          }),
        );
        if (!stop) setState(next);
      };
      void check();
      const timer = setInterval(() => void check(), 60_000);
      onCleanup(() => {
        stop = true;
        clearInterval(timer);
      });
    }),
  );
  return state;
}
