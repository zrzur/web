import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createResource,
  createSignal,
  on,
  untrack,
} from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { validTagEmoji } from "@revolt/app/interface/settings/channel/tagEmoji";
import { useClient } from "@revolt/client";
import { useDevice } from "@revolt/common";
import { useTime } from "@revolt/i18n";
import { Emoji } from "@revolt/markdown/emoji";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Button, Header } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { startAccess } from "@revolt/app/interface/channels/threadAccess";
import { Tag } from "@revolt/modal/modals/ForumTag";

import { ChannelHeader } from "../ChannelHeader";
import { ChannelPageProps } from "../ChannelPage";

import { activity, forumPosts } from "./posts";
import { forumSeen, isPostUnread, postsOf } from "./unread";
import { newestActivity } from "./unreadRules";

/**
 * A forum: posts (threads with a title and tags), the most recently active
 * first. One primary action, New post; tags filter the list.
 */
export function ForumChannel(props: ChannelPageProps) {
  const { t } = useLingui();
  const client = useClient();
  const state = useState();
  const dayjs = useTime();
  const navigate = useNavigate();
  const { openModal } = useModals();
  const [archived, setArchived] = createSignal(false);
  const [tag, setTag] = createSignal<string>();

  const [loaded, { refetch }] = createResource(
    () => [props.channel.id, archived()] as const,
    ([, archived]) => props.channel.fetchThreads({ archived, limit: 100 }),
  );

  const posts = () =>
    forumPosts(client().channels.toList(), props.channel.id, {
      archived: archived(),
      tag: tag(),
    });

  // What was new when the forum opened stays marked during this visit;
  // the forum's own read mark then moves to its newest post, so a post
  // never opened is new only until the list has been seen
  const isMuted = (post: Channel) => state.notifications.isMuted(post);
  // Taken once the unread state has loaded: on a reload the page opens
  // before it, and a mark read too early made every post look new
  const seenBefore = createMemo(
    on(
      () => [props.channel.id, client().channelUnreads.loaded] as const,
      ([, loaded]) =>
        loaded
          ? { mark: untrack(() => forumSeen(client(), props.channel)) }
          : undefined,
    ),
  );
  const postIsNew = (post: Channel) => {
    const seen = seenBefore();
    return !!seen && isPostUnread(client(), post, isMuted, seen.mark);
  };
  const postMentions = (post: Channel) =>
    client().channelUnreads.get(post.id)?.messageMentionIds.size ?? 0;

  createEffect(() => {
    if (!client().channelUnreads.loaded) return;
    const newest = newestActivity(postsOf(client(), props.channel));
    const mark = untrack(() => forumSeen(client(), props.channel));
    if (newest && (!mark || mark.localeCompare(newest) < 0))
      // at once: a reload right after must find the mark on the server
      props.channel.ack(newest, true).catch(() => undefined);
  });

  const tagName = (id: string) =>
    props.channel.forum?.tags.find((entry) => entry.id === id);

  const newPost = () =>
    openModal({ type: "create_thread", channel: props.channel });
  const { layout } = useDevice();

  return (
    <>
      <Header placement="primary" compact={layout() === "tablet"}>
        <ChannelHeader channel={props.channel} />
      </Header>
      <Page>
        <Toolbar>
          <Show when={startAccess(props.channel) === "allowed"}>
            <Button onPress={newPost}>
              <Icon name="plus" size={16} />
              <Trans>New post</Trans>
            </Button>
          </Show>
          <Filters role="toolbar" aria-label={t`Filter posts`}>
            <Tag type="button" aria-pressed={!tag()} onClick={() => setTag()}>
              <Trans>All</Trans>
            </Tag>
            <For each={props.channel.forum?.tags ?? []}>
              {(entry) => (
                <Tag
                  type="button"
                  aria-pressed={tag() === entry.id}
                  onClick={() =>
                    setTag(tag() === entry.id ? undefined : entry.id)
                  }
                >
                  <Show when={validTagEmoji(entry.emoji)}>
                    {(emoji) => <Emoji emoji={emoji()} />}
                  </Show>
                  {entry.name}
                </Tag>
              )}
            </For>
            <Tag
              type="button"
              aria-pressed={archived()}
              onClick={() => setArchived(!archived())}
            >
              <Icon name="archive" size={14} />
              <Trans>Archived</Trans>
            </Tag>
          </Filters>
        </Toolbar>

        <Switch>
          <Match when={startAccess(props.channel) === "switched-off"}>
            <Reason role="note">
              <Trans>
                Forums are off in this server. You can still read the posts.
              </Trans>
            </Reason>
          </Match>
          <Match when={startAccess(props.channel) === "no-permission"}>
            <Reason role="note">
              <Trans>You can't start posts in this forum.</Trans>
            </Reason>
          </Match>
        </Switch>

        <Switch>
          <Match when={loaded.loading && !posts().length}>
            <Empty>
              <Trans>Loading…</Trans>
            </Empty>
          </Match>
          <Match when={loaded.error}>
            <Empty>
              <Trans>Posts couldn't be loaded.</Trans>
              <Button variant="text" onPress={() => void refetch()}>
                <Trans>Try again</Trans>
              </Button>
            </Empty>
          </Match>
          <Match when={!posts().length}>
            <Empty>
              <Icon name="note-pencil" size={32} />
              <Show
                when={!archived() && !tag()}
                fallback={<Trans>Nothing matches this filter.</Trans>}
              >
                <Show
                  when={startAccess(props.channel) === "allowed"}
                  fallback={<Trans>No posts yet.</Trans>}
                >
                  <Trans>No posts yet. Start the first one.</Trans>
                </Show>
              </Show>
            </Empty>
          </Match>
          <Match when={posts().length}>
            <List>
              <For each={posts()}>
                {(post) => (
                  <Post
                    type="button"
                    data-unread={postIsNew(post) ? "" : undefined}
                    data-mentions={postMentions(post) || undefined}
                    onClick={() =>
                      navigate(`/server/${post.serverId}/channel/${post.id}`)
                    }
                  >
                    <PostTitle>
                      <Show when={post.thread?.locked}>
                        <Icon name="lock-simple" size={14} />
                      </Show>
                      {post.name}
                    </PostTitle>
                    <PostMeta>
                      <Show when={postIsNew(post)}>
                        <NewLabel data-testid="forum-post-new">
                          <Trans context="forum post">New</Trans>
                        </NewLabel>
                      </Show>
                      <Show when={seenBefore() && postMentions(post)}>
                        {(count) => (
                          <MentionCount>
                            <span aria-hidden="true">@{count()}</span>
                            <span class={srOnly}>
                              {t`${plural(count(), {
                                one: "# mention",
                                other: "# mentions",
                              })}`}
                            </span>
                          </MentionCount>
                        )}
                      </Show>
                      <For each={post.thread?.tags ?? []}>
                        {(id) => (
                          <Show when={tagName(id)}>
                            {(entry) => (
                              <TagLabel>
                                <Show when={validTagEmoji(entry().emoji)}>
                                  {(emoji) => (
                                    <>
                                      <Emoji emoji={emoji()} />{" "}
                                    </>
                                  )}
                                </Show>
                                {entry().name}
                              </TagLabel>
                            )}
                          </Show>
                        )}
                      </For>
                      <span>
                        {t`${plural(post.thread?.messageCount ?? 0, {
                          one: "# message",
                          other: "# messages",
                        })}`}
                      </span>
                      <span>· {dayjs(activity(post)).fromNow()}</span>
                    </PostMeta>
                  </Post>
                )}
              </For>
            </List>
          </Match>
        </Switch>
      </Page>
    </>
  );
}

const Page = styled("div", {
  base: {
    flexGrow: 1,
    minHeight: 0,
    overflowY: "auto",
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    padding: "16px",
    background: "var(--z-bg-chat, var(--z-bg-app))",
  },
});

/** Why the forum offers no New post */
const Reason = styled("p", {
  base: {
    margin: 0,
    padding: "12px 16px",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    color: "var(--z-fg-secondary)",
    fontSize: "14px",
    border: "var(--z-box-border)",
  },
});

const Toolbar = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "12px",
  },
});

const Filters = styled("div", {
  base: { display: "flex", flexWrap: "wrap", gap: "8px" },
});

const Empty = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    padding: "48px 16px",
    textAlign: "center",
    color: "var(--z-fg-secondary)",
  },
});

const List = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "8px" },
});

const Post = styled("button", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "6px",
    padding: "12px 16px",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    color: "var(--z-fg-primary)",
    textAlign: "start",
    cursor: "pointer",
    _hover: { background: "var(--z-card-bg-hover)" },
    _focusVisible: {
      outline: "2px solid var(--z-accent)",
      outlineOffset: "2px",
    },
  },
});

const PostTitle = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    fontWeight: 600,
    fontSize: "16px",
    maxWidth: "100%",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

const PostMeta = styled("span", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "8px",
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
  },
});

const TagLabel = styled("span", {
  base: {
    padding: "2px 8px",
    borderRadius: "var(--z-radius-pill)",
    background: "var(--z-accent-muted)",
    color: "var(--z-fg-primary)",
  },
});

/** A post with something the reader has not seen */
const NewLabel = styled("span", {
  base: {
    padding: "4px 8px",
    borderRadius: "var(--z-radius-pill)",
    background: "var(--z-unread, var(--z-fg-primary))",
    color: "var(--z-bg-app)",
    fontWeight: 600,
    fontSize: "12px",
    lineHeight: "16px",
  },
});

/** Unread mentions of the reader in a post */
const MentionCount = styled("span", {
  base: {
    position: "relative",
    padding: "4px 8px",
    borderRadius: "var(--z-radius-pill)",
    background: "var(--z-mention-badge)",
    color: "var(--z-on-mention-badge)",
    fontWeight: 600,
    fontSize: "12px",
    lineHeight: "16px",
    fontVariantNumeric: "tabular-nums",
    // "@2" reads the same way in Arabic
    direction: "ltr",
    unicodeBidi: "isolate",
  },
});

/** Read by screen readers, not shown */
const srOnly = css({
  position: "absolute",
  width: "1px",
  height: "1px",
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
});
