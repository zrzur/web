import { Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { copyText } from "@revolt/common/lib/copyText";
import { Dialog, DialogProps, useSnackbar } from "@revolt/ui";

import { useModals } from "..";
import { Modals } from "../types";

/**
 * Reset a bot's token. The owner signs in again first (password or code);
 * the new token is shown once here, since Zrzur only keeps a hash of it.
 * It stays hidden (dots) until asked for, so it is not on screen by chance.
 */
export function ResetBotTokenModal(
  props: DialogProps & Modals & { type: "reset_bot_token" },
) {
  const client = useClient();
  const snackbar = useSnackbar();
  const { t } = useLingui();
  const { showError, mfaFlow } = useModals();
  const [token, setToken] = createSignal<string>();
  const [busy, setBusy] = createSignal(false);
  const [visible, setVisible] = createSignal(false);
  const [copyFailed, setCopyFailed] = createSignal(false);

  async function reset() {
    setBusy(true);
    try {
      const ticket = await mfaFlow(await client().account.mfa());
      // closing or cancelling the confirmation leaves the token as it is
      if (!ticket) return;
      ticket._consume();
      const bot = await client().api.post(
        `/bots/${props.bot.id}/token/reset`,
        undefined,
        { headers: { "X-MFA-Ticket": ticket.token } },
      );
      setToken(bot.token);
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  }

  // the dialog stays open either way: closing it would lose the token
  async function copy() {
    if (await copyText(token()!)) {
      setCopyFailed(false);
      snackbar.show({
        message: t`Token copied to clipboard`,
        placement: "bottom",
        closeable: true,
      });
    } else {
      setCopyFailed(true);
    }
  }

  return (
    <Dialog
      tone={token() ? undefined : "danger"}
      iconName="key"
      size="sm"
      show={props.show}
      onClose={props.onClose}
      title={
        token() ? (
          <Trans>Your new token</Trans>
        ) : (
          <Trans>Reset {props.bot.user!.username}'s token?</Trans>
        )
      }
      actions={
        token()
          ? [
              { text: <Trans>Done</Trans>, variant: "secondary" },
              {
                text: <Trans>Copy token</Trans>,
                variant: "primary",
                onClick: () => {
                  void copy();
                  return false;
                },
              },
            ]
          : [
              { text: <Trans>Cancel</Trans> },
              {
                text: <Trans>Reset</Trans>,
                variant: "destructive",
                isLoading: busy(),
                onClick: () => {
                  void reset();
                  return false;
                },
              },
            ]
      }
    >
      <Show
        when={token()}
        fallback={
          <Trans>
            This will invalidate the current token and stop any existing
            instances of the bot from running.
          </Trans>
        }
      >
        <p style={{ margin: "0 0 12px" }}>
          <Trans>
            Copy it now and keep it secret. Zrzur can't show it again.
          </Trans>
        </p>
        <TokenRow>
          <code
            dir="ltr"
            data-token
            data-visible={visible()}
            aria-label={visible() ? undefined : t`Hidden token`}
          >
            {visible() ? token() : "•".repeat(32)}
          </code>
          <button
            type="button"
            aria-pressed={visible()}
            onClick={() => setVisible((shown) => !shown)}
          >
            <Show when={visible()} fallback={<Trans>Show</Trans>}>
              <Trans>Hide</Trans>
            </Show>
          </button>
        </TokenRow>
        <Show when={copyFailed()}>
          <CopyError role="alert">
            <Trans>
              The token couldn't be copied. Show it and copy it by hand, or try
              again.
            </Trans>
          </CopyError>
        </Show>
      </Show>
    </Dialog>
  );
}

/** the token (or its dots) with its Show / Hide switch beside it */
const TokenRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "8px",
    "& code": {
      flex: 1,
      minWidth: 0,
      display: "block",
      wordBreak: "break-all",
      padding: "8px 12px",
      borderRadius: "8px",
      background: "var(--z-bg-input)",
      userSelect: "none",
    },
    "& code[data-visible=true]": { userSelect: "all" },
    "& button": {
      all: "unset",
      position: "relative",
      flexShrink: 0,
      cursor: "pointer",
      padding: "8px 12px",
      borderRadius: "8px",
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--z-fg-primary)",
      background: "var(--z-bg-input)",
    },
    "& button:hover": { filter: "brightness(1.1)" },
    "& button:focus-visible": {
      outline: "2px solid var(--z-accent)",
      outlineOffset: "2px",
    },
  },
});

const CopyError = styled("p", {
  base: {
    margin: "12px 0 0",
    fontSize: "13px",
    color: "var(--z-danger, #F27488)",
  },
});
