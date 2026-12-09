import { Show, Suspense, createEffect } from "solid-js";

import { lazy } from "@revolt/common/lib/lazyPart";
import { useVoice } from "@revolt/rtc";

/**
 * The desktop app's game overlay (`window.native.overlay`, Zrzur Desktop on
 * Tauri, Windows): who is in your call, who speaks, muted or deafened, in a
 * corner over a game. The page only reports; the app draws.
 */
export type DesktopOverlay = {
  update(
    call: {
      channel?: string;
      people: {
        id: string;
        name: string;
        avatar?: string;
        speaking?: boolean;
        muted?: boolean;
        deafened?: boolean;
        me?: boolean;
        sharing?: boolean;
      }[];
    } | null,
  ): void;
};

/** The overlay bridge, when this desktop app has one */
export function desktopOverlay(): DesktopOverlay | undefined {
  const native = (window as { native?: { overlay?: DesktopOverlay } }).native;
  return typeof native?.overlay?.update === "function"
    ? native.overlay
    : undefined;
}

// LiveKit comes with the first call: so does the part that reads it
const OverlayFeed = lazy(() => import("./OverlayFeed"));

/**
 * Feeds the overlay while you are in a call; nothing at all otherwise (and
 * nothing outside the desktop app).
 */
export function OverlayWorker() {
  const overlay = desktopOverlay();
  const voice = useVoice();
  // a room that lost its connection (and is not rejoining) is no call any
  // more: its people would stay on the overlay
  const inCall = () => !!voice.room() && voice.state() !== "DISCONNECTED";
  // no call: say so, also when this page starts (the app may still show a
  // call from before a reload)
  createEffect(() => {
    if (overlay && !inCall()) overlay.update(null);
  });
  return (
    <Show when={overlay && inCall()}>
      <Suspense>
        <OverlayFeed overlay={overlay!} />
      </Suspense>
    </Show>
  );
}
