import { Match, Show, Switch, createResource } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { Channel } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { isOfficialChannel } from "@revolt/app/interface/support/official";
import { useClient } from "@revolt/client";
import { encryptedChats } from "@revolt/client/e2ee/registry";
import { Markdown } from "@revolt/markdown";
import { useNavigate } from "@revolt/routing";
import { Avatar } from "@revolt/ui/components/design";
import { Icon } from "@revolt/ui/icons/Icon";

import { OfficialLabel } from "../../profiles/OfficialLabel";

interface Props {
  /**
   * Channel information
   */
  channel: Channel;
}

/**
 * Mark the beginning of a conversation
 */
export function ConversationStart(props: Props) {
  const official = () => isOfficialChannel(props.channel);

  // a conversation with a bot starts like any other (no card at its top)
  return (
    <Show
      when={!props.channel.thread?.starterMessageId}
      fallback={<ThreadStart channel={props.channel} />}
    >
      <Base>
        <Show when={props.channel.type !== "SavedMessages"}>
          <ChannelName>
            {props.channel.name ??
              props.channel.recipient?.displayName ??
              props.channel.recipient?.username}
            <Show when={official()}>
              <OfficialLabel />
            </Show>
          </ChannelName>
        </Show>
        <Description>
          <Switch
            fallback={<Trans>This is the start of your conversation.</Trans>}
          >
            <Match when={props.channel.type === "SavedMessages"}>
              <Trans>This is the start of your notes.</Trans>
            </Match>
            <Match when={official()}>
              <Trans>
                Official messages from the Zrzur team: answers from support and
                decisions about your account.
              </Trans>
            </Match>
          </Switch>
        </Description>
        <E2eeStart channel={props.channel} />
      </Base>
    </Show>
  );
}

/**
 * An end-to-end encrypted DM or group (0023) says so once, where it
 * begins, not on a bar above the message box: a quiet card in the app's
 * own look, a short title with the lock and the sentence under it (owner,
 * 2026-12-11: the green box did not fit)
 */
function E2eeStart(props: Props) {
  const { t } = useLingui();
  const text = () => {
    if (props.channel.type === "Group")
      return t`Messages in this group are end-to-end encrypted. Only its members can read them.`;
    const name =
      props.channel.recipient?.displayName ??
      props.channel.recipient?.username ??
      "";
    return t`Messages in this conversation are end-to-end encrypted. Only you and ${name} can read them.`;
  };
  return (
    <Show
      when={
        (props.channel.type === "DirectMessage" ||
          props.channel.type === "Group") &&
        encryptedChats.has(props.channel.id)
      }
    >
      <E2eeNote data-e2ee-start>
        <E2eeLock>
          <Icon name="lock-simple" size={16} />
        </E2eeLock>
        <strong>{t`End-to-end encrypted`}</strong>
        <span>{text()}</span>
      </E2eeNote>
    </Show>
  );
}

/**
 * The top of a thread: its sign, its name in big, who started it, and the
 * message it was started from
 */
function ThreadStart(props: Props) {
  const client = useClient();
  const owner = () => {
    const id = props.channel.thread?.ownerId;
    return id ? client().users.get(id) : undefined;
  };

  return (
    <Base data-thread-start>
      <ThreadSign aria-hidden="true">
        <Icon name="chat-circle" size={32} />
      </ThreadSign>
      <ThreadName dir="auto">{props.channel.name}</ThreadName>
      <Show when={owner()}>
        {(user) => (
          <StartedBy>
            <Trans>
              Started by{" "}
              <strong>{user().displayName ?? user().username}</strong>
            </Trans>
          </StartedBy>
        )}
      </Show>
      <StarterMessage
        channel={props.channel}
        messageId={props.channel.thread!.starterMessageId!}
      />
    </Base>
  );
}

/**
 * The message a thread was started from, at the top of the thread as a
 * message of its own, with a way back to it in the channel
 */
function StarterMessage(props: { channel: Channel; messageId: string }) {
  const navigate = useNavigate();
  const [message] = createResource(
    () => props.channel.parent,
    (parent) => parent.fetchMessage(props.messageId).catch(() => undefined),
  );

  return (
    <Show when={message()}>
      {(starter) => (
        <Starter>
          <Avatar src={starter().avatarURL} size={40} />
          <StarterText>
            <StarterHead>
              <StarterAuthor
                style={
                  starter().roleColour
                    ? { color: starter().roleColour! }
                    : undefined
                }
              >
                {starter().username ?? starter().author?.displayName}
              </StarterAuthor>
              <StarterTime datetime={starter().createdAt.toISOString()}>
                {starter().createdAt.toLocaleString(undefined, {
                  dateStyle: "short",
                  timeStyle: "short",
                })}
              </StarterTime>
            </StarterHead>
            <StarterBody>
              <Markdown content={starter().content} />
            </StarterBody>
            <StarterLink
              type="button"
              onClick={() =>
                navigate(
                  `/server/${props.channel.serverId}/channel/${props.channel.parentId}/${props.messageId}`,
                )
              }
            >
              <Trans>Go to the message</Trans>
            </StarterLink>
          </StarterText>
        </Starter>
      )}
    </Show>
  );
}
/**
 * Base styles
 */
const Base = styled("div", {
  base: {
    display: "flex",
    userSelect: "none",
    flexDirection: "column",
    margin: "32px 16px 24px",
    gap: "4px",

    color: "var(--md-sys-color-on-surface)",
  },
});

const ChannelName = styled("h2", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    margin: 0,
    fontSize: "22px",
    lineHeight: "30px",
    fontWeight: 700,
    overflowWrap: "anywhere",
  },
});
const Description = styled("p", {
  base: {
    margin: 0,
    fontSize: "15px",
    lineHeight: "24px",
    color: "var(--z-fg-secondary)",
  },
});

const E2eeNote = styled("p", {
  base: {
    display: "grid",
    gridTemplateColumns: "auto minmax(0, 1fr)",
    alignItems: "center",
    columnGap: "8px",
    rowGap: "2px",
    alignSelf: "flex-start",
    maxWidth: "560px",
    margin: "12px 0 0",
    padding: "10px 14px",
    borderRadius: "8px",
    border: "1px solid var(--z-border-subtle)",
    "& > strong": {
      fontSize: "14px",
      lineHeight: "20px",
      fontWeight: 600,
      color: "var(--z-fg-primary)",
    },
    // the sentence sits under the title, lined up with it
    "& > span:last-child": {
      gridColumn: "2",
      fontSize: "13px",
      lineHeight: "18px",
      color: "var(--z-fg-muted)",
    },
  },
});

/** The lock beside the title, in the app's accent */
const E2eeLock = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    flexShrink: 0,
    "--z-icon-color": "var(--z-accent-text, var(--z-accent))",
  },
});

const ThreadSign = styled("div", {
  base: {
    width: "64px",
    height: "64px",
    display: "grid",
    placeItems: "center",
    marginBottom: "8px",
    borderRadius: "50%",
    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",
    "--z-icon-color": "var(--z-fg-secondary)",
  },
});

const ThreadName = styled("h2", {
  base: {
    margin: 0,
    fontSize: "28px",
    lineHeight: "34px",
    fontWeight: 800,
    overflowWrap: "anywhere",
    textAlign: "start",
    _phone: { fontSize: "24px", lineHeight: "30px" },
  },
});

const StartedBy = styled("p", {
  base: {
    margin: 0,
    fontSize: "14px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
    "& strong": { fontWeight: 600, color: "var(--z-link)" },
  },
});

const Starter = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "12px",
    marginTop: "16px",
    paddingTop: "16px",
    borderTop: "1px solid var(--z-border-subtle)",
    userSelect: "text",
    "& > :first-child": { flexShrink: 0 },
  },
});

const StarterText = styled("div", {
  base: {
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
  },
});

const StarterHead = styled("div", {
  base: { display: "flex", alignItems: "baseline", gap: "8px", minWidth: 0 },
});

const StarterAuthor = styled("span", {
  base: {
    fontSize: "15px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

const StarterTime = styled("time", {
  base: { flexShrink: 0, fontSize: "12px", color: "var(--z-fg-muted)" },
});

const StarterBody = styled("div", {
  base: {
    fontSize: "15px",
    lineHeight: "1.5",
    color: "var(--z-fg-primary)",
    overflowWrap: "anywhere",
  },
});
const StarterLink = styled("button", {
  base: {
    alignSelf: "flex-start",
    minHeight: "24px",
    padding: 0,
    border: "none",
    background: "none",
    color: "var(--z-link)",
    fontSize: "13px",
    cursor: "pointer",
    _hover: { textDecoration: "underline" },
    _focusVisible: {
      outline: "2px solid var(--z-focus, var(--z-accent))",
      outlineOffset: "2px",
      borderRadius: "4px",
    },
    _phone: { minHeight: "44px" },
  },
});
