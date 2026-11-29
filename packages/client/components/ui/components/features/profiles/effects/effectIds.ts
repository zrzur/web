/**
 * What every screen may need to know about profile effects. Every effect is
 * a creator's file (`c:<id>`); Zrzur's own drawn effects were removed on
 * 2026-11-26 and are uploaded as community designs instead.
 */

/**
 * How long an effect plays when its file says nothing of its length: the
 * base limit. A file that says plays its own length (owner, 2026-11-29: an
 * 8 s effect, which a creator's rank allows, was cut off after 4 s).
 */
export const EFFECT_DURATION_MS = 4000;

/** Longest any effect plays, whatever its file says: the highest rank's limit */
export const EFFECT_LONGEST_MS = 60_000;

/**
 * One play of an effect's file: its own length, kept within the limits; the
 * base length when the file says nothing
 */
export function effectPlayMs(length: number | undefined) {
  if (!length || !Number.isFinite(length)) return EFFECT_DURATION_MS;
  return Math.min(EFFECT_LONGEST_MS, Math.max(500, length));
}
