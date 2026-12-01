/**
 * Pictures of a message: where each is fetched from, and getting them ready
 * before a message that just arrived is shown.
 *
 * A game bot posts a new board picture with every move. Each new message
 * used to show its empty, reserved box first and the picture a moment
 * later (the owner, 2026-12-01: "really bad"). Two things made that moment:
 *
 * - the picture is a new file every time, so the browser can only fetch it
 *   once the message is on screen (about 0.2–0.7 s: the media server makes
 *   the preview on the first request, and an animated GIF took one more
 *   round trip through a redirect that nothing may store);
 * - the picture stayed hidden until its `load` event and then faded in, so
 *   even a picture the browser already had flashed the empty box.
 *
 * An edit that changes a picture (the bot fills in a letter, moves a piece)
 * did the same: the message was drawn again at once with the new address,
 * and the box stood empty until the new picture came.
 *
 * Now a message from someone else that arrives while the channel is open
 * waits until its pictures are fetched and decoded (`readyPictures`, at
 * most `READY_WAIT_MS`); an edited message keeps showing its previous
 * pictures until the new ones are ready, then changes at once
 * (`createSettled`); and a picture the browser already has shows at once
 * (`Attachment`). This holds for every kind of picture in a message.
 */

/** The longest a message waits for its pictures before it shows anyway */
export const READY_WAIT_MS = 1500;

/** What a picture's address is made from (the SDK's `File`) */
export interface PictureFile {
  id: string;
  filename?: string;
  contentType?: string;
  metadata: { type: string; animated?: boolean | null };
  createFileURL(): string | undefined;
}

/**
 * Address of a picture in a message.
 *
 * The plain file address answers an animated picture with a redirect to
 * `/{tag}/{id}/{file name}`, marked `private, no-store`: every viewer, every
 * time, waits for the media server before the GIF itself is asked for. An
 * animated one is fetched from its final address straight away, which
 * Cloudflare and the browser keep. A still picture keeps the preview the
 * server makes (smaller than the original).
 */
export function messagePictureUrl(file: PictureFile): string | undefined {
  const base = file.createFileURL();
  if (!base) return;
  if (file.metadata.type === "Image" && file.metadata.animated === true) {
    if (file.filename) return `${base}/${encodeURIComponent(file.filename)}`;
  }
  return base;
}

/** A message's embed, as far as its pictures go (the SDK's embed classes) */
export interface EmbedWithPictures {
  type: string;
  /** an uploaded picture of a bot's embed (`Text`) */
  media?: PictureFile;
  /** an uploaded thumbnail of a bot's embed (`Text`) */
  thumbnail?: PictureFile;
  /** a linked picture (`Image`) */
  proxiedURL?: string;
  /** the picture and thumbnail at a link of a bot's embed (`Text`) */
  proxiedImageURL?: string;
  proxiedThumbnailURL?: string;
  /** the picture of a link preview (`Website`) */
  image?: { proxiedURL?: string };
}

/** The parts of a message that can carry pictures */
export interface MessageWithPictures {
  attachments?: PictureFile[];
  embeds?: EmbedWithPictures[];
}

/**
 * Addresses of every picture a message shows: picture attachments, the
 * uploaded picture and thumbnail of a bot's embed, linked pictures and the
 * pictures of link previews. Small icons are left out.
 */
export function pictureUrlsOf(message: MessageWithPictures): string[] {
  const urls: (string | undefined)[] = [];
  for (const file of message.attachments ?? []) {
    if (file.metadata.type === "Image") urls.push(messagePictureUrl(file));
  }
  for (const embed of message.embeds ?? []) {
    switch (embed.type) {
      case "Text":
        if (embed.media?.metadata.type === "Image") {
          urls.push(messagePictureUrl(embed.media));
        }
        if (embed.thumbnail) urls.push(embed.thumbnail.createFileURL());
        urls.push(embed.proxiedImageURL, embed.proxiedThumbnailURL);
        break;
      case "Image":
        urls.push(embed.proxiedURL);
        break;
      case "Website":
        urls.push(embed.image?.proxiedURL);
        break;
    }
  }
  return [...new Set(urls.filter((url): url is string => !!url))];
}

/** Fetches and decodes one picture (an `Image` the page can draw from) */
export type PictureLoader = (url: string) => Promise<unknown>;

/** Pictures being got ready, kept so a second ask shares the first */
const pending = new Map<string, Promise<unknown>>();

/** The browser's own: fetch, then decode, so drawing it costs nothing */
const browserLoader: PictureLoader = (url) => {
  const image = new Image();
  image.decoding = "async";
  image.src = url;
  return image.decode();
};

/**
 * Get these pictures ready to draw, for at most `wait` ms. Never fails: a
 * picture that can't be fetched shows its own failure when drawn.
 */
export function readyPictures(
  urls: string[],
  wait = READY_WAIT_MS,
  load: PictureLoader = browserLoader,
): Promise<void> {
  if (!urls.length) return Promise.resolve();

  const all = Promise.all(
    urls.map((url) => {
      let ready = pending.get(url);
      if (!ready) {
        ready = load(url).catch(() => undefined);
        pending.set(url, ready);
        // a picture once ready is in the browser's memory: forget it here
        ready.finally(() => pending.delete(url));
      }
      return ready;
    }),
  ).then(() => undefined);

  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, wait);
    all.then(() => {
      clearTimeout(timer);
      resolve();
    });
  });
}
