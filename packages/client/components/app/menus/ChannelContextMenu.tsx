import { Match, Show, Switch } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import { Channel } from "@zrzur/sdk/solid";

import { useClient } from "@revolt/client";
import { useDevice } from "@revolt/common";
import { openInWindow } from "@revolt/common/lib/sideWindow";
import { useInstance } from "@revolt/instance";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";

import {
  add as MdAdd,
  badge as MdBadge,
  create_new_folder as MdCreateNewFolder,
  delete as MdDelete,
  link as MdLink,
  logout as MdLogout,
  mark_chat_read as MdMarkChatRead,
  open_in_new as MdOpenInNew,
  person_add as MdPersonAdd,
  report as MdReport,
  settings as MdSettings,
} from "@revolt/ui/icons/legacy";

import {
  channelUnread,
  forumUnread,
  markForumRead,
} from "../../../src/interface/channels/forum/unread";
import {
  ContextMenu,
  ContextMenuButton,
  ContextMenuDivider,
} from "./ContextMenu";

import { NotificationContextMenu } from "./shared/NotificationContextMenu";
import { PinContextMenuButton } from "./shared/PinContextMenuButton";
import { ThreadMenuEntries } from "./shared/ThreadMenuEntries";

/**
 * Context menu for channels
 */
export function ChannelContextMenu(props: { channel: Channel }) {
  const state = useState();
  const instance = useInstance();
  const { openModal } = useModals();
  const client = useClient();

  /**
   * Mark channel as read
   */
  function markAsRead() {
    // a forum is read through its posts
    if (props.channel.isForum) markForumRead(client(), props.channel, isMuted);
    else props.channel.ack();
  }
  const isMuted = (channel: Channel) => state.notifications.isMuted(channel);
  const hasNews = () =>
    channelUnread(client(), props.channel, isMuted) ||
    !!props.channel.mentions?.size ||
    (props.channel.isForum &&
      forumUnread(client(), props.channel, isMuted).mentions > 0);

  const post = () => !!props.channel.thread && !!props.channel.parent?.isForum;

  /**
   * Create a new invite
   */
  function createInvite() {
    openModal({
      type: "create_invite",
      channel: props.channel,
    });
  }

  function getCategory(channel: Channel) {
    const cats = channel.server!.orderedChannels;
    let cat, ch;
    for (cat of cats)
      for (ch of cat.channels) if (ch.id === channel.id) return cat.id;
  }

  /**
   * Create a new channel
   */
  function createChannel() {
    openModal({
      type: "create_channel",
      server: props.channel.server!,
      categoryId: getCategory(props.channel),
    });
  }

  /**
   * Create a new category
   */
  function createCategory() {
    openModal({
      type: "create_category",
      server: props.channel.server!,
    });
  }

  /**
   * Edit channel
   */
  function editChannel() {
    openModal({
      type: "settings",
      config: "channel",
      context: props.channel,
    });
  }

  /**
   * Delete channel
   */
  function deleteChannel() {
    openModal({
      type: "delete_channel",
      channel: props.channel,
    });
  }

  /**
   * Copy channel link to clipboard
   */
  function copyLink() {
    navigator.clipboard.writeText(
      instance.href(
        `${
          props.channel.server ? `/server/${props.channel.server?.id}` : ""
        }/channel/${props.channel.id}`,
      ),
    );
  }

  /**
   * Copy channel id to clipboard
   */
  function report() {
    openModal({
      type: "report_content",
      client: client(),
      target: {
        kind: "Channel",
        id: props.channel.id,
        label: props.channel.name,
      },
    });
  }

  const { layout } = useDevice();

  function copyId() {
    navigator.clipboard.writeText(props.channel.id);
  }

  return (
    <ContextMenu>
      {/* a post is pinned in its forum, not in the channel list */}
      <Show when={!post() || state.pins.isPinned(props.channel.id)}>
        <PinContextMenuButton channel={props.channel} />
      </Show>
      <Show when={hasNews() || props.channel.havePermission("InviteOthers")}>
        <Show when={hasNews()}>
          <ContextMenuButton icon={MdMarkChatRead} onClick={markAsRead}>
            <Trans>Mark as read</Trans>
          </ContextMenuButton>
        </Show>
        <Show when={props.channel.havePermission("InviteOthers")}>
          <ContextMenuButton icon={MdPersonAdd} onClick={createInvite}>
            <Trans>Create invite</Trans>
          </ContextMenuButton>
        </Show>
        <ContextMenuDivider />
      </Show>

      <Show when={props.channel.thread}>
        <ThreadMenuEntries channel={props.channel} />
      </Show>

      <NotificationContextMenu channel={props.channel} />

      <ContextMenuDivider />

      {/* a channel on the side screen (proposal 0040); not on phones */}
      <Show
        when={
          layout() !== "phone" && state.settings.getValue("advanced:own_window")
        }
      >
        <ContextMenuButton
          icon={MdOpenInNew}
          onClick={() =>
            openInWindow(
              props.channel.serverId
                ? `/server/${props.channel.serverId}/channel/${props.channel.id}`
                : `/channel/${props.channel.id}`,
            )
          }
        >
          <Trans>Open in a new window</Trans>
        </ContextMenuButton>
        <ContextMenuDivider />
      </Show>

      {/* new channels and categories are made in the channel list */}
      <Show
        when={
          !props.channel.thread &&
          props.channel.server?.havePermission("ManageChannel")
        }
      >
        <ContextMenuButton icon={MdAdd} onClick={createChannel}>
          <Trans>Create channel</Trans>
        </ContextMenuButton>
        <ContextMenuButton icon={MdCreateNewFolder} onClick={createCategory}>
          <Trans>Create category</Trans>
        </ContextMenuButton>
      </Show>
      <Show when={props.channel.havePermission("ManageChannel")}>
        <ContextMenuButton icon={MdSettings} onClick={editChannel}>
          <Trans>Open channel settings</Trans>
        </ContextMenuButton>
      </Show>
      {/* every member may leave a group; deleting needs Manage Channel */}
      <Show
        when={
          props.channel.type === "Group" ||
          props.channel.havePermission("ManageChannel")
        }
      >
        <ContextMenuButton
          icon={props.channel.type === "Group" ? MdLogout : MdDelete}
          onClick={deleteChannel}
          destructive
        >
          <Switch fallback={<Trans>Delete channel</Trans>}>
            <Match when={props.channel.type === "Group"}>
              <Trans>Leave group</Trans>
            </Match>
            <Match when={post()}>
              <Trans>Delete post</Trans>
            </Match>
            <Match when={props.channel.thread}>
              <Trans>Delete thread</Trans>
            </Match>
          </Switch>
        </ContextMenuButton>
      </Show>

      <Show
        when={
          props.channel.server?.havePermission("ManageChannel") ||
          props.channel.havePermission("ManageChannel")
        }
      >
        <ContextMenuDivider />
      </Show>

      <ContextMenuButton icon={MdLink} onClick={copyLink}>
        <Trans>Copy link</Trans>
      </ContextMenuButton>
      <Show when={state.settings.getValue("advanced:copy_id")}>
        <ContextMenuButton icon={MdBadge} onClick={copyId}>
          <Trans>Copy channel ID</Trans>
        </ContextMenuButton>
      </Show>
      {/* server channels only: DMs and groups are reported via messages or members */}
      <Show when={props.channel.server && !props.channel.server.owner?.self}>
        <ContextMenuDivider />
        <ContextMenuButton icon={MdReport} onClick={report} destructive>
          <Switch fallback={<Trans>Report channel</Trans>}>
            <Match when={post()}>
              <Trans>Report post</Trans>
            </Match>
            <Match when={props.channel.thread}>
              <Trans>Report thread</Trans>
            </Match>
          </Switch>
        </ContextMenuButton>
      </Show>
    </ContextMenu>
  );
}
