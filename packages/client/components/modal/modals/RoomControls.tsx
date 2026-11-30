import { Show } from "solid-js";

import { Trans } from "@lingui/solid/macro";

import { useClient } from "@revolt/client";
import { Dialog, DialogProps } from "@revolt/ui";
import RoomControlsPanel from "@revolt/ui/components/features/voice/rooms/RoomControlsPanel";
import { roomRole } from "@revolt/ui/components/features/voice/rooms/roomAccess";

import { Modals } from "../types";

/**
 * The controls of a temporary room as a dialog: where the call has no room
 * for the panel above it (phones, a call on the whole screen). Only for the
 * room's owner or a moderator; it closes when the room is handed over.
 */
export function RoomControlsModal(
  props: DialogProps & Modals & { type: "room_controls" },
) {
  const client = useClient();
  const moderating = () =>
    roomRole(props.channel, client().user?.id) === "moderator";

  return (
    <Dialog
      size="sm"
      iconName="speaker-high"
      show={props.show}
      onClose={props.onClose}
      title={
        <Show when={moderating()} fallback={<Trans>Your room</Trans>}>
          <Trans>Moderate room</Trans>
        </Show>
      }
      description={
        <Show
          when={moderating()}
          fallback={
            <Trans>
              This room is yours while you are in it. It is removed when
              everyone has left.
            </Trans>
          }
        >
          <Trans>
            You can change this room because you moderate the server.
          </Trans>
        </Show>
      }
      actions={[{ text: <Trans>Done</Trans>, variant: "text" }]}
    >
      <RoomControlsPanel
        channel={props.channel}
        bare
        onClose={() => props.onClose?.()}
      />
    </Dialog>
  );
}
