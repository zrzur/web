import { createRoot, createSignal } from "solid-js";

/**
 * Whether the call's connection details are open (opened from "Voice
 * connected" on the call card). Closes when the call changes.
 */
export const [connectionDetailsOpen, setConnectionDetailsOpen] = createRoot(
  () => createSignal(false),
);
