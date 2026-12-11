import { Match, Switch, createEffect } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { e2eeOf, encryptedChats } from "@revolt/client/e2ee";
import { useModals } from "@revolt/modal";
import { Button } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

/**
 * Above the message box of a direct message or group (0023): whether what
 * is written here is end-to-end encrypted, and the way to unlock
 */
export function EncryptionBar(props: { channel: Channel }) {
  const client = useClient();
  const { openModal } = useModals();
  const e2ee = () => e2eeOf(client());
  const isPrivate = () =>
    props.channel.type === "DirectMessage" || props.channel.type === "Group";
  const encrypted = () => encryptedChats.has(props.channel.id);
  // locked: ask whether this chat is (or would be) encrypted; unlocked:
  // join its group if this device is not in it yet
  createEffect(() => {
    const status = e2ee().status();
    if (isPrivate() && (status === "locked" || status === "unlocked"))
      e2ee().checkChat(props.channel);
  });

  return (
    <Switch>
      <Match when={!isPrivate() || e2ee().status() === "unavailable"}>
        {null}
      </Match>
      <Match when={e2ee().status() === "unlocked" && encrypted()}>
        <Bar data-e2ee-bar="on">
          <Icon name="lock-simple" size={14} />
          <span>
            <Trans>Messages here are end-to-end encrypted.</Trans>
          </span>
        </Bar>
      </Match>
      <Match
        when={
          encrypted() &&
          (e2ee().status() === "locked" || e2ee().status() === "unlocking")
        }
      >
        <Bar data-e2ee-bar="locked">
          <Icon name="lock-simple" size={14} />
          <span>
            <Trans>
              This chat is end-to-end encrypted. Unlock encryption on this
              device to read and write here.
            </Trans>
          </span>
          <Button
            size="sm"
            variant="tonal"
            isDisabled={e2ee().status() === "unlocking"}
            onPress={() => openModal({ type: "e2ee_unlock", e2ee: e2ee() })}
          >
            <Trans>Unlock</Trans>
          </Button>
        </Bar>
      </Match>
      <Match when={encrypted() && e2ee().status() === "elsewhere"}>
        <Bar data-e2ee-bar="elsewhere">
          <Icon name="lock-simple" size={14} />
          <span>
            <Trans>
              Encryption is unlocked in another tab. Use that tab for encrypted
              chats.
            </Trans>
          </span>
        </Bar>
      </Match>
    </Switch>
  );
}

const Bar = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "var(--gap-md)",
    margin: "0 16px 8px",
    padding: "6px 12px",
    borderRadius: "var(--borderRadius-md)",
    fontSize: "13px",
    color: "var(--md-sys-color-on-surface-variant)",
    background: "var(--md-sys-color-surface-container)",
    // the text, not the lock (Icon is a span too): the lock stays its own size
    "& > span:not(.z-icon)": { flexGrow: 1 },
    // the lock in the colour of the text, not tinted
    "& > .z-icon": { flexShrink: 0, "--z-icon-color": "currentColor" },
    // a notice alone: the lock and its text as one centred group (in RTL the
    // lock comes first, on the right, as the row follows the direction)
    "&[data-e2ee-bar=on], &[data-e2ee-bar=elsewhere]": {
      justifyContent: "center",
      gap: "6px",
      "& > span:not(.z-icon)": { flexGrow: 0 },
    },
  },
});
