import { Show, createMemo, onMount } from "solid-js";

import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/solid/macro";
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
 * A small clock in the message box, beside the other icons, when this
 * channel has scheduled messages: the count on it, red when one could not be
 * sent. Pressing it opens the list (edit, send now, cancel). Owner,
 * 2026-12-11: nothing above the message box for this, not even a pill.
 */
export function ScheduledMark(props: { channel: Channel }) {
  const client = useClient();
  const { openModal } = useModals();
  const { t } = useLingui();
  onMount(() => loadScheduledOnce(client()));

  const mine = createMemo(() =>
    forChannel(scheduledMessages(), props.channel.id),
  );
  const failed = () => mine().filter((m) => m.state === "Failed").length;
  const label = () =>
    failed()
      ? t`${plural(failed(), {
          one: "# scheduled message could not be sent",
          other: "# scheduled messages could not be sent",
        })}`
      : t`${plural(mine().length, {
          one: "# scheduled message",
          other: "# scheduled messages",
        })}`;

  return (
    <Show when={mine().length}>
      <MessageBox.InlineIcon>
        <Mark
          data-composer-scheduled
          data-failed={failed() ? "" : undefined}
          title={label()}
        >
          <IconButton
            aria-label={`${label()}. ${t`View scheduled messages`}`}
            onPress={() =>
              openModal({ type: "scheduled_messages", channel: props.channel })
            }
          >
            <Symbol type="outlined" size={20}>
              schedule
            </Symbol>
          </IconButton>
          <Count aria-hidden="true">{mine().length}</Count>
        </Mark>
      </MessageBox.InlineIcon>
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

const Mark = styled("span", {
  base: {
    position: "relative",
    display: "inline-flex",
    "--z-icon-color": "var(--z-fg-secondary)",
    "&[data-failed]": { "--z-icon-color": "var(--z-danger)" },
  },
});

/** The number on the clock, at its top end corner */
const Count = styled("span", {
  base: {
    position: "absolute",
    top: "-2px",
    insetInlineEnd: "-4px",
    minWidth: "16px",
    height: "16px",
    paddingInline: "4px",
    borderRadius: "999px",
    background: "var(--z-bg-raised)",
    color: "var(--z-fg-primary)",
    fontSize: "10px",
    fontWeight: 700,
    lineHeight: "16px",
    textAlign: "center",
    pointerEvents: "none",
    "[data-failed] &": {
      background: "var(--z-danger)",
      color: "white",
    },
  },
});
