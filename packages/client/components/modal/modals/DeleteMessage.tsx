import { Trans } from "@lingui/solid/macro";
import { useMutation } from "@tanstack/solid-query";

import { Dialog, DialogProps } from "@revolt/ui";

import { Message } from "@revolt/app";
import { styled } from "styled-system/jsx";
import { useModals } from "..";
import { Modals } from "../types";

/**
 * Modal to delete a message
 */
export function DeleteMessageModal(
  props: DialogProps & Modals & { type: "delete_message" },
) {
  const { showError } = useModals();

  const deleteMessage = useMutation(() => ({
    mutationFn: () => props.message.delete(),
    onError: showError,
  }));

  return (
    <Dialog
      tone="danger"
      show={props.show}
      onClose={props.onClose}
      title={<Trans>Delete message</Trans>}
      size="md"
      actions={[
        { text: <Trans>Cancel</Trans>, variant: "text" },
        {
          icon: "trash",
          text: <Trans>Delete</Trans>,
          variant: "destructive",
          onClick: () => deleteMessage.mutateAsync(),
        },
      ]}
      isDisabled={deleteMessage.isPending}
    >
      <Trans>Are you sure you want to delete this?</Trans>
      <MessagePreview>
        <Fade>
          <Message isLink="hide" message={props.message} />
        </Fade>
      </MessagePreview>
    </Dialog>
  );
}

/**
 * The message in a box of its own, as boxes sit on a settings page (owner,
 * 2026-12-06: the delete window wants the settings' two tones)
 */
const MessagePreview = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    marginTop: "12px",
    paddingBlock: "6px",
    paddingInlineEnd: "12px",
    gap: "var(--message-group-spacing)",
    // the one box of the app, as in the invite window
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    pointerEvents: "none",
  },
});

/** a long message fades out at the bottom instead of a hard cut */
const Fade = styled("div", {
  base: {
    maxHeight: "220px",
    overflow: "hidden",
    maskImage: "linear-gradient(180deg, #000 calc(100% - 40px), transparent)",
  },
});
