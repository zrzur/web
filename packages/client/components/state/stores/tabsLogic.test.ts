import { describe, expect, it } from "vitest";

import { tabPlace, tabbablePath } from "./tabPlace";
import {
  MAX_HISTORY,
  MAX_TABS,
  TabsState,
  activateTabAt,
  activeTab,
  canGo,
  cleanTabs,
  closeOtherTabs,
  closeTab,
  closeTabsToRight,
  createTabs,
  cycleTab,
  go,
  moveTab,
  navigated,
  openTab,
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
