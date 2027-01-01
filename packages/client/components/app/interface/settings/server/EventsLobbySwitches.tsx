import { Show, createSignal } from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server, ServerLobby } from "@zrzur/sdk/solid";

import { useClient } from "@revolt/client";
import { TranslatedError } from "@revolt/i18n/errors";
import {
  Button,
  Column,
  SettingsNote,
  SettingsRow,
  SettingsSection,
  Toggle,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";
import { styled } from "styled-system/jsx";

import { applicationApi } from "../../../../../src/interface/applications/applicationApi";
import {
  OFF as APPLICATIONS_OFF,
  applicationsAvailable,
  keepSettings as keepApplications,
  serverApplications,
} from "../../../../../src/interface/applications/store";
import {
  OFF as TOURNAMENTS_OFF,
  saveSettings as saveTournaments,
  serverTournaments,
  tournamentsAvailable,
} from "../../../../../src/interface/tournaments/serverSettings";
import { tournamentApi } from "../../../../../src/interface/tournaments/tournamentApi";
import { useSettingsNavigation } from "../Settings";
import { ConfirmDialog } from "./ConfirmDialog";
import { useSaved } from "./savedNotice";
import { loadTickets, saveTickets } from "./tickets/api";
import { keepTickets, serverTickets } from "./tickets/store";

/** Statuses a tournament is still going in (turning off cancels these) */
const GOING = new Set(["Registration", "CheckIn", "Running"]);

/**
 * The server's features on or off: events, tournaments, the lobby,
 * applications and tickets. All are off in every new server; turning one on
 * saves at once and its row appears in the "Server features" section of
 * everyone's channel list, and its own settings page in this sidebar
 * (owner, 2026-12-09). Events, tournaments and applications are there only
 * when this Zrzur node has them. Turning tournaments off with some still
 * going asks first, as their own page does: they are cancelled.
 */
export function EventsLobbySwitches(props: { server: Server }) {
  const { t } = useLingui();
  const client = useClient();

  const saved = useSaved();
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<unknown>();

  const canManage = () => props.server.havePermission("ManageServer");
  const platformEvents = () =>
    client()?.configuration?.features?.server_events === true;
  const lobbyOn = () => props.server.lobby?.enabled === true;
  const { navigate } = useSettingsNavigation();
  const ticketsOn = () =>
    (serverTickets(client(), props.server)?.enabled ??
      props.server.tickets?.enabled) === true;

  const applications = () =>
    serverApplications(client(), props.server.id) ?? APPLICATIONS_OFF;
  const applicationsOn = () => applications().enabled === true;
  const tournaments = () => serverTournaments(client(), props.server.id);
  const tournamentsOn = () => tournaments()?.enabled === true;
  /** Tournaments still going while turning them off is being confirmed */
  const [going, setGoing] = createSignal<number>();

  async function run(change: () => Promise<void>) {
    if (!canManage() || pending()) return;
    setPending(true);
    setError(undefined);
    try {
      await change();
      saved();
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  }

  const setEvents = (on: boolean) =>
    run(() => props.server.setEventsEnabled(on));

  // the lobby is stored whole: keep everything else as it is
  const setLobby = (on: boolean) =>
    run(() =>
      props.server.edit({
        lobby: {
          ...(JSON.parse(JSON.stringify(props.server.lobby ?? {})) as object),
          enabled: on,
        } as ServerLobby,
      }),
    );

  // tickets are stored whole: switch them, keep everything else
  const setTickets = (on: boolean) =>
    run(async () => {
      const now = (await loadTickets(client(), props.server.id)) ?? {};
      const { opened: _opened, panels: _panels, ...rest } = now;
      await saveTickets(client(), props.server.id, { ...rest, enabled: on });
      keepTickets(
        props.server.id,
        await loadTickets(client(), props.server.id),
      );
    });

  // applications are stored whole too: switch them, keep the reviewers
  const setApplications = (on: boolean) =>
    run(async () => {
      const kept = await applicationApi(client()).saveSettings(
        props.server.id,
        { ...applications(), enabled: on },
      );
      keepApplications(props.server.id, kept);
    });

  const turnTournaments = (on: boolean) =>
    run(async () => {
      await saveTournaments(client(), props.server.id, {
        ...(tournaments() ?? TOURNAMENTS_OFF),
        enabled: on,
      });
    });

  /** On at once; off at once unless tournaments are still going */
  async function setTournaments(on: boolean) {
    if (on) return turnTournaments(true);
    if (!canManage() || pending()) return;
    try {
      const list = await tournamentApi(client()).list(props.server.id);
      const count = list.filter((one) => GOING.has(one.status)).length;
      if (count > 0) return void setGoing(count);
    } catch {
      // the list could not be read: still ask, the server cancels what runs
      return void setGoing(0);
    }
    return turnTournaments(false);
  }

  const row = (
    icon: "calendar" | "hand-waving" | "ticket" | "trophy" | "file-user",
    title: string,
    description: string,
    on: () => boolean,
    set: (on: boolean) => Promise<void>,
  ) => (
    <SettingsRow
      icon={<Icon name={icon} size={20} />}
      title={title}
      description={description}
      disabled={!canManage() || pending()}
      onClick={() => void set(!on())}
      control={(ids) => (
        <Toggle
          checked={on()}
          disabled={!canManage() || pending()}
          onChange={() => void set(!on())}
          aria-labelledby={ids.labelId}
          aria-describedby={ids.descriptionId}
        />
      )}
    />
  );

  return (
    <Column gap="lg">
      <SettingsSection>
        <Show when={platformEvents()}>
          {row(
            "calendar",
            t({ message: "Events", context: "scheduled events" }),
            t`Plan game nights and meetups; an Events row shows for everyone.`,
            () => props.server.eventsEnabled,
            setEvents,
          )}
        </Show>
        <Show when={tournamentsAvailable(client())}>
          {row(
            "trophy",
            t`Tournaments`,
            t`Run brackets and leagues with registration, check-in, results and a champion. A Tournaments row shows for everyone.`,
            tournamentsOn,
            setTournaments,
          )}
        </Show>
        {row(
          "hand-waving",
          t`Lobby`,
          t`A welcome page; a Lobby row shows for everyone and the server opens on it.`,
          lobbyOn,
          setLobby,
        )}
        <Show when={applicationsAvailable(client())}>
          {row(
            "file-user",
            t({ message: "Applications", context: "server applications" }),
            t`Members fill in your forms to apply, for example to join the staff. Reviewers accept or refuse, and accepting gives roles.`,
            applicationsOn,
            setApplications,
          )}
        </Show>
        {row(
          "ticket",
          t`Tickets`,
          t`Members open a private channel with your team; Tickets shows in this sidebar to set them up.`,
          ticketsOn,
          setTickets,
        )}
        <Show
          when={ticketsOn() || lobbyOn() || applicationsOn() || tournamentsOn()}
        >
          <Shortcuts>
            <Show when={tournamentsOn()}>
              <Button
                size="sm"
                variant="tonal"
                data-testid="open-tournament-settings"
                onPress={() => navigate("tournaments")}
              >
                <Trans>Set up tournaments</Trans>
              </Button>
            </Show>
            <Show when={applicationsOn()}>
              <Button
                size="sm"
                variant="tonal"
                data-testid="open-application-settings"
                onPress={() => navigate("applications")}
              >
                <Trans>Set up applications</Trans>
              </Button>
            </Show>
            <Show when={ticketsOn()}>
              <Button
                size="sm"
                variant="tonal"
                data-testid="open-ticket-settings"
                onPress={() => navigate("tickets")}
              >
                <Trans>Set up tickets</Trans>
              </Button>
            </Show>
            <Show when={lobbyOn()}>
              <Button
                size="sm"
                variant="tonal"
                onPress={() => navigate("lobby")}
              >
                <Trans>Design the lobby</Trans>
              </Button>
            </Show>
          </Shortcuts>
        </Show>
      </SettingsSection>
      <SettingsNote>
        <Trans>
          Turning one off hides its row and keeps what you made: planned events,
          the lobby design, forms and the ticket setup stay saved. Tournaments
          still going are cancelled.
        </Trans>
      </SettingsNote>
      <Show when={error()}>
        <div role="alert">
          <TranslatedError error={error()} />
        </div>
      </Show>
      <Show when={going() !== undefined}>
        <ConfirmDialog
          title={<Trans>Turn off tournaments?</Trans>}
          confirm={<Trans>Turn off and cancel</Trans>}
          onClose={() => setGoing(undefined)}
          onConfirm={async () => {
            await turnTournaments(false);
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
              <span>
                {t`${plural(count(), { one: "# tournament is still going in this server. It is cancelled and its players are told. This can't be undone.", other: "# tournaments are still going in this server. They are cancelled and their players are told. This can't be undone." })}`}
              </span>
            )}
          </Show>
        </ConfirmDialog>
      </Show>
    </Column>
  );
}

const Shortcuts = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    padding: "12px 16px",
  },
});
