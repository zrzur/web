import { For, Show, createSignal } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClientLifecycle } from "@revolt/client";
import { useState } from "@revolt/state";
import { MAX_ACCOUNTS } from "@revolt/state/stores/Auth";
import { Avatar, Button, Dialog, DialogProps } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { Modals } from "../types";

/**
 * The accounts signed in on this device (as Discord): open another one,
 * add one, or log out of one. Only the open account gets notifications.
 */
export function SwitchAccountsModal(
  props: DialogProps & Modals & { type: "switch_accounts" },
) {
  const state = useState();
  const controller = useClientLifecycle();
  // the account being opened or logged out of, while that runs
  const [busy, setBusy] = createSignal<string>();

  const accounts = () => state.auth.getAccounts();
  const active = () => state.auth.getSession()?.userId;

  async function open(userId: string) {
    if (busy() || userId === active()) return;
    setBusy(userId);
    // the page reloads into the other account
    await controller.switchAccount(userId);
  }

  async function logOut(userId: string) {
    if (busy()) return;
    setBusy(userId);
    try {
      if (userId === active()) {
        props.onClose();
        controller.logout();
      } else await controller.logoutSavedAccount(userId);
    } finally {
      setBusy(undefined);
    }
  }

  return (
    <Dialog
      size="sm"
      show={props.show}
      onClose={props.onClose}
      title={<Trans>Switch accounts</Trans>}
      description={
        <Trans>
          Accounts signed in on this device. Only the open one gets
          notifications.
        </Trans>
      }
      actions={[
        { text: <Trans>Close</Trans>, variant: "text" },
        {
          text: <Trans>Add an account</Trans>,
          variant: "primary",
          isDisabled: !state.auth.canAddAccount() || !!busy(),
          isLoading: busy() === "add",
          onClick: () => {
            setBusy("add");
            void controller.addAccount();
            return false;
          },
        },
      ]}
    >
      <List role="list" data-testid="account-list">
        <For each={accounts()}>
          {(account) => {
            const isActive = () => account.session.userId === active();
            return (
              <Row role="listitem" data-active={isActive()}>
                <Pick
                  type="button"
                  aria-current={isActive() ? "true" : undefined}
                  disabled={!!busy()}
                  onClick={() => void open(account.session.userId)}
                  data-testid="account-switch"
                >
                  <Avatar
                    size={36}
                    src={account.avatar}
                    fallback={account.name ?? account.username ?? "?"}
                  />
                  <Names>
                    <strong>
                      <bdi>{account.name ?? account.username ?? "…"}</bdi>
                    </strong>
                    <Show when={account.username}>
                      <span>
                        <bdi>{account.username}</bdi>
                      </span>
                    </Show>
                  </Names>
                  <Show when={isActive()}>
                    <Icon name="check-circle" size={20} />
                  </Show>
                </Pick>
                <Button
                  size="sm"
                  variant="text"
                  isDisabled={!!busy()}
                  data-testid="account-logout"
                  onPress={() => void logOut(account.session.userId)}
                >
                  <Trans>Log out</Trans>
                </Button>
              </Row>
            );
          }}
        </For>
      </List>
      <Show when={!state.auth.canAddAccount()}>
        <Note>
          <Trans>
            You can be signed in to up to {MAX_ACCOUNTS} accounts on one device.
          </Trans>
        </Note>
      </Show>
    </Dialog>
  );
}

const List = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
});

const Row = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    paddingInlineEnd: "6px",
    borderRadius: "var(--z-box-radius, 14px)",
    "&[data-active='true']": {
      background: "var(--z-nav-selected)",
    },
  },
});

const Pick = styled("button", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minHeight: "52px",
    padding: "8px 10px",
    border: "none",
    borderRadius: "var(--z-box-radius, 14px)",
    background: "transparent",
    color: "var(--z-fg-primary)",
    textAlign: "start",
    cursor: "pointer",
    "--z-icon-color": "var(--z-accent)",
    "&:not([aria-current]):hover": {
      background: "color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
    },
    "&[aria-current]": { cursor: "default" },
    "&:disabled": { cursor: "progress" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "-2px",
    },
  },
});

const Names = styled("span", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    "& strong, & span": {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& strong": { fontSize: "15px", fontWeight: 600 },
    "& span": { fontSize: "13px", color: "var(--z-fg-muted)" },
  },
});

const Note = styled("p", {
  base: {
    margin: "8px 2px 0",
    fontSize: "13px",
    color: "var(--z-fg-muted)",
  },
});
