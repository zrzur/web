import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Design C for bot cards (proposal 0050): 14 segments, the times on either
// side, in the interface's direction; a live bar ticks once a second only
// while it moves.

import { LiveProgressBar, TextProgressBar } from "./EmbedProgressBar";

let dispose: (() => void) | undefined;

function mount(view: () => unknown) {
  document.body.innerHTML = '<div id="root"></div>';
  dispose = render(
    () => <I18nProvider i18n={i18n}>{view() as never}</I18nProvider>,
    document.getElementById("root")!,
  );
  return document.querySelector<HTMLElement>("[data-embed-progress]")!;
}

const filled = (bar: HTMLElement) =>
  [...bar.querySelectorAll("[aria-hidden] > span")].map((s) =>
    s.hasAttribute("data-on"),
  );
const times = (bar: HTMLElement) =>
  [...bar.children]
    .filter((el) => !el.hasAttribute("aria-hidden"))
    .map((el) => el.textContent);

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.documentElement.dir = "ltr";
});
afterEach(() => {
  dispose?.();
  dispose = undefined;
  vi.useRealTimers();
  document.documentElement.dir = "";
});

describe("progress bar", () => {
  it("draws a text bar as 14 segments with the current time first", () => {
    const bar = mount(() => (
      <TextProgressBar bar={{ ratio: 0.25, times: ["0:44", "3:39"] }} />
    ));
    expect(filled(bar)).toHaveLength(14);
    expect(filled(bar).filter(Boolean)).toHaveLength(4);
    expect(filled(bar)[0]).toBe(true);
    expect(times(bar)).toEqual(["0:44", "3:39"]);
    expect(bar.getAttribute("dir")).toBe("ltr");
    expect(bar.getAttribute("aria-valuetext")).toBe("0:44 of 3:39");
  });

  it("starts on the right in an Arabic interface", () => {
    document.documentElement.dir = "rtl";
    const bar = mount(() => (
      <TextProgressBar bar={{ ratio: 0.25, times: ["0:44", "3:39"] }} />
    ));
    // the same order in the DOM; `dir="rtl"` lays it out from the right,
    // so the current time is on the right and the fill grows leftwards
    expect(bar.getAttribute("dir")).toBe("rtl");
    expect(times(bar)).toEqual(["0:44", "3:39"]);
    // the times themselves stay readable digits
    for (const time of bar.querySelectorAll("span[dir]"))
      expect(time.getAttribute("dir")).toBe("ltr");
  });

  it("uses the card's colour for the fill", () => {
    const bar = mount(() => (
      <TextProgressBar bar={{ ratio: 0.5 }} colour="#E0195F" />
    ));
    expect(bar.style.getPropertyValue("--bar-fill")).toBe("#E0195F");
    // no times: the segments alone
    expect(times(bar)).toEqual([]);
  });

  it("moves a live bar once a second, and stops when paused", () => {
    vi.useFakeTimers();
    const start = Date.parse("2026-12-18T20:00:00Z");
    vi.setSystemTime(start + 44_000);
    const bar = mount(() => (
      <LiveProgressBar
        progress={{ startedAt: start, durationMs: 219_000, pausedAt: null }}
      />
    ));
    expect(times(bar)).toEqual(["0:44", "3:39"]);
    // the tick lands just after the whole second
    vi.advanceTimersByTime(1010);
    expect(times(bar)).toEqual(["0:45", "3:39"]);
    vi.advanceTimersByTime(15_000);
    expect(times(bar)).toEqual(["1:00", "3:39"]);
    dispose?.();
    // nothing left ticking once it is gone
    expect(vi.getTimerCount()).toBe(0);

    const paused = mount(() => (
      <LiveProgressBar
        progress={{
          startedAt: start,
          durationMs: 219_000,
          pausedAt: start + 30_000,
        }}
      />
    ));
    expect(times(paused)).toEqual(["0:30", "3:39"]);
    expect(paused.getAttribute("aria-valuetext")).toBe("0:30 of 3:39, paused");
    expect(paused.querySelector("[data-on]")!.hasAttribute("data-paused")).toBe(
      true,
    );
    expect(vi.getTimerCount()).toBe(0);
  });

  it("stops at the end", () => {
    vi.useFakeTimers();
    const start = Date.parse("2026-12-18T20:00:00Z");
    vi.setSystemTime(start + 500_000);
    const bar = mount(() => (
      <LiveProgressBar
        progress={{ startedAt: start, durationMs: 219_000, pausedAt: null }}
      />
    ));
    expect(times(bar)).toEqual(["3:39", "3:39"]);
    expect(filled(bar).every(Boolean)).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
});
