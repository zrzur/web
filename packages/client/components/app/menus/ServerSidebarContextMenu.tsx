import { Show } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import { Server } from "@zrzur/sdk/solid";

import { useModals } from "@revolt/modal";

import {
  add as MdAdd,
  create_new_folder as MdCreateNewFolder,
} from "@revolt/ui/icons/legacy";

import { ContextMenu, ContextMenuButton } from "./ContextMenu";

/**
 * "Create channel" and "Create category", for who may; the server's own menu
 * shows them too
 */
export function CreateChannelMenuItems(props: { server: Server }) {
  const { openModal } = useModals();

  /**
   * Create a new channel
   */
  function createChannel() {
    openModal({
      type: "create_channel",
      server: props.server!,
    });
  }

  /**
   * Create a new category
   */
  function createCategory() {
    openModal({
      type: "create_category",
      server: props.server!,
    });
  }

  return (
    <Show when={props.server?.havePermission("ManageChannel")}>
      <ContextMenuButton icon={MdAdd} onClick={createChannel}>
        <Trans>Create channel</Trans>
      </ContextMenuButton>
      <ContextMenuButton icon={MdCreateNewFolder} onClick={createCategory}>
        <Trans>Create category</Trans>
      </ContextMenuButton>
    </Show>
  );
}

/**
 * Context menu for server sidebar
 */
export function ServerSidebarContextMenu(props: { server: Server }) {
  return (
    <ContextMenu>
      <CreateChannelMenuItems server={props.server} />
    </ContextMenu>
  );
}
