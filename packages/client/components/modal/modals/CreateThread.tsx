import { createFormControl, createFormGroup } from "solid-forms";
import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { validTagEmoji } from "@revolt/app/interface/settings/channel/tagEmoji";
import { useClient } from "@revolt/client";
import { showThread } from "@revolt/client/threadPanel";
import { useDevice } from "@revolt/common";
import { TranslatedError } from "@revolt/i18n/errors";
import { useInstance } from "@revolt/instance";
import { Emoji } from "@revolt/markdown/emoji";
import { useNavigate, useSmartParams } from "@revolt/routing";
import { Dialog, DialogProps, Form2 } from "@revolt/ui";

import { pagesKnown } from "../../../src/interface/channels/forum/posts";

import { Modals } from "../types";
import { Tag } from "./ForumTag";
import { PostFiles } from "./PostFiles";

/**
 * Start a thread in a channel (from a message, or with a first message), or
 * a post in a forum: a title, the first message and its tags
 */
export function CreateThreadModal(
  props: DialogProps & Modals & { type: "create_thread" },
) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const params = useSmartParams();
  const { layout } = useDevice();
  const client = useClient();
  const instance = useInstance();
  const [files, setFiles] = createSignal<File[]>([]);
  // shown in this dialog, under the fields, so nothing typed is lost
  const [error, setError] = createSignal<unknown>();

  /* eslint-disable solid/reactivity */
  const forum = props.channel.forum;
  const group = createFormGroup({
    name: createFormControl(props.name ?? "", { required: true }),
    content: createFormControl(""),
    tags: createFormControl<string[]>([]),
  });
  /* eslint-enable solid/reactivity */

  const tagsMissing = () =>
    !!forum?.requireTag && group.controls.tags.value.length === 0;

  /** A post starts with words or files */
  const empty = () =>
    !!forum && !group.controls.content.value.trim() && !files().length;
  const takesFiles = () =>
    !!forum && pagesKnown() && props.channel.havePermission("UploadFiles");

  function toggleTag(id: string) {
    const tags = group.controls.tags.value;
    group.controls.tags.setValue(
      tags.includes(id) ? tags.filter((tag) => tag !== id) : [...tags, id],
    );
  }

  async function onSubmit() {
    if (tagsMissing() || empty()) return;
    setError(undefined);
    try {
      const content = group.controls.content.value.trim();
      const attachments: string[] = [];
      for (const file of files())
        attachments.push(
          await client().uploadFile("attachments", file, instance.mediaUrl),
        );
      const thread = await props.channel.createThread({
        name: group.controls.name.value.trim(),
        message: props.message?.id,
        content: content || undefined,
        attachments: attachments.length ? attachments : undefined,
        tags: forum ? group.controls.tags.value : undefined,
      });
      props.onClose();
      // a thread opens beside its channel on desktop; a forum post is a page
      showThread(
        {
          id: thread.id,
          parentId: props.channel.id,
          serverId: thread.serverId,
        },
        {
          desktop: layout() === "desktop" && !forum,
          channelId: params().channelId,
        },
        navigate,
      );
    } catch (error) {
      setError(error);
    }
  }

  const submit = Form2.useSubmitHandler(group, onSubmit);

  return (
    <Dialog
      tone="create"
      iconName={forum ? "note-pencil" : "chat-circle"}
      appearance="creation"
      showClose={false}
      show={props.show}
      onClose={props.onClose}
      title={forum ? <Trans>New post</Trans> : <Trans>Start a thread</Trans>}
      actions={[
        { variant: "text", text: <Trans>Cancel</Trans> },
        {
          text: forum ? <Trans>Post</Trans> : <Trans>Start thread</Trans>,
          onClick: () => {
            void onSubmit();
            return false;
          },
          isDisabled: !Form2.canSubmit(group) || tagsMissing() || empty(),
        },
      ]}
      isDisabled={group.isPending}
    >
      <form onSubmit={submit}>
        <Fields>
          <Form2.TextField
            minlength={1}
            maxlength={100}
            counter
            name="name"
            control={group.controls.name}
            label={forum ? t`Title` : t`Thread name`}
          />
          <Show when={!props.message}>
            <Form2.TextField
              maxlength={2000}
              rows={4}
              name="content"
              control={group.controls.content}
              label={forum ? t`Post text` : t`First message (optional)`}
            />
          </Show>
          <Show when={forum?.tags.length}>
            <fieldset>
              <legend>
                {forum!.requireTag ? (
                  <Trans>Tags (choose at least one)</Trans>
                ) : (
                  <Trans>Tags</Trans>
                )}
              </legend>
              <Tags>
                <For each={forum!.tags}>
                  {(tag) => (
                    <Tag
                      type="button"
                      aria-pressed={group.controls.tags.value.includes(tag.id)}
                      onClick={() => toggleTag(tag.id)}
                    >
                      <Show when={validTagEmoji(tag.emoji)}>
                        {(emoji) => <Emoji emoji={emoji()} />}
                      </Show>
                      {tag.name}
                    </Tag>
                  )}
                </For>
              </Tags>
            </fieldset>
          </Show>
          <Show when={takesFiles()}>
            <PostFiles files={files()} set={setFiles} busy={group.isPending} />
          </Show>
          <Show when={error()}>
            <Failure role="alert">
              <TranslatedError error={error()} />
            </Failure>
          </Show>
        </Fields>
      </form>
    </Dialog>
  );
}

const Fields = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    "& fieldset": { border: "none", padding: 0, margin: 0 },
    "& legend": {
      // like the labels of the fields above
      fontSize: "15px",
      fontWeight: 600,
      color: "var(--z-fg-primary)",
      marginBottom: "8px",
    },
  },
});

/** The error, in plain words, with the technical part folded away */
const Failure = styled("div", {
  base: {
    padding: "12px 16px",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    color: "var(--z-fg-primary)",
    fontSize: "14px",
    border: "var(--z-box-border)",
  },
});

const Tags = styled("div", {
  base: { display: "flex", flexWrap: "wrap", gap: "8px" },
});
