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

import { usePlaceLabel } from "@revolt/app/interface/desktop/placeLabel";
import { useTabs } from "@revolt/app/interface/desktop/tabs/TabsContext";
import { NarrowLayout } from "@revolt/common";
import { lazy } from "@revolt/common/lib/lazyPart";
import { tabbablePath } from "@revolt/state/stores/tabPlace";
import { splitTab, tabPath } from "@revolt/state/stores/tabsLogic";
import { Avatar } from "@revolt/ui";
import { PageBoundary } from "@revolt/ui/components/utils/PageBoundary";
import { Icon } from "@revolt/ui/icons/Icon";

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

const sideRoutes = () => (
  <>
    <Route path="/discover/*" component={Discover} />
    <Route path="/designs/*" component={Designs} />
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

/** Width of the side view, as a share of the page (kept while the app runs) */
const [share, setShare] = createSignal(0.5);
/** Narrowest either side may become (px) */
const MIN_SIDE = 340;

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
      const clamped = Math.max(MIN_SIDE, Math.min(r.width - MIN_SIDE, width));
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
      data-focused={focused()}
      style={{ "flex-basis": `${share() * 100}%` }}
    >
      <div
        class={handleClass}
        role="separator"
        aria-orientation="vertical"
        onPointerDown={startResize}
        onDblClick={() => setShare(0.5)}
      />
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
  const placeLabel = usePlaceLabel();
  const { t } = useLingui();
  const label = createMemo(() => placeLabel(location.pathname, true));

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

  return (
    <>
      <Head>
        <span class={pictureClass}>
          <Show
            when={label().image !== undefined || !label().icon}
            fallback={<Icon name={label().icon!} size={16} />}
          >
            <Avatar
              size={18}
              src={label().image}
              fallback={label().name}
              shape={label().serverName ? "rounded-square" : "circle"}
            />
          </Show>
        </span>
        <span class={nameClass}>{label().name}</span>
        <button
          class={headButton}
          type="button"
          aria-label={t`Swap sides`}
          title={t`Swap sides`}
          onClick={() => tabs.swap()}
        >
          <Icon name="arrows-left-right" size={16} />
        </button>
        <button
          class={headButton}
          type="button"
          aria-label={t`Close split view`}
          title={t`Close split view`}
          onClick={() => tabs.closeSplit()}
        >
          <Icon name="x" size={16} />
        </button>
      </Head>
      <Page>
        <PageBoundary resetKey={() => location.pathname}>
          {props.children}
        </PageBoundary>
      </Page>
    </>
  );
}

const SideBox = styled("div", {
  base: {
    position: "relative",
    flexGrow: 0,
    flexShrink: 0,
    minWidth: `${MIN_SIDE}px`,
    maxWidth: `calc(100% - ${MIN_SIDE}px)`,
    display: "flex",
    flexDirection: "column",
    minHeight: 0,
    borderInlineStart: "1px solid var(--z-border-subtle)",
    background: "var(--z-bg-shell, var(--z-bg-chat))",
    animation: "zTabIn 0.16s ease-out",
    transformOrigin: "right",
    "@media (prefers-reduced-motion: reduce)": { animation: "none" },
    overflow: "hidden",
    // too narrow for two views: the main one fills the page until the
    // window is wide again (the tabs stay split)
    "@media (max-width: 999px)": { display: "none" },
  },
});

/** The line between the views: drag to resize, double click for half */
const handleClass = css({
  position: "absolute",
  insetInlineStart: "-4px",
  top: 0,
  bottom: 0,
  width: "8px",
  zIndex: 5,
  cursor: "col-resize",
  touchAction: "none",
  _hover: {
    background:
      "linear-gradient(to right, transparent 3px, var(--z-accent) 3px, var(--z-accent) 5px, transparent 5px)",
  },
});

const Head = styled("div", {
  base: {
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    gap: "8px",
    height: "32px",
    paddingInline: "12px 6px",
    borderBottom: "1px solid var(--z-border-subtle)",
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--z-fg-secondary)",
    // the view the person works in: its name in full colour, an accent line
    "[data-focused='true'] > &": {
      color: "var(--z-fg-primary)",
      boxShadow: "inset 0 -2px 0 var(--z-accent)",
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

const pictureClass = css({
  flexShrink: 0,
  display: "grid",
  placeItems: "center",
  width: "18px",
  height: "18px",
  "--z-icon-color": "currentColor",
});

const nameClass = css({
  flex: 1,
  minWidth: 0,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
});

const headButton = css({
  all: "unset",
  position: "relative",
  boxSizing: "border-box",
  flexShrink: 0,
  display: "grid",
  placeItems: "center",
  width: "24px",
  height: "24px",
  borderRadius: "6px",
  color: "var(--z-fg-secondary)",
  "--z-icon-color": "currentColor",
  cursor: "pointer",
  _hover: { background: "var(--z-nav-hover)", color: "var(--z-fg-primary)" },
  "&:focus-visible": { outline: "2px solid var(--z-accent)" },
});
