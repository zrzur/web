import { For, Show, createMemo, createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import {
  type ScheduledMessage,
  forChannel,
} from "@revolt/app/interface/scheduled/scheduledModel";
import {
  cancelScheduled,
  refreshScheduled,
  scheduledMessages,
} from "@revolt/app/interface/scheduled/scheduledStore";
import { flagsFor } from "@revolt/app/interface/scheduled/silent";
import { useClient } from "@revolt/client";
import { useTime } from "@revolt/i18n";
import { TranslatedError } from "@revolt/i18n/errors";
import { useModals } from "@revolt/modal";
import { Dialog, DialogProps } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

import { Modals } from "../types";

/**
 * A channel's scheduled messages, soonest first: the text, when it goes, and
 * for one that could not be sent, why. Each can be edited, sent now or
 * cancelled. Only the author ever sees them.
 */
export function ScheduledMessagesModal(
  props: DialogProps & Modals & { type: "scheduled_messages" },
) {
  const { t } = useLingui();
  const client = useClient();
  const dayjs = useTime();
  const { openModal } = useModals();
  const [error, setError] = createSignal<unknown>();
  const [busy, setBusy] = createSignal<string>();

  onMount(() => void refreshScheduled(client()).catch(setError));

  const list = createMemo(() =>
    forChannel(scheduledMessages(), props.channel.id),
  );

  /** Why a send was refused, in words */
  const reason = (code?: string | null) => {
    switch (code) {
      case "MissingPermission":
      case "NotFound":
      case "UnknownChannel":
        return t`You can no longer send messages there.`;
      case "Blocked":
      case "BlockedByOther":
      case "DirectMessagesRestricted":
      case "DirectMessagesPaused":
        return t`This person can't receive your messages right now.`;
      case "InSlowmode":
        return t`Slow mode was on at that moment.`;
      default:
        return t`It could not be sent.`;
    }
  };

  async function act(id: string, run: () => Promise<unknown>) {
    setBusy(id);
    setError(undefined);
    try {
      await run();
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(undefined);
    }
  }

  const sendNow = (message: ScheduledMessage) =>
    act(message._id, async () => {
      await props.channel.sendMessage({
        content: message.content,
        replies: message.replies,
        ...(message.silent ? { flags: flagsFor(true) } : {}),
      });
      await cancelScheduled(client(), message._id);
    });

  return (
    <Dialog
      tone="info"
      iconName="clock"
      show={props.show}
      onClose={props.onClose}
      title={<Trans>Scheduled messages</Trans>}
      error={error() ? <TranslatedError error={error()} /> : undefined}
      actions={[{ text: <Trans>Close</Trans> }]}
    >
      <List data-testid="scheduled-list">
        <Show when={!list().length}>
          <Empty>
            <Trans>Nothing is scheduled here.</Trans>
          </Empty>
        </Show>
        <For each={list()}>
          {(message) => (
            <Item data-state={message.state}>
              <Head>
                <Symbol size={16}>
                  {message.state === "Failed" ? "error" : "schedule"}
                </Symbol>
                <time datetime={new Date(message.send_at).toISOString()}>
                  {dayjs(message.send_at).calendar()}
                </time>
                <Show when={message.silent}>
                  <span title={t`Sent silently: no one is notified`}>
                    <Symbol size={16}>notifications_off</Symbol>
                  </span>
                </Show>
              </Head>
              <Text dir="auto">{message.content}</Text>
              <Show when={message.state === "Failed"}>
                <Reason>{reason(message.error)}</Reason>
              </Show>
              <Actions>
                <Action
                  type="button"
                  disabled={!!busy() || message.state === "Sending"}
                  onClick={() =>
                    openModal({
                      type: "schedule_message",
                      channel: props.channel,
                      content: message.content,
                      scheduled: message,
                    })
                  }
                >
                  <Trans>Edit</Trans>
                </Action>
                <Action
                  type="button"
                  disabled={!!busy() || message.state === "Sending"}
                  onClick={() => sendNow(message)}
                >
                  <Trans>Send now</Trans>
                </Action>
                <Action
                  type="button"
                  data-danger=""
                  disabled={!!busy() || message.state === "Sending"}
                  onClick={() =>
                    act(message._id, () =>
                      cancelScheduled(client(), message._id),
                    )
                  }
                >
                  <Trans>Cancel message</Trans>
                </Action>
              </Actions>
            </Item>
          )}
        </For>
      </List>
    </Dialog>
  );
}

const List = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "8px" },
});

const Empty = styled("p", {
  base: { margin: 0, color: "var(--z-fg-muted)", fontSize: "14px" },
});

const Item = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    padding: "10px 12px",
    border: "var(--z-box-border)",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    "--z-icon-color": "var(--z-fg-muted)",
    "&[data-state=Failed]": { "--z-icon-color": "var(--z-danger)" },
  },
});

const Head = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    fontSize: "13px",
    color: "var(--z-fg-muted)",
  },
});

const Text = styled("p", {
  base: {
    margin: 0,
    fontSize: "15px",
    lineHeight: "20px",
    color: "var(--z-fg-primary)",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    lineClamp: 4,
  },
});

const Reason = styled("p", {
  base: { margin: 0, fontSize: "13px", color: "var(--z-danger)" },
});

const Actions = styled("div", {
  base: { display: "flex", flexWrap: "wrap", gap: "8px" },
});

const Action = styled("button", {
  base: {
    padding: "4px 10px",
    borderRadius: "var(--z-radius, 8px)",
    border: "1px solid var(--z-border-strong)",
    background: "transparent",
    color: "var(--z-fg-primary)",
    fontSize: "13px",
    fontWeight: 600,
    lineHeight: "18px",
    cursor: "pointer",
    _hover: { background: "var(--z-bg-raised)" },
    _focusVisible: {
      outline: "2px solid var(--z-accent)",
      outlineOffset: "2px",
    },
    _disabled: { opacity: 0.6, cursor: "default" },
    "&[data-danger]": { color: "var(--z-danger)" },
  },
});
