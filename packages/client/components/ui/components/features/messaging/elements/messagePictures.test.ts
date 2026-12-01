import { describe, expect, it, vi } from "vitest";

import {
  type PictureFile,
  messagePictureUrl,
  picturesOf,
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

describe("picturesOf", () => {
  it("takes picture attachments and the uploaded picture of a bot's embed", () => {
    const board = file("board", { type: "Image" });
    const shot = file("shot", { type: "Image" });
    const pictures = picturesOf({
      attachments: [shot, file("doc", { type: "File" })],
      embeds: [
        { type: "Text", media: board },
        { type: "Text", media: file("clip", { type: "Video" }) },
        { type: "Website" },
      ],
    });
    expect(pictures).toEqual([shot, board]);
  });

  it("has none for a message of text alone", () => {
    expect(picturesOf({})).toEqual([]);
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
