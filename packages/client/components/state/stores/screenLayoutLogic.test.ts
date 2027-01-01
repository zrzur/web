import { describe, expect, it } from "vitest";

import { remove as removePart, split as splitPart } from "./screenGrid";
import {
  type Part,
  type ScreenLayoutState,
  applySetup,
  cleanParts,
  cleanScreenLayout,
  defaultScreenLayout,
  fresh,
  layoutActive,
  MAX_PARTS,
  MAX_ROWS,
  MAX_SETUPS,
  MAX_SHORTCUTS,
  modeToArrange,
  pickArrangement,
  picturesUsed,
  removeSetup,
  saveSetup,
  setKind,
  sidePartId,
  TEXT_ZOOM,
  toggleShortcut,
  withSidePart,
} from "./screenLayoutLogic";

/** Arrangements to try the rules on */
const preset = (
  id: "chat" | "rooms" | "call" | "stream",
  second?: string,
): Part[] =>
  cleanParts(
    {
      chat: [
        { kind: "channels", size: 24 },
        { kind: "here", size: 52 },
        { kind: "members", size: 24 },
      ],
      rooms: [
        { kind: "here", size: 50 },
        { kind: "place", size: 50, path: second },
      ],
      call: [
        { kind: "members", size: 20 },
        { kind: "here", size: 45 },
        { kind: "place", size: 35 },
      ],
      stream: [
        { kind: "call", size: 24 },
        { kind: "here", size: 52 },
        { kind: "channels", size: 24 },
      ],
    }[id],
  );

const kinds = (parts: Part[]) => parts.map((part) => part.kind);
const heres = (parts: Part[]) =>
  parts.filter((part) => part.kind === "here").length;

describe("screen layout", () => {
  it("is off until turned on", () => {
    expect(defaultScreenLayout().mode).toBe("off");
    expect(layoutActive("off", true)).toBe(false);
    expect(layoutActive("auto", false)).toBe(false);
    expect(layoutActive("auto", true)).toBe(true);
    // the old "Always" follows the window too
    expect(cleanScreenLayout({ mode: "tall" }).mode).toBe("auto");
    // "Always" of today is on even in a wide window
    expect(cleanScreenLayout({ mode: "always" }).mode).toBe("always");
    expect(layoutActive("always", false)).toBe(true);
  });

  it("ready arrangements have one place you are", () => {
    for (const id of ["chat", "rooms", "call"] as const) {
      expect(heres(preset(id))).toBe(1);
    }
    expect(kinds(preset("call"))).toEqual(["members", "here", "place"]);
    expect(preset("rooms", "/friends")[1].path).toBe("/friends");
  });

  it("cleans whatever was saved into a layout that works", () => {
    expect(cleanScreenLayout(undefined).parts.length).toBeGreaterThanOrEqual(2);
    expect(cleanScreenLayout({ mode: "nonsense" }).mode).toBe("off");
    // two `here`: one kept; an unknown kind dropped
    const two = cleanScreenLayout({
      mode: "auto",
      parts: [
        { id: "a", kind: "here", size: 1 },
        { id: "b", kind: "here", size: 1 },
        { id: "c", kind: "bogus", size: 1 },
        { id: "d", kind: "members", size: 1 },
      ],
    });
    expect(two.mode).toBe("auto");
    expect(kinds(two.parts)).toEqual(["here", "members"]);
    // no `here`: one is added
    expect(
      heres(
        cleanScreenLayout({
          parts: [
            { id: "a", kind: "members", size: 5 },
            { id: "b", kind: "channels", size: 5 },
          ],
        }).parts,
      ),
    ).toBe(1);
    // only places inside the app
    const outside = cleanScreenLayout({
      parts: [
        { id: "a", kind: "here", size: 1 },
        { id: "b", kind: "place", size: 1, path: "https://example.com" },
        { id: "c", kind: "place", size: 1, path: "//example.com/x" },
        { id: "d", kind: "place", size: 1, path: "/server/A/channel/B" },
      ],
    });
    expect(outside.parts.map((part) => part.path)).toEqual([
      undefined,
      undefined,
      undefined,
      "/server/A/channel/B",
    ]);
    // never more than twelve, in eight rows; sizes positive, ids unique
    const many = cleanScreenLayout({
      parts: Array.from({ length: 40 }, (_, i) => ({
        id: "same",
        kind: i ? "members" : "here",
        size: -3,
        beside: i % 2 === 1,
      })),
    });
    expect(many.parts.length).toBe(MAX_PARTS);
    expect(many.parts.every((part) => part.size > 0)).toBe(true);
    expect(new Set(many.parts.map((part) => part.id)).size).toBe(MAX_PARTS);
  });

  it("the place you are never disappears", () => {
    const parts = preset("chat");
    const here = parts[1];
    // showing something else in it moves it to another part
    const moved = setKind(parts, here.id, "members");
    expect(heres(moved)).toBe(1);
    expect(moved.find((part) => part.id === here.id)!.kind).toBe("members");
    // making another part `here` swaps them
    const swapped = setKind(parts, parts[0].id, "here");
    expect(heres(swapped)).toBe(1);
    expect(swapped[0].kind).toBe("here");
    expect(swapped[1].kind).toBe("channels");
    // it cannot be removed
    expect(removePart(parts, here.id)).toBe(parts);
  });

  it("a place keeps its address; other kinds drop it", () => {
    const parts = preset("chat");
    const placed = setKind(parts, parts[2].id, "place", "/server/S/channel/C");
    expect(placed[2]).toMatchObject({
      kind: "place",
      path: "/server/S/channel/C",
    });
    expect(setKind(placed, parts[2].id, "members")[2].path).toBeUndefined();
  });

  it("splits, removes down to the place you are", () => {
    let parts = preset("chat");
    parts = splitPart(parts, parts[2].id, "place", "/friends");
    expect(parts.length).toBe(4);
    expect(parts[3]).toMatchObject({ kind: "place", path: "/friends" });
    expect(parts[2].size).toBe(parts[3].size);
    for (let i = 0; i < 20; i++) parts = splitPart(parts, parts[0].id);
    expect(parts.length).toBe(MAX_ROWS);
    expect(splitPart(parts, parts[0].id)).toBe(parts);
    for (const part of parts) parts = removePart(parts, part.id);
    expect(kinds(parts)).toEqual(["here"]);
    expect(removePart(parts, parts[0].id)).toBe(parts);
  });
});

describe("streaming beside the game", () => {
  it("has the call on top, the chat under it, the list at the bottom", () => {
    const parts = preset("stream");
    expect(kinds(parts)).toEqual(["call", "here", "channels"]);
    expect(heres(parts)).toBe(1);
  });

  it("keeps a call part and the text size when saved and read back", () => {
    const saved = cleanScreenLayout({
      mode: "auto",
      text: "larger",
      parts: [
        { id: "a", kind: "call", size: 20 },
        { id: "b", kind: "here", size: 60 },
      ],
    });
    expect(kinds(saved.parts)).toEqual(["call", "here"]);
    expect(saved.text).toBe("larger");
  });

  it("forgets a text size it does not know", () => {
    const saved = cleanScreenLayout({
      mode: "auto",
      text: "huge",
      parts: preset("stream"),
    });
    expect(saved.text).toBeUndefined();
    expect(TEXT_ZOOM.normal).toBe(1);
    expect(TEXT_ZOOM.larger).toBeGreaterThan(TEXT_ZOOM.large);
  });

  it("turns a part into the call and back", () => {
    const parts = preset("chat");
    const call = setKind(parts, parts[2].id, "call");
    expect(kinds(call)).toEqual(["channels", "here", "call"]);
    expect(kinds(setKind(call, call[2].id, "members"))).toEqual(kinds(parts));
  });
});

describe("withSidePart", () => {
  it("keeps a layout that has a place part", () => {
    const parts = preset("rooms", "/channel/x");
    expect(withSidePart(parts, "/friends")).toBe(parts);
    expect(sidePartId(parts)).toBe(parts[1].id);
  });

  it("splits the part where you are when there is room", () => {
    const parts = preset("chat");
    const next = withSidePart(parts, "/friends");
    expect(next).toHaveLength(4);
    const at = next.findIndex((part) => part.kind === "here");
    expect(next[at + 1]).toMatchObject({ kind: "place", path: "/friends" });
    expect(next[at].size + next[at + 1].size).toBe(parts[at].size);
  });

  it("uses the last other part when every row is taken", () => {
    let full = preset("chat");
    while (full.length < MAX_ROWS) full = splitPart(full, full[0].id, "call");
    const next = withSidePart(full, "/friends");
    expect(next).toHaveLength(MAX_ROWS);
    expect(next.at(-1)).toMatchObject({ kind: "place", path: "/friends" });
    expect(next.filter((part) => part.kind === "here")).toHaveLength(1);
  });
});

describe("setups", () => {
  const base = (): ScreenLayoutState => ({
    mode: "auto",
    arrangement: "own",
    parts: preset("stream"),
    text: "large",
  });

  it("saves, replaces by name and applies a setup", () => {
    let state = saveSetup(base(), "  Stream  ");
    expect(state.setups).toHaveLength(1);
    expect(state.setups![0]).toMatchObject({ name: "Stream", text: "large" });
    state = { ...state, parts: preset("chat"), text: undefined };
    state = saveSetup(state, "stream");
    expect(state.setups).toHaveLength(1);
    expect(state.setups![0].parts.map((p) => p.kind)).toEqual([
      "channels",
      "here",
      "members",
    ]);
    const other = saveSetup(
      { ...state, parts: preset("stream"), text: "larger" },
      "Live",
    );
    const used = applySetup(other, other.setups![1].id);
    expect(used.parts.map((p) => p.kind)).toEqual(["call", "here", "channels"]);
    expect(used.text).toBe("larger");
    // new ids, so the parts are drawn afresh
    expect(used.parts[0].id).not.toBe(other.setups![1].parts[0].id);
    const back = applySetup(used, used.setups![0].id);
    expect(back.text).toBeUndefined();
  });

  it("keeps at most six, refuses an empty name, forgets one", () => {
    let state = base();
    for (let i = 0; i < 8; i++) state = saveSetup(state, `s${i}`);
    expect(state.setups).toHaveLength(MAX_SETUPS);
    expect(saveSetup(state, "   ")).toBe(state);
    const less = removeSetup(state, state.setups![0].id);
    expect(less.setups).toHaveLength(MAX_SETUPS - 1);
  });

  it("cleans saved setups that do not work", () => {
    const clean = cleanScreenLayout({
      mode: "off",
      parts: preset("chat"),
      setups: [
        { id: "a", name: "ok", parts: preset("rooms") },
        { id: "a", name: "same id", parts: preset("call") },
        { id: "b", name: "", parts: preset("call") },
        { id: "c", name: "no parts" },
        null,
        { id: "d", name: "x".repeat(80), parts: [{ kind: "bogus" }] },
      ],
    });
    expect(clean.setups!.map((s) => s.name.length)).toEqual([2, 7, 32]);
    expect(new Set(clean.setups!.map((s) => s.id)).size).toBe(3);
    // a setup's parts are a working layout (one `here`, two or more)
    expect(clean.setups![2].parts.some((p) => p.kind === "here")).toBe(true);
  });
});

describe("a layout from before rows, widgets and arrangements", () => {
  // as the web app saved it until 27.0
  const saved = {
    mode: "auto",
    text: "large",
    parts: [
      { id: "pa", kind: "channels", size: 24 },
      { id: "pb", kind: "here", size: 30, folded: true },
      { id: "pc", kind: "place", size: 22, path: "/server/A/channel/B" },
      { id: "pd", kind: "call", size: 24 },
    ],
    setups: [
      {
        id: "s1",
        name: "Stream",
        parts: [
          { id: "sa", kind: "call", size: 20 },
          { id: "sb", kind: "here", size: 60 },
        ],
      },
    ],
  };

  it("reads exactly as it was: one part a row", () => {
    const now = cleanScreenLayout(saved);
    expect(now.mode).toBe("auto");
    expect(now.text).toBe("large");
    expect(now.arrangement).toBe("own");
    expect(now.parts).toEqual(
      saved.parts.map((part) => ({
        ...part,
        size: expect.closeTo(part.size, 6),
      })),
    );
    expect(kinds(now.setups![0].parts)).toEqual(["call", "here"]);
    expect(now.setups![0].parts[1].size).toBeCloseTo(75);
    // cleaning again changes nothing
    expect(cleanScreenLayout(now)).toEqual(now);
  });

  it("is off still when it was off, with its parts kept", () => {
    const now = cleanScreenLayout({ ...saved, mode: "off" });
    expect(now.mode).toBe("off");
    expect(now.parts).toHaveLength(4);
  });
});

describe("widgets in the saved form", () => {
  it("keeps what belongs to each kind, and only good values", () => {
    const { parts } = cleanScreenLayout({
      parts: [
        { id: "a", kind: "here", size: 60, items: ["/app"], file: "x.png" },
        {
          id: "b",
          kind: "shortcuts",
          size: 20,
          items: ["/friends", "/friends", "https://x.y", 7, "/server/A"],
        },
        { id: "c", kind: "picture", size: 20, beside: true, file: "ab.jpg" },
        { id: "d", kind: "picture", size: 20, file: "../secret" },
      ],
    });
    expect(parts[0]).toEqual({ id: "a", kind: "here", size: 60 });
    expect(parts[1].items).toEqual(["/friends", "/server/A"]);
    expect(parts[2]).toMatchObject({ file: "ab.jpg", beside: true, wide: 50 });
    expect(parts[3].file).toBeUndefined();
  });

  it("a part that shows something else forgets its picture and places", () => {
    const { parts } = cleanScreenLayout({
      parts: [
        { id: "a", kind: "here", size: 60 },
        { id: "b", kind: "picture", size: 20, file: "ab.jpg" },
      ],
    });
    const changed = setKind(parts, "b", "members");
    expect(changed[1].file).toBeUndefined();
    // `here` moving in: the picture moves with its part
    expect(setKind(parts, "b", "here")[0]).toMatchObject({
      kind: "picture",
      file: "ab.jpg",
    });
  });

  it("shortcuts go in and out, and stop at the most", () => {
    let items = toggleShortcut([], "/friends");
    expect(toggleShortcut(items, "/friends")).toEqual([]);
    for (let i = 0; i < 40; i++) items = toggleShortcut(items, `/channel/${i}`);
    expect(items).toHaveLength(MAX_SHORTCUTS);
  });
});

describe("ready arrangements", () => {
  const start = (): ScreenLayoutState => defaultScreenLayout();

  it("are what the desktop app has", () => {
    expect(kinds(fresh("gamer"))).toEqual(["stage", "callchat", "here"]);
    expect(fresh("gamer")[2].folded).toBe(true);
    expect(kinds(fresh("streamer"))).toEqual(["call", "mentions", "here"]);
    expect(kinds(fresh("reader"))).toEqual(["channels", "here"]);
    expect(kinds(fresh("own"))).toEqual(["chips", "here"]);
  });

  it("the one left is kept and comes back", () => {
    let state = pickArrangement(start(), "two");
    expect(state.mode).toBe("auto");
    state = {
      ...state,
      parts: setKind(state.parts, state.parts[1].id, "place", "/friends"),
    };
    const reader = pickArrangement(state, "reader");
    expect(kinds(reader.parts)).toEqual(["channels", "here"]);
    const back = pickArrangement(reader, "two");
    expect(back.parts).toEqual(state.parts);
    // and survives being saved
    expect(cleanScreenLayout(reader).kept?.two?.[1].path).toBe("/friends");
  });

  it("arranging turns the parts on in any window", () => {
    expect(modeToArrange("off", true)).toBe("auto");
    expect(modeToArrange("off", false)).toBe("always");
    expect(modeToArrange("auto", false)).toBe("always");
    expect(modeToArrange("always", true)).toBe("always");
  });

  it("a picture is in use while an arrangement or setup shows it", () => {
    const shown = (file: string): Part[] => [
      { id: "h", kind: "here", size: 50 },
      { id: "p", kind: "picture", size: 50, file },
    ];
    const state: ScreenLayoutState = {
      ...start(),
      parts: shown("a.jpg"),
      kept: { two: shown("b.jpg") },
      setups: [{ id: "s", name: "S", parts: shown("c.jpg") }],
    };
    expect([...picturesUsed(state)].sort()).toEqual([
      "a.jpg",
      "b.jpg",
      "c.jpg",
    ]);
  });
});
