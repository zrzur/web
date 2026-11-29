import { createRoot } from "solid-js";
import { describe, expect, it, vi } from "vitest";

const URL = "https://cdn.zrzur.com/backgrounds/abc";

describe("remembered banner colours", () => {
  it("paints a colour read before at once, from any media host", async () => {
    localStorage.setItem(
      "zrzur:banner-colours",
      JSON.stringify({ "/backgrounds/abc": "#cfe780", "/bad": "red" }),
    );
    vi.resetModules();
    const theme = await import("./profileTheme");
    expect(theme.knownBannerColour(URL)).toBe("#cfe780");
    expect(
      theme.knownBannerColour("http://localhost:5173/backgrounds/abc"),
    ).toBe("#cfe780");
    // only real colours are trusted from storage
    expect(theme.knownBannerColour("https://x/bad")).toBeUndefined();
    await expect(theme.readBannerColour(URL)).resolves.toBe("#cfe780");

    // the card gets the colour on its first paint, with no wait
    createRoot((dispose) => {
      const style = theme.createProfileTheme(() => URL)() as Record<
        string,
        string
      >;
      expect(style["--profile-top"]).toBeDefined();
      expect(style["background-image"]).toContain("var(--profile-top)");
      dispose();
    });
  });

  it("starts empty when storage holds something broken", async () => {
    localStorage.setItem("zrzur:banner-colours", "{not json");
    vi.resetModules();
    const theme = await import("./profileTheme");
    expect(theme.knownBannerColour(URL)).toBeUndefined();
  });
});
