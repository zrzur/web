import { describe, expect, it } from "vitest";

import { gifTileMedia } from "./gifTile";

const all = { still: "s.jpg", video: "v.mp4", animated: "a.webp" };

describe("gifTileMedia", () => {
  it("plays the small video when not saving", () => {
    expect(gifTileMedia(false, false, all)).toEqual({
      mode: "video",
      src: "v.mp4",
    });
  });
  it("shows the still with reduced motion", () => {
    expect(gifTileMedia(false, true, all)).toEqual({
      mode: "image",
      src: "s.jpg",
    });
  });
  it("falls back to the animated picture when there is no still", () => {
    expect(gifTileMedia(false, false, { animated: "a.webp" })).toEqual({
      mode: "image",
      src: "a.webp",
    });
  });
  it("loads only the still while saving data", () => {
    expect(gifTileMedia(true, false, all)).toEqual({
      mode: "image",
      src: "s.jpg",
    });
  });
  it("loads nothing while saving data when there is no still", () => {
    expect(gifTileMedia(true, false, { video: "v", animated: "a" })).toEqual({
      mode: "none",
    });
  });
});
