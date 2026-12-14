import { lazy } from "@revolt/common/lib/lazyPart";
import {
  Component,
  JSX,
  Match,
  Show,
  Suspense,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
} from "solid-js";
import { styled } from "styled-system/jsx";

import { Channel, Server as ServerI } from "@zrzur/sdk/solid";

import {
  CategoryContextMenu,
  ChannelContextMenu,
  ServerSidebarContextMenu,
} from "@revolt/app";
import { useClient, useUser } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useLocation, useParams, useSmartParams } from "@revolt/routing";
import { useVoice } from "@revolt/rtc";
import { useState } from "@revolt/state";
import { LAYOUT_SECTIONS } from "@revolt/state/stores/Layout";

import {
  sideHasFocus,
  useTabs,
} from "@revolt/app/interface/desktop/tabs/TabsContext";
import { isIgnored } from "@revolt/client/ignored";
import { isSpamFriendRequest } from "@revolt/client/spamRequests";
import { teamsAvailable } from "@revolt/client/teams";
import { tabPlace } from "@revolt/state/stores/tabPlace";
import { splitTab, tabPath } from "@revolt/state/stores/tabsLogic";
import { pendingUpdate } from "../serviceWorkerInterface";

import { HomeSidebar, ServerList, ServerSidebar } from "./navigation";
import { MentionsHost } from "./navigation/MentionsPanel";
import { PhoneTabs, PhoneUpdateRow } from "./navigation/PhoneTabs";
import { YouSheetHost } from "./navigation/YouSheet";
import { AccountBar } from "./navigation/channels/AccountBar";
import { useChannelListInParts } from "./screenLayout/active";

// team invites as they arrive: kept out of the first download
const TeamInviteNotices = lazy(() =>
  import("@revolt/app/interface/teams/TeamInviteNotices").then((m) => ({
    default: m.TeamInviteNotices,
  })),
);

const MainBar = styled("div", {
  base: {
    // anchors the floating account panel
    position: "relative",
    display: "flex",
    flexShrink: 0,

    // keep the last servers / channels clear of the account panel, by its
    // real height (--z-account-panel-space, measured in AccountBar): with a
    // call, a soundboard row or a long status it grows, and a fixed guess
    // left the last rooms under it. The main channel list sits in a
    // display: contents wrapper (split view), whose own padding counts for
    // nothing, so its child gets the room too.
    "& > *:not([data-account-panel]):not([data-phone-tabs]):not([data-phone-update]):not([data-main-list])":
      {
        paddingBottom:
          "calc(var(--z-account-panel-space, 64px) + var(--z-dock-gap, 8px))",
      },
    "& > [data-main-list] > *": {
      paddingBottom:
        "calc(var(--z-account-panel-space, 64px) + var(--z-dock-gap, 8px))",
    },

    _phone: {
      "--layout-width-channel-sidebar": "auto",
      position: "absolute",
      width: "100vw",
      height: "100%",

      // the floating tab bar (58px, 10px above the edge) lies over the bottom
      // of the lists, which end 12px above it; the account card only stays
      // for its call controls, just above the tabs (#root already stops
      // above the home bar, so no safe-area inset here)
      // (--z-update-row-space: the "new version" row, when it shows)
      // (--z-account-panel-space is 0 when the card is hidden, out of a call)
      "& > *:not([data-account-panel]):not([data-phone-tabs]):not([data-phone-update]):not([data-main-list])":
        {
          paddingBottom:
            "calc(80px + var(--z-account-panel-space, 0px) + var(--z-update-row-space, 0px))",
        },
      "& > [data-main-list] > *": {
        paddingBottom:
          "calc(80px + var(--z-account-panel-space, 0px) + var(--z-update-row-space, 0px))",
      },
      "& > [data-account-panel]": {
        bottom: "80px",
      },
      "& > [data-account-panel]:not([data-in-call='true'])": {
        display: "none",
      },
      // typing (search, a text field): the keyboard needs the room, as in
      // native apps the tabs step aside until it closes
      "&:has(input:focus, textarea:focus, [contenteditable='true']:focus) > :is([data-phone-tabs], [data-phone-update])":
        { display: "none" },
    },
  },
});

/**
 * Left-most channel navigation sidebar
 */
export const Sidebar = (props: {
  /**
   * Menu generator TODO FIXME: remove
   */
  menuGenerator: (t: ServerI | Channel) => JSX.Directives["floating"];
}) => {
  const user = useUser();
  const state = useState();
  const client = useClient();
  const { openModal } = useModals();

  const voice = useVoice();
  const params = useParams<{ server: string }>();
  const location = useLocation();
  const tabs = useTabs();

  // split view: the server of the side view, while it has the focus
  const sideServer = () => {
    const value = tabs?.tabs();
    const side = value && sideHasFocus() ? splitTab(value) : undefined;
    if (!side) return undefined;
    const place = tabPlace(tabPath(side));
    return "serverId" in place ? place.serverId : undefined;
  };

  // full pages (Discover, Designs, Developer Portal) bring their own
  // section sidebar
  const listInParts = useChannelListInParts();
  const fullPage = () =>
    location.pathname.startsWith("/discover") ||
    location.pathname.startsWith("/designs") ||
    location.pathname.startsWith("/developers") ||
    location.pathname.startsWith("/admin");

  // full pages hide their own menu below 900px: the account card then has
  // nothing to sit over and shrinks to the avatar on the rail
  const query = window.matchMedia("(max-width: 899px)");
  const [narrow, setNarrow] = createSignal(query.matches);
  // the room the floating account card takes (AccountBar measures it)
  const [panelSpace, setPanelSpace] = createSignal(64);
  const onChange = () => setNarrow(query.matches);
  query.addEventListener("change", onChange);
  onCleanup(() => query.removeEventListener("change", onChange));

  // the Developer Portal and Designs have no menu column for the card to
  // sit over
  const compact = () =>
    !state.layout.getSectionState(LAYOUT_SECTIONS.PRIMARY_SIDEBAR, true) ||
    (fullPage() && narrow()) ||
    // Screen layout: no channel list beside the rail to sit over
    listInParts() ||
    location.pathname.startsWith("/developers") ||
    location.pathname.startsWith("/admin") ||
    location.pathname.startsWith("/designs") ||
    location.pathname.startsWith("/discover");

  // phones: "a new version is ready", never while a call is on (moving to
  // it reloads the page)
  const updateRow = () => !!pendingUpdate() && !voice.channel();

  // Worked out once per change: as plain props they ran again on every
  // read (the unread list three times), each time over every channel
  const orderedServers = createMemo(() =>
    state.ordering.orderedServers(client()),
  );
  const orderedEntries = createMemo(() =>
    state.ordering.orderedEntries(client()),
  );
  const unreadConversations = createMemo(() =>
    // TODO: muting channels
    state.ordering
      .orderedConversations(client())
      .filter((channel) => channel.unread),
  );

  // The count on the app's icon (owner, 2026-11-29: there was none): the
  // desktop app's dock, taskbar or launcher, and an installed web app's
  // icon. Unread conversations, friend requests and mentions in servers;
  // muted ones left out.
  const badgeCount = createMemo(() => {
    const conversations = unreadConversations().filter(
      (channel) => !state.notifications.isMuted(channel),
    ).length;
    const requests = client().users.filter(
      (user) =>
        user.relationship === "Incoming" &&
        !isIgnored(user.id) &&
        !isSpamFriendRequest(user.id),
    ).length;
    const mentions = client()
      .channels.filter(
        (channel) =>
          !!channel.serverId && !state.notifications.isChannelMuted(channel),
      )
      .reduce((count, channel) => count + (channel.mentions?.size ?? 0), 0);
    return conversations + requests + mentions;
  });
  createEffect(
    on(badgeCount, (count) => {
      window.native?.setBadgeCount?.(count);
      const nav = navigator as Navigator & {
        setAppBadge?(count?: number): Promise<void>;
        clearAppBadge?(): Promise<void>;
      };
      if (count > 0) void nav.setAppBadge?.(count).catch(() => undefined);
      else void nav.clearAppBadge?.().catch(() => undefined);
    }),
  );

  return (
    <MainBar
      class="main_bar"
      style={{
        // the account card's own height and the gap above it, as measured
        "--z-account-panel-space": `${panelSpace()}px`,
        "--z-update-row-space": updateRow() ? "48px" : "0px",
      }}
    >
      <ServerList
        orderedServers={orderedServers()}
        orderedEntries={orderedEntries()}
        setServerOrder={state.ordering.setServerOrder}
        unreadConversations={unreadConversations()}
        user={user()!}
        selectedServer={() => sideServer() ?? params.server}
        onCreateOrJoinServer={() =>
          openModal({
            type: "create_or_join_server",
            client: client(),
          })
        }
        menuGenerator={props.menuGenerator}
      />
      {/* the main view's channel list (split view: the side view has its
          own, SplitSide.tsx) */}
      <Show
        when={
          state.layout.getSectionState(LAYOUT_SECTIONS.PRIMARY_SIDEBAR, true) &&
          !fullPage() &&
          // Screen layout: a part shows the channel list instead
          !listInParts()
        }
      >
        <div data-main-list style={{ display: "contents" }}>
          <ChannelList server={params.server} />
        </div>
      </Show>
      {/* floats across the rail and the channel list (see AccountBar) */}
      <AccountBar
        compact={compact()}
        overPage={fullPage() && !narrow()}
        onSpace={setPanelSpace}
      />
      <Show when={updateRow()}>
        <PhoneUpdateRow />
      </Show>
      <PhoneTabs />
      <MentionsHost />
      <YouSheetHost />
      {/* team invites as they arrive; its code loads after the first screen */}
      <Show when={teamsAvailable(client())}>
        <Suspense>
          <TeamInviteNotices />
        </Suspense>
      </Show>
    </MainBar>
  );
};

/**
 * The channel list beside the server list: a server's channels, or Home's
 * conversations. Split view draws one for its side view as well.
 */
export function ChannelList(props: { server?: string }) {
  return (
    <Switch fallback={<Home />}>
      <Match when={props.server}>
        <Server />
      </Match>
    </Switch>
  );
}

/**
 * Render sidebar for home
 */
const Home: Component = () => {
  const params = useSmartParams();
  const client = useClient();
  const state = useState();
  const conversations = createMemo(() =>
    state.ordering.orderedConversations(client()),
  );

  return (
    <HomeSidebar
      conversations={conversations}
      channelId={params().channelId}
      openSavedNotes={(navigate) => {
        // Check whether the saved messages channel exists already
        const channelId = [...client()!.channels.values()].find(
          (channel) => channel.type === "SavedMessages",
        )?.id;

        if (navigate) {
          if (channelId) {
            // Navigate if exists
            navigate(`/channel/${channelId}`);
          } else {
            // If not, try to create one but only if navigating
            client()!
              .user!.openDM()
              .then((channel) => navigate(`/channel/${channel.id}`));
          }
        }

        // Otherwise return channel ID if available
        return channelId;
      }}
    />
  );
};

/**
 * Render sidebar for a server
 */
const Server: Component = () => {
  const { openModal } = useModals();
  const params = useSmartParams();
  const client = useClient();

  /**
   * Resolve the server
   * @returns Server
   */
  const server = () => client()!.servers.get(params().serverId!)!;

  /**
   * Open the server information modal
   */
  function openServerInfo() {
    openModal({
      type: "server_info",
      server: server(),
    });
  }

  /**
   * Open the server settings modal
   */
  function openServerSettings() {
    openModal({
      type: "settings",
      config: "server",
      context: server(),
    });
  }

  return (
    <Show when={server()}>
      <ServerSidebar
        server={server()}
        channelId={params().channelId}
        openServerInfo={openServerInfo}
        openServerSettings={openServerSettings}
        menuGenerator={(target) =>
          // the sidebar background only offers "create", so no menu without it
          target instanceof ServerI && !target.havePermission("ManageChannel")
            ? {}
            : {
                contextMenu: () =>
                  target instanceof Channel ? (
                    <ChannelContextMenu channel={target} />
                  ) : target instanceof ServerI ? (
                    <ServerSidebarContextMenu server={target} />
                  ) : (
                    <CategoryContextMenu server={server()} category={target} />
                  ),
              }
        }
      />
    </Show>
  );
};
