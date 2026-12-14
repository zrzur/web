import { describe, expect, it } from "vitest";

import {
  browseFromPath,
  browsePath,
  isBrowsePath,
  isWatchHost,
  pageHost,
  watchPage,
  webPage,
} from "./browsePlace";

const sneak = (text: string) =>
  `/browse/${btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;

describe("watch links in Zrzur (proposal 0041)", () => {
  it("round-trips a watch page through the tab's address", () => {
    for (const page of [
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42#x",
      "https://kick.com/some-streamer",
      "https://www.twitch.tv/videos/123?a=1/2",
    ]) {
      const path = browsePath(page);
      expect(path).toMatch(/^\/browse\/[A-Za-z0-9_-]+$/);
      expect(browseFromPath(path)).toBe(page);
      expect(isBrowsePath(path)).toBe(true);
    }
    expect(browseFromPath("/browse")).toBeUndefined();
    expect(isBrowsePath("/browser-settings")).toBe(false);
  });

  it("knows the video and live sites (no warning first)", () => {
    expect(isWatchHost("www.youtube.com")).toBe(true);
    expect(isWatchHost("m.youtube.com")).toBe(true);
    expect(isWatchHost("kick.com")).toBe(true);
    expect(isWatchHost("clips.twitch.tv")).toBe(true);
    // look-alikes and other sites
    expect(isWatchHost("youtube.com.evil.example")).toBe(false);
    expect(isWatchHost("notyoutube.com")).toBe(false);
    expect(isWatchHost("qq.com")).toBe(false);
    expect(isWatchHost("example.com")).toBe(false);
    expect(watchPage("https://example.com/")).toBeUndefined();
    expect(watchPage("https://youtu.be/x")).toBe("https://youtu.be/x");
  });

  it("opens any web page (Maher, 2026-12-13, evening)", () => {
    expect(browseFromPath(sneak("https://github.com/zrzur"))).toBe(
      "https://github.com/zrzur",
    );
  });

  it("never carries another kind of address", () => {
    for (const bad of [
      "javascript:alert(1)",
      "file:///C:/Windows/win.ini",
      "data:text/html,hi",
      "https://user:pass@youtube.com/",
      "ms-settings:privacy",
    ])
      expect(browseFromPath(sneak(bad))).toBeUndefined();
    expect(browseFromPath("/browse/not*base64")).toBeUndefined();
  });

  it("keeps the app's own address out", () => {
    expect(
      webPage("https://app.zrzur.com/x", "https://app.zrzur.com"),
    ).toBeUndefined();
  });

  it("names the site without www", () => {
    expect(pageHost("https://www.youtube.com/watch")).toBe("youtube.com");
  });
});
