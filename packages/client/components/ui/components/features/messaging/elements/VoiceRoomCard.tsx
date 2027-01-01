import { For, Show, createMemo } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { useNavigate } from "@solidjs/router";
import type { Channel } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { interfaceDirection } from "@revolt/i18n/bidi";
import { useInstance } from "@revolt/instance";
import { useUsers } from "@revolt/markdown/users";
import { useVoice } from "@revolt/rtc";
import { voiceOccupancy } from "@revolt/rtc/moderation";
import { useState } from "@revolt/state";
import { Avatar, Button } from "@revolt/ui/components/design";
import { Icon } from "@revolt/ui/icons/Icon";

import { joinRefusal } from "../../voice/rooms/roomAccess";

import { namedChannels, withCards } from "./voiceRooms";

/** Faces shown before the number says the rest */
const FACES = 5;

/** The voice rooms a message names, a card for each, under its text */
export function VoiceRoomCards(props: { content: string | undefined }) {
  const client = useClient();
  const instance = useInstance();
  const ids = createMemo(() =>
    namedChannels(props.content, {
      appOrigins: [instance.origin, window.location.origin],
    }),
  );
  /** Only rooms this person knows: of others nothing is said */
  const rooms = createMemo(() =>
    withCards(
      ids()
        .map((id) => client().channels.get(id))
        .filter((c): c is Channel => !!c?.isVoiceRoom && !!c.server),
    ),
  );
  return (
    <Show when={rooms().length}>
      <Stack>
        <For each={rooms()}>{(room) => <VoiceRoomCard room={room} />}</For>
      </Stack>
    </Show>
  );
}

/**
 * Card for a voice room named in chat: its server, its name, who is in it
 * right now, and one press to be there too.
 */
export function VoiceRoomCard(props: { room: Channel }) {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const state = useState();
  const voice = useVoice();

  const ids = () => [...props.room.voiceParticipants.keys()];
  const faces = useUsers(() => ids().slice(0, FACES));
  const inside = () => voice.channel()?.id === props.room.id;
  const refused = () => {
    const why = joinRefusal(props.room, client().user?.id);
    if (inside()) return;
    if (why === "permission") return t`You don't have permission to join.`;
    if (why === "locked")
      return t`This room is locked. Its owner can let you in.`;
    if (voiceOccupancy(props.room).full) return t`This voice channel is full.`;
  };

  const open = () => {
    navigate(`/server/${props.room.serverId}/channel/${props.room.id}`);
    // on a phone the call is a whole page: bring it on screen
    state.appDrawer()?.setShown(true);
  };
  const join = () => {
    open();
    void voice.connect(props.room);
  };

  return (
    <Base data-voice-room-card dir={interfaceDirection()}>
      <Avatar
        size={48}
        shape="rounded-square"
        src={props.room.server?.iconURL}
        fallback={props.room.server?.name ?? ""}
      />
      <Info>
        <Name>
          <Icon name="speaker-high" size={18} />
          <bdi>{props.room.name}</bdi>
        </Name>
        <Quiet>
          <bdi>{props.room.server?.name}</bdi>
        </Quiet>
        <Show when={refused()}>{(why) => <Quiet data-why>{why()}</Quiet>}</Show>
        <Show when={ids().length}>
          <People>
            <Faces aria-hidden="true">
              <For each={faces()}>
                {(user) => (
                  <Avatar
                    size={20}
                    src={user?.avatar}
                    fallback={user?.username}
                  />
                )}
              </For>
            </Faces>
            <span>
              {ids().length === 1
                ? t`1 person is here`
                : t`${ids().length} people are here`}
            </span>
          </People>
        </Show>
      </Info>
      <Show when={!refused()}>
        <Button
          size="md"
          variant={inside() ? "tonal" : undefined}
          onPress={() => (inside() ? open() : join())}
        >
          <Show when={inside()} fallback={<Trans>Join call</Trans>}>
            <Trans>Open</Trans>
          </Show>
        </Button>
      </Show>
    </Base>
  );
}

const Stack = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "8px",
    marginBlock: "4px",
    width: "100%",
    containerType: "inline-size",
  },
});

/** As wide as the card of an event */
const Base = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    width: "432px",
    maxWidth: "100%",
    padding: "16px",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",
    color: "var(--z-fg-primary)",
    "& > button": { flex: "none" },
    // beside a narrow chat the name keeps its room: the button goes under it
    "@container (max-width: 380px)": {
      flexWrap: "wrap",
      "& > button": { flex: "1 1 100%" },
    },
  },
});

const Info = styled("div", {
  base: {
    flex: "1 1 0",
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
  },
});

const Name = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    fontSize: "16px",
    lineHeight: "22px",
    fontWeight: 600,
    "& > bdi": {
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& > :first-child": { flex: "none", color: "var(--z-fg-secondary)" },
  },
});

/** One line on the card's side, whatever language the name in it has */
const Quiet = styled("div", {
  base: {
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-secondary)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    "&[data-why]": { whiteSpace: "normal" },
  },
});

const People = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    marginBlockStart: "6px",
    fontSize: "13px",
    lineHeight: "20px",
    fontVariantNumeric: "tabular-nums",
    color: "var(--z-fg-secondary)",
  },
});

const Faces = styled("div", {
  base: {
    display: "flex",
    "& > * + *": { marginInlineStart: "-5px" },
  },
});
