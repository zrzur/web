/**
 * In-app tabs (P7-19), split view: a second tab drawn beside the one in front.
 *
 * The side view has its own small router (in memory, not the address bar),
 * so every page reads its own place as it does in the main view. Its address
 * and the tab's history follow each other. Drawn only while the view is split;
 * one tab in front costs nothing here.
 */
import {
  type JSX,
  Show,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
  untrack,
} from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import {
  MemoryRouter,
  Route,
  createMemoryHistory,
  useLocation,
  useNavigate,
} from "@solidjs/router";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import {
  SideViewContext,
  useTabs,
} from "@revolt/app/interface/desktop/tabs/TabsContext";
import { NarrowLayout } from "@revolt/common";
import { lazy } from "@revolt/common/lib/lazyPart";
import { useSmartParams } from "@revolt/routing";
import { tabbablePath } from "@revolt/state/stores/tabPlace";
import { splitTab, tabPath } from "@revolt/state/stores/tabsLogic";
import { PageBoundary } from "@revolt/ui/components/utils/PageBoundary";

import { ChannelList } from "./Sidebar";

// the same pages as the main view (app.tsx), loaded the same way
const HomePage = lazy(() =>
  import("./Home").then((m) => ({ default: m.HomePage })),
);
const ServerHome = lazy(() =>
  import("./ServerHome").then((m) => ({ default: m.ServerHome })),
);
const ChannelPage = lazy(() =>
  import("./channels/ChannelPage").then((m) => ({ default: m.ChannelPage })),
);
const BrowsePage = lazy(() =>
  import("./browse/BrowsePage").then((m) => ({ default: m.BrowsePage })),
);
const VideoPage = lazy(() =>
  import("./video/VideoPage").then((m) => ({ default: m.VideoPage })),
);
const Friends = lazy(() =>
  import("./Friends").then((m) => ({ default: m.Friends })),
);
const You = lazy(() => import("./You").then((m) => ({ default: m.You })));
const TeamsHome = lazy(() =>
  import("@revolt/app/interface/teams/TeamsRoutes").then((m) => ({
    default: m.TeamsHome,
  })),
);
const TeamRoute = lazy(() =>
  import("@revolt/app/interface/teams/TeamsRoutes").then((m) => ({
    default: m.TeamRoute,
  })),
);
const MyEventsPage = lazy(() =>
  import("./events/MyEventsPage").then((m) => ({ default: m.MyEventsPage })),
);
const EventsPage = lazy(() =>
  import("./events/EventsPage").then((m) => ({ default: m.EventsPage })),
);
const ApplicationsPage = lazy(() =>
  import("./applications/ApplicationsPage").then((m) => ({
    default: m.ApplicationsPage,
  })),
);
const TournamentsPage = lazy(() =>
  import("./tournaments/TournamentsPage").then((m) => ({
    default: m.TournamentsPage,
  })),
);
const LobbyPage = lazy(() =>
  import("./lobby/Lobby").then((m) => ({ default: m.LobbyPage })),
);
const Discover = lazy(() =>
  import("./Discover").then((m) => ({ default: m.Discover })),
);
const Designs = lazy(() =>
  import("./Designs").then((m) => ({ default: m.Designs })),
);
const LeaguesRoute = lazy(() =>
  import("./leagues/Leagues").then((m) => ({
    default: m.LeaguesRoute,
  })),
);

export const sideRoutes = () => (
  <>
    <Route path="/discover/*" component={Discover} />
    <Route path="/designs/*" component={Designs} />
    <Route path="/video/:site?/:id?" component={VideoPage} />
    <Route path="/browse/:page?" component={BrowsePage} />
    <Route path="/friends" component={Friends} />
    <Route path="/events" component={MyEventsPage} />
    <Route path="/teams/:page?" component={TeamsHome} />
    <Route path="/team/:team/:tab?" component={TeamRoute} />
    <Route path="/leagues/:season?" component={LeaguesRoute} />
    <Route path="/you" component={You} />
    <Route path="/server/:server/*">
      <Route path="/channel/:channel/*" component={ChannelPage} />
      <Route path="/lobby" component={LobbyPage} />
      <Route path="/events/:event?" component={EventsPage} />
      <Route path="/applications/:application?" component={ApplicationsPage} />
      <Route path="/tournaments/:a?/:b?/:c?" component={TournamentsPage} />
      <Route path="/*" component={ServerHome} />
    </Route>
    <Route path="/channel/:channel/*" component={ChannelPage} />
    <Route path="/*" component={HomePage} />
  </>
);

/**
 * Width of the side view, as a share of the page (kept while the app runs).
 * Until it is dragged, the two pages get the same width, the side view's
 * channel list on top of its own.
 */
const [dragged, setShare] = createSignal<number>();
/** Narrowest either view's page may become (px) */
const MIN_SIDE = 340;
/** The side view's own channel list (px) */
const LIST_WIDTH = 240;
/** Whether the side view shows its channel list (kept while the app runs) */
const [listOpen, setListOpen] = createSignal(true);
/** Width of the area both views share (updated as the window changes) */
const [areaWidth, setAreaWidth] = createSignal(0);
const share = () => {
  const own = dragged();
  if (own !== undefined) return own;
  const width = areaWidth();
  if (!width) return 0.5;
  const list = listOpen() ? LIST_WIDTH : 0;
  return Math.min(0.7, (width + list) / (2 * width));
};

/** The side view of split view (rendered by Interface while split) */
export default function SplitSide() {
  const tabs = useTabs();
  const id = createMemo(() => {
    const value = tabs?.tabs();
    return value ? splitTab(value)?.id : undefined;
  });
  // another tab beside: a fresh view for it, as the main view does
  return (
    <Show when={id()} keyed>
      {(id) => <Side id={id} />}
    </Show>
  );
}

function Side(props: { id: string }) {
  const tabs = useTabs()!;
  const { t } = useLingui();
  const path = createMemo(() => {
    const tab = tabs.tabs()?.tabs.find((other) => other.id === props.id);
    return tab ? tabPath(tab) : "/app";
  });
  const history = createMemoryHistory();
  history.set({ value: untrack(path), replace: true, scroll: false });

  let box!: HTMLDivElement;
  onMount(() => {
    const page = box.parentElement;
    if (!page) return;
    const watch = new ResizeObserver(() => setAreaWidth(page.clientWidth));
    watch.observe(page);
    onCleanup(() => watch.disconnect());
  });
  const focused = () => !!tabs.tabs()?.sideFocus;

  // dragging the line between the two views
  const startResize = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const page = box.parentElement;
    if (!page) return;
    event.preventDefault();
    const handle = event.currentTarget as HTMLElement;
    handle.setPointerCapture(event.pointerId);
    const rtl = getComputedStyle(page).direction === "rtl";
    const move = (moved: PointerEvent) => {
      const r = page.getBoundingClientRect();
      const width = rtl ? moved.clientX - r.left : r.right - moved.clientX;
      const least = MIN_SIDE + (listOpen() ? LIST_WIDTH : 0);
      const clamped = Math.max(least, Math.min(r.width - MIN_SIDE, width));
      setShare(clamped / r.width);
    };
    const stop = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", stop);
      handle.removeEventListener("pointercancel", stop);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", stop);
    handle.addEventListener("pointercancel", stop);
  };

  return (
    <SideBox
      ref={box}
      role="region"
      aria-label={t`Split view`}
      data-split-side
      data-composer-scope
      data-focused={focused()}
      data-list={listOpen()}
      style={{ "flex-basis": `${share() * 100}%` }}
    >
      <div
        class={handleClass}
        role="separator"
        aria-orientation="vertical"
        onPointerDown={startResize}
        onDblClick={() => setShare(undefined)}
      />
      <SideViewContext.Provider
        value={{ listOpen, toggleList: () => setListOpen((open) => !open) }}
      >
        <NarrowLayout when={() => true}>
          <MemoryRouter
            history={history}
            explicitLinks
            root={(root) => (
              <Shell id={props.id} path={path} box={() => box}>
                {root.children}
              </Shell>
            )}
          >
            {sideRoutes()}
          </MemoryRouter>
        </NarrowLayout>
      </SideViewContext.Provider>
    </SideBox>
  );
}

/** Inside the side router: its head, its links, and the tab kept in step */
function Shell(props: {
  id: string;
  path: () => string;
  box: () => HTMLDivElement;
  children?: JSX.Element;
}) {
  const tabs = useTabs()!;
  const location = useLocation();
  const navigate = useNavigate();

  // the tab moved (back, forward, a place picked in the sidebar): follow it
  createEffect(
    on(
      () => props.path(),
      (path) => {
        if (path !== untrack(() => location.pathname)) navigate(path);
      },
    ),
  );
  // this view moved (a link in it): the tab's history follows
  createEffect(
    on(
      () => location.pathname,
      (path) => tabs.sideNavigated(path),
      { defer: true },
    ),
  );

  // a link in this view opens in this view (the main router would take it)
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

  // the side view's own channel list, as the main view has its own
  const fullPage = () =>
    /^\/(discover|designs|developers|admin)(\/|$)/.test(location.pathname);
  const params = useSmartParams();
  const server = () => params().serverId;

  return (
    <Row>
      <Show when={listOpen() && !fullPage()}>
        <List data-side-list>
          <ChannelList server={server()} />
        </List>
      </Show>
      <Page>
        <PageBoundary resetKey={() => location.pathname}>
          {props.children}
        </PageBoundary>
      </Page>
    </Row>
  );
}

const SideBox = styled("div", {
  base: {
    position: "relative",
    flexGrow: 0,
    flexShrink: 0,
    minWidth: `${MIN_SIDE}px`,
    "&[data-list='true']": { minWidth: `${MIN_SIDE + LIST_WIDTH}px` },
    maxWidth: `calc(100% - ${MIN_SIDE}px)`,
    display: "flex",
    flexDirection: "column",
    minHeight: 0,
    // the line between the views is the handle's (below)
    background: "var(--z-bg-shell, var(--z-bg-chat))",
    // the view opens out of the page's edge
    animation: "zSplitIn 0.22s cubic-bezier(0.2, 0.8, 0.2, 1)",
    "@media (prefers-reduced-motion: reduce)": { animation: "none" },
    overflow: "hidden",
    // too narrow for two views: the main one fills the page until the
    // window is wide again (the tabs stay split)
    "@media (max-width: 999px)": { display: "none" },
  },
});

/**
 * The line between the views: one straight line in the accent, from the
 * tabs to the bottom (owner, 2026-12-13). Drag to resize, double click for
 * half. The grip is wider than the line it draws.
 */
const handleClass = css({
  position: "absolute",
  insetInlineStart: 0,
  top: 0,
  bottom: 0,
  width: "8px",
  zIndex: 5,
  cursor: "col-resize",
  touchAction: "none",
  "&::before": {
    content: '""',
    position: "absolute",
    insetInlineStart: 0,
    top: 0,
    bottom: 0,
    width: "2px",
    background: "color-mix(in srgb, var(--z-accent) 55%, transparent)",
    transition: "background 0.12s ease",
  },
  "&:hover::before, &:active::before": { background: "var(--z-accent)" },
  "@media (prefers-reduced-motion: reduce)": {
    "&::before": { transition: "none" },
  },
});

const Row = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    display: "flex",
  },
});

/** The side view's channel list: the main one's look, a little narrower */
const List = styled("div", {
  base: {
    flexShrink: 0,
    width: `${LIST_WIDTH}px`,
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderInlineEnd: "1px solid var(--z-border-subtle)",
    // no account card under this list: its room at the bottom is not kept
    "--z-account-panel-space": "0px",
    "--z-update-row-space": "0px",
    "& > *": { flex: 1, minHeight: 0, width: "100% !important" },
    // the main list's frame (a rounded corner and hairlines where it meets
    // the rail) does not belong here: the edge stays one straight line
    "& > *, & > * > *": {
      borderRadius: "0 !important",
      borderTop: "none !important",
      borderInlineStart: "none !important",
    },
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
