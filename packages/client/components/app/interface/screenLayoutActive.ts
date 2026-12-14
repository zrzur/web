import { createSignal } from "solid-js";

import { useDevice } from "@revolt/common";
import { useState } from "@revolt/state";
import {
  TALL_QUERY,
  layoutActive,
} from "@revolt/state/stores/screenLayoutLogic";

// whether the window is tall now: follows a screen turned on its side at
// once, without a reload
const query =
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia(TALL_QUERY)
    : undefined;
const [tall, setTall] = createSignal(!!query?.matches);
query?.addEventListener?.("change", (event) => setTall(event.matches));

/** Whether the window is tall (a screen turned on its side) */
export const tallWindow = tall;

/**
 * Whether the window is in parts now (Screen layout on, and for
 * Automatic a tall window). Never on phones, which have their own layout.
 */
export function useScreenLayoutOn() {
  const state = useState();
  const device = useDevice();
  return () =>
    device.layout() !== "phone" &&
    layoutActive(state.screenLayout.mode, tall());
}

/**
 * Whether a part shows the channel list: the one beside the server list
 * steps aside then (with no such part, it stays where it always is)
 */
export function useChannelListInParts() {
  const state = useState();
  const on = useScreenLayoutOn();
  return () =>
    on() && state.screenLayout.parts.some((part) => part.kind === "channels");
}
