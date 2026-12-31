import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { allowedLink } from "./allowedLink";
import { anywhereLink, readActivityLink } from "./links";
import { type On, WatchPlayer, onOf, plainPath } from "./watchPlayer";

const own = "https://chat.example";

describe("addresses a page may ask to open", () => {
  it("opens plain web addresses", () => {
    expect(allowedLink("https://game.example/a?b=1", [own])?.href).toBe(
      "https://game.example/a?b=1",
    );
  });
  it.each([
    "javascript:alert(1)",
    "data:text/html,x",
    "file:///c:/x",
    "blob:https://game.example/1",
    "zrzur://invite/x",
    "https://chat.example/invite/x",
    "https://a.chat.example/",
    "https://CHAT.example./",
    "https://zrzur.com/login",
    "https://app.zrzur.com/",
    "http://localhost:3000/",
    "http://127.0.0.1/",
    "http://2130706433/",
    "http://0x7f.1/",
    "http://[::1]/",
    "https://chat.example@evil.example/",
    "https://a:b@game.example/",
    "not an address",
    "",
  ])("refuses %s", (url) => {
    expect(allowedLink(url, [own])).toBeUndefined();
  });
});

describe("links to activities", () => {
  const app = "01JZZZZZZZZZZZZZZZZZZZZZZZ";
  it("reads its own and only when the message is nothing else", () => {
    const link = anywhereLink(own, app);
    expect(readActivityLink(link, own)).toMatchObject({
      anywhere: { app },
    });
    expect(readActivityLink(`look ${link}`, own)).toBeUndefined();
    expect(readActivityLink(link, "https://other.example")).toBeUndefined();
    expect(readActivityLink(undefined, own)).toBeUndefined();
  });
});

describe("the address the app was opened with", () => {
  it("is read before anything changes it, and only once", async () => {
    const id = "01JZZZZZZZZZZZZZZZZZZZZZZZ";
    history.replaceState(
      null,
      "",
      `/server/${id}/channel/${id}?activity=app&app=${id}`,
    );
    const { takeOpened } = await import("./opened");
    history.replaceState(null, "", "/app");
    expect(takeOpened()).toMatchObject({
      room: { server: id, channel: id, kind: "app", app: id },
    });
    expect(takeOpened()).toBeUndefined();
  });
});

describe("watch together", () => {
  it("plays only files of the file server and plain video ids", () => {
    for (const bad of [
      "../x",
      "a/../b",
      "a/..",
      "//evil.example/x",
      "https://evil.example/x",
      "a/b/c",
      "a/b?x",
      "a/b#x",
      "a\\b",
      "",
    ])
      expect(plainPath(bad), bad).toBe(false);
    expect(plainPath("abc/film.mp4")).toBe(true);
    const state = (source: string, media: string) =>
      ({
        current: { _id: "1", source, media },
        playing: true,
        position_ms: 1000,
        at: 500,
      }) as never;
    expect(onOf(state("youtube", "x&autoplay=1"), 500, own)).toBeUndefined();
    expect(onOf(state("youtube", "dQw4w9WgXcQ"), 1500, own)?.pos).toBe(2);
    expect(onOf(state("file", "abc/film.mp4"), 500, own + "/")?.address).toBe(
      `${own}/attachments/abc/film.mp4`,
    );
  });

  describe("YouTube's frame", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());
    const on: On = {
      id: "v",
      youtube: true,
      address: "dQw4w9WgXcQ",
      playing: true,
      pos: 0,
    };
    it("is believed only from that frame and that origin", () => {
      const place = document.createElement("div");
      document.body.append(place);
      const said = vi.fn();
      const player = new WatchPlayer(place, said);
      player.set(on, { may: true, lang: "en" });
      const frame = place.querySelector("iframe")!;
      expect(new URL(frame.src).origin).toBe(
        "https://www.youtube-nocookie.com",
      );
      expect(frame.getAttribute("sandbox")).not.toContain("top-navigation");
      const error = (origin: string, source: MessageEventSource | null) =>
        window.dispatchEvent(
          new MessageEvent("message", {
            data: JSON.stringify({ event: "onError", info: 150 }),
            origin,
            source,
          }),
        );
      error("https://evil.example", frame.contentWindow);
      error("https://www.youtube-nocookie.com", window);
      expect(said).not.toHaveBeenCalled();
      error("https://www.youtube-nocookie.com", frame.contentWindow);
      expect(said).toHaveBeenCalledWith({ t: "failed", id: "v" });
      player.gone();
      expect(place.querySelector("iframe")).toBeNull();
    });
  });
});
