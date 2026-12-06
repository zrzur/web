import { Show, createEffect, createMemo, createSignal, on } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { DraftMessages, Messages } from "@revolt/app";
import { EphemeralMessages } from "@revolt/app/interface/channels/text/interactions";
import { useClient } from "@revolt/client";
import { pageFocused } from "@revolt/client/pageFocus";
import { Keybind, KeybindAction } from "@revolt/keybinds";
import { useNavigate } from "@revolt/routing";
import { main } from "@revolt/ui";
import { roomChat } from "@revolt/ui/components/features/voice/rooms/roomChat";
import { Icon } from "@revolt/ui/icons/Icon";

import { ChannelPageProps } from "../ChannelPage";
import { MessageComposition } from "../text/Composition";

interface Props extends ChannelPageProps {
  /**
   * Narrow layouts: the chat takes the place of the call, which goes on in
   * the small floating card (as on any other page)
   */
  full: boolean;
  /** Close the panel */
  onClose: () => void;
}

/**
 * The voice room's chat beside the call (proposal 0004): the room's own
 * messages, or the text channel the server linked to the room, the same chat
 * Zrzur Voice shows under the call. A link the reader cannot follow falls
 * back to the room's own messages, with a note.
 *
 * [chat  #game-ids          (open) (x)]
 * [ the linked chat can't be shown...  ]
 * [ messages ...                       ]
 * [ composer                           ]
 */
export function VoiceRoomChat(props: Props) {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();

  const chat = createMemo(() =>
    roomChat(props.channel, (id) => client().channels.get(id)),
  );
  const channel = () => chat().channel;

  let jumpToBottomRef: (() => void) | undefined;

  // read while the newest message is in view and the page has the focus
  const [atEnd, setEnd] = createSignal(true);
  createEffect(
    on(
      () => channel().unread && atEnd(),
      (read) => read && pageFocused() && channel().ack(),
    ),
  );

  // one line, as the channel header: the chat's own name (the room's when it
  // shows the room's own messages)
  const title = () => channel().name;

  return (
    <Panel
      data-voice-room-chat={props.channel.id}
      data-full={props.full ? "" : undefined}
      aria-label={t`Room chat`}
    >
      <Top>
        <Icon name={chat().linked ? "hash" : "chat-circle"} size={20} />
        <Title dir="auto" title={title()}>
          {title()}
        </Title>
        <Show when={chat().linked}>
          <TopButton
            type="button"
            aria-label={t`Open the channel`}
            title={t`Open the channel`}
            onClick={() =>
              navigate(`/server/${channel().serverId}/channel/${channel().id}`)
            }
          >
            <Icon name="arrow-square-out" size={18} />
          </TopButton>
        </Show>
        <TopButton
          type="button"
          aria-label={t`Close room chat`}
          title={t`Close room chat`}
          onClick={() => props.onClose()}
        >
          <Icon name="x" size={18} />
        </TopButton>
      </Top>
      <Show when={chat().fallback}>
        <Note role="status" data-chat-fallback>
          <Icon name="info" size={16} />
          <span>
            <Trans>
              The chat linked to this room can't be shown to you. These are the
              room's own messages.
            </Trans>
          </span>
        </Note>
      </Show>
      {/* keyed: another chat is a new list, not the old one refilled */}
      <Show when={channel()} keyed>
        {(current) => (
          <main class={main()} data-chat-channel={current.id}>
            <Messages
              channel={current}
              lastReadId={() => undefined}
              pendingMessages={(pendingProps) => (
                <>
                  <DraftMessages
                    channel={current}
                    tail={pendingProps.tail}
                    sentIds={pendingProps.ids}
                  />
                  <EphemeralMessages
                    channelId={current.id}
                    serverId={current.serverId}
                  />
                </>
              )}
              highlightedMessageId={() => undefined}
              clearHighlightedMessage={() => {}}
              jumpToBottomRef={(ref) => (jumpToBottomRef = ref)}
              atPresent={[atEnd, setEnd]}
            />
            <MessageComposition
              channel={current}
              onMessageSend={() => jumpToBottomRef?.()}
            />
          </main>
        )}
      </Show>
      <Show when={props.full}>
        <Keybind
          keybind={KeybindAction.CLOSE_SIDEBAR}
          onPressed={() => props.onClose()}
        />
      </Show>
    </Panel>
  );
}

const Panel = styled("section", {
  base: {
    flexShrink: 0,
    display: "flex",
    flexDirection: "column",
    minHeight: 0,
    width: "var(--z-wide-sidebar, min(380px, 100%))",
    background: "var(--z-bg-shell)",
    // desktop: a card of its own beside the room, rounded only where it
    // meets it (VoiceChannel)
    borderStartStartRadius: "var(--z-radius-lg, 12px)",
    borderEndStartRadius: "var(--z-radius-lg, 12px)",
    overflow: "hidden",
    // narrow layouts: the whole width, in place of the call
    "&[data-full]": {
      flexGrow: 1,
      width: "100%",
      borderRadius: 0,
    },
  },
});

const Top = styled("div", {
  base: {
    flex: "none",
    display: "flex",
    alignItems: "center",
    gap: "10px",
    // level with the room's header beside it (Header)
    height: "var(--z-header-height, 56px)",
    boxSizing: "border-box",
    paddingInline: "16px 8px",
    borderBottom: "1px solid var(--z-border-subtle)",
    color: "var(--z-fg-primary)",
    "--z-icon-color": "var(--z-fg-muted)",
  },
});

const Title = styled("h2", {
  base: {
    flex: 1,
    minWidth: 0,
    margin: 0,
    fontSize: "15px",
    lineHeight: "20px",
    fontWeight: 600,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    // a name in another script keeps its own direction, the row still
    // starts at the reader's side
    textAlign: "start",
  },
});

const TopButton = styled("button", {
  base: {
    flex: "none",
    width: "36px",
    height: "36px",
    display: "grid",
    placeItems: "center",
    border: "none",
    borderRadius: "10px",
    cursor: "pointer",
    color: "var(--z-fg-secondary)",
    background: "transparent",
    "--z-icon-color": "currentColor",
    _hover: { background: "var(--z-nav-hover)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    _phone: { width: "44px", height: "44px" },
  },
});

const Note = styled("p", {
  base: {
    flex: "none",
    display: "flex",
    alignItems: "flex-start",
    gap: "8px",
    margin: "10px 12px 0",
    padding: "10px 12px",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-secondary)",
    textAlign: "start",
    "--z-icon-color": "var(--z-fg-muted)",
    "& > svg": { flex: "none", marginTop: "1px" },
  },
});
