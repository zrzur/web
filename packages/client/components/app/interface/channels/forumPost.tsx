import { For, Show } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { validTagEmoji } from "@revolt/app/interface/settings/channel/tagEmoji";
import { Emoji } from "@revolt/markdown/emoji";

/** Whether this channel is a post of a forum */
export const isForumPost = (channel?: Channel) =>
  !!channel?.thread && !!channel.parent?.isForum;

/** The mark beside the name of who started a post */
export function AuthorLabel() {
  return (
    <Author data-post-author>
      <Trans context="forum post">Author</Trans>
    </Author>
  );
}

/** The tags a post of a forum carries */
export function PostTags(props: { post: Channel }) {
  const tags = () =>
    (props.post.thread?.tags ?? []).flatMap(
      (id) => props.post.parent?.forum?.tags.find((t) => t.id === id) ?? [],
    );
  return (
    <For each={tags()}>
      {(tag) => (
        <TagLabel>
          <Show when={validTagEmoji(tag.emoji)}>
            {(emoji) => <Emoji emoji={emoji()} />}
          </Show>
          {tag.name}
        </TagLabel>
      )}
    </For>
  );
}

const Author = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    flexShrink: 0,
    height: "16px",
    paddingInline: "5px",
    borderRadius: "4px",
    background: "var(--z-accent-muted)",
    color: "var(--z-fg-primary)",
    fontSize: "11px",
    lineHeight: "11px",
    fontWeight: 700,
  },
});

const TagLabel = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    padding: "2px 8px",
    borderRadius: "var(--z-radius-pill)",
    border: "var(--z-box-border)",
    background: "var(--z-card-bg-hover)",
    color: "var(--z-fg-secondary)",
    "--emoji-size": "14px",
  },
});
