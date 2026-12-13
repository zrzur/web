/**
 * New features stay off until the person turns them on in Advanced
 * (Maher, 2026-12-13): nothing new changes the app by itself.
 */
import { useState } from "@revolt/state";

export type Feature =
  | "advanced:video_tab"
  | "advanced:own_window"
  | "advanced:browser";

/** Whether the person turned this feature on (this device only) */
export function useFeature(key: Feature) {
  const state = useState();
  return () => !!state.settings.getValue(key);
}

/** The desktop app can show the browser (proposal 0041) */
export const browserBuiltIn = () =>
  typeof window !== "undefined" && !!window.native?.browser;

/** The browser is on: the desktop app, and turned on in Advanced */
export function useInAppBrowser() {
  const on = useFeature("advanced:browser");
  return () => browserBuiltIn() && on();
}
