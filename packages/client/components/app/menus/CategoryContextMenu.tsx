import { Show } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import type { API } from "@zrzur/sdk/solid";
import { Channel, Server } from "@zrzur/sdk/solid";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";

import {
  add as MdAdd,
  badge as MdBadge,
  create_new_folder as MdCreateNewFolder,
  delete as MdDelete,
  mark_chat_read as MdMarkChatRead,
} from "@revolt/ui/icons/legacy";

import { Symbol } from "@revolt/ui/components/utils/Symbol";

import {
  channelUnread,
  markForumsRead,
} from "../../../src/interface/channels/forum/unread";
import {
  ContextMenu,
  ContextMenuButton,
  ContextMenuDivider,
} from "./ContextMenu";

export type CategoryData = Omit<API.Category, "channels"> & {
  channels: Channel[];
};

/**
 * Context menu for categories
 */
export function CategoryContextMenu(props: {
  server: Server;
  category: CategoryData;
}) {
  const state = useState();
  const client = useClient();
  const { openModal } = useModals();
  const isMuted = (channel: Channel) => state.notifications.isMuted(channel);

  /**
   * Mark category as read
   */
  function markAsRead() {
    // forums are read through their posts
    markForumsRead(client(), props.category.channels, isMuted);
    props.category.channels
      .filter(
        (channel) =>
          !channel.isForum && (channel.unread || channel.mentions?.size),
      )
      .forEach((channel) => channel.ack());
  }

  /**
   * Create a new channel
   */
  function createChannel() {
    openModal({
      type: "create_channel",
      server: props.server,
      categoryId: props.category.id,
    });
  }

  /**
   * Create a new category
   */
  function createCategory() {
    openModal({
      type: "create_category",
      server: props.server,
    });
  }

  /**
   * Delete category
   */
  function deleteCategory() {
    openModal({
      type: "delete_category",
      server: props.server,
      categoryId: props.category.id,
    });
  }

  /**
   * Open the category's settings: its info, permissions and who sees it
   */
  function openSettings() {
    openModal({
      type: "settings",
      config: "category",
      context: { server: props.server, categoryId: props.category.id },
    });
  }

  /**
   * Copy category id to clipboard
   */
  function copyId() {
    navigator.clipboard.writeText(props.category.id);
  }

  /**
   * Determine if any channel in category has unread messages or pending mentions
   */
  const hasUnread = () => {
    return props.category.channels.some(
      (channel) =>
        !!channel &&
        (channelUnread(client(), channel, isMuted) || channel.mentions?.size),
    );
  };

  /** Whether this is a category saved on the server */
  const stored = () =>
    props.category.id !== "default" &&
    !!props.server.categories?.some((c) => c.id === props.category.id);

  return (
    <ContextMenu>
      <Show when={hasUnread()}>
        <ContextMenuButton icon={MdMarkChatRead} onClick={markAsRead}>
          <Trans>Mark as read</Trans>
        </ContextMenuButton>
        <ContextMenuDivider />
      </Show>

      <Show when={props.server.havePermission("ManageChannel")}>
        <ContextMenuButton icon={MdAdd} onClick={createChannel}>
          <Trans>Create channel</Trans>
        </ContextMenuButton>
        <ContextMenuButton icon={MdCreateNewFolder} onClick={createCategory}>
          <Trans>Create category</Trans>
        </ContextMenuButton>
      </Show>

      {/* the built-in "Text channels" / "Voice channels" groups are not
          stored categories: nothing to set up or delete */}
      <Show
        when={
          stored() &&
          props.server.orPermission("ManageChannel", "ManagePermissions")
        }
      >
        <ContextMenuButton
          icon={<Symbol size={16}>settings</Symbol>}
          onClick={openSettings}
        >
          <Trans>Category settings</Trans>
        </ContextMenuButton>
      </Show>
      <Show when={stored() && props.server.havePermission("ManageChannel")}>
        <ContextMenuDivider />
        <ContextMenuButton icon={MdDelete} onClick={deleteCategory} destructive>
          <Trans>Delete category</Trans>
        </ContextMenuButton>
      </Show>

      <Show when={stored() && state.settings.getValue("advanced:copy_id")}>
        <ContextMenuDivider />
      </Show>

      <Show when={stored() && state.settings.getValue("advanced:copy_id")}>
        <ContextMenuButton icon={MdBadge} onClick={copyId}>
          <Trans>Copy category ID</Trans>
        </ContextMenuButton>
      </Show>
    </ContextMenu>
  );
}
