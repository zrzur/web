/** Who is in voice, which friends are online, your conversations */
import { AvatarDecoration } from "@revolt/ui/components/features/profiles/AvatarDecoration";
import { For, Show, createMemo } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Channel, User } from "@zrzur/sdk/solid";
import { css, cx } from "styled-system/css";

import { ChannelContextMenu, UserContextMenu } from "@revolt/app";
import { conversationName } from "@revolt/app/interface/channels/conversationName";
import { useClient } from "@revolt/client";
import { statusLine } from "@revolt/common/lib/statusWrite";
import { channelListed } from "@revolt/keybinds/quickSwitch";
import { TextWithEmoji } from "@revolt/markdown";
import { useNavigate, useSmartParams } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Avatar, UserStatus } from "@revolt/ui";
import { VoiceChannelPreview } from "@revolt/ui/components/features/voice/VoiceChannelPreview";
import { Icon } from "@revolt/ui/icons/Icon";

import { PlacePicture, usePlaceFace } from "../PlaceFace";
import { Cut, News, rowClass } from "../looks";

import { columnsIn } from "./logic";
import {
  type WidgetProps,
  GridList,
  Heading,
  Quiet,
  WidgetBox,
  scroller,
} from "./shared";

/** Every room with somebody in it: the servers in your order, then calls */
function useBusyRooms() {
  const client = useClient();
  const state = useState();
  return createMemo(() => {
    const busy = (channel: Channel) =>
      channel.voiceParticipants.size > 0 && channelListed(channel);
    return [
      ...state.ordering
        .orderedServers(client())
        .flatMap((server) =>
          server.orderedChannels.flatMap((category) => category.channels),
        )
        .filter((channel) => channel.isVoice && busy(channel)),
      ...state.ordering.orderedConversations(client()).filter(busy),
    ];
  });
}

export function VoiceNow(props: WidgetProps) {
  const navigate = useNavigate();
  const rooms = useBusyRooms();
  const people = () =>
    rooms().reduce((sum, room) => sum + room.voiceParticipants.size, 0);
  const columns = () =>
    Math.min(columnsIn(props.width, 330), Math.max(rooms().length, 1));
  return (
    <WidgetBox data-widget="voice">
      <Heading icon="speaker-high" count={people()}>
        <Trans>In voice now</Trans>
      </Heading>
      <Show
        when={rooms().length}
        fallback={
          <Quiet>
            <Trans>Nobody is in voice right now.</Trans>
          </Quiet>
        }
      >
        <div
          class={scroller}
          use:scrollable={{ direction: "y", showOnHover: true }}
        >
          <div
            class={roomGrid}
            style={{
              "grid-template-columns": `repeat(${columns()}, minmax(0, 1fr))`,
            }}
          >
            <For each={rooms()}>
              {(room) => (
                <div>
                  <button
                    type="button"
                    class={cx(rowClass, roomRow)}
                    // opened, never joined
                    onClick={() =>
                      navigate(
                        room.serverId
                          ? `/server/${room.serverId}/channel/${room.id}`
                          : `/channel/${room.id}`,
                      )
                    }
                    use:floating={{
                      contextMenu: () => <ChannelContextMenu channel={room} />,
                    }}
                  >
                    <Icon name="speaker-high" size={18} />
                    <Cut>
                      <strong>
                        <bdi>{room.name || conversationName(room)}</bdi>
                      </strong>
                    </Cut>
                    <Show when={room.server}>
                      <Cut>
                        <small>
                          <bdi>{room.server!.name}</bdi>
                        </small>
                      </Cut>
                    </Show>
                  </button>
                  <VoiceChannelPreview channel={room} />
                </div>
              )}
            </For>
          </div>
        </div>
      </Show>
    </WidgetBox>
  );
}

export function FriendsOnline(props: WidgetProps) {
  const client = useClient();
  const friends = createMemo(() =>
    client()
      .users.toList()
      .filter((user) => user.relationship === "Friend" && user.online)
      .map((user) => ({ user, key: user.displayName.toLowerCase() }))
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
      .map((entry) => entry.user),
  );
  return (
    <WidgetBox data-widget="friends">
      <Heading icon="users" count={friends().length}>
        <Trans>Friends online</Trans>
      </Heading>
      <Show
        when={friends().length}
        fallback={
          <Quiet>
            <Trans>None of your friends is online right now.</Trans>
          </Quiet>
        }
      >
        <GridList items={friends()} width={props.width} least={230} row={46}>
          {(user) => <Friend user={user} />}
        </GridList>
      </Show>
    </WidgetBox>
  );
}

function Friend(props: { user: User }) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const status = () => {
    const line = statusLine(props.user.statusEmoji, props.user.status?.text);
    if (line) return line;
    switch (props.user.presence) {
      case "Busy":
        return t`Do not disturb`;
      case "Idle":
        return t`Idle`;
      case "Focus":
        return t`Focus`;
      default:
        return t`Online`;
    }
  };
  return (
    <button
      type="button"
      class={cx(rowClass, friendRow)}
      onClick={async () => {
        const channel = await props.user.openDM();
        navigate(`/channel/${channel.id}`);
      }}
      use:floating={{
        contextMenu: () => <UserContextMenu user={props.user} />,
      }}
    >
      <AvatarDecoration
        decoration={props.user?.style?.decoration}
        file={props.user?.style?.decoration_file}
        size={32}
      >
        <Avatar
          size={32}
          src={props.user.avatarURL}
          fallback={props.user.displayName}
          holepunch="bottom-right"
          overlay={<UserStatus.Graphic status={props.user.presence} />}
        />
      </AvatarDecoration>
      <span class={twoLines}>
        <Cut>
          <strong>
            <bdi>{props.user.displayName}</bdi>
          </strong>
        </Cut>
        <Cut>
          <small>
            <TextWithEmoji content={status()} />
          </small>
        </Cut>
      </span>
    </button>
  );
}

export function Conversations(props: WidgetProps) {
  const client = useClient();
  const state = useState();
  const list = createMemo(() =>
    state.ordering
      .orderedConversations(client())
      .filter(
        (channel) =>
          channel.type === "DirectMessage" || channel.type === "Group",
      ),
  );
  const fresh = () => list().filter((channel) => channel.unread).length;
  return (
    <WidgetBox data-widget="chats">
      <Heading icon="chat-circle" count={fresh()}>
        <Trans>Conversations</Trans>
      </Heading>
      <Show
        when={list().length}
        fallback={
          <Quiet>
            <Trans>No conversations yet.</Trans>
          </Quiet>
        }
      >
        <GridList items={list()} width={props.width} least={230} row={42}>
          {(channel) => <Conversation channel={channel} />}
        </GridList>
      </Show>
    </WidgetBox>
  );
}

function Conversation(props: { channel: Channel }) {
  const navigate = useNavigate();
  const params = useSmartParams();
  const faceOf = usePlaceFace();
  const path = () => `/channel/${props.channel.id}`;
  const face = () => faceOf(path());
  return (
    <button
      type="button"
      class={cx(rowClass, chatRow)}
      aria-current={
        !params().serverId && params().channelId === props.channel.id
          ? "page"
          : undefined
      }
      data-unread={face().unread ? "" : undefined}
      onClick={() => navigate(path())}
      use:floating={{
        contextMenu: () => <ChannelContextMenu channel={props.channel} />,
      }}
    >
      <PlacePicture face={face()} size={28} />
      <Cut grow>
        <bdi>{face().label.name}</bdi>
      </Cut>
      <News mentions={face().mentions} unread={face().unread} />
    </button>
  );
}

const roomGrid = css({ display: "grid", gap: "4px 8px", alignItems: "start" });
const roomRow = css({
  height: "32px",
  "--z-icon-color": "var(--z-presence-online)",
  "& strong": { fontWeight: 600, color: "var(--z-fg-primary)" },
  "& small": { fontSize: "12px", color: "var(--z-fg-muted)" },
});
const friendRow = css({ height: "44px" });
const chatRow = css({
  height: "40px",
  "&[data-unread]": { fontWeight: 700, color: "var(--z-fg-primary)" },
});
export const twoLines = css({
  flex: 1,
  minWidth: 0,
  display: "flex",
  flexDirection: "column",
  "& strong": {
    fontSize: "14px",
    lineHeight: "18px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
  },
  "& small": {
    fontSize: "12px",
    lineHeight: "16px",
    color: "var(--z-fg-muted)",
  },
});
