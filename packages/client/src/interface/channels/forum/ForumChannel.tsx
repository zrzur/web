import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  untrack,
} from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import type { Channel, Message } from "@zrzur/sdk/solid";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { validTagEmoji } from "@revolt/app/interface/settings/channel/tagEmoji";
import { ChannelContextMenu } from "@revolt/app/menus/ChannelContextMenu";
import { ContextMenu, ContextMenuButton } from "@revolt/app/menus/ContextMenu";
import { useClient } from "@revolt/client";
import { useDevice } from "@revolt/common";
import { useTime } from "@revolt/i18n";
import { Emoji } from "@revolt/markdown/emoji";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Button, Header } from "@revolt/ui";
import { IconButton } from "@revolt/ui/components/design";
import { Icon } from "@revolt/ui/icons/Icon";

import { startAccess } from "@revolt/app/interface/channels/threadAccess";
import { Tag } from "@revolt/modal/modals/ForumTag";

import { ChannelHeader } from "../ChannelHeader";
import { ChannelPageProps } from "../ChannelPage";
import { SearchField } from "../text/SearchBox";

import { FirstLine, pictureOf, topReaction } from "./FirstLine";
import {
  type PostFilter,
  type PostSort,
  activity,
  forumPosts,
  pagesKnown,
  setPagesKnown,
} from "./posts";
import { forumSeen, isPostUnread, postsOf } from "./unread";
import { newestActivity } from "./unreadRules";

/**
 * A forum: posts (threads with a title and tags) with their first words and
 * picture, pinned ones on top, by last activity or by date. One primary
 * action, New post; search and tags filter the list, older posts come page
 * by page.
 */
export function ForumChannel(props: ChannelPageProps) {
  const { t } = useLingui();
  const client = useClient();
  const state = useState();
  const dayjs = useTime();
  const navigate = useNavigate();
  const { openModal } = useModals();
  const [archived, setArchived] = createSignal(false);
  const [picked, setPicked] = createSignal<string[]>([]);
  const [typed, setTyped] = createSignal("");
  const [title, setTitle] = createSignal("");
  const [sort, setSort] = createSignal<PostSort>("Activity");
  // typing asks once it rests
  createEffect(
    on(typed, (words) => {
      const later = setTimeout(() => setTitle(words.trim()), 250);
      onCleanup(() => clearTimeout(later));
    }),
  );
  // a tag deleted meanwhile filters nothing any more
  const tags = createMemo(() =>
    picked().filter((id) =>
      props.channel.forum?.tags.some((entry) => entry.id === id),
    ),
  );
  const toggleTag = (id: string) =>
    setPicked(
      tags().includes(id) ? tags().filter((t) => t !== id) : [...tags(), id],
    );

  const [load, setLoad] = createSignal<"loading" | "ready" | "failed">(
    "loading",
  );
  const [older, setOlder] = createSignal(false);
  const [floor, setFloor] = createSignal<string>();
  /** The first message of each post, by post */
  const [first, setFirst] = createSignal<ReadonlyMap<string, Message>>(
    new Map(),
  );
  /** Posts whose first message was asked for already (it may be deleted) */
  const asked = new Set<string>();
  let turn = 0;

  const wanted = () => ({
    archived: archived(),
    sort: sort(),
    tags: tags(),
    query: title(),
    limit: 25,
  });
  function keep(page: { posts: Channel[]; firstMessages: Message[] }) {
    for (const post of page.posts) asked.add(post.id);
    setFirst(
      (known) =>
        new Map([
          ...known,
          ...page.firstMessages.map((m) => [m.channelId, m] as const),
        ]),
    );
  }

  async function loadFirst() {
    const mine = ++turn;
    setOlder(false);
    setFloor();
    setLoad("loading");
    try {
      try {
        const page = await props.channel.fetchPosts(wanted());
        setPagesKnown(true);
        if (mine !== turn) return;
        keep(page);
        setFloor(page.next);
      } catch (error) {
        // a server before 27.1: the last hundred, without first messages
        if ((error as { status?: number }).status !== 404) throw error;
        setPagesKnown(false);
        if (mine !== turn) return;
        await props.channel.fetchThreads({ archived: archived(), limit: 100 });
      }
      if (mine === turn) setLoad("ready");
    } catch {
      if (mine === turn) setLoad("failed");
    }
  }

  async function loadOlder() {
    const before = floor();
    if (!before || older() || load() !== "ready") return;
    const mine = turn;
    setOlder(true);
    try {
      const page = await props.channel.fetchPosts({ ...wanted(), before });
      if (mine !== turn) return;
      keep(page);
      setFloor(page.next);
    } catch {
      // the button stays for another try
    } finally {
      if (mine === turn) setOlder(false);
    }
  }

  createEffect(
    on([() => props.channel.id, archived, sort, tags, title], () => {
      void loadFirst();
    }),
  );
  onCleanup(() => turn++);

  const filter = (): PostFilter => ({
    archived: archived(),
    tags: tags(),
    title: typed(),
    sort: sort(),
    floor: floor(),
  });
  const posts = createMemo(() =>
    forumPosts(client().channels.toList(), props.channel.id, filter()),
  );

  // posts that come in while the page is open: their first messages
  createEffect(() => {
    if (load() !== "ready" || !pagesKnown()) return;
    const fresh = posts().filter((post) => !asked.has(post.id));
    if (!fresh.length) return;
    for (const post of fresh) asked.add(post.id);
    const mine = turn;
    const forum = props.channel;
    // the message is sent right after the post is made
    setTimeout(() => {
      if (mine === turn)
        forum
          .fetchPosts(untrack(wanted))
          .then(keep)
          .catch(() => undefined);
    }, 900);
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
      <Page
        onScroll={(e) => {
          const page = e.currentTarget;
          if (page.scrollHeight - page.scrollTop - page.clientHeight < 600)
            void loadOlder();
        }}
      >
        <Toolbar>
          <Show when={startAccess(props.channel) === "allowed"}>
            <Button onPress={newPost}>
              <Icon name="plus" size={16} />
              <Trans>New post</Trans>
            </Button>
          </Show>
          <SearchField
            style={{ height: "36px", "margin-inline-start": 0 }}
            data-testid="forum-search"
          >
            <Icon name="magnifying-glass" size={16} />
            <input
              type="search"
              maxLength={100}
              value={typed()}
              placeholder={t`Search posts`}
              aria-label={t`Search posts`}
              onInput={(e) => setTyped(e.currentTarget.value)}
              onKeyDown={(e) => e.key === "Escape" && setTyped("")}
            />
            <Show when={typed()}>
              <IconButton
                size="xs"
                variant="standard"
                aria-label={t`Clear search`}
                onPress={() => setTyped("")}
              >
                <Icon name="x" size={14} />
              </IconButton>
            </Show>
          </SearchField>
          <div
            use:floating={{
              contextMenu: () => (
                <ContextMenu>
                  <For
                    each={
                      [
                        ["Activity", t`Recent activity`],
                        ["Created", t`Date posted`],
                      ] as const
                    }
                  >
                    {([value, label]) => (
                      <ContextMenuButton
                        role="menuitemradio"
                        aria-checked={sort() === value}
                        actionIcon={
                          sort() === value ? (
                            <Icon name="check" size={16} />
                          ) : undefined
                        }
                        onClick={() => setSort(value)}
                      >
                        {label}
                      </ContextMenuButton>
                    )}
                  </For>
                </ContextMenu>
              ),
              contextMenuHandler: "click",
            }}
          >
            <Button variant="tonal" aria-haspopup="menu">
              {sort() === "Created" ? t`Date posted` : t`Recent activity`}
              <Icon name="caret-down" size={14} />
            </Button>
          </div>
        </Toolbar>
        <Toolbar>
          <Filters role="toolbar" aria-label={t`Filter posts`}>
            <Tag
              type="button"
              aria-pressed={!tags().length}
              onClick={() => setPicked([])}
            >
              <Trans>All</Trans>
            </Tag>
            <For each={props.channel.forum?.tags ?? []}>
              {(entry) => (
                <Tag
                  type="button"
                  aria-pressed={tags().includes(entry.id)}
                  onClick={() => toggleTag(entry.id)}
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
          <Match when={load() === "loading" && !posts().length}>
            <Empty>
              <Trans>Loading…</Trans>
            </Empty>
          </Match>
          <Match when={load() === "failed"}>
            <Empty>
              <Trans>Posts couldn't be loaded.</Trans>
              <Button variant="text" onPress={() => void loadFirst()}>
                <Trans>Try again</Trans>
              </Button>
            </Empty>
          </Match>
          <Match when={!posts().length}>
            <Empty>
              <Icon name="note-pencil" size={32} />
              <Show
                when={!archived() && !tags().length && !typed().trim()}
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
                    use:floating={{
                      contextMenu: () => <ChannelContextMenu channel={post} />,
                    }}
                  >
                    <PostText>
                      <PostTitle>
                        <Show when={post.thread?.pinned}>
                          <PinMark>
                            <Icon name="push-pin" size={14} />
                            <span class={srOnly}>
                              <Trans>Pinned</Trans>
                            </span>
                          </PinMark>
                        </Show>
                        <Show when={post.thread?.locked}>
                          <Icon name="lock-simple" size={14} />
                        </Show>
                        <PostName>{post.name}</PostName>
                      </PostTitle>
                      <FirstLine post={post} message={first().get(post.id)} />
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
                        <Show when={topReaction(first().get(post.id))}>
                          {(top) => (
                            <Chosen>
                              <Emoji emoji={top().emoji} />
                              {top().count}
                            </Chosen>
                          )}
                        </Show>
                        <span>
                          {t`${plural(post.thread?.messageCount ?? 0, {
                            one: "# message",
                            other: "# messages",
                          })}`}
                        </span>
                        <span>· {dayjs(activity(post)).fromNow()}</span>
                      </PostMeta>
                    </PostText>
                    <Show when={pictureOf(first().get(post.id))}>
                      {(src) => <Picture src={src()} alt="" loading="lazy" />}
                    </Show>
                  </Post>
                )}
              </For>
            </List>
            <Show when={floor()}>
              <More>
                <Button
                  variant="text"
                  isDisabled={older()}
                  onPress={() => void loadOlder()}
                >
                  {older() ? t`Loading…` : t`Load more`}
                </Button>
              </More>
            </Show>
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

const More = styled("div", {
  base: { display: "flex", justifyContent: "center" },
});

const PostText = styled("span", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "6px",
  },
});

const PostName = styled("span", {
  base: { minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" },
});

const PinMark = styled("span", {
  base: { display: "inline-flex", color: "var(--z-fg-secondary)" },
});

/** The first picture of the first message */
const Picture = styled("img", {
  base: {
    flexShrink: 0,
    width: "72px",
    height: "72px",
    objectFit: "cover",
    borderRadius: "8px",
  },
});

/** The reaction most people chose */
const Chosen = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    fontVariantNumeric: "tabular-nums",
  },
});

const Post = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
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
