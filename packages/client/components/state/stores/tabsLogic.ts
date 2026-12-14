/**
 * In-app tabs (P7-19): pure state logic, no Solid, no DOM.
 *
 * A tab is only an address and its own back/forward history. Nothing of a
 * background tab is drawn or kept alive: switching tabs navigates the one
 * router to the tab's address, so tabs cost a few hundred bytes each. In
 * split view a second tab is drawn beside the front one, and only then.
 */

/** Most tabs open at once (as Discord) */
export const MAX_TABS = 9;

/** Most history entries a tab remembers */
export const MAX_HISTORY = 50;

/** Longest address kept (anything longer is not one of our routes) */
const MAX_PATH = 256;

export type Tab = {
  /** Stable id (for keys and drag) */
  id: string;
  /** Addresses visited in this tab, oldest first */
  history: string[];
  /** Position of the current address in history */
  index: number;
  /** Pinned tabs stay on their address */
  pinned: boolean;
};

export type TabsState = {
  tabs: Tab[];
  /** Id of the tab in front (the main view, the router's address) */
  active: string;
  /** Split view: id of the tab shown beside the tab in front */
  split?: string;
  /** Split view: the side view has the focus (tab clicks, keys, arrows) */
  sideFocus?: boolean;
};

let counter = 0;

/** A new tab id: unique within this page, short */
export function newTabId(): string {
  counter = (counter + 1) % 1e6;
  return Date.now().toString(36) + "-" + counter.toString(36);
}

/** Current address of a tab */
export function tabPath(tab: Tab): string {
  return tab.history[tab.index] ?? "/app";
}

/** The tab in front */
export function activeTab(state: TabsState): Tab {
  return state.tabs.find((tab) => tab.id === state.active) ?? state.tabs[0];
}

/** The tab the person works in: the side one while it has the focus */
export function focusedTab(state: TabsState): Tab {
  if (state.split && state.sideFocus) {
    const side = state.tabs.find((tab) => tab.id === state.split);
    if (side) return side;
  }
  return activeTab(state);
}

/** The tab shown beside the tab in front, if the view is split */
export function splitTab(state: TabsState): Tab | undefined {
  return state.split
    ? state.tabs.find((tab) => tab.id === state.split)
    : undefined;
}

/** A split must name another open tab; otherwise the view is whole again */
function settle(state: TabsState): TabsState {
  const ok =
    state.split !== undefined &&
    state.split !== state.active &&
    state.tabs.some((tab) => tab.id === state.split);
  if (ok) return state.sideFocus ? state : { ...state, sideFocus: undefined };
  if (state.split === undefined && !state.sideFocus) return state;
  return { ...state, split: undefined, sideFocus: undefined };
}

/** One tab on one address */
export function createTabs(path: string, id = newTabId()): TabsState {
  return {
    tabs: [{ id, history: [path], index: 0, pinned: false }],
    active: id,
  };
}

/** Push an address onto a history, dropping what lay ahead */
function push(tab: Tab, path: string): Tab {
  if (tabPath(tab) === path) return tab;
  const history = [...tab.history.slice(0, tab.index + 1), path].slice(
    -MAX_HISTORY,
  );
  return { ...tab, history, index: history.length - 1 };
}

/** Replace one tab */
function replace(state: TabsState, tab: Tab): TabsState {
  return {
    ...state,
    tabs: state.tabs.map((other) => (other.id === tab.id ? tab : other)),
  };
}

export type OpenOptions = {
  /** Tab whose history the new tab copies (default: the tab in front) */
  from?: string;
  /** Leave the current tab in front (Ctrl+click) */
  background?: boolean;
  /** Id for the new tab (tests) */
  id?: string;
};

/**
 * Open a new tab on an address, at the end of the row. It starts with a copy
 * of the history of the tab it came from. At the limit nothing changes.
 */
export function openTab(
  state: TabsState,
  path: string,
  options: OpenOptions = {},
): TabsState {
  if (state.tabs.length >= MAX_TABS) return state;
  const source =
    state.tabs.find((tab) => tab.id === (options.from ?? state.active)) ??
    activeTab(state);
  const id = options.id ?? newTabId();
  const tab = push(
    {
      id,
      history: source.history.slice(0, source.index + 1),
      index: source.index,
      pinned: false,
    },
    path,
  );
  // always at the end, so tabs stand in the order they were opened
  // (owner, 2026-12-11: a new tab first in the row felt wrong)
  const tabs = [...state.tabs, tab];
  if (options.background) return { ...state, tabs };
  // in front: in the view that has the focus
  if (state.split && state.sideFocus) return { ...state, tabs, split: id };
  return settle({ ...state, tabs, active: id });
}

/**
 * Show an address in a tab that is already open: it moves there (a new
 * step in its history) and comes to the front, in the view it is in.
 */
export function showInTab(
  state: TabsState,
  id: string,
  path: string,
): TabsState {
  const tab = state.tabs.find((other) => other.id === id);
  if (!tab) return state;
  return activateTab(replace(state, push(tab, path)), id);
}

/**
 * One tab for videos (Maher, 2026-12-14): never two tabs on the video page.
 * When a change would leave two (a video opened in another tab, a copy of
 * the video tab, tabs saved before this rule), the video goes to the tab
 * that already had one and the other tab is undone: a new tab goes away, a
 * tab that moved there goes back to where it was.
 */
export function oneVideoTab(
  before: TabsState | null | undefined,
  state: TabsState,
  isVideo: (path: string) => boolean,
): TabsState {
  const videos = state.tabs.filter((tab) => isVideo(tabPath(tab)));
  if (videos.length < 2) return state;
  const old = new Map((before?.tabs ?? []).map((tab) => [tab.id, tab]));
  const hadVideo = (tab: Tab) => {
    const was = old.get(tab.id);
    return !!was && isVideo(tabPath(was));
  };
  const keep = videos.find(hadVideo) ?? videos[0];
  let next = state;
  for (const extra of videos) {
    if (extra.id === keep.id) continue;
    const path = tabPath(extra);
    const was = old.get(extra.id);
    next =
      was && !isVideo(tabPath(was))
        ? replace(next, was)
        : closeTab(next, extra.id);
    // a video asked for just now plays in the one video tab
    if (!was || tabPath(was) !== path) next = showInTab(next, keep.id, path);
  }
  return next;
}

/**
 * Close one tab. The tab in front moves to the right neighbour (or the
 * left one at the end). The last tab is never closed.
 */
export function closeTab(state: TabsState, id: string): TabsState {
  if (state.tabs.length <= 1) return state;
  const at = state.tabs.findIndex((tab) => tab.id === id);
  if (at < 0) return state;
  const tabs = state.tabs.filter((tab) => tab.id !== id);
  // split view: closing one side leaves the other one whole
  if (state.split === id) {
    return { tabs, active: state.active };
  }
  if (state.split && state.active === id) {
    return { tabs, active: state.split };
  }
  const active =
    state.active === id ? tabs[Math.min(at, tabs.length - 1)].id : state.active;
  return settle({ ...state, tabs, active });
}

/** Close every tab but this one; pinned tabs stay */
export function closeOtherTabs(state: TabsState, id: string): TabsState {
  if (!state.tabs.some((tab) => tab.id === id)) return state;
  const tabs = state.tabs.filter((tab) => tab.id === id || tab.pinned);
  const active = tabs.some((tab) => tab.id === state.active)
    ? state.active
    : id;
  return settle({ ...state, tabs, active });
}

/** Close the tabs to the right of this one; pinned tabs stay */
export function closeTabsToRight(state: TabsState, id: string): TabsState {
  const at = state.tabs.findIndex((tab) => tab.id === id);
  if (at < 0) return state;
  const tabs = state.tabs.filter((tab, i) => i <= at || tab.pinned);
  const active = tabs.some((tab) => tab.id === state.active)
    ? state.active
    : id;
  return settle({ ...state, tabs, active });
}

/**
 * Bring a tab to the front. In split view a click on either side moves the
 * focus there; any other tab takes the place of the side with the focus.
 */
export function activateTab(state: TabsState, id: string): TabsState {
  if (!state.tabs.some((tab) => tab.id === id)) return state;
  if (state.split) {
    if (id === state.active) return settle({ ...state, sideFocus: undefined });
    if (id === state.split) return { ...state, sideFocus: true };
    return state.sideFocus ? { ...state, split: id } : { ...state, active: id };
  }
  if (state.active === id) return state;
  return { ...state, active: id };
}

/**
 * Split view: show a tab beside the tab in front. Without an id: the tab
 * after the front one (or before it), or a new Home tab if it is alone.
 */
export function openSplit(
  state: TabsState,
  id?: string,
  newId?: string,
): TabsState {
  const at = state.tabs.findIndex((tab) => tab.id === state.active);
  if (id !== undefined) {
    if (!state.tabs.some((tab) => tab.id === id)) return state;
    if (id !== state.active) return { ...state, split: id, sideFocus: true };
    // the front tab goes to the side; its neighbour takes the main view
    const main = state.tabs[at + 1] ?? state.tabs[at - 1];
    return main ? splitPair(state, main.id, id) : state;
  }
  const other = state.tabs[at + 1] ?? state.tabs[at - 1];
  if (other) return { ...state, split: other.id, sideFocus: true };
  if (state.tabs.length >= MAX_TABS) return state;
  const opened = openTab(state, "/app", { background: true, id: newId });
  return {
    ...opened,
    split: opened.tabs[opened.tabs.length - 1].id,
    sideFocus: true,
  };
}

/** Split view: this tab in the main view and that one beside it */
export function splitPair(
  state: TabsState,
  main: string,
  side: string,
): TabsState {
  const has = (id: string) => state.tabs.some((tab) => tab.id === id);
  if (main === side || !has(main) || !has(side)) return state;
  return { ...state, active: main, split: side, sideFocus: true };
}

/** Split view off: the tab in front fills the window again */
export function closeSplit(state: TabsState): TabsState {
  return settle({ ...state, split: undefined, sideFocus: undefined });
}

/** Split view: the two sides change places */
export function swapSplit(state: TabsState): TabsState {
  if (!state.split) return state;
  return {
    ...state,
    active: state.split,
    split: state.active,
    sideFocus: state.sideFocus ? undefined : true,
  };
}

/** Split view: the focus moves to the main (false) or side (true) view */
export function focusSide(state: TabsState, side: boolean): TabsState {
  if (!state.split || !!state.sideFocus === side) return state;
  return { ...state, sideFocus: side || undefined };
}

/** Bring the tab at a position (0-based) to the front */
export function activateTabAt(state: TabsState, index: number): TabsState {
  const tab = state.tabs[index];
  return tab ? activateTab(state, tab.id) : state;
}

/** Next (+1) or previous (-1) tab, wrapping around */
export function cycleTab(state: TabsState, step: 1 | -1): TabsState {
  const at = state.tabs.findIndex((tab) => tab.id === state.active);
  const n = state.tabs.length;
  return activateTabAt(state, (((at + step) % n) + n) % n);
}

/** Move a tab to another position (drag) */
export function moveTab(state: TabsState, id: string, to: number): TabsState {
  const from = state.tabs.findIndex((tab) => tab.id === id);
  if (from < 0) return state;
  const target = Math.max(0, Math.min(state.tabs.length - 1, to));
  if (from === target) return state;
  const tabs = [...state.tabs];
  const [tab] = tabs.splice(from, 1);
  tabs.splice(target, 0, tab);
  return { ...state, tabs };
}

/** Pin or unpin a tab */
export function togglePin(state: TabsState, id: string): TabsState {
  const tab = state.tabs.find((other) => other.id === id);
  return tab ? replace(state, { ...tab, pinned: !tab.pinned }) : state;
}

/**
 * The router moved to an address while this tab was in front. A pinned tab
 * stays where it is and the address opens in a new tab instead; with all
 * tabs open, the pinned tab is unpinned and moves. Going back or forward
 * one step follows the tab's own history.
 */
export function navigated(
  state: TabsState,
  path: string,
  newId?: string,
): TabsState {
  return moved(state, activeTab(state), path, false, newId);
}

/** Split view: the side view moved to an address (as navigated) */
export function navigatedSide(
  state: TabsState,
  path: string,
  newId?: string,
): TabsState {
  const tab = splitTab(state);
  return tab ? moved(state, tab, path, true, newId) : state;
}

function moved(
  state: TabsState,
  tab: Tab,
  path: string,
  side: boolean,
  newId?: string,
): TabsState {
  if (tabPath(tab) === path) return state;

  if (tab.pinned) {
    if (state.tabs.length < MAX_TABS) {
      const id = newId ?? newTabId();
      const opened = openTab(state, path, {
        from: tab.id,
        id,
        background: true,
      });
      return side
        ? { ...opened, split: id }
        : settle({ ...opened, active: id });
    }
    return replace(state, push({ ...tab, pinned: false }, path));
  }

  if (tab.history[tab.index - 1] === path) {
    return replace(state, { ...tab, index: tab.index - 1 });
  }
  if (tab.history[tab.index + 1] === path) {
    return replace(state, { ...tab, index: tab.index + 1 });
  }
  return replace(state, push(tab, path));
}

/** Whether the tab with the focus can go back / forward in its own history */
export function canGo(state: TabsState, step: 1 | -1): boolean {
  const tab = focusedTab(state);
  const to = tab.index + step;
  return to >= 0 && to < tab.history.length;
}

/** Step the tab with the focus back (-1) or forward (+1) in its history */
export function go(state: TabsState, step: 1 | -1): TabsState {
  if (!canGo(state, step)) return state;
  const tab = focusedTab(state);
  return replace(state, { ...tab, index: tab.index + step });
}

/** Whether a string is an address we keep */
function isPath(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    value.length <= MAX_PATH
  );
}

/**
 * Validate saved tabs (restore after a restart). Anything broken is
 * dropped; with nothing left, undefined.
 */
export function cleanTabs(input: unknown): TabsState | undefined {
  if (!input || typeof input !== "object") return undefined;
  const raw = input as Partial<TabsState>;
  if (!Array.isArray(raw.tabs)) return undefined;

  const seen = new Set<string>();
  const tabs: Tab[] = [];
  for (const item of raw.tabs) {
    if (tabs.length >= MAX_TABS) break;
    if (!item || typeof item !== "object") continue;
    const tab = item as Partial<Tab>;
    if (typeof tab.id !== "string" || !tab.id || tab.id.length > 40) continue;
    if (seen.has(tab.id)) continue;
    const history = (Array.isArray(tab.history) ? tab.history : [])
      .filter(isPath)
      .slice(-MAX_HISTORY);
    if (!history.length) continue;
    const index =
      typeof tab.index === "number" &&
      Number.isInteger(tab.index) &&
      tab.index >= 0 &&
      tab.index < history.length
        ? tab.index
        : history.length - 1;
    seen.add(tab.id);
    tabs.push({ id: tab.id, history, index, pinned: tab.pinned === true });
  }

  if (!tabs.length) return undefined;
  const active =
    typeof raw.active === "string" && seen.has(raw.active)
      ? raw.active
      : tabs[0].id;
  return settle({
    tabs,
    active,
    split: typeof raw.split === "string" ? raw.split : undefined,
    sideFocus: raw.sideFocus === true || undefined,
  });
}

/**
 * A closed tab brought back (Discord, browsers: reopen closed tab), with
 * its history, in the place it had, in front
 */
export function reopenTab(state: TabsState, tab: Tab, at: number): TabsState {
  if (
    state.tabs.length >= MAX_TABS ||
    state.tabs.some((other) => other.id === tab.id)
  )
    return state;
  const tabs = [...state.tabs];
  tabs.splice(Math.max(0, Math.min(at, tabs.length)), 0, tab);
  return settle({ ...state, tabs, active: tab.id });
}

/** A copy of a tab (same place and history) right after it, in front */
export function duplicateTab(state: TabsState, id: string): TabsState {
  if (state.tabs.length >= MAX_TABS) return state;
  const at = state.tabs.findIndex((tab) => tab.id === id);
  if (at < 0) return state;
  const copy: Tab = { ...state.tabs[at], id: newTabId(), pinned: false };
  const tabs = [...state.tabs];
  tabs.splice(at + 1, 0, copy);
  return settle({ ...state, tabs, active: copy.id });
}
