import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClientLifecycle } from "@revolt/client";
import { useState } from "@revolt/state";
import { MAX_ACCOUNTS } from "@revolt/state/stores/Auth";
import { Avatar, Dialog, DialogProps, IconButton } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { Modals } from "../types";

/**
 * The accounts signed in on this device (as Discord): open another one,
 * add one, or log out of one. Only the open account gets notifications.
 */
export function SwitchAccountsModal(
  props: DialogProps & Modals & { type: "switch_accounts" },
) {
  const { t } = useLingui();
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
    >
      {/* a box per account with space between them, the one in use with
          a filled mark, and adding one as the last, dashed box (owner,
          2026-12-06) */}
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
                    {/* a filled mark, clear at a glance (the outlined
                        circle was too faint: owner, 2026-12-06) */}
                    <Current aria-hidden="true">
                      <Icon name="check" size={14} />
                    </Current>
                  </Show>
                </Pick>
                <LogOut>
                  <IconButton
                    variant="toolbar"
                    size="xs"
                    aria-label={t`Log out`}
                    use:floating={{
                      tooltip: { placement: "top", content: t`Log out` },
                    }}
                    isDisabled={!!busy()}
                    data-testid="account-logout"
                    onPress={() => void logOut(account.session.userId)}
                  >
                    <Icon name="sign-out" size={18} />
                  </IconButton>
                </LogOut>
              </Row>
            );
          }}
        </For>
        <Show when={state.auth.canAddAccount()}>
          <Add
            type="button"
            disabled={!!busy()}
            data-testid="account-add"
            onClick={() => {
              setBusy("add");
              void controller.addAccount();
            }}
          >
            <span>
              <Icon name="plus" size={18} />
            </span>
            <Trans>Add an account</Trans>
          </Add>
        </Show>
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
    gap: "8px",
  },
});

const Row = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    paddingInlineEnd: "8px",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    "&[data-active=true]": {
      borderColor:
        "color-mix(in srgb, var(--z-accent) 45%, var(--z-border-subtle))",
    },
  },
});

/** the account in use: a filled accent circle with a white check */
const Current = styled("span", {
  base: {
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    width: "22px",
    height: "22px",
    borderRadius: "50%",
    background: "var(--z-accent)",
    "--z-icon-color": "var(--z-on-accent, #fff)",
  },
});

/** log out turns red on hover, colour only */
const LogOut = styled("span", {
  base: {
    display: "contents",
    "& button:hover": {
      "--z-icon-color": "var(--z-icon-danger) !important",
      "--colour": "var(--z-danger) !important",
    },
  },
});

/** the last row: a + in the avatar's place, the words in the name's */
const Add = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minHeight: "54px",
    padding: "8px 10px",
    border:
      "1px dashed color-mix(in srgb, var(--z-fg-primary) 16%, transparent)",
    borderRadius: "var(--z-box-radius)",
    background: "transparent",
    color: "var(--z-fg-secondary)",
    fontSize: "15px",
    fontWeight: 600,
    textAlign: "start",
    cursor: "pointer",
    "& > span": {
      display: "grid",
      placeItems: "center",
      width: "36px",
      height: "36px",
      borderRadius: "50%",
      background: "color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
      "--z-icon-color": "currentColor",
    },
    "&:hover": {
      color: "var(--z-fg-primary)",
      background: "color-mix(in srgb, var(--z-fg-primary) 5%, transparent)",
    },
    "&:disabled": { cursor: "progress", opacity: 0.6 },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "-2px",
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
    borderRadius: "var(--z-box-radius)",
    background: "transparent",
    color: "var(--z-fg-primary)",
    textAlign: "start",
    cursor: "pointer",
    "--z-icon-color": "var(--z-accent)",
    "&:not([aria-current]):hover": {
      background: "color-mix(in srgb, var(--z-fg-primary) 4%, transparent)",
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
