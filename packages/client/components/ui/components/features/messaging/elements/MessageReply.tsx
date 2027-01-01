import { pollSummary } from "@revolt/app/interface/channels/text/poll/pollModel";
import { Match, Show, Switch } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import { type Message } from "@zrzur/sdk/solid";
import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { floatingUserMenusFromMessage } from "@revolt/app/menus/UserContextMenu";
import { renderSimpleMarkdown } from "@revolt/markdown";
import { Avatar, typography } from "@revolt/ui/components/design";
import { NonBreakingText } from "@revolt/ui/components/utils";

import { Icon } from "@revolt/ui/icons/Icon";
import { Username } from "../../legacy";

interface Props {
  /**
   * Message that was replied to
   */
  message?: Message;

  /**
   * Whether it was mentioned
   */
  mention?: boolean;

  /**
   * Whether to hide the left side reply indicator
   */
  noDecorations?: boolean;
}

export const Base = styled("div", {
  base: {
    ...typography.raw({ class: "_messages" }),
    fontSize: "13px",
    lineHeight: "20px",
    maxHeight: "20px",
    overflow: "hidden",
    minWidth: 0,
    flexGrow: 1,
    display: "flex",
    userSelect: "none",
    alignItems: "center",
    gap: "var(--gap-sm)",
    color: "var(--z-fg-secondary)",
    "& a:link": {
      textDecoration: "none",
      color: "inherit",
    },
    "&::before": {
      width: "24px",
      height: "10px",
      flexShrink: 0,
      alignSelf: "flex-end",
      borderStartStartRadius: "6px",
      borderInlineStart: "2px solid var(--z-border-strong)",
      borderTop: "2px solid var(--z-border-strong)",
    },
  },
  variants: {
    noDecorations: {
      true: {},
      false: {
        "&::before": {
          content: '""',
          display: "block",
          marginInlineEnd: "4px",
          // the elbow rises from the middle of the avatar column
          marginInlineStart: "29px",
        },
      },
    },
  },
  defaultVariants: {
    noDecorations: false,
  },
});

const user = cva({
  base: {
    display: "flex",
    alignItems: "center",
    gap: "var(--gap-sm)",
  },
});

const Attachments = styled("em", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "var(--gap-sm)",
    whiteSpace: "nowrap",
  },
});

/**
 * Link styling
 */
const Link = styled("a", {
  base: {
    display: "flex",
    minWidth: 0,
    alignItems: "center",
    gap: "var(--gap-md)",
  },
});

/**
 * Message being replied to
 */
export function MessageReply(props: Props) {
  const renderReplyContent = (content: string) => {
    if (content.length > 128) {
      content = content.slice(0, 128) + "...";
    }

    return renderSimpleMarkdown(content.replace(/\n/g, " "));
  };

  return (
    <Base noDecorations={props.noDecorations}>
      <Switch fallback={<Trans>Message not loaded, click to jump</Trans>}>
        <Match when={props.message?.author?.relationship === "Blocked"}>
          <Trans>Blocked user</Trans>
        </Match>
        <Match when={props.message}>
          <div
            class={user()}
            use:floating={floatingUserMenusFromMessage(props.message!)}
          >
            <Avatar src={props.message!.avatarURL} size={14} />
            <NonBreakingText>
              <Username
                colour={props.message!.roleColour!}
                username={(props.mention ? "@" : "") + props.message!.username}
                userStyle={
                  props.message!.masquerade
                    ? undefined
                    : props.message!.author?.style
                }
                roleStyle={
                  props.message!.masquerade
                    ? undefined
                    : props.message!.member?.nameStyleRole?.nameStyle
                }
              />
            </NonBreakingText>
          </div>
          <Link href={props.message!.path}>
            <Show when={props.message!.attachments}>
              <Attachments>
                <Icon name="file" size={16} filled />
                <Switch fallback={<Trans>Sent an attachment</Trans>}>
                  <Match when={props.message!.attachments!.length > 1}>
                    <Trans>Sent multiple attachments</Trans>
                  </Match>
                </Switch>
              </Attachments>
            </Show>
            <Show
              when={
                props.message!.content ||
                (props.message!.poll && pollSummary(props.message!.poll))
              }
            >
              {(text) => (
                <ReplyContent dir="auto">
                  {renderReplyContent(text())}
                </ReplyContent>
              )}
            </Show>
          </Link>
        </Match>
      </Switch>
    </Base>
  );
}

const ReplyContent = styled("div", {
  base: {
    overflow: "hidden",
    alignItems: "center",
    whiteSpace: "nowrap",
    textOverflow: "ellipsis",
  },
});
