import { For, Show, createEffect, createSignal, on } from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  Button,
  Column,
  FloatingSelect,
  MenuItem,
  SettingsNote,
  SettingsRow,
  SettingsSection,
  Toggle,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { MemberPicker } from "../../../../../src/interface/events/MemberPicker";
import {
  LimitHint,
  TournamentError,
} from "../../../../../src/interface/tournaments/parts";
import {
  type ServerTournamentSettings,
  OFF,
  limitOf,
  saveSettings,
  serverPerks,
  serverTournaments,
  tournamentsAvailable,
} from "../../../../../src/interface/tournaments/serverSettings";
import { tournamentApi } from "../../../../../src/interface/tournaments/tournamentApi";
import { useSettingsNavigation } from "../Settings";
import { ConfirmDialog } from "./ConfirmDialog";
import { useSaved } from "./savedNotice";

/** Statuses a tournament is still going in (turning off cancels these) */
const GOING = new Set(["Registration", "CheckIn", "Running"]);

/** The referees a server may name when it sent no limit */
const REFEREES_FALLBACK = 20;

/**
 * Server settings → Tournaments: the switch for the whole server and the
 * defaults every new tournament starts from. Off in every new server.
 * Turning it off with tournaments still going asks first: they are
 * cancelled.
 */
export function TournamentsSettings(props: { server: Server }) {
  const { t } = useLingui();
  const client = useClient();
  const saved = useSaved();
  const { navigate } = useSettingsNavigation();

  const canManage = () => props.server.havePermission("ManageServer");
  const available = () => tournamentsAvailable(client());
  const stored = () => serverTournaments(client(), props.server.id);
  const perks = () => serverPerks(client(), props.server.id);

  const [draft, setDraft] = createSignal<ServerTournamentSettings>(OFF);
  const [dirty, setDirty] = createSignal(false);
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<unknown>();
  const [going, setGoing] = createSignal<number>();

  // take what the server has, unless the defaults are being edited
  createEffect(
    on(stored, (now) => {
      if (now && !dirty()) setDraft(now);
    }),
  );

  const on_ = () => draft().enabled;
  const set = <K extends keyof ServerTournamentSettings>(
    key: K,
    value: ServerTournamentSettings[K],
  ) => {
    setDraft((now) => ({ ...now, [key]: value }));
    setDirty(true);
  };

  async function save(next: ServerTournamentSettings) {
    if (!canManage() || pending()) return;
    setPending(true);
    setError(undefined);
    try {
      setDraft(await saveSettings(client(), props.server.id, next));
      setDirty(false);
      saved();
    } catch (err) {
      setError(err);
      throw err;
    } finally {
      setPending(false);
    }
  }

  /** On at once; off at once unless tournaments are still going */
  async function flip() {
    if (!canManage() || pending()) return;
    const next = { ...(stored() ?? OFF), ...draft(), enabled: !on_() };
    if (next.enabled) return void save(next).catch(() => undefined);
    try {
      const list = await tournamentApi(client()).list(props.server.id);
      const count = list.filter((one) => GOING.has(one.status)).length;
      if (count > 0) return void setGoing(count);
    } catch {
      // the list could not be read: still ask, the server cancels what runs
      return void setGoing(0);
    }
    void save(next).catch(() => undefined);
  }

  const textChannels = () =>
    props.server.channels.filter(
      (channel) => channel.type === "TextChannel" && !channel.voice,
    );
  const roles = () => props.server.orderedRoles.filter((role) => !role.owner);
  const referees = () => limitOf(perks(), "tournament_referees");

  return (
    <Column gap="lg">
      <Show
        when={available()}
        fallback={
          <SettingsNote>
            <Trans>
              Tournaments are switched off on this Zrzur server for everyone.
            </Trans>
          </SettingsNote>
        }
      >
        <SettingsSection>
          <SettingsRow
            icon={<Icon name="trophy" size={20} />}
            title={t`Tournaments in this server`}
            description={t`Run brackets and leagues with registration, check-in, results and a champion. A Tournaments row shows for everyone.`}
            disabled={!canManage() || pending() || stored() === undefined}
            onClick={() => void flip()}
            data-testid="tournaments-switch-row"
            control={(ids) => (
              <Toggle
                checked={on_()}
                disabled={!canManage() || pending() || stored() === undefined}
                onChange={() => void flip()}
                aria-labelledby={ids.labelId}
                aria-describedby={ids.descriptionId}
                data-testid="tournaments-switch"
              />
            )}
          />
        </SettingsSection>

        <Show when={on_()}>
          <SettingsSection
            title={<Trans>Defaults for new tournaments</Trans>}
            description={
              <Trans>
                Every new tournament starts with these; organisers can change
                them for each tournament.
              </Trans>
            }
          >
            <Fields>
              <Field>
                <span id="tournaments-announce">
                  <Trans>Announcement channel</Trans>
                </span>
                <FloatingSelect
                  aria-labelledby="tournaments-announce"
                  value={draft().announce_channel ?? ""}
                  disabled={!canManage()}
                  data-testid="tournaments-announce"
                  onChange={(event) =>
                    set("announce_channel", event.currentTarget.value || null)
                  }
                >
                  <MenuItem value="">{t`No announcements`}</MenuItem>
                  <For each={textChannels()}>
                    {(channel) => (
                      <MenuItem value={channel.id}>#{channel.name}</MenuItem>
                    )}
                  </For>
                </FloatingSelect>
                <small>
                  <Trans>
                    Registration opening, the start, results and the champion
                    are posted here.
                  </Trans>
                </small>
              </Field>
              <Field>
                <span id="tournaments-participant-role">
                  <Trans>Role for participants</Trans>
                </span>
                <FloatingSelect
                  aria-labelledby="tournaments-participant-role"
                  value={draft().participant_role ?? ""}
                  disabled={!canManage()}
                  onChange={(event) =>
                    set("participant_role", event.currentTarget.value || null)
                  }
                >
                  <MenuItem value="">{t`No role`}</MenuItem>
                  <For each={roles()}>
                    {(role) => <MenuItem value={role.id}>{role.name}</MenuItem>}
                  </For>
                </FloatingSelect>
                <small>
                  <Trans>Everyone registered gets it.</Trans>
                </small>
              </Field>
              <Field>
                <span id="tournaments-champion-role">
                  <Trans>Role for the champion</Trans>
                </span>
                <FloatingSelect
                  aria-labelledby="tournaments-champion-role"
                  value={draft().champion_role ?? ""}
                  disabled={!canManage()}
                  onChange={(event) =>
                    set("champion_role", event.currentTarget.value || null)
                  }
                >
                  <MenuItem value="">{t`No role`}</MenuItem>
                  <For each={roles()}>
                    {(role) => <MenuItem value={role.id}>{role.name}</MenuItem>}
                  </For>
                </FloatingSelect>
                <small>
                  <Trans>The winner gets it when the tournament ends.</Trans>
                </small>
              </Field>
            </Fields>
            <Fields>
              <Field data-wide>
                <MemberPicker
                  server={props.server}
                  label={t`Default referees`}
                  value={draft().referees}
                  max={referees().max ?? REFEREES_FALLBACK}
                  onChange={(ids) => set("referees", ids)}
                  testId="tournaments-referees"
                />
                <small>
                  <Trans>
                    Referees settle disputes, set results and can disqualify,
                    always with a reason that is logged.
                  </Trans>
                </small>
                <LimitHint
                  {...referees()}
                  server={props.server}
                  testId="tournaments-referees-limit"
                />
              </Field>
            </Fields>
            <SettingsRow
              icon={<Icon name="compass" size={20} />}
              title={t`List new tournaments on Discover`}
              description={t`Public tournaments show in Discover → Tournaments for everyone on Zrzur, with this server's name. Others are seen only by its members.`}
              disabled={!canManage()}
              onClick={() =>
                set("public_by_default", !draft().public_by_default)
              }
              control={(ids) => (
                <Toggle
                  checked={draft().public_by_default}
                  disabled={!canManage()}
                  onChange={() =>
                    set("public_by_default", !draft().public_by_default)
                  }
                  aria-labelledby={ids.labelId}
                  aria-describedby={ids.descriptionId}
                  data-testid="tournaments-public"
                />
              )}
            />
            <Show when={dirty()}>
              <Actions>
                <Button
                  size="sm"
                  variant="text"
                  isDisabled={pending()}
                  onPress={() => {
                    setDirty(false);
                    setDraft(stored() ?? OFF);
                  }}
                >
                  <Trans>Undo</Trans>
                </Button>
                <Button
                  size="sm"
                  isDisabled={!canManage() || pending()}
                  data-testid="tournaments-save"
                  onPress={() => void save(draft()).catch(() => undefined)}
                >
                  <Trans>Save</Trans>
                </Button>
              </Actions>
            </Show>
          </SettingsSection>

          <SettingsSection
            title={<Trans>Who organises</Trans>}
            description={
              <Trans>
                Roles with Manage tournaments create, edit, seed and run
                tournaments. Admins have it already.
              </Trans>
            }
          >
            <SettingsRow
              icon={<Icon name="shield" size={20} />}
              title={t`Give a role Manage tournaments`}
              description={t`Opens the roles; turn on Manage tournaments for a role.`}
              navigational
              onClick={() => navigate("roles")}
              data-testid="tournaments-open-roles"
            />
          </SettingsSection>
        </Show>

        <Show when={error()}>
          <div role="alert">
            <TournamentError error={error()} server={props.server} />
          </div>
        </Show>
        <SettingsNote>
          <Trans>
            Turning tournaments off hides the Tournaments row and cancels
            tournaments still going; finished ones and trophies stay.
          </Trans>
        </SettingsNote>
      </Show>

      <Show when={going() !== undefined}>
        <ConfirmDialog
          title={<Trans>Turn off tournaments?</Trans>}
          confirm={<Trans>Turn off and cancel</Trans>}
          onClose={() => setGoing(undefined)}
          onConfirm={async () => {
            await save({ ...(stored() ?? OFF), ...draft(), enabled: false });
            setGoing(undefined);
          }}
        >
          <Show
            when={going()}
            fallback={
              <Trans>
                Any tournament still going in this server is cancelled. This
                can't be undone.
              </Trans>
            }
          >
            {(count) => (
              <span data-testid="tournaments-off-count">
                {t`${plural(count(), { one: "# tournament is still going in this server. It is cancelled and its players are told. This can't be undone.", other: "# tournaments are still going in this server. They are cancelled and their players are told. This can't be undone." })}`}
              </span>
            )}
          </Show>
        </ConfirmDialog>
      </Show>
    </Column>
  );
}

const Fields = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
    gap: "16px",
    padding: "12px 16px",
    "& > small": {
      gridColumn: "1 / -1",
      color: "var(--z-fg-secondary)",
      fontSize: "12px",
    },
  },
});

const Field = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    minWidth: 0,
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    "&[data-wide]": { gridColumn: "1 / -1" },
    "& small": {
      fontWeight: 400,
      fontSize: "12px",
      color: "var(--z-fg-secondary)",
    },
  },
});

const Actions = styled("div", {
  base: {
    display: "flex",
    justifyContent: "flex-end",
    gap: "8px",
    padding: "12px 16px",
  },
});
