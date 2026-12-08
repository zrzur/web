/**
 * A rough guide to how hard a new password is to guess, shown while it is
 * typed. It only advises: the server's own rules decide what is accepted.
 *
 * 0: empty, 1: weak, 2: fair, 3: good, 4: strong
 */
export type Strength = 0 | 1 | 2 | 3 | 4;

/** Same minimum as the form and the server (MIN_PASSWORD_LENGTH) */
const MINIMUM = 10;

export function passwordStrength(value: string): Strength {
  if (!value) return 0;

  const length = [...value].length;
  // too short, or one character over and over ("aaaaaaaaaa", "1212121212")
  if (length < MINIMUM || new Set(value).size < 4) return 1;

  const kinds = [
    /\p{Ll}/u, // lower case
    /\p{Lu}/u, // upper case
    /\p{N}/u, // digits
    /[^\p{L}\p{N}]/u, // anything else: symbols, spaces
  ].filter((kind) => kind.test(value)).length;

  // letters of scripts without case (Arabic, Chinese) count like a mix
  const uncased = /[\p{Lo}]/u.test(value) ? 1 : 0;

  let points = kinds + uncased;
  if (length >= 14) points += 1;
  if (length >= 20) points += 1;

  if (points >= 5) return 4;
  if (points >= 4) return 3;
  if (points >= 2) return 2;
  return 1;
}
