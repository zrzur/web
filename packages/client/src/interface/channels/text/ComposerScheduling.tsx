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
 * The line above the message box when this channel has scheduled messages:
 * the shape of the too-long bar, in the quiet colours. "View" opens the list
 * (edit, send now, cancel).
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
        <Symbol size={18}>schedule</Symbol>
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
    display: "flex",
    alignItems: "center",
    gap: "8px",
    marginInline: "16px",
    marginBottom: "8px",
    padding: "6px 12px",
    borderRadius: "var(--z-radius, 10px)",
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
    flex: 1,
    minWidth: 0,
    fontSize: "14px",
    lineHeight: "20px",
    overflowWrap: "anywhere",
  },
});

const BarAction = styled("button", {
  base: {
    flexShrink: 0,
    padding: "4px 10px",
    borderRadius: "var(--z-radius, 8px)",
    border: "1px solid currentColor",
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
  },
});
