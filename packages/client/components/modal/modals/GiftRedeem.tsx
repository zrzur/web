import { Trans } from "@lingui/solid/macro";

import { Dialog, DialogProps } from "@revolt/ui";
import { GiftLink } from "@revolt/ui/components/features/messaging/elements/GiftLink";

import { Modals } from "../types";

/** A gift link opened from its address (/gift/<code>): the gift card */
export function GiftRedeemModal(
  props: DialogProps & Modals & { type: "gift_redeem" },
) {
  return (
    <Dialog
      show={props.show}
      onClose={props.onClose}
      size="sm"
      title={<Trans>Gift</Trans>}
      actions={[{ text: <Trans>Close</Trans> }]}
    >
      <GiftLink code={props.code} />
    </Dialog>
  );
}
