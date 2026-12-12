import { describe, expect, it } from "vitest";

import { newDeviceId } from "./deviceId";

describe("newDeviceId", () => {
  it("makes ids the server takes, never a session id", () => {
    for (let i = 0; i < 200; i++) {
      expect(newDeviceId()).toMatch(/^D[0-9A-HJKMNP-TV-Z]{26}$/);
    }
  });

  it("does not repeat", () => {
    const ids = new Set(Array.from({ length: 1000 }, newDeviceId));
    expect(ids.size).toBe(1000);
  });
});
