import { type JSX, Show } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";
// gold, the reward colour of the app (--z-premium is the Feather pink)
import { ZRZUR_WINGS } from "@revolt/ui/themes/zrzurTheme";

import type { Match, Tournament } from "./tournamentApi";

/**
 * The champion's last match: its score, champion first, and the other
 * side; none for a league, where the table says it
 */
export function finalOf(
  tournament: Pick<Tournament, "champion" | "format"> | undefined,
  matches: Match[],
  name: (id?: string | null) => string,
) {
  const id = tournament?.champion;
  if (!id || tournament!.format === "RoundRobin") return undefined;
  const last = matches
    .filter(
      (m) =>
        m.status === "Done" &&
        m.result &&
        m.a &&
        m.b &&
        (m.a === id || m.b === id),
    )
    .sort((x, y) => y.round - x.round)[0];
  if (!last?.result) return undefined;
  const mineA = last.a === id;
  const won = mineA ? last.result.score_a : last.result.score_b;
  const lost = mineA ? last.result.score_b : last.result.score_a;
  return {
    score: `${won}–${lost}`,
    won,
    lost,
    opponent: name(mineA ? last.b : last.a),
  };
}

/** Two letters for a name without a picture */
export const initialsOf = (value: string) =>
  value
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toUpperCase();

/**
 * The champion, under the tournament's header, in the app and on the public
 * page alike (owner, 2026-12-08: not above the header, and the gold-lit tile
 * did not belong to the app). The box every page uses, no light of its own:
 * the trophy in a gold tile, "Champion", the picture and the name, the prize
 * and the MVP; on the end side the final as a small scoreboard, drawn like a
 * match of the bracket.
 */
export function ChampionTile(props: {
  name: string;
  avatar?: string;
  final?: { score: string; won?: number; lost?: number; opponent: string };
  prize?: string | null;
  mvp?: JSX.Element;
  "data-testid"?: string;
}) {
  const { t } = useLingui();
  return (
    <Tile
      data-testid={props["data-testid"]}
      style={{ "--gold": ZRZUR_WINGS.solid }}
    >
      <Trophy aria-hidden="true">
        <Icon name="trophy" size={28} />
      </Trophy>
      <Text>
        <small>{t`Champion`}</small>
        <Who>
          <Avatar aria-hidden="true">
            <Show
              when={props.avatar}
              fallback={<span>{initialsOf(props.name)}</span>}
            >
              {(src) => <img src={src()} alt="" />}
            </Show>
          </Avatar>
          <strong>
            <bdi>{props.name}</bdi>
          </strong>
        </Who>
        <Show when={props.prize || props.mvp}>
          <Meta>
            <Show when={props.prize}>
              <Prize>
                <Icon name="medal" size={14} />
                <bdi>{props.prize}</bdi>
              </Prize>
            </Show>
            {props.mvp}
          </Meta>
        </Show>
      </Text>
      <Show when={props.final}>
        {(final) => {
          const [won, lost] =
            final().won !== undefined && final().lost !== undefined
              ? [final().won!, final().lost!]
              : final().score.split("–");
          return (
            <Final data-testid="champion-final">
              <small>
                {t({ message: "Final", context: "tournament round" })}
              </small>
              <ol>
                <li data-won="">
                  <bdi>{props.name}</bdi>
                  <b>{won}</b>
                </li>
                <li>
                  <bdi>{final().opponent}</bdi>
                  <b>{lost}</b>
                </li>
              </ol>
            </Final>
          );
        }}
      </Show>
    </Tile>
  );
}

/** The box of every page (styles.css --z-box-*), nothing added */
const Tile = styled("section", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
    padding: "20px",
    borderRadius: "var(--z-box-radius, 16px)",
    border: "var(--z-box-border, 1px solid var(--z-card-border))",
    background: "var(--z-box-bg, var(--z-card-bg))",
    boxShadow: "var(--z-box-shadow, var(--z-card-lift))",
    _phone: { gap: "12px", padding: "16px", flexWrap: "wrap" },
  },
});

/** The trophy in its gold tile: the one colour, on the meaning */
const Trophy = styled("span", {
  base: {
    flex: "none",
    // centred on the name and prize beside it (owner, 2026-12-08: at the
    // top it did not line up with anything)
    alignSelf: "center",
    display: "grid",
    placeItems: "center",
    width: "56px",
    height: "56px",
    borderRadius: "var(--z-shape-inner, 12px)",
    background: "color-mix(in srgb, var(--gold) 14%, transparent)",
    boxShadow:
      "inset 0 0 0 1px color-mix(in srgb, var(--gold) 22%, transparent)",
    color: "var(--gold)",
    "--z-icon-color": "currentColor",
  },
});

const Text = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "4px",
    "& > small": {
      fontSize: "12px",
      lineHeight: "16px",
      fontWeight: 600,
      color: "var(--z-fg-muted)",
    },
  },
});

/** The picture and the name on one line */
const Who = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    minWidth: 0,
    maxWidth: "100%",
    "& > strong": {
      minWidth: 0,
      fontSize: "20px",
      fontWeight: 700,
      lineHeight: "28px",
      color: "var(--z-fg-primary)",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
});

const Avatar = styled("span", {
  base: {
    flex: "none",
    display: "grid",
    placeItems: "center",
    width: "28px",
    height: "28px",
    borderRadius: "999px",
    overflow: "hidden",
    background: "color-mix(in srgb, var(--z-fg-primary) 10%, transparent)",
    fontSize: "11px",
    fontWeight: 700,
    color: "var(--z-fg-primary)",
    "& img": { width: "100%", height: "100%", objectFit: "cover" },
  },
});

const Meta = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "6px 12px",
    marginTop: "4px",
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
    "& > span": { display: "inline-flex", alignItems: "center", gap: "6px" },
  },
});

/** The prize, as a small tag with a gold medal */
const Prize = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    height: "24px",
    paddingInline: "8px 10px",
    borderRadius: "var(--z-radius-sm, 8px)",
    background: "color-mix(in srgb, var(--z-fg-primary) 7%, transparent)",
    color: "var(--z-fg-primary)",
    fontSize: "12px",
    fontWeight: 600,
    "--z-icon-color": "var(--gold)",
  },
});

/** The final, a match of the bracket in small: two rows, the scores in cells */
const Final = styled("div", {
  base: {
    flex: "none",
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    width: "240px",
    "& > small": {
      fontSize: "12px",
      lineHeight: "16px",
      fontWeight: 600,
      color: "var(--z-fg-muted)",
    },
    "& > ol": {
      listStyle: "none",
      margin: 0,
      padding: 0,
      borderRadius: "var(--z-radius-sm, 8px)",
      border: "1px solid var(--z-border-subtle, var(--z-card-border))",
      overflow: "hidden",
    },
    "& li": {
      display: "flex",
      alignItems: "center",
      height: "34px",
      fontSize: "13px",
      color: "var(--z-fg-secondary)",
    },
    "& li + li": {
      borderTop: "1px solid var(--z-border-subtle, var(--z-card-border))",
    },
    "& li > bdi": {
      flex: 1,
      minWidth: 0,
      paddingInline: "12px",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& li > b": {
      alignSelf: "stretch",
      display: "grid",
      placeItems: "center",
      minWidth: "36px",
      borderInlineStart:
        "1px solid var(--z-border-subtle, var(--z-card-border))",
      background: "color-mix(in srgb, var(--z-fg-primary) 4%, transparent)",
      fontWeight: 700,
      fontVariantNumeric: "tabular-nums",
    },
    "& li[data-won]": { color: "var(--z-fg-primary)", fontWeight: 600 },
    "& li[data-won] > b": {
      color: "var(--z-accent-text, #FF7AA8)",
      background: "color-mix(in srgb, var(--z-accent) 12%, transparent)",
    },
    _phone: { width: "100%" },
  },
});
