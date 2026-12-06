import { Match, Show, Switch, createResource } from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import { Message } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { showThread } from "@revolt/client/threadPanel";
import { findThread } from "@revolt/client/threads";
import { useDevice } from "@revolt/common";
import { renderSimpleMarkdown } from "@revolt/markdown";
import { useNavigate, useSmartParams } from "@revolt/routing";
import { Avatar } from "@revolt/ui/components/design";
import { Icon } from "@revolt/ui/icons/Icon";

/**
 * Under a message that started a thread: the thread's name, how many
 * messages it has and its newest one. Opens the thread beside the channel
 * on desktop, as a page elsewhere.
 *
 * [ Name                     12 messages > ]
 * [ (o) Someone  the newest message ...    ]
 */
export function ThreadChip(props: { message: Message }) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const params = useSmartParams();
  const { layout } = useDevice();
  const client = useClient();
  // from the client's thread index: searching every channel for each
  // message made opening a channel slow
  const thread = () =>
    findThread(client().channels, props.message.channelId, props.message.id);

  // the newest message: from the cache, or asked for once (a thread card is
  // rare in a channel; the count says whether there is one at all)
  const [newest] = createResource(
    () => {
      const current = thread();
      const id = current?.lastMessageId;
      return current && id && current.thread?.messageCount
        ? { current, id }
        : undefined;
    },
    ({ current, id }) =>
      current.lastMessage ?? current.fetchMessage(id).catch(() => undefined),
  );

  const preview = (content: string) =>
    renderSimpleMarkdown(
      (content.length > 160 ? content.slice(0, 160) + "…" : content).replace(
        /\n/g,
        " ",
      ),
    );

  return (
    <Show when={thread()}>
      {(thread) => (
        <Card
          type="button"
          data-thread-card={thread().id}
          aria-label={t`Open thread ${thread().name}`}
          onClick={() =>
            showThread(
              thread(),
              {
                desktop: layout() === "desktop",
                channelId: params().channelId,
              },
              navigate,
            )
          }
        >
          <TopLine>
            <Name dir="auto">{thread().name}</Name>
            <Count>
              {t`${plural(thread().thread?.messageCount ?? 0, {
                one: "# message",
                other: "# messages",
              })}`}
              <Icon name="caret-right" size={12} />
            </Count>
            <Show when={thread().thread?.archived}>
              <Muted>· {t`archived`}</Muted>
            </Show>
          </TopLine>
          <Switch
            fallback={
              <Muted>
                <Trans>There are no recent messages in this thread.</Trans>
              </Muted>
            }
          >
            <Match when={newest.loading}>
              <Muted aria-hidden="true">…</Muted>
            </Match>
            <Match when={newest()}>
              {(last) => (
                <Newest>
                  <Avatar src={last().avatarURL} size={16} />
                  <Author
                    style={
                      last().roleColour
                        ? { color: last().roleColour! }
                        : undefined
                    }
                  >
                    {last().username}
                  </Author>
                  <Text dir="auto">
                    <Switch fallback={<Trans>Sent an attachment</Trans>}>
                      <Match when={last().content}>
                        {(content) => preview(content())}
                      </Match>
                    </Switch>
                  </Text>
                </Newest>
              )}
            </Match>
          </Switch>
        </Card>
      )}
    </Show>
  );
}

const Card = styled("button", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    gap: "1px",
    width: "fit-content",
    maxWidth: "min(480px, 100%)",
    // the spine from the avatar meets the card in its middle (Container)
    minHeight: "52px",
    justifyContent: "center",
    marginBlockStart: "6px",
    paddingBlock: "6px",
    paddingInline: "10px",
    borderRadius: "8px",
    border: "1px solid var(--z-border-subtle)",
    background: "var(--z-box-bg, var(--z-bg-raised))",
    color: "var(--z-fg-primary)",
    cursor: "pointer",
    textAlign: "start",
    transition: "background 120ms ease, border-color 120ms ease",
    _hover: {
      background:
        "color-mix(in srgb, var(--z-fg-primary) 6%, var(--z-box-bg, var(--z-bg-raised)))",
      borderColor: "var(--z-border-strong, var(--z-border-subtle))",
    },
    _focusVisible: {
      outline: "2px solid var(--z-accent)",
      outlineOffset: "2px",
    },
    _phone: { minHeight: "44px", width: "100%" },
  },
});

const TopLine = styled("span", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    minWidth: 0,
    lineHeight: "20px",
  },
});

const Name = styled("span", {
  base: {
    minWidth: 0,
    fontWeight: 600,
    fontSize: "14px",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    textAlign: "start",
  },
});

const Count = styled("span", {
  base: {
    flexShrink: 0,
    display: "inline-flex",
    alignItems: "center",
    gap: "2px",
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--z-link)",
    // the arrow turns for right-to-left in components/ui/styles.css
    "--z-icon-color": "currentColor",
  },
});

const Muted = styled("span", {
  base: {
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-secondary)",
    flexShrink: 0,
  },
});

const Newest = styled("span", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    minWidth: 0,
    fontSize: "13px",
    lineHeight: "18px",
    "& > :first-child": { flexShrink: 0 },
  },
});

const Author = styled("span", {
  base: {
    flexShrink: 0,
    maxWidth: "40%",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

const Text = styled("span", {
  base: {
    minWidth: 0,
    color: "var(--z-fg-secondary)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    textAlign: "start",
  },
});
