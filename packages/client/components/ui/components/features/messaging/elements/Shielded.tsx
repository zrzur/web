import { JSX, Show } from "solid-js";

import { lazyRetry } from "@revolt/ui/components/utils/lazyRetry";

// Zrzur Shield's cover loads only when some media is covered (the installed
// shell has a size limit, scripts/precacheShell.mjs)
const ShieldedMedia = lazyRetry(
  () => import("./ShieldedMedia").then((m) => ({ default: m.ShieldedMedia })),
  () => null,
);

/**
 * Media as it is, or under Zrzur Shield's cover when `shield` says so
 * (see `ShieldedMedia`)
 */
export function Shielded(props: {
  shield?: "blur" | "block";
  fill?: boolean;
  children: JSX.Element;
}) {
  return (
    <Show when={props.shield} fallback={props.children}>
      <ShieldedMedia shield={props.shield} fill={props.fill}>
        {props.children}
      </ShieldedMedia>
    </Show>
  );
}
