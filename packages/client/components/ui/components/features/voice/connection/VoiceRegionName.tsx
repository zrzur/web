import { Show } from "solid-js";

import { styled } from "styled-system/jsx";

import { useVoiceRegion } from "./voiceRegion";

type VoiceNode = { name: string; public_url: string };

/**
 * "· Frankfurt" beside "Voice connected": the voice server a call is on.
 * Loaded once a call connects (it and the node list stay out of the app
 * shell, see scripts/precacheShell.mjs).
 */
export default function VoiceRegionName(props: {
  nodes: VoiceNode[] | undefined;
  url: string | undefined;
}) {
  const regionOf = useVoiceRegion();
  const region = () => regionOf(props.nodes, props.url).region;
  return (
    <Show when={region()}>
      <VoiceRegion data-testid="voice-region">{region()}</VoiceRegion>
    </Show>
  );
}

const VoiceRegion = styled("span", {
  base: {
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    fontSize: "11px",
    fontWeight: 600,
    color: "var(--z-fg-muted)",
    "&::before": { content: "'·'", marginInlineEnd: "6px" },
  },
});
