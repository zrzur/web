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
 * the public page alike (layout spec §6): a soft gold tint, the trophy, the
 * champion's picture, name, the final's score, the prize and the MVP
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
      <Mark aria-hidden="true">
        <Icon name="trophy" size={22} />
      </Mark>
      <Avatar aria-hidden="true">
        <Show
          when={props.avatar}
          fallback={<span>{initialsOf(props.name)}</span>}
        >
          {(src) => <img src={src()} alt="" />}
        </Show>
      </Avatar>
      <Text>
        <small>{t`Champion`}</small>
        <strong>
          <bdi>{props.name}</bdi>
        </strong>
        <Meta>
          <Show when={props.final}>
            {(final) => (
              <span data-testid="champion-final">
                <Trans>
                  Final <b>{final().score}</b> against{" "}
                  <bdi>{final().opponent}</bdi>
                </Trans>
              </span>
            )}
          </Show>
          <Show when={props.prize}>
            <span>
              <Icon name="medal" size={14} />
              <bdi>{props.prize}</bdi>
            </span>
          </Show>
          {props.mvp}
        </Meta>
      </Text>
    </Tile>
  );
}

const Tile = styled("section", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
    padding: "16px",
    borderRadius: "10px",
    border: "1px solid color-mix(in srgb, var(--gold) 35%, transparent)",
    background: "color-mix(in srgb, var(--gold) 10%, var(--z-box-solid))",
    _phone: { gap: "12px", padding: "12px" },
  },
});

const Mark = styled("span", {
  base: {
    flex: "none",
    display: "grid",
    placeItems: "center",
    width: "44px",
    height: "44px",
    borderRadius: "10px",
    background: "color-mix(in srgb, var(--gold) 18%, transparent)",
    "--z-icon-color": "var(--gold)",
    _phone: { display: "none" },
  },
});

const Avatar = styled("span", {
  base: {
    flex: "none",
    display: "grid",
    placeItems: "center",
    width: "40px",
    height: "40px",
    borderRadius: "999px",
    overflow: "hidden",
    background: "var(--z-tile-bg, var(--z-bg-raised))",
    boxShadow: "0 0 0 2px color-mix(in srgb, var(--gold) 60%, transparent)",
    fontSize: "14px",
    fontWeight: 700,
    color: "var(--z-fg-primary)",
    "& img": { width: "100%", height: "100%", objectFit: "cover" },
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
      fontWeight: 600,
      color: "var(--z-fg-secondary)",
    },
    "& > strong": {
      fontSize: "18px",
      fontWeight: 700,
      lineHeight: 1.35,
      overflowWrap: "anywhere",
    },
  },
});

const Meta = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "4px 16px",
    marginTop: "4px",
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "var(--gold)",
    "& > span": { display: "inline-flex", alignItems: "center", gap: "6px" },
    "& b": { fontVariantNumeric: "tabular-nums", color: "var(--z-fg-primary)" },
  },
});
