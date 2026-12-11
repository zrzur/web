import { Show } from "solid-js";

import { css } from "styled-system/css";

/**
 * A team's short tag as plain text (tournament brackets use it), in the
 * muted text colour after the team's name. Not a worn pill: the tag beside
 * people's names is the server tag now (proposal 0025). It reads left to
 * right in every language.
 */
export function TeamShortTag(props: { tag?: string | null }) {
  return (
    <Show when={props.tag}>
      <span class={shortTag} data-team-short-tag={props.tag}>
        <bdi dir="ltr">{props.tag}</bdi>
      </span>
    </Show>
  );
}

const shortTag = css({
  flexShrink: 0,
  marginInlineStart: "var(--team-tag-space, 6px)",
  fontSize: "12px",
  fontWeight: 600,
  letterSpacing: 0,
  color: "var(--z-fg-muted)",
  whiteSpace: "nowrap",
  unicodeBidi: "isolate",
});
