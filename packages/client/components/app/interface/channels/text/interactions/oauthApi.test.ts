import { describe, expect, it, vi } from "vitest";

import { oauthApi } from "./api";

function previewQuery(search: string) {
  const get = vi.fn().mockResolvedValue({});
  oauthApi.preview({ api: { get } } as never, search);
  return get.mock.calls[0][1] as Record<string, unknown>;
}

describe("oauthApi.preview", () => {
  it("asks for the permissions the link names", () => {
    expect(previewQuery("?permissions=2048").permissions).toBe(2048);
    expect(previewQuery("?permissions=0").permissions).toBe(0);
  });

  it("treats a missing or empty permissions value as absent, like the approval does", () => {
    expect(previewQuery("?client_id=x").permissions).toBeUndefined();
    expect(previewQuery("?permissions=").permissions).toBeUndefined();
  });
});
