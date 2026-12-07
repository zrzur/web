import { Match, Switch } from "solid-js";

import { useParams } from "@revolt/routing";

import { MyTeams } from "./MyTeams";
import { TeamForm } from "./TeamForm";
import { TeamPage } from "./TeamPage";

/**
 * Teams (proposal 0008), under the app's own pages:
 *   /teams                your teams, invites and applications
 *   /teams/new            create a team
 *   /team/<t>             a team's page
 *   /team/<t>/manage      members, invites, applications (captains)
 *   /team/<t>/edit        the team's look and recruiting (captain)
 */
export function TeamsHome() {
  const params = useParams();
  return (
    <Switch>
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
  return (
    <Switch>
      <Match when={params.tab === "edit"}>
        <TeamForm teamId={params.team} />
      </Match>
      <Match when>
        <TeamPage
          teamId={params.team!}
          tab={params.tab === "manage" ? "manage" : "overview"}
        />
      </Match>
    </Switch>
  );
}
