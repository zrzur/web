import { describe, expect, it } from "vitest";

import type { State } from "..";

import { Motion } from "./Motion";

const store = () => new Motion({} as State);

describe("Motion store: animations are on by default", () => {
  it("starts in automatic mode", () => {
    expect(store().default().mode).toBe("auto");
    expect(store().default().chose).toBe(false);
  });

  it("turns a saved off that nobody chose back to automatic", () => {
    // motion used to start off: that saved value was never a choice
    expect(store().clean({ mode: "off", reduce: "on" }).mode).toBe("auto");
    expect(store().clean({ mode: "off", reduce: "on" }).reduce).toBe("on");
  });

  it("keeps a mode the person picked, off included", () => {
    expect(store().clean({ mode: "off", chose: true }).mode).toBe("off");
    expect(store().clean({ mode: "on", chose: true }).mode).toBe("on");
  });

  it("marks the mode as chosen when it is set", () => {
    const writes: unknown[][] = [];
    const s = new Motion({
      set: (...args: unknown[]) => writes.push(args),
    } as unknown as State);
    s.setMode("off");
    expect(writes).toContainEqual(["motion", "mode", "off"]);
    expect(writes).toContainEqual(["motion", "chose", true]);
  });
});
