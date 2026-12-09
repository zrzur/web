/**
 * What a username may be, as the server checks it (backend
 * `USERNAME_CODEPOINT_REGEX`, 2..=32): Latin letters, digits, `_` and `.`,
 * no two dots in a row, like Discord. The display name is where any script
 * goes (owner, 2026-12-09: no Arabic usernames).
 */
export const USERNAME_PATTERN = "[A-Za-z0-9_.]+";

const ALLOWED = /^[A-Za-z0-9_.]+$/;

export type UsernameProblem = "short" | "characters" | "dots" | undefined;

/**
 * The first thing wrong with a username, if anything
 * @param value What was typed (trimmed)
 */
export function usernameProblem(value: string): UsernameProblem {
  if (!ALLOWED.test(value)) return "characters";
  if (value.includes("..")) return "dots";
  if (value.length < 2) return "short";
  return undefined;
}
