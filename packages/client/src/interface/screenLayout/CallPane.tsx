/**
 * Screen layout: the call you are in, as a part of its own (owner,
 * 2026-12-13: streamers keep Zrzur on a tall screen beside the game).
 *
 * The overlay's voice widget, in the app: who is in the call, who speaks,
 * who is muted or does not hear, and your own mute, deafen and leave. Read
 * across the room at a glance: large pictures, a ring for who speaks.
 * The people come from the call itself (LiveKit, loaded only in a call).
 */
import { Show } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { useNavigate } from "@solidjs/router";
import { css, cx } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { lazy } from "@revolt/common/lib/lazyPart";
import { useVoice } from "@revolt/rtc";
import { useState } from "@revolt/state";
import { Icon } from "@revolt/ui/icons/Icon";

const CallPeople = lazy(() => import("./CallPeople"));

export function CallPane() {
  const voice = useVoice();
  const navigate = useNavigate();
  const { t } = useLingui();

  const channel = () => voice.channel();
  const connected = () => voice.state() === "CONNECTED";
  const state = useState();
  const goToCall = () => {
    const c = channel();
    if (!c) return;
    navigate(
      c.serverId ? `/server/${c.serverId}/channel/${c.id}` : `/channel/${c.id}`,
    );
  };

  return (
    <Show
      when={channel()}
      keyed
      fallback={
        <Empty data-call-part="none">
          <Icon name="waveform" size={28} />
          <strong>
            <Trans>You are not in a call</Trans>
          </strong>
          <span>
            <Trans>
              Join a voice channel and who is in it shows here: who speaks, who
              is muted, and your own controls.
            </Trans>
          </span>
        </Empty>
      }
    >
      {(c) => (
        <Pane data-call-part>
          <Head>
            <button
              type="button"
              class={roomButton}
              onClick={goToCall}
              title={t`Go to the call`}
            >
              <span
                class={stateDot}
                data-connected={connected()}
                aria-hidden="true"
              />
              <span class={roomText}>
                <span class={roomName}>{c.name}</span>
                <span class={roomWhere}>
                  {connected() ? (c.server?.name ?? t`Call`) : t`Connecting…`}
                </span>
              </span>
            </button>
            <div class={controls}>
              <button
                type="button"
                class={control}
                data-off={!voice.unmuted()}
                aria-pressed={!voice.unmuted()}
                aria-label={voice.unmuted() ? t`Mute` : t`Unmute`}
                title={voice.unmuted() ? t`Mute` : t`Unmute`}
                disabled={!voice.speakingPermission}
                onClick={() => voice.toggleMute()}
              >
                <Icon
                  name={voice.unmuted() ? "call-mic" : "call-mic-off"}
                  size={20}
                />
              </button>
              <button
                type="button"
                class={control}
                data-off={voice.deafen()}
                aria-pressed={voice.deafen()}
                aria-label={voice.deafen() ? t`Undeafen` : t`Deafen`}
                title={voice.deafen() ? t`Undeafen` : t`Deafen`}
                onClick={() => voice.toggleDeafen()}
              >
                <Icon
                  name={
                    voice.deafen() ? "call-headphones-off" : "call-headphones"
                  }
                  size={20}
                />
              </button>
              {/* streamer mode at hand while live (proposal 0040): hides
                  email, tag, invites and message previews */}
              <button
                type="button"
                class={control}
                data-on={state.settings.streamerMode}
                aria-pressed={state.settings.streamerMode}
                aria-label={t`Streamer mode`}
                title={
                  state.settings.streamerMode
                    ? t`Streamer mode is on: private details are hidden`
                    : t`Streamer mode: hide private details`
                }
                onClick={() =>
                  (state.settings.streamerMode = !state.settings.streamerMode)
                }
              >
                <Icon
                  name={state.settings.streamerMode ? "eye-slash" : "eye"}
                  size={20}
                />
              </button>
              <button
                type="button"
                class={cx(control, leave)}
                aria-label={t`Leave the call`}
                title={t`Leave the call`}
                onClick={() => voice.disconnect()}
              >
                <Icon name="call-end" size={20} />
              </button>
            </div>
          </Head>
          <Show when={connected()}>
            <CallPeople />
          </Show>
        </Pane>
      )}
    </Show>
  );
}

const Pane = styled("div", {
  base: {
    flex: 1,
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
  },
});

const Head = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "8px 10px",
    borderBottom: "1px solid var(--z-border-subtle)",
    flexShrink: 0,
  },
});

const roomButton = css({
  all: "unset",
  position: "relative",
  cursor: "pointer",
  flex: 1,
  minWidth: 0,
  display: "flex",
  alignItems: "center",
  gap: "10px",
  padding: "4px 6px",
  borderRadius: "var(--z-radius-sm, 6px)",
  _hover: { background: "var(--z-nav-hover, var(--z-hover))" },
  _focusVisible: { outline: "2px solid var(--z-focus, var(--z-accent))" },
});

const stateDot = css({
  width: "10px",
  height: "10px",
  borderRadius: "50%",
  flexShrink: 0,
  background: "var(--z-warning, #e0a526)",
  "&[data-connected='true']": {
    background: "var(--z-presence-online, #23a55a)",
  },
});

const roomText = css({
  display: "flex",
  flexDirection: "column",
  minWidth: 0,
});

const roomName = css({
  fontSize: "15px",
  fontWeight: 700,
  color: "var(--z-fg-primary)",
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
});

const roomWhere = css({
  fontSize: "12px",
  color: "var(--z-fg-muted)",
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
});

const controls = css({ display: "flex", gap: "6px", flexShrink: 0 });

const control = css({
  all: "unset",
  position: "relative",
  cursor: "pointer",
  display: "grid",
  placeItems: "center",
  width: "38px",
  height: "38px",
  borderRadius: "var(--z-radius-sm, 8px)",
  color: "var(--z-fg-primary)",
  background: "var(--z-bg-raised, var(--z-hover))",
  _hover: { background: "var(--z-nav-hover, var(--z-hover))" },
  _focusVisible: { outline: "2px solid var(--z-focus, var(--z-accent))" },
  _disabled: { opacity: 0.5, cursor: "default" },
  "&[data-on='true']": {
    color: "var(--z-accent-text, var(--z-accent))",
    background: "color-mix(in srgb, var(--z-accent) 14%, transparent)",
  },
  "&[data-off='true']": {
    color: "var(--z-danger, #f23f42)",
  },
});

const leave = css({
  color: "#fff",
  background: "var(--z-danger, #f23f42)",
  _hover: {
    background: "color-mix(in srgb, var(--z-danger, #f23f42) 85%, black)",
  },
});

const Empty = styled("div", {
  base: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px",
    padding: "16px",
    color: "var(--z-fg-muted)",
    fontSize: "13px",
    textAlign: "center",
    "& strong": { color: "var(--z-fg-primary)", fontSize: "14px" },
    "& span": { maxWidth: "320px" },
  },
});
