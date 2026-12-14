import {
  Accessor,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  untrack,
  useContext,
} from "solid-js";

import { devicePlatform, shortcutFor } from "@revolt/keybinds/active";
import { useModals } from "@revolt/modal";
import { useLocation, useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { tabbablePath } from "@revolt/state/stores/tabPlace";
import { tabKeyFor, tabShortcut } from "@revolt/state/stores/tabsKeys";
import {
  type Tab,
  MAX_TABS,
  TabsState,
  activateTab,
  activateTabAt,
  activeTab,
  canGo,
  closeOtherTabs,
  closeSplit,
  closeTab,
  closeTabsToRight,
  createTabs,
  cycleTab,
  duplicateTab,
  focusSide,
  focusedTab,
  go,
  moveTab,
  navigated,
  navigatedSide,
  oneVideoTab,
  openSplit,
  openTab,
  reopenTab,
  showInTab,
  splitPair,
  splitTab,
  swapSplit,
  tabPath,
  togglePin,
} from "@revolt/state/stores/tabsLogic";
import { isVideoAddress } from "@revolt/state/stores/videoPlace";

/**
 * In-app tabs (P7-19). Off unless the user turns them on (Settings →
 * Advanced); then nothing here listens, draws or stores anything.
 *
 * A tab is an address and its history. Only the tab in front is drawn: the
 * one router shows its address. Switching tabs is a navigation, so a
 * background tab costs a few hundred bytes, never a drawn page or a WebView.
 * Split view draws one more tab beside it (its own small router), and only
 * while the person keeps the view split.
 */
export type TabsController = {
  /** The user turned tabs on */
  enabled: Accessor<boolean>;
  /** The tabs (null while off) */
  tabs: Accessor<TabsState | null>;
  /** The bar shows (whenever tabs are on) */
  barVisible: Accessor<boolean>;
  /** All nine tabs are open */
  full: Accessor<boolean>;
  activate(id: string): void;
  close(id: string): void;
  closeOthers(id: string): void;
  closeRight(id: string): void;
  pin(id: string): void;
  move(id: string, to: number): void;
  /** A new tab on Home (the + button) */
  openHome(): void;
  /** A new tab in front on one of the app's places (false: all nine open) */
  openPath(path: string): boolean;
  /** A tab was closed in this run, and there is room to bring it back */
  canReopen: Accessor<boolean>;
  /** The last closed tab back, with its history, where it was */
  reopen(): void;
  /** A copy of a tab right after it */
  duplicate(id: string): void;
  /** The tab in front can go back (-1) / forward (+1) in its own history */
  canGo(step: 1 | -1): boolean;
  /** Back (-1) or forward (+1) in the history of the tab in front */
  go(step: 1 | -1): void;
  /** The quick switcher (search) */
  search(): void;
  /** Split view: this tab (or the next one) beside the tab in front */
  split(id?: string): void;
  /** Split view: main and side named (a tab dragged into the page) */
  splitPair(main: string, side: string): void;
  /** Split view off */
  closeSplit(): void;
  /** Split view: the two sides change places */
  swap(): void;
  /** Split view: the focus to the side (true) or main (false) view */
  focus(side: boolean): void;
  /** Split view: the side view moved to an address */
  sideNavigated(path: string): void;
};

const [current, setCurrent] = createSignal<TabsController>();

/** How many closed tabs can be brought back */
const MAX_CLOSED = 10;

/**
 * Split view: the place in the sidebar where the side view puts its own
 * channel list while it has the focus (Sidebar.tsx sets it)
 */
/**
 * Split view: what the side view keeps for itself. Inside it, the header's
 * sidebar button shows or hides the side view's own channel list, never
 * the app's.
 */
export type SideView = {
  listOpen: () => boolean;
  toggleList: () => void;
};
export const SideViewContext = createContext<SideView>();
/** The side view's own state, inside the side view (else undefined) */
export const useSideView = () => useContext(SideViewContext);

/** Two views fit side by side (as SplitSide's own rule) */
const wideQuery =
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(min-width: 1000px)")
    : undefined;
const [wide, setWide] = createSignal(wideQuery?.matches ?? true);
wideQuery?.addEventListener("change", () => setWide(wideQuery.matches));

/**
 * Split view is on screen and the side view has the focus: the sidebar
 * (servers, channels) belongs to it
 */
export function sideHasFocus(): boolean {
  const value = current()?.tabs();
  return !!value?.split && !!value.sideFocus && wide();
}

/**
 * The tabs, while the app's frame is drawn (TabsWorker runs there); the
 * sign-in pages and the docs have none
 */
export function useTabs(): TabsController | undefined {
  return current();
}

const isNative = typeof window !== "undefined" && !!window.native;

/** The tabs of this page: run once, by the app's frame */
export function TabsWorker(props: {
  /** The app has loaded: the bar shows with it, never over the loading screen */
  ready: () => boolean;
}) {
  const state = useState();
  const location = useLocation();
  const navigate = useNavigate();
  const modals = useModals();

  const enabled = () => state.settings.getValue("advanced:tabs") === true;
  const [tabs, setTabs] = createSignal<TabsState | null>(null);
  let restored = false;

  /**
   * New tabs, kept to one video tab (oneVideoTab). A change the rule had to
   * undo moves the router too, as one that shows a tab does.
   */
  function put(wanted: TabsState, follow = false) {
    const next = oneVideoTab(untrack(tabs), wanted, isVideoAddress);
    setTabs(next);
    if (!follow && next === wanted) return;
    const path = tabPath(activeTab(next));
    if (path !== untrack(() => location.pathname)) navigate(path);
  }

  /** Show the tab in front: the router goes to its address */
  function show(next: TabsState) {
    put(next, true);
  }

  // turned on: the saved tabs come back once per page (or one tab on the
  // current place); turned off: the tabs and their copy on disk go
  createEffect(
    on(enabled, (on) => {
      if (!on) {
        setTabs(null);
        if (untrack(() => state.tabs.saved)) state.tabs.save(null);
        return;
      }
      const here = untrack(() => location.pathname);
      const saved = restored ? null : untrack(() => state.tabs.saved);
      restored = true;
      if (!saved) return put(createTabs(here));

      // the app opened on its start page: back to the tab in front. Opened
      // on a place (a link): that tab, or the place in the tab in front
      const same = saved.tabs.find((tab) => tabPath(tab) === here);
      if (same) put(activateTab(saved, same.id));
      else if (here === "/" || here === "/app") show(saved);
      else put(navigated(saved, here));
    }),
  );

  // every move of the router lands in the tab in front (a pinned tab opens
  // a new one instead)
  createEffect(
    on(
      () => location.pathname,
      (path) => {
        const current = untrack(tabs);
        if (!current) return;
        // the main view moved (a link in it, the quick switcher): the focus
        // goes with it
        const next = navigated(current, path);
        if (next === current) return;
        put(next.split && next.sideFocus ? focusSide(next, false) : next);
      },
      { defer: true },
    ),
  );

  // saved on this device as they change (the store writes after a pause)
  createEffect(
    on(
      tabs,
      (value) => {
        if (value) state.tabs.save(value);
      },
      { defer: true },
    ),
  );

  /**
   * Tabs closed in this run of the app, newest last (reopen closed tab, as
   * in Discord and browsers): each with the place it had in the row
   */
  const [closed, setClosed] = createSignal<{ tab: Tab; at: number }[]>([]);
  const update = (change: (current: TabsState) => TabsState) => {
    const current = tabs();
    if (!current) return;
    const next = change(current);
    const kept = new Set(next.tabs.map((tab) => tab.id));
    const gone = current.tabs
      .map((tab, at) => ({ tab, at }))
      .filter(({ tab }) => !kept.has(tab.id));
    if (gone.length) setClosed((list) => [...list, ...gone].slice(-MAX_CLOSED));
    show(next);
  };
  const reopen = () => {
    const last = closed().at(-1);
    const current = tabs();
    if (!last || !current || current.tabs.length >= MAX_TABS) return;
    setClosed((list) => list.slice(0, -1));
    show(reopenTab(current, last.tab, last.at));
  };

  // Ctrl+click (Command+click) on a place opens it in a background tab.
  // Heard first (capture), so neither the router nor the link's own click
  // handler acts on it.
  const onClick = (event: MouseEvent) => {
    const current = tabs();
    if (!current || event.button !== 0 || event.altKey || event.shiftKey)
      return;
    const mod = devicePlatform() === "mac" ? event.metaKey : event.ctrlKey;
    const link = (event.target as Element | null)?.closest?.("a[href]");
    const path =
      link && tabbablePath(link.getAttribute("href")!, window.location.origin);
    if (!path) return;
    if (!mod) {
      // split view, the side has the focus: a place picked outside it (the
      // server list, the channel list) opens there, not in the main view
      if (
        current.split &&
        current.sideFocus &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.defaultPrevented &&
        !link!.closest("[data-split-side]")
      ) {
        event.preventDefault();
        put(navigatedSide(current, path));
      }
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    // all nine open: nothing opens (the + button says so)
    put(openTab(current, path, { background: true }));
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const current = tabs();
    if (!current || event.repeat) return;
    // the tab shortcuts of the shortcuts screen (each can be changed)
    const id = shortcutFor(event);
    const own = id?.startsWith("tab_") ? tabShortcut(id) : undefined;
    // else the desktop app's browser-like keys; another shortcut of the
    // person's own on these keys wins
    const key =
      own ?? (id ? undefined : tabKeyFor(event, devicePlatform(), isNative));
    if (!key) return;
    if (modals.isOpen()) return;
    event.preventDefault();
    event.stopPropagation();
    switch (key.type) {
      case "new": {
        // a copy of this tab, with the quick switcher to pick the place
        if (current.tabs.length >= MAX_TABS) return;
        const from = focusedTab(current);
        show(openTab(current, tabPath(from), { from: from.id }));
        modals.openModal({ type: "quick_switcher" });
        return;
      }
      case "close":
        return update((s) => closeTab(s, focusedTab(s).id));
      case "pin":
        return update((s) => togglePin(s, focusedTab(s).id));
      case "reopen":
        return reopen();
      case "duplicate":
        return update((s) => duplicateTab(s, focusedTab(s).id));
      case "cycle":
        return update((s) => cycleTab(s, key.step));
      case "position":
        return update((s) => activateTabAt(s, key.index));
      case "split":
        // open split view with the next tab, or close it
        if (current.split) return update((s) => closeSplit(s));
        return update((s) => openSplit(s));
      case "split_focus":
        if (!current.split) return;
        return update((s) => focusSide(s, !s.sideFocus));
      case "swap":
        if (!current.split) return;
        return update((s) => swapSplit(s));
    }
  };

  // split view: the side pressed on gets the focus (tab clicks, keys and
  // the arrows act on it)
  const onPointerDown = (event: PointerEvent) => {
    const current = tabs();
    if (!current?.split) return;
    const target = event.target as Element | null;
    if (target?.closest?.("[data-split-side]"))
      update((s) => focusSide(s, true));
    // the main view: the page beside it (the side view lies in the same box)
    // the page and the main view's own channel list belong to the main view
    else if (target?.closest?.(".app_body, [data-main-list]"))
      update((s) => focusSide(s, false));
  };

  createEffect(() => {
    if (!tabs()) return;
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("pointerdown", onPointerDown, true);
    onCleanup(() => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
    });
  });

  const full = createMemo(() => (tabs()?.tabs.length ?? 0) >= MAX_TABS);
  // on: the bar shows, as Discord's, with one tab too (arrows, search, +)
  const barVisible = createMemo(() => !!tabs() && props.ready());

  const controller: TabsController = {
    enabled,
    tabs,
    barVisible,
    full,
    activate: (id) => update((s) => activateTab(s, id)),
    close: (id) => update((s) => closeTab(s, id)),
    closeOthers: (id) => update((s) => closeOtherTabs(s, id)),
    closeRight: (id) => update((s) => closeTabsToRight(s, id)),
    pin: (id) => update((s) => togglePin(s, id)),
    move: (id, to) => update((s) => moveTab(s, id, to)),
    openHome: () => update((s) => openTab(s, "/app")),
    openPath: (path) => {
      const current = tabs();
      if (!current) return false;
      // one video at a time (Maher, 2026-12-14): another video goes to the
      // tab that already shows one, never to a second tab beside it
      const video = isVideoAddress(path)
        ? current.tabs.find((tab) => isVideoAddress(tabPath(tab)))
        : undefined;
      if (video) {
        update((s) => showInTab(s, video.id, path));
        return true;
      }
      if (current.tabs.length >= MAX_TABS) return false;
      update((s) => openTab(s, path));
      return true;
    },
    canReopen: () => closed().length > 0 && !full(),
    reopen,
    duplicate: (id) => update((s) => duplicateTab(s, id)),
    canGo: (step) => {
      const value = tabs();
      return !!value && canGo(value, step);
    },
    go: (step) => update((s) => go(s, step)),
    search: () => {
      if (!modals.isOpen()) modals.openModal({ type: "quick_switcher" });
    },
    split: (id) => update((s) => openSplit(s, id)),
    splitPair: (main, side) => update((s) => splitPair(s, main, side)),
    closeSplit: () => update(closeSplit),
    swap: () => update(swapSplit),
    focus: (side) => update((s) => focusSide(s, side)),
    sideNavigated: (path) => {
      const current = tabs();
      if (current && splitTab(current)) put(navigatedSide(current, path));
    },
  };

  setCurrent(controller);
  onCleanup(() => setCurrent(undefined));
  return null;
}
