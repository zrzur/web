import { Match, Switch } from "solid-js";

import { Trans } from "@lingui/solid/macro";

import { useClient } from "@revolt/client";
import { teamsAvailable } from "@revolt/client/teams";
import { useParams } from "@revolt/routing";
import { Header } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { MyTeams } from "./MyTeams";
import { TeamForm } from "./TeamForm";
import { TeamPage } from "./TeamPage";
import { Body, Empty, Page, Title } from "./parts";

/** Teams are turned off on this Zrzur (`features.teams`) */
function TeamsOff() {
  return (
    <Page data-testid="teams-off">
      <Header placement="primary">
        <Title>
          <Icon name="users-three" size={20} />
          <h1>
            <Trans>Teams</Trans>
          </h1>
        </Title>
      </Header>
      <Body>
        <Empty>
          <Trans>Teams aren't available here.</Trans>
        </Empty>
      </Body>
    </Page>
  );
}

/**
 * Teams (proposal 0008), under the app's own pages:
 *   /teams                your teams, invites and applications
 *   /teams/new            create a team
 *   /team/<t>             a team's page
 *   /team/<t>/wings       its Wings and level (members)
 *   /team/<t>/manage      members, invites, applications (captains)
 *   /team/<t>/edit        the team's look and recruiting (captain)
 */
export function TeamsHome() {
  const params = useParams();
  const client = useClient();
  return (
    <Switch>
      <Match when={!teamsAvailable(client())}>
        <TeamsOff />
      </Match>
      <Match when={params.page === "new"}>
        <TeamForm />
      </Match>
      <Match when>
        <MyTeams />
      </Match>
    </Switch>
  );
}

export function TeamRoute() {
  const params = useParams();
  const client = useClient();
  return (
    <Switch>
      <Match when={!teamsAvailable(client())}>
        <TeamsOff />
      </Match>
      <Match when={params.tab === "edit"}>
        <TeamForm teamId={params.team} />
      </Match>
      <Match when>
        <TeamPage
          teamId={params.team!}
          tab={
            params.tab === "manage"
              ? "manage"
              : params.tab === "wings"
                ? "wings"
                : "overview"
          }
        />
      </Match>
    </Switch>
  );
}
