import { Match, Switch } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

import type { Participant, Tournament } from "./tournamentApi";

/**
 * Where you stand in a tournament, as an ink stamp pressed onto the game's
 * picture (the same family as an event's "You are going"): tilted, double
 * ringed, pressed in once when it appears. Nothing shows for someone who
 * is not in it.
 */
export function EntryStamp(props: {
  tournament: Tournament;
  entry?: Participant;
}) {
  const { t } = useLingui();
  const champion = () =>
    !!props.entry &&
    props.tournament.status === "Finished" &&
    props.tournament.champion === props.entry._id;

  return (
    <Switch>
      <Match when={champion()}>
        <Ink
          data-tone="gold"
          data-testid="tournament-stamp"
          data-kind="champion"
        >
          <Icon name="crown" size={16} />
          {t`Champion`}
        </Ink>
      </Match>
      <Match when={props.entry?.status === "CheckedIn"}>
        <Ink
          data-tone="good"
          data-testid="tournament-stamp"
          data-kind="checked-in"
        >
          <Icon name="flag" size={15} />
          {t({ message: "Checked in", context: "tournament entry" })}
        </Ink>
      </Match>
      <Match when={props.entry?.status === "Registered"}>
        <Ink
          data-tone="accent"
          data-testid="tournament-stamp"
          data-kind="registered"
        >
          <Icon name="ticket" size={15} />
          {t`You're in`}
        </Ink>
      </Match>
      <Match when={props.entry?.status === "Pending"}>
        <Ink
          data-tone="wait"
          data-testid="tournament-stamp"
          data-kind="pending"
        >
          {t({ message: "Waiting for approval", context: "tournament entry" })}
        </Ink>
      </Match>
      <Match when={props.entry?.status === "Waitlisted"}>
        <Ink
          data-tone="wait"
          data-testid="tournament-stamp"
          data-kind="waitlisted"
        >
          {t`On the waiting list`}
        </Ink>
      </Match>
      <Match when={props.entry?.status === "Eliminated"}>
        <Ink data-testid="tournament-stamp" data-kind="eliminated">
          {t({ message: "Eliminated", context: "tournament entry" })}
        </Ink>
      </Match>
    </Switch>
  );
}

/** A rubber stamp: a double ring of ink on the box colour, tilted */
const Ink = styled("span", {
  base: {
    position: "absolute",
    insetBlockEnd: "-14px",
    insetInlineEnd: "-26px",
    zIndex: 1,
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    minHeight: "30px",
    paddingInline: "10px 12px",
    borderRadius: "8px",
    border: "2px solid currentColor",
    background: "var(--z-box-solid)",
    // the inner ring of the stamp
    boxShadow:
      "inset 0 0 0 2px var(--z-box-solid), inset 0 0 0 3px color-mix(in srgb, currentColor 55%, transparent), 0 6px 14px rgb(0 0 0 / 0.3)",
    fontSize: "13px",
    lineHeight: "18px",
    fontWeight: 800,
    whiteSpace: "nowrap",
    color: "var(--z-fg-secondary)",
    "--stamp-turn": "-8deg",
    transform: "rotate(var(--stamp-turn)) scale(var(--stamp-size, 1))",
    "--z-icon-color": "currentColor",
    animation: "zStamp 420ms cubic-bezier(.2,1.4,.4,1) both",
    "&[data-tone=accent]": { color: "var(--z-accent-text, var(--z-accent))" },
    "&[data-tone=good]": { color: "var(--z-status-success)" },
    "&[data-tone=wait]": { color: "var(--z-status-warning)" },
    "&[data-tone=gold]": {
      color: "#f5c542",
      "--stamp-turn": "-10deg",
      "--stamp-size": "1.08",
      boxShadow:
        "inset 0 0 0 2px var(--z-box-solid), inset 0 0 0 3px color-mix(in srgb, #f5c542 60%, transparent), 0 0 18px rgb(245 197 66 / 0.35), 0 6px 14px rgb(0 0 0 / 0.3)",
    },
    "@media (prefers-reduced-motion: reduce)": { animation: "none" },
  },
});
