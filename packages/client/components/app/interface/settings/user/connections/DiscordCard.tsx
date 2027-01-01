import { For, Show, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useTime } from "@revolt/i18n";
import { TranslatedError } from "@revolt/i18n/errors";
import { Button, Checkbox, SettingsRow, SettingsSection } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { discordMoveApi } from "../../../../../../src/interface/discordMove/discordMove";

import {
  Actions,
  Body,
  Consent,
  ConsentTitle,
  ErrorLine,
  Note,
  PolicyLink,
  SignInStuck,
  UsTransfer,
} from "./ServiceCards";
import { leaveForSignIn } from "./leaveForSignIn";
import {
  type ServiceAccount,
  type ServiceConnection,
  serviceConnectionsApi,
} from "./serviceConnectionsApi";

const PRIVACY_URL = "https://zrzur.com/legal/privacy#linked-accounts";

/**
 * Discord (proposal 0047): linked only to get your roles back in servers
 * their owner moved from Discord. Nothing shows on the profile. Zrzur reads
 * your roles there once, keeps only their ids per moved server, and keeps no
 * Discord sign-in.
 */
export function DiscordCard(props: {
  connection?: ServiceConnection;
  onChange: (account?: ServiceAccount) => void;
}) {
  const { t } = useLingui();
  const dayjs = useTime();
  const client = useClient();
  const [asking, setAsking] = createSignal(false);
  const [agreed, setAgreed] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<unknown>();
  const [stuck, setStuck] = createSignal(false);
  const account = () => props.connection?.account;
  const name = () => "Discord";

  /**
   * The servers moved from Discord servers you are in, with the roles you
   * bring there (read when you linked): `GET /users/@me/discord_roles`
   */
  const [carried] = createResource(
    () => (account() ? account()!.linked_at || 1 : undefined),
    () => discordMoveApi.carried(client()),
  );
  const moved = () => (carried.error ? [] : (carried() ?? []));
  /** A role's colour, when this server is already loaded here */
  const colour = (server: string, role: string) =>
    client().servers.get(server)?.roles.get(role)?.colour ?? undefined;

  async function go() {
    setBusy(true);
    setError(undefined);
    setStuck(false);
    try {
      const { url } = await serviceConnectionsApi.start(
        client(),
        "discord",
        window.location.origin,
      );
      leaveForSignIn(url, () => {
        setStuck(true);
        setBusy(false);
      });
    } catch (failure) {
      setError(failure);
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    setError(undefined);
    try {
      await serviceConnectionsApi.disconnect(client(), "discord");
      props.onChange(undefined);
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  const titleId = "discord-consent-title";

  return (
    <SettingsSection title={name()}>
      <SettingsRow
        icon={<Icon name="users" size={20} />}
        title={account()?.display_name ?? t`Not linked`}
        description={
          <Show
            when={props.connection?.available}
            fallback={
              <Trans>Discord can't be linked on this server yet.</Trans>
            }
          >
            <Show
              when={account()}
              fallback={
                <Trans>
                  Get your roles back in servers that moved here from Discord.
                </Trans>
              }
            >
              <Trans>
                Linked. In servers moved from Discord, you get the roles you
                held there.
              </Trans>
            </Show>
          </Show>
        }
        control={() => (
          <Show when={props.connection?.available && !account() && !asking()}>
            <Button size="sm" onPress={() => setAsking(true)}>
              {t`Connect ${name()}`}
            </Button>
          </Show>
        )}
      />
      <Show when={account()}>
        <Body>
          <Show when={carried.error}>
            <ErrorLine role="alert">
              <TranslatedError error={carried.error} />
            </ErrorLine>
          </Show>
          <Show
            when={moved().length || carried.loading}
            fallback={
              <Note>
                <Trans>
                  You are in no server moved from Discord yet. When you join
                  one, you get your roles there at once.
                </Trans>
              </Note>
            }
          >
            <Note>
              <Trans>Your roles in servers moved from Discord:</Trans>
            </Note>
            <Moved>
              <For each={moved()}>
                {(server) => (
                  <li data-discord-moved={server.server}>
                    <strong>
                      <Bidi>{server.server_name}</Bidi>
                    </strong>
                    <Show
                      when={server.roles.length}
                      fallback={
                        <span>
                          <Trans>No role from there</Trans>
                        </span>
                      }
                    >
                      <Roles>
                        <For each={server.roles}>
                          {(role) => (
                            <RoleChip data-given={role.given}>
                              <RoleDot
                                style={{
                                  background:
                                    colour(server.server, role.id) ??
                                    "var(--z-fg-muted)",
                                }}
                              />
                              <Bidi>{role.name}</Bidi>
                            </RoleChip>
                          )}
                        </For>
                      </Roles>
                    </Show>
                    <Show
                      when={server.carry_over}
                      fallback={
                        <span>
                          <Trans>This server no longer gives roles.</Trans>
                        </span>
                      }
                    >
                      <Show when={server.carry_until}>
                        <span>
                          {t`Roles are given until ${dayjs(server.carry_until).format("LL")}.`}
                        </span>
                      </Show>
                      <Show when={!server.member && server.roles.length}>
                        <span>
                          <Trans>You get these roles when you join.</Trans>
                        </span>
                      </Show>
                    </Show>
                  </li>
                )}
              </For>
            </Moved>
          </Show>
          <Note>
            <Trans>
              Read once, when you linked: link again after a server moves, to
              get your roles there too. Disconnecting takes back the roles you
              got this way.
            </Trans>
          </Note>
          <Show when={error()}>
            <ErrorLine role="alert">
              <TranslatedError error={error()} />
            </ErrorLine>
          </Show>
          <Show when={stuck()}>
            <SignInStuck name={name()} />
          </Show>
          <Actions>
            <Button
              variant="outlined"
              size="sm"
              isDisabled={busy()}
              onPress={go}
            >
              <Trans>Link again</Trans>
            </Button>
            <Button
              variant="outlined"
              size="sm"
              isDisabled={busy()}
              onPress={disconnect}
            >
              <Trans>Disconnect</Trans>
            </Button>
          </Actions>
        </Body>
      </Show>
      <Show when={asking() && !account()}>
        <Body>
          <Consent role="group" aria-labelledby={titleId}>
            <ConsentTitle id={titleId}>{t`Connect ${name()}`}</ConsentTitle>
            <p>
              <Trans>
                You will sign in on {name()}'s own page. Zrzur never sees that
                password.
              </Trans>
            </p>
            <p>
              <strong>
                <Trans>We will read:</Trans>
              </strong>{" "}
              <Trans>
                your Discord id and name, the servers you are in, and your roles
                in the ones moved to Zrzur. We keep only the ids of those roles,
                in the EU, and nothing shows on your profile. We keep no Discord
                sign-in.
              </Trans>
            </p>
            <p>
              <UsTransfer name={name()} />{" "}
              <PolicyLink href={PRIVACY_URL} target="_blank" rel="noopener">
                <Trans>Privacy Policy: linked accounts</Trans>
              </PolicyLink>
            </p>
            <Checkbox
              checked={agreed()}
              onChange={(event) => setAgreed(event.currentTarget.checked)}
            >
              <Trans>
                I agree that Zrzur reads this to give me my roles, and exchanges
                this data with Discord in the United States.
              </Trans>
            </Checkbox>
            <Show when={error()}>
              <ErrorLine role="alert">
                <Trans>{name()} could not be opened.</Trans>{" "}
                <TranslatedError error={error()} />
              </ErrorLine>
            </Show>
            <Show when={stuck()}>
              <SignInStuck name={name()} />
            </Show>
            <Actions>
              <Button
                variant="outlined"
                isDisabled={busy()}
                onPress={() => {
                  setAsking(false);
                  setAgreed(false);
                  setError(undefined);
                  setStuck(false);
                }}
              >
                <Trans>Not now</Trans>
              </Button>
              <Button isDisabled={!agreed() || busy()} onPress={go}>
                {t`Continue to ${name()}`}
              </Button>
            </Actions>
          </Consent>
        </Body>
      </Show>
    </SettingsSection>
  );
}

const Moved = styled("ul", {
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    fontSize: "14px",
    lineHeight: "20px",
    "& li": { display: "flex", flexDirection: "column", gap: "4px" },
    "& li > span": { color: "var(--z-fg-muted)", fontSize: "13px" },
  },
});
const Roles = styled("span", {
  base: { display: "flex", flexWrap: "wrap", gap: "6px" },
});
const RoleChip = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    height: "24px",
    paddingInline: "8px",
    borderRadius: "999px",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    fontSize: "13px",
    color: "var(--z-fg-primary)",
    // a role not given yet: you are not in that server, or it was held back
    "&[data-given=false]": { color: "var(--z-fg-muted)" },
  },
});
const RoleDot = styled("span", {
  base: {
    width: "8px",
    height: "8px",
    borderRadius: "50%",
    flexShrink: 0,
  },
});
const Bidi = styled("bdi", { base: {} });
