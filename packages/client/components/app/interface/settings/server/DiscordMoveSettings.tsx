import { For, Match, Show, Switch, createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useTime } from "@revolt/i18n";
import { TranslatedError } from "@revolt/i18n/errors";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import {
  Button,
  CircularProgress,
  SettingsRow,
  SettingsSection,
  SettingsStatus,
  Toggle,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { moveAvailability } from "../../../../../src/interface/discordMove/availability";
import {
  type DiscordRolesSettings,
  discordMoveApi,
} from "../../../../../src/interface/discordMove/discordMove";
import { apiError } from "../../../../modal/lib/serverImport";

/**
 * Server settings › Discord (owner only): where the server came from, and
 * the roles members get back when they link Discord. A server that was not
 * moved offers the move instead.
 */
export function DiscordMoveSettings(props: { server: Server }) {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const modals = useModals();
  const [settings, setSettings] = createSignal<DiscordRolesSettings>();
  const [notMoved, setNotMoved] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<unknown>();

  onMount(async () => {
    try {
      setSettings(await discordMoveApi.roles(client(), props.server.id));
    } catch (failure) {
      if (apiError(failure).type === "NotFound") setNotMoved(true);
      else setError(failure);
    }
  });

  const dayjs = useTime();

  async function save(change: {
    carry_over?: boolean;
    carry_days?: number;
    roles?: Record<string, boolean>;
  }) {
    if (busy()) return;
    setBusy(true);
    setError(undefined);
    try {
      setSettings(
        await discordMoveApi.editRoles(client(), props.server.id, change),
      );
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  }

  const carryOn = () =>
    !!settings()?.carry_over && moveAvailability(client()).carryOver;

  return (
    <Stack>
      <Switch
        fallback={
          <Loading>
            <CircularProgress />
          </Loading>
        }
      >
        <Match when={notMoved()}>
          <SettingsSection
            title={<Trans>Move a server from Discord</Trans>}
            description={
              <Trans>
                Sign in with Discord and Zrzur builds your Discord server here
                as a new server: channels, roles, emoji and more.
              </Trans>
            }
          >
            <SettingsRow
              icon={<Icon name="sign-in" size={20} />}
              title={<Trans>Move from Discord</Trans>}
              navigational
              disabled={!moveAvailability(client()).open}
              onClick={() => {
                modals.pop();
                navigate("/discord-move");
              }}
            />
          </SettingsSection>
        </Match>
        <Match when={settings()}>
          {(current) => (
            <>
              <SettingsSection>
                <SettingsRow
                  icon={<Icon name="sign-in" size={20} />}
                  title={t`Moved from ${current().guild_name} on Discord`}
                  description={
                    current().verified_owner ? (
                      <Trans>Moved by the owner of that server.</Trans>
                    ) : (
                      <Trans>Moved by an administrator of that server.</Trans>
                    )
                  }
                  control={() =>
                    current().verified_owner ? (
                      <SettingsStatus tone="success">
                        <Trans>Owner</Trans>
                      </SettingsStatus>
                    ) : undefined
                  }
                />
              </SettingsSection>
              <SettingsSection
                title={<Trans>Member roles</Trans>}
                description={
                  <>
                    <Trans>
                      When a member links Discord in Settings › Connections,
                      they get the roles they held there. Roles with control of
                      the server are never given this way. Roles already given
                      stay.
                    </Trans>{" "}
                    <Trans>
                      Roles that can moderate (kick, ban, manage messages and
                      the like) stay off unless you switch them on.
                    </Trans>
                  </>
                }
              >
                <SettingsRow
                  icon={<Icon name="key" size={20} />}
                  title={<Trans>Give members their roles back</Trans>}
                  disabled={busy() || !moveAvailability(client()).carryOver}
                  onClick={() => save({ carry_over: !current().carry_over })}
                  control={(ids) => (
                    <Toggle
                      checked={carryOn()}
                      onChange={(value) => save({ carry_over: value })}
                      disabled={busy() || !moveAvailability(client()).carryOver}
                      aria-labelledby={ids.labelId}
                    />
                  )}
                />
                <Show when={carryOn()}>
                  {/* (v1.3) carry-over ends 30 days after the move unless
                      changed here */}
                  <SettingsRow
                    icon={<Icon name="calendar" size={20} />}
                    title={
                      current().carry_open
                        ? t`Roles are given until ${dayjs(current().carry_until).format("LL")}.`
                        : t`Carry-over has ended: members no longer get roles.`
                    }
                    control={() => (
                      <Buttons>
                        <Button
                          size="sm"
                          variant="outlined"
                          isDisabled={busy()}
                          onPress={() => save({ carry_days: 30 })}
                        >
                          <Trans>Keep open 30 days from today</Trans>
                        </Button>
                        <Show when={current().carry_open}>
                          <Button
                            size="sm"
                            variant="outlined"
                            isDisabled={busy()}
                            onPress={() => save({ carry_days: 0 })}
                          >
                            <Trans>End now</Trans>
                          </Button>
                        </Show>
                      </Buttons>
                    )}
                  />
                  <For each={current().roles}>
                    {(role) => (
                      <SettingsRow
                        icon={
                          <Dot
                            style={{
                              background:
                                props.server.roles.get(role.role)?.colour ??
                                "var(--z-fg-muted)",
                            }}
                          />
                        }
                        title={<Bidi>{role.name}</Bidi>}
                        disabled={busy() || role.held_back}
                        onClick={() =>
                          save({ roles: { [role.role]: !role.carry } })
                        }
                        secondary={
                          role.held_back ? (
                            <SettingsStatus tone="warning">
                              <Trans>Never given</Trans>
                            </SettingsStatus>
                          ) : role.moderation ? (
                            <SettingsStatus tone="neutral">
                              <Trans>Moderation</Trans>
                            </SettingsStatus>
                          ) : undefined
                        }
                        control={(ids) => (
                          <Toggle
                            checked={role.carry && !role.held_back}
                            onChange={(value) =>
                              save({ roles: { [role.role]: value } })
                            }
                            disabled={busy() || role.held_back}
                            aria-labelledby={ids.labelId}
                          />
                        )}
                      />
                    )}
                  </For>
                </Show>
              </SettingsSection>
            </>
          )}
        </Match>
      </Switch>
      <Show when={error()}>
        <Failure role="alert">
          <TranslatedError error={error()} />
          <div>
            <Button
              variant="outlined"
              size="sm"
              onPress={() => setError(undefined)}
            >
              <Trans>OK</Trans>
            </Button>
          </div>
        </Failure>
      </Show>
    </Stack>
  );
}

const Stack = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "24px" },
});
const Loading = styled("div", {
  base: { height: "120px", display: "grid", placeItems: "center" },
});
const Dot = styled("span", {
  base: {
    display: "block",
    width: "12px",
    height: "12px",
    borderRadius: "50%",
  },
});
const Bidi = styled("bdi", { base: {} });
const Failure = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "12px",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    color: "var(--z-status-error)",
    fontSize: "13px",
  },
});

const Buttons = styled("div", {
  base: { display: "flex", gap: "var(--gap-sm)", flexWrap: "wrap" },
});
