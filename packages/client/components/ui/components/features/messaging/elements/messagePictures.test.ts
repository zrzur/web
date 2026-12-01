import { describe, expect, it, vi } from "vitest";

import {
  type PictureFile,
  messagePictureUrl,
  pictureUrlsOf,
  readyPictures,
} from "./messagePictures";

const CDN = "https://cdn.zrzur.com/attachments";

function file(
  id: string,
  metadata: PictureFile["metadata"],
  filename = "ludo.gif",
): PictureFile {
  return {
    id,
    filename,
    metadata,
    createFileURL: () => `${CDN}/${id}`,
  };
}

describe("messagePictureUrl", () => {
  it("fetches an animated picture from its final address, without the redirect", () => {
    expect(
      messagePictureUrl(file("a", { type: "Image", animated: true })),
    ).toBe(`${CDN}/a/ludo.gif`);
  });

  it("encodes the file name as one part of the address", () => {
    expect(
      messagePictureUrl(
        file("a", { type: "Image", animated: true }, "board #2/ لودو.gif"),
      ),
    ).toBe(`${CDN}/a/${encodeURIComponent("board #2/ لودو.gif")}`);
  });

  it("keeps the server's preview for a still picture or an unknown one", () => {
    expect(
      messagePictureUrl(file("a", { type: "Image", animated: false })),
    ).toBe(`${CDN}/a`);
    expect(messagePictureUrl(file("a", { type: "Image" }))).toBe(`${CDN}/a`);
  });
});

describe("pictureUrlsOf", () => {
  it("lists every picture a message shows, once each", () => {
    const board = file("board", { type: "Image", animated: true });
    const shot = file("shot", { type: "Image" });
    const thumb = file("thumb", { type: "Image" });
    expect(
      pictureUrlsOf({
        attachments: [shot, file("doc", { type: "File" })],
        embeds: [
          {
            type: "Text",
            media: board,
            thumbnail: thumb,
            proxiedImageURL: "https://proxy/letter.png",
          },
          { type: "Text", media: file("clip", { type: "Video" }) },
          { type: "Image", proxiedURL: "https://proxy/cat.gif" },
          { type: "Website", image: { proxiedURL: "https://proxy/page.jpg" } },
          { type: "Image", proxiedURL: "https://proxy/cat.gif" },
        ],
      }),
    ).toEqual([
      `${CDN}/shot`,
      `${CDN}/board/ludo.gif`,
      `${CDN}/thumb`,
      "https://proxy/letter.png",
      "https://proxy/cat.gif",
      "https://proxy/page.jpg",
    ]);
  });

  it("has none for a message of text alone", () => {
    expect(pictureUrlsOf({})).toEqual([]);
  });
});

describe("readyPictures", () => {
  it("is ready once every picture is", async () => {
    const asked: string[] = [];
    await readyPictures(["x", "y"], 1000, async (url) => {
      asked.push(url);
    });
    expect(asked).toEqual(["x", "y"]);
  });

  it("waits no longer than it may, and never fails", async () => {
    vi.useFakeTimers();
    try {
      let done = false;
      readyPictures(["slow"], 1500, () => new Promise(() => {})).then(
        () => (done = true),
      );
      await vi.advanceTimersByTimeAsync(1499);
      expect(done).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(done).toBe(true);
    } finally {
      vi.useRealTimers();
    }

    await expect(
      readyPictures(["broken"], 1000, () => Promise.reject(new Error("404"))),
    ).resolves.toBeUndefined();
  });

  it("fetches a picture once when two messages ask for it together", async () => {
    let calls = 0;
    const load = () => {
      calls++;
      return new Promise((resolve) => setTimeout(resolve, 5));
    };
    await Promise.all([
      readyPictures(["same"], 1000, load),
      readyPictures(["same"], 1000, load),
    ]);
    expect(calls).toBe(1);
  });
});
