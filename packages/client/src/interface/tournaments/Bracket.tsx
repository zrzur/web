import { For, Index, Show, createMemo } from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import {
  type BracketSection,
  TREE_SIZE,
  layoutTree,
  roundName,
  sections,
} from "./bracketLayout";
import { useTournamentLabels } from "./labels";
import { Note } from "./parts";
import { participantsOf, signed, standings } from "./standings";
import type { Match, ServerStanding, Tournament } from "./tournamentApi";

/**
 * The live bracket of any format: knockout parts as a tree with connectors
 * (single elimination, the winners' and losers' brackets, the grand final,
 * the knockout of groups → knockout), league parts as a table. In Arabic
 * the tree reads from the right: cards sit at `inset-inline-start` and the
 * connector layer is mirrored with them.
 */
export function Bracket(props: {
  tournament: Tournament;
  matches: Match[];
  /** The server's standings (league, or each group), when it sent them */
  standings?: ServerStanding[][];
  name: (participant?: string | null) => string;
  /** The viewer's own entry, marked wherever it plays */
  mine?: string;
  /** Without these the bracket only shows (the public page) */
  hrefOf?: (match: Match) => string;
  onOpen?: (match: Match) => void;
}) {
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
        <Note data-testid="bracket-empty">
          <Trans>The bracket is drawn when the tournament starts.</Trans>
        </Note>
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
  const labels = useTournamentLabels();
  const layout = createMemo(() => layoutTree(props.section.rounds));
  const statusOf = createMemo(
    () => new Map(props.matches.map((m) => [m._id, m.status] as const)),
  );
  const columns = () => props.section.rounds.length;
  const head = 28;

  return (
    <Part data-testid={`bracket-part-${props.section.key}`}>
      <h3>{labels.part(props.section.part)}</h3>
      <Scroller tabIndex={0} aria-label={labels.part(props.section.part)}>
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
                {props.section.part.kind === "GrandFinal"
                  ? labels.part(props.section.part)
                  : props.section.part.kind === "Losers"
                    ? labels.round({ kind: "round", number: column() + 1 })
                    : labels.round(roundName(column(), columns()))}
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
    </Part>
  );
}

/** One match in the tree: both sides, their scores, the winner in bold */
function MatchBox(props: {
  match: Match;
  name: (participant?: string | null) => string;
  mine?: string;
  href?: string;
  onOpen?: (match: Match) => void;
  style: Record<string, string>;
}) {
  const { t } = useLingui();
  const labels = useTournamentLabels();
  const side = (slot: "a" | "b") => {
    const id = props.match[slot];
    const result = props.match.result;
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
    };
  };
  return (
    <Box
      href={props.href}
      style={props.style}
      data-status={props.match.status}
      data-testid="bracket-match"
      aria-label={t`${side("a").name} against ${side("b").name}: ${labels.matchStatus(props.match.status)}`}
      onClick={(event) => {
        if (!props.onOpen || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        props.onOpen(props.match);
      }}
    >
      <For each={["a", "b"] as const}>
        {(slot) => (
          <SideRow
            data-won={side(slot).won ? "" : undefined}
            data-lost={side(slot).lost ? "" : undefined}
            data-mine={side(slot).mine ? "" : undefined}
            data-empty={side(slot).id ? undefined : ""}
          >
            <span dir="auto">{side(slot).name}</span>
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
              <th scope="col">#</th>
              <th scope="col">{t`Participant`}</th>
              <th scope="col" title={t`Played`}>
                {t({ message: "P", context: "standings: played" })}
              </th>
              <th scope="col" title={t`Won`}>
                {t({ message: "W", context: "standings: won" })}
              </th>
              <th scope="col" title={t`Lost`}>
                {t({ message: "L", context: "standings: lost" })}
              </th>
              <th scope="col" title={t`Score difference`}>
                {t({ message: "+/−", context: "standings: difference" })}
              </th>
              <th scope="col">{t`Form`}</th>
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
                  <th scope="row" dir="auto">
                    {props.name(row.participant)}
                  </th>
                  <td>{row.played}</td>
                  <td>{row.won}</td>
                  <td>{row.lost}</td>
                  <td>{signed(row.diff)}</td>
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
        <Note>
          <Trans>The groups are drawn when the tournament starts.</Trans>
        </Note>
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

const Scroller = styled("div", {
  base: {
    overflowX: "auto",
    overflowY: "hidden",
    paddingBlockEnd: "8px",
    borderRadius: "var(--z-box-radius)",
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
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
    "& path[data-done]": { stroke: "var(--z-fg-muted)" },
  },
});

const Box = styled("a", {
  base: {
    position: "absolute",
    display: "flex",
    flexDirection: "column",
    justifyContent: "center",
    borderRadius: "var(--z-radius-sm, 8px)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    color: "inherit",
    textDecoration: "none",
    overflow: "hidden",
    _hover: { background: "var(--z-bg-raised)" },
    "&:not([href])": { _hover: { background: "var(--z-box-bg)" } },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    "&[data-status=Ready], &[data-status=Running]": {
      borderColor: "var(--z-accent)",
    },
    "&[data-status=Disputed]": {
      borderColor: "var(--z-warning, var(--md-sys-color-error))",
    },
  },
});

const SideRow = styled("span", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flex: 1,
    minHeight: 0,
    paddingInline: "10px",
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
    "& + &": { borderTop: "1px solid var(--z-border-subtle)" },
    "& span": {
      flex: 1,
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& b": { fontVariantNumeric: "tabular-nums", fontWeight: 650 },
    "&[data-won]": { color: "var(--z-fg-primary)", fontWeight: 650 },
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
    "& i[data-result=W]": { background: "var(--z-success, var(--z-accent))" },
    "& i[data-result=L]": { background: "var(--md-sys-color-error)" },
  },
});
