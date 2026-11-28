// Owner, 2026-11-29: the full screen button of a call took the whole call
// with it. A shared screen now has its own: only its tile on the whole
// screen, and Escape (the browser's) or the same button leaves.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  toggleScreenFullscreen,
  watchScreenFullscreen,
} from "./screenFullscreen";

/** A document whose full screen we play */
function fakeDocument(enabled = true) {
  let current: Element | null = null;
  const target = new EventTarget();
  const doc = {
    get fullscreenElement() {
      return current;
    },
    fullscreenEnabled: enabled,
    exitFullscreen: vi.fn(async () => {
      current = null;
      target.dispatchEvent(new Event("fullscreenchange"));
    }),
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
  };
  const enter = (element: Element | null) => {
    current = element;
    target.dispatchEvent(new Event("fullscreenchange"));
  };
  return { doc: doc as unknown as Document, enter, raw: doc };
}

let tile: HTMLDivElement;
let video: HTMLVideoElement & { webkitEnterFullscreen?: () => void };

beforeEach(() => {
  tile = document.createElement("div");
  video = document.createElement("video");
  tile.append(video);
  document.body.append(tile);
});
afterEach(() => {
  document.body.innerHTML = "";
});

describe("a shared screen on the whole screen", () => {
  it("asks for the tile alone, not the call around it", () => {
    const { doc } = fakeDocument();
    tile.requestFullscreen = vi.fn(async () => undefined);
    toggleScreenFullscreen(tile, video, doc);
    expect(tile.requestFullscreen).toHaveBeenCalledOnce();
  });

  it("the same button leaves it", () => {
    const { doc, enter, raw } = fakeDocument();
    enter(tile);
    toggleScreenFullscreen(tile, video, doc);
    expect(raw.exitFullscreen).toHaveBeenCalledOnce();
  });

  it("from the full-screen call, it is the screen that goes on top", () => {
    const { doc, enter, raw } = fakeDocument();
    enter(document.body);
    tile.requestFullscreen = vi.fn(async () => undefined);
    toggleScreenFullscreen(tile, video, doc);
    expect(raw.exitFullscreen).not.toHaveBeenCalled();
    expect(tile.requestFullscreen).toHaveBeenCalledOnce();
  });

  it("iPhone Safari: the video's own player, never an error", async () => {
    const { doc } = fakeDocument(false);
    video.webkitEnterFullscreen = vi.fn();
    toggleScreenFullscreen(tile, video, doc);
    expect(video.webkitEnterFullscreen).toHaveBeenCalledOnce();
  });

  it("a refused full screen falls back to the video's player", async () => {
    const { doc } = fakeDocument();
    tile.requestFullscreen = vi.fn(async () => {
      throw new Error("NotAllowedError");
    });
    video.webkitEnterFullscreen = vi.fn();
    toggleScreenFullscreen(tile, video, doc);
    await new Promise((resolve) => setTimeout(resolve));
    expect(video.webkitEnterFullscreen).toHaveBeenCalledOnce();
  });

  it("knows when it is on, and when Escape took it off", () => {
    const { doc, enter } = fakeDocument();
    const seen: boolean[] = [];
    const stop = watchScreenFullscreen(
      () => tile,
      (on) => seen.push(on),
      doc,
    );
    enter(tile);
    enter(null);
    enter(document.body);
    expect(seen).toEqual([true, false, false]);
    stop();
    enter(tile);
    expect(seen).toHaveLength(3);
  });

  it("a tile that goes away (the share ended) takes the full screen with it", () => {
    const { doc, enter, raw } = fakeDocument();
    const stop = watchScreenFullscreen(
      () => tile,
      () => undefined,
      doc,
    );
    enter(tile);
    stop();
    expect(raw.exitFullscreen).toHaveBeenCalledOnce();
  });
});
