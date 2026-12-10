import { JSX, Match, Switch, createResource } from "solid-js";

import type { Message } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  isFlagged,
  loadMediaFilter,
  mediaSafetyModel,
  sensitiveMediaFor,
} from "@revolt/client/sensitiveMedia";
import { lazyRetry } from "@revolt/ui/components/utils/lazyRetry";

// the cover loads only when a picture is covered (the installed shell has a
// size limit, scripts/precacheShell.mjs)
const ShieldedMedia = lazyRetry(
  () => import("./ShieldedMedia").then((m) => ({ default: m.ShieldedMedia })),
  () => null,
);

/**
 * Sensitive-media filter (proposal 0026): a picture this device flags is
 * blurred or hidden, as the person chose for this kind of conversation.
 * While the check runs the picture is drawn softly blurred, so nothing
 * flagged is ever on screen sharp; one that passes sharpens. Without a
 * model, or when the person shows everything here, the picture is as it is.
 */
export function SensitiveMedia(props: {
  /** Address of the picture as drawn */
  url: string;
  message?: Message;
  children: JSX.Element;
}) {
  const client = useClient();
  const action = () => sensitiveMediaFor(props.message);
  const model = () => mediaSafetyModel(client());
  const [flagged] = createResource(
    () => {
      const modelUrl = model();
      if (modelUrl) loadMediaFilter(client());
      return modelUrl && props.url && action()
        ? { url: props.url, modelUrl }
        : undefined;
    },
    ({ url, modelUrl }) => isFlagged(url, modelUrl),
  );

  return (
    <Switch fallback={props.children}>
      <Match when={flagged.loading}>
        <Checking data-sensitive-check aria-busy="true">
          {props.children}
        </Checking>
      </Match>
      <Match when={flagged() && action()}>
        <ShieldedMedia shield={action()} reason="sensitive" fill>
          {props.children}
        </ShieldedMedia>
      </Match>
    </Switch>
  );
}

const Checking = styled("div", {
  base: {
    width: "100%",
    height: "100%",
    filter: "blur(24px)",
    pointerEvents: "none",
    userSelect: "none",
  },
});
