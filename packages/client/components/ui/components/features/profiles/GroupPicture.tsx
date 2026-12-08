import { Show } from "solid-js";

import { useClient } from "@revolt/client";
import { teamOfChat } from "@revolt/client/teamTags";
import { teamFileUrl } from "@revolt/client/teams";

import { Avatar } from "../../design";

import { TeamAvatar } from "./TeamAvatar";

/**
 * The picture of a group chat. A team's chat shows the team as it chose to
 * look (its logo, else its crest, else its monogram), so it reads as the
 * team's own room; any other group shows its icon or its initials
 */
export function GroupPicture(props: {
  channel: { id: string; type: string; name?: string; iconURL?: string };
  size: number;
}) {
  const client = useClient();
  const team = () =>
    props.channel.type === "Group"
      ? teamOfChat(client(), props.channel.id)
      : undefined;

  return (
    <Show
      when={team()}
      fallback={
        <Avatar
          size={props.size}
          shape="rounded-square"
          fallback={props.channel.name}
          src={props.channel.iconURL}
          primaryContrast
        />
      }
    >
      {(value) => (
        <TeamAvatar
          team={value()}
          url={teamFileUrl(
            client()?.configuration?.features.autumn.url,
            value().logo,
            "icons",
          )}
          size={props.size}
        />
      )}
    </Show>
  );
}
