import { type JSX, Show } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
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
  const score = mineA
    ? `${last.result.score_a}–${last.result.score_b}`
    : `${last.result.score_b}–${last.result.score_a}`;
  return { score, opponent: name(mineA ? last.b : last.a) };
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
 * The champion's tile, first on a finished tournament, in the app and on
 * the public page alike: a box like every other, lit with a little gold
 * from its corner (owner, 2026-12-08: the gold-filled box looked wrong);
 * the champion's picture ringed in gold with the trophy on it, the name,
 * the prize and the MVP, and the final's score on the end side.
 */
export function ChampionTile(props: {
  name: string;
  avatar?: string;
  final?: { score: string; opponent: string };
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
      <Avatar aria-hidden="true">
        <Show
          when={props.avatar}
          fallback={<span>{initialsOf(props.name)}</span>}
        >
          {(src) => <img src={src()} alt="" />}
        </Show>
        <Badge>
          <Icon name="trophy" size={13} />
        </Badge>
      </Avatar>
      <Text>
        <small>{t`Champion`}</small>
        <strong>
          <bdi>{props.name}</bdi>
        </strong>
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
        {(final) => (
          <Final data-testid="champion-final">
            <Trans>
              Final <b>{final().score}</b> against{" "}
              <bdi>{final().opponent}</bdi>
            </Trans>
          </Final>
        )}
      </Show>
    </Tile>
  );
}

const Tile = styled("section", {
  base: {
    position: "relative",
    overflow: "hidden",
    display: "flex",
    alignItems: "center",
    gap: "16px",
    padding: "20px",
    borderRadius: "var(--z-shape-card, 16px)",
    border: "var(--z-box-border, 1px solid var(--z-card-border))",
    background: "var(--z-box-bg, var(--z-card-bg))",
    boxShadow: "var(--z-card-lift)",
    isolation: "isolate",
    // the gold light from the start corner and along the top edge
    _before: {
      content: '""',
      position: "absolute",
      inset: 0,
      zIndex: -1,
      pointerEvents: "none",
      background:
        "radial-gradient(90% 160% at 0% 0%, color-mix(in srgb, var(--gold) 13%, transparent), transparent 60%)",
    },
    _rtl: {
      _before: {
        background:
          "radial-gradient(90% 160% at 100% 0%, color-mix(in srgb, var(--gold) 13%, transparent), transparent 60%)",
      },
      _after: {
        background:
          "linear-gradient(270deg, color-mix(in srgb, var(--gold) 55%, transparent), transparent 70%)",
      },
    },
    _after: {
      content: '""',
      position: "absolute",
      insetInline: 0,
      top: 0,
      height: "1px",
      pointerEvents: "none",
      background:
        "linear-gradient(90deg, color-mix(in srgb, var(--gold) 55%, transparent), transparent 70%)",
    },
    _phone: { gap: "12px", padding: "16px", flexWrap: "wrap" },
  },
});

const Avatar = styled("span", {
  base: {
    position: "relative",
    flex: "none",
    display: "grid",
    placeItems: "center",
    width: "56px",
    height: "56px",
    borderRadius: "999px",
    background: "var(--z-tile-bg, var(--z-bg-raised))",
    boxShadow:
      "0 0 0 2px var(--z-box-solid), 0 0 0 4px color-mix(in srgb, var(--gold) 75%, transparent)",
    fontSize: "18px",
    fontWeight: 700,
    color: "var(--z-fg-primary)",
    "& img": {
      width: "100%",
      height: "100%",
      objectFit: "cover",
      borderRadius: "inherit",
    },
  },
});

/** The trophy on the picture's lower end corner */
const Badge = styled("span", {
  base: {
    position: "absolute",
    insetInlineEnd: "-4px",
    bottom: "-4px",
    display: "grid",
    placeItems: "center",
    width: "22px",
    height: "22px",
    borderRadius: "999px",
    background: "var(--gold)",
    boxShadow: "0 0 0 3px var(--z-box-solid)",
    color: "#1A1408",
    "--z-icon-color": "currentColor",
  },
});

const Text = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    "& > small": {
      fontSize: "12px",
      lineHeight: "16px",
      fontWeight: 700,
      color: "var(--gold)",
    },
    "& > strong": {
      fontSize: "20px",
      fontWeight: 750,
      lineHeight: "28px",
      overflowWrap: "anywhere",
    },
  },
});

const Meta = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "6px 12px",
    marginTop: "6px",
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
  },
});

/** The prize, as a small gold tag */
const Prize = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    height: "24px",
    paddingInline: "8px 10px",
    borderRadius: "var(--z-radius-sm, 8px)",
    background: "color-mix(in srgb, var(--gold) 12%, transparent)",
    color: "var(--z-fg-primary)",
    fontSize: "12px",
    fontWeight: 600,
    "--z-icon-color": "var(--gold)",
  },
});

/** The final: one sentence, the score in full colour */
const Final = styled("p", {
  base: {
    flex: "none",
    margin: 0,
    maxWidth: "260px",
    paddingInlineStart: "16px",
    borderInlineStart: "1px solid var(--z-border-subtle, var(--z-card-border))",
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
    "& b": {
      fontSize: "15px",
      fontWeight: 700,
      fontVariantNumeric: "tabular-nums",
      color: "var(--z-fg-primary)",
    },
    "& bdi": { color: "var(--z-fg-primary)", fontWeight: 600 },
    _phone: {
      flexBasis: "100%",
      maxWidth: "none",
      paddingInlineStart: 0,
      paddingTop: "12px",
      borderInlineStart: "none",
      borderTop: "1px solid var(--z-border-subtle, var(--z-card-border))",
    },
  },
});
