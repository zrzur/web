import {
  Match as Case,
  For,
  Index,
  Show,
  Switch,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
} from "solid-js";

import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

import {
  type BracketSection,
  TREE_SIZE,
  layoutTree,
  roundName,
  sections,
  stacks,
} from "./bracketLayout";
import { useTournamentLabels } from "./labels";
import { Chip, EmptyState, LiveBadge, Note } from "./parts";
import { participantsOf, signed, standings } from "./standings";
import type { Match, ServerStanding, Tournament } from "./tournamentApi";

/**
 * The live bracket of any format: knockout parts as a tree with connectors
 * (single elimination, the winners' and losers' brackets, the grand final,
 * the knockout of groups → knockout), league parts as a table. In Arabic
 * the tree reads from the right: cards sit at `inset-inline-start` and the
 * connector layer is mirrored with them. On a phone a tree too wide for
 * the screen is shown round under round instead (`stacks`), each round
 * under its own heading, so nothing has to be scrolled sideways.
 */
export function Bracket(props: {
  tournament: Tournament;
  matches: Match[];
  /** The server's standings (league, or each group), when it sent them */
  standings?: ServerStanding[][];
  name: (participant?: string | null) => string;
  /** The viewer's own entry, marked wherever it plays */
  mine?: string;
  /** An entry's seed, shown beside its name in the tree */
  seedOf?: (participant: string) => number | null | undefined;
  /** Without these the bracket only shows (the public page) */
  hrefOf?: (match: Match) => string;
  onOpen?: (match: Match) => void;
}) {
  const { t } = useLingui();
  const parts = createMemo(() => sections(props.matches));
  // Keyed by the part's key (a string), so an update re-renders the cards in
  // place instead of remounting each tree (which reset its scroll position)
  const keys = createMemo(() => parts().map((part) => part.key), undefined, {
    equals: (a, b) => a.length === b.length && a.every((k, i) => k === b[i]),
  });
  const byKey = createMemo(
    () => new Map(parts().map((part) => [part.key, part] as const)),
  );

  return (
    <Show
      when={parts().length}
      fallback={
        <EmptyState
          data-testid="bracket-empty"
          icon={props.tournament.status === "Cancelled" ? "x-circle" : "trophy"}
          title={
            props.tournament.status === "Cancelled"
              ? t`Cancelled before the bracket was drawn.`
              : t`No bracket yet`
          }
          hint={
            props.tournament.status === "Cancelled"
              ? undefined
              : t`The bracket is drawn when the tournament starts.`
          }
        />
      }
    >
      <Parts data-testid="bracket">
        <For each={keys()}>
          {(key) => {
            const part = () => byKey().get(key)!;
            return (
              <Show when={byKey().has(key)}>
                <Show
                  when={
                    part().part.kind === "Group" ||
                    part().part.kind === "League"
                  }
                  fallback={<Tree {...props} section={part()} />}
                >
                  <Table {...props} section={part()} />
                </Show>
              </Show>
            );
          }}
        </For>
      </Parts>
    </Show>
  );
}

type PartProps = Parameters<typeof Bracket>[0] & { section: BracketSection };

/** A knockout part: columns of match cards joined by elbows */
function Tree(props: PartProps) {
  const { t } = useLingui();
  const labels = useTournamentLabels();
  const layout = createMemo(() => layoutTree(props.section.rounds));
  const statusOf = createMemo(
    () => new Map(props.matches.map((m) => [m._id, m.status] as const)),
  );
  const columns = () => props.section.rounds.length;
  const head = 28;
  const headOf = (column: number) =>
    props.section.part.kind === "GrandFinal"
      ? labels.part(props.section.part)
      : props.section.part.kind === "Losers"
        ? labels.round({ kind: "round", number: column + 1 })
        : labels.round(roundName(column, columns()));
  /** A final played longer than the rest says so under its title */
  const longerFinal = (column: number) => {
    const final = props.tournament.best_of.final;
    const last =
      column === columns() - 1 &&
      (props.section.part.kind === "GrandFinal" ||
        (props.section.part.kind === "Winners" &&
          props.tournament.format === "SingleElimination"));
    return last && final && final !== props.tournament.best_of.default
      ? final
      : undefined;
  };

  // the room the part has decides between the tree and the list of rounds
  let part!: HTMLElement;
  let scroller: HTMLDivElement | undefined;
  const [room, setRoom] = createSignal(0);
  const stacked = createMemo(() => stacks(room(), layout().width));

  // fades at the edges say there is more of the tree to scroll to
  const [edges, setEdges] = createSignal({ start: false, end: false });
  function measure() {
    setRoom(part.clientWidth);
    if (!scroller?.isConnected) return;
    const more = scroller.scrollWidth - scroller.clientWidth;
    // scrollLeft runs negative in right-to-left
    const done = Math.abs(scroller.scrollLeft);
    setEdges({ start: more > 1 && done > 1, end: more > 1 && done < more - 1 });
  }
  onMount(() => {
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(measure);
    watch.observe(part);
    onCleanup(() => watch.disconnect());
  });

  return (
    <Part ref={part} data-testid={`bracket-part-${props.section.key}`}>
      <Show
        when={
          props.tournament.format !== "SingleElimination" ||
          props.section.part.kind !== "Winners"
        }
      >
        <h3>{labels.part(props.section.part)}</h3>
      </Show>
      <Show
        when={!stacked()}
        fallback={
          <Rounds data-testid="bracket-rounds">
            <For each={props.section.rounds}>
              {(round, column) => (
                <Round>
                  <h4>
                    {headOf(column())}
                    <Show when={longerFinal(column())}>
                      {(n) => <small>{t`Best of ${n()}`}</small>}
                    </Show>
                  </h4>
                  <For each={round}>
                    {(match) => (
                      <MatchBox
                        match={match}
                        name={props.name}
                        mine={props.mine}
                        seedOf={props.seedOf}
                        href={props.hrefOf?.(match)}
                        onOpen={props.onOpen}
                        flow
                      />
                    )}
                  </For>
                </Round>
              )}
            </For>
          </Rounds>
        }
      >
        <Scroller
          ref={scroller}
          tabIndex={0}
          aria-label={labels.part(props.section.part)}
          data-more-start={edges().start ? "" : undefined}
          data-more-end={edges().end ? "" : undefined}
          onScroll={measure}
        >
          <Canvas
            style={{
              width: `${layout().width}px`,
              height: `${layout().height + head}px`,
            }}
          >
            <For each={props.section.rounds}>
              {(_, column) => (
                <RoundHead
                  style={{
                    "inset-inline-start": `${column() * (TREE_SIZE.card + TREE_SIZE.gapX)}px`,
                    width: `${TREE_SIZE.card}px`,
                  }}
                >
                  {headOf(column())}
                  <Show when={longerFinal(column())}>
                    {(n) => <small>{t`Best of ${n()}`}</small>}
                  </Show>
                </RoundHead>
              )}
            </For>
            <Lines
              width={layout().width}
              height={layout().height}
              style={{ top: `${head}px` }}
              aria-hidden="true"
            >
              <For each={layout().edges}>
                {(edge) => (
                  <path
                    d={edge.d}
                    data-done={
                      statusOf().get(edge.from) === "Done" ? "" : undefined
                    }
                  />
                )}
              </For>
            </Lines>
            <Index each={layout().nodes}>
              {(node) => (
                <MatchBox
                  match={node().match}
                  name={props.name}
                  mine={props.mine}
                  seedOf={props.seedOf}
                  href={props.hrefOf?.(node().match)}
                  onOpen={props.onOpen}
                  style={{
                    "inset-inline-start": `${node().x}px`,
                    top: `${node().y + head}px`,
                    width: `${TREE_SIZE.card}px`,
                    height: `${TREE_SIZE.height}px`,
                  }}
                />
              )}
            </Index>
          </Canvas>
        </Scroller>
      </Show>
    </Part>
  );
}

/** One match in the tree: both sides, their scores, the winner in bold */
function MatchBox(props: {
  match: Match;
  name: (participant?: string | null) => string;
  mine?: string;
  seedOf?: (participant: string) => number | null | undefined;
  href?: string;
  onOpen?: (match: Match) => void;
  /** Placed by the tree; without it the card runs in the list of rounds */
  style?: Record<string, string>;
  /** In the list of rounds (phones): full width, rows tall enough to tap */
  flow?: boolean;
}) {
  const { t } = useLingui();
  const labels = useTournamentLabels();
  // a bye is no match: no score, the one side goes on
  const bye = () => props.match.result?.decided === "Bye";
  const side = (slot: "a" | "b") => {
    const id = props.match[slot];
    const result = bye() ? undefined : props.match.result;
    return {
      id,
      name: id
        ? props.name(id)
        : props.match.status === "Done"
          ? t({ message: "Bye", context: "tournament match" })
          : t`To be decided`,
      score: result
        ? slot === "a"
          ? result.score_a
          : result.score_b
        : undefined,
      won: !!result && !!id && result.winner === id,
      lost: !!result && !!id && result.winner !== id,
      mine: !!id && id === props.mine,
      seed: id ? (props.seedOf?.(id) ?? undefined) : undefined,
    };
  };
  return (
    <Box
      href={props.href}
      style={props.style}
      data-flow={props.flow ? "" : undefined}
      data-status={props.match.status}
      data-bye={bye() ? "" : undefined}
      data-testid="bracket-match"
      aria-label={t`${side("a").name} against ${side("b").name}: ${labels.matchStatus(props.match.status)}`}
      onClick={(event) => {
        if (!props.onOpen || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        props.onOpen(props.match);
      }}
    >
      {/* what is happening now, on the card's top edge */}
      <Switch>
        <Case when={props.match.status === "Running"}>
          <Flag>
            <LiveBadge data-size="sm" data-testid="bracket-live">
              {t({ message: "Live", context: "tournament status" })}
            </LiveBadge>
          </Flag>
        </Case>
        <Case when={props.match.status === "Disputed"}>
          <Flag>
            <Chip data-tone="warning" data-size="sm">
              <Icon name="warning" size={12} />
              {labels.matchStatus("Disputed")}
            </Chip>
          </Flag>
        </Case>
      </Switch>
      <For each={["a", "b"] as const}>
        {(slot) => (
          <SideRow
            data-won={side(slot).won ? "" : undefined}
            data-lost={side(slot).lost ? "" : undefined}
            data-mine={side(slot).mine ? "" : undefined}
            data-empty={side(slot).id ? undefined : ""}
          >
            <Show when={side(slot).seed}>
              {(seed) => <Seed title={t`Seed ${seed()}`}>{seed()}</Seed>}
            </Show>
            <span>
              <bdi>{side(slot).name}</bdi>
            </span>
            <Show when={side(slot).score !== undefined}>
              <b>{side(slot).score}</b>
            </Show>
          </SideRow>
        )}
      </For>
    </Box>
  );
}

/** A league part (or a group): the table, the top rows going on marked */
function Table(props: PartProps) {
  const { t } = useLingui();
  const labels = useTournamentLabels();
  const matches = () => props.section.rounds.flat();
  const rows = createMemo(() => {
    const computed = standings(matches(), (p) => props.name(p));
    // the server's numbers win when it sent them for this part
    const index =
      props.section.part.kind === "Group" ? props.section.part.index : 0;
    const server = props.standings?.[index];
    if (!server?.length) return computed;
    // ...and its order: it breaks ties head-to-head, which the client can't
    const byId = new Map(computed.map((row) => [row.participant, row]));
    const listed = new Set(server.map((row) => row.participant));
    return [
      ...server.map((s, place) => {
        const row = byId.get(s.participant);
        return {
          participant: s.participant,
          rank: place + 1,
          form: row?.form ?? [],
          played: s.played,
          won: s.wins,
          lost: s.losses,
          scoreFor: s.score_for,
          scoreAgainst: s.score_against,
          diff: s.score_for - s.score_against,
        };
      }),
      ...computed
        .filter((row) => !listed.has(row.participant))
        .map((row, extra) => ({ ...row, rank: server.length + extra + 1 })),
    ];
  });
  const advance = () =>
    props.section.part.kind === "Group"
      ? (props.tournament.groups?.advance ?? 0)
      : 0;
  const done = () => matches().filter((m) => m.status === "Done").length;

  return (
    <Part data-testid={`bracket-part-${props.section.key}`}>
      <h3>
        {labels.part(props.section.part)}
        <small>{t`${done()} of ${plural(matches().length, { one: "# match played", other: "# matches played" })}`}</small>
      </h3>
      <TableScroll>
        <Standings data-testid="standings">
          <thead>
            <tr>
              <th scope="col" data-rank="">
                #
              </th>
              <th scope="col" data-name="">
                {t`Participant`}
              </th>
              <th
                scope="col"
                title={t({ message: "Played", context: "standings" })}
              >
                {t({ message: "P", context: "standings: played" })}
              </th>
              <th
                scope="col"
                title={t({ message: "Won", context: "standings" })}
              >
                {t({ message: "W", context: "standings: won" })}
              </th>
              <th
                scope="col"
                title={t({ message: "Lost", context: "standings" })}
              >
                {t({ message: "L", context: "standings: lost" })}
              </th>
              <th scope="col" title={t`Score difference`}>
                {t({ message: "+/−", context: "standings: difference" })}
              </th>
              <Show when={done()}>
                <th scope="col">
                  {t({ message: "Form", context: "standings: recent results" })}
                </th>
              </Show>
            </tr>
          </thead>
          <tbody>
            <For each={rows()}>
              {(row, index) => (
                <tr
                  data-advance={index() < advance() ? "" : undefined}
                  data-mine={row.participant === props.mine ? "" : undefined}
                  data-testid="standings-row"
                >
                  <td
                    title={
                      index() < advance()
                        ? t`Goes on to the knockout`
                        : undefined
                    }
                  >
                    {row.rank}
                  </td>
                  <th scope="row">
                    <bdi>{props.name(row.participant)}</bdi>
                  </th>
                  <td>{row.played}</td>
                  <td>{row.won}</td>
                  <td>{row.lost}</td>
                  <td>{signed(row.diff)}</td>
                  <Show when={done()}>
                    <td>
                      <Form>
                        <For each={row.form.slice(-5)}>
                          {(result) => (
                            <i
                              data-result={result}
                              title={result === "W" ? t`Won` : t`Lost`}
                            />
                          )}
                        </For>
                      </Form>
                    </td>
                  </Show>
                </tr>
              )}
            </For>
          </tbody>
        </Standings>
      </TableScroll>
      <Show when={advance()}>
        <Note>
          {t`The top ${advance()} of each group go on to the knockout.`}
        </Note>
      </Show>
      <Show when={participantsOf(matches()).length === 0}>
        <EmptyState
          icon="list-numbers"
          title={t`No table yet`}
          hint={t`The groups are drawn when the tournament starts.`}
        />
      </Show>
    </Part>
  );
}

const Parts = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "24px", minWidth: 0 },
});

const Part = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    minWidth: 0,
    "& > h3": {
      margin: 0,
      display: "flex",
      alignItems: "baseline",
      gap: "8px",
      fontSize: "15px",
      fontWeight: 650,
      "& small": {
        fontSize: "12px",
        fontWeight: 500,
        color: "var(--z-fg-muted)",
      },
    },
  },
});

const fade = "32px";

const Scroller = styled("div", {
  base: {
    overflowX: "auto",
    overflowY: "hidden",
    paddingBlockEnd: "8px",
    // room for the first round's label and the cards' shadow
    paddingInline: "4px",
    borderRadius: "var(--z-box-radius)",
    scrollbarWidth: "thin",
    // a fade on each side the tree goes on past; the mask uses physical
    // sides, so in right-to-left "start" is the right edge
    "--fade-left": "0px",
    "--fade-right": "0px",
    "&[data-more-start]": { "--fade-left": fade },
    "&[data-more-end]": { "--fade-right": fade },
    _rtl: {
      "&[data-more-start]": { "--fade-left": "0px", "--fade-right": fade },
      "&[data-more-end]": { "--fade-right": "0px", "--fade-left": fade },
      "&[data-more-start][data-more-end]": {
        "--fade-left": fade,
        "--fade-right": fade,
      },
    },
    maskImage:
      "linear-gradient(to right, transparent 0, #000 var(--fade-left), #000 calc(100% - var(--fade-right)), transparent 100%)",
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

/** The rounds of a tree one under the other (phones) */
const Rounds = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "16px" },
});

const Round = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    // the tree's round label (RoundHead), as a heading of its own
    "& > h4": {
      margin: 0,
      fontSize: "12px",
      fontWeight: 650,
      color: "var(--z-fg-muted)",
    },
  },
});

const Canvas = styled("div", {
  base: { position: "relative", flex: "none" },
});

const RoundHead = styled("span", {
  base: {
    position: "absolute",
    top: 0,
    fontSize: "12px",
    fontWeight: 650,
    color: "var(--z-fg-muted)",
    textTransform: "none",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    "& > small": {
      marginInlineStart: "6px",
      fontSize: "12px",
      fontWeight: 500,
      color: "var(--z-fg-muted)",
      "&::before": { content: '"· "' },
    },
  },
});

const Seed = styled("small", {
  base: {
    flex: "none",
    minWidth: "14px",
    fontSize: "11px",
    fontWeight: 600,
    textAlign: "center",
    color: "var(--z-fg-muted)",
    fontVariantNumeric: "tabular-nums",
  },
});

const Lines = styled("svg", {
  base: {
    position: "absolute",
    insetInlineStart: 0,
    overflow: "visible",
    pointerEvents: "none",
    // drawn left to right; in Arabic the whole layer turns with the cards
    _rtl: { transform: "scaleX(-1)" },
    "& path": {
      fill: "none",
      stroke: "var(--z-border-strong)",
      strokeWidth: 1.5,
    },
    // the way a winner went on is drawn brighter
    "& path[data-done]": { stroke: "var(--z-fg-secondary)" },
  },
});

/**
 * A match card: the same box as everywhere, rounded like the other inner
 * boxes (owner, 2026-12-08: the small square cards looked wrong), each side
 * a row with the score in its own cell at the end
 */
const Box = styled("a", {
  base: {
    position: "absolute",
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    borderRadius: "var(--z-shape-inner, 12px)",
    border: "var(--z-box-border, 1px solid var(--z-card-border))",
    background: "var(--z-box-bg, var(--z-card-bg))",
    boxShadow: "var(--z-card-lift)",
    color: "inherit",
    textDecoration: "none",
    // not clipped: the state's flag sits on the top edge; the rows round
    // their own corners instead
    overflow: "visible",
    transition: "border-color 120ms ease, transform 120ms ease",
    _motionReduce: { transition: "none" },
    _hover: {
      background: "var(--z-card-bg-hover, var(--z-box-bg))",
      borderColor: "var(--z-border-strong)",
    },
    "&:not([href])": {
      _hover: {
        background: "var(--z-box-bg)",
        borderColor: "var(--z-card-border)",
      },
    },
    // in the list of rounds: in the flow, full width, each side a 44 px row
    "&[data-flow]": {
      position: "relative",
      "& > span": { flex: "none", minHeight: "44px" },
    },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    "&[data-status=Ready]": { borderColor: "var(--z-accent)" },
    // played now: the live colour, as the flag on it
    "&[data-status=Running]": {
      borderColor: "color-mix(in srgb, var(--z-live-badge) 85%, transparent)",
    },
    // a bye is quieter than a match
    "&[data-bye]": {
      boxShadow: "none",
      background: "transparent",
      borderStyle: "dashed",
    },
  },
});

/** The state of a match on its card's top edge */
const Flag = styled("div", {
  base: {
    position: "absolute",
    zIndex: 1,
    top: "-9px",
    insetInlineEnd: "10px",
    display: "flex",
    alignItems: "flex-start",
    pointerEvents: "none",
    // a ring of the page's colour lifts it off the card's edge
    "& > span": {
      boxShadow: "0 0 0 2px var(--z-bg-chat, var(--z-bg-app))",
    },
    // the warning chip: solid, so the edge line does not run through it
    "& > [data-tone=warning]": {
      minHeight: "18px",
      paddingInline: "5px 7px",
      gap: "4px",
      fontSize: "11px",
      lineHeight: "14px",
      borderRadius: "4px",
      background:
        "color-mix(in srgb, var(--z-warning) 20%, var(--z-bg-raised))",
    },
  },
});

const SideRow = styled("span", {
  base: {
    display: "flex",
    alignItems: "stretch",
    flex: 1,
    minHeight: 0,
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
    "& + &": { borderTop: "1px solid var(--z-border-subtle)" },
    // the card no longer clips: the end cells round their own corners
    "&:first-of-type > b": {
      borderStartEndRadius: "calc(var(--z-shape-inner, 12px) - 1px)",
    },
    "&:last-of-type > b": {
      borderEndEndRadius: "calc(var(--z-shape-inner, 12px) - 1px)",
    },
    "& > small": {
      alignSelf: "center",
      marginInlineStart: "10px",
    },
    "& > span": {
      flex: 1,
      minWidth: 0,
      alignSelf: "center",
      paddingInline: "10px",
      textAlign: "start",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    // the score in its own cell at the end
    "& > b": {
      flex: "none",
      display: "grid",
      placeItems: "center",
      minWidth: "34px",
      fontVariantNumeric: "tabular-nums",
      fontWeight: 600,
      background: "color-mix(in srgb, var(--z-fg-primary) 4%, transparent)",
      borderInlineStart: "1px solid var(--z-border-subtle)",
    },
    // the winner: full colour, bold, the score cell in the accent
    "&[data-won]": {
      color: "var(--z-fg-primary)",
      fontWeight: 650,
      "& > b": {
        fontWeight: 750,
        color: "var(--z-accent-text, var(--z-accent))",
        background: "color-mix(in srgb, var(--z-accent) 12%, transparent)",
      },
    },
    "&[data-lost]": { color: "var(--z-fg-muted)" },
    "&[data-empty]": { fontStyle: "italic", color: "var(--z-fg-muted)" },
    "&[data-mine]": { boxShadow: "inset 3px 0 0 var(--z-accent)" },
    _rtl: { "&[data-mine]": { boxShadow: "inset -3px 0 0 var(--z-accent)" } },
  },
});

const TableScroll = styled("div", {
  base: { overflowX: "auto" },
});

const Standings = styled("table", {
  base: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: "13px",
    fontVariantNumeric: "tabular-nums",
    borderRadius: "var(--z-box-radius)",
    overflow: "hidden",
    background: "var(--z-box-bg)",
    "& th, & td": {
      paddingBlock: "8px",
      paddingInline: "10px",
      textAlign: "center",
      borderBottom: "1px solid var(--z-border-subtle)",
      whiteSpace: "nowrap",
    },
    "& thead th": {
      fontSize: "12px",
      fontWeight: 650,
      color: "var(--z-fg-muted)",
    },
    // the place: a fixed narrow column; the name: start-aligned, header too
    "& [data-rank], & tbody td:first-child": { width: "40px" },
    "& thead th[data-name]": { textAlign: "start" },
    "& tbody th": {
      textAlign: "start",
      fontWeight: 600,
      maxWidth: "240px",
      overflow: "hidden",
      textOverflow: "ellipsis",
    },
    "& tr[data-advance] td:first-child": {
      borderInlineStart: "3px solid var(--z-accent)",
    },
    "& tr[data-mine]": { background: "var(--z-nav-active)" },
    "& tbody tr:last-child > *": { borderBottom: 0 },
  },
});

const Form = styled("span", {
  base: {
    display: "inline-flex",
    gap: "3px",
    "& i": {
      width: "8px",
      height: "8px",
      borderRadius: "999px",
      background: "var(--z-fg-muted)",
    },
    "& i[data-result=W]": { background: "var(--z-status-success, var(--z-accent))" },
    "& i[data-result=L]": { background: "var(--md-sys-color-error)" },
  },
});
