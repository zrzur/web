import { describe, expect, it } from "vitest";

import type { State } from "..";

import { Motion } from "./Motion";

const store = () => new Motion({} as State);

describe("Motion store: animations are off by default", () => {
  it("starts off", () => {
    expect(store().default().mode).toBe("off");
    expect(store().default().chose).toBe(false);
  });

  it("turns a saved automatic that nobody chose back to off", () => {
    // motion started automatic for a day: that saved value was never a choice
    expect(store().clean({ mode: "auto", reduce: "on" }).mode).toBe("off");
    expect(store().clean({ mode: "auto", reduce: "on" }).reduce).toBe("on");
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

describe("small movements follow the Animations setting", () => {
  it("plays nothing while animations are off", async () => {
    const { playMicro } = await import("@revolt/ui/motion/micro");
    let mode = "off";
    new Motion({
      get: () => ({ mode, reduce: "off" }),
    } as unknown as State);
    const calls: unknown[] = [];
    const element = { animate: (...args: unknown[]) => calls.push(args) };
    playMicro(element as unknown as Element, [], 100);
    expect(calls).toHaveLength(0);
    mode = "on";
    playMicro(element as unknown as Element, [], 100);
    expect(calls).toHaveLength(1);
  });
});
