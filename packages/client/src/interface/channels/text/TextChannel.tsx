import { canJoinVoice } from "@revolt/ui/components/features/voice/rooms/roomAccess";
import {
  Match,
  Show,
  Suspense,
  Switch,
  createEffect,
  createSignal,
  on,
  onCleanup,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import { lazyRetry } from "@revolt/ui/components/utils/lazyRetry";
import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";
import { decodeTime, ulid } from "ulid";

import { ActivityInChat } from "@revolt/activities";
import { DraftMessages, Messages } from "@revolt/app";
import { MessageRequestBar } from "@revolt/app/interface/channels/text/MessageRequestBanner";
import { useClient } from "@revolt/client";
import { pageFocused } from "@revolt/client/pageFocus";
import { isPendingRequest } from "@revolt/client/shield";
import { closeThreadBeside, threadBesideOf } from "@revolt/client/threadPanel";
import { useDevice } from "@revolt/common";
import { Keybind, KeybindAction, createKeybind } from "@revolt/keybinds";
import { useNavigate, useSmartParams } from "@revolt/routing";
import { useState } from "@revolt/state";
import { LAYOUT_SECTIONS } from "@revolt/state/stores/Layout";
import {
  BelowFloatingHeader,
  Header,
  NewMessages,
  Text,
  main,
} from "@revolt/ui";
import { VoiceChannelCallCardMount } from "@revolt/ui/components/features/voice/callCard/VoiceCallCard";
import {
  DmCallGate,
  useDmCallCoversHeader,
} from "@revolt/ui/components/features/voice/dmCall/DmCallGate";
import { MotionPresence } from "@revolt/ui/motion";

import { isOfficialChannel } from "@revolt/app/interface/support/official";

import { ChannelHeader } from "../ChannelHeader";
import { ChannelPageProps } from "../ChannelPage";

import {
  EphemeralMessages,
  InteractionModal,
  attachInteractions,
} from "@revolt/app/interface/channels/text/interactions";
import { Channel } from "@zrzur/sdk/solid";

import { isSelecting } from "@revolt/app/interface/channels/text/messageSelection";
import { useMessageKeys } from "@revolt/app/interface/channels/text/useMessageKeys";

import { EncryptionBar } from "@revolt/app/interface/channels/text/EncryptionBar";
import { useBotDms } from "@revolt/app/interface/channels/text/interactions/botDms";
import {
  dmBot,
  startPlace,
} from "@revolt/app/interface/channels/text/interactions/botLinks";
import {
  BotStartBar,
  BotStopped,
} from "@revolt/app/interface/channels/text/interactions/botStartParts";
import { writeAccess } from "@revolt/app/interface/channels/threadAccess";
import { SidePanel } from "../SidePanel";

import { MessageComposition } from "./Composition";
import { isLargeServer } from "./largeServer";
import { MemberSidebar } from "./MemberSidebar";

import type { DetailsTab } from "./ChannelDetailsPhone";

// Phones, and only once it is opened: kept out of the files the app installs
// up front (scripts/precacheShell.mjs)
// A file that does not arrive is asked for again; if it still fails the
// screen stays as it was: nothing reloads the page (owner, 2026-11-18)
const ChannelDetailsPhone = lazyRetry(
  () =>
    import("./ChannelDetailsPhone").then((m) => ({
      default: m.ChannelDetailsPhone,
    })),
  () => null,
);

// Only the conversation with Zrzur's official account shows it: loads there
// (the installed shell has a size limit, scripts/precacheShell.mjs)
const OfficialBanner = lazyRetry(
  () =>
    import("@revolt/app/interface/support/OfficialBanner").then((m) => ({
      default: m.OfficialBanner,
    })),
  () => null,
);

// Search results and pinned messages, opened from the header: load on first
// use (the installed shell has a size limit, scripts/precacheShell.mjs)
const TextSearchSidebar = lazyRetry(
  () =>
    import("./TextSearchSidebar").then((m) => ({
      default: m.TextSearchSidebar,
    })),
  () => null,
);

// The list of a channel's threads, opened from the header: loads on first use
const ThreadsPanel = lazyRetry(
  () => import("./ThreadsPanel").then((m) => ({ default: m.ThreadsPanel })),
  () => null,
);

// A thread beside its channel (desktop), opened from the thread's card under
// its message or from the list of threads: loads on first use
const ThreadBeside = lazyRetry(
  () => import("./ThreadBeside").then((m) => ({ default: m.ThreadBeside })),
  () => null,
);

// Shown only while a moderator selects messages: loads on first use.
const MessageSelectionBar = lazyRetry(
  () =>
    import("@revolt/app/interface/channels/text/MessageSelectionBar").then(
      (m) => ({ default: m.MessageSelectionBar }),
    ),
  () => null,
);

/**
 * State of the channel sidebar
 */
export type SidebarState =
  | {
      state: "search";
      query: string;
    }
  | {
      state: "pins";
    }
  | {
      /** Threads of this channel */
      state: "threads";
    }
  | {
      /**
       * Member list opened on demand (narrow layouts, where it overlays the chat)
       */
      state: "members";
    }
  | {
      /**
       * Phones: everything about the channel on one screen (members, media,
       * pins, threads, links, files), see ChannelDetailsPhone
       */
      state: "details";
      tab: DetailsTab;
    }
  | {
      state: "default";
    };

export function canIHasSidebar(ch: Channel) {
  return !["SavedMessages", "DirectMessage"].includes(ch.type);
}

/**
 * Channel component
 */
export function TextChannel(props: ChannelPageProps) {
  const state = useState();
  const client = useClient();
  const botDms = useBotDms();
  const { layout } = useDevice();

  // bot interactions: private answers, forms and progress for this user
  attachInteractions(client());

  // below the desktop breakpoint side panels overlay the chat instead of squeezing it
  const overlaySidebar = () => layout() !== "desktop";

  // Last unread message id
  const [lastId, setLastId] = createSignal<string>();

  // Read highlighted message id from parameters
  const params = useSmartParams();
  const navigate = useNavigate();

  /**
   * Message id to be highlighted
   * @returns Message Id
   */
  const highlightMessageId = () => params().messageId;

  const canConnect = () =>
    props.channel.isVoice && canJoinVoice(props.channel, client().user?.id);

  // direct messages and groups show their call above the conversation, in
  // the page flow (the floating card covered the chat)
  const conversation = () =>
    props.channel.type === "DirectMessage" || props.channel.type === "Group";
  // phones: the call screen has its own top bar while it is open
  const callCoversHeader = useDmCallCoversHeader(() => props.channel);

  // Get a reference to the message box's load latest function
  let jumpToBottomRef: (() => void) | undefined;

  // ... and its "go to this message" function
  let jumpToMessageRef: ((messageId: string) => void) | undefined;

  // Whether the reader sees the newest message (the newest messages are
  // loaded and the list is scrolled to its bottom)
  const [atEnd, setEnd] = createSignal(true);

  // Store last unread message id. Unread state arrives after the first
  // render, so this runs again when it is loaded (before the ack effect below)
  createEffect(
    on(
      () => [props.channel.id, client().channelUnreads.loaded] as const,
      ([id]) =>
        setLastId(
          props.channel.unread
            ? (client().channelUnreads.get(id)?.lastMessageId as string)
            : undefined,
        ),
    ),
  );

  // Mark channel as read whenever it is marked as unread
  createEffect(
    on(
      // the reader must be looking at the newest message
      () => props.channel.unread && atEnd(),
      (unread) => {
        if (unread) {
          if (pageFocused()) {
            // acknowledge the message
            props.channel.ack();
          } else {
            // otherwise mark this location as the last read location
            if (!lastId()) {
              // (taking away one second from the seed)
              setLastId(ulid(decodeTime(props.channel.lastMessageId!) - 1));
            }
          }
        }
      },
    ),
  );

  // When the newest message is your own (sent from this or another device,
  // or an older read mark the server kept), you have caught up: the
  // "new messages" bar and divider go
  createEffect(
    on(
      () => props.channel.lastMessage?.authorId,
      (authorId) => {
        if (authorId && authorId === client().user?.id && lastId()) {
          setLastId(undefined);
        }
      },
    ),
  );

  // Mark as read on re-focus
  function onFocus() {
    if (props.channel.unread && atEnd()) {
      props.channel.ack();
    }
  }

  function onVisibilityChange() {
    if (document.visibilityState === "visible") onFocus();
  }

  // Chromium + webkit
  window.addEventListener("focus", onFocus);
  // Gecko
  document.addEventListener("focus", onFocus);
  // Mobile (eg. unlock screen)
  document.addEventListener("visibilitychange", onVisibilityChange);
  onCleanup(() => {
    // Mobile
    document.removeEventListener("visibilitychange", onVisibilityChange);
    // Gecko
    document.removeEventListener("focus", onFocus);
    // Chromium + webkit
    window.removeEventListener("focus", onFocus);
  });

  // R reply, E edit, Delete, P pin, Ctrl+C on a message; Up and Down
  // between messages; Page Up and Down (listed in Ctrl+/)
  useMessageKeys();

  // Register ack/jump latest
  createKeybind(KeybindAction.CHAT_JUMP_END, () => {
    // Mark channel as read if not already
    if (props.channel.unread) {
      props.channel.ack();
    }

    // Clear the last unread id
    if (lastId()) {
      setLastId(undefined);
    }

    // Scroll to the bottom
    jumpToBottomRef?.();
  });

  // Sidebar scroll target
  let sidebarScrollTargetElement!: HTMLDivElement;

  // Sidebar state
  const [sidebarState, setSidebarState] = createSignal<SidebarState>({
    state: "default",
  });

  // todo: in the future maybe persist per ID?
  createEffect(
    on(
      () => props.channel.id,
      () => setSidebarState({ state: "default" }),
    ),
  );

  // Phones and tablets: search, pins, members and the channel's details lie
  // over the conversation (the whole screen on phones, a side panel on
  // tablets). Going to a message from one of them (a result, a pin, a
  // picture) shows the conversation, or the message lands under the panel.
  // Called by every jump, also to the message already in the address (the
  // same pin tapped twice). On desktop the panel sits beside the
  // conversation and stays.
  const makeWayForJump = () => {
    if (overlaySidebar() && sidebarState().state !== "default") {
      setSidebarState({ state: "default" });
    }
  };

  // If this is a server text channel, sync the members
  // todo: useQuery
  createEffect(
    on(
      () => props.channel.serverId,
      (serverId, prevServerId) =>
        // This effect tracks channel, not serverId, therefore we must ensure the old serverId
        // is not the same as the current serverId
        prevServerId !== serverId &&
        props.channel.type === "TextChannel" &&
        props.channel.server?.syncMembers(isLargeServer(props.channel.server)),
    ),
  );

  // The thread open beside this channel: desktop only, where the panel fits
  // beside the conversation (phones and tablets open threads as a page)
  const threadBeside = () => {
    if (overlaySidebar()) return undefined;
    const id = threadBesideOf(props.channel.id);
    return id ? client().channels.get(id) : undefined;
  };

  // one panel at a time: a thread takes the place of the member list,
  // search, pins and the thread list, and opening one of those closes it
  createEffect(
    on(
      () => threadBeside()?.id,
      (id) => id && setSidebarState({ state: "default" }),
      { defer: true },
    ),
  );
  createEffect(
    on(
      () => sidebarState().state,
      (state) => state !== "default" && closeThreadBeside(props.channel.id),
      { defer: true },
    ),
  );

  const { t } = useLingui();

  // desktop: pins, the list of threads and search results open as a card of
  // their own beside the conversation, as the voice room's chat and a thread
  // do (owner, 2026-12-07); the members list stays inside, as it was
  const besidePanel = () => {
    if (overlaySidebar()) return undefined;
    const state = sidebarState().state;
    return state === "pins" || state === "threads" || state === "search"
      ? state
      : undefined;
  };
  const closePanel = () => setSidebarState({ state: "default" });

  // desktop: fetch the side panels' code while the channel sits on screen, so
  // the first click opens them at once (the first part loaded on demand
  // after the app started could stay empty: pins showed nothing, 2026-12-07)
  if (!overlaySidebar()) {
    const early = setTimeout(() => {
      void TextSearchSidebar.preload();
      void ThreadsPanel.preload();
      void ThreadBeside.preload();
    }, 1500);
    onCleanup(() => clearTimeout(early));
  }
  const split = () => !!threadBeside() || !!besidePanel();

  /** Whether this person may write here, when this is a thread */
  const threadBlock = () =>
    props.channel.isThread ? writeAccess(props.channel) : "allowed";

  return (
    <Split beside={split()} data-split-beside={split() ? "" : undefined}>
      <Column beside={split()}>
        {/* phones: the details screen has its own top line (back, search,
          notifications, settings); the channel's line would be a second one */}
        <Show
          when={
            !(layout() === "phone" && sidebarState().state === "details") &&
            !callCoversHeader()
          }
        >
          <Header placement="primary" compact={layout() === "tablet"}>
            <ChannelHeader
              channel={props.channel}
              sidebarState={sidebarState}
              setSidebarState={setSidebarState}
            />
          </Header>
        </Show>
        <Content>
          <main class={main()}>
            <Show
              when={canConnect()}
              fallback={
                <BelowFloatingHeader>
                  <div>
                    <NewMessages
                      lastId={lastId}
                      jumpBack={() => navigate(lastId()!)}
                      dismiss={() => setLastId()}
                    />
                  </div>
                </BelowFloatingHeader>
              }
            >
              <Show
                when={conversation()}
                fallback={<VoiceChannelCallCardMount channel={props.channel} />}
              >
                <DmCallGate channel={props.channel} />
              </Show>
            </Show>

            <ActivityInChat channel={props.channel} />

            <Messages
              channel={props.channel}
              lastReadId={lastId}
              pendingMessages={(pendingProps) => (
                <>
                  <DraftMessages
                    channel={props.channel}
                    tail={pendingProps.tail}
                    sentIds={pendingProps.ids}
                  />
                  <EphemeralMessages
                    channelId={props.channel.id}
                    serverId={props.channel.serverId}
                  />
                </>
              )}
              highlightedMessageId={highlightMessageId}
              clearHighlightedMessage={() => navigate(".")}
              jumpToBottomRef={(ref) => (jumpToBottomRef = ref)}
              jumpToMessageRef={(ref) => (jumpToMessageRef = ref)}
              onJump={makeWayForJump}
              atPresent={[atEnd, setEnd]}
            />

            <InteractionModal />

            {/* nobody writes to an official account; replies go to a ticket */}
            <Show
              when={
                props.channel.thread?.archived &&
                !props.channel.thread?.locked &&
                threadBlock() === "allowed"
              }
            >
              <ThreadNotice>
                <Trans>
                  This thread is archived. A new message reopens it.
                </Trans>
              </ThreadNotice>
            </Show>
            <Show
              when={!isOfficialChannel(props.channel)}
              fallback={<OfficialBanner />}
            >
              <Show
                when={
                  !props.channel.thread?.locked ||
                  props.channel.havePermission("ManageMessages")
                }
                fallback={
                  <ThreadNotice>
                    <Trans>
                      This thread is locked. Only moderators can write.
                    </Trans>
                  </ThreadNotice>
                }
              >
                {/* Zrzur Shield: a message request (spam folder included)
                  is accepted, blocked, reported or ignored here */}
                <Show when={isPendingRequest(props.channel)}>
                  <MessageRequestBar channel={props.channel} />
                </Show>
                {/* a bot link opened for a conversation with history: Start
                  sits here, the card with it is far up */}
                {/* end-to-end encryption of this chat (0023) */}
                <EncryptionBar channel={props.channel} />
                <Show when={startPlace(client(), props.channel) === "bar"}>
                  <BotStartBar
                    channel={props.channel}
                    onStart={() => jumpToBottomRef?.()}
                  />
                </Show>
                <Switch
                  fallback={
                    <MessageComposition
                      channel={props.channel}
                      onMessageSend={() => jumpToBottomRef?.()}
                    />
                  }
                >
                  <Match when={isSelecting(props.channel.id)}>
                    <MessageSelectionBar channel={props.channel} />
                  </Match>
                  <Match
                    when={
                      botDms() &&
                      dmBot(props.channel) &&
                      props.channel.recipient?.relationship === "Blocked"
                    }
                  >
                    <BotStopped channel={props.channel} />
                  </Match>
                  <Match
                    when={
                      threadBlock() === "switched-off" &&
                      props.channel.parent?.isForum
                    }
                  >
                    <ThreadNotice>
                      <Trans>
                        Forums are off in this server. This post can only be
                        read.
                      </Trans>
                    </ThreadNotice>
                  </Match>
                  <Match when={threadBlock() === "switched-off"}>
                    <ThreadNotice>
                      <Trans>
                        Threads are off in this server. This thread can only be
                        read.
                      </Trans>
                    </ThreadNotice>
                  </Match>
                  <Match when={threadBlock() === "no-permission"}>
                    <ThreadNotice>
                      <Trans>You can't write in this thread.</Trans>
                    </ThreadNotice>
                  </Match>
                </Switch>
              </Show>
            </Show>
          </main>
          <MotionPresence
            area="panels"
            appear={false}
            when={
              !besidePanel() &&
              ((!overlaySidebar() &&
                !threadBeside() &&
                state.layout.getSectionState(
                  LAYOUT_SECTIONS.MEMBER_SIDEBAR,
                  true,
                ) &&
                canIHasSidebar(props.channel)) ||
                sidebarState().state !== "default")
            }
          >
            <div
              ref={sidebarScrollTargetElement}
              use:scrollable={{
                direction: "y",
                showOnHover: true,
                class: sidebar({ overlay: overlaySidebar() }),
              }}
              style={{
                width:
                  sidebarState().state === "search" ||
                  sidebarState().state === "pins" ||
                  sidebarState().state === "threads" ||
                  sidebarState().state === "details"
                    ? "var(--z-wide-sidebar, min(360px, 100%))"
                    : "",
              }}
            >
              <Switch
                fallback={
                  <MemberSidebar
                    channel={props.channel}
                    scrollTargetElement={sidebarScrollTargetElement}
                    isLargeServer={isLargeServer(props.channel.server)}
                  />
                }
              >
                <Match when={sidebarState().state === "details"}>
                  <Suspense>
                    <ChannelDetailsPhone
                      channel={props.channel}
                      tab={(sidebarState() as { tab: DetailsTab }).tab}
                      setSidebarState={setSidebarState}
                      scrollTargetElement={sidebarScrollTargetElement}
                      isLargeServer={isLargeServer(props.channel.server)}
                      onJump={(message) => {
                        makeWayForJump();
                        // the details' cards are buttons: the message already
                        // in the address is gone to again from here
                        if (message.id === highlightMessageId()) {
                          jumpToMessageRef?.(message.id);
                        }
                      }}
                    />
                  </Suspense>
                </Match>
                <Match when={sidebarState().state === "search"}>
                  <WideSidebarContainer>
                    {/* phones: the search field is the page's top row and
                      says what this is; "Search results" over a page with no
                      results yet was a second, wrong title */}
                    <Show when={layout() !== "phone"}>
                      <SidebarTitle>
                        <Text class="label" size="large">
                          <Trans>Search results</Trans>
                        </Text>
                      </SidebarTitle>
                    </Show>
                    <Suspense>
                      <TextSearchSidebar
                        channel={props.channel}
                        query={{
                          query: (sidebarState() as { query: string }).query,
                        }}
                        onQuery={(query) =>
                          setSidebarState({ state: "search", query })
                        }
                      />
                    </Suspense>
                  </WideSidebarContainer>
                </Match>
                <Match when={sidebarState().state === "threads"}>
                  <WideSidebarContainer>
                    <SidebarTitle>
                      <Text class="label" size="large">
                        <Trans>Threads</Trans>
                      </Text>
                    </SidebarTitle>
                    <Suspense>
                      <ThreadsPanel channel={props.channel} />
                    </Suspense>
                  </WideSidebarContainer>
                </Match>
                <Match when={sidebarState().state === "pins"}>
                  <WideSidebarContainer>
                    <SidebarTitle>
                      <Text class="label" size="large">
                        <Trans>Pinned messages</Trans>
                      </Text>
                    </SidebarTitle>
                    <Suspense>
                      <TextSearchSidebar
                        channel={props.channel}
                        query={{ pinned: true, sort: "Latest" }}
                      />
                    </Suspense>
                  </WideSidebarContainer>
                </Match>
              </Switch>

              <Show when={sidebarState().state !== "default"}>
                <Keybind
                  keybind={KeybindAction.CLOSE_SIDEBAR}
                  onPressed={() => setSidebarState({ state: "default" })}
                />
              </Show>
            </div>
          </MotionPresence>
        </Content>
      </Column>
      {/* a thread beside the channel runs from the top, its title level with
          the channel's, a line between them */}
      <Show when={threadBeside()} keyed>
        {(thread) => (
          <Suspense>
            <ThreadBeside
              thread={thread}
              onClose={() => closeThreadBeside(props.channel.id)}
            />
          </Suspense>
        )}
      </Show>
      <Switch>
        <Match when={besidePanel() === "pins"}>
          <SidePanel
            data-side-panel="pins"
            icon="push-pin"
            title={t`Pinned messages`}
            closeLabel={t`Close pinned messages`}
            onClose={closePanel}
          >
            <PanelInner>
              <Suspense>
                <TextSearchSidebar
                  channel={props.channel}
                  query={{ pinned: true, sort: "Latest" }}
                />
              </Suspense>
            </PanelInner>
          </SidePanel>
        </Match>
        <Match when={besidePanel() === "threads"}>
          <SidePanel
            data-side-panel="threads"
            icon="chat-circle"
            title={t`Threads`}
            closeLabel={t`Close threads`}
            onClose={closePanel}
          >
            <PanelInner>
              <Suspense>
                <ThreadsPanel channel={props.channel} />
              </Suspense>
            </PanelInner>
          </SidePanel>
        </Match>
        <Match when={besidePanel() === "search"}>
          <SidePanel
            data-side-panel="search"
            icon="magnifying-glass"
            title={t`Search results`}
            closeLabel={t`Close search`}
            onClose={closePanel}
          >
            <PanelInner>
              <Suspense>
                <TextSearchSidebar
                  channel={props.channel}
                  query={{
                    query: (sidebarState() as { query: string }).query,
                  }}
                  onQuery={(query) =>
                    setSidebarState({ state: "search", query })
                  }
                />
              </Suspense>
            </PanelInner>
          </SidePanel>
        </Match>
      </Switch>
      <Show when={besidePanel()}>
        <Keybind keybind={KeybindAction.CLOSE_SIDEBAR} onPressed={closePanel} />
      </Show>
    </Split>
  );
}

/** Under the messages of an archived or locked thread */
const ThreadNotice = styled("div", {
  base: {
    margin: "0 16px 12px",
    padding: "12px 16px",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    color: "var(--z-fg-secondary)",
    fontSize: "14px",
    textAlign: "center",
    border: "var(--z-box-border)",
  },
});

/**
 * Main content row layout
 */
/** The channel and, on desktop, a thread beside it */
const Split = styled("div", {
  base: {
    display: "flex",
    flexDirection: "row",
    flexGrow: 1,
    minWidth: 0,
    minHeight: 0,
  },
  variants: {
    // with a thread beside it: two cards with a gap between them
    // the gap between them in the app's darkest colour (the server rail)
    beside: {
      true: { gap: "8px", background: "var(--z-bg-rail, var(--z-bg-app))" },
    },
  },
});

/** The channel: its header over its messages */
const Column = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    minWidth: 0,
    minHeight: 0,
  },
  variants: {
    beside: {
      true: {
        // rounded only where it meets the thread, no outline
        borderStartEndRadius: "var(--z-radius-lg, 12px)",
        borderEndEndRadius: "var(--z-radius-lg, 12px)",
        overflow: "hidden",
        // its own surface, so only the gap shows the dark colour
        background: "var(--z-bg-shell, var(--z-bg-chat))",
      },
    },
  },
});

const Content = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "row",
    flexGrow: 1,
    minWidth: 0,
    minHeight: 0,
  },
});

/**
 * Base styles
 */
const sidebar = cva({
  base: {
    flexShrink: 0,
    width: "var(--z-member-width, var(--layout-width-member-sidebar, 240px))",
    borderRadius: 0,
    background: "var(--z-bg-shell)",
    borderInlineStart: "1px solid var(--z-border-subtle)",
    // phones: the panel is the whole screen, a line down its side is a
    // stray stroke (owner, 2026-11-17)
    _phone: { borderInlineStart: "none" },
  },
  variants: {
    overlay: {
      true: {
        position: "absolute",
        insetBlock: 0,
        insetInlineEnd: 0,
        zIndex: 20,
        maxWidth: "100%",
        boxShadow: "var(--z-popover-lift)",
        // phones: members, search results and pins take the whole screen
        _phone: { "--z-wide-sidebar": "100%", width: "100% !important" },
      },
      false: {},
    },
  },
});

/** Inside a side panel: the panel's own air around the list */
const PanelInner = styled("div", {
  base: {
    paddingInline: "8px",
    paddingBlock: "8px 16px",
  },
});

/**
 * Container styles
 */
const WideSidebarContainer = styled("div", {
  base: {
    paddingInlineEnd: "var(--gap-md)",
    width: "360px",
    _phone: { width: "100%", paddingInline: "var(--gap-md)" },
  },
});

/**
 * Sidebar title
 */
const SidebarTitle = styled("div", {
  base: {
    padding: "var(--gap-md)",
    color: "var(--md-sys-color-on-surface)",
  },
});
