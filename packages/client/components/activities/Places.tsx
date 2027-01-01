/**
 * The parts other screens of the app show: loaded with `parts` of the call
 * and the chat only where the server has activities on (index.tsx).
 */
import { Show, createEffect, createSignal } from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { IconButton } from "@revolt/ui/components/design/IconButton";
import { MessageBox } from "@revolt/ui/components/features/messaging/composition/MessageBox";
import { ControlButton } from "@revolt/ui/components/features/voice/callCard/VoiceCallCardActions";
import { Icon } from "@revolt/ui/icons/Icon";

import { isPendingRequest } from "@revolt/client/shield";
import { ActivityBanner } from "./Banner";
import { ActivityStage } from "./Stage";
import { fetchRoom, mayOpenIn, mine, runningIn, session, using } from "./store";
import { nameOf } from "./words";

/** In the call: what runs there, or the activity itself */
export function CallActivity(props: { channel: Channel }) {
  const inside = () => session()?.channel === props.channel.id;
  return (
    <>
      <Show when={!inside()}>
        <ActivityBanner channel={props.channel.id} />
      </Show>
      <Show when={inside()}>
        <ActivityBanner channel={props.channel.id} />
        <InCall>
          <ActivityStage />
        </InCall>
      </Show>
    </>
  );
}

/** The call's button: opens the list */
export function ActivityCallButton(props: {
  channel: Channel;
  size: "xs" | "sm";
  iconSize: number;
}) {
  const { t } = useLingui();
  createEffect(() => void fetchRoom(props.channel.id));
  const inside = () => session()?.channel === props.channel.id;
  return (
    <Show when={mayOpenIn(props.channel.id)}>
      <ControlButton
        size={props.size}
        tone={inside() ? "on" : "neutral"}
        data-voice-control="activities"
        label={inside() ? t`Activities` : t`Start an activity`}
        onClick={() =>
          using()?.show({ view: "shelf", channel: props.channel.id })
        }
      >
        <Icon name="call-activities" size={props.iconSize} />
      </ControlButton>
    </Show>
  );
}

/** The same in the voice card under the channel list */
export function ActivityPanelButton(props: {
  channel: Channel;
  class: string;
}) {
  const { t } = useLingui();
  createEffect(() => void fetchRoom(props.channel.id));
  const inside = () => session()?.channel === props.channel.id;
  const label = () => (inside() ? t`Activities` : t`Start an activity`);
  return (
    <Show when={mayOpenIn(props.channel.id)}>
      <button
        class={props.class}
        data-voice-control="activities"
        aria-label={label()}
        aria-pressed={inside()}
        aria-haspopup="dialog"
        onClick={() =>
          using()?.show({ view: "shelf", channel: props.channel.id })
        }
        use:floating={{ tooltip: { placement: "top", content: label() } }}
      >
        <Icon name="call-activities" size={20} />
      </button>
    </Show>
  );
}

/** Above the messages of a chat: what runs in it, or the activity itself */
export function ChatActivity(props: { channel: Channel }) {
  const inside = () => session()?.channel === props.channel.id;
  const [height, setHeight] = createSignal(savedHeight());
  function drag(e: PointerEvent & { currentTarget: HTMLElement }) {
    const el = e.currentTarget;
    const from = e.clientY;
    const was = el.previousElementSibling!.getBoundingClientRect().height;
    el.setPointerCapture(e.pointerId);
    const move = (e: PointerEvent) => setHeight(was + e.clientY - from);
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      saveHeight(height());
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  }
  const { t } = useLingui();
  return (
    <Show when={!isPendingRequest(props.channel)}>
      <ActivityBanner channel={props.channel.id} />
      <Show when={inside()}>
        <InChat
          style={{ height: height() ? `${height()}px` : undefined }}
          data-activity-chat
        >
          <ActivityStage />
        </InChat>
        <Divider
          role="separator"
          aria-orientation="horizontal"
          aria-label={t`Height of the activity`}
          tabIndex={0}
          onPointerDown={drag}
          onKeyDown={(e) => {
            const by = { ArrowUp: -24, ArrowDown: 24 }[e.key];
            if (!by) return;
            e.preventDefault();
            const now =
              e.currentTarget.previousElementSibling!.getBoundingClientRect()
                .height;
            setHeight(now + by);
            saveHeight(height());
          }}
        />
      </Show>
    </Show>
  );
}

const HEIGHT = "zrzur:activity-height";
function savedHeight() {
  const n = Number(
    (() => {
      try {
        return localStorage.getItem(HEIGHT);
      } catch {
        return undefined;
      }
    })(),
  );
  return Number.isFinite(n) && n > 0 ? n : undefined;
}
function saveHeight(n: number | undefined) {
  try {
    if (n) localStorage.setItem(HEIGHT, String(Math.round(n)));
  } catch {
    // storage blocked: as tall as at first the next time
  }
}

/** The composer's button */
export function ChatActivityButton(props: { channel: Channel }) {
  const { t } = useLingui();
  createEffect(() => void fetchRoom(props.channel.id));
  return (
    <Show
      when={mayOpenIn(props.channel.id) && !isPendingRequest(props.channel)}
    >
      <MessageBox.InlineIcon>
        <IconButton
          aria-label={t`Activities`}
          data-activity="open"
          use:floating={{
            tooltip: { placement: "top", content: t`Activities` },
          }}
          onPress={() =>
            using()?.show({ view: "shelf", channel: props.channel.id })
          }
        >
          <Icon name="activities" size={22} />
        </IconButton>
      </MessageBox.InlineIcon>
    </Show>
  );
}

/** In the channel list, under a room: what runs in it */
export function ChannelActivityLine(props: { channel: string }) {
  const client = useClient();
  const first = () => runningIn(props.channel).find((a) => a.people.length);
  const inside = () => mine() && session()?.channel === props.channel;
  return (
    <Show when={client() && first()}>
      {(a) => (
        <Under data-activity-in={props.channel} data-inside={inside()}>
          {nameOf(a())}
        </Under>
      )}
    </Show>
  );
}

const InCall = styled("div", {
  base: {
    flex: "1 1 0",
    minHeight: "240px",
    display: "flex",
    paddingInline: "12px",
    paddingBlockEnd: "8px",
    // it has the large place, the people one row of small tiles under it; a
    // shared screen in focus keeps its half
    "& ~ [data-call-tiles=grid]": { flex: "0 0 106px" },
  },
});
const InChat = styled("div", {
  base: {
    flexShrink: 0,
    display: "flex",
    height: "min(56dvh, 520px)",
    minHeight: "220px",
    maxHeight: "72dvh",
    paddingInline: "16px",
    paddingBlock: "8px",
    _phone: { height: "44dvh", paddingInline: "8px" },
  },
});
const Divider = styled("div", {
  base: {
    flexShrink: 0,
    height: "9px",
    cursor: "ns-resize",
    touchAction: "none",
    display: "grid",
    placeItems: "center",
    "&::after": {
      content: '""',
      width: "40px",
      height: "3px",
      borderRadius: "2px",
      background: "var(--z-border-subtle)",
    },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
  },
});
const Under = styled("span", {
  base: {
    display: "block",
    paddingInlineStart: "44px",
    paddingBlockEnd: "2px",
    fontSize: "12px",
    color: "var(--z-fg-secondary)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});
