import { Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { TranslatedError, useLinkedServiceError } from "@revolt/i18n/errors";
import {
  Button,
  Checkbox,
  SettingsRow,
  SettingsSection,
  TextField,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import {
  Actions,
  Body,
  Consent,
  ConsentLabel,
  ConsentTitle,
  ErrorLine,
  MayReveal,
  Note,
  PolicyLink,
  ServiceLinked,
  UsTransfer,
} from "./ServiceCards";
import {
  type BlueskyChallenge,
  type ServiceAccount,
  type ServiceConnection,
  blueskyApi,
} from "./serviceConnectionsApi";

const PRIVACY_URL = "https://zrzur.com/legal/privacy#linked-accounts";

/**
 * Bluesky (P7-15). A handle is a domain name, so there is no sign-in page:
 * the person puts a code where only the handle's owner can (a DNS record, a
 * file on the domain, or their Bluesky profile text), then we check it.
 */
export function BlueskyCard(props: {
  connection?: ServiceConnection;
  onChange: (account?: ServiceAccount) => void;
}) {
  return (
    <Show
      when={props.connection?.account}
      fallback={
        <BlueskyConnect
          available={props.connection?.available ?? false}
          onLinked={props.onChange}
        />
      }
    >
      {(account) => (
        <ServiceLinked account={account()} onChange={props.onChange} />
      )}
    </Show>
  );
}

function BlueskyConnect(props: {
  available: boolean;
  onLinked: (account: ServiceAccount) => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const [asking, setAsking] = createSignal(false);
  const [agreed, setAgreed] = createSignal(false);
  const [handle, setHandle] = createSignal("");
  const [challenge, setChallenge] = createSignal<BlueskyChallenge>();
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<unknown>();
  const [copied, setCopied] = createSignal(false);
  const linkedServiceError = useLinkedServiceError();

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (err) {
      setError(linkedServiceError(err, "Bluesky"));
    } finally {
      setBusy(false);
    }
  }

  const getCode = () =>
    run(async () => {
      setChallenge(await blueskyApi.start(client(), handle()));
    });

  const check = () =>
    run(async () => {
      props.onLinked(await blueskyApi.finish(client(), challenge()!.handle));
    });

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function reset() {
    setAsking(false);
    setAgreed(false);
    setChallenge(undefined);
    setError(undefined);
  }

  return (
    <SettingsSection title="Bluesky">
      <SettingsRow
        icon={<Icon name="at" size={20} />}
        title={t`Not linked`}
        description={
          <Show
            when={props.available}
            fallback={<Trans>Bluesky can't be linked on this server yet.</Trans>}
          >
            <Trans>Your Bluesky handle.</Trans>
          </Show>
        }
        control={() => (
          <Show when={props.available && !asking()}>
            <Button size="sm" onPress={() => setAsking(true)}>
              {t`Connect Bluesky`}
            </Button>
          </Show>
        )}
      />
      <Show when={asking()}>
        <Body>
          <Consent role="group" aria-labelledby="bluesky-consent-title">
            <ConsentTitle id="bluesky-consent-title">
              {t`Connect Bluesky`}
            </ConsentTitle>
            <p>
              <Trans>
                You prove the handle is yours by putting a code where only you
                can. Bluesky never asks you to sign in for this.
              </Trans>
            </p>
            <p>
              <strong>
                <Trans>We will copy:</Trans>
              </strong>{" "}
              <Trans>
                your handle, its account id, your display name and picture, and
                keep them in the EU.
              </Trans>
            </p>
            <p>
              <strong>
                <Trans>Who sees it:</Trans>
              </strong>{" "}
              <Trans>
                nobody until you switch it on. Then anyone who can open your
                Zrzur profile. If you are under 18, or we do not know your age,
                only your friends.
              </Trans>
            </p>
            <p>
              <strong>
                <Trans>Keep in mind:</Trans>
              </strong>{" "}
              <UsTransfer name="Bluesky" /> <MayReveal />{" "}
              <PolicyLink href={PRIVACY_URL} target="_blank" rel="noopener">
                <Trans>Privacy Policy: linked accounts</Trans>
              </PolicyLink>
            </p>
            <Checkbox
              checked={agreed()}
              onChange={(event) => setAgreed(event.currentTarget.checked)}
            >
              <ConsentLabel name="Bluesky" />
            </Checkbox>

            <Show
              when={challenge()}
              fallback={
                <TextField
                  aria-label={t`Bluesky handle`}
                  placeholder="name.bsky.social"
                  dir="ltr"
                  autocomplete="off"
                  spellcheck={false}
                  value={handle()}
                  disabled={!agreed() || busy()}
                  onInput={(event) => setHandle(event.currentTarget.value)}
                />
              }
            >
              {(proof) => (
                <>
                  <Note>
                    <Trans>
                      Put this code in one of these places, then press Check:
                    </Trans>
                  </Note>
                  <Code>
                    <bdi dir="ltr">{proof().code}</bdi>
                    <Button
                      variant="outlined"
                      size="sm"
                      onPress={() => copy(proof().code)}
                    >
                      {copied() ? t`Copied` : t`Copy`}
                    </Button>
                  </Code>
                  <Places>
                    <li>
                      <Trans>A DNS TXT record named</Trans>{" "}
                      <bdi dir="ltr">{proof().dns_name}</bdi>
                    </li>
                    <li>
                      <Trans>A text file at</Trans>{" "}
                      <bdi dir="ltr">{proof().file_url}</bdi>
                    </li>
                    <li>
                      <Trans>Anywhere in your Bluesky profile description</Trans>
                    </li>
                  </Places>
                  <Note>
                    <Trans>
                      You can remove the code again once the link is made.
                    </Trans>
                  </Note>
                </>
              )}
            </Show>

            <Show when={error()}>
              <ErrorLine role="alert">
                <Trans>
                  We could not find the code for this handle yet. Changes to
                  DNS can take a few minutes.
                </Trans>{" "}
                <TranslatedError error={error()} />
              </ErrorLine>
            </Show>
            <Actions>
              <Button variant="outlined" isDisabled={busy()} onPress={reset}>
                <Trans>Not now</Trans>
              </Button>
              <Show
                when={challenge()}
                fallback={
                  <Button
                    isDisabled={!agreed() || busy() || !handle().trim()}
                    onPress={getCode}
                  >
                    <Trans>Get code</Trans>
                  </Button>
                }
              >
                <Button isDisabled={busy()} onPress={check}>
                  <Trans>Check</Trans>
                </Button>
              </Show>
            </Actions>
          </Consent>
        </Body>
      </Show>
    </SettingsSection>
  );
}

const Code = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "8px 12px",
    borderRadius: "4px",
    border: "1px solid var(--z-border-subtle)",
    fontFamily: "var(--fonts-monospace)",
    fontSize: "13px",
    overflowWrap: "anywhere",
    "& bdi": { flex: 1 },
  },
});

const Places = styled("ul", {
  base: {
    margin: 0,
    paddingInlineStart: "20px",
    fontSize: "14px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
    "& bdi": { fontFamily: "var(--fonts-monospace)", overflowWrap: "anywhere" },
  },
});
