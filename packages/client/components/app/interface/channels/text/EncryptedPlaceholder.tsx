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
      <Icon name="lock-simple" size={14} />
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
        <Match when={status() === "unlocked" || status() === "unlocking"}>
          <Trans>Decrypting…</Trans>
        </Match>
      </Switch>
    </Line>
  );
}

const Line = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "var(--gap-sm)",
    color: "var(--md-sys-color-outline)",
    fontStyle: "italic",
  },
});
