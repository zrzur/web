/**
 * Reading a text attachment for its preview in a message (`TextFile`)
 */

/** What is known about an attachment before it is downloaded */
export interface TextFileFacts {
  metadata: { type: string };
  contentType?: string;
  filename?: string;
}

/** Lines shown before the preview is expanded */
export const PREVIEW_LINES = 6;

/** Most characters shown even when expanded; the rest is in the download */
export const PREVIEW_MAX_CHARS = 100_000;

/** Files up to this size load by themselves (a 4000-character message is
 * at most 16 kB); bigger ones wait for a tap, as do all while saving data */
export const AUTO_LOAD_MAX_BYTES = 512_000;

const TEXT_NAME = /\.(txt|text|log)$/i;

/**
 * Whether an attachment is shown as readable text. The file server marks
 * `text/plain` files as Text; one uploaded by a bot or another app may come
 * as a plain File with a `text/plain; charset=…` type or only a `.txt` name.
 * @param file Attachment
 */
export function isTextAttachment(file: TextFileFacts): boolean {
  if (file.metadata.type === "Text") return true;
  if (file.metadata.type !== "File") return false;
  const type = (file.contentType ?? "").toLowerCase();
  if (type.startsWith("text/plain")) return true;
  return (
    TEXT_NAME.test(file.filename ?? "") &&
    (type === "" || type === "application/octet-stream")
  );
}

/**
 * Address of the file's text. The file server answers `/original` with a
 * redirect to `/{name}`; asking for the name skips that step (and, in local
 * development behind a proxy, a relative redirect that leaves the proxy).
 * @param originalUrl File's `/original` address
 * @param filename File name
 */
export function textFileUrl(originalUrl: string, filename?: string): string {
  if (!filename || !originalUrl.endsWith("/original")) return originalUrl;
  return (
    originalUrl.slice(0, -"original".length) + encodeURIComponent(filename)
  );
}

/**
 * Whether an answer is a web page instead of the file (a sign-in or error
 * page, or a development server's own page): never shown as the text
 * @param contentType Content-Type of the answer
 * @param filename File name
 */
export function isWebPageAnswer(
  contentType: string | null,
  filename?: string,
): boolean {
  return (
    /^text\/html\b/i.test(contentType ?? "") &&
    !/\.html?$/i.test(filename ?? "")
  );
}

/**
 * Text of a file: UTF-8 unless a byte order mark says UTF-16. Bytes that are
 * not valid text show as � instead of failing.
 * @param bytes File contents
 */
export function decodeText(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (view[0] === 0xff && view[1] === 0xfe)
    return new TextDecoder("utf-16le").decode(view.subarray(2));
  if (view[0] === 0xfe && view[1] === 0xff)
    return new TextDecoder("utf-16be").decode(view.subarray(2));
  // TextDecoder drops a UTF-8 byte order mark by itself
  return new TextDecoder("utf-8").decode(view);
}

/** The preview of a text */
export interface TextPreview {
  /** The first lines, shown folded */
  head: string;
  /** The text shown unfolded (cut at PREVIEW_MAX_CHARS) */
  full: string;
  /** Number of lines in the whole text */
  lines: number;
  /** Whether unfolding shows more than the folded view */
  foldable: boolean;
  /** Whether the text is longer than what the preview shows */
  cut: boolean;
}

/**
 * Split a text for its preview
 * @param text Whole text
 * @param maxLines Lines shown folded
 */
export function previewText(
  text: string,
  maxLines = PREVIEW_LINES,
): TextPreview {
  const normalised = text.replace(/\r\n?/g, "\n");
  // a final newline does not make one more line
  const all = normalised.replace(/\n$/, "").split("\n");
  const lines = all.length;
  const head = all.slice(0, maxLines).join("\n");
  const cut = normalised.length > PREVIEW_MAX_CHARS;
  let end = PREVIEW_MAX_CHARS;
  // never between the two halves of an emoji
  const last = normalised.charCodeAt(end - 1);
  if (last >= 0xd800 && last <= 0xdbff) end--;
  const full = cut ? normalised.slice(0, end) : normalised;
  return {
    head,
    full,
    lines,
    // long single lines also wrap past the folded height
    foldable: lines > maxLines || head.length > maxLines * 80,
    cut,
  };
}
