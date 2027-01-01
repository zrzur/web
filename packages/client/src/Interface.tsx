import { Activities } from "@revolt/activities";
import { lazy } from "@revolt/common/lib/lazyPart";
import {
  createEffect,
  createSignal,
  JSX,
  Match,
  on,
  onCleanup,
  Show,
  Suspense,
  Switch,
} from "solid-js";

import { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { ChannelContextMenu, ServerContextMenu } from "@revolt/app";
import { MessageCache } from "@revolt/app/interface/channels/text/MessageCache";
import { Titlebar } from "@revolt/app/interface/desktop/Titlebar";
import {
  TabsWorker,
  useTabs,
} from "@revolt/app/interface/desktop/tabs/TabsContext";
import { ChangeRequestNotice } from "@revolt/app/interface/settings/user/account/ChangeRequestNotice";
import { NewDesktopOffer } from "@revolt/app/interface/support/NewDesktopOffer";
import { NoticeCenter } from "@revolt/app/interface/support/NoticeCenter";
import { SaveDataOffer } from "@revolt/app/interface/support/SaveDataOffer";
import { ConfirmEmailStrip } from "@revolt/auth/src/invite/ConfirmEmailStrip";
import { useClient, useClientLifecycle } from "@revolt/client";
import {
  ActivityWorker,
  richPresenceEnabled,
} from "@revolt/client/ActivityWorker";
import { State } from "@revolt/client/Controller";
import { GameJoinNotices } from "@revolt/client/GameJoinNotices";
import { NotificationsWorker } from "@revolt/client/NotificationsWorker";
import { OverlayWorker } from "@revolt/client/OverlayWorker";
import { NarrowLayout, useDevice } from "@revolt/common";
import { notePlace } from "@revolt/keybinds/recentPlaces";
import { useModals } from "@revolt/modal";
import { PluginHostGate } from "@revolt/plugins/PluginHostGate";
import {
  Navigate,
  useBeforeLeave,
  useLocation,
  useNavigate,
} from "@revolt/routing";
import { useState } from "@revolt/state";
import { LAYOUT_SECTIONS } from "@revolt/state/stores/Layout";
import { PageBoundary } from "@revolt/ui/components/utils/PageBoundary";
import { lazyRetry } from "@revolt/ui/components/utils/lazyRetry";
import { useMotion } from "@revolt/ui/motion";

import { rememberSignedIn } from "@revolt/ui";
import { useNameStyleSync } from "@revolt/ui/components/features/profiles/nameStyleView";
import { SlideDrawer } from "../components/ui/components/navigation/SlideDrawer";
import { Sidebar } from "./interface/Sidebar";
import { FirstScreen } from "./interface/home/FirstScreen";

import { goingHome } from "./interface/home/goingHome";
import { NEXT_SCREENS, preloadWhenIdle } from "./interface/idlePreload";
import { PhoneTabs } from "./interface/navigation/PhoneTabs";
import {
  useChannelListInParts,
  useScreenLayoutOn,
} from "./interface/screenLayout/active";
import { warmPhoneScreens } from "./interface/warmScreens";
import { dialogAddress, openDialogAt } from "./redirects";

/** Longest wait for unread state before Home draws without it */
const UNREADS_WAIT = 800;

/**
 * Application layout
 */
// the once-a-day note for accounts that still carry a number tag: only they
// need it, and nobody needs it for the first paint
const UsernameNotice = lazyRetry(
  () =>
    import("@revolt/app/interface/settings/user/account/UsernameNotice").then(
      (m) => ({ default: m.UsernameNotice }),
    ),
  () => null,
);
// the one-time question about sharing activity: only where the server has
// rich presence on, and nobody needs it for the first paint
const ActivityIntro = lazyRetry(
  () =>
    import("@revolt/client/ActivityIntro").then((m) => ({
      default: m.ActivityIntro,
    })),
  () => null,
);
const StreamerIndicator = lazy(
  () => import("@revolt/app/interface/StreamerIndicator"),
);

const InstallOffer = lazy(() =>
  import("@revolt/pwa/InstallOffer").then((m) => ({ default: m.InstallOffer })),
);

// split view (in-app tabs): loaded the first time someone splits the view
const SplitSide = lazy(() => import("./interface/SplitSide"));
// Screen layout (0038): loaded the first time someone turns it on
const ScreenParts = lazy(() => import("./interface/screenLayout/ScreenParts"));

const Interface = (props: { children?: JSX.Element }) => {
  const state = useState();
  useNameStyleSync();
  const client = useClient();
  const { openModal, showError } = useModals();
  const { isLoggedIn, lifecycle } = useClientLifecycle();
  const device = useDevice();
  // reactive copy, for the panel corner when the channel list is hidden
  const location = useLocation();
  const navigate = useNavigate();

  useBeforeLeave((e) => {
    if (!e.defaultPrevented) {
      // an address that stands for a dialog (settings, an invite, a bot):
      // the dialog opens over this page and the person stays where they are
      const dialog = typeof e.to === "string" ? dialogAddress(e.to) : undefined;
      if (dialog) {
        e.preventDefault();
        openDialogAt(dialog, client, { openModal, showError }, navigate);
      } else if (typeof e.to === "string") {
        state.layout.setLastActivePath(e.to);
      }
    }
  });

  // recent places for the quick switcher (Ctrl+K): every page shown, the
  // first one after a load included
  // (the account from the stored session: known before the connection is)
  createEffect(() =>
    notePlace(location.pathname, state.auth.getSession()?.userId),
  );

  createEffect(() => {
    if (!isLoggedIn()) {
      // the query too: a public site sends people here with ?join=1
      state.layout.setNextPath(location.pathname + location.search);
      console.debug("WAITING... currently", lifecycle.state());
    }
  });

  // the app is up: bring in what people open next, until it goes away
  createEffect(() => {
    if (lifecycle.loadedOnce()) onCleanup(preloadWhenIdle(NEXT_SCREENS));
  });

  // the very first screen of the next start reads this (PhoneFrame.tsx)
  createEffect(() => rememberSignedIn(isLoggedIn()));

  // Home's first draw waits a moment for unread state: what is waiting joins
  // the page and the server rail, and arriving later pushed both down. Never
  // for long, the request can be slow or refused (see the SDK's Ready)
  const [settled, setSettled] = createSignal(false);
  createEffect(() => {
    if (settled() || !lifecycle.loadedOnce()) return;
    if (
      !goingHome(location.pathname) ||
      client().channelUnreads.loaded ||
      // phones have no Home page to keep still: nothing to wait for, and the
      // first screen stays up to 0.8 s shorter on every cold start
      window.matchMedia("(max-width: 600px)").matches
    ) {
      setSettled(true);
      return;
    }
    const timer = setTimeout(() => setSettled(true), UNREADS_WAIT);
    onCleanup(() => clearTimeout(timer));
  });

  // Discover and You are tabs of the phone's bar, and each is a whole page
  // on the page side of the slide: the bar stays under them.
  const tabPage = () =>
    device.layout() === "phone" &&
    (location.pathname.startsWith("/discover") ||
      location.pathname.startsWith("/you"));

  function isDisconnected() {
    return [
      State.Connecting,
      State.Disconnected,
      State.Reconnecting,
      State.Offline,
    ].includes(lifecycle.state());
  }

  //Drawer slider for mobile
  let rootRef: HTMLDivElement | undefined, sDrawer: SlideDrawer | undefined;
  const [contRef, setContRef] = createSignal<HTMLDivElement>();
  function rstLayout() {
    state.layout.setSectionState(LAYOUT_SECTIONS.PRIMARY_SIDEBAR, false, false);
    state.layout.setSectionState(LAYOUT_SECTIONS.MEMBER_SIDEBAR, false, true);
  }
  createEffect(() => {
    //Create drawer
    const cont = contRef();
    if (cont && !sDrawer) sDrawer = new SlideDrawer(cont, rootRef!);
    // Phones have no Home page (owner, 2026-11-17): at the lists' own
    // address the lists stay on screen. What Home holds is one press away
    // there: servers on the rail, settings and designs under You.
    if (sDrawer)
      sDrawer.locked =
        device.layout() === "phone" && goingHome(location.pathname);
    // phones: bring the code of the screens a tap opens, while idle
    if (device.layout() === "phone") warmPhoneScreens();
    //Update on layout change
    if (sDrawer) {
      const en = sDrawer.enabled;
      setTimeout(() => {
        state.setAppDrawer(en ? sDrawer : undefined);
        if (en) rstLayout();
      }, 1);
    }
  });
  onCleanup(() => {
    sDrawer?.delete();
    state.setAppDrawer((sDrawer = undefined));
  });

  // Phones: Back (the system's, in an installed app the only one) from a
  // conversation returns to the list it was opened from, not to the Home
  // page that shares the list's address.
  // The router may move the address before or after this listener hears of
  // the Back, so each side notes its time and either one settles it.
  let popped = -Infinity;
  let moved: { from?: string; to: string; at: number } | undefined;
  const settleBack = () => {
    if (!moved || Math.abs(moved.at - popped) > 600) return;
    const { from, to } = moved;
    moved = undefined;
    popped = -Infinity;
    if (from?.startsWith("/channel/") && goingHome(to))
      sDrawer?.setShown(false);
  };
  const onPop = () => {
    popped = performance.now();
    settleBack();
  };
  window.addEventListener("popstate", onPop);
  onCleanup(() => window.removeEventListener("popstate", onPop));
  createEffect(
    on(
      () => location.pathname,
      (to, from) => {
        moved = { from, to, at: performance.now() };
        settleBack();
      },
    ),
  );

  // switching servers animates the channel list and the page, switching
  // channels only the page
  // Screen layout (0038): on, for a tall window if Automatic; full pages
  // (Discover, Designs, the Developer Portal, admin) keep their own layout
  const screenOn = useScreenLayoutOn();
  const listInParts = useChannelListInParts();
  const partsOn = () =>
    screenOn() &&
    !/^\/(discover|designs|developers|admin)(\/|$)/.test(location.pathname);

  const motion = useMotion();
  const place = (path: string) => {
    const [, server, channel] =
      /^\/server\/([^/]+)(?:\/channel\/([^/]+))?/.exec(path) ??
      /^()\/channel\/([^/]+)/.exec(path) ??
      [];
    return { server: server || "home", channel: channel ?? path };
  };
  createEffect(
    on(
      () => place(location.pathname),
      (next, previous) => {
        if (!previous) return;
        const page = contRef()?.firstElementChild;
        if (next.server !== previous.server) {
          motion.play(
            rootRef?.querySelector(".channel_bar"),
            "servers",
            "enter",
          );
          motion.play(page, "servers", "enter");
        } else if (next.channel !== previous.channel) {
          motion.play(page, "channels", "enter");
        }
      },
    ),
  );

  return (
    <MessageCache client={client()}>
      <AppRoot ref={rootRef} class="app_root">
        {/* in-app tabs: nothing runs unless the user turned them on */}
        <TabsWorker ready={() => lifecycle.loadedOnce() && settled()} />
        <Titlebar />
        <ConfirmEmailStrip />
        <Switch fallback={<FirstScreen />}>
          {/* the developer docs have their own route (index.tsx) */}
          <Match when={!isLoggedIn()}>
            <Navigate href="/login" />
          </Match>
          <Match when={lifecycle.loadedOnce() && settled()}>
            <Layout
              disconnected={isDisconnected()}
              style={{ "flex-grow": 1, "min-height": 0 }}
              onDragOver={(e) => {
                if (e.dataTransfer) e.dataTransfer.dropEffect = "none";
              }}
              onDrop={(e) => e.preventDefault()}
            >
              <Sidebar
                menuGenerator={(target) => ({
                  contextMenu: () => {
                    return (
                      <>
                        {target instanceof Server ? (
                          <ServerContextMenu server={target} />
                        ) : (
                          <ChannelContextMenu channel={target} />
                        )}
                      </>
                    );
                  },
                })}
              />
              <Content
                ref={setContRef}
                class="app_body"
                data-tab-page={tabPage() ? "" : undefined}
                sidebar={
                  state.layout.getSectionState(
                    LAYOUT_SECTIONS.PRIMARY_SIDEBAR,
                    true,
                  ) &&
                  !location.pathname.startsWith("/discover") &&
                  !location.pathname.startsWith("/designs") &&
                  // the Developer Portal and the admin panel are full pages
                  // beside the server rail, each with its own menu
                  !location.pathname.startsWith("/developers") &&
                  !location.pathname.startsWith("/admin") &&
                  // Screen layout: a part shows the channel list instead
                  !listInParts()
                }
              >
                {/* a page that could not be downloaded says so, with Try again */}
                {/* split view: this page is half the window, laid out as on
                    a tablet (no change at all without split view) */}
                <Show
                  when={partsOn()}
                  fallback={
                    <>
                      <NarrowLayout when={() => !!useTabs()?.tabs()?.split}>
                        {/* its own area beside the split view's side: keys,
                            pastes and drops here go to this page's box */}
                        <div
                          data-composer-scope
                          style={{ display: "contents" }}
                        >
                          <PageBoundary resetKey={() => location.pathname}>
                            {props.children}
                          </PageBoundary>
                        </div>
                      </NarrowLayout>
                      {/* in-app tabs, split view: a second tab beside this one */}
                      <Show when={useTabs()?.tabs()?.split}>
                        <SplitSide />
                      </Show>
                    </>
                  }
                >
                  {/* Screen layout (0038): the window in parts on top of
                      each other, the page you are on in one of them */}
                  <Suspense>
                    <ScreenParts>
                      <NarrowLayout when={() => true}>
                        <PageBoundary resetKey={() => location.pathname}>
                          {props.children}
                        </PageBoundary>
                      </NarrowLayout>
                    </ScreenParts>
                  </Suspense>
                </Show>
                {/* phones: a tab's own page keeps the tab bar under it */}
                <Show when={tabPage()}>
                  <PhoneTabs page />
                </Show>
              </Content>
            </Layout>
          </Match>
        </Switch>

        <NotificationsWorker />
        <ActivityWorker />
        {/* games and watching together: nothing of it loads while the
            server has them off */}
        <Show when={isLoggedIn()}>
          <Activities />
          <GameJoinNotices />
        </Show>
        <OverlayWorker />
        {/* the small "Streamer mode" sign at the top, loaded the first time
            the mode is on */}
        <Show when={state.settings.streamerMode}>
          <Suspense>
            <StreamerIndicator />
          </Suspense>
        </Show>
        {/* plugins load lazily, for a signed-in user, if the server has them on */}
        <Show when={isLoggedIn()}>
          <ChangeRequestNotice />
          <UsernameNotice />
          <NoticeCenter />
          <SaveDataOffer />
          {/* the old desktop app cannot update itself: point it at the new one */}
          <NewDesktopOffer />
          <Show when={richPresenceEnabled(client())}>
            <ActivityIntro />
          </Show>
        </Show>
        <Show when={isLoggedIn()}>
          <PluginHostGate />
        </Show>
        {/* "install the app", once, on a phone (loaded after the app is up) */}
        <Show when={lifecycle.loadedOnce() && settled()}>
          <Suspense>
            <InstallOffer />
          </Suspense>
        </Show>
      </AppRoot>
    </MessageCache>
  );
};

const AppRoot = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    height: "100%",
  },
});

/**
 * Parent container
 */
const Layout = styled("div", {
  base: {
    display: "flex",
    height: "100%",
    minWidth: 0,
    backgroundImage: "none",
    // the frame behind the panels (top bar and server rail sit on it)
    backgroundColor: "var(--z-bg-frame, var(--md-sys-color-surface))",
    backgroundRepeat: "no-repeat",
    // phones: the menu side is positioned inside this box, below the top bar
    _phone: { position: "relative" },
  },
  variants: {
    // a dropped connection no longer paints the frame (owner, 2026-12-06:
    // only the turning "reconnecting" line in the title bar)
    disconnected: {
      true: {
        color: "var(--z-fg-muted, var(--md-sys-color-outline))",
      },
      false: {
        color: "var(--z-fg-muted, var(--md-sys-color-outline))",
      },
    },
  },
});

/**
 * Main content container
 */
const Content = styled("div", {
  base: {
    // chat + member list: same surface as channel header / members (no wash)
    background: "var(--z-bg-shell, var(--z-bg-chat))",
    borderTop: "1px solid var(--z-border-subtle)",
    // a thread or a room's chat beside its channel: two rounded cards, no
    // line running over them
    "&:has([data-split-beside])": { borderTopWidth: 0 },
    display: "flex",
    width: "100%",
    minWidth: 0,
    minHeight: 0,
    _phone: {
      background: "var(--z-bg-shell, #11121C)",
      // a tab's page: the floating tab bar lies over its bottom edge, the
      // page ends above it, and the bar steps aside while the keyboard is up
      "&[data-tab-page]": {
        position: "relative",
        paddingBottom: "80px",
      },
      "&[data-tab-page]:has(input:focus, textarea:focus, [contenteditable='true']:focus)":
        {
          paddingBottom: 0,
          "& > [data-phone-tabs-page]": { display: "none" },
        },
    },
  },
  variants: {
    sidebar: {
      // no channel list: this panel meets the rail itself, so it takes the
      // rounded top corner and the hairline the channel list would have
      false: {
        paddingInlineStart: 0,
        borderRadius: 0,
        borderStartStartRadius: "var(--z-radius-md, 10px)",
        borderInlineStart: "1px solid var(--z-border-subtle)",
        overflow: "hidden",

        _phone: {
          borderStartStartRadius: 0,
          borderInlineStart: "none",
        },

        _tablet: {
          paddingInlineStart: 0,
        },
      },
    },
  },
});

export default Interface;
