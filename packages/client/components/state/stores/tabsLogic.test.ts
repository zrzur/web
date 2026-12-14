import { describe, expect, it } from "vitest";

import { tabPlace, tabbablePath } from "./tabPlace";
import {
  MAX_HISTORY,
  MAX_TABS,
  TabsState,
  activateTab,
  activateTabAt,
  activeTab,
  canGo,
  cleanTabs,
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
} from "./tabsLogic";

const ids = (state: TabsState) => state.tabs.map((tab) => tab.id);
const paths = (state: TabsState) => state.tabs.map(tabPath);

/** a state with tabs a, b, c … on /a, /b, /c … (a in front) */
function make(n: number): TabsState {
  let state = createTabs("/a", "a");
  for (let i = 1; i < n; i++) {
    const id = String.fromCharCode(97 + i);
    state = openTab(state, "/" + id, {
      id,
      from: ids(state)[i - 1],
      background: true,
    });
  }
  return state;
}

describe("tabs: open", () => {
  it("opens after the source tab and copies its history", () => {
    let state = createTabs("/app", "a");
    state = navigated(state, "/friends");
    state = openTab(state, "/channel/x", { id: "b" });
    expect(ids(state)).toEqual(["a", "b"]);
    expect(state.active).toBe("b");
    expect(activeTab(state).history).toEqual([
      "/app",
      "/friends",
      "/channel/x",
    ]);
    // the source's own history is untouched
    expect(state.tabs[0].history).toEqual(["/app", "/friends"]);
  });

  it("opens in the background (Ctrl+click) without changing the front", () => {
    const state = openTab(createTabs("/app", "a"), "/channel/x", {
      id: "b",
      background: true,
    });
    expect(state.active).toBe("a");
    expect(paths(state)).toEqual(["/app", "/channel/x"]);
  });

  it("adds at the end, in the order opened, whatever the source", () => {
    let state = openTab(make(3), "/z", {
      id: "z",
      from: "a",
      background: true,
    });
    state = openTab(state, "/y", { id: "y", from: "a", background: true });
    expect(ids(state)).toEqual(["a", "b", "c", "z", "y"]);
  });

  it("stops at nine tabs", () => {
    const full = make(MAX_TABS);
    expect(full.tabs).toHaveLength(9);
    expect(openTab(full, "/more")).toBe(full);
  });
});

describe("tabs: close", () => {
  it("never closes the last tab", () => {
    const state = createTabs("/app", "a");
    expect(closeTab(state, "a")).toBe(state);
  });

  it("moves the front to the right neighbour, or left at the end", () => {
    let state = activateTabAt(make(3), 1);
    state = closeTab(state, "b");
    expect(ids(state)).toEqual(["a", "c"]);
    expect(state.active).toBe("c");
    state = closeTab(state, "c");
    expect(state.active).toBe("a");
  });

  it("closing a background tab keeps the front", () => {
    const state = closeTab(make(3), "c");
    expect(state.active).toBe("a");
  });

  it("close other tabs and close to the right skip pinned tabs", () => {
    let state = togglePin(make(5), "a");
    state = togglePin(state, "e");
    expect(ids(closeOtherTabs(state, "c"))).toEqual(["a", "c", "e"]);
    expect(ids(closeTabsToRight(state, "b"))).toEqual(["a", "b", "e"]);
  });

  it("brings the kept tab to the front when the front was closed", () => {
    const state = activateTabAt(make(4), 3);
    expect(closeTabsToRight(state, "b").active).toBe("b");
    expect(closeOtherTabs(state, "a").active).toBe("a");
  });
});

describe("tabs: switch and reorder", () => {
  it("jumps by position and ignores empty positions", () => {
    const state = make(3);
    expect(activateTabAt(state, 2).active).toBe("c");
    expect(activateTabAt(state, 7)).toBe(state);
  });

  it("cycles both ways and wraps around", () => {
    let state = make(3);
    state = cycleTab(state, -1);
    expect(state.active).toBe("c");
    state = cycleTab(state, 1);
    expect(state.active).toBe("a");
    state = cycleTab(state, 1);
    expect(state.active).toBe("b");
  });

  it("moves a tab by drag, clamped to the ends", () => {
    expect(ids(moveTab(make(4), "a", 2))).toEqual(["b", "c", "a", "d"]);
    expect(ids(moveTab(make(4), "d", -5))).toEqual(["d", "a", "b", "c"]);
  });
});

describe("tabs: history", () => {
  it("each tab keeps its own history", () => {
    let state = make(2);
    state = navigated(state, "/a2");
    state = activateTabAt(state, 1);
    state = navigated(state, "/b2");
    expect(state.tabs[0].history).toEqual(["/a", "/a2"]);
    expect(state.tabs[1].history.slice(-2)).toEqual(["/b", "/b2"]);
  });

  it("goes back and forward, and a new address drops what lay ahead", () => {
    let state = createTabs("/1", "a");
    state = navigated(state, "/2");
    state = navigated(state, "/3");
    expect(canGo(state, 1)).toBe(false);
    state = go(state, -1);
    expect(tabPath(activeTab(state))).toBe("/2");
    expect(canGo(state, 1)).toBe(true);
    state = navigated(state, "/4");
    expect(activeTab(state).history).toEqual(["/1", "/2", "/4"]);
    expect(go(createTabs("/x"), -1).tabs[0].index).toBe(0);
  });

  it("follows one step of the router's own back and forward", () => {
    let state = createTabs("/1", "a");
    state = navigated(state, "/2");
    state = navigated(state, "/1");
    expect(activeTab(state)).toMatchObject({ history: ["/1", "/2"], index: 0 });
    state = navigated(state, "/2");
    expect(activeTab(state).index).toBe(1);
  });

  it("ignores the same address and caps the history", () => {
    let state = createTabs("/0", "a");
    expect(navigated(state, "/0")).toBe(state);
    for (let i = 1; i < MAX_HISTORY + 20; i++)
      state = navigated(state, "/" + i);
    expect(activeTab(state).history).toHaveLength(MAX_HISTORY);
  });
});

describe("tabs: pin", () => {
  it("a pinned tab stays and the new address opens a tab", () => {
    let state = togglePin(createTabs("/home", "a"), "a");
    state = navigated(state, "/channel/x", "b");
    expect(paths(state)).toEqual(["/home", "/channel/x"]);
    expect(state.active).toBe("b");
    expect(state.tabs[0].pinned).toBe(true);
    expect(state.tabs[1].pinned).toBe(false);
  });

  it("with nine tabs the pinned tab is unpinned and moves", () => {
    let state = togglePin(make(MAX_TABS), "a");
    state = navigated(state, "/elsewhere");
    expect(state.tabs).toHaveLength(MAX_TABS);
    expect(state.tabs[0]).toMatchObject({ pinned: false });
    expect(tabPath(state.tabs[0])).toBe("/elsewhere");
  });

  it("toggles", () => {
    const state = togglePin(togglePin(make(2), "b"), "b");
    expect(state.tabs[1].pinned).toBe(false);
  });
});

describe("tabs: restore", () => {
  it("round-trips through JSON", () => {
    const state = togglePin(navigated(make(3), "/a2"), "b");
    expect(cleanTabs(JSON.parse(JSON.stringify(state)))).toEqual(state);
  });

  it("drops broken tabs and foreign addresses, fixes the front", () => {
    const restored = cleanTabs({
      active: "gone",
      tabs: [
        null,
        { id: "x", history: ["https://evil.example", "//evil"], index: 0 },
        { id: "a", history: ["/app", 5, "/friends"], index: 9, pinned: "yes" },
        { id: "a", history: ["/dup"], index: 0 },
        { id: "b", history: ["/channel/1"], index: 0, pinned: true },
      ],
    });
    expect(restored).toEqual({
      active: "a",
      tabs: [
        { id: "a", history: ["/app", "/friends"], index: 1, pinned: false },
        { id: "b", history: ["/channel/1"], index: 0, pinned: true },
      ],
    });
  });

  it("keeps at most nine tabs and gives up on nothing usable", () => {
    const many = {
      active: "t0",
      tabs: Array.from({ length: 15 }, (_, i) => ({
        id: "t" + i,
        history: ["/" + i],
        index: 0,
      })),
    };
    expect(cleanTabs(many)?.tabs).toHaveLength(MAX_TABS);
    expect(cleanTabs({ tabs: [] })).toBeUndefined();
    expect(cleanTabs("junk")).toBeUndefined();
    expect(cleanTabs(undefined)).toBeUndefined();
  });
});

describe("tabs: places", () => {
  const S = "01HZZZZZZZZZZZZZZZZZZZZZZA";
  const C = "01HZZZZZZZZZZZZZZZZZZZZZZB";
  const origin = "https://app.zrzur.com";

  it("reads the place of an address", () => {
    expect(tabPlace(`/server/${S}/channel/${C}`)).toEqual({
      kind: "channel",
      serverId: S,
      channelId: C,
    });
    expect(tabPlace(`/channel/${C}/abc`)).toEqual({
      kind: "channel",
      channelId: C,
    });
    expect(tabPlace(`/server/${S}/events`)).toEqual({
      kind: "server",
      serverId: S,
    });
    expect(tabPlace("/friends")).toEqual({ kind: "friends" });
    expect(tabPlace("/app")).toEqual({ kind: "home" });
    expect(tabPlace("/discover")).toEqual({ kind: "other", path: "/discover" });
  });

  it("opens only our own places from a link", () => {
    expect(tabbablePath(`/channel/${C}`, origin)).toBe(`/channel/${C}`);
    expect(tabbablePath(`${origin}/server/${S}`, origin)).toBe(`/server/${S}`);
    expect(tabbablePath(`https://evil.example/channel/${C}`, origin)).toBe(
      undefined,
    );
    expect(tabbablePath("/settings/account", origin)).toBeUndefined();
    expect(tabbablePath("/invite-dialog/abc", origin)).toBeUndefined();
  });
});

describe("tabs: one video tab", () => {
  it("a second video goes to the tab already on one, in front", () => {
    let state = make(3);
    state = showInTab(state, "c", "/video/kick/x");
    state = activateTab(state, "a");
    // another video: the same tab, one step further, in front again
    state = showInTab(state, "c", "/video/youtube/y");
    expect(ids(state)).toEqual(["a", "b", "c"]);
    expect(state.active).toBe("c");
    expect(paths(state)[2]).toBe("/video/youtube/y");
    expect(tabPath({ ...state.tabs[2], index: state.tabs[2].index - 1 })).toBe(
      "/video/kick/x",
    );
    expect(showInTab(state, "z", "/video/kick/x")).toBe(state);
  });

  it("in split view the video side takes it and gets the focus", () => {
    let state = openSplit(make(3), "c");
    state = showInTab(state, "c", "/video/kick/x");
    state = focusSide(state, false);
    state = showInTab(state, "c", "/video/youtube/y");
    expect([state.active, state.split, state.sideFocus]).toEqual([
      "a",
      "c",
      true,
    ]);
    expect(tabPath(splitTab(state)!)).toBe("/video/youtube/y");
  });
});

describe("tabs: never two video tabs", () => {
  const isVideo = (path: string) => /^\/video(\/|$)/.test(path);
  const withVideo = () => showInTab(make(3), "c", "/video/kick/x");

  it("a video opened in another tab goes to the video tab", () => {
    const before = activateTab(withVideo(), "a");
    const moved = navigated(before, "/video/youtube/y");
    const state = oneVideoTab(before, moved, isVideo);
    expect(paths(state)).toEqual(["/a", "/b", "/video/youtube/y"]);
    expect(state.active).toBe("c");
  });

  it("a copy of the video tab does not stay", () => {
    const before = withVideo();
    const state = oneVideoTab(before, duplicateTab(before, "c"), isVideo);
    expect(ids(state)).toEqual(["a", "b", "c"]);
    expect(state.active).toBe("c");
  });

  it("a new tab on a video goes away, its video plays in the video tab", () => {
    const before = activateTab(withVideo(), "a");
    const opened = openTab(before, "/video/youtube/y", { id: "n" });
    const state = oneVideoTab(before, opened, isVideo);
    expect(ids(state)).toEqual(["a", "b", "c"]);
    expect(tabPath(state.tabs[2])).toBe("/video/youtube/y");
    expect(state.active).toBe("c");
  });

  it("tabs saved with two video tabs come back with one", () => {
    let saved = withVideo();
    saved = showInTab(saved, "b", "/video/youtube/y");
    const state = oneVideoTab(null, saved, isVideo);
    expect(state.tabs.filter((tab) => isVideo(tabPath(tab)))).toHaveLength(1);
  });

  it("one video tab, or none, changes nothing", () => {
    const state = withVideo();
    expect(oneVideoTab(make(3), state, isVideo)).toBe(state);
    expect(oneVideoTab(null, make(3), isVideo)).toEqual(make(3));
  });
});

describe("tabs: split view", () => {
  it("shows another tab beside the front one, focus on the side", () => {
    const state = openSplit(make(3), "c");
    expect(state.active).toBe("a");
    expect(state.split).toBe("c");
    expect(focusedTab(state).id).toBe("c");
    // the front tab goes beside, its neighbour takes the main view
    const front = openSplit(make(3), "a");
    expect([front.active, front.split]).toEqual(["b", "a"]);
    expect(openSplit(make(1), "a").split).toBeUndefined();
    // a pair: main and side named (a tab dragged into the page)
    const pair = splitPair(make(3), "c", "a");
    expect([pair.active, pair.split]).toEqual(["c", "a"]);
    expect(splitPair(make(3), "a", "a").split).toBeUndefined();
  });

  it("without an id takes the next tab, or a new Home tab when alone", () => {
    expect(openSplit(make(3)).split).toBe("b");
    const alone = openSplit(make(1), undefined, "n");
    expect(ids(alone)).toEqual(["a", "n"]);
    expect(alone.split).toBe("n");
    expect(tabPath(splitTab(alone)!)).toBe("/app");
  });

  it("a click on either side moves the focus; another tab fills the focused side", () => {
    let state = openSplit(make(4), "b");
    state = activateTab(state, "a");
    expect(state.sideFocus).toBeUndefined();
    state = activateTab(state, "c");
    expect([state.active, state.split]).toEqual(["c", "b"]);
    state = activateTab(state, "b");
    expect(state.sideFocus).toBe(true);
    state = activateTab(state, "d");
    expect([state.active, state.split]).toEqual(["c", "d"]);
  });

  it("closing one side leaves the other whole", () => {
    const state = openSplit(make(3), "b");
    const sideClosed = closeTab(state, "b");
    expect([sideClosed.active, sideClosed.split]).toEqual(["a", undefined]);
    const mainClosed = closeTab(state, "a");
    expect([mainClosed.active, mainClosed.split]).toEqual(["b", undefined]);
    expect(closeTab(state, "c").split).toBe("b");
    expect(closeOtherTabs(state, "a").split).toBeUndefined();
  });

  it("each side keeps its own history; back acts on the focused side", () => {
    let state = openSplit(make(2), "b");
    state = navigatedSide(state, "/b2");
    state = navigated(state, "/a2");
    expect(paths(state)).toEqual(["/a2", "/b2"]);
    expect(canGo(state, -1)).toBe(true);
    state = go(state, -1);
    expect(paths(state)).toEqual(["/a2", "/b"]);
    state = focusSide(state, false);
    state = go(state, -1);
    expect(paths(state)).toEqual(["/a", "/b"]);
  });

  it("a pinned side tab opens the new place beside, in a new tab", () => {
    let state = togglePin(openSplit(make(2), "b"), "b");
    state = navigatedSide(state, "/x", "x");
    expect(ids(state)).toEqual(["a", "b", "x"]);
    expect(state.split).toBe("x");
    expect(tabPath(state.tabs[1])).toBe("/b");
  });

  it("swap and close", () => {
    const state = openSplit(make(2), "b");
    const swapped = swapSplit(state);
    expect([swapped.active, swapped.split]).toEqual(["b", "a"]);
    expect(closeSplit(state)).toEqual({ tabs: state.tabs, active: "a" });
  });

  it("restores a split only when it names another open tab", () => {
    const state = openSplit(make(2), "b");
    expect(cleanTabs(JSON.parse(JSON.stringify(state)))?.split).toBe("b");
    expect(cleanTabs({ ...state, split: "zz" })?.split).toBeUndefined();
    expect(cleanTabs({ ...state, split: "a" })?.split).toBeUndefined();
  });
});

describe("tabs: reopen and duplicate", () => {
  it("brings a closed tab back where it was, with its history", () => {
    let s = createTabs("/a", "a");
    s = openTab(s, "/b", { id: "b" });
    s = openTab(s, "/c", { id: "c" });
    const b = s.tabs[1];
    s = closeTab(s, "b");
    s = reopenTab(s, b, 1);
    expect(s.tabs.map((tab) => tab.id)).toEqual(["a", "b", "c"]);
    expect(s.active).toBe("b");
    expect(tabPath(s.tabs[1])).toBe("/b");
    // already open: nothing changes
    expect(reopenTab(s, b, 0)).toBe(s);
  });

  it("copies a tab right after it, in front", () => {
    let s = createTabs("/a", "a");
    s = openTab(s, "/b", { id: "b" });
    s = duplicateTab(s, "a");
    expect(s.tabs.length).toBe(3);
    expect(tabPath(s.tabs[1])).toBe("/a");
    expect(s.active).toBe(s.tabs[1].id);
    expect(s.tabs[1].id).not.toBe("a");
  });
});

describe("tabs: saving", () => {
  it("copies tabs read back from the store into plain objects", () => {
    const saved: TabsState = {
      tabs: [
        { id: "a", history: ["/app", "/friends"], index: 1, pinned: true },
        { id: "b", history: ["/discover"], index: 0, pinned: false },
      ],
      active: "b",
    };
    // the tabs come back from the settings store as its proxies (in the
    // browser; Solid's server build used by the tests has none, so wrap)
    const proxied = <T extends object>(value: T): T =>
      new Proxy(value, {
        get: (target, key) => {
          const inner = Reflect.get(target, key);
          return inner && typeof inner === "object" ? proxied(inner) : inner;
        },
      });
    const fromStore = proxied(structuredClone(saved));
    expect(() => structuredClone(fromStore)).toThrow();
    const copy = cleanTabs(fromStore)!;
    expect(() => structuredClone(copy)).not.toThrow();
    expect(
      copy.tabs.map((tab) => [tab.id, tab.history, tab.index, tab.pinned]),
    ).toEqual([
      ["a", ["/app", "/friends"], 1, true],
      ["b", ["/discover"], 0, false],
    ]);
    expect(copy.active).toBe("b");
  });
});
