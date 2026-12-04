import {
  Match,
  Show,
  Switch,
  createMemo,
  createResource,
  createSignal,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import { useClient, useClientLifecycle } from "@revolt/client";
import {
  createMfaResource,
  createOwnProfileResource,
} from "@revolt/client/resources";
import { useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import {
  Button,
  Column,
  Row,
  SettingsRow,
  SettingsSection,
  SettingsStatus,
  useSnackbar,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { useSettingsNavigation } from "../Settings";

import { AgeSettings, ChangeRequests, UserSummary } from "./account/index";
import { type RawApi, fetchDataExport } from "./myData/api";
import { StreamerModeSection } from "./StreamerMode";

/**
 * Account Page
 */
export function MyAccount() {
  const client = useClient();
  const profile = createOwnProfileResource();
  const { navigate } = useSettingsNavigation();

  return (
    <Column gap="xl">
      <UserSummary
        user={client().user!}
        bannerUrl={profile.data?.animatedBannerURL}
        onEdit={() => navigate("profile")}
        showBadges
      />
      <ChangeRequests />
      <EditAccount />
      <OtherAccounts />
      <StreamerModeSection />
      <Security />
      <ManageAccount />
    </Column>
  );
}

/**
 * The other accounts signed in on this device, and switching to them
 */
function OtherAccounts() {
  const state = useState();
  const { openModal } = useModals();
  const others = () => state.auth.getAccounts().length - 1;

  return (
    <SettingsSection title={<Trans>Accounts on this device</Trans>}>
      <SettingsRow
        icon={<Icon name="users" size={20} />}
        title={<Trans>Switch accounts</Trans>}
        description={
          others() > 0 ? (
            <Trans>
              {others()} more signed in. Only the open one gets notifications.
            </Trans>
          ) : (
            <Trans>Add another account and move between them.</Trans>
          )
        }
        onClick={() => openModal({ type: "switch_accounts" })}
        navigational
        data-testid="open-switch-accounts"
      />
    </SettingsSection>
  );
}

/**
 * Account information: username, email, password
 */
function EditAccount() {
  const client = useClient();
  const state = useState();
  const { t } = useLingui();
  const { openModal } = useModals();
  const [email, setEmail] = createSignal<string>();

  const editUsername = () =>
    openModal({ type: "edit_username", client: client() });
  const editEmail = () => openModal({ type: "edit_email", client: client() });
  const editPassword = () =>
    openModal({ type: "edit_password", client: client() });

  return (
    <SettingsSection title={<Trans>Account information</Trans>}>
      <SettingsRow
        icon={<Icon name="at" size={20} />}
        title={<Trans>Username</Trans>}
        description={client().user?.username}
        control={() => (
          <Button size="sm" variant="tonal" onPress={editUsername}>
            <Trans>Edit</Trans>
          </Button>
        )}
      />
      <SettingsRow
        icon={<Icon name="envelope" size={20} />}
        title={<Trans>Email</Trans>}
        description={
          // masked until the user explicitly asks to reveal it, and always
          // in streamer mode
          (!state.settings.streamerMode && email()) || "•••••••••••@•••••••••••"
        }
        control={() => (
          <Row gap="sm">
            <Show when={!email() && !state.settings.streamerMode}>
              <Button
                size="sm"
                variant="text"
                aria-label={t`Reveal email address`}
                onPress={() => client().account.fetchEmail().then(setEmail)}
              >
                <Icon name="eye" size={16} />
                <Trans>Reveal</Trans>
              </Button>
            </Show>
            <Button size="sm" variant="tonal" onPress={editEmail}>
              <Trans>Change</Trans>
            </Button>
          </Row>
        )}
      />
      <SettingsRow
        icon={<Icon name="password" size={20} />}
        title={<Trans>Password</Trans>}
        control={() => (
          <Button size="sm" variant="tonal" onPress={editPassword}>
            <Trans>Change</Trans>
          </Button>
        )}
      />
      <AgeSettings />
    </SettingsSection>
  );
}

/**
 * Security: authenticator app, recovery codes, sessions
 */
function Security() {
  const client = useClient();
  const mfa = createMfaResource();
  const snackbar = useSnackbar();
  const { t } = useLingui();
  const { openModal, mfaFlow, mfaEnableTOTP, showError } = useModals();

  // Recovery codes are stored only as hashes: they are shown once, when
  // they are made, and can't be fetched again
  async function generateRecoveryCodes() {
    const ticket = await mfaFlow(mfa.data!);
    if (!ticket) return;

    ticket
      .generateRecoveryCodes()
      .then((codes) =>
        openModal({
          type: "mfa_recovery",
          mfa: mfa.data!,
          codes,
        }),
      )
      .catch(showError);
  }

  async function setupAuthenticatorApp() {
    const ticket = await mfaFlow(mfa.data!);
    if (!ticket) {
      snackbar.show({ message: t`Two-factor setup cancelled.` });
      return;
    }
    const secret = await ticket!.generateAuthenticatorSecret();

    try {
      const enabled = await mfaEnableTOTP(
        secret,
        client().user!.username,
        (code) => mfa.data!.enableAuthenticator(code),
      );

      if (!enabled) {
        snackbar.show({ message: t`Two-factor setup cancelled.` });
      }
    } catch (err) {
      if (err === "MFACancelled") {
        snackbar.show({ message: t`Two-factor setup cancelled.` });
        return;
      }

      showError(err);
    }
  }

  function disableAuthenticatorApp() {
    mfaFlow(mfa.data!).then((ticket) =>
      ticket?.disableAuthenticator().catch(showError),
    );
  }

  const status = (enabled?: boolean) => (
    <Switch
      fallback={
        <SettingsStatus>
          <Trans>Not set up</Trans>
        </SettingsStatus>
      }
    >
      <Match when={mfa.isLoading}>
        <SettingsStatus>
          <Trans>Checking…</Trans>
        </SettingsStatus>
      </Match>
      <Match when={enabled}>
        <SettingsStatus tone="success">
          <Trans>Enabled</Trans>
        </SettingsStatus>
      </Match>
    </Switch>
  );

  return (
    <SettingsSection title={<Trans>Security</Trans>}>
      <SettingsRow
        icon={<Icon name="device-mobile" size={20} />}
        title={
          <Row gap="sm" align>
            <Trans>Authenticator app</Trans>
            {status(mfa.data?.authenticatorEnabled)}
          </Row>
        }
        control={() => (
          <Show
            when={!mfa.isLoading && mfa.data?.authenticatorEnabled}
            fallback={
              <Button
                size="sm"
                isDisabled={mfa.isLoading}
                onPress={setupAuthenticatorApp}
              >
                <Trans>Set up</Trans>
              </Button>
            }
          >
            <Button
              size="sm"
              variant="outlined"
              onPress={disableAuthenticatorApp}
            >
              <Trans>Remove</Trans>
            </Button>
          </Show>
        )}
      />
      <SettingsRow
        icon={<Icon name="key" size={20} />}
        title={
          <Row gap="sm" align>
            <Trans>Recovery codes</Trans>
            {status(mfa.data?.recoveryEnabled)}
          </Row>
        }
        description={
          <Trans>
            One-time backup codes for when you can't use your authenticator.
          </Trans>
        }
        control={() => (
          <Show
            when={!mfa.isLoading && mfa.data?.recoveryEnabled}
            fallback={
              <Button
                size="sm"
                variant="tonal"
                isDisabled={mfa.isLoading}
                onPress={generateRecoveryCodes}
              >
                <Trans>Generate</Trans>
              </Button>
            }
          >
            <Button
              size="sm"
              variant="tonal"
              onPress={generateRecoveryCodes}
              use:floating={{
                tooltip: {
                  placement: "top",
                  content: t`Replaces your current codes`,
                },
              }}
            >
              <Trans>Generate</Trans>
            </Button>
          </Show>
        )}
      />
    </SettingsSection>
  );
}

/**
 * Account management (danger zone)
 */
function ManageAccount() {
  const client = useClient();
  const mfa = createMfaResource();
  const { mfaFlow, showError } = useModals();
  const { logout } = useClientLifecycle();

  // the number of days and the contact address come from the server, so
  // each exists once
  const [deletionInfo] = createResource(async () => {
    try {
      const info = await fetchDataExport(client().api as unknown as RawApi);
      return {
        days: info.deletion_grace_days,
        contact: info.contact_email,
      };
    } catch {
      return undefined;
    }
  });
  const graceDays = () => deletionInfo()?.days;
  const contact = () => deletionInfo()?.contact ?? "privacy@zrzur.com";

  const stillOwnServers = createMemo(
    () =>
      client().servers.filter((server) => server.owner?.self || false).length >
      0,
  );

  function disableAccount() {
    // closing or cancelling the confirmation leaves the account untouched
    mfaFlow(mfa.data!).then((ticket) =>
      ticket
        ?.disableAccount()
        .then(() => logout())
        .catch(showError),
    );
  }

  function deleteAccount() {
    mfaFlow(mfa.data!).then((ticket) =>
      ticket
        ?.deleteAccount()
        .then(() => logout())
        .catch(showError),
    );
  }

  return (
    <SettingsSection title={<Trans>Account management</Trans>}>
      <SettingsRow
        danger
        icon={<Icon name="prohibit" size={20} />}
        title={<Trans>Disable account</Trans>}
        description={
          <Trans>
            You can't sign in until support turns your account back on. Your
            data is kept.
          </Trans>
        }
        control={() => (
          <Button
            size="sm"
            variant="outlined"
            isDisabled={mfa.isLoading}
            onPress={disableAccount}
          >
            <Trans>Disable</Trans>
          </Button>
        )}
      />
      <SettingsRow
        danger
        icon={<Icon name="trash" size={20} />}
        title={<Trans>Delete account</Trans>}
        description={
          <Switch
            fallback={
              <Show
                when={graceDays()}
                fallback={
                  <Trans>
                    Your account and your data (including your messages and
                    friends list) will be erased after you confirm by email and
                    a waiting period. Some records we must keep by law, such as
                    payments, stay for the time the law requires. You can cancel
                    before then by writing to {contact()}. Download a copy of
                    your data first: after you confirm, you can no longer sign
                    in.
                  </Trans>
                }
              >
                <Trans>
                  Your account and your data (including your messages and
                  friends list) will be erased {graceDays()} days after you
                  confirm by email. Some records we must keep by law, such as
                  payments, stay for the time the law requires. You can cancel
                  before then by writing to {contact()}. Download a copy of your
                  data first: after you confirm, you can no longer sign in.
                </Trans>
              </Show>
            }
          >
            <Match when={stillOwnServers()}>
              <Trans>
                You own servers. Delete them or give them to someone else first,
                then you can delete your account.
              </Trans>
            </Match>
          </Switch>
        }
        control={() => (
          <Button
            size="sm"
            variant="_error"
            isDisabled={mfa.isLoading || stillOwnServers()}
            onPress={deleteAccount}
          >
            <Trans>Delete</Trans>
          </Button>
        )}
      />
    </SettingsSection>
  );
}
