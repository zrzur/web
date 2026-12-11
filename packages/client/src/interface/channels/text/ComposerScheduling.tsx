import { Show, createMemo, onMount } from "solid-js";

import { Plural, useLingui } from "@lingui/solid/macro";
import { Channel } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { forChannel } from "@revolt/app/interface/scheduled/scheduledModel";
import {
  loadScheduledOnce,
  scheduledMessages,
} from "@revolt/app/interface/scheduled/scheduledStore";
import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { IconButton, MessageBox } from "@revolt/ui";
import { Symbol } from "@revolt/ui/components/utils/Symbol";

/**
 * A small pill above the message box when this channel has scheduled
 * messages, at the start of the line (owner, 2026-12-11: the full-width bar
 * was too big for something always there). "View" opens the list (edit,
 * send now, cancel).
 */
export function ScheduledBar(props: { channel: Channel }) {
  const client = useClient();
  const { openModal } = useModals();
  const { t } = useLingui();
  onMount(() => loadScheduledOnce(client()));

  const mine = createMemo(() =>
    forChannel(scheduledMessages(), props.channel.id),
  );
  const failed = () => mine().filter((m) => m.state === "Failed").length;

  return (
    <Show when={mine().length}>
      <Bar data-composer-scheduled data-failed={failed() ? "" : undefined}>
        <Symbol size={14}>schedule</Symbol>
        <BarText>
          <Show
            when={failed()}
            fallback={
              <Plural
                value={mine().length}
                one="# scheduled message"
                other="# scheduled messages"
              />
            }
          >
            <Plural
              value={failed()}
              one="# scheduled message could not be sent"
              other="# scheduled messages could not be sent"
            />
          </Show>
        </BarText>
        <BarAction
          type="button"
          onClick={() =>
            openModal({ type: "scheduled_messages", channel: props.channel })
          }
          aria-label={t`View scheduled messages`}
        >
          {t`View`}
        </BarAction>
      </Bar>
    </Show>
  );
}

/**
 * A small muted bell in the message box while the next message goes out
 * silently ("Send silently", or the text starts with @silent). Pressing it
 * turns "Send silently" off.
 */
export function SilentMark(props: { channel: Channel }) {
  const state = useState();
  const { t } = useLingui();
  const draft = () => state.draft.getDraft(props.channel.id);
  const typed = () => /^@silent(\s|$)/i.test(draft().content ?? "");

  return (
    <Show when={draft().silent || typed()}>
      <MessageBox.InlineIcon>
        <IconButton
          data-composer-silent
          aria-label={t`Sent silently: no one is notified`}
          onPress={() =>
            state.draft.setDraft(props.channel.id, { silent: false })
          }
        >
          <Symbol type="outlined" size={20}>
            notifications_off
          </Symbol>
        </IconButton>
      </MessageBox.InlineIcon>
    </Show>
  );
}

const Bar = styled("div", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    alignSelf: "flex-start",
    width: "fit-content",
    maxWidth: "calc(100% - 32px)",
    gap: "6px",
    marginInline: "16px",
    marginBottom: "4px",
    paddingBlock: "2px",
    paddingInlineStart: "10px",
    paddingInlineEnd: "2px",
    borderRadius: "999px",
    background: "var(--z-bg-input)",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "var(--z-fg-muted)",
    "&[data-failed]": {
      color: "var(--z-danger)",
      "--z-icon-color": "var(--z-danger)",
    },
  },
});

const BarText = styled("span", {
  base: {
    minWidth: 0,
    fontSize: "12px",
    lineHeight: "18px",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
});

const BarAction = styled("button", {
  base: {
    flexShrink: 0,
    padding: "2px 8px",
    borderRadius: "999px",
    border: "none",
    background: "transparent",
    color: "var(--z-accent)",
    fontSize: "12px",
    fontWeight: 600,
    lineHeight: "18px",
    cursor: "pointer",
    _hover: { background: "var(--z-bg-raised)" },
    _focusVisible: {
      outline: "2px solid var(--z-accent)",
      outlineOffset: "1px",
    },
  },
});
