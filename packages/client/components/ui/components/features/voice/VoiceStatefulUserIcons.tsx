import { Show } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useState } from "@revolt/state";

import { Symbol } from "../../utils/Symbol";

/** "Live" on someone who shares their screen: a small red label */
const LiveLabel = styled("span", {
  base: {
    flexShrink: 0,
    display: "inline-flex",
    alignItems: "center",
    minHeight: "16px",
    padding: "0 5px",
    borderRadius: "3px",
    background: "var(--z-live-badge)",
    color: "#fff",
    fontSize: "10px",
    lineHeight: "12px",
    fontWeight: 800,
    textTransform: "uppercase",
    whiteSpace: "nowrap",
  },
});

/**
 * Component that shows user voice status icons populated with client state
 */
export function VoiceStatefulUserIcons(props: {
  userId: string;
  muted?: boolean;
  deafened?: boolean;
  camera?: boolean;
  screenshare?: boolean;
  serverMuted?: boolean;
  serverDeafened?: boolean;
}) {
  const { t } = useLingui();
  const state = useState();

  const isMuted = () =>
    state.voice.getUserMuted(props.userId) ? "by-user" : props.muted || false;

  return (
    <>
      <Show when={props.serverMuted}>
        <Symbol
          size={16}
          color="var(--z-danger)"
          aria-label={t`Server muted`}
          title={t`Server muted`}
        >
          call-mic-off
        </Symbol>
      </Show>
      <Show when={props.serverDeafened}>
        <Symbol
          size={16}
          color="var(--z-danger)"
          aria-label={t`Server deafened`}
          title={t`Server deafened`}
        >
          call-headphones-off
        </Symbol>
      </Show>
      <Show when={isMuted() && !props.serverMuted}>
        <Symbol
          size={16}
          role="img"
          aria-hidden={false}
          aria-label={
            isMuted() === "by-user" ? t`You muted this user.` : t`Muted`
          }
          color={
            isMuted() === "by-user" ? "var(--md-sys-color-error)" : undefined
          }
          use:floating={{
            tooltip:
              isMuted() === "by-user"
                ? {
                    placement: "top",
                    content: t`You muted this user.`,
                  }
                : undefined,
          }}
        >
          call-mic-off
        </Symbol>
      </Show>
      <Show when={props.deafened && !props.serverDeafened}>
        <Symbol
          size={16}
          role="img"
          aria-hidden={false}
          aria-label={t`Deafened`}
        >
          call-headphones-off
        </Symbol>
      </Show>
      <Show when={props.camera}>
        <Symbol size={16}>call-camera</Symbol>
      </Show>
      <Show when={props.screenshare}>
        {/* one more small grey icon was not seen among the others */}
        <LiveLabel>
          {t({ message: "Live", context: "tournament status" })}
        </LiveLabel>
      </Show>
    </>
  );
}
