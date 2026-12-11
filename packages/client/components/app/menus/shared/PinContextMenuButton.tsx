import { Show } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { Channel } from "@zrzur/sdk/solid";

import { useClient } from "@revolt/client";
import { useState } from "@revolt/state";
import { PINS_MAX } from "@revolt/state/stores/Pins";
import { useSnackbar } from "@revolt/ui";
import { push_pin as MdPushPin } from "@revolt/ui/icons/legacy";

import { ContextMenuButton } from "../ContextMenu";

/**
 * "Pin to top" / "Unpin" for a direct message, a group or a channel. Pins
 * are an account setting (stores/Pins.ts): they follow the person to every
 * device. Pinned conversations come first in the home list, pinned channels
 * first in their server's list.
 */
export function PinContextMenuButton(props: { channel: Channel }) {
  const state = useState();
  const client = useClient();
  const snackbar = useSnackbar();
  const { t } = useLingui();
  const pinned = () => state.pins.isPinned(props.channel.id);

  function toggle() {
    const done = state.pins.toggle(props.channel.id, (id) =>
      client().channels.has(id),
    );
    if (!done)
      snackbar.show({
        message: t`You can pin up to ${PINS_MAX} chats and channels. Unpin one first.`,
      });
  }

  return (
    <ContextMenuButton
      icon={MdPushPin}
      onClick={toggle}
      data-testid="pin-toggle"
    >
      <Show when={pinned()} fallback={<Trans>Pin to top</Trans>}>
        <Trans>Unpin</Trans>
      </Show>
    </ContextMenuButton>
  );
}
