import { Match, Show, Switch } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import type { Channel, Message } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { renderSimpleMarkdown } from "@revolt/markdown";
import { useUser } from "@revolt/markdown/users";
import { Avatar } from "@revolt/ui/components/design";
import { Username } from "@revolt/ui/components/features/legacy";

const blocked = (message?: Message) =>
  message?.author?.relationship === "Blocked";

/** The first picture of a post's first message, never one that is covered */
export function pictureOf(message?: Message) {
  if (!message || blocked(message)) return undefined;
  return message.attachments?.find(
    (file) => file.metadata.type === "Image" && !file.isSpoiler,
  )?.previewUrl;
}

/** The reaction most people chose */
export function topReaction(message?: Message) {
  let top: { emoji: string; count: number } | undefined;
  for (const [emoji, people] of message?.reactions ?? [])
    if (people.size > (top?.count ?? 0)) top = { emoji, count: people.size };
  return top;
}

/** Who started a post and its first words */
export function FirstLine(props: { post: Channel; message?: Message }) {
  const starter = useUser(() => props.post.thread?.ownerId ?? "");
  const words = () => {
    const text = props.message?.content?.trim();
    if (!text) return undefined;
    return text.length > 160 ? `${text.slice(0, 160)}…` : text;
  };
  return (
    <Line>
      <Switch
        fallback={
          <>
            <Avatar src={starter()?.avatar} size={18} />
            <Name>{starter()?.username}</Name>
          </>
        }
      >
        <Match when={blocked(props.message)}>
          <Trans>Blocked user</Trans>
        </Match>
        <Match when={props.message}>
          {(message) => (
            <>
              <Avatar src={message().avatarURL} size={18} />
              <Name>
                <Username
                  colour={message().roleColour ?? undefined}
                  username={message().username}
                  userStyle={
                    message().masquerade ? undefined : message().author?.style
                  }
                  roleStyle={
                    message().masquerade
                      ? undefined
                      : message().member?.nameStyleRole?.nameStyle
                  }
                />
              </Name>
              <Show
                when={words()}
                fallback={
                  <Show when={message().attachments?.length}>
                    <em>
                      <Show
                        when={message().attachments!.length > 1}
                        fallback={<Trans>Sent an attachment</Trans>}
                      >
                        <Trans>Sent multiple attachments</Trans>
                      </Show>
                    </em>
                  </Show>
                }
              >
                {(text) => (
                  <Words dir="auto">
                    {renderSimpleMarkdown(text().replace(/\n/g, " "))}
                  </Words>
                )}
              </Show>
            </>
          )}
        </Match>
      </Switch>
    </Line>
  );
}

const Line = styled("span", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    maxWidth: "100%",
    minWidth: 0,
    fontSize: "14px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
  },
});

const Name = styled("span", {
  base: {
    flexShrink: 0,
    maxWidth: "200px",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    fontWeight: 500,
    color: "var(--z-fg-primary)",
  },
});

/** One line; a link in it is not pressed here, the card opens the post */
const Words = styled("span", {
  base: {
    minWidth: 0,
    maxHeight: "20px",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    pointerEvents: "none",
    "& a": { color: "inherit", textDecoration: "none" },
  },
});
