import { Show } from "solid-js";

import {
  type PackBadgeName,
  type ServerTagBadgeName,
  serverTagBadgeOf,
} from "@revolt/client/serverTags";

import { PACK_DRAWINGS } from "./serverTagPacks";
import { BADGE_CUTS, BADGE_PATHS, BADGE_STROKES } from "./TeamBadge";

const isPack = (name: ServerTagBadgeName): name is PackBadgeName =>
  name in PACK_DRAWINGS;

/**
 * A server tag's badge: a base badge (the team badges) or one of the packs.
 * An unknown name draws the shield, as the server falls back.
 */
export function ServerTagBadge(props: {
  name?: string | null;
  size?: number;
  class?: string;
}) {
  const name = () => serverTagBadgeOf(props.name);
  const pack = () => {
    const value = name();
    return isPack(value) ? PACK_DRAWINGS[value] : undefined;
  };
  const path = () => BADGE_PATHS[name() as keyof typeof BADGE_PATHS];
  const cut = () => BADGE_CUTS[name() as keyof typeof BADGE_CUTS];
  const stroke = () => BADGE_STROKES[name() as keyof typeof BADGE_STROKES];

  return (
    <Show
      when={pack()}
      fallback={
        <svg
          class={props.class}
          width={props.size ?? 12}
          height={props.size ?? 12}
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
          data-server-tag-badge={name()}
        >
          <path d={path()} fill-rule="evenodd" />
          {cut() && (
            <path
              d={cut()}
              fill="none"
              stroke="var(--team-badge-cut, rgb(0 0 0 / 35%))"
              stroke-width="1.6"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          )}
          {stroke() && (
            <path
              d={stroke()}
              fill="none"
              stroke="currentColor"
              stroke-width={2}
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          )}
        </svg>
      }
    >
      {(drawing) => (
        // a fixed drawing from serverTagPacks.ts, never user input
        <svg
          class={props.class}
          width={props.size ?? 12}
          height={props.size ?? 12}
          viewBox="0 0 32 32"
          aria-hidden="true"
          data-server-tag-badge={name()}
          innerHTML={drawing()}
        />
      )}
    </Show>
  );
}
