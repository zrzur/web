import { describe, expect, it } from "vitest";

import {
  SEARCH,
  browseFromPath,
  browsePath,
  isBrowsePath,
  pageHost,
  readAddress,
  webPage,
} from "./browsePlace";

describe("browser addresses (proposal 0041)", () => {
  it("round-trips any web address through the tab's address", () => {
    for (const page of [
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42#x",
      "https://ar.wikipedia.org/wiki/%D8%B2%D8%B1%D8%B2%D9%88%D8%B1",
      "http://example.com/a/b/c?x=1/2",
    ]) {
      const path = browsePath(page);
      expect(path).toMatch(/^\/browse\/[A-Za-z0-9_-]+$/);
      expect(browseFromPath(path)).toBe(page);
      expect(isBrowsePath(path)).toBe(true);
    }
    expect(isBrowsePath("/browse")).toBe(true);
    expect(browseFromPath("/browse")).toBeUndefined();
    expect(isBrowsePath("/browser-settings")).toBe(false);
  });

  it("never carries another kind of address", () => {
    const sneak = (text: string) =>
      `/browse/${btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
    for (const bad of [
      "javascript:alert(1)",
      "file:///C:/Windows/win.ini",
      "data:text/html,hi",
      "https://user:pass@example.com/",
      "ms-settings:privacy",
    ])
      expect(browseFromPath(sneak(bad))).toBeUndefined();
    expect(browseFromPath("/browse/not*base64")).toBeUndefined();
    expect(browseFromPath("/browse/%2F%2F")).toBeUndefined();
  });

  it("keeps the app's own address out of the browser", () => {
    expect(
      webPage("https://app.zrzur.com/x", "https://app.zrzur.com"),
    ).toBeUndefined();
    expect(webPage("https://zrzur.com/x", "https://app.zrzur.com")).toBe(
      "https://zrzur.com/x",
    );
  });

  it("opens addresses and searches words", () => {
    expect(readAddress("zrzur.com")).toBe("https://zrzur.com/");
    expect(readAddress("www.youtube.com/watch?v=x")).toBe(
      "https://www.youtube.com/watch?v=x",
    );
    expect(readAddress("localhost:3000/a")).toBe("https://localhost:3000/a");
    expect(readAddress(" https://example.com ")).toBe("https://example.com/");
    expect(readAddress("how to stream")).toBe(`${SEARCH}how%20to%20stream`);
    expect(readAddress("قرآن كريم")).toBe(
      SEARCH + encodeURIComponent("قرآن كريم"),
    );
    expect(readAddress("javascript:alert(1)")).toBe(
      SEARCH + encodeURIComponent("javascript:alert(1)"),
    );
    expect(readAddress("file:///C:/x")).toBe(
      SEARCH + encodeURIComponent("file:///C:/x"),
    );
    expect(readAddress("")).toBe("");
  });

  it("names the site without www", () => {
    expect(pageHost("https://www.youtube.com/watch")).toBe("youtube.com");
    expect(pageHost("https://ar.wikipedia.org/")).toBe("ar.wikipedia.org");
  });
});
