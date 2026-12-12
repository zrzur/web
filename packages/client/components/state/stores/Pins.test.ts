import { createStore } from "solid-js/store";
import { describe, expect, it } from "vitest";

import type { State } from "..";

import { PINS_MAX, Pins, cleanPins, pinnedFirst } from "./Pins";

/** The store over a state that only keeps this key */
function pins() {
  const [store, setStore] = createStore<Record<string, unknown>>({});
  const state = {
    get: (key: string) => store[key],
    set: (...args: unknown[]) =>
      (setStore as unknown as (...args: unknown[]) => void)(...args),
  } as unknown as State;
  const pins = new Pins(state);
  setStore("pins", pins.default());
  return pins;
}

describe("pins", () => {
  it("pins and unpins in order", () => {
    const store = pins();
    expect(store.toggle("A")).toBe(true);
    expect(store.toggle("B")).toBe(true);
    expect(store.list()).toEqual(["A", "B"]);
    expect(store.isPinned("A")).toBe(true);
    store.toggle("A");
    expect(store.list()).toEqual(["B"]);
  });

  it("refuses one pin over the limit, unless a pinned channel is gone", () => {
    const store = pins();
    for (let i = 0; i < PINS_MAX; i++) store.toggle(`id${i}`);
    expect(store.full()).toBe(true);
    expect(store.toggle("one-more")).toBe(false);
    expect(store.isPinned("one-more")).toBe(false);
    // id0 was deleted: it makes room
    expect(store.toggle("one-more", (id) => id !== "id0")).toBe(true);
    expect(store.list()).toHaveLength(PINS_MAX);
    expect(store.isPinned("id0")).toBe(false);
    expect(store.list().at(-1)).toBe("one-more");
  });

  it("cleans what sync brings", () => {
    expect(cleanPins(["A", "A", "", 5, "B"])).toEqual(["A", "B"]);
    expect(cleanPins("nope")).toEqual([]);
    expect(
      cleanPins(Array.from({ length: 30 }, (_, i) => `x${i}`)),
    ).toHaveLength(PINS_MAX);
    expect(pins().clean({ channels: ["A", "A"] })).toEqual({ channels: ["A"] });
  });

  it("puts pinned items first, in pin order", () => {
    const items = ["a", "b", "c", "d"];
    expect(pinnedFirst(items, ["c", "a"], (x) => x)).toEqual([
      "c",
      "a",
      "b",
      "d",
    ]);
    expect(pinnedFirst(items, [], (x) => x)).toBe(items);
    expect(pinnedFirst(items, ["gone"], (x) => x)).toEqual(items);
  });
});
