import type { Match, Participant, ServerStanding } from "./tournamentApi";

/**
 * A league table (round robin, or one group of groups → knockout), worked
 * out from the finished matches, ranked as proposal 0006 says: by wins,
 * then score difference, then head-to-head. Pure, unit-tested.
 */
export type StandingRow = {
  participant: string;
  rank: number;
  played: number;
  won: number;
  lost: number;
  /** Games (or points) won and lost over every match */
  scoreFor: number;
  scoreAgainst: number;
  diff: number;
  /** Last results, oldest first: W or L */
  form: ("W" | "L")[];
};

/** Everyone on either side of a match in the list */
export function participantsOf(matches: Match[]): string[] {
  const out: string[] = [];
  for (const match of matches)
    for (const side of [match.a, match.b])
      if (side && !out.includes(side)) out.push(side);
  return out;
}

/**
 * The table. `names` breaks a full tie in a stable, readable way; `advance`
 * is not applied here (the page marks the top rows).
 */
export function standings(
  matches: Match[],
  names: (participant: string) => string = (p) => p,
): StandingRow[] {
  const rows = new Map<string, StandingRow>();
  const row = (participant: string) => {
    if (!rows.has(participant))
      rows.set(participant, {
        participant,
        rank: 0,
        played: 0,
        won: 0,
        lost: 0,
        scoreFor: 0,
        scoreAgainst: 0,
        diff: 0,
        form: [],
      });
    return rows.get(participant)!;
  };
  for (const participant of participantsOf(matches)) row(participant);

  const done = matches
    .filter(
      (match) => match.status === "Done" && match.result && match.a && match.b,
    )
    .sort((x, y) => x.round - y.round || x.position - y.position);
  for (const match of done) {
    const result = match.result!;
    // a bye or a disqualification has no games to count
    if (result.decided === "Bye") continue;
    const a = row(match.a!);
    const b = row(match.b!);
    a.played++;
    b.played++;
    a.scoreFor += result.score_a;
    a.scoreAgainst += result.score_b;
    b.scoreFor += result.score_b;
    b.scoreAgainst += result.score_a;
    const aWon = result.winner === match.a;
    (aWon ? a : b).won++;
    (aWon ? b : a).lost++;
    a.form.push(aWon ? "W" : "L");
    b.form.push(aWon ? "L" : "W");
  }
  for (const r of rows.values()) r.diff = r.scoreFor - r.scoreAgainst;

  /** Wins of `p` against the others in `group` */
  const headToHead = (p: string, group: string[]) =>
    done.filter(
      (match) =>
        match.result!.winner === p &&
        group.includes(match.a === p ? match.b! : match.a!) &&
        (match.a === p || match.b === p),
    ).length;

  const list = [...rows.values()].sort(
    (x, y) => y.won - x.won || y.diff - x.diff,
  );
  // head-to-head inside each run of rows level on wins and difference
  const ranked: StandingRow[] = [];
  for (let i = 0; i < list.length; ) {
    let j = i + 1;
    while (
      j < list.length &&
      list[j].won === list[i].won &&
      list[j].diff === list[i].diff
    )
      j++;
    const tied = list.slice(i, j);
    const group = tied.map((r) => r.participant);
    tied.sort(
      (x, y) =>
        headToHead(y.participant, group) - headToHead(x.participant, group) ||
        y.scoreFor - x.scoreFor ||
        names(x.participant).localeCompare(names(y.participant)),
    );
    ranked.push(...tied);
    i = j;
  }

  // the same rank for rows still level after head-to-head
  ranked.forEach((r, index) => {
    const before = ranked[index - 1];
    const level =
      before &&
      before.won === r.won &&
      before.diff === r.diff &&
      before.scoreFor === r.scoreFor &&
      headToHead(before.participant, [r.participant]) ===
        headToHead(r.participant, [before.participant]);
    r.rank = level ? before.rank : index + 1;
  });
  return ranked;
}

/** "+3", "0", "−2": a difference as it reads in a table */
export function signed(value: number): string {
  if (value > 0) return `+${value}`;
  if (value < 0) return `−${Math.abs(value)}`;
  return "0";
}

/** One row of an archived tournament's final standings */
export type FinalRow = {
  participant: string;
  /** Place in its table; undefined when it is no longer known */
  place?: number;
  won?: number;
  lost?: number;
};

/** One final table: the league, or one group (`group` = its index) */
export type FinalTable = { group?: number; rows: FinalRow[] };

/**
 * The final standings of an archived tournament (proposal 0007: the free
 * plan keeps the summary, standings and trophies, not the matches).
 * `table` is what the server keeps: a list of tables, one for a league and
 * one per group (index = group); each is shown on its own, ranked by wins,
 * then score difference, and in a league the champion first. Without any
 * table the champion comes first and everyone else who played follows, by
 * seed, then name, with no place (it was decided in the matches that are
 * gone).
 */
export function finalStandings(
  champion: string | null | undefined,
  participants: Participant[],
  table: ServerStanding[][],
  names: (participant: string) => string = (p) => p,
): FinalTable[] {
  const tables = table.filter((rows) => Array.isArray(rows) && rows.length);
  if (tables.length) {
    const groups = table.length > 1;
    return table
      .map((rows, index) => ({ rows: rows ?? [], index }))
      .filter(({ rows }) => rows.length)
      .map(({ rows, index }) => {
        const sorted = [...rows].sort(
          (a, b) =>
            (groups
              ? 0
              : Number(b.participant === champion) -
                Number(a.participant === champion)) ||
            b.wins - a.wins ||
            b.score_for - b.score_against - (a.score_for - a.score_against) ||
            names(a.participant).localeCompare(names(b.participant)),
        );
        return {
          group: groups ? index : undefined,
          rows: sorted.map((row, place) => ({
            participant: row.participant,
            place: place + 1,
            won: row.wins,
            lost: row.losses,
          })),
        };
      });
  }
  const played = participants.filter(
    (p) =>
      p._id !== champion &&
      !["Pending", "Waitlisted", "Withdrawn"].includes(p.status),
  );
  played.sort(
    (a, b) =>
      Number(a.status === "Disqualified") -
        Number(b.status === "Disqualified") ||
      (a.seed ?? Number.MAX_SAFE_INTEGER) -
        (b.seed ?? Number.MAX_SAFE_INTEGER) ||
      names(a._id).localeCompare(names(b._id)),
  );
  const rows: FinalRow[] = [
    ...(champion ? [{ participant: champion, place: 1 }] : []),
    ...played.map((p) => ({ participant: p._id })),
  ];
  return rows.length ? [{ rows }] : [];
}
