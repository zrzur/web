import { describe, expect, it } from "vitest";

import {
  NEW_DESKTOP_SNOOZE_MS,
  inOldDesktopApp,
  newDesktopOfferDue,
  snoozeNewDesktopOffer,
} from "./newDesktopApp";

/** What the Tauri bridge gives the page (desktop/src/bridge/index.ts) */
const shell = (desktop: () => unknown) => ({
  native: { versions: { desktop } },
  desktopConfig: { get: () => ({}) },
});

function memoryStore() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
}

describe("inOldDesktopApp", () => {
  it("is true in the 26.5 Tauri app", () => {
    expect(inOldDesktopApp(shell(() => "26.5.0"))).toBe(true);
  });

  it("is true in older shells (Tauri 26.3, Electron 1.x)", () => {
    expect(inOldDesktopApp(shell(() => "26.3.6"))).toBe(true);
    expect(inOldDesktopApp(shell(() => "1.0.8"))).toBe(true);
  });

  it("is true in an old shell that cannot say its version", () => {
    expect(inOldDesktopApp(shell(() => ""))).toBe(true);
    expect(
      inOldDesktopApp(
        shell(() => {
          throw new Error("gone");
        }),
      ),
    ).toBe(true);
    expect(inOldDesktopApp({ native: {}, desktopConfig: {} })).toBe(true);
  });

  it("is false in a browser", () => {
    expect(inOldDesktopApp(undefined)).toBe(false);
    expect(inOldDesktopApp({})).toBe(false);
  });

  it("needs both window.native and window.desktopConfig", () => {
    expect(
      inOldDesktopApp({ native: { versions: { desktop: () => "26.5.0" } } }),
    ).toBe(false);
    expect(inOldDesktopApp({ desktopConfig: {} })).toBe(false);
  });

  it("is false in a shell that is 27 or newer", () => {
    expect(inOldDesktopApp(shell(() => "27.0.0"))).toBe(false);
    expect(inOldDesktopApp(shell(() => "27.0.0-beta.1"))).toBe(false);
    expect(inOldDesktopApp(shell(() => "28.1.0"))).toBe(false);
  });
});

describe("newDesktopOfferDue", () => {
  const now = Date.UTC(2027, 0, 10);

  it("is due when never closed", () => {
    expect(newDesktopOfferDue(now, memoryStore())).toBe(true);
  });

  it("stays away for 7 days after being closed", () => {
    const store = memoryStore();
    snoozeNewDesktopOffer(now, store);
    expect(newDesktopOfferDue(now, store)).toBe(false);
    expect(newDesktopOfferDue(now + NEW_DESKTOP_SNOOZE_MS - 1, store)).toBe(
      false,
    );
    expect(newDesktopOfferDue(now + NEW_DESKTOP_SNOOZE_MS, store)).toBe(true);
  });

  it("is due again when the clock went back past the closing", () => {
    const store = memoryStore();
    snoozeNewDesktopOffer(now, store);
    expect(newDesktopOfferDue(now - 1000, store)).toBe(true);
  });

  it("is due when storage is missing, blocked or holds rubbish", () => {
    expect(newDesktopOfferDue(now, undefined)).toBe(true);
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(() => snoozeNewDesktopOffer(now, blocked)).not.toThrow();
    expect(newDesktopOfferDue(now, blocked)).toBe(true);
    const store = memoryStore();
    store.setItem("zrzur:newDesktopOffer:closedAt", "soon");
    expect(newDesktopOfferDue(now, store)).toBe(true);
  });
});
