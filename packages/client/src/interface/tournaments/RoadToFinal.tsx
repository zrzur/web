import { For, Show, createMemo } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { type Road, roadOf, roundName } from "./bracketLayout";
import { useTournamentLabels } from "./labels";
import { LiveBadge } from "./parts";
import type { Match, Tournament } from "./tournamentApi";

/**
 * The road to the final: a knockout drawn from both sides towards the
 * middle, where the final stands under the trophy and, once it is played,
 * the champion's name. Who played whom, who won and by how much, round by
 * round. Each card opens its match. The first side holds the top half of
 * the draw; in Arabic the page mirrors, as reading does.
 */
export function RoadToFinal(props: {
  tournament: Tournament;
  matches: Match[];
  name: (participant?: string | null) => string;
  mine?: string;
  hrefOf?: (match: Match) => string;
  onOpen?: (match: Match) => void;
}) {
  const { t } = useLingui();
  const labels = useTournamentLabels();
  const road = createMemo(() => roadOf(props.matches));
  const columns = () => (road()?.left.length ?? 0) + 1;
  const champion = () => {
    const final = road()?.final;
    return final?.status === "Done" && final.result?.winner
      ? final.result.winner
      : props.tournament.champion;
  };

  return (
    <Show when={road()}>
      {(value) => (
        <Stage data-testid="road-to-final">
          <Scroll>
            <Board style={{ "--rounds": String(value().left.length) }}>
              <Half
                road={value()}
                side="left"
                columns={columns()}
                card={(match) => (
                  <Duel
                    match={match}
                    name={props.name}
                    mine={props.mine}
                    href={props.hrefOf?.(match)}
                    onOpen={props.onOpen}
                  />
                )}
                heading={(column) => labels.round(roundName(column, columns()))}
              />
              <Middle>
                <Trophy />
                <Show
                  when={champion()}
                  fallback={
                    <Crowned data-waiting>
                      <small>{labels.round({ kind: "final" })}</small>
                      <strong>{t`Who lifts it?`}</strong>
                    </Crowned>
                  }
                >
                  {(id) => (
                    <Crowned data-testid="road-champion">
                      <small>{t`Champion`}</small>
                      <strong>
                        <bdi>{props.name(id())}</bdi>
                      </strong>
                    </Crowned>
                  )}
                </Show>
                <FinalSlot>
                  <Duel
                    match={value().final}
                    name={props.name}
                    mine={props.mine}
                    href={props.hrefOf?.(value().final)}
                    onOpen={props.onOpen}
                    final
                  />
                </FinalSlot>
              </Middle>
              <Half
                road={value()}
                side="right"
                columns={columns()}
                card={(match) => (
                  <Duel
                    match={match}
                    name={props.name}
                    mine={props.mine}
                    href={props.hrefOf?.(match)}
                    onOpen={props.onOpen}
                  />
                )}
                heading={(column) => labels.round(roundName(column, columns()))}
              />
            </Board>
          </Scroll>
        </Stage>
      )}
    </Show>
  );
}

/** One side of the draw: its rounds as columns, joined towards the middle */
function Half(props: {
  road: Road;
  side: "left" | "right";
  columns: number;
  card: (match: Match) => unknown;
  heading: (column: number) => string;
}) {
  const rounds = () =>
    props.side === "left" ? props.road.left : props.road.right;
  // the right side reads from the outside in, too: its first round last
  const order = () =>
    props.side === "left"
      ? rounds().map((round, column) => ({ round, column }))
      : rounds()
          .map((round, column) => ({ round, column }))
          .reverse();
  return (
    <For each={order()}>
      {(item) => (
        <Column data-side={props.side}>
          <RoundHead>{props.heading(item.column)}</RoundHead>
          <Pairs>
            <For
              each={
                item.round.length > 1
                  ? Array.from({ length: item.round.length / 2 }, (_, i) =>
                      item.round.slice(i * 2, i * 2 + 2),
                    )
                  : [item.round]
              }
            >
              {(pair) => (
                <Pair
                  data-side={props.side}
                  data-single={pair.length === 1 ? "" : undefined}
                >
                  <For each={pair}>
                    {(match) => (
                      <Slot
                        data-side={props.side}
                        data-single={pair.length === 1 ? "" : undefined}
                      >
                        {props.card(match) as never}
                      </Slot>
                    )}
                  </For>
                </Pair>
              )}
            </For>
          </Pairs>
        </Column>
      )}
    </For>
  );
}

/** A match as two rows: each side's name and score, the winner lit */
function Duel(props: {
  match: Match;
  name: (participant?: string | null) => string;
  mine?: string;
  href?: string;
  onOpen?: (match: Match) => void;
  final?: boolean;
}) {
  const { t } = useLingui();
  const labels = useTournamentLabels();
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
      // a bye sends its one side on
      won: bye() ? !!id : !!result && !!id && result.winner === id,
      lost: !!result && !!id && result.winner !== id && !bye(),
      mine: !!id && id === props.mine,
    };
  };
  return (
    <Card
      href={props.href}
      data-final={props.final ? "" : undefined}
      data-status={props.match.status}
      data-testid="road-match"
      aria-label={t`${side("a").name} against ${side("b").name}: ${labels.matchStatus(props.match.status)}`}
      onClick={(event) => {
        if (!props.onOpen || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        props.onOpen(props.match);
      }}
    >
      <Show when={props.match.status === "Running"}>
        <Live>
          <LiveBadge data-size="sm">
            {t({ message: "Live", context: "tournament status" })}
          </LiveBadge>
        </Live>
      </Show>
      <For each={["a", "b"] as const}>
        {(slot) => (
          <Row
            data-won={side(slot).won ? "" : undefined}
            data-lost={side(slot).lost ? "" : undefined}
            data-mine={side(slot).mine ? "" : undefined}
            data-empty={side(slot).id ? undefined : ""}
          >
            <Mark aria-hidden="true" style={{ "--hue": hueOf(side(slot).id) }}>
              {initialOf(side(slot).id ? side(slot).name : "")}
            </Mark>
            <span>
              <bdi>{side(slot).name}</bdi>
            </span>
            <b>{side(slot).score ?? "–"}</b>
          </Row>
        )}
      </For>
    </Card>
  );
}

/** A steady hue for an entry, from its id */
function hueOf(id?: string | null) {
  if (!id) return "230";
  let h = 0;
  for (const char of id) h = (h * 31 + char.charCodeAt(0)) % 360;
  return String(h);
}

/** The first letter of a name (whole graphemes) */
function initialOf(name: string) {
  const first = [...name.trim()][0];
  return first ? first.toLocaleUpperCase() : "";
}

/** The cup in the middle: drawn, gold, with a shine on its bowl */
function Trophy() {
  return (
    <svg
      width="112"
      height="132"
      viewBox="0 0 112 132"
      aria-hidden="true"
      data-testid="road-trophy"
    >
      <defs>
        <linearGradient id="road-gold" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#a8650a" />
          <stop offset="0.3" stop-color="#ffe08a" />
          <stop offset="0.5" stop-color="#fff6d1" />
          <stop offset="0.7" stop-color="#f2b632" />
          <stop offset="1" stop-color="#8f5206" />
        </linearGradient>
        <linearGradient id="road-gold-deep" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#f2b632" />
          <stop offset="1" stop-color="#7a4405" />
        </linearGradient>
        <linearGradient id="road-plinth" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#3a3f5c" />
          <stop offset="1" stop-color="#151827" />
        </linearGradient>
        <radialGradient id="road-glow" cx="0.5" cy="0.45" r="0.5">
          <stop offset="0" stop-color="#ffd766" stop-opacity="0.45" />
          <stop offset="1" stop-color="#ffd766" stop-opacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="56" cy="56" rx="56" ry="52" fill="url(#road-glow)" />
      {/* handles */}
      <path
        d="M30 22H16a4 4 0 0 0-4 4c0 15 9 27 24 30l1-7C26 46 20 38 19.5 29H30z"
        fill="url(#road-gold-deep)"
      />
      <path
        d="M82 22h14a4 4 0 0 1 4 4c0 15-9 27-24 30l-1-7c11-3 17-11 17.5-20H82z"
        fill="url(#road-gold-deep)"
      />
      {/* the bowl */}
      <path
        d="M27 12h58v18c0 20-12.5 35-29 37C39.5 65 27 50 27 30z"
        fill="url(#road-gold)"
      />
      <path d="M27 12h58v5H27z" fill="#fff6d1" opacity="0.55" />
      <path
        d="M37 19c0 17 5 30 13 37-12-3-19-16-19-37z"
        fill="#fff"
        opacity="0.35"
      />
      {/* a star on the bowl */}
      <path
        d="m56 26 3.2 6.5 7.2 1-5.2 5 1.2 7.1L56 42.3l-6.4 3.3 1.2-7.1-5.2-5 7.2-1z"
        fill="#fff6d1"
        stroke="#a8650a"
        stroke-width="1"
        stroke-linejoin="round"
      />
      {/* stem and foot */}
      <path d="M50 66h12l3 18H47z" fill="url(#road-gold-deep)" />
      <path
        d="M42 84h28a3 3 0 0 1 3 3v5H39v-5a3 3 0 0 1 3-3z"
        fill="url(#road-gold)"
      />
      {/* the plinth */}
      <path d="M30 92h52l4 26H26z" fill="url(#road-plinth)" />
      <path
        d="M33 99h46"
        stroke="#ffd766"
        stroke-opacity="0.6"
        stroke-width="1.5"
      />
      <path
        d="M22 118h68a3 3 0 0 1 3 3v5H19v-5a3 3 0 0 1 3-3z"
        fill="#0d0f1a"
      />
    </svg>
  );
}

/** The whole stage: a dark field lit from the middle */
const Stage = styled("section", {
  base: {
    position: "relative",
    // in the page's column it keeps its own height
    flexShrink: 0,
    borderRadius: "var(--z-box-radius, 16px)",
    border: "1px solid var(--z-box-border, var(--z-border))",
    overflow: "hidden",
    background:
      "radial-gradient(60% 70% at 50% 40%, color-mix(in srgb, var(--z-accent) 26%, transparent), transparent 70%), radial-gradient(120% 90% at 50% 120%, color-mix(in srgb, #ffd766 10%, transparent), transparent 60%), linear-gradient(180deg, #151729, #0b0c16)",
    color: "#f0f1f8",
    // fine lines of the field, as a stage has
    "&::before": {
      content: '""',
      position: "absolute",
      inset: 0,
      pointerEvents: "none",
      backgroundImage:
        "repeating-linear-gradient(115deg, rgb(255 255 255 / 3%) 0 1px, transparent 1px 22px)",
    },
  },
});

const Scroll = styled("div", {
  base: { position: "relative", overflowX: "auto", padding: "20px 16px 24px" },
});

const Board = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns:
      "repeat(var(--rounds), minmax(176px, 1fr)) minmax(232px, 1.2fr) repeat(var(--rounds), minmax(176px, 1fr))",
    alignItems: "stretch",
    minWidth: "fit-content",
    "--gap": "22px",
    columnGap: "var(--gap)",
  },
});

const Column = styled("div", {
  base: { display: "flex", flexDirection: "column", minWidth: 0 },
});

const RoundHead = styled("span", {
  base: {
    display: "block",
    marginBlockEnd: "10px",
    textAlign: "center",
    fontSize: "12px",
    lineHeight: "16px",
    fontWeight: 800,
    textTransform: "uppercase",
    color: "rgb(240 241 248 / 62%)",
    // spaced letters read well in Latin script, not in Arabic
    _ltr: { letterSpacing: "0.08em" },
  },
});

const Pairs = styled("div", {
  base: { display: "flex", flexDirection: "column", flex: 1 },
});

/**
 * Two matches that feed one: a bracket line on the side towards the
 * middle joins them, and one line runs on to the next round
 */
const Pair = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    flex: 1,
    "--line": "color-mix(in srgb, var(--z-accent) 70%, #ffffff)",
    // the upright joining the two
    "&::before": {
      content: '""',
      position: "absolute",
      insetBlock: "25%",
      width: "2px",
      background: "var(--line)",
      opacity: 0.7,
    },
    // on towards the next round
    "&::after": {
      content: '""',
      position: "absolute",
      top: "50%",
      height: "2px",
      width: "calc(var(--gap) / 2)",
      background: "var(--line)",
      opacity: 0.7,
    },
    "&[data-side=left]::before": {
      insetInlineEnd: "calc(var(--gap) / -2)",
    },
    "&[data-side=left]::after": {
      insetInlineEnd: "calc(var(--gap) / -1)",
    },
    "&[data-side=right]::before": {
      insetInlineStart: "calc(var(--gap) / -2)",
    },
    "&[data-side=right]::after": {
      insetInlineStart: "calc(var(--gap) / -1)",
    },
    // a lone match runs straight to the middle
    "&[data-single]::before": { display: "none" },
    "&[data-single]::after": { width: "var(--gap)" },
  },
});

const Slot = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    flex: 1,
    paddingBlock: "6px",
    // from the card to the upright
    "&::after": {
      content: '""',
      position: "absolute",
      top: "50%",
      height: "2px",
      width: "calc(var(--gap) / 2)",
      background: "var(--line)",
      opacity: 0.7,
    },
    "&[data-side=left]::after": {
      insetInlineEnd: "calc(var(--gap) / -2)",
    },
    "&[data-side=right]::after": {
      insetInlineStart: "calc(var(--gap) / -2)",
    },
    "&[data-single]::after": { display: "none" },
  },
});

const Middle = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "10px",
    paddingBlock: "8px",
    "& > svg": { filter: "drop-shadow(0 10px 18px rgb(0 0 0 / 45%))" },
  },
});

const Crowned = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: "2px",
    "& small": {
      fontSize: "12px",
      lineHeight: "16px",
      fontWeight: 800,
      textTransform: "uppercase",
      color: "#ffd766",
      _ltr: { letterSpacing: "0.08em" },
    },
    "& strong": {
      fontSize: "22px",
      lineHeight: "28px",
      fontWeight: 800,
      maxWidth: "240px",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "&[data-waiting] strong": {
      fontSize: "16px",
      lineHeight: "22px",
      color: "rgb(240 241 248 / 70%)",
    },
  },
});

const FinalSlot = styled("div", {
  base: { width: "100%", maxWidth: "260px" },
});

const Card = styled("a", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    width: "100%",
    borderRadius: "10px",
    overflow: "hidden",
    background: "rgb(12 13 24 / 82%)",
    border: "1px solid rgb(255 255 255 / 10%)",
    boxShadow: "0 6px 16px rgb(0 0 0 / 35%)",
    color: "inherit",
    textDecoration: "none",
    backdropFilter: "blur(6px)",
    transition: "transform .12s, border-color .12s",
    _hover: {
      transform: "translateY(-1px)",
      borderColor: "color-mix(in srgb, var(--z-accent) 60%, transparent)",
    },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    "&[data-status=Running]": {
      borderColor:
        "color-mix(in srgb, var(--z-status-danger, #ef4444) 70%, transparent)",
    },
    "&[data-final]": {
      borderColor: "rgb(255 215 102 / 55%)",
      boxShadow:
        "0 0 0 1px rgb(255 215 102 / 20%), 0 10px 26px rgb(0 0 0 / 45%), 0 0 30px rgb(255 215 102 / 18%)",
    },
  },
});

const Live = styled("div", {
  base: {
    position: "absolute",
    insetBlockStart: "4px",
    insetInlineEnd: "36px",
    zIndex: 1,
  },
});

const Row = styled("span", {
  base: {
    display: "grid",
    gridTemplateColumns: "22px 1fr 30px",
    alignItems: "center",
    gap: "8px",
    minHeight: "30px",
    paddingInlineStart: "6px",
    fontSize: "13px",
    lineHeight: "18px",
    fontWeight: 600,
    "& + &": { borderTop: "1px solid rgb(255 255 255 / 7%)" },
    "& > span": {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    // the score, in its own block at the end
    "& > b": {
      alignSelf: "stretch",
      display: "grid",
      placeItems: "center",
      fontSize: "14px",
      fontWeight: 800,
      fontVariantNumeric: "tabular-nums",
      background: "rgb(255 255 255 / 6%)",
    },
    "&[data-won]": {
      background: "color-mix(in srgb, var(--z-accent) 34%, transparent)",
      borderInlineStart: "3px solid var(--z-accent)",
      paddingInlineStart: "3px",
      fontWeight: 800,
      "& > b": { background: "var(--z-accent)", color: "#fff" },
    },
    "&[data-lost]": { color: "rgb(240 241 248 / 55%)" },
    "&[data-empty]": { color: "rgb(240 241 248 / 45%)", fontStyle: "italic" },
    "&[data-mine] > span": {
      textDecoration: "underline",
      textDecorationColor: "#ffd766",
      textDecorationThickness: "2px",
      textUnderlineOffset: "3px",
    },
    "[data-final] &": { minHeight: "38px", fontSize: "15px" },
  },
});

/** An entry's mark: its initial on a steady colour */
const Mark = styled("i", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "22px",
    height: "22px",
    borderRadius: "6px",
    fontStyle: "normal",
    fontSize: "11px",
    fontWeight: 800,
    color: "#fff",
    background:
      "linear-gradient(160deg, hsl(var(--hue) 70% 58%), hsl(var(--hue) 70% 34%))",
    boxShadow: "inset 0 0 0 1px rgb(255 255 255 / 18%)",
    "[data-empty] &": { background: "rgb(255 255 255 / 8%)" },
  },
});
