import { describe, expect, it, vi } from "vitest";

import { billingApi } from "./billing";

// Gift codes go in the request body, never in the path, so proxy and
// access logs never hold a code that can still be redeemed (K35).

const CODE = "ABCDEFGH23456789";

function fakeClient() {
  const get = vi.fn().mockResolvedValue({ code: CODE });
  const post = vi.fn().mockResolvedValue({ code: CODE });
  const client = { api: { get, post } } as unknown as Parameters<
    typeof billingApi.gift
  >[0];
  return { client, get, post };
}

describe("gift codes", () => {
  it("are looked at with the code in the body", async () => {
    const { client, get, post } = fakeClient();
    await billingApi.gift(client, CODE);
    expect(get).not.toHaveBeenCalled();
    expect(post).toHaveBeenCalledWith("/billing/gifts/lookup", { code: CODE });
  });

  it("are redeemed with the code in the body", async () => {
    const { client, post } = fakeClient();
    await billingApi.redeemGift(client, CODE);
    expect(post).toHaveBeenCalledWith("/billing/gifts/redeem", { code: CODE });
  });

  it("never put the code in a path", async () => {
    const { client, get, post } = fakeClient();
    await billingApi.gift(client, CODE);
    await billingApi.redeemGift(client, CODE);
    for (const call of [...get.mock.calls, ...post.mock.calls]) {
      expect(call[0]).not.toContain(CODE);
    }
  });
});
