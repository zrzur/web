/**
 * A message longer than the limit becomes a text file, `message.txt`, as on
 * Discord: pasted text that would take the message over the limit, or the
 * whole text when Enter is pressed on a message that is already too long.
 */

/** The name Discord gives the file, kept so people recognise it */
export const LONG_MESSAGE_FILE_NAME = "message.txt";

/**
 * Length of a message as the server counts it: Unicode characters (Rust
 * `chars().count()`), not UTF-16 units. An emoji such as 😀 is one, an
 * Arabic letter is one; a flag or a family emoji is several, as there.
 * @param text Message text
 * @returns Number of characters
 */
export function messageLength(text: string): number {
  let count = 0;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    // a high surrogate followed by a low one is a single character
    if (unit >= 0xd800 && unit <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) i++;
    }
    count++;
  }
  return count;
}

/**
 * Size of the text once written to the file (UTF-8, as it is uploaded)
 * @param text Text
 * @returns Bytes
 */
export function textFileSize(text: string): number {
  return new TextEncoder().encode(text).length;
}

/**
 * The file a long message is sent as
 * @param text Text, kept exactly as written
 * @returns File
 */
export function longMessageFile(text: string): File {
  return new File([text], LONG_MESSAGE_FILE_NAME, {
    type: "text/plain",
  });
}

/** What the composer knows when text could become a file */
export interface LongMessageRules {
  /** Most characters in a message for this person */
  maxLength: number;
  /** Whether files may be sent here */
  canUpload: boolean;
  /** Biggest file allowed here, in bytes */
  maxFileSize: number;
  /** Files already waiting in the draft */
  filesInDraft: number;
  /** Most files in one message */
  maxFiles: number;
}

/**
 * Whether this text can be turned into a file here: files are allowed, there
 * is room for one more, and the file is not too big. Otherwise the text stays
 * in the box and the "too long" note says what to do.
 * @param text Text
 * @param rules Rules
 */
export function canBecomeFile(text: string, rules: LongMessageRules): boolean {
  return (
    rules.canUpload &&
    text.trim().length > 0 &&
    rules.filesInDraft < rules.maxFiles &&
    textFileSize(text) <= rules.maxFileSize
  );
}

/**
 * Whether pasted text should become `message.txt` instead of going into the
 * box: the message would be over the limit with it. Exactly at the limit it is
 * pasted as text. The text around the caret counts, so a paste in the middle
 * of a message is judged on the whole message.
 * @param pasted Pasted text
 * @param before Text before the selection
 * @param after Text after the selection
 * @param rules Rules
 */
export function pasteBecomesFile(
  pasted: string,
  before: string,
  after: string,
  rules: LongMessageRules,
): boolean {
  // the box sends its text trimmed, so the limit is checked the same way
  const result = (before + pasted + after).trim();
  return (
    messageLength(result) > rules.maxLength && canBecomeFile(pasted, rules)
  );
}
