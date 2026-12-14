import { describe, expect, it } from "vitest";

import {
  type Part,
  type ScreenLayoutState,
  cleanScreenLayout,
  defaultScreenLayout,
  layoutActive,
  MAX_PARTS,
  movePart,
  preset,
  removePart,
  resizeAt,
  setKind,
  splitPart,
  TEXT_ZOOM,
  MAX_SETUPS,
  applySetup,
  removeSetup,
  saveSetup,
  sidePartId,
  withSidePart,
} from "./screenLayoutLogic";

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
    // never more than four, sizes positive, ids unique
    const many = cleanScreenLayout({
      parts: Array.from({ length: 9 }, (_, i) => ({
        id: "same",
        kind: i ? "members" : "here",
        size: -3,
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

  it("splits up to four, removes down to two", () => {
    let parts = preset("chat");
    parts = splitPart(parts, parts[2].id, "place", "/friends");
    expect(parts.length).toBe(4);
    expect(parts[3]).toMatchObject({ kind: "place", path: "/friends" });
    expect(parts[2].size).toBe(parts[3].size);
    expect(splitPart(parts, parts[0].id)).toBe(parts);
    parts = removePart(parts, parts[3].id);
    parts = removePart(parts, parts[2].id);
    expect(parts.length).toBe(2);
    expect(removePart(parts, parts[0].id)).toBe(parts);
  });

  it("moves parts and keeps them inside", () => {
    const parts = preset("chat");
    expect(kinds(movePart(parts, parts[0].id, 1))).toEqual([
      "here",
      "channels",
      "members",
    ]);
    expect(movePart(parts, parts[0].id, -1)).toBe(parts);
  });

  it("resizing keeps both parts at least their least size", () => {
    const parts = preset("chat"); // 24 / 52 / 24
    const grown = resizeAt(parts, 0, 10);
    expect(grown[0].size).toBeCloseTo(34);
    expect(grown[0].size + grown[1].size).toBeCloseTo(76);
    const squeezed = resizeAt(parts, 0, -500);
    expect(squeezed[0].size).toBeGreaterThan(0);
    expect(squeezed[0].size + squeezed[1].size).toBeCloseTo(76);
    expect(resizeAt(parts, 2, 5)).toBe(parts);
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

  it("uses the last other part when all four are there", () => {
    const three = preset("chat");
    const parts = splitPart(three, three[0].id, "call");
    const four = cleanScreenLayout({ mode: "auto", parts }).parts;
    expect(four).toHaveLength(4);
    const next = withSidePart(four, "/friends");
    expect(next).toHaveLength(4);
    expect(next[3]).toMatchObject({ kind: "place", path: "/friends" });
    expect(next.filter((part) => part.kind === "here")).toHaveLength(1);
  });
});

describe("setups", () => {
  const base = (): ScreenLayoutState => ({
    mode: "auto",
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
