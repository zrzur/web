import { Show } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { css } from "styled-system/css";

import {
  type WornServerTag,
  isTagColour,
  serverTagOf,
} from "@revolt/client/serverTags";
import { lazy } from "@revolt/common/lib/lazyPart";

import { ServerTagBadge } from "./ServerTagBadge";

// the card loads the first time a tag is pressed
const ServerTagCard = lazy(() =>
  import("./ServerTagCard").then((m) => ({ default: m.ServerTagCard })),
);

/** What a pill draws: the tag, its badge and colour, and whose it is */
export type ServerTagLook = Pick<WornServerTag, "tag" | "badge" | "colour"> & {
  /** The server the tag belongs to (the card opens it) */
  server?: string;
};

/**
 * The server tag a person wears, after their name (proposal 0025, like
 * Discord's Server Tags): a small badge in the tag's colour and up to four
 * characters, in chat, member lists, profiles and mentions. The tag reads
 * left to right in every language ("ZRZ" stays "ZRZ" inside Arabic text).
 * Pressing it opens the server's card. Nothing is drawn while the person
 * wears no tag.
 */
export function ServerTag(props: {
  /** The person */
  userId?: string;
  /** Or the look itself (previews, settings) */
  look?: ServerTagLook | null;
  /** Opens nothing (inside a button, or a preview) */
  inert?: boolean;
  /** Called before leaving for the server (closes a card) */
  onNavigate?: () => void;
  /** Keeps a space before it, where the name beside it is not in a row with a gap */
  spaced?: boolean;
}) {
  const { t } = useLingui();

  const look = (): ServerTagLook | undefined => {
    if (props.look !== undefined) return props.look ?? undefined;
    if (!props.userId) return undefined;
    return serverTagOf(props.userId) ?? undefined;
  };

  const label = () => t`Server tag ${look()!.tag}`;
  const colour = () =>
    isTagColour(look()?.colour) ? { "--team-tag": look()!.colour } : undefined;

  const inner = () => (
    <>
      <ServerTagBadge name={look()!.badge} size={13} />
      <bdi dir="ltr">{look()!.tag}</bdi>
    </>
  );

  return (
    <Show when={look()?.tag}>
      <Show
        when={!props.inert && look()?.server}
        fallback={
          <span
            class={pill}
            data-server-tag={look()!.tag}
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
          data-server-tag={look()!.tag}
          data-spaced={props.spaced ? "" : undefined}
          data-coloured={colour() ? "" : undefined}
          style={colour()}
          aria-label={label()}
          aria-haspopup="dialog"
          use:floating={{
            contextMenu: () => (
              <ServerTagCard
                serverId={look()!.server!}
                onNavigate={props.onNavigate}
              />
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
 * The pill, as the team tag drew it (owner, 2026-12-07): a calm neutral
 * pill one step lighter than what it sits on, the badge in the tag's colour
 * and the tag in the text colour. No letter spacing, so an Arabic tag keeps
 * its joined letters.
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
