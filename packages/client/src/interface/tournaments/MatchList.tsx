import {
  Match as Case,
  For,
  Show,
  Switch,
  createMemo,
  createSignal,
} from "solid-js";

import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

import { bracketOf, roundName } from "./bracketLayout";
import { initialsOf } from "./ChampionTile";
import { useTournamentLabels } from "./labels";
import { Chip, EmptyState, LiveBadge } from "./parts";
import type { Match, Tournament } from "./tournamentApi";

type Filter = "all" | "live" | "open" | "done" | "mine";

/** The order the parts of a tournament are read in */
const PART_ORDER = {
  Winners: 0,
  Losers: 1,
  GrandFinal: 2,
  League: 3,
  Group: 4,
};

/** A bye is no match: nothing to open, nothing to show in the list */
const isBye = (m: Match) =>
  m.result?.decided === "Bye" || (m.status === "Done" && !(m.a && m.b));

/**
 * The matches of a tournament, a box per round in the order they are played
 * (owner, 2026-12-08: the professional version): each match a scoreboard
 * line, both sides with their picture and seed, the score in the middle and
 * its state at the end; filters for what is live, still to play and done.
 */
export function MatchGroups(props: {
  tournament: Tournament;
  matches: Match[];
  name: (participant?: string | null) => string;
  seedOf?: (participant: string) => number | null | undefined;
  avatarOf?: (participant: string) => string | undefined;
  mine?: string;
  onOpen: (match: Match) => void;
}) {
  const { t } = useLingui();
  const labels = useTournamentLabels();
  const [filter, setFilter] = createSignal<Filter>("all");

  const playable = createMemo(() => props.matches.filter((m) => !isBye(m)));
  const test = (m: Match, f: Filter) =>
    f === "all" ||
    (f === "live" && m.status === "Running") ||
    (f === "open" && ["Pending", "Ready", "Disputed"].includes(m.status)) ||
    (f === "done" && m.status === "Done") ||
    (f === "mine" &&
      !!props.mine &&
      (m.a === props.mine || m.b === props.mine));
  const count = (f: Filter) => playable().filter((m) => test(m, f)).length;

  /** The last round of each part, for the names of the rounds */
  const lastRound = createMemo(() => {
    const last = new Map<string, number>();
    for (const m of props.matches) {
      const key = bracketOf(m.bracket).kind;
      last.set(key, Math.max(last.get(key) ?? 0, m.round));
    }
    return last;
  });

  const groups = createMemo(() => {
    const byKey = new Map<string, Match[]>();
    for (const m of playable()) {
      if (!test(m, filter())) continue;
      const part = bracketOf(m.bracket);
      const key = `${PART_ORDER[part.kind] ?? 9}:${part.index}:${String(m.round).padStart(3, "0")}`;
      byKey.set(key, [...(byKey.get(key) ?? []), m]);
    }
    return [...byKey.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, list]) => ({
        key,
        matches: list.sort((x, y) => x.position - y.position),
      }));
  });

  const title = (m: Match) => {
    const part = bracketOf(m.bracket);
    if (part.kind === "GrandFinal") return labels.part(part);
    if (
      part.kind === "Winners" &&
      props.tournament.format === "SingleElimination"
    )
      return labels.round(
        roundName(m.round - 1, lastRound().get("Winners") ?? m.round),
      );
    const round = labels.round({ kind: "round", number: m.round });
    return part.kind === "League" ? round : `${labels.part(part)} · ${round}`;
  };

  const filters = (): [Filter, string][] => [
    ["all", t({ message: "All", context: "tournament matches" })],
    ["live", t({ message: "Live", context: "tournament status" })],
    ["open", t({ message: "To play", context: "tournament matches" })],
    ["done", t({ message: "Played", context: "tournament matches" })],
    ...(props.mine
      ? [
          ["mine", t({ message: "Mine", context: "tournament matches" })] as [
            Filter,
            string,
          ],
        ]
      : []),
  ];

  return (
    <Wrap data-testid="match-list">
      <Filters role="group" aria-label={t`Show matches`}>
        <For each={filters()}>
          {([id, label]) => (
            <button
              type="button"
              aria-pressed={filter() === id}
              data-testid={`match-filter-${id}`}
              onClick={() => setFilter(id)}
            >
              <Show when={id === "live" && count("live")}>
                <i aria-hidden="true" />
              </Show>
              {label}
              <Show when={id !== "all"}>
                <small>{count(id)}</small>
              </Show>
            </button>
          )}
        </For>
      </Filters>

      <Show
        when={groups().length}
        fallback={
          <EmptyState
            icon="calendar"
            title={
              filter() === "live"
                ? t`No match is being played right now`
                : t`No matches here`
            }
          />
        }
      >
        <For each={groups()}>
          {(group) => {
            const first = () => group.matches[0];
            const all = () =>
              playable().filter(
                (m) =>
                  m.round === first().round &&
                  bracketOf(m.bracket).kind ===
                    bracketOf(first().bracket).kind &&
                  bracketOf(m.bracket).index ===
                    bracketOf(first().bracket).index,
              );
            const done = () => all().filter((m) => m.status === "Done").length;
            return (
              <Group data-testid="match-round">
                <GroupHead>
                  <h3>{title(first())}</h3>
                  <span>
                    {t`Best of ${first().best_of}`}
                    {" · "}
                    {t`${done()} of ${plural(all().length, { one: "# match played", other: "# matches played" })}`}
                  </span>
                </GroupHead>
                <For each={group.matches}>
                  {(match) => (
                    <MatchLine
                      match={match}
                      name={props.name}
                      seedOf={props.seedOf}
                      avatarOf={props.avatarOf}
                      mine={props.mine}
                      onOpen={props.onOpen}
                    />
                  )}
                </For>
              </Group>
            );
          }}
        </For>
      </Show>
    </Wrap>
  );
}

/** One match as a scoreboard line */
function MatchLine(props: {
  match: Match;
  name: (participant?: string | null) => string;
  seedOf?: (participant: string) => number | null | undefined;
  avatarOf?: (participant: string) => string | undefined;
  mine?: string;
  onOpen: (match: Match) => void;
}) {
  const { t } = useLingui();
  const labels = useTournamentLabels();
  const result = () => props.match.result;
  const side = (slot: "a" | "b") => {
    const id = props.match[slot];
    const r = result();
    return {
      id,
      name: props.name(id),
      seed: id ? (props.seedOf?.(id) ?? undefined) : undefined,
      avatar: id ? props.avatarOf?.(id) : undefined,
      score: r ? (slot === "a" ? r.score_a : r.score_b) : undefined,
      won: !!r && !!id && r.winner === id,
      lost: !!r && !!id && r.winner !== id,
    };
  };
  const mine = () =>
    !!props.mine &&
    (props.match.a === props.mine || props.match.b === props.mine);

  const sideOf = (slot: "a" | "b") => (
    <Side
      data-slot={slot}
      data-won={side(slot).won ? "" : undefined}
      data-lost={side(slot).lost ? "" : undefined}
      data-empty={side(slot).id ? undefined : ""}
    >
      <Pic aria-hidden="true">
        <Show
          when={side(slot).avatar}
          fallback={
            <Show
              when={side(slot).id}
              fallback={<Icon name="question" size={14} />}
            >
              <span>{initialsOf(side(slot).name)}</span>
            </Show>
          }
        >
          {(src) => <img src={src()} alt="" />}
        </Show>
      </Pic>
      <bdi>{side(slot).name}</bdi>
      <Show when={side(slot).seed}>
        {(seed) => <small title={t`Seed ${seed()}`}>{seed()}</small>}
      </Show>
    </Side>
  );

  return (
    <Line
      type="button"
      data-status={props.match.status}
      data-mine={mine() ? "" : undefined}
      data-testid="match-row"
      aria-label={t`${side("a").name} against ${side("b").name}: ${labels.matchStatus(props.match.status)}`}
      onClick={() => props.onOpen(props.match)}
    >
      {sideOf("a")}
      <Score>
        <Show
          when={result()}
          fallback={
            <em>{t({ message: "vs", context: "tournament match" })}</em>
          }
        >
          <b data-won={side("a").won ? "" : undefined}>{side("a").score}</b>
          <i aria-hidden="true">:</i>
          <b data-won={side("b").won ? "" : undefined}>{side("b").score}</b>
        </Show>
      </Score>
      {sideOf("b")}
      <State data-state="">
        <Switch>
          <Case when={props.match.status === "Running"}>
            <LiveBadge data-size="sm">
              {t({ message: "Live", context: "tournament status" })}
            </LiveBadge>
          </Case>
          <Case when={props.match.status === "Disputed"}>
            <Chip data-tone="warning">
              <Icon name="warning" size={14} />
              {labels.matchStatus("Disputed")}
            </Chip>
          </Case>
          <Case when={props.match.status === "Ready"}>
            <Chip data-status="Registration">
              <Icon name="check" size={14} />
              {labels.matchStatus("Ready")}
            </Chip>
          </Case>
          <Case when={props.match.status === "Pending"}>
            <Chip data-tone="quiet">{labels.matchStatus("Pending")}</Chip>
          </Case>
          <Case when={result()?.decided === "NoShow"}>
            <Chip data-tone="quiet">{labels.decided("NoShow")}</Chip>
          </Case>
          <Case when={result()?.decided === "Referee"}>
            <Chip data-tone="quiet" title={labels.decided("Referee")}>
              <Icon name="gavel" size={14} />
              {labels.matchStatus("Done")}
            </Chip>
          </Case>
        </Switch>
      </State>
      <Go aria-hidden="true" data-go="">
        <Icon name="caret-right" size={16} />
      </Go>
    </Line>
  );
}

const Wrap = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "16px", minWidth: 0 },
});

/** The filters: the chips of Discover's categories */
const Filters = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    "& > button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      height: "32px",
      paddingInline: "14px",
      borderRadius: "999px",
      border: "1px solid var(--z-border-subtle, var(--z-card-border))",
      background: "transparent",
      color: "var(--z-fg-secondary)",
      font: "inherit",
      fontSize: "13px",
      fontWeight: 600,
      cursor: "pointer",
      _hover: {
        background: "var(--z-nav-hover)",
        color: "var(--z-fg-primary)",
      },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "2px",
      },
      "&[aria-pressed=true]": {
        background: "var(--z-nav-selected, var(--z-nav-active))",
        borderColor: "transparent",
        color: "var(--z-fg-primary)",
      },
      "& > small": {
        fontSize: "12px",
        fontWeight: 600,
        color: "var(--z-fg-muted)",
        fontVariantNumeric: "tabular-nums",
      },
      "& > i": {
        width: "8px",
        height: "8px",
        borderRadius: "999px",
        background: "var(--z-live-badge)",
      },
    },
  },
});

/** A round: the box every page uses, the matches as rows inside */
const Group = styled("section", {
  base: {
    borderRadius: "var(--z-box-radius, 16px)",
    border: "var(--z-box-border, 1px solid var(--z-card-border))",
    background: "var(--z-box-bg, var(--z-card-bg))",
    boxShadow: "var(--z-box-shadow, var(--z-card-lift))",
    overflow: "hidden",
  },
});

const GroupHead = styled("header", {
  base: {
    display: "flex",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: "12px",
    padding: "14px 16px 10px",
    "& > h3": {
      margin: 0,
      fontSize: "15px",
      lineHeight: "20px",
      fontWeight: 700,
      color: "var(--z-fg-primary)",
    },
    "& > span": {
      fontSize: "12px",
      color: "var(--z-fg-muted)",
      whiteSpace: "nowrap",
    },
  },
});

const Line = styled("button", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) 76px minmax(0, 1fr) 112px 16px",
    alignItems: "center",
    gap: "12px",
    width: "100%",
    minHeight: "56px",
    paddingInline: "16px",
    border: 0,
    borderTop: "1px solid var(--z-border-subtle, var(--z-card-border))",
    background: "transparent",
    color: "var(--z-fg-secondary)",
    font: "inherit",
    fontSize: "14px",
    textAlign: "start",
    cursor: "pointer",
    _hover: { background: "var(--z-nav-hover)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "-2px",
    },
    // your own match: a bar of the accent on its start edge
    "&[data-mine]": { boxShadow: "inset 3px 0 0 var(--z-accent)" },
    _rtl: { "&[data-mine]": { boxShadow: "inset -3px 0 0 var(--z-accent)" } },
    _phone: {
      gridTemplateColumns: "minmax(0, 1fr) 56px minmax(0, 1fr)",
      gap: "8px",
      paddingBlock: "10px",
      paddingInline: "12px",
      "& > [data-state]": { gridColumn: "1 / -1", justifySelf: "center" },
      "& > [data-go]": { display: "none" },
    },
  },
});

/** A side: picture, name and seed; side A reads towards the score */
const Side = styled("span", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    minWidth: 0,
    "&[data-slot=a]": { flexDirection: "row-reverse" },
    "& > bdi": {
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      fontWeight: 600,
    },
    "& > small": {
      flex: "none",
      fontSize: "11px",
      fontWeight: 600,
      color: "var(--z-fg-muted)",
      fontVariantNumeric: "tabular-nums",
    },
    "&[data-won]": {
      color: "var(--z-fg-primary)",
      "& > bdi": { fontWeight: 700 },
    },
    "&[data-lost]": { color: "var(--z-fg-muted)" },
    "&[data-empty]": {
      color: "var(--z-fg-muted)",
      "& > bdi": { fontWeight: 500, fontStyle: "italic" },
    },
    // nothing decided yet: both names in full colour
    "[data-status=Pending] &:not([data-empty]), [data-status=Ready] &, [data-status=Running] &, [data-status=Disputed] &":
      { color: "var(--z-fg-primary)" },
  },
});

const Pic = styled("span", {
  base: {
    flex: "none",
    display: "grid",
    placeItems: "center",
    width: "28px",
    height: "28px",
    borderRadius: "999px",
    overflow: "hidden",
    background: "color-mix(in srgb, var(--z-fg-primary) 9%, transparent)",
    color: "var(--z-fg-secondary)",
    fontSize: "11px",
    fontWeight: 700,
    "--z-icon-color": "currentColor",
    "& img": { width: "100%", height: "100%", objectFit: "cover" },
    "[data-lost] &": { opacity: 0.6 },
  },
});

/** The score in the middle: two cells, the winner's in the accent */
const Score = styled("span", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "4px",
    fontVariantNumeric: "tabular-nums",
    "& > b": {
      display: "grid",
      placeItems: "center",
      minWidth: "28px",
      height: "28px",
      borderRadius: "var(--z-radius-sm, 8px)",
      background: "color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
      color: "var(--z-fg-secondary)",
      fontSize: "14px",
      fontWeight: 700,
    },
    "& > b[data-won]": {
      color: "var(--z-accent-text, var(--z-accent))",
      background: "color-mix(in srgb, var(--z-accent) 14%, transparent)",
    },
    "& > i": { fontStyle: "normal", color: "var(--z-fg-muted)" },
    "& > em": {
      fontStyle: "normal",
      fontSize: "12px",
      fontWeight: 700,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: "var(--z-fg-muted)",
      "&:lang(ar)": { letterSpacing: 0 },
    },
  },
});

const State = styled("span", {
  base: { display: "flex", justifyContent: "flex-end", minWidth: 0 },
});

const Go = styled("span", {
  base: {
    display: "grid",
    placeItems: "center",
    color: "var(--z-fg-muted)",
    "--z-icon-color": "currentColor",
  },
});

/**
 * The matches played right now, in the tournament's header: the live
 * badge, then each match as a line to open (owner, 2026-12-08: LIVE only
 * when people are playing)
 */
export function LiveNow(props: {
  tournament: Tournament;
  matches: Match[];
  name: (participant?: string | null) => string;
  onOpen: (match: Match) => void;
}) {
  const { t } = useLingui();
  const labels = useTournamentLabels();
  const live = createMemo(() =>
    props.matches
      .filter((m) => m.status === "Running")
      .sort((x, y) => y.round - x.round || x.position - y.position),
  );
  const last = createMemo(() =>
    Math.max(
      1,
      ...props.matches
        .filter((m) => bracketOf(m.bracket).kind === "Winners")
        .map((m) => m.round),
    ),
  );
  const title = (m: Match) => {
    const part = bracketOf(m.bracket);
    if (
      part.kind === "Winners" &&
      props.tournament.format === "SingleElimination"
    )
      return labels.round(roundName(m.round - 1, last()));
    if (part.kind === "GrandFinal") return labels.part(part);
    return labels.round({ kind: "round", number: m.round });
  };
  return (
    <Show when={live().length}>
      <Strip data-testid="live-now">
        <LiveBadge>{t`Live now`}</LiveBadge>
        <ul>
          <For each={live().slice(0, 3)}>
            {(match) => (
              <li>
                <button type="button" onClick={() => props.onOpen(match)}>
                  <small>{title(match)}</small>
                  <span>
                    <bdi>{props.name(match.a)}</bdi>
                    <em>{t({ message: "vs", context: "tournament match" })}</em>
                    <bdi>{props.name(match.b)}</bdi>
                  </span>
                  <Icon name="caret-right" size={14} />
                </button>
              </li>
            )}
          </For>
          <Show when={live().length > 3}>
            <li>
              <small>
                {plural(live().length - 3, { one: "# more", other: "# more" })}
              </small>
            </li>
          </Show>
        </ul>
      </Strip>
    </Show>
  );
}

const Strip = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    flexWrap: "wrap",
    paddingBlock: "12px",
    paddingInline: "24px",
    borderTop: "1px solid var(--z-border-subtle, var(--z-card-border))",
    background:
      "linear-gradient(90deg, color-mix(in srgb, var(--z-live-badge) 9%, transparent), transparent 60%)",
    _rtl: {
      background:
        "linear-gradient(270deg, color-mix(in srgb, var(--z-live-badge) 9%, transparent), transparent 60%)",
    },
    _phone: { paddingInline: "16px" },
    // the details under it lose their own line: one line between them
    "& + *": { borderBlockStartColor: "transparent" },
    "& > ul": {
      display: "flex",
      flexWrap: "wrap",
      gap: "8px",
      margin: 0,
      padding: 0,
      listStyle: "none",
      minWidth: 0,
    },
    "& li > small": { fontSize: "12px", color: "var(--z-fg-muted)" },
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "10px",
      height: "32px",
      paddingInline: "12px 8px",
      borderRadius: "999px",
      border: "1px solid var(--z-border-subtle, var(--z-card-border))",
      background: "color-mix(in srgb, var(--z-fg-primary) 4%, transparent)",
      color: "var(--z-fg-primary)",
      font: "inherit",
      fontSize: "13px",
      cursor: "pointer",
      maxWidth: "100%",
      "--z-icon-color": "var(--z-fg-muted)",
      _hover: { background: "var(--z-nav-hover)" },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "2px",
      },
      "& > small": {
        fontSize: "12px",
        fontWeight: 600,
        color: "var(--z-fg-muted)",
        whiteSpace: "nowrap",
      },
      "& > span": {
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        minWidth: 0,
        fontWeight: 650,
        "& > bdi": {
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          maxWidth: "160px",
        },
        "& > em": {
          fontStyle: "normal",
          fontSize: "11px",
          fontWeight: 700,
          color: "var(--z-fg-muted)",
          textTransform: "uppercase",
        },
      },
      "& > svg": { flex: "none" },
    },
  },
});
