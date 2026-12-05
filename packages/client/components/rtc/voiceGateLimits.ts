/**
 * The input sensitivity slider's range and default: what the Voice store
 * needs at start. The gate itself (voiceGate.ts) loads with a call or the
 * voice settings, not with the files the app installs up front
 * (scripts/precacheShell.mjs).
 */

/** Slider range of the manual threshold (dBFS) */
export const THRESHOLD_MIN_DB = -80;
export const THRESHOLD_MAX_DB = 0;
/** Manual threshold of someone who never moved the slider */
export const DEFAULT_THRESHOLD_DB = -50;

/** A stored threshold, kept inside the slider's range */
export function clampThreshold(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_THRESHOLD_DB;
  return Math.min(THRESHOLD_MAX_DB, Math.max(THRESHOLD_MIN_DB, value));
}
