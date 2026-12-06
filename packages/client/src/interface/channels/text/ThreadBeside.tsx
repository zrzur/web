import { Match, Show, Switch, createEffect, createSignal, on } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { Channel } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { DraftMessages, Messages } from "@revolt/app";
import { EphemeralMessages } from "@revolt/app/interface/channels/text/interactions";
import { writeAccess } from "@revolt/app/interface/channels/threadAccess";
import { pageFocused } from "@revolt/client/pageFocus";
import { Keybind, KeybindAction } from "@revolt/keybinds";
import { useNavigate } from "@revolt/routing";
import { main } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { MessageComposition } from "./Composition";

interface Props {
  /** The thread */
  thread: Channel;
  /** Close the panel */
  onClose: () => void;
}

/**
 * A thread beside its channel (desktop): the channel stays on screen, the
 * thread reads and writes here.
 *
 * [(thread) Name                 (page) (x)]
 * [ (icon)                                 ]
 * [ Name, big                              ]
 * [ Started by Someone                     ]
 * [ the message it started from            ]
 * [ messages ...                           ]
 * [ composer, or why you can't write       ]
 */
export function ThreadBeside(props: Props) {
  const { t } = useLingui();
  const navigate = useNavigate();

  let jumpToBottomRef: (() => void) | undefined;

  // read while the newest message is in view and the page has the focus
  const [atEnd, setEnd] = createSignal(true);
  createEffect(
    on(
      () => props.thread.unread && atEnd(),
      (read) => read && pageFocused() && props.thread.ack(),
    ),
  );

  const access = () => writeAccess(props.thread);
  const locked = () =>
    !!props.thread.thread?.locked &&
    !props.thread.havePermission("ManageMessages");

  return (
    <Panel aria-label={props.thread.name} data-thread-beside={props.thread.id}>
      <Top>
        <Icon name="chat-circle" size={20} />
        <Title dir="auto" title={props.thread.name}>
          {props.thread.name}
        </Title>
        <Show when={props.thread.thread?.archived}>
          <Badge>
            <Trans>Archived</Trans>
          </Badge>
        </Show>
        <TopButton
          type="button"
          aria-label={t`Open the thread as a page`}
          title={t`Open the thread as a page`}
          onClick={() => {
            props.onClose();
            navigate(
              `/server/${props.thread.serverId}/channel/${props.thread.id}`,
            );
          }}
        >
          <Icon name="arrow-square-out" size={18} />
        </TopButton>
        <TopButton
          type="button"
          aria-label={t`Close thread`}
          title={t`Close thread`}
          onClick={() => props.onClose()}
        >
          <Icon name="x" size={18} />
        </TopButton>
      </Top>

      <main class={main()} data-chat-channel={props.thread.id}>
        <Messages
          channel={props.thread}
          lastReadId={() => undefined}
          pendingMessages={(pendingProps) => (
            <>
              <DraftMessages
                channel={props.thread}
                tail={pendingProps.tail}
                sentIds={pendingProps.ids}
              />
              <EphemeralMessages
                channelId={props.thread.id}
                serverId={props.thread.serverId}
              />
            </>
          )}
          highlightedMessageId={() => undefined}
          clearHighlightedMessage={() => {}}
          jumpToBottomRef={(ref) => (jumpToBottomRef = ref)}
          atPresent={[atEnd, setEnd]}
        />

        <Show
          when={
            props.thread.thread?.archived &&
            !props.thread.thread?.locked &&
            access() === "allowed"
          }
        >
          <Notice>
            <Trans>This thread is archived. A new message reopens it.</Trans>
          </Notice>
        </Show>
        <Switch
          fallback={
            <MessageComposition
              channel={props.thread}
              onMessageSend={() => jumpToBottomRef?.()}
            />
          }
        >
          <Match when={locked()}>
            <Notice>
              <Trans>This thread is locked. Only moderators can write.</Trans>
            </Notice>
          </Match>
          <Match when={access() === "switched-off"}>
            <Notice>
              <Trans>
                Threads are off in this server. This thread can only be read.
              </Trans>
            </Notice>
          </Match>
          <Match when={access() === "no-permission"}>
            <Notice>
              <Trans>You can't write in this thread.</Trans>
            </Notice>
          </Match>
        </Switch>
      </main>

      <Keybind
        keybind={KeybindAction.CLOSE_SIDEBAR}
        onPressed={() => props.onClose()}
      />
    </Panel>
  );
}

const Panel = styled("section", {
  base: {
    flexShrink: 0,
    display: "flex",
    flexDirection: "column",
    minHeight: 0,
    // wide enough for a message with a picture, the channel keeps the rest
    width: "clamp(380px, 30vw, 560px)",
    background: "var(--z-bg-shell)",
    // a card of its own, rounded only where it meets the channel, no
    // outline (the gap between them separates them)
    borderStartStartRadius: "var(--z-radius-lg, 12px)",
    borderEndStartRadius: "var(--z-radius-lg, 12px)",
    overflow: "hidden",
  },
});

const Top = styled("div", {
  base: {
    flex: "none",
    display: "flex",
    alignItems: "center",
    gap: "10px",
    // level with the channel's header beside it (Header)
    height: "var(--z-header-height, 56px)",
    boxSizing: "border-box",
    paddingInline: "16px 8px",
    borderBottom: "1px solid var(--z-border-subtle)",
    color: "var(--z-fg-primary)",
    "--z-icon-color": "var(--z-fg-muted)",
    "& > svg": { flex: "none" },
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
    textAlign: "start",
  },
});

const Badge = styled("span", {
  base: {
    flex: "none",
    paddingInline: "8px",
    lineHeight: "20px",
    borderRadius: "999px",
    fontSize: "12px",
    color: "var(--z-fg-secondary)",
    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",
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
    _hover: { background: "var(--z-nav-hover)", color: "var(--z-fg-primary)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

/** Why the composer is not there, in its place */
const Notice = styled("div", {
  base: {
    flex: "none",
    margin: "0 16px 16px",
    padding: "12px 16px",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    border: "var(--z-box-border)",
    fontSize: "14px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
    textAlign: "start",
  },
});
