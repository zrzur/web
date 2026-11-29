import { For, Match, Show, Switch } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient, useUser } from "@revolt/client";
import { useError } from "@revolt/i18n";
import { Markdown } from "@revolt/markdown";
import { userInformation } from "@revolt/markdown/users";
import { useState } from "@revolt/state";
import type { UnsentMessage } from "@revolt/state/stores/Draft";
import {
  Avatar,
  Button,
  MessageContainer,
  MessageReply,
  SizedContent,
  Text,
  Username,
} from "@revolt/ui";

import { Icon } from "@revolt/ui/icons/Icon";

import { DraftMessageContextMenu } from "../../../menus/DraftMessageContextMenu";

/**
 * Refusals a second try can't change (the same words are refused again):
 * the text is offered to copy, edit and send again instead
 */
const REFUSED = new Set(["BlockedLink", "AutoModBlocked"]);

interface Props {
  draft: UnsentMessage;
  channel: Channel;
  tail?: boolean;
}

/**
 * Unsent message preview
 */
export function DraftMessage(props: Props) {
  const user = useUser();
  const state = useState();
  const client = useClient();
  const err = useError();
  const userInfo = () => userInformation(user(), props.channel.server?.member);

  // a message that did not go out keeps its buttons in sight: they were
  // only in the right-click menu, and a phone's red message stayed for good
  // (owner, 2026-11-29)
  const stuck = () =>
    props.draft.status === "failed" || props.draft.status === "unsent";
  const refused = () =>
    props.draft.status === "failed" && REFUSED.has(props.draft.error ?? "");
  const retry = () =>
    state.draft.retrySend(client(), props.channel, props.draft.idempotencyKey);
  const copy = () => {
    if (props.draft.content)
      void navigator.clipboard.writeText(props.draft.content);
  };
  const remove = () =>
    state.draft.cancelSend(props.channel, props.draft.idempotencyKey);

  return (
    <MessageContainer
      tail={
        props.tail && (!props.draft.replies || props.draft.replies.length === 0)
      }
      avatar={<Avatar src={userInfo().avatar} size={36} />}
      timestamp={
        props.draft.status === "sending" ? (
          <Trans>Sending...</Trans>
        ) : props.draft.status === "failed" ? (
          <Trans>Failed to send</Trans>
        ) : (
          // written without a connection: it goes out by itself
          <Trans>Waiting to send</Trans>
        )
      }
      sendStatus={props.draft.status === "failed" ? "failed" : "sending"}
      username={<Username username={userInfo().username} />}
      header={
        <For each={props.draft.replies}>
          {(reply) => (
            <MessageReply
              message={client().messages.get(reply.id)}
              mention={reply.mention}
            />
          )}
        </For>
      }
      contextMenu={() => (
        <DraftMessageContextMenu draft={props.draft} channel={props.channel} />
      )}
      compact={state.settings.getValue("appearance:compact_mode")}
    >
      <BreakText>
        <Markdown content={props.draft.content!} />
      </BreakText>
      <Show when={props.draft.status === "failed" && props.draft.error}>
        {(type) => <FailReason>{err({ type: type() })}</FailReason>}
      </Show>
      <Show when={stuck()}>
        <Actions data-draft-actions>
          <Show
            when={refused()}
            fallback={
              <Button size="xs" variant="tonal" onPress={retry}>
                <Icon name="arrow-clockwise" size={15} />
                <Trans>Retry sending</Trans>
              </Button>
            }
          >
            <Show when={props.draft.content}>
              <Button size="xs" variant="tonal" onPress={copy}>
                <Icon name="copy" size={15} />
                <Trans>Copy text</Trans>
              </Button>
            </Show>
          </Show>
          <DeleteButton>
            <Button size="xs" variant="text" onPress={remove}>
              <Icon name="trash" size={15} />
              <Trans>Delete message</Trans>
            </Button>
          </DeleteButton>
        </Actions>
      </Show>
      <For each={props.draft.files}>
        {(id) => {
          const file = state.draft.getFile(id);
          const spoiler = () => state.draft.isFileSpoiler(id);

          return (
            <>
              <Text class="label">
                Uploading file `{file.file.name}`...{" "}
                {(file.uploadProgress[0]() * 100).toFixed()}%
              </Text>
              <Switch>
                <Match when={file.dimensions}>
                  <SizedContent
                    width={file.dimensions![0]}
                    height={file.dimensions![1]}
                  >
                    <PreviewWrapper>
                      <PreviewImage src={file.dataUri} spoiler={spoiler()} />
                      <Show when={spoiler()}>
                        <SpoilerLabel>
                          <Trans>Spoiler</Trans>
                        </SpoilerLabel>
                      </Show>
                    </PreviewWrapper>
                  </SizedContent>
                </Match>
              </Switch>
            </>
          );
        }}
      </For>
    </MessageContainer>
  );
}

/**
 * Break all text and prevent overflow from math blocks
 */
const BreakText = styled("div", {
  base: {
    wordBreak: "break-word",

    "& .math": {
      overflowX: "auto",
      overflowY: "hidden",
      maxHeight: "100vh",
    },
  },
});

/** Retry (or Copy) and Delete, under a message that did not go out */
const Actions = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    marginTop: "8px",
    "& button": { gap: "6px" },
    "--z-icon-color": "currentColor",
  },
});

/** Delete, in the danger colour */
const DeleteButton = styled("span", {
  base: {
    display: "contents",
    "& button": { color: "var(--z-danger)" },
  },
});

/**
 * Why the message could not be sent
 */
const FailReason = styled("div", {
  base: {
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-danger)",
  },
});

/**
 * Positioning context for the image + spoiler label, independent of whatever
 * SizedContent itself does internally
 */
const PreviewWrapper = styled("div", {
  base: {
    position: "relative",
    display: "grid",

    "& > img": {
      gridArea: "1 / 1",
    },
  },
});

/**
 * Attachment preview image, blurred while marked as spoiler
 */
const PreviewImage = styled("img", {
  base: {
    display: "block",
    width: "100%",
    height: "100%",
    transition: "var(--transitions-fast) filter",
  },
  variants: {
    spoiler: {
      true: {
        filter: "blur(28px)",
      },
    },
  },
});

/**
 * Centered label shown over a spoiler-marked upload preview
 */
const SpoilerLabel = styled("div", {
  base: {
    position: "absolute",
    top: "50%",
    left: "50%",
    zIndex: 2,
    transform: "translate(-50%, -50%)",

    padding: "4px var(--gap-sm)",
    borderRadius: "var(--borderRadius-lg)",
    border: "none",

    color: "var(--md-sys-color-on-surface)",
    background: "var(--md-sys-color-surface)",
  },
});
