import { describe, expect, it } from "vitest";

import { pageAddress, readZone } from "./place";

const own = { origin: "https://app.zrzur.com", hostname: "app.zrzur.com" };
const APP = "01MAN99939GX1P6WFMCP4Q9KB1";
const host = `${APP.toLowerCase()}.zrzur.games`;
const good = `https://${host}/.zrzur/start?ticket=abc`;
const zone = readZone("zrzur.games");

describe("where the pages of activities live", () => {
  it("is a plain host of its own, never the app's", () => {
    expect(zone).toEqual({ scheme: "https", host: "zrzur.games", port: "" });
    expect(readZone("localhost:14710")).toEqual({
      scheme: "http",
      host: "localhost",
      port: "14710",
    });
    for (const value of [
      undefined,
      "",
      "games",
      "https://zrzur.games",
      "*.zrzur.games",
      "zrzur.games/x",
      "Zrzur.Games",
      "zrzur.games.",
      "zrzur.games:x",
      "__VITE_SANDBOX_DOMAIN__",
      "zrzur.com",
      "play.zrzur.com",
      "zrzur.cc",
      "a b",
    ])
      expect(readZone(value), String(value)).toBeUndefined();
  });

  it("opens the start of this very activity", () => {
    expect(pageAddress(good, APP, zone, own)).toEqual({
      start: good,
      origin: `https://${host}`,
    });
  });

  it("and nothing else, whatever the server says", () => {
    for (const open of [
      undefined,
      "",
      "x",
      "javascript:alert(1)",
      "data:text/html,x",
      "/.zrzur/start",
      `http://${host}/.zrzur/start`,
      `https://${host}:8443/.zrzur/start`,
      `https://user@${host}/.zrzur/start`,
      `https://${host}/`,
      `https://${host}/.zrzur/start/../x`,
      "https://zrzur.games/.zrzur/start",
      "https://other.zrzur.games/.zrzur/start",
      `https://a.${host}/.zrzur/start`,
      `https://${host}.evil.example/.zrzur/start`,
      "https://app.zrzur.com/.zrzur/start",
      "https://evil.example/.zrzur/start",
    ])
      expect(pageAddress(open, APP, zone, own), String(open)).toBeUndefined();
    expect(pageAddress(good, APP, undefined, own)).toBeUndefined();
    expect(pageAddress(good, "../x", zone, own)).toBeUndefined();
  });

  it("never on a host of the app itself, not even on another port", () => {
    const local = readZone("localhost:14710");
    const at = "http://draw.localhost:14710/.zrzur/start";
    expect(
      pageAddress(at, "draw", local, {
        origin: "http://localhost:5173",
        hostname: "localhost",
      }),
    ).toBeDefined();
    expect(
      pageAddress(at, "draw", local, {
        origin: "http://draw.localhost:5173",
        hostname: "draw.localhost",
      }),
    ).toBeUndefined();
  });
});
