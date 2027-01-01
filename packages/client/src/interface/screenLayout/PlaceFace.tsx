/** A place as its picture, name and news: a shortcut, a conversation, a chip */
import { Show } from "solid-js";

import type { Channel, Server } from "@zrzur/sdk/solid";

import {
  type PlaceLabel,
  usePlaceLabel,
} from "@revolt/app/interface/desktop/placeLabel";
import { useClient } from "@revolt/client";
import { paramsFromPathname } from "@revolt/routing";
import { Avatar } from "@revolt/ui";
import { GroupPicture } from "@revolt/ui/components/features/profiles/GroupPicture";
import { Icon } from "@revolt/ui/icons/Icon";

export type Face = {
  label: PlaceLabel;
  mentions: number;
  unread: boolean;
  /** a direct message: a person, drawn round */
  person: boolean;
};

export function usePlaceFace() {
  const client = useClient();
  const labelOf = usePlaceLabel();
  return (path: string): Face => {
    const { serverId, channelId } = paramsFromPathname(path);
    const channel = channelId
      ? (client().channels.get(channelId) as Channel | undefined)
      : undefined;
    const server =
      serverId && !channelId
        ? (client().servers.get(serverId) as Server | undefined)
        : undefined;
    return {
      label: labelOf(path, true),
      mentions: channel?.mentions?.size ?? server?.mentions.length ?? 0,
      unread: channel ? channel.unread && !channel.muted : !!server?.unread,
      person: channel?.type === "DirectMessage",
    };
  };
}

export function PlacePicture(props: { face: Face; size: number }) {
  const label = () => props.face.label;
  return (
    <Show
      when={label().group}
      fallback={
        <Show
          when={label().image !== undefined || !label().icon}
          fallback={
            <span
              style={{
                display: "grid",
                "place-items": "center",
                width: `${props.size}px`,
                height: `${props.size}px`,
              }}
            >
              <Icon name={label().icon!} size={Math.round(props.size * 0.62)} />
            </span>
          }
        >
          <Avatar
            size={props.size}
            src={label().image}
            shape={props.face.person ? "circle" : "rounded-square"}
            fallback={label().serverName ?? label().name}
          />
        </Show>
      }
    >
      {(group) => <GroupPicture channel={group()} size={props.size} />}
    </Show>
  );
}
