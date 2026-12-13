import { useClient } from "@revolt/client";
import {
  canJoinVoice,
  joinRefusal,
} from "@revolt/ui/components/features/voice/rooms/roomAccess";
import { For, Show } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { Channel } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { interfaceDirection, isolate } from "@revolt/i18n/bidi";
import { useUsers } from "@revolt/markdown/users";
import { useVoice } from "@revolt/rtc";
import { voiceOccupancy } from "@revolt/rtc/moderation";
import { Avatar, Ripple, Text, typography } from "@revolt/ui/components/design";
import { Symbol } from "@revolt/ui/components/utils/Symbol";
import { css } from "styled-system/css";
import { VoiceOccupancy } from "../VoiceOccupancy";

/**
 * Call card (preview)
 */
export function VoiceCallCardPreview(props: { channel: Channel }) {
  const voice = useVoice();
  const client = useClient();
  const { t } = useLingui();
  const canJoin = () => canJoinVoice(props.channel, client().user?.id);

  const ids = () => [...props.channel.voiceParticipants.keys()];
  const users = useUsers(ids);

  function subtext() {
    const names = users()
      .map((user) => user?.username)
      .filter((x): x is string => !!x)
      // each name apart, so a Latin and an Arabic one keep their order
      .map((name) => isolate(name, interfaceDirection()));

    if (names.length > 3) {
      return t`with ${names.length} others`;
    } else if (names.length && names.length !== 0) {
      return t`with ${names.join(", ")}`;
    } else {
      return t`Start the call`;
    }
  }

  return (
    <Preview
      role="button"
      data-voice-join={props.channel.id}
      tabIndex={0}
      aria-disabled={!canJoin()}
      onClick={() => canJoin() && voice.connect(props.channel)}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          if (canJoin()) void voice.connect(props.channel);
        }
      }}
    >
      <Ripple />
      <Avatars>
        <For each={users()} fallback={<Symbol size={24}>voice_chat</Symbol>}>
          {(user) => (
            <Avatar size={24} src={user?.avatar} fallback={user?.username} />
          )}
        </For>
      </Avatars>
      <Text class="title" size="large">
        <Show
          when={voice.state() === "READY"}
          fallback={<Trans>Switch to this voice channel</Trans>}
        >
          <Trans>Join the voice channel</Trans>
        </Show>
      </Text>
      <p class={css(typography.raw({ class: "body" }), LineClampText)}>
        {subtext()}
      </p>
      <VoiceOccupancy channel={props.channel} />
      <Show when={voiceOccupancy(props.channel).full}>
        <p>
          <Trans>Room full. Admission is checked by the server.</Trans>
        </p>
      </Show>
      <Show when={!canJoin()}>
        <p>
          <Show
            when={joinRefusal(props.channel, client().user?.id) === "locked"}
            fallback={<Trans>You don't have permission to join.</Trans>}
          >
            <Trans>This room is locked. Its owner can let you in.</Trans>
          </Show>
        </p>
      </Show>
      <Show when={voice.error()}>
        <p role="alert">{voice.error()}</p>
      </Show>
    </Preview>
  );
}

const Preview = styled("div", {
  base: {
    position: "relative", // <Ripple />
    borderRadius: "var(--borderRadius-lg)",

    height: "100%",
    justifyContent: "center",

    display: "flex",
    flexDirection: "column",
    gap: "var(--gap-sm)",
    padding: "var(--gap-lg)",

    color: "var(--md-sys-color-on-surface)",
  },
});

const Avatars = styled("div", {
  base: {
    display: "flex",
    flexShrink: 0,
    height: "fit-content",

    "& :not(:first-child)": {
      marginInlineStart: "-9px",
    },
  },
});

const LineClampText = css.raw({
  lineClamp: "2",
  overflow: "hidden",
  display: "-webkit-box",
});
