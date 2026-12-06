import { Show, createSignal } from "solid-js";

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

import { useSettingsNavigation } from "../Settings";
import { useSaved } from "./savedNotice";
import { loadTickets, saveTickets } from "./tickets/api";
import { keepTickets, serverTickets } from "./tickets/store";

/**
 * Events and the lobby on or off for this server. Both are off in every new
 * server; turning one on saves at once and its row appears at the top of
 * everyone's channel list. The events switch is there only when this Zrzur
 * node has events.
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

  const row = (
    icon: "calendar" | "house" | "ticket",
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
        {row(
          "house",
          t`Lobby`,
          t`A welcome page; a Lobby row shows for everyone and the server opens on it.`,
          lobbyOn,
          setLobby,
        )}
        {row(
          "ticket",
          t`Tickets`,
          t`Members open a private channel with your team; Tickets shows in this sidebar to set them up.`,
          ticketsOn,
          setTickets,
        )}
        <Show when={ticketsOn() || lobbyOn()}>
          <Shortcuts>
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
          the lobby design and the ticket setup stay saved.
        </Trans>
      </SettingsNote>
      <Show when={error()}>
        <div role="alert">
          <TranslatedError error={error()} />
        </div>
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
