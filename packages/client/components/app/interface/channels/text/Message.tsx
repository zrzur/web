import { lazy } from "@revolt/common/lib/lazyPart";
import {
  Accessor,
  createContext,
  createMemo,
  createSignal,
  For,
  JSX,
  Match,
  onMount,
  Show,
  Switch,
  useContext,
} from "solid-js";

import { useLingui } from "@lingui/solid/macro";
import { ActivityCard, useActivityAlone } from "@revolt/activities";
import { threadIsReadOnly } from "@revolt/app/interface/channels/threadAccess";
import { BotLabel } from "@revolt/ui/components/features/profiles/BotLabel";
import { OfficialLabel } from "@revolt/ui/components/features/profiles/OfficialLabel";
import { ServerTag } from "@revolt/ui/components/features/profiles/ServerTag";

import {
  type TextSystemMessage,
  Message as MessageInterface,
} from "@zrzur/sdk/solid";
import { cva } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";
import { ZRZUR_WINGS } from "@revolt/ui/themes/zrzurTheme";
import { decodeTime } from "ulid";
import {
  tournamentKindOf,
  TournamentSystemMessage,
} from "../../../../../src/interface/tournaments/TournamentSystemMessage";

import {
  AuthorLabel,
  isForumPost,
} from "@revolt/app/interface/channels/forumPost";
import { useClient } from "@revolt/client";
import { isOnlyGifLink, isOnlyMediaLink } from "@revolt/common/lib/gifs";
import { useTime } from "@revolt/i18n";
import { Markdown } from "@revolt/markdown";
import { startsWithPackPUA } from "@revolt/markdown/emoji/UnicodeEmoji";
import { useState } from "@revolt/state";
import {
  Attachment,
  Avatar,
  CompositionMediaPicker,
  MessageContainer,
  MessageReply,
  Reactions,
  SystemMessage,
  SystemMessageIcon,
  Tooltip,
  Username,
} from "@revolt/ui";
import { MediaPickerProps } from "@revolt/ui/components/features/messaging/composition/picker/CompositionMediaPicker";
import { pictureUrlsOf } from "@revolt/ui/components/features/messaging/elements/messagePictures";
import { createSettled } from "@revolt/ui/components/features/messaging/elements/settled";
import { AvatarDecoration } from "@revolt/ui/components/features/profiles/AvatarDecoration";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { MessageContextMenu } from "../../../menus";
import {
  floatingUserMenus,
  floatingUserMenusFromMessage,
} from "../../../menus/UserContextMenu";

import { findThread } from "@revolt/client/threads";
import { createIsTimedOut } from "@revolt/common/lib/createIsTimedOut";
import { MessageStickerView } from "@revolt/ui/components/features/messaging/stickers/MessageStickerView";
import { nameRoom } from "@revolt/ui/components/features/profiles/nameRoom";
import { EditMessage } from "./EditMessage";
import { EncryptedPlaceholder } from "./EncryptedPlaceholder";
import { ForwardedFrame } from "./ForwardedFrame";
import { InteractionHeader } from "./interactions/InteractionHeader";
import {
  MessageComponents,
  placedAttachments,
} from "./interactions/MessageComponents";
import { PollLabel } from "./poll/PollLabel";

import { MessageEmbeds } from "./MessageEmbeds";
import { isSelecting } from "./messageSelection";
import { ThreadChip } from "./ThreadChip";
// Polls are rare in a channel: their card loads with the first poll, not with the app
// Moderators' selection mode is rare: its overlay loads on first use, not with the app shell.
const MessageSelectOverlay = lazy(() =>
  import("./MessageSelectOverlay").then((m) => ({
    default: m.MessageSelectOverlay,
  })),
);
const InviteCards = lazy(() =>
  import("@revolt/ui/components/features/messaging/elements/Invite").then(
    (m) => ({ default: m.InviteCards }),
  ),
);
const VoiceRoomCards = lazy(() =>
  import("@revolt/ui/components/features/messaging/elements/VoiceRoomCard").then(
    (m) => ({ default: m.VoiceRoomCards }),
  ),
);
const PollCard = lazy(() =>
  import("./poll/PollCard").then((m) => ({ default: m.PollCard })),
);
// Invites to play are rare too: their card loads with the first one
const GameInviteCard = lazy(() =>
  import("./gameInvite/GameInviteCard").then((m) => ({
    default: m.GameInviteCard,
  })),
);

interface Props {
  /**
   * Message
   */
  message: MessageInterface;

  /**
   * Whether this is the tail of another message
   */
  tail?: boolean;

  /**
   * Whether to highlight this message
   */
  highlight?: boolean;

  /**
   * Whether to replace content with editor
   */
  editing?: boolean;

  /**
   * Whether this message is a link
   */
  isLink?: boolean | "hide";
}

interface MessageContextShape {
  message: MessageInterface;
  reactPicker: Accessor<MediaPickerProps | undefined>;
}

const messageContext = createContext<Partial<MessageContextShape>>({});

/** Messages bridged from another platform post under the sender's name */
const BRIDGE_USER = "01FHGJ3NPP7XANQQH8C2BE44ZY";

/** What a server posts itself (ticket panels, a ticket's first words) */
const SYSTEM_AUTHOR = "00000000000000000000000000";

function MessageContext(
  props: { children: JSX.Element } & MessageContextShape,
) {
  /* eslint-disable solid/reactivity */
  const contextShape = {
    message: props.message,
    reactPicker: props.reactPicker,
  };

  return (
    <messageContext.Provider value={contextShape}>
      {props.children}
    </messageContext.Provider>
  );
}

export const useMessage = () => useContext(messageContext);

/**
 * Render a Message with or without a tail
 */
export function Message(props: Props) {
  const dayjs = useTime();
  const state = useState();
  const { t } = useLingui();
  const client = useClient();

  // tournament kinds the SDK does not know yet (it turns them into text)
  const tournamentKind = () => {
    const system = props.message.systemMessage;
    return system?.type === "text"
      ? tournamentKindOf((system as TextSystemMessage).content)
      : undefined;
  };

  const [isHovering, setIsHovering] = createSignal(false);
  const [reactPicker, setReactPicker] = createSignal<MediaPickerProps>();
  let msgRef!: HTMLDivElement;

  // An edit that changes a picture shows once the new picture is ready: the
  // old one stays until then, instead of an empty box (owner, 2026-12-01)
  const media = createSettled(
    () => ({
      attachments: props.message.attachments,
      embeds: props.message.embeds,
    }),
    pictureUrlsOf,
  );

  const startedPost = () =>
    !props.message.masquerade &&
    !props.message.webhook &&
    isForumPost(props.message.channel) &&
    props.message.channel?.thread?.ownerId === props.message.authorId;

  /**
   * Determine whether this message is only a GIF or a direct media link,
   * in which case the link text is hidden and just the media shows
   */
  const activityAlone = useActivityAlone();
  const isOnlyGIF = () =>
    isOnlyGifLink(props.message.content, props.message.embeds) ||
    isOnlyMediaLink(props.message.content, props.message.embeds);

  /**
   * React with an emoji
   * @param emoji Emoji
   */
  const react = (emoji: string) => props.message.react(emoji);

  /**
   * Remove emoji reaction
   * @param emoji Emoji
   */
  const unreact = (emoji: string) => props.message.unreact(emoji);

  // Derive pronouns member takes precedence over author
  const pronouns = () =>
    props.message.member?.pronouns ?? props.message.author?.pronouns;

  const timedOut = createIsTimedOut(() => props.message.member?.timeout);

  const moderationPerms = createMemo(() =>
    props.message.member?.server?.member?.hasPermission(
      props.message.member!.server! ?? props.message.channel!,
      "TimeoutMembers",
    ),
  );

  // the real name of a bot that posts under another name
  const botName = () =>
    props.message.author?.displayName ?? props.message.author?.username;

  // a person under another name: their real name is always shown next to it
  const realName = () =>
    props.message.member?.nickname ??
    props.message.author?.displayName ??
    props.message.author?.username;
  // posted by the server itself: only its name and picture, nothing to
  // open (owner, 2026-12-04: no profile, no label, not clickable)
  const fromServer = () =>
    props.message.authorId === SYSTEM_AUTHOR && !!props.message.masquerade;
  const whoMenu = () =>
    fromServer() ? {} : floatingUserMenusFromMessage(props.message);
  const personMasquerade = () =>
    !fromServer() &&
    !!props.message.masquerade &&
    !props.message.webhook &&
    !props.message.author?.bot &&
    props.message.authorId !== BRIDGE_USER &&
    !!realName();

  return (
    <MessageContext message={props.message} reactPicker={reactPicker}>
      <MessageContainer
        ref={msgRef}
        onHover={setIsHovering}
        username={
          <div
            class={nameRoom}
            data-name-room=""
            use:floating={whoMenu()}
            style={fromServer() ? { cursor: "default" } : undefined}
          >
            <Username
              username={
                props.message.masquerade?.name ??
                props.message.member?.nickname ??
                props.message.author?.displayName ??
                props.message.author?.username ??
                props.message.username
              }
              colour={props.message.roleColour!}
              userStyle={
                props.message.masquerade
                  ? undefined
                  : props.message.author?.style
              }
              roleStyle={
                props.message.masquerade
                  ? undefined
                  : props.message.member?.nameStyleRole?.nameStyle
              }
            />
            {/* the server tag they wear, after the name (as Discord's
                server tags); never on a masquerade or a webhook */}
            <Show when={!props.message.masquerade && !props.message.webhook}>
              <ServerTag userId={props.message.authorId} spaced />
            </Show>
          </div>
        }
        avatar={
          <div
            class={avatarContainer()}
            use:floating={whoMenu()}
            style={fromServer() ? { cursor: "default" } : undefined}
          >
            <AvatarDecoration
              decoration={
                props.message.masquerade
                  ? undefined
                  : props.message.author?.style?.decoration
              }
              file={props.message.author?.style?.decoration_file}
              size={36}
            >
              <Avatar
                size={36}
                src={
                  // a server with no picture: its initials, as in the
                  // server list, not the default picture
                  fromServer() && !props.message.masquerade?.avatar
                    ? undefined
                    : isHovering()
                      ? props.message.animatedAvatarURL
                      : props.message.avatarURL
                }
                fallback={
                  fromServer() ? props.message.masquerade?.name : undefined
                }
                primaryContrast={fromServer()}
              />
            </AvatarDecoration>
          </div>
        }
        pronouns={pronouns()}
        contextMenu={
          props.editing
            ? undefined
            : () => (
                <MessageContextMenu
                  message={props.message}
                  reactPicker={reactPicker}
                />
              )
        }
        timestamp={props.message.createdAt}
        edited={props.message.editedAt}
        mentioned={props.message.mentioned}
        highlight={props.highlight}
        editing={props.editing}
        isLink={props.isLink}
        threadSpine={
          props.isLink !== "hide" &&
          !!findThread(
            client().channels,
            props.message.channelId,
            props.message.id,
          )
        }
        tail={props.tail || state.settings.getValue("appearance:compact_mode")}
        header={
          <>
            <Show when={isSelecting(props.message.channelId)}>
              <MessageSelectOverlay
                message={props.message}
                enabled={props.isLink === undefined}
              />
            </Show>
            <Show
              when={
                props.message.interaction?.name ||
                props.message.interaction?.type === "Start"
              }
            >
              <InteractionHeader
                userId={props.message.interaction!.user}
                name={props.message.interaction!.name ?? ""}
                serverId={props.message.server?.id}
                botId={props.message.authorId}
                started={props.message.interaction!.type === "Start"}
              />
            </Show>
            <For each={props.message.replyIds}>
              {(reply_id) => {
                /**
                 * Signal the actual message
                 */
                const message = () => client().messages.get(reply_id);

                onMount(() => {
                  if (!message()) {
                    props.message.channel!.fetchMessage(reply_id);
                  }
                });

                return (
                  <MessageReply
                    mention={props.message.mentionIds?.includes(
                      message()!.authorId!,
                    )}
                    message={message()}
                  />
                );
              }}
            </For>
          </>
        }
        label={
          <Show when={props.message.poll}>
            <PollLabel />
          </Show>
        }
        info={
          <>
            {/* who started this post of a forum */}
            <Show when={startedPost()}>
              <AuthorLabel />
            </Show>
            <Switch fallback={<div />}>
              <Match when={fromServer()}>
                <div />
              </Match>
              {/* a bot under another name always says it is a bot, and which one */}
              <Match
                when={props.message.masquerade && props.message.author?.bot}
              >
                <Tooltip
                  content={t`Sent by the bot ${botName()}`}
                  placement="top"
                >
                  <span
                    tabindex="0"
                    aria-label={t`Sent by the bot ${botName()}`}
                  >
                    <BotLabel
                      official={props.message.author?.officialBot}
                      verified={props.message.author?.verifiedBot}
                    />
                  </span>
                </Tooltip>
              </Match>
              <Match when={personMasquerade()}>
                <Tooltip content={t`Sent by ${realName()}`} placement="top">
                  <SentBy tabindex="0" aria-label={t`Sent by ${realName()}`}>
                    {t`via ${realName()}`}
                  </SentBy>
                </Tooltip>
              </Match>
              <Match when={props.message.iconRole}>
                <Tooltip content={props.message.iconRole!.name} placement="top">
                  <Avatar
                    size={16}
                    shape="rounded-square"
                    src={props.message.iconRole!.icon?.previewUrl}
                  />
                </Tooltip>
              </Match>
              <Match
                when={
                  props.message.masquerade &&
                  props.message.authorId === BRIDGE_USER
                }
              >
                <Tooltip
                  content={t`Message was sent on another platform`}
                  placement="top"
                >
                  <Symbol size={16}>link</Symbol>
                </Tooltip>
              </Match>
              <Match when={props.message.author?.official}>
                <OfficialLabel />
              </Match>
              <Match when={props.message.author?.privileged}>
                <Tooltip content={t`Official Communication`} placement="top">
                  <Symbol size={16}>brightness_alert</Symbol>
                </Tooltip>
              </Match>
              <Match when={props.message.author?.bot}>
                {/* the same word tag as profiles and the member list */}
                <BotLabel
                  official={props.message.author?.officialBot}
                  verified={props.message.author?.verifiedBot}
                />
              </Match>
              <Match when={props.message.webhook}>
                <Tooltip content={t`Webhook`} placement="top">
                  <Symbol size={16} fill>
                    webhooks-logo
                  </Symbol>
                </Tooltip>
              </Match>
              <Match when={props.message.isSuppressed}>
                <Tooltip content={t`Silent`} placement="top">
                  <Symbol size={16} fill>
                    notifications_off
                  </Symbol>
                </Tooltip>
              </Match>
              <Match when={timedOut() && moderationPerms()}>
                <Tooltip
                  content={t`Timed Out until ${props.message.member!.timeout!.toLocaleString()}`}
                  placement="top"
                >
                  <Symbol size={16} color="var(--md-sys-color-error)">
                    timer_off
                  </Symbol>
                </Tooltip>
              </Match>
              <Match
                when={
                  props.message.authorId &&
                  dayjs().diff(decodeTime(props.message.authorId), "day") < 1
                }
              >
                <NewUser>
                  <Tooltip content={t`New to Zrzur`} placement="top">
                    <Symbol size={16} fill>
                      spa
                    </Symbol>
                  </Tooltip>
                </NewUser>
              </Match>
              <Match
                when={
                  props.message.member &&
                  dayjs().diff(props.message.member.joinedAt, "day") < 1
                }
              >
                <NewUser>
                  <Tooltip content={t`New to the server`} placement="top">
                    <Symbol size={16}>spa</Symbol>
                  </Tooltip>
                </NewUser>
              </Match>
              {/* <Match when={props.message.authorId === "01EX2NCWQ0CHS3QJF0FEQS1GR4"}>
            <span />
            <span>placeholder &middot; </span>
          </Match> */}
            </Switch>
          </>
        }
        compact={
          !!props.message.systemMessage ||
          state.settings.getValue("appearance:compact_mode")
        }
        infoMatch={
          <Match when={props.message.systemMessage}>
            <Show
              when={!tournamentKind()}
              fallback={
                <TournamentIcon style={{ "--gold": ZRZUR_WINGS.solid }}>
                  <span>
                    <Icon name="trophy" size={15} />
                  </span>
                </TournamentIcon>
              }
            >
              <SystemMessageIcon
                systemMessage={props.message.systemMessage!}
                createdAt={props.message.createdAt}
                isServer={!!props.message.server}
              />
            </Show>
          </Match>
        }
      >
        <Show when={tournamentKind()}>
          {(kind) => (
            <TournamentSystemMessage
              kind={kind()}
              channelId={props.message.channelId}
              messageId={props.message.id}
              serverId={props.message.server?.id}
            />
          )}
        </Show>
        <Show when={props.message.systemMessage && !tournamentKind()}>
          <SystemMessage
            systemMessage={props.message.systemMessage!}
            menuGenerator={(user) =>
              user
                ? floatingUserMenus(
                    user!,
                    // TODO: try to fetch on demand member
                    props.message.server?.getMember(user!.id),
                  )
                : {}
            }
            isServer={!!props.message.server}
          />
        </Show>
        <CompositionMediaPicker
          channel={props.message.channel}
          onMessage={(content) =>
            props.message?.channel?.sendMessage({
              content,
              replies: [{ id: props.message.id, mention: true }],
            })
          }
          onTextReplacement={(emoji) => {
            const id = emoji.startsWith(":")
              ? emoji.slice(1, emoji.length - 1)
              : startsWithPackPUA(emoji)
                ? emoji.slice(1)
                : emoji;
            // picking one you already reacted with takes it back, as a
            // click on its chip does (it used to send a second add)
            if (props.message.reactions.get(id)?.has(client().user!.id)) {
              void unreact(id);
            } else {
              void react(id);
            }
          }}
          // the picker closes after a pick: left open, it looked as if the
          // pick had done nothing
          closeOnPick
        >
          {(trigProps) => {
            trigProps.ref(msgRef);
            setReactPicker(trigProps);
            return <></>;
          }}
        </CompositionMediaPicker>
        <ForwardedFrame origin={props.message.forwarded}>
          <Switch>
            <Match when={props.editing}>
              <EditMessage message={props.message} />
            </Match>
            <Match
              when={props.message.e2ee && props.message.e2eeState !== "ok"}
            >
              <EncryptedPlaceholder message={props.message} />
            </Match>
            <Match
              when={
                props.message.content &&
                !isOnlyGIF() &&
                !activityAlone(props.message)
              }
            >
              <BreakText data-message-text>
                <Markdown content={props.message.content!} />
              </BreakText>
            </Match>
          </Switch>
          <Show when={props.message.sticker}>
            {(sticker) => (
              <MessageStickerView
                sticker={sticker()}
                messageId={props.message.id}
              />
            )}
          </Show>
          <For
            each={media().attachments?.filter(
              (file) =>
                !placedAttachments(props.message.components).has(file.id),
            )}
          >
            {(attachment) => (
              <Attachment message={props.message} file={attachment} />
            )}
          </For>
          <MessageEmbeds message={props.message} embeds={media().embeds} />
          <Show when={props.message.content?.includes("://")}>
            <InviteCards content={props.message.content} />
          </Show>
          <Show when={/<#|:\/\//.test(props.message.content ?? "")}>
            <VoiceRoomCards content={props.message.content} />
          </Show>
        </ForwardedFrame>
        <Show when={props.message.poll}>
          <PollCard message={props.message} />
        </Show>
        <Show when={props.message.gameInvite}>
          <GameInviteCard message={props.message} />
        </Show>
        <ActivityCard message={props.message} />
        <MessageComponents
          blocks={props.message.components}
          channelId={props.message.channelId}
          messageId={props.message.id}
          serverId={props.message.server?.id}
          attachments={props.message.attachments}
          message={props.message}
        />
        {/* a preview (the delete window) shows the message alone */}
        <Show when={props.isLink !== "hide"}>
          <Reactions
            reactions={props.message.reactions}
            interactions={props.message.interactions}
            userId={client().user!.id}
            readOnly={
              !!props.message.channel && threadIsReadOnly(props.message.channel)
            }
            addReaction={react}
            removeReaction={unreact}
          />
          <ThreadChip message={props.message} />
        </Show>
      </MessageContainer>
    </MessageContext>
  );
}

/**
 * New user indicator
 */
/**
 * A tournament's news: the trophy in a small gold tile, as on the
 * champion card, centred on the first line of the text beside it (owner,
 * 2026-12-08: the thin grey trophy did not sit with the text)
 */
const TournamentIcon = styled("div", {
  base: {
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    height: "24px",
    "& > span": {
      display: "grid",
      placeItems: "center",
      width: "24px",
      height: "24px",
      borderRadius: "7px",
      background: "color-mix(in srgb, var(--gold) 16%, transparent)",
      boxShadow:
        "inset 0 0 0 1px color-mix(in srgb, var(--gold) 24%, transparent)",
      color: "var(--gold)",
      "--z-icon-color": "currentColor",
    },
  },
});

const NewUser = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    height: "20px",
    "--z-icon-color": "var(--z-icon-muted)",
    "& > *": { display: "flex" },
  },
});

/**
 * Avatar container
 */
const avatarContainer = cva({
  base: {
    height: "fit-content",
    borderRadius: "var(--borderRadius-circle)",
  },
});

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

/** "via name": who really sent a message under another name */
const SentBy = styled("span", {
  base: {
    fontSize: "12px",
    fontWeight: 500,
    color: "var(--z-fg-muted)",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    maxWidth: "160px",
    borderRadius: "4px",
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});
