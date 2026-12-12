import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RESUME_FOR_MS, loadResume } from "./resume";

// "Stay unlocked on reload" lasts 12 hours from the unlock it came from:
// an older copy is dropped before anything is opened.

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    key: (index: number) => [...items.keys()][index] ?? null,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

const KEY = "zrzur-e2ee-resume:session-1";
const kept = (t?: number) =>
  JSON.stringify({ w: "AAAA", s: "AAAA", iv: "AAAA", ...(t ? { t } : {}) });

beforeEach(() => {
  vi.stubGlobal("sessionStorage", memoryStorage());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("resume after a reload", () => {
  it("lasts 12 hours", () => {
    expect(RESUME_FOR_MS).toBe(12 * 60 * 60 * 1000);
  });

  it("drops a copy older than 12 hours", async () => {
    sessionStorage.setItem(KEY, kept(Date.now() - RESUME_FOR_MS - 1000));
    expect(await loadResume("session-1")).toBeUndefined();
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it("drops a copy from before the limit (no time)", async () => {
    sessionStorage.setItem(KEY, kept());
    expect(await loadResume("session-1")).toBeUndefined();
    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it("drops a copy dated in the future", async () => {
    sessionStorage.setItem(KEY, kept(Date.now() + 60 * 60 * 1000));
    expect(await loadResume("session-1")).toBeUndefined();
  });
});
