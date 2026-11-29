import { createSignal } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RollingCount, bounceEmoji } from "./RollingCount";

let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

const animate = vi.fn();

function mount(start: number) {
  HTMLElement.prototype.animate = animate as never;
  animate.mockClear();
  const [value, setValue] = createSignal(start);
  const host = document.createElement("div");
  document.body.append(host);
  dispose = render(() => <RollingCount value={value()} />, host);
  return setValue;
}

/** The digits now showing (leaving ones are on their way out) */
const shown = () =>
  [...document.querySelectorAll("[data-rolling-count] span > span")]
    .filter((face) => !face.hasAttribute("data-leaving"))
    .map((face) => face.textContent)
    .join("");
const leaving = () =>
  [...document.querySelectorAll("[data-leaving]")].map((f) => f.textContent);
/** Where each animation starts: below (+) means rolling up */
const starts = () =>
  animate.mock.calls.map(
    ([frames]) => (frames as Keyframe[])[0].transform as string,
  );

describe("the reaction count", () => {
  it("stands still on the first paint", () => {
    mount(4);
    expect(shown()).toBe("4");
    expect(animate).not.toHaveBeenCalled();
  });

  it("rolls up to a higher number", () => {
    const set = mount(4);
    set(5);
    expect(shown()).toBe("5");
    expect(leaving()).toEqual(["4"]);
    // the old leaves upward, the new comes from below
    expect(starts()).toEqual(["none", "translateY(100%)"]);
  });

  it("rolls down when a reaction is taken away", () => {
    const set = mount(5);
    set(4);
    expect(starts()).toEqual(["none", "translateY(-100%)"]);
  });

  it("moves only the digits that changed", () => {
    const set = mount(10);
    set(11);
    expect(shown()).toBe("11");
    expect(leaving()).toEqual(["0"]);
  });

  it("gains and loses a digit", () => {
    const set = mount(9);
    set(10);
    expect(shown()).toBe("10");
    expect(leaving()).toEqual(["9"]);
    set(9);
    expect(shown()).toBe("9");
    expect(leaving()).toEqual(["1", "0"]);
  });

  it("keeps still for someone who asked for less motion", () => {
    window.matchMedia = (() => ({ matches: true })) as never;
    const set = mount(1);
    set(2);
    expect(shown()).toBe("2");
    expect(animate).not.toHaveBeenCalled();
    delete (window as { matchMedia?: unknown }).matchMedia;
  });

  it("pops the emoji, and survives a browser without animations", () => {
    HTMLElement.prototype.animate = animate as never;
    const emoji = document.createElement("span");
    bounceEmoji(emoji);
    expect(animate).toHaveBeenCalledTimes(1);
    bounceEmoji(undefined);
    (HTMLElement.prototype as { animate?: unknown }).animate = undefined;
    expect(() => bounceEmoji(emoji)).not.toThrow();
  });
});
