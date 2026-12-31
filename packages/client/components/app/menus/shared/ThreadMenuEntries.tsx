import { For, Show } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import type { Channel } from "@zrzur/sdk/solid";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { Icon } from "@revolt/ui/icons/Icon";

import {
  MAX_PINNED,
  forumPosts,
  pagesKnown,
} from "../../../../src/interface/channels/forum/posts";
import {
  ContextMenuButton,
  ContextMenuDivider,
  ContextMenuSubMenu,
} from "../ContextMenu";

/**
 * What can be done with a thread or a post of a forum: its name and tags,
 * archived or open (its owner and moderators), locked and pinned
 * (moderators)
 */
export function ThreadMenuEntries(props: { channel: Channel }) {
  const client = useClient();
  const { openModal, showError } = useModals();
  const thread = () => props.channel.thread!;
  const forum = () => {
    const parent = client().channels.get(props.channel.parentId ?? "");
    return parent?.isForum ? parent : undefined;
  };
  const moderates = () => props.channel.havePermission("ManageMessages");
  const manages = () =>
    moderates() || (thread().ownerId === client().user?.id && !thread().locked);
  const edit = (data: Parameters<Channel["editThread"]>[0]) =>
    void props.channel.editThread(data).catch(showError);
  const withTag = (id: string) =>
    thread().tags.includes(id)
      ? thread().tags.filter((tag) => tag !== id)
      : [...thread().tags, id];
  // at most five, and one where the forum asks for it
  const refused = (tags: string[]) =>
    tags.length > 5 || (!!forum()?.forum?.requireTag && !tags.length);
  const full = () =>
    !thread().pinned &&
    forumPosts(client().channels.toList(), props.channel.parentId!, {
      archived: false,
    }).filter((post) => post.thread?.pinned).length >= MAX_PINNED;

  return (
    <Show when={manages()}>
      <ContextMenuButton
        icon={<Icon name="pencil-simple" size={18} />}
        onClick={() =>
          openModal({ type: "rename_thread", channel: props.channel })
        }
      >
        <Show when={forum()} fallback={<Trans>Rename thread</Trans>}>
          <Trans>Rename post</Trans>
        </Show>
      </ContextMenuButton>
      <Show when={forum()?.forum?.tags.length}>
        <ContextMenuSubMenu
          icon={<Icon name="hash" size={18} />}
          buttonContent={<Trans>Tags</Trans>}
        >
          <For each={forum()!.forum!.tags}>
            {(tag) => (
              <ContextMenuButton
                role="menuitemcheckbox"
                aria-checked={thread().tags.includes(tag.id)}
                aria-disabled={refused(withTag(tag.id)) || undefined}
                actionIcon={
                  thread().tags.includes(tag.id) ? (
                    <Icon name="check" size={16} />
                  ) : undefined
                }
                onClick={() => {
                  const tags = withTag(tag.id);
                  if (!refused(tags)) edit({ tags });
                }}
              >
                {tag.name}
              </ContextMenuButton>
            )}
          </For>
        </ContextMenuSubMenu>
      </Show>
      <ContextMenuButton
        icon={<Icon name="archive" size={18} />}
        onClick={() => edit({ archived: !thread().archived })}
      >
        <Show
          when={forum()}
          fallback={
            <Show
              when={thread().archived}
              fallback={<Trans>Archive thread</Trans>}
            >
              <Trans>Reopen thread</Trans>
            </Show>
          }
        >
          <Show when={thread().archived} fallback={<Trans>Archive post</Trans>}>
            <Trans>Reopen post</Trans>
          </Show>
        </Show>
      </ContextMenuButton>
      <Show when={moderates()}>
        <ContextMenuButton
          icon={<Icon name="lock-simple" size={18} />}
          onClick={() => edit({ locked: !thread().locked })}
        >
          <Show
            when={forum()}
            fallback={
              <Show
                when={thread().locked}
                fallback={<Trans>Lock thread</Trans>}
              >
                <Trans>Unlock thread</Trans>
              </Show>
            }
          >
            <Show when={thread().locked} fallback={<Trans>Lock post</Trans>}>
              <Trans>Unlock post</Trans>
            </Show>
          </Show>
        </ContextMenuButton>
        <Show when={forum() && pagesKnown()}>
          <ContextMenuButton
            icon={<Icon name="push-pin" size={18} />}
            aria-disabled={full() || undefined}
            onClick={() => !full() && edit({ pinned: !thread().pinned })}
          >
            <Show when={thread().pinned} fallback={<Trans>Pin post</Trans>}>
              <Trans>Unpin post</Trans>
            </Show>
          </ContextMenuButton>
        </Show>
      </Show>
      <ContextMenuDivider />
    </Show>
  );
}
