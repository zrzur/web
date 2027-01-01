/**
 * What a part of the tall arrangement shows, apart from the widgets: a place
 * of its own, the channels, the members, the call's picture and chat, the
 * mentions, and the channels in one line.
 */
import {
  type JSX,
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
  untrack,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import {
  MemoryRouter,
  createMemoryHistory,
  useLocation,
  useNavigate,
} from "@solidjs/router";
import type { Channel } from "@zrzur/sdk/solid";
import { css, cx } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { ChannelContextMenu } from "@revolt/app";
import { conversationName } from "@revolt/app/interface/channels/conversationName";
import { SideViewContext } from "@revolt/app/interface/desktop/tabs/TabsContext";
import {
  listAside,
  toggleListAside,
} from "@revolt/app/interface/screenLayoutActive";
import { useClient } from "@revolt/client";
import { NarrowLayout } from "@revolt/common";
import { lazy } from "@revolt/common/lib/lazyPart";
import { channelListed } from "@revolt/keybinds/quickSwitch";
import { useSmartParams } from "@revolt/routing";
import { useVoice } from "@revolt/rtc";
import { useState } from "@revolt/state";
import { tabbablePath } from "@revolt/state/stores/tabPlace";
import { Avatar } from "@revolt/ui";
import { VoiceChannelCallCardMount } from "@revolt/ui/components/features/voice/callCard/VoiceCallCard";
import { canJoinVoice } from "@revolt/ui/components/features/voice/rooms/roomAccess";
import { PageBoundary } from "@revolt/ui/components/utils/PageBoundary";
import { type IconName, Icon } from "@revolt/ui/icons/Icon";

import { ChannelList } from "../Sidebar";
import { sideRoutes } from "../SplitSide";
import { MemberSidebar } from "../channels/text/MemberSidebar";

import { PlacePicture, usePlaceFace } from "./PlaceFace";
import { Cut, Empty, News, iconButton, linkButton } from "./looks";

const MentionsPanel = lazy(() =>
  import("../navigation/MentionsPanel").then((module) => ({
    default: module.MentionsPanel,
  })),
);
const VoiceRoomChat = lazy(() =>
  import("../channels/voice/VoiceRoomChat").then((module) => ({
    default: module.VoiceRoomChat,
  })),
);

/** The icon of a channel of a server */
export const channelIcon = (channel: {
  isVoice?: boolean;
  isForum?: boolean;
}): IconName =>
  channel.isVoice ? "speaker-high" : channel.isForum ? "chats-circle" : "hash";

/** A place of its own: its own router, its links stay inside it */
export function PlacePane(props: {
  path: string;
  onMoved: (path: string) => void;
}) {
  const history = createMemoryHistory();
  history.set({
    value: untrack(() => props.path),
    replace: true,
    scroll: false,
  });
  const [listOpen, setListOpen] = createSignal(false);
  let box!: HTMLDivElement;
  return (
    <PaneBox ref={box} data-place-part>
      <SideViewContext.Provider
        value={{ listOpen, toggleList: () => setListOpen((open) => !open) }}
      >
        <NarrowLayout when={() => true}>
          <MemoryRouter
            history={history}
            explicitLinks
            root={(root) => (
              <PlaceShell
                path={() => props.path}
                onMoved={props.onMoved}
                box={() => box}
                listOpen={listOpen}
              >
                {root.children}
              </PlaceShell>
            )}
          >
            {sideRoutes()}
          </MemoryRouter>
        </NarrowLayout>
      </SideViewContext.Provider>
    </PaneBox>
  );
}

function PlaceShell(props: {
  path: () => string;
  onMoved: (path: string) => void;
  box: () => HTMLDivElement;
  listOpen: () => boolean;
  children?: JSX.Element;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const params = useSmartParams();

  // a new place chosen for this part: go there
  createEffect(
    on(props.path, (path) => {
      if (path !== untrack(() => location.pathname)) navigate(path);
    }),
  );
  // moved inside the part: it remembers where it is
  createEffect(
    on(
      () => location.pathname,
      (path) => {
        if (path !== untrack(props.path)) props.onMoved(path);
      },
      { defer: true },
    ),
  );
  // a link in this part opens in this part
  onMount(() => {
    const box = props.box();
    const onClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      const link = (event.target as Element | null)?.closest?.("a[href]");
      if (!link || link.getAttribute("target")) return;
      const path = tabbablePath(
        link.getAttribute("href")!,
        window.location.origin,
      );
      if (!path) return;
      event.preventDefault();
      navigate(path);
    };
    box.addEventListener("click", onClick, true);
    onCleanup(() => box.removeEventListener("click", onClick, true));
  });

  return (
    <Row>
      <Show when={props.listOpen()}>
        <SideList>
          <ChannelList server={params().serverId} />
        </SideList>
      </Show>
      <Page>
        <PageBoundary resetKey={() => location.pathname}>
          {props.children}
        </PageBoundary>
      </Page>
    </Row>
  );
}

/** The channel list of the server you are in, in columns */
export function ChannelsPane() {
  const params = useSmartParams();
  return (
    <ListColumns data-channels-part>
      <ChannelList server={params().serverId} />
    </ListColumns>
  );
}

/** Who is in the channel you are in */
export function MembersPane() {
  const client = useClient();
  const params = useSmartParams();
  const channel = () => {
    const id = params().channelId;
    const found = id
      ? (client().channels.get(id) as Channel | undefined)
      : undefined;
    return found && (found.type === "TextChannel" || found.type === "Group")
      ? found
      : undefined;
  };
  let scroller!: HTMLDivElement;
  return (
    <Show
      when={channel()}
      keyed
      fallback={
        <Empty>
          <Trans>Open a channel to see who is in it.</Trans>
        </Empty>
      }
    >
      {(channel) => (
        <div
          ref={scroller}
          class={membersClass}
          use:scrollable={{ direction: "y", showOnHover: true }}
        >
          <MemberSidebar channel={channel} scrollTargetElement={scroller} />
        </div>
      )}
    </Show>
  );
}

/** Choose the place a part shows: any channel of any server, a conversation, Friends */
export function PlacePicker(props: {
  /** places other parts show already */
  taken: string[];
  onPick: (path: string) => void;
  onCancel: () => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const state = useState();
  const [query, setQuery] = createSignal("");
  const fold = (text: string) => text.toLocaleLowerCase().normalize("NFKD");
  const matches = (text: string) =>
    !query() || fold(text).includes(fold(query()));

  const servers = createMemo(() =>
    state.ordering
      .orderedServers(client())
      .map((server) => ({
        server,
        channels: server.orderedChannels
          .flatMap((category) => category.channels)
          .filter((channel) => channelListed(channel))
          .filter(
            (channel) => matches(channel.name ?? "") || matches(server.name),
          ),
      }))
      .filter((entry) => entry.channels.length > 0),
  );
  const conversations = createMemo(() =>
    (client().channels.toList() as Channel[])
      .filter(
        (channel) =>
          (channel.type === "DirectMessage" || channel.type === "Group") &&
          channelListed(channel),
      )
      .map((channel) => ({ channel, name: conversationName(channel) ?? "" }))
      .filter((entry) => matches(entry.name))
      .slice(0, 20),
  );

  let field!: HTMLInputElement;
  onMount(() => field.focus());

  return (
    <Picker
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // (Escape would also end the arranging)
        event.stopPropagation();
        props.onCancel();
      }}
    >
      <PickerTop>
        <Icon name="magnifying-glass" size={16} />
        <input
          ref={field}
          class={searchField}
          placeholder={t`Find a channel, a server or a conversation`}
          aria-label={t`Find a channel, a server or a conversation`}
          value={query()}
          onInput={(event) => setQuery(event.currentTarget.value)}
        />
        <button
          type="button"
          class={linkButton}
          onClick={() => props.onCancel()}
        >
          <Trans>Cancel</Trans>
        </button>
      </PickerTop>
      <div
        class={pickerList}
        use:scrollable={{ direction: "y", showOnHover: true }}
      >
        <Show when={matches(t`Friends`)}>
          <Group>
            <button
              type="button"
              class={pickRow}
              disabled={props.taken.includes("/friends")}
              onClick={() => props.onPick("/friends")}
            >
              <Icon name="users-three" size={18} />
              <span>
                <Trans>Friends</Trans>
              </span>
            </button>
          </Group>
        </Show>
        <For each={servers()}>
          {(entry) => (
            <Group>
              <GroupHead>
                <Avatar
                  src={entry.server.iconURL}
                  fallback={entry.server.name}
                  size={20}
                />
                <Cut>
                  <bdi>{entry.server.name}</bdi>
                </Cut>
              </GroupHead>
              <For each={entry.channels}>
                {(channel) => (
                  <button
                    type="button"
                    class={pickRow}
                    disabled={props.taken.includes(
                      `/server/${entry.server.id}/channel/${channel.id}`,
                    )}
                    onClick={() =>
                      props.onPick(
                        `/server/${entry.server.id}/channel/${channel.id}`,
                      )
                    }
                  >
                    <Icon name={channelIcon(channel)} size={18} />
                    <Cut>
                      <bdi>{channel.name}</bdi>
                    </Cut>
                  </button>
                )}
              </For>
            </Group>
          )}
        </For>
        <Show when={conversations().length > 0}>
          <Group>
            <GroupHead>
              <Icon name="chat-circle" size={18} />
              <span>
                <Trans>Conversations</Trans>
              </span>
            </GroupHead>
            <For each={conversations()}>
              {(entry) => (
                <button
                  type="button"
                  class={pickRow}
                  disabled={props.taken.includes(
                    `/channel/${entry.channel.id}`,
                  )}
                  onClick={() => props.onPick(`/channel/${entry.channel.id}`)}
                >
                  <Icon name="chat-circle" size={18} />
                  <Cut>
                    <bdi>{entry.name}</bdi>
                  </Cut>
                </button>
              )}
            </For>
          </Group>
        </Show>
      </div>
    </Picker>
  );
}

/**
 * The call you are in, large: its shared screen, tiles and buttons. The app
 * draws one call and lays it over this box (VoiceCallCard.tsx); `place` is
 * where the part stands, so the call follows when it only moved.
 */
export function StagePane(props: { place: string }) {
  const voice = useVoice();
  let box!: HTMLDivElement;
  createEffect(
    on(
      () => props.place,
      () => {
        // a pixel of inner room more or less: the call measures its place
        // again (it listens for a new size, and a move is none)
        const nudge = () =>
          (box.style.paddingBottom =
            box.style.paddingBottom === "1px" ? "0px" : "1px");
        nudge();
        // and once more when the part has come to rest
        const timer = setTimeout(nudge, 230);
        onCleanup(() => clearTimeout(timer));
      },
      { defer: true },
    ),
  );
  return (
    <StageBox ref={box} data-stage-part>
      <Show
        when={voice.channel()}
        keyed
        fallback={
          <Empty>
            <Trans>
              Join a voice room: its shared screen and people show here.
            </Trans>
          </Empty>
        }
      >
        {(channel) => (
          <VoiceChannelCallCardMount channel={channel} stage part />
        )}
      </Show>
    </StageBox>
  );
}

/** The chat of the call you are in */
export function CallChatPane() {
  const voice = useVoice();
  return (
    <Show
      when={voice.channel()}
      keyed
      fallback={
        <Empty>
          <Trans>Join a voice room: its chat shows here.</Trans>
        </Empty>
      }
    >
      {(channel) => (
        <div class={callChat} data-call-chat-part>
          <VoiceRoomChat channel={channel} full={false} onClose={() => {}} />
        </div>
      )}
    </Show>
  );
}

/** The mentions inbox */
export function MentionsPane() {
  return (
    <div class={mentionsClass} data-mentions-part>
      <MentionsPanel />
    </div>
  );
}

/**
 * The channels of the server you are in, in one line (your conversations
 * outside a server), behind a button that brings the whole list
 */
export function ChipsLine() {
  const { t } = useLingui();
  const client = useClient();
  const state = useState();
  const params = useSmartParams();
  const server = () => {
    const id = params().serverId;
    return id ? client().servers.get(id) : undefined;
  };
  // as the channel list shows them: a folded group keeps what is new in it
  const channels = createMemo((): Channel[] => {
    const current = server();
    if (!current)
      return state.ordering.orderedConversations(client()).slice(0, 16);
    return current.orderedChannels.flatMap((category) => {
      const open = state.layout.getSectionState(category.id, true);
      return category.channels.filter(
        (channel) =>
          channelListed(channel) &&
          (open || channel.unread || channel.id === params().channelId),
      );
    });
  });

  let line!: HTMLDivElement;
  // the open one in sight
  createEffect(
    on(
      () => [params().channelId, channels().length],
      () =>
        queueMicrotask(() => {
          const chip = line?.querySelector<HTMLElement>("[aria-current]");
          if (!chip) return;
          const box = line.getBoundingClientRect();
          const at = chip.getBoundingClientRect();
          if (at.left < box.left + 8)
            line.scrollBy({ left: at.left - box.left - 24 });
          else if (at.right > box.right - 8)
            line.scrollBy({ left: at.right - box.right + 24 });
        }),
    ),
  );
  // a wheel turns sideways; a press that moves drags the line
  const onWheel = (event: WheelEvent) => {
    if (!event.deltaY || event.shiftKey) return;
    event.preventDefault();
    const rtl = getComputedStyle(line).direction === "rtl";
    line.scrollBy({ left: rtl ? -event.deltaY : event.deltaY });
  };
  let dragged = false;
  const onPointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || event.pointerType !== "mouse") return;
    const from = event.clientX;
    const scroll = line.scrollLeft;
    dragged = false;
    const move = (moved: PointerEvent) => {
      const by = moved.clientX - from;
      if (!dragged && Math.abs(by) < 5) return;
      dragged = true;
      line.scrollLeft = scroll - by;
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
      // (the click of this release comes first)
      setTimeout(() => (dragged = false));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  };
  onMount(() => {
    line.addEventListener("wheel", onWheel, { passive: false });
    // letting go after dragging the line opens nothing
    line.addEventListener(
      "click",
      (event) => {
        if (!dragged) return;
        event.preventDefault();
        event.stopPropagation();
      },
      true,
    );
  });

  return (
    <div class={chipsClass} data-chips-part>
      {/* (a part that shows the list makes it needless) */}
      <Show when={!state.screenLayout.parts.some((p) => p.kind === "channels")}>
        <button
          type="button"
          class={cx(iconButton, listButton)}
          aria-pressed={listAside()}
          onClick={toggleListAside}
          use:floating={{
            tooltip: { placement: "bottom", content: t`Servers and channels` },
          }}
        >
          <Icon name="list" size={18} />
        </button>
      </Show>
      <div ref={line} class={chipsRow} onPointerDown={onPointerDown}>
        <For each={channels()}>{(channel) => <Chip channel={channel} />}</For>
      </div>
    </div>
  );
}

function Chip(props: { channel: Channel }) {
  const client = useClient();
  const navigate = useNavigate();
  const params = useSmartParams();
  const voice = useVoice();
  const faceOf = usePlaceFace();
  const path = () =>
    props.channel.serverId
      ? `/server/${props.channel.serverId}/channel/${props.channel.id}`
      : `/channel/${props.channel.id}`;
  const face = () => faceOf(path());
  const open = () => params().channelId === props.channel.id;
  const inCall = () => voice.channel()?.id === props.channel.id;
  const joins = () =>
    props.channel.isVoice &&
    !!props.channel.serverId &&
    canJoinVoice(props.channel, client().user?.id);
  return (
    <button
      type="button"
      class={chip}
      aria-current={open() ? "page" : undefined}
      data-in-call={inCall() ? "" : undefined}
      data-unread={face().unread ? "" : undefined}
      onClick={() => {
        // a voice room: a click joins, as in the channel list (a room maker
        // opens the room it makes by itself)
        if (joins() && !inCall()) void voice.connect(props.channel);
        if (!(joins() && props.channel.isRoomMaker)) navigate(path());
      }}
      use:floating={{
        contextMenu: () => <ChannelContextMenu channel={props.channel} />,
      }}
    >
      <Show
        when={props.channel.serverId}
        fallback={<PlacePicture face={face()} size={22} />}
      >
        <Icon name={channelIcon(props.channel)} size={17} />
      </Show>
      <Cut>
        <bdi>{face().label.name}</bdi>
      </Cut>
      <News
        mentions={open() ? 0 : face().mentions}
        unread={face().unread && !open()}
      />
    </button>
  );
}

/* ---------------- looks ---------------- */

const PaneBox = styled("div", {
  base: { flex: 1, minHeight: 0, display: "flex", flexDirection: "column" },
});

const Row = styled("div", {
  base: { flex: 1, minHeight: 0, display: "flex" },
});

const SideList = styled("div", {
  base: {
    flexShrink: 0,
    width: "240px",
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderInlineEnd: "1px solid var(--z-border-subtle)",
    "--z-voice-panel-space": "0px",
    "--z-update-row-space": "0px",
    "& > *": { flex: 1, minHeight: 0, width: "100% !important" },
  },
});

const Page = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    display: "flex",
    "& > *": { flex: 1, minWidth: 0 },
  },
});

const ListColumns = styled("div", {
  base: {
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    "--z-voice-panel-space": "0px",
    "--z-update-row-space": "0px",
    "& > *": { flex: 1, minHeight: 0, width: "100% !important" },
    "& [data-channel-list-body], & [data-scroll-list]": {
      columnWidth: "230px",
      columnGap: "12px",
    },
  },
});

const membersClass = css({
  minHeight: 0,
  overflowY: "auto",
  "& > *": { columnWidth: "220px", columnGap: "12px" },
});

const Picker = styled("div", {
  base: { minHeight: 0, display: "flex", flexDirection: "column" },
});

const PickerTop = styled("div", {
  base: {
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "10px 12px",
    color: "var(--z-fg-muted)",
    borderBottom: "1px solid var(--z-border-subtle)",
  },
});

export const searchField = css({
  flex: 1,
  minWidth: 0,
  height: "34px",
  paddingInline: "10px",
  borderRadius: "var(--z-radius-sm, 6px)",
  border: "1px solid var(--z-border-subtle)",
  background: "var(--z-bg-input, var(--z-bg-chat))",
  color: "var(--z-fg-primary)",
  fontSize: "14px",
  outline: "none",
  _focusVisible: { borderColor: "var(--z-focus, var(--z-accent))" },
});

const pickerList = css({
  flex: 1,
  minHeight: 0,
  padding: "8px 10px 12px",
  columnWidth: "260px",
  columnGap: "14px",
});

const Group = styled("div", {
  base: { breakInside: "avoid", marginBottom: "10px" },
});

const GroupHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "4px 6px",
    fontSize: "12px",
    fontWeight: 700,
    color: "var(--z-fg-muted)",
  },
});

const pickRow = css({
  all: "unset",
  position: "relative",
  cursor: "pointer",
  boxSizing: "border-box",
  display: "flex",
  alignItems: "center",
  gap: "8px",
  width: "100%",
  height: "32px",
  paddingInline: "8px",
  borderRadius: "var(--z-radius-sm, 6px)",
  color: "var(--z-fg-secondary)",
  fontSize: "14px",
  "& > span": {
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  _hover: {
    background: "var(--z-nav-hover, var(--z-hover))",
    color: "var(--z-fg-primary)",
  },
  _disabled: { opacity: 0.4, cursor: "default", background: "transparent" },
  _focusVisible: { outline: "2px solid var(--z-focus, var(--z-accent))" },
});

const StageBox = styled("div", {
  base: {
    minWidth: 0,
    minHeight: 0,
    boxSizing: "border-box",
    display: "flex",
    "& > [data-part-empty]": { flex: 1 },
  },
});

/** The bar over the part says what it is: the chat leaves its own out */
const callChat = css({
  minWidth: 0,
  minHeight: 0,
  display: "flex",
  "& [data-voice-room-chat]": {
    flex: "1 1 auto",
    minWidth: 0,
    width: "100%",
    borderRadius: 0,
  },
  "& [data-voice-room-chat] > div:first-child": { display: "none" },
});

/** The inbox fills the part: no frame, ground or title of its own */
const mentionsClass = css({
  minWidth: 0,
  minHeight: 0,
  display: "flex",
  "& > div": {
    flex: 1,
    boxSizing: "border-box",
    minWidth: 0,
    width: "100%",
    maxHeight: "none",
    minHeight: 0,
    padding: "8px",
    border: "none",
    borderRadius: 0,
    background: "none",
    boxShadow: "none",
  },
  "& > div > div:first-child": { display: "none" },
  "& h3": { background: "var(--z-bg-sidebar)" },
});

const chipsClass = css({
  minWidth: 0,
  minHeight: 0,
  display: "flex",
  alignItems: "center",
  gap: "4px",
  paddingInline: "8px",
});
const listButton = css({
  width: "34px",
  height: "34px",
  "&[aria-pressed='true']": {
    background: "var(--z-nav-selected)",
    color: "var(--z-fg-primary)",
  },
});
const chipsRow = css({
  flex: 1,
  minWidth: 0,
  display: "flex",
  alignItems: "center",
  gap: "2px",
  overflowX: "auto",
  overflowY: "hidden",
  scrollbarWidth: "none",
  "&::-webkit-scrollbar": { display: "none" },
});
const chip = css({
  all: "unset",
  position: "relative",
  cursor: "pointer",
  userSelect: "none",
  boxSizing: "border-box",
  flexShrink: 0,
  display: "flex",
  alignItems: "center",
  gap: "6px",
  maxWidth: "220px",
  height: "34px",
  paddingInline: "10px",
  borderRadius: "var(--z-radius-sm, 8px)",
  color: "var(--z-fg-secondary)",
  "--z-icon-color": "currentColor",
  fontSize: "14px",
  fontWeight: 500,
  "&[data-unread]": { color: "var(--z-fg-primary)", fontWeight: 600 },
  _hover: {
    background: "var(--z-nav-hover, var(--z-hover))",
    color: "var(--z-fg-primary)",
  },
  _active: { background: "var(--z-nav-selected)" },
  "&[aria-current]": {
    background: "var(--z-nav-selected)",
    color: "var(--z-fg-primary)",
  },
  "&[data-in-call]": { "--z-icon-color": "var(--z-presence-online)" },
  _focusVisible: {
    outline: "2px solid var(--z-focus, var(--z-accent))",
    outlineOffset: "-2px",
  },
});
