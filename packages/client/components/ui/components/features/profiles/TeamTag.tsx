import { Show } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { css } from "styled-system/css";

import { useClient } from "@revolt/client";
import {
  cachedTeam,
  knownTag,
  shownTeamOf,
  wornTagOf,
} from "@revolt/client/teamTags";
import {
  type Team,
  isHexColour,
  teamFileUrl,
  teamLimits,
  teamsAvailable,
} from "@revolt/client/teams";
import { lazy } from "@revolt/common/lib/lazyPart";

import { TeamAvatar } from "./TeamAvatar";
import { TeamBadge } from "./TeamBadge";

// the card loads the first time a tag is pressed
const TeamTagCard = lazy(() =>
  import("./TeamTagCard").then((m) => ({ default: m.TeamTagCard })),
);

/** What a pill draws */
type Look = {
  id?: string;
  tag: string;
  name?: string;
  badge?: string | null;
  colour?: string | null;
  /** The team itself, once known: its logo or crest is the pill's picture */
  team?: Team;
};

/**
 * The tag of the team a person wears, after their name (proposal 0008,
 * like Discord's server tags): a small badge icon and the 2–4 letter tag in
 * the team's colour, in chat, member lists, profiles and mentions. The tag
 * reads left to right in every language ("ZRZ" stays "ZRZ" inside Arabic
 * text). Pressing it opens a small card of the team. Nothing is drawn while
 * the person wears no tag, or the team is below the tag's level.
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
    tag_badge?: string | null;
  };
  /** Opens nothing (inside a button, or a preview) */
  inert?: boolean;
  /** Called before leaving for the team's page (closes a card) */
  onNavigate?: () => void;
  /** Keeps a space before it, where the name beside it is not in a row with a gap */
  spaced?: boolean;
  /** Draw no badge icon (the tag only) */
  plain?: boolean;
}) {
  const { t } = useLingui();
  const client = useClient();

  const look = (): Look | undefined => {
    if (props.team)
      return {
        id: props.team._id,
        tag: props.team.tag,
        name: props.team.name,
        badge: props.team.tag_badge,
        colour: props.team.tag_colour,
      };
    // no tags beside names while this Zrzur turns Teams off
    if (!props.userId || !teamsAvailable(client())) return undefined;
    // the server's word: the tag as it shows it, or none
    const worn = wornTagOf(props.userId);
    if (worn === null) return undefined;
    // the team the person wears (or, from an older server, shows)
    const id = worn ? worn.team : shownTeamOf(props.userId);
    if (!id) return undefined;
    // the team itself, once loaded (one request per team, shared by every
    // name): what it chose now, its tag, colour, logo or crest. The copy on
    // the person only fills the first moment; it can be older than the
    // team (a tag changed since), so it never wins over the team.
    const team = cachedTeam(client(), id);
    if (team === null) return undefined;
    if (team) {
      const limits = teamLimits(team);
      if (!limits.tag) return undefined;
      return {
        id,
        tag: team.tag,
        name: team.name,
        badge: limits.badge ? team.tag_badge : undefined,
        colour: limits.tag_colour ? team.tag_colour : undefined,
        team,
      };
    }
    if (worn)
      return {
        id: worn.team,
        tag: worn.tag,
        badge: worn.badge,
        colour: worn.colour,
      };
    const tag = knownTag(id);
    return tag ? { id, tag } : undefined;
  };

  // the team's own picture: its logo, else its ready-made crest
  const media = () => client()?.configuration?.features.autumn.url;
  const logoUrl = () => {
    const team = look()?.team;
    return team?.logo ? teamFileUrl(media(), team.logo, "icons") : undefined;
  };
  const picture = () => {
    const team = look()?.team;
    return team && (logoUrl() || team.crest) ? team : undefined;
  };

  const label = () =>
    look()!.name ? t`Team ${look()!.name}` : t`Team tag ${look()!.tag}`;
  const colour = () =>
    isHexColour(look()?.colour) ? { "--team-tag": look()!.colour! } : undefined;

  const inner = () => (
    <>
      <Show when={!props.plain}>
        <Show
          when={picture()}
          fallback={<TeamBadge name={look()!.badge} size={13} />}
        >
          {(team) => (
            <span class={picturePlace} data-team-picture="">
              <TeamAvatar team={team()} url={logoUrl()} size={14} />
            </span>
          )}
        </Show>
      </Show>
      <bdi dir="ltr">{look()!.tag}</bdi>
    </>
  );

  return (
    <Show when={look()?.tag}>
      <Show
        when={!props.inert && look()?.id}
        fallback={
          <span
            class={pill}
            data-team-tag={look()!.tag}
            data-spaced={props.spaced ? "" : undefined}
            data-coloured={colour() ? "" : undefined}
            style={colour()}
            aria-label={label()}
            role="img"
          >
            {inner()}
          </span>
        }
      >
        <button
          type="button"
          class={pill}
          data-team-tag={look()!.tag}
          data-spaced={props.spaced ? "" : undefined}
          data-coloured={colour() ? "" : undefined}
          style={colour()}
          aria-label={label()}
          aria-haspopup="dialog"
          use:floating={{
            contextMenu: () => (
              <TeamTagCard teamId={look()!.id!} onNavigate={props.onNavigate} />
            ),
            contextMenuHandler: "click",
            contextMenuPlacement: "bottom-start",
          }}
        >
          {inner()}
        </button>
      </Show>
    </Show>
  );
}

/**
 * The pill: a calm neutral pill, one step lighter than what it sits on,
 * the badge in the team colour and the tag in the text colour (owner,
 * 2026-12-07: the tinted, bordered pill read cramped next to names). No
 * letter spacing, so an Arabic tag keeps its joined letters.
 */
const pill = css({
  display: "inline-flex",
  alignItems: "center",
  gap: "4px",
  flexShrink: 0,
  height: "20px",
  // always apart from the name before it, on either side in RTL; a row that
  // already spaces its items with a gap sets --team-tag-space to 0
  margin: 0,
  marginInlineStart: "var(--team-tag-space, 6px)",
  paddingInline: "6px 7px",
  borderRadius: "6px",
  border: "none",
  verticalAlign: "middle",
  font: "inherit",
  fontSize: "12px",
  fontWeight: 600,
  lineHeight: 1,
  // centred on the letters: Arabic tags sat low in the pill
  textBoxTrim: "trim-both",
  textBoxEdge: "cap alphabetic",
  letterSpacing: 0,
  fontVariantNumeric: "tabular-nums",
  textDecoration: "none",
  whiteSpace: "nowrap",
  // the pill follows the text around it, so margin-inline-start is the
  // side of the name in RTL too; the tag itself is <bdi dir="ltr">
  unicodeBidi: "isolate",
  color: "var(--z-fg-primary)",
  background: "color-mix(in srgb, var(--z-fg-primary) 8%, transparent)",
  cursor: "pointer",
  transition: "background var(--z-motion-fast, 120ms) ease",
  "& svg": { flexShrink: 0, color: "var(--z-fg-secondary)" },
  "&[data-coloured] svg": { color: "var(--team-tag)" },
  _hover: {
    background: "color-mix(in srgb, var(--z-fg-primary) 13%, transparent)",
  },
  _focusVisible: {
    outline: "2px solid var(--z-focus)",
    outlineOffset: "1px",
  },
  "&:is(span)": {
    cursor: "default",
    _hover: {
      background: "color-mix(in srgb, var(--z-fg-primary) 8%, transparent)",
    },
  },
});

/** The team's logo or crest in the pill: the size of the badge it replaces */
const picturePlace = css({
  display: "inline-flex",
  flexShrink: 0,
  width: "14px",
  height: "14px",
  // the crest draws its own colours; the pill's svg colour rule is not for it
  "& svg": { color: "inherit" },
});
