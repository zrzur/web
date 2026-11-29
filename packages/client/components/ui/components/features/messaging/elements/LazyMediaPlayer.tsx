import { type ComponentProps, Suspense } from "solid-js";

import { lazy } from "@revolt/common/lib/lazyPart";

import type { MediaPlayer as Player } from "./MediaPlayer";

/**
 * The video and audio player loads when one is on screen, not with the app:
 * the app's first download was over its limit for 26.3.3. Its place is held
 * by the box it sits in (SizedContent), and the wait stays here, never
 * blanking the messages around it.
 */
const Loaded = lazy(() =>
  import("./MediaPlayer").then((module) => ({ default: module.MediaPlayer })),
);

export function MediaPlayer(props: ComponentProps<typeof Player>) {
  return (
    <Suspense>
      <Loaded {...props} />
    </Suspense>
  );
}
