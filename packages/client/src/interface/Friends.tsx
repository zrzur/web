import { AvatarDecoration } from "@revolt/ui/components/features/profiles/AvatarDecoration";
import { nameRoom } from "@revolt/ui/components/features/profiles/nameRoom";
import { nameStyle } from "@revolt/ui/components/features/profiles/userStyle";
import {
  For,
  JSX,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { User } from "@zrzur/sdk/solid";
import { css, cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { UserContextMenu } from "@revolt/app";
import { useClient } from "@revolt/client";
import { isSpamFriendRequest } from "@revolt/client/spamRequests";
import { useDevice } from "@revolt/common";
import { statusLine } from "@revolt/common/lib/statusWrite";
import { TextWithEmoji } from "@revolt/markdown";
import { useModals } from "@revolt/modal";
import { useLocation, useNavigate } from "@revolt/routing";
import {
  Avatar,
  Button,
  EmptyState,
  Header,
  IconButton,
  UserStatus,
  main,
  useSnackbar,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { anyTextMatches, compareNames } from "@revolt/common/lib/arabicFold";
import { SearchField as Search } from "./channels/text/SearchBox";
import { HeaderIcon } from "./common/CommonHeader";
import {
  ListCount as Count,
  ListDivider as Divider,
  ListPhoneFilters as PhoneFilters,
  ListSpacer as Spacer,
  ListTab as Tab,
  ListTabs as Tabs,
  ListTitle as Title,
} from "./common/ListPageHeader";
import {
  isUserId,
  profileLinkId,
  withoutProfileParam,
} from "./friendProfileLink";

type Page = "online" | "all" | "pending" | "blocked";

/**
 * Friends page
 */
export function Friends() {
  const { t } = useLingui();
  const client = useClient();
  const { openModal } = useModals();
  const { layout } = useDevice();
  const [page, setPage] = createSignal<Page>("online");
  const [query, setQuery] = createSignal("");
  const [showSpam, setShowSpam] = createSignal(false);
  const location = useLocation();
  const navigate = useNavigate();
  const snackbar = useSnackbar();

  // `/friends?profile=<id>`, the link of a friend-request notification:
  // open that person's profile, then take the parameter off the address so
  // a reload or the back button does not open it again
  createEffect(
    on(
      () => location.search,
      (search) => {
        const id = profileLinkId(search);
        if (!id) return;
        navigate(
          `${location.pathname}${withoutProfileParam(search)}${location.hash}`,
          { replace: true },
        );
        void openLinkedProfile(id);
      },
    ),
  );

  async function openLinkedProfile(id: string) {
    const user = isUserId(id)
      ? (client()!.users.get(id) ??
        (await client()!
          .users.fetch(id)
          .catch(() => undefined)))
      : undefined;
    if (user) openModal({ type: "user_profile", user });
    else
      snackbar.show({
        message: t`This profile could not be opened. The account may no longer exist.`,
        closeable: true,
      });
  }

  const lists = createMemo(() => {
    const list = client()!.users.toList();
    const byName = (a: User, b: User) =>
      compareNames(a.displayName, b.displayName);

    const friends = list
      .filter((user) => user.relationship === "Friend")
      .sort(byName);

    return {
      friends,
      online: friends.filter((user) => user.online),
      incoming: list
        .filter(
          (user) =>
            user.relationship === "Incoming" && !isSpamFriendRequest(user.id),
        )
        .sort(byName),
      // the Spam folder (proposal 0026): shown on request, never counted
      spam: list
        .filter(
          (user) =>
            user.relationship === "Incoming" && isSpamFriendRequest(user.id),
        )
        .sort(byName),
      outgoing: list
        .filter((user) => user.relationship === "Outgoing")
        .sort(byName),
      blocked: list
        .filter((user) => user.relationship === "Blocked")
        .sort(byName),
    };
  });

  const matches = (users: User[]) => {
    const q = query().trim();
    return q
      ? users.filter((u) => anyTextMatches([u.displayName, u.username], q))
      : users;
  };

  const pendingCount = () => lists().incoming.length;

  const addFriend = () => openModal({ type: "add_friend", client: client() });

  const tabs: { value: Page; label: () => JSX.Element }[] = [
    { value: "online", label: () => <Trans>Online</Trans> },
    { value: "all", label: () => <Trans>All</Trans> },
    { value: "pending", label: () => <Trans>Pending</Trans> },
    { value: "blocked", label: () => <Trans>Blocked</Trans> },
  ];

  // Phones, and tablets too (up to 840 px): beside the conversation list the
  // header has no room for the title, four filters, the search and the
  // button; the filters shrank to nothing and "Add friend" ran past the
  // screen edge. There the filters and the search take their own rows.
  const phone = () => layout() !== "desktop";

  const tabsEl = () => (
    // the four filters keep their words; the search gives way instead
    <Tabs role="tablist" aria-label={t`Friends filter`} class={wholeTabs}>
      <For each={tabs}>
        {(tab) => (
          <Tab
            role="tab"
            type="button"
            aria-selected={page() === tab.value}
            onClick={() => setPage(tab.value)}
          >
            {tab.label()}
            <Show when={tab.value === "pending" && pendingCount()}>
              <Count>{pendingCount() > 99 ? "99+" : pendingCount()}</Count>
            </Show>
          </Tab>
        )}
      </For>
    </Tabs>
  );

  // The header reads its own width: beside the server list and the
  // conversations the page is narrow even on a wide screen. Narrow, the
  // search is a button that opens the field in the header in place of the
  // filters; the filters are never cut (owner, 2026-12-06).
  const [width, setWidth] = createSignal(Infinity);
  let base: HTMLDivElement | undefined;
  onMount(() => {
    if (!base || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(base);
    onCleanup(() => observer.disconnect());
  });
  const narrow = () => width() < 720;
  const [searchOpen, setSearchOpen] = createSignal(false);
  // a search with words in it stays open
  const showField = () => !narrow() || searchOpen() || !!query();
  let searchInput: HTMLInputElement | undefined;
  const openSearch = () => {
    setSearchOpen(true);
    requestAnimationFrame(() => searchInput?.focus());
  };
  const closeSearch = () => {
    setQuery("");
    setSearchOpen(false);
  };

  const searchEl = (header?: boolean) => (
    <Search
      style={
        header && narrow()
          ? { flex: "1 1 auto", width: "auto", "min-width": 0 }
          : { "flex-shrink": 1, "min-width": "120px" }
      }
    >
      <Icon name="magnifying-glass" size={16} />
      <input
        ref={(el) => {
          if (header) searchInput = el;
        }}
        onBlur={() => {
          if (!query()) setSearchOpen(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" && header && narrow()) {
            e.preventDefault();
            closeSearch();
          }
        }}
        type="search"
        placeholder={t`Search`}
        aria-label={t`Search friends`}
        value={query()}
        onInput={(e) => setQuery(e.currentTarget.value)}
      />
      <Show when={query()}>
        <button
          type="button"
          aria-label={t`Clear search`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => (header && narrow() ? closeSearch() : setQuery(""))}
        >
          <Icon name="x" size={14} />
        </button>
      </Show>
    </Search>
  );

  /** Opens and closes the Spam folder of friend requests */
  const spamToggle = () => (
    <SpamToggle
      type="button"
      aria-expanded={showSpam()}
      onClick={() => setShowSpam((value) => !value)}
    >
      <Show
        when={showSpam()}
        fallback={
          <Trans>Show spam requests ({matches(lists().spam).length})</Trans>
        }
      >
        <Trans>Hide spam requests</Trans>
      </Show>
    </SpamToggle>
  );
  return (
    <Base ref={base}>
      <Header placement="primary">
        <HeaderIcon>
          <Icon name="users" size={22} />
        </HeaderIcon>
        <Title>
          <Trans>Friends</Trans>
        </Title>
        <Show when={!phone()} fallback={<Spacer />}>
          <Divider />
          <Show
            when={narrow() && showField()}
            fallback={
              <>
                {tabsEl()}
                <Spacer />
                <Show
                  when={showField()}
                  fallback={
                    <IconButton
                      variant="toolbar"
                      size="sm"
                      aria-label={t`Search friends`}
                      use:floating={{
                        tooltip: { placement: "bottom", content: t`Search` },
                      }}
                      onPress={openSearch}
                    >
                      <Icon name="magnifying-glass" size={18} />
                    </IconButton>
                  }
                >
                  {searchEl(true)}
                </Show>
              </>
            }
          >
            {searchEl(true)}
          </Show>
        </Show>
        <Button size="sm" onPress={addFriend} aria-label={t`Add friend`}>
          <Icon name="user-plus" size={16} />
          <Show when={width() >= 900}>
            <WideOnly>
              <Trans>Add friend</Trans>
            </WideOnly>
          </Show>
        </Button>
      </Header>
      {/* phones: the filters and the search get their own rows under the title */}
      <Show when={phone()}>
        <PhoneFilters>
          {tabsEl()}
          {searchEl()}
        </PhoneFilters>
      </Show>

      <main class={main()}>
        <Scroll>
          <Content>
            <Results>
              <Switch>
                <Match when={page() === "online"}>
                  <Group
                    title={<Trans>Online</Trans>}
                    users={matches(lists().online)}
                    empty={
                      <EmptyState
                        minimalArt
                        art={query() ? "search" : "online"}
                        title={
                          query() ? (
                            <Trans>No one matches that search</Trans>
                          ) : (
                            <Trans>No friends online right now</Trans>
                          )
                        }
                        description={
                          <Show when={!query()}>
                            <Trans>
                              When your friends come online, they show up here.
                            </Trans>
                          </Show>
                        }
                        action={
                          <Show when={!query()}>
                            <Button
                              size="sm"
                              variant="tonal"
                              onPress={addFriend}
                            >
                              <Trans>Add a friend</Trans>
                            </Button>
                          </Show>
                        }
                      />
                    }
                  />
                </Match>
                <Match when={page() === "all"}>
                  <Group
                    title={<Trans>All friends</Trans>}
                    users={matches(lists().friends)}
                    empty={
                      <EmptyState
                        minimalArt
                        art={query() ? "search" : "friends"}
                        title={
                          query() ? (
                            <Trans>No one matches that search</Trans>
                          ) : (
                            <Trans>Your friends list is empty</Trans>
                          )
                        }
                        description={
                          <Show when={!query()}>
                            <Trans>
                              Add people by their username to chat, call and
                              play together.
                            </Trans>
                          </Show>
                        }
                        action={
                          <Show when={!query()}>
                            <Button
                              size="sm"
                              variant="tonal"
                              onPress={addFriend}
                            >
                              <Trans>Add friend</Trans>
                            </Button>
                          </Show>
                        }
                      />
                    }
                  />
                </Match>
                <Match when={page() === "pending"}>
                  <Show
                    when={
                      matches(lists().incoming).length ||
                      matches(lists().outgoing).length ||
                      (showSpam() && matches(lists().spam).length)
                    }
                    fallback={
                      <EmptyState
                        minimalArt
                        art="pending"
                        title={<Trans>No pending requests</Trans>}
                        description={
                          <Trans>
                            Friend requests you send or receive wait here.
                          </Trans>
                        }
                        action={
                          // only spam waits: its folder opens from here
                          <Show when={matches(lists().spam).length}>
                            {spamToggle()}
                          </Show>
                        }
                      />
                    }
                  >
                    <Show when={matches(lists().incoming).length}>
                      <Group
                        title={<Trans>Incoming</Trans>}
                        users={matches(lists().incoming)}
                        kind="incoming"
                      />
                    </Show>
                    <Show when={matches(lists().outgoing).length}>
                      <Group
                        title={<Trans>Outgoing</Trans>}
                        users={matches(lists().outgoing)}
                        kind="outgoing"
                      />
                    </Show>
                    <Show when={matches(lists().spam).length}>
                      {spamToggle()}
                      <Show when={showSpam()}>
                        <Group
                          title={<Trans>Spam requests</Trans>}
                          users={matches(lists().spam)}
                          kind="incoming"
                        />
                      </Show>
                    </Show>
                  </Show>
                </Match>
                <Match when={page() === "blocked"}>
                  <Group
                    title={<Trans>Blocked</Trans>}
                    users={matches(lists().blocked)}
                    kind="blocked"
                    empty={
                      <EmptyState
                        minimalArt
                        art="blocked"
                        title={<Trans>You haven't blocked anyone</Trans>}
                        description={
                          <Trans>
                            Blocked people can't message you or send requests.
                          </Trans>
                        }
                      />
                    }
                  />
                </Match>
              </Switch>
            </Results>
          </Content>
        </Scroll>
      </main>
    </Base>
  );
}

/**
 * Heading + rows for one group of people
 */
function Group(props: {
  title: JSX.Element;
  users: User[];
  kind?: "friend" | "incoming" | "outgoing" | "blocked";
  empty?: JSX.Element;
}) {
  return (
    <Show when={props.users.length || !props.empty} fallback={props.empty}>
      <GroupHeading>
        {props.title} — {props.users.length}
      </GroupHeading>
      <Rows role="list">
        <For each={props.users}>
          {(user) => <Person user={user} kind={props.kind ?? "friend"} />}
        </For>
      </Rows>
    </Show>
  );
}

/**
 * One person row with contextual actions
 */
function Person(props: {
  user: User;
  kind: "friend" | "incoming" | "outgoing" | "blocked";
}) {
  const { t } = useLingui();
  const { openModal } = useModals();
  const navigate = useNavigate();

  const statusText = () =>
    props.kind === "incoming"
      ? t`Incoming friend request`
      : props.kind === "outgoing"
        ? t`Outgoing friend request`
        : props.kind === "blocked"
          ? t`Blocked`
          : statusLine(props.user.statusEmoji, props.user.status?.text) ||
            (props.user.online
              ? props.user.presence === "Busy"
                ? t`Do not disturb`
                : props.user.presence === "Idle"
                  ? t`Idle`
                  : props.user.presence === "Focus"
                    ? t`Focus`
                    : t`Online`
              : t`Offline`);

  async function message() {
    const channel = await props.user.openDM();
    navigate(`/channel/${channel.id}`);
  }

  return (
    <div
      class={row()}
      role="listitem"
      tabIndex={0}
      onClick={() => openModal({ type: "user_profile", user: props.user })}
      onKeyDown={(e) => {
        if (e.key === "Enter")
          openModal({ type: "user_profile", user: props.user });
      }}
      use:floating={{
        contextMenu: () => <UserContextMenu user={props.user} />,
      }}
    >
      <AvatarDecoration
        decoration={props.user?.style?.decoration}
        file={props.user?.style?.decoration_file}
        size={36}
      >
        <Avatar
          size={36}
          src={props.user.animatedAvatarURL}
          fallback={props.user.displayName}
          holepunch={props.kind === "friend" ? "bottom-right" : "none"}
          overlay={
            <Show when={props.kind === "friend"}>
              <UserStatus.Graphic status={props.user.presence} />
            </Show>
          }
        />
      </AvatarDecoration>
      <Names>
        <strong class={nameRoom} data-name-room="">
          <b style={nameStyle(props.user.style)}>{props.user.displayName}</b>
          <span>{props.user.username}</span>
        </strong>
        <small data-testid="friend-status">
          <TextWithEmoji content={statusText()} />
        </small>
      </Names>
      <Actions onClick={(e) => e.stopPropagation()}>
        <Switch>
          <Match when={props.kind === "friend"}>
            <IconButton
              variant="toolbar"
              size="xs"
              aria-label={t`Message`}
              use:floating={{
                tooltip: { placement: "top", content: t`Message` },
              }}
              onPress={message}
            >
              <Icon name="chat-circle" size={18} />
            </IconButton>
          </Match>
          <Match when={props.kind === "incoming"}>
            <IconButton
              variant="toolbar"
              size="xs"
              aria-label={t`Accept`}
              use:floating={{
                tooltip: { placement: "top", content: t`Accept` },
              }}
              onPress={() => props.user.addFriend()}
            >
              <span data-tone="accept">
                <Icon name="check" size={18} />
              </span>
            </IconButton>
            <IconButton
              variant="toolbar"
              size="xs"
              aria-label={t`Ignore`}
              use:floating={{
                tooltip: { placement: "top", content: t`Ignore` },
              }}
              onPress={() => props.user.removeFriend()}
            >
              <span data-tone="decline">
                <Icon name="x" size={18} />
              </span>
            </IconButton>
          </Match>
          <Match when={props.kind === "outgoing"}>
            <IconButton
              variant="toolbar"
              size="xs"
              aria-label={t`Cancel request`}
              use:floating={{
                tooltip: { placement: "top", content: t`Cancel request` },
              }}
              onPress={() => props.user.removeFriend()}
            >
              <span data-tone="decline">
                <Icon name="x" size={18} />
              </span>
            </IconButton>
          </Match>
          <Match when={props.kind === "blocked"}>
            <Button
              size="xs"
              variant="tonal"
              onPress={() => props.user.unblockUser()}
            >
              <Trans>Unblock</Trans>
            </Button>
          </Match>
        </Switch>
        <IconButton
          variant="toolbar"
          size="xs"
          aria-label={t`More`}
          use:floating={{
            tooltip: { placement: "top", content: t`More` },
            contextMenu: () => <UserContextMenu user={props.user} />,
            contextMenuHandler: "click",
          }}
        >
          <Icon name="dots-three-vertical" size={18} />
        </IconButton>
      </Actions>
    </div>
  );
}

/** the four filters keep their words; the search gives way instead */
const wholeTabs = css({ flexShrink: 0 });

const Base = styled("div", {
  base: {
    width: "100%",
    minWidth: 0,
    minHeight: 0,
    flexGrow: 1,
    display: "flex",
    flexDirection: "column",
  },
});

/** the button keeps its icon on a phone; the words return on wider screens */
const WideOnly = styled("span", {
  // beside a narrow window's filters and the search the words cut the
  // filters off; the icon (and its label) stay
  base: { "@media (max-width: 599px)": { display: "none" } },
});

const Scroll = styled("div", {
  base: {
    flexGrow: 1,
    minHeight: 0,
    overflowY: "auto",
  },
});

const Content = styled("div", {
  base: {
    width: "100%",
    minHeight: "100%",
    boxSizing: "border-box",
    padding: "16px 24px 32px",
    display: "flex",
    flexDirection: "column",
    // phones: the list starts and ends on the same edges as the search
    // field above it (it sat 20 px further in on each side). The page's
    // own frame already gives 12 px, so 4 more make the 16 of the field.
    _phone: { padding: "12px 4px 24px" },
  },
});

const Results = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    minHeight: 0,
    "& > [data-empty-state]": {
      marginBlock: "auto",
      flexShrink: 0,
      width: "100%",
    },
  },
});

const GroupHeading = styled("div", {
  base: {
    width: "100%",
    maxWidth: "860px",
    alignSelf: "center",
    marginTop: "4px",
    padding: "0 4px 8px",
    fontSize: "12px",
    fontWeight: 650,
    color: "var(--z-fg-muted)",
  },
});

/** A group of people: one card, rows split by hairlines (like settings) */
const Rows = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    marginBottom: "20px",
    width: "100%",
    maxWidth: "860px",
    alignSelf: "center",
    overflow: "hidden",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    boxShadow: "var(--z-box-shadow)",
    // phones: a filled group with no frame, the look of the settings list
    // (design pack, 2026-11-17)
    _phone: {
      border: "none",
      boxShadow: "none",
      background:
        "var(--z-sheet-group, color-mix(in srgb, var(--z-fg-primary) 5%, transparent))",
    },
  },
});

const row = cva({
  base: {
    position: "relative",
    display: "flex",
    alignItems: "center",
    gap: "12px",
    height: "62px",
    paddingInline: "14px",
    cursor: "pointer",
    transition: "background-color 0.12s ease",

    // hairline between rows, starting after the avatar
    "& + &::before": {
      content: "''",
      position: "absolute",
      top: 0,
      insetInlineStart: "62px",
      insetInlineEnd: "14px",
      height: "1px",
      background: "var(--z-border-subtle)",
    },

    "&:hover, &:focus-visible": {
      outline: "none",
      background: "var(--z-card-bg-hover)",
    },
    "&:active": { background: "var(--z-nav-selected)" },
    "&:focus-visible": { boxShadow: "inset 0 0 0 2px var(--z-focus)" },
    // reveal the @username on hover/focus
    "&:hover strong span, &:focus-visible strong span": { opacity: 1 },
    // touch has no hover: two friends with one display name stay apart
    "@media (hover: none)": { "& strong span": { opacity: 1 } },
  },
});

const Names = styled("div", {
  base: {
    flexGrow: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",

    "& strong": {
      display: "flex",
      alignItems: "baseline",
      gap: "6px",
      fontSize: "16px",
      fontWeight: 600,
      color: "var(--z-fg-primary)",
      overflow: "hidden",
      whiteSpace: "nowrap",
      textOverflow: "ellipsis",
    },
    "& strong span": {
      fontSize: "14px",
      fontWeight: 400,
      color: "var(--z-fg-muted)",
      opacity: 0,
      transition: "opacity 0.12s ease",
    },
    "& small": {
      fontSize: "14px",
      color: "var(--z-fg-muted)",
      overflow: "hidden",
      whiteSpace: "nowrap",
      textOverflow: "ellipsis",
    },
  },
});

const Actions = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    // row actions: surface buttons that light up on hover
    "& button": {
      width: "34px !important",
      height: "34px !important",
      borderRadius: "10px !important",
      background: "var(--z-btn-surface-bg) !important",
      border: "1px solid var(--z-btn-surface-border) !important",
      boxShadow: "var(--z-btn-surface-lift)",
      "--z-icon-color": "var(--z-icon-neutral)",
    },
    "& button:hover": {
      background: "var(--z-btn-surface-hover) !important",
      "--z-icon-color": "var(--z-accent)",
    },
    // accept and decline say what they do before the click
    "& [data-tone]": { display: "contents" },
    "& button:hover [data-tone=accept]": {
      "--z-icon-color": "var(--z-status-success)",
    },
    "& button:hover [data-tone=decline]": {
      "--z-icon-color": "var(--z-danger)",
    },
    "& button:active": { boxShadow: "var(--z-btn-pressed)" },
    // phones: bare icons, no ring round them (design pack, 2026-11-17);
    // the button keeps its 44 px target
    _phone: {
      gap: 0,
      "& button": {
        width: "44px !important",
        height: "44px !important",
        background: "none !important",
        border: "none !important",
        boxShadow: "none !important",
      },
      "& button:active": {
        background:
          "color-mix(in srgb, var(--z-fg-primary) 10%, transparent) !important",
      },
    },
  },
});

/** Opens the Spam folder of friend requests */
const SpamToggle = styled("button", {
  base: {
    alignSelf: "flex-start",
    marginBlock: "8px",
    minHeight: "32px",
    paddingInline: "12px",
    border: "none",
    borderRadius: "var(--z-shape-button, 10px)",
    background: "transparent",
    color: "var(--z-fg-secondary)",
    cursor: "pointer",
    font: "inherit",
    fontSize: "13px",
    transition: "background-color 0.12s ease, color 0.12s ease",
    _hover: { background: "var(--z-nav-hover)", color: "var(--z-fg-primary)" },
    _phone: { minHeight: "44px" },
    _focusVisible: {
      outline: "2px solid var(--md-sys-color-primary)",
      outlineOffset: "2px",
    },
  },
});
