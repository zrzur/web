import { JSX, Show, createEffect, createSignal, splitProps } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { ActivityButton } from "@revolt/activities";
import { useClient } from "@revolt/client";
import { useDevice } from "@revolt/common";
import { useInstance } from "@revolt/instance";
import { useModals } from "@revolt/modal";
import { useVoice } from "@revolt/rtc";
import { canShareScreen } from "@revolt/rtc/screenShare";
import { useState } from "@revolt/state";
import { Icon } from "@revolt/ui/icons/Icon";
import { lazyRetry } from "../../../utils/lazyRetry";
import { controlsRoom } from "../rooms/roomControlsOpen";
import type { CardSize } from "./callView";

// a commentator's share quality in a tournament's commentary room
// (proposal 0007); only loaded when the join answer set a cap
const CommentaryShareQuality = lazyRetry(
  () =>
    import("../../../../../../src/interface/tournaments/CommentaryRoom").then(
      (m) => ({ default: m.CommentaryShareQuality }),
    ),
  () => null,
);

const CallCardMenu = lazyRetry(
  () => import("./CallCardMenu"),
  () => null,
);

// the soundboard button and its state are not in the app's first download
const SoundboardButton = lazyRetry(
  () => import("../soundboard/SoundboardButton"),
  () => null,
);

export function VoiceCallCardActions(props: {
  size: "xs" | "sm";
  /** show the soundboard button: where the voice card's own is not on screen */
  soundboard?: boolean;
  /** the floating card on a computer, in one of its sizes */
  card?: CardSize;
  /** a shared screen in focus: the camera and the rest wait behind "More" */
  essentials?: boolean;
  /** those are open: the row stays */
  onMore?: (open: boolean) => void;
}) {
  const [more, setMore] = createSignal(false);
  createEffect(() => !props.essentials && setMore(false));
  const voice = useVoice();
  const state = useState();
  const { t } = useLingui();
  const { limits } = useInstance();
  const client = useClient();
  const { openModal } = useModals();
  const { layout } = useDevice();

  const iconSize = () =>
    props.size === "sm" ? 24 : props.card === "small" ? 16 : 18;
  /** camera, screen and more: not on a phone's pill nor on the small card */
  const every = () =>
    (props.size === "sm" || (!!props.card && props.card !== "small")) &&
    (!props.essentials || more());

  return (
    <Actions
      compact={props.size === "xs"}
      card={props.card}
      data-voice-controls
      data-voice-channel={voice.channel()?.id}
      data-server-muted={voice.serverMuted}
      data-server-deafened={voice.serverDeafened}
      data-mic-preference={state.voice.micOn}
      data-deafen-preference={state.voice.deafen}
    >
      <ControlButton
        size={props.size}
        tone={voice.unmuted() ? "neutral" : "off"}
        data-voice-control="microphone"
        aria-pressed={!voice.unmuted()}
        disabled={!voice.speakingPermission}
        label={
          voice.serverMuted
            ? t`Server muted`
            : voice.speakingPermission
              ? voice.unmuted()
                ? t`Mute`
                : t`Unmute`
              : t`Missing permission`
        }
        onClick={() => voice.toggleMute()}
      >
        <Show
          when={voice.unmuted()}
          fallback={<Icon name="call-mic-off" size={iconSize()} />}
        >
          <Icon name="call-mic" size={iconSize()} />
        </Show>
      </ControlButton>
      {/* a phone's floating pill keeps two buttons: microphone and hang up */}
      <Show when={props.size === "sm" || props.card}>
        <ControlButton
          size={props.size}
          tone={voice.deafen() || !voice.listenPermission ? "off" : "neutral"}
          data-voice-control="deafen"
          aria-pressed={voice.deafen()}
          disabled={!voice.listenPermission}
          label={
            voice.serverDeafened
              ? t`Server deafened`
              : voice.listenPermission
                ? voice.deafen()
                  ? t`Undeafen`
                  : t`Deafen`
                : t`Missing permission`
          }
          onClick={() => voice.toggleDeafen()}
        >
          <Show
            when={voice.deafen() || !voice.listenPermission}
            fallback={<Icon name="call-headphones" size={iconSize()} />}
          >
            <Icon name="call-headphones-off" size={iconSize()} />
          </Show>
        </ControlButton>
      </Show>
      <Show when={every()}>
        <ControlButton
          size={props.size}
          tone={limits().video && voice.video() ? "on" : "neutral"}
          data-voice-control="camera"
          aria-pressed={!!voice.video()}
          disabled={
            voice.state() !== "CONNECTED" ||
            !limits().video ||
            (!voice.videoPermission && !voice.video())
          }
          label={
            limits().video
              ? voice.video()
                ? t`Stop camera`
                : t`Start camera`
              : t`Camera unavailable`
          }
          onClick={() => limits().video && voice.toggleCamera()}
        >
          <Show
            when={voice.video()}
            fallback={<Icon name="call-camera-off" size={iconSize()} />}
          >
            <Icon name="call-camera" size={iconSize()} />
          </Show>
        </ControlButton>
        <Show when={canShareScreen}>
          <ControlButton
            size={props.size}
            tone={limits().video && voice.screenshare() ? "on" : "neutral"}
            data-voice-control="screenshare"
            aria-pressed={!!voice.screenshare()}
            disabled={
              voice.state() !== "CONNECTED" ||
              !limits().video ||
              (!voice.videoPermission && !voice.screenshare())
            }
            label={
              limits().video
                ? voice.screenshare()
                  ? t`Stop sharing`
                  : t`Share screen`
                : t`Screen share unavailable`
            }
            onClick={() => limits().video && voice.toggleScreenshare()}
          >
            <Icon name="call-share" size={iconSize()} />
          </ControlButton>
          <Show when={voice.videoPermission && voice.shareCap()}>
            {(cap) => (
              <CommentaryShareQuality
                cap={cap()}
                serverId={voice.channel()?.serverId}
              />
            )}
          </Show>
        </Show>
        <ActivityButton
          channel={voice.channel()}
          size={props.size}
          iconSize={iconSize()}
        />
        {/* server calls only; on a computer the button is in the voice card
            at the bottom of the channel list, so it never shows twice */}
        <Show when={props.soundboard && voice.channel()?.server}>
          <SoundboardButton size={props.size} />
        </Show>
        {/* your own temporary room: lock it, hide it, hand it over. A phone's
            bar is full with six buttons: there the room has a button of its
            own above the bar (VoiceCallCardActiveRoom) */}
        <Show
          when={
            props.size === "sm" &&
            layout() !== "phone" &&
            controlsRoom(voice.channel(), client().user?.id)
          }
        >
          <ControlButton
            size={props.size}
            tone={voice.channel()?.voice?.locked ? "on" : "neutral"}
            data-voice-control="room"
            label={t`Room controls`}
            onClick={() =>
              openModal({ type: "room_controls", channel: voice.channel()! })
            }
          >
            <Icon
              name={
                voice.channel()?.voice?.locked ? "call-lock" : "call-lock-open"
              }
              size={iconSize()}
            />
          </ControlButton>
        </Show>
      </Show>
      <Show when={props.essentials}>
        <ControlButton
          size={props.size}
          tone={more() ? "on" : "neutral"}
          label={t`More`}
          aria-expanded={more()}
          data-voice-control="more"
          onClick={() => props.onMore?.(setMore((open) => !open))}
        >
          <Icon name="dots-three" size={iconSize()} />
        </ControlButton>
      </Show>
      <Show when={props.card === "small"}>
        {/* what the small card has no room for, and the sizes */}
        <span
          style={{ display: "contents" }}
          use:floating={{
            contextMenu: () => <CallCardMenu buttons />,
            contextMenuHandler: "click",
          }}
        >
          <ControlButton
            size={props.size}
            label={t`More`}
            aria-haspopup="menu"
            data-voice-control="more"
            onClick={() => undefined}
          >
            <Icon name="dots-three" size={iconSize()} />
          </ControlButton>
        </span>
      </Show>
      <ControlButton
        size={props.size}
        tone="danger"
        data-voice-control="disconnect"
        label={t`Disconnect`}
        onClick={() => voice.disconnect()}
      >
        <Icon name="call-end" size={iconSize()} />
      </ControlButton>
    </Actions>
  );
}

type ControlProps = {
  size: "xs" | "sm";
  tone?: "neutral" | "off" | "on" | "danger";
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: JSX.Element;
  "aria-pressed"?: boolean;
  "aria-expanded"?: boolean;
  "aria-haspopup"?: "menu";
  [data: `data-${string}`]: unknown;
};

/**
 * Call control, a rounded square (mute, deafen, camera, share, disconnect)
 */
export function ControlButton(props: ControlProps) {
  const [local, rest] = splitProps(props, [
    "size",
    "tone",
    "label",
    "disabled",
    "onClick",
    "children",
  ]);

  return (
    <button
      {...rest}
      type="button"
      class={control({ size: local.size, tone: local.tone ?? "neutral" })}
      aria-label={local.label}
      aria-disabled={local.disabled}
      onClick={() => !local.disabled && local.onClick()}
      use:floating={{
        tooltip: {
          placement: "top",
          content: local.label,
        },
      }}
    >
      {local.children}
    </button>
  );
}

const control = cva({
  base: {
    flexShrink: 0,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    transition:
      "background-color .15s ease, color .15s ease, transform .1s ease",
    "--z-icon-color": "currentColor",

    // a new icon (muted, deafened) arrives with a small turn
    "& > .z-icon": {
      animation: "zIconSwap 240ms cubic-bezier(0.3, 1.45, 0.55, 1) both",
      _motionReduce: { animation: "none" },
    },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    "&[aria-disabled='true']": {
      opacity: 0.4,
      cursor: "not-allowed",
    },
  },
  variants: {
    size: {
      xs: { width: "34px", height: "34px" },
      sm: { width: "48px", height: "48px", borderRadius: "14px" },
    },
    tone: {
      neutral: {
        color: "var(--z-fg-primary)",
        background:
          "color-mix(in srgb, var(--z-fg-primary) 10%, var(--z-bg-raised))",
        "&:hover:not([aria-disabled='true'])": {
          background:
            "color-mix(in srgb, var(--z-fg-primary) 18%, var(--z-bg-raised))",
        },
      },
      off: {
        color: "var(--z-danger)",
        background: "var(--z-danger-muted)",
        "&:hover:not([aria-disabled='true'])": {
          background:
            "color-mix(in srgb, var(--z-danger) 30%, var(--z-bg-raised))",
        },
      },
      on: {
        color: "var(--z-on-accent)",
        background: "var(--z-accent-fill, var(--z-accent))",
        "&:hover:not([aria-disabled='true'])": {
          background: "var(--z-accent-hover)",
        },
      },
      danger: {
        color: "var(--z-on-accent, #fff)",
        background: "var(--z-danger-strong, var(--z-danger))",
        "&:hover:not([aria-disabled='true'])": {
          background: "var(--z-danger-hover, #BF2424)",
        },
      },
    },
  },
  compoundVariants: [
    {
      size: "sm",
      tone: "danger",
      css: { width: "64px" },
    },
  ],
});

const Actions = styled("div", {
  base: {
    flexShrink: 0,
    zIndex: 2,

    display: "flex",
    alignItems: "center",
    gap: "8px",
    width: "fit-content",
    maxWidth: "100%",
    alignSelf: "center",
    justifyContent: "center",
    flexWrap: "wrap",

    // the call's own bar: the buttons stand on their own over the call,
    // no capsule around them
    padding: 0,
  },
  variants: {
    compact: {
      true: { flexWrap: "nowrap" },
    },
    // the floating card's sizes (callView.ts)
    card: {
      small: {
        gap: "6px",
        "& button": { width: "28px", height: "28px", borderRadius: "8px" },
      },
      medium: { "& button": { width: "32px", height: "32px" } },
      large: {},
    },
  },
});
