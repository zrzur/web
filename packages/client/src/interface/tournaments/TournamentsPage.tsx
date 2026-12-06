import { Match, Show, Switch, createMemo } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";
import { Navigate, useParams } from "@revolt/routing";
import { Button, Header } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { TournamentDetail } from "./TournamentDetail";
import { TournamentForm } from "./TournamentForm";
import { TournamentList } from "./TournamentList";
import { Body, Box, Page, Title } from "./parts";
import { serverTournaments, tournamentsAvailable } from "./serverSettings";

/**
 * A server's tournaments (proposal 0006). Addresses under
 * `/server/<id>/tournaments`: the list, `/new`, `/<t>` (its page),
 * `/<t>/edit` and `/<t>/matches/<m>`.
 */
export function TournamentsPage() {
  const params = useParams();
  const client = useClient();
  const server = createMemo(() => client()!.servers.get(params.server));
  const settings = () =>
    server() ? serverTournaments(client(), server()!.id) : undefined;

  return (
    <Show
      when={server() && tournamentsAvailable(client())}
      fallback={<Navigate href={server() ? `/server/${params.server}` : "/"} />}
    >
      <Show
        when={settings()}
        fallback={<Page data-testid="tournaments-loading" />}
      >
        <Show
          when={settings()!.enabled}
          fallback={<TournamentsOff server={server()!} />}
        >
          <Switch>
            <Match when={params.a === "new"}>
              <TournamentForm server={server()!} />
            </Match>
            <Match when={params.a && params.b === "edit"}>
              <TournamentForm server={server()!} editing={params.a} />
            </Match>
            <Match when={params.a}>
              <TournamentDetail
                server={server()!}
                tournamentId={params.a!}
                matchId={params.b === "matches" ? params.c : undefined}
                tab={params.b === "matches" ? undefined : params.b}
              />
            </Match>
            <Match when>
              <TournamentList server={server()!} />
            </Match>
          </Switch>
        </Show>
      </Show>
    </Show>
  );
}

/**
 * Tournaments are off in this server: one plain line, and for the people
 * who manage the server the way to the switch
 */
export function TournamentsOff(props: { server: Server }) {
  const { t } = useLingui();
  const { openModal } = useModals();
  return (
    <Page data-testid="tournaments-off">
      <Header placement="primary">
        <Title>
          <Icon name="trophy" size={20} />
          <h1>{t`Tournaments`}</h1>
        </Title>
      </Header>
      <Body>
        <Box>
          <p>
            <Trans>Tournaments are turned off in this server.</Trans>
          </p>
          <Show when={props.server.havePermission("ManageServer")}>
            <div>
              <Button
                size="sm"
                variant="filled"
                data-testid="tournaments-off-settings"
                onPress={() =>
                  openModal({
                    type: "settings",
                    config: "server",
                    initialPage: "tournaments",
                    context: props.server,
                  })
                }
              >
                <Trans>Open server settings</Trans>
              </Button>
            </div>
          </Show>
        </Box>
      </Body>
    </Page>
  );
}
