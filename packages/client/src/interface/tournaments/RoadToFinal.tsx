import {
  type JSX,
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
} from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

import { EntryPicture } from "./EntryPicture";
import { GameArt } from "./GameArt";
import { type Road, roadOf, roundName } from "./bracketLayout";
import { useTournamentLabels } from "./labels";
import { LiveBadge } from "./parts";
import type { Match, Participant, Tournament } from "./tournamentApi";

/** Narrowest a match card gets before the board is drawn smaller */
const CARD_MIN = 156;
/** Narrowest the middle (the final) gets */
const MIDDLE_MIN = 190;
/** Space between rounds */
const GAP = 18;
/** Smallest the board is drawn; past this it scrolls */
const MIN_ZOOM = 0.55;
/** The medallion's size */
const MEDAL = 92;

/**
 * The road to the final: a knockout drawn from both sides towards the
 * middle, where the final stands under the game's medallion and, once it is
 * played, the champion's own picture and name. Who played whom, who won and
 * by how much, round by round, each side with its own avatar or team crest.
 * Each card opens its match. The first side holds the top half of the draw;
 * in Arabic the page mirrors, as reading does. The whole road fits the
 * screen: it is drawn smaller rather than cut off.
 */
export function RoadToFinal(props: {
  tournament: Tournament;
  matches: Match[];
  /** The entries, for their pictures */
  entries?: Participant[];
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
  const entryOf = (id?: string | null) =>
    id ? props.entries?.find((entry) => entry._id === id) : undefined;
  const picture = (id: string | null | undefined, size: number) => (
    <EntryPicture
      entry={entryOf(id)}
      teamSize={props.tournament.team_size}
      size={size}
    />
  );

  // the whole road on the screen: the columns give way first, then the
  // board is drawn smaller (never below 55 %); only past that it scrolls
  let scroller!: HTMLDivElement;
  const [fit, setFit] = createSignal<{ zoom: number; width?: number }>({
    zoom: 1,
  });
  const measure = () => {
    const rounds = road()?.left.length ?? 0;
    if (!scroller || !rounds) return;
    const style = getComputedStyle(scroller);
    const room =
      scroller.clientWidth -
      parseFloat(style.paddingInlineStart) -
      parseFloat(style.paddingInlineEnd);
    const least = rounds * 2 * CARD_MIN + MIDDLE_MIN + rounds * 2 * GAP;
    if (room >= least) return setFit({ zoom: 1 });
    const zoom = Math.max(MIN_ZOOM, room / least);
    setFit({ zoom, width: zoom > MIN_ZOOM ? room / zoom : least });
  };
  onMount(() => {
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    onCleanup(() => observer.disconnect());
  });
  createEffect(on(() => road()?.left.length, measure));

  return (
    <Show when={road()}>
      {(value) => (
        <Stage data-testid="road-to-final">
          <Scroll ref={scroller}>
            <Board
              style={{
                "--rounds": String(value().left.length),
                zoom: fit().zoom === 1 ? undefined : String(fit().zoom),
                width: fit().width ? `${fit().width}px` : undefined,
              }}
            >
              <Half
                road={value()}
                side="left"
                columns={columns()}
                card={(match) => (
                  <Duel
                    match={match}
                    name={props.name}
                    picture={picture}
                    mine={props.mine}
                    href={props.hrefOf?.(match)}
                    onOpen={props.onOpen}
                  />
                )}
                heading={(column) => labels.round(roundName(column, columns()))}
              />
              <Middle>
                <Medallion data-crowned={champion() ? "" : undefined}>
                  <Show
                    when={champion()}
                    fallback={
                      <GameArt
                        tournament={props.tournament}
                        size={MEDAL - 12}
                        radius="50%"
                      />
                    }
                  >
                    {(id) => picture(id(), MEDAL - 12)}
                  </Show>
                  <Badge aria-hidden="true">
                    <Icon name="trophy" size={14} />
                  </Badge>
                </Medallion>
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
                    picture={picture}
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
                    picture={picture}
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
  picture: (id: string | null | undefined, size: number) => JSX.Element;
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
            <Pic aria-hidden="true">
              <Show
                when={side(slot).id}
                fallback={<i data-final={props.final ? "" : undefined} />}
              >
                {(id) => props.picture(id(), props.final ? 26 : 22)}
              </Show>
            </Pic>
            {/* its own direction, so a long name loses its end, not its start */}
            <span dir="auto">{side(slot).name}</span>
            <b>{side(slot).score ?? "–"}</b>
          </Row>
        )}
      </For>
    </Card>
  );
}

/**
 * The whole stage, in the app's own colours (light and dark): the box's
 * ground, lit softly from the middle where the final stands, under the fine
 * dot grid the game banners use
 */
const Stage = styled("section", {
  base: {
    position: "relative",
    // in the page's column it keeps its own height
    flexShrink: 0,
    borderRadius: "var(--z-box-radius, 16px)",
    border: "1px solid var(--z-box-border, var(--z-border-subtle))",
    overflow: "hidden",
    color: "var(--z-fg-primary)",
    background:
      "radial-gradient(46% 70% at 50% 42%, color-mix(in srgb, var(--z-accent) 16%, transparent), transparent 72%), var(--z-box-bg, var(--z-bg-raised))",
    "&::before": {
      content: '""',
      position: "absolute",
      inset: 0,
      pointerEvents: "none",
      backgroundImage:
        "radial-gradient(color-mix(in srgb, var(--z-fg-primary) 9%, transparent) 1px, transparent 1.4px)",
      backgroundSize: "14px 14px",
      // the dots fade out towards the edges
      maskImage:
        "radial-gradient(60% 80% at 50% 45%, #000 20%, transparent 85%)",
    },
  },
});

const Scroll = styled("div", {
  base: { position: "relative", overflowX: "auto", padding: "20px 12px 24px" },
});

const Board = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: `repeat(var(--rounds), minmax(${CARD_MIN}px, 1fr)) minmax(${MIDDLE_MIN}px, 1.15fr) repeat(var(--rounds), minmax(${CARD_MIN}px, 1fr))`,
    alignItems: "stretch",
    "--gap": `${GAP}px`,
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
    color: "var(--z-fg-muted)",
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
    "--line":
      "color-mix(in srgb, var(--z-accent) 55%, var(--z-border-strong, #888))",
    // the upright joining the two
    "&::before": {
      content: '""',
      position: "absolute",
      insetBlock: "25%",
      width: "2px",
      borderRadius: "2px",
      background: "var(--line)",
    },
    // on towards the next round
    "&::after": {
      content: '""',
      position: "absolute",
      top: "50%",
      height: "2px",
      width: "calc(var(--gap) / 2)",
      background: "var(--line)",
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
    minWidth: 0,
  },
});

/**
 * The middle's medallion: the game's art in a ring of the accent, or, once
 * the final is played, the champion's own picture in a gold one
 */
const Medallion = styled("div", {
  base: {
    position: "relative",
    display: "grid",
    placeItems: "center",
    width: `${MEDAL}px`,
    height: `${MEDAL}px`,
    borderRadius: "50%",
    "--ring": "var(--z-accent)",
    background:
      "conic-gradient(from 210deg, var(--ring), color-mix(in srgb, var(--ring) 45%, #ffffff), var(--ring), color-mix(in srgb, var(--ring) 60%, #000000), var(--ring))",
    boxShadow:
      "0 0 0 6px color-mix(in srgb, var(--ring) 14%, transparent), 0 14px 34px color-mix(in srgb, var(--ring) 32%, transparent)",
    // the art sits on the box's ground, inside the ring
    "& > :first-child": {
      borderRadius: "50%",
      overflow: "hidden",
      boxShadow: "0 0 0 3px var(--z-box-bg, var(--z-bg-raised))",
    },
    "&[data-crowned]": { "--ring": "var(--z-gold, #f5b83d)" },
  },
});

/** The cup on the medallion's rim */
const Badge = styled("span", {
  base: {
    position: "absolute",
    insetBlockEnd: "-6px",
    insetInlineEnd: "-2px",
    display: "grid",
    placeItems: "center",
    width: "28px",
    height: "28px",
    borderRadius: "50%",
    color: "#3a2400",
    background:
      "linear-gradient(160deg, color-mix(in srgb, var(--z-gold, #f5b83d) 60%, #ffffff), var(--z-gold, #f5b83d))",
    boxShadow: "0 0 0 3px var(--z-box-bg, var(--z-bg-raised))",
  },
});

const Crowned = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: "2px",
    maxWidth: "100%",
    "& small": {
      fontSize: "12px",
      lineHeight: "16px",
      fontWeight: 800,
      textTransform: "uppercase",
      color: "var(--z-gold, #f5b83d)",
      _ltr: { letterSpacing: "0.08em" },
    },
    "& strong": {
      fontSize: "22px",
      lineHeight: "28px",
      fontWeight: 800,
      maxWidth: "100%",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "&[data-waiting] strong": {
      fontSize: "16px",
      lineHeight: "22px",
      color: "var(--z-fg-secondary)",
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
    minWidth: 0,
    borderRadius: "10px",
    overflow: "hidden",
    background: "var(--z-card-bg, var(--z-bg-raised))",
    border: "1px solid var(--z-card-border, var(--z-border-subtle))",
    boxShadow: "var(--z-card-lift, 0 4px 12px rgb(0 0 0 / 18%))",
    color: "inherit",
    textDecoration: "none",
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
        "color-mix(in srgb, var(--z-danger, #ef4444) 70%, transparent)",
    },
    "&[data-final]": {
      borderColor:
        "color-mix(in srgb, var(--z-gold, #f5b83d) 60%, transparent)",
      boxShadow:
        "0 0 0 1px color-mix(in srgb, var(--z-gold, #f5b83d) 22%, transparent), 0 10px 26px color-mix(in srgb, var(--z-gold, #f5b83d) 16%, transparent)",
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
    gridTemplateColumns: "auto minmax(0, 1fr) 28px",
    alignItems: "center",
    gap: "8px",
    minHeight: "32px",
    paddingInlineStart: "6px",
    fontSize: "13px",
    lineHeight: "18px",
    fontWeight: 600,
    "& + &": { borderTop: "1px solid var(--z-border-subtle)" },
    "& > span": {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
      // a Latin name on an Arabic page still sits by its picture
      _rtl: { textAlign: "right" },
    },
    // the score, in its own block at the end
    "& > b": {
      alignSelf: "stretch",
      display: "grid",
      placeItems: "center",
      fontSize: "14px",
      fontWeight: 800,
      fontVariantNumeric: "tabular-nums",
      background: "color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
    },
    "&[data-won]": {
      background: "color-mix(in srgb, var(--z-accent) 18%, transparent)",
      boxShadow: "inset 3px 0 0 var(--z-accent)",
      fontWeight: 800,
      "& > b": { background: "var(--z-accent)", color: "#fff" },
    },
    "&[data-won]:dir(rtl)": { boxShadow: "inset -3px 0 0 var(--z-accent)" },
    "&[data-lost]": { color: "var(--z-fg-muted)" },
    "&[data-empty]": { color: "var(--z-fg-muted)" },
    "&[data-mine] > span": {
      textDecoration: "underline",
      textDecorationColor: "var(--z-gold, #f5b83d)",
      textDecorationThickness: "2px",
      textUnderlineOffset: "3px",
    },
    "[data-final] &": { minHeight: "40px", fontSize: "14px" },
  },
});

/** An entry's picture; an empty seat shows a dashed ring */
const Pic = styled("span", {
  base: {
    display: "grid",
    placeItems: "center",
    "& > i": {
      width: "22px",
      height: "22px",
      borderRadius: "50%",
      border: "1.5px dashed var(--z-border-strong, var(--z-border-subtle))",
      "&[data-final]": { width: "26px", height: "26px" },
    },
  },
});
