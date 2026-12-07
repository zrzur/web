import { Show } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { useNavigate } from "@solidjs/router";
import { css } from "styled-system/css";

import { useClient } from "@revolt/client";
import { cachedTeam, knownTag, shownTeamOf } from "@revolt/client/teamTags";
import { teamsAvailable } from "@revolt/client/teams";

/**
 * The tag of the team a person shows, beside their name (proposal 0008):
 * in the chat, the member list and the profile. The tag reads left to right
 * in every language ("ZRZ" stays "ZRZ" inside Arabic text). It leads to the
 * team's page. Nothing is drawn while the person shows no team, or while the
 * team is still being asked for.
 */
export function TeamTag(props: {
  /** The person */
  userId?: string;
  /** Or the team itself (previews, the team page) */
  team?: {
    _id?: string;
    tag: string;
    name?: string;
    tag_colour?: string | null;
  };
  /** Opens nothing (inside a button, or a preview) */
  inert?: boolean;
  /** Called before leaving for the team's page (closes a card) */
  onNavigate?: () => void;
  /** Keeps a space after it, where the name beside it is not in a row with a gap */
  spaced?: boolean;
}) {
  const { t } = useLingui();
  const client = useClient();
  // previews (Designs, tests) draw it outside the app's router
  let navigate: ((to: string) => void) | undefined;
  try {
    navigate = useNavigate();
  } catch {
    navigate = undefined;
  }

  const team = () => {
    if (props.team) return props.team;
    // no tags beside names while this Zrzur turns Teams off
    if (!props.userId || !teamsAvailable(client())) return undefined;
    const id = shownTeamOf(props.userId);
    if (!id) return undefined;
    // the tag the person carries shows at once; the team (its name and
    // colour) is asked for once and kept
    const tag = knownTag(id);
    return cachedTeam(client(), id) ?? (tag ? { _id: id, tag } : undefined);
  };

  const label = () =>
    team()?.name ? t`Team ${team()!.name}` : t`Team tag ${team()!.tag}`;
  // the captain's Plus colours the tag; the text keeps the theme's contrast
  const colour = () => team()?.tag_colour ?? undefined;

  return (
    <Show when={team()?.tag}>
      <Show
        when={!props.inert && team()?._id}
        fallback={
          <span
            class={tag}
            data-team-tag={team()!.tag}
            data-spaced={props.spaced ? "" : undefined}
            style={colour() ? { "--team-tag": colour() } : undefined}
            aria-label={label()}
            role="img"
          >
            <bdi dir="ltr">{team()!.tag}</bdi>
          </span>
        }
      >
        <a
          class={tag}
          href={`/team/${team()!._id}`}
          data-team-tag={team()!.tag}
          data-spaced={props.spaced ? "" : undefined}
          style={colour() ? { "--team-tag": colour() } : undefined}
          aria-label={label()}
          title={team()!.name}
          onClick={(event) => {
            // the name beside it opens the person's card; this the team
            event.stopPropagation();
            if (!navigate) return;
            event.preventDefault();
            props.onNavigate?.();
            navigate(`/team/${team()!._id}`);
          }}
        >
          <bdi dir="ltr">{team()!.tag}</bdi>
        </a>
      </Show>
    </Show>
  );
}

/** The same small tag as the badges' (BadgeTag), a little quieter */
const tag = css({
  display: "inline-flex",
  alignItems: "center",
  flexShrink: 0,
  height: "16px",
  paddingInline: "4px",
  borderRadius: "4px",
  background: "var(--z-btn-surface-bg)",
  border: "1px solid var(--z-btn-surface-border)",
  color: "var(--team-tag, var(--z-fg-secondary))",
  fontSize: "11px",
  fontWeight: 700,
  lineHeight: 1,
  letterSpacing: "0.04em",
  textDecoration: "none",
  whiteSpace: "nowrap",
  unicodeBidi: "isolate",
  cursor: "pointer",
  _hover: { color: "var(--team-tag, var(--z-fg-primary))" },
  _focusVisible: {
    outline: "2px solid var(--z-focus)",
    outlineOffset: "1px",
  },
  "&:is(span)": { cursor: "default" },
  "&[data-spaced]": { marginInlineEnd: "6px" },
});
