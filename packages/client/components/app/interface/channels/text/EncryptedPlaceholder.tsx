import { Match, Switch } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import type { Message } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { e2eeOf } from "@revolt/client/e2ee";
import { Icon } from "@revolt/ui/icons/Icon";

/**
 * In place of an encrypted message's text while this device cannot show it
 * (0023): being decrypted, locked, or not readable here
 */
export function EncryptedPlaceholder(props: { message: Message }) {
  const client = useClient();
  const status = () => e2eeOf(client()).status();
  return (
    <Line data-e2ee={props.message.e2eeState}>
      <LockBox>
        <Icon name="lock-simple" size={14} />
      </LockBox>
      <Switch
        fallback={
          <Trans>Encrypted message. Unlock encryption to read it.</Trans>
        }
      >
        <Match
          when={status() === "unlocked" && props.message.e2eeState === "failed"}
        >
          <Trans>This device cannot read this message.</Trans>
        </Match>
        {/* still finding out (a reload opens by itself): not "locked" yet */}
        <Match
          when={
            status() === "unlocked" ||
            status() === "unlocking" ||
            status() === "loading"
          }
        >
          <Trans>Decrypting…</Trans>
        </Match>
      </Switch>
    </Line>
  );
}

/** The lock, as tall as one line of the text and centred in it */
const LockBox = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    flexShrink: 0,
    height: "1lh",
  },
});

const Line = styled("span", {
  base: {
    display: "inline-flex",
    // the lock stays beside the first line when the words wrap
    alignItems: "flex-start",
    gap: "var(--gap-sm)",
    color: "var(--md-sys-color-outline)",
    fontStyle: "italic",
  },
});
