import { describe, expect, it } from "vitest";

import { desktopReturnTarget } from "./desktopReturnLink";

describe("desktopReturnTarget", () => {
  it("hands a desktop sign-in on to the app, query unchanged", () => {
    expect(
      desktopReturnTarget(
        "/connections/twitch/return",
        "?code=abc&state=d.0123456789abcdef0123456789abcdef",
      ),
    ).toBe(
      "zrzur://app/connections/twitch/return?code=abc&state=d.0123456789abcdef0123456789abcdef",
    );
  });

  it("keeps Steam's openid fields", () => {
    const search =
      "?state=d.xyz&openid.mode=id_res&openid.claimed_id=https%3A%2F%2Fsteamcommunity.com%2Fopenid%2Fid%2F1";
    expect(desktopReturnTarget("/connections/steam/return", search)).toBe(
      `zrzur://app/connections/steam/return${search}`,
    );
  });

  it("leaves the web's own sign-ins alone", () => {
    expect(
      desktopReturnTarget(
        "/connections/github/return",
        "?code=abc&state=0123456789abcdef0123456789abcdef",
      ),
    ).toBeUndefined();
    expect(
      desktopReturnTarget("/connections/github/return", "?code=abc"),
    ).toBeUndefined();
  });

  it("only for a connection's return page", () => {
    expect(desktopReturnTarget("/login", "?state=d.x")).toBeUndefined();
    expect(
      desktopReturnTarget("/connections/../evil/return", "?state=d.x"),
    ).toBeUndefined();
  });
});
