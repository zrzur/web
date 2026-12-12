import { describe, expect, it } from "vitest";

import {
  RELOAD_REJOIN_MS,
  forgetReload,
  keepForReload,
  takeReload,
} from "./reloadRejoin";

function memory() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

describe("rejoin after a reload", () => {
  it("gives the call back once", () => {
    const storage = memory();
    keepForReload({ channelId: "room", session: "PA_1" }, 1000, storage);
    expect(takeReload(3000, storage)).toEqual({
      channelId: "room",
      session: "PA_1",
      at: 1000,
    });
    expect(takeReload(3000, storage)).toBeUndefined();
  });

  it("not long after", () => {
    const storage = memory();
    keepForReload({ channelId: "room", session: "PA_1" }, 0, storage);
    expect(takeReload(RELOAD_REJOIN_MS + 1, storage)).toBeUndefined();
    // and it is gone, not kept for a later page
    expect(storage.data.size).toBe(0);
  });

  it("not after the call was left on purpose", () => {
    const storage = memory();
    keepForReload({ channelId: "room", session: "PA_1" }, 0, storage);
    forgetReload(storage);
    expect(takeReload(10, storage)).toBeUndefined();
  });

  it("ignores anything broken", () => {
    const storage = memory();
    storage.setItem("zrzur.rtc.reloadRejoin", "{not json");
    expect(takeReload(0, storage)).toBeUndefined();
    storage.setItem(
      "zrzur.rtc.reloadRejoin",
      JSON.stringify({ channelId: "room", at: 0 }),
    );
    expect(takeReload(0, storage)).toBeUndefined();
  });

  it("not from a clock that went back", () => {
    const storage = memory();
    keepForReload({ channelId: "room", session: "PA_1" }, 5000, storage);
    expect(takeReload(1000, storage)).toBeUndefined();
  });
});
