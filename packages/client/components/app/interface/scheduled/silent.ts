/**
 * Silent messages: sent without a push or desktop notification. The message
 * flag SuppressNotifications is bit 1 (value 2); the app already draws it on
 * messages. Two ways to send one: start the text with `@silent` (as Discord
 * does; the word is taken off before sending) or turn on "Send silently" in
 * the composer's menu, for the next message.
 */

/** The message flags value of a silent message */
export const SILENT_FLAG = 1 << 1;

const PREFIX = /^@silent(?:\s+|$)/i;

/**
 * Take a leading `@silent` off the text
 * @param content The text as typed
 * @returns The text to send and whether it is silent
 */
export function takeSilentPrefix(content: string | undefined): {
  content: string;
  silent: boolean;
} {
  const text = content ?? "";
  const match = PREFIX.exec(text);
  if (!match) return { content: text, silent: false };
  return { content: text.slice(match[0].length), silent: true };
}

/**
 * The flags to send with a message
 * @param silent Whether it is silent
 */
export function flagsFor(silent: boolean): number | undefined {
  return silent ? SILENT_FLAG : undefined;
}
