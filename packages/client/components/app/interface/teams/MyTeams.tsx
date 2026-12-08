import { For, Show, createSignal, onCleanup, onMount } from "solid-js";

import { Plural, Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { onTeamEvent } from "@revolt/client/teamTags";
import {
  type Team,
  type TeamRequest,
  type UserTeam,
  TEAM_LIMITS,
  teamApi,
  teamFileUrl,
} from "@revolt/client/teams";
import { useNavigate } from "@revolt/routing";
import { Button, Header } from "@revolt/ui";
import { TeamTag } from "@revolt/ui/components/features/profiles/TeamTag";
import { Icon } from "@revolt/ui/icons/Icon";

import { useTeamLabels } from "./labels";
import {
  Actions,
  Body,
  Box,
  BoxHead,
  Empty,
  Loading,
  Note,
  Page,
  PeopleList,
  PersonRow,
  TeamLogo,
  TeamProblem,
  Title,
} from "./parts";
import { nameOf, personOf } from "./people";

/**
 * Your teams (`/teams`): invites waiting for you, the teams you are in, the
 * applications you sent, and the way to make a team or find one.
 */
export function MyTeams() {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const labels = useTeamLabels();
  const api = () => teamApi(client());

  const [teams, setTeams] = createSignal<UserTeam[]>();
  const [requests, setRequests] = createSignal<TeamRequest[]>([]);
  const [error, setError] = createSignal<unknown>();
  const [busy, setBusy] = createSignal<string>();

  async function load() {
    try {
      const [mine, open] = await Promise.all([
        api().userTeams(client().user!.id),
        api().myRequests(),
      ]);
      setTeams(mine);
      setRequests(open.filter((request) => request.status === "Pending"));
      setError(undefined);
    } catch (err) {
      setError(err);
      setTeams((current) => current ?? []);
    }
  }
  onMount(() => void load());
  onCleanup(
    onTeamEvent((event) => {
      // a disbanded team leaves the list at once, before the new answer
      if (event.kind === "delete") {
        setTeams((current) =>
          current?.filter((entry) => entry.team._id !== event.team),
        );
        setRequests((current) =>
          current.filter((request) => request.team !== event.team),
        );
      }
      void load();
    }),
  );

  const invites = () =>
    requests().filter(
      (request) =>
        request.kind === "Invite" && request.user === client().user?.id,
    );
  const applications = () =>
    requests().filter(
      (request) =>
        request.kind === "Application" && request.user === client().user?.id,
    );
  const atLimit = () => (teams()?.length ?? 0) >= TEAM_LIMITS.teamsPerUser;

  const act = async (id: string, action: () => Promise<unknown>) => {
    setBusy(id);
    setError(undefined);
    try {
      await action();
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(undefined);
    }
  };

  const logo = (team?: Team) =>
    teamFileUrl(
      client().configuration?.features.autumn.url,
      team?.logo,
      "icons",
    );

  return (
    <Page data-testid="my-teams">
      <Header placement="primary">
        <Title>
          <Icon name="users-three" size={20} />
          <h1>
            <Trans>Teams</Trans>
          </h1>
        </Title>
        <Button
          size="sm"
          variant="tonal"
          onPress={() => navigate("/discover/teams")}
        >
          <Icon name="magnifying-glass" size={16} />
          <Trans>Find a team</Trans>
        </Button>
        <Button
          size="sm"
          variant="filled"
          isDisabled={atLimit()}
          data-testid="team-create"
          onPress={() => navigate("/teams/new")}
        >
          <Icon name="plus" size={16} />
          <Trans>Create a team</Trans>
        </Button>
      </Header>
      <Body>
        <Show when={error()}>
          <TeamProblem error={error()} />
        </Show>

        <Show when={invites().length}>
          <Box data-testid="team-invites">
            <h2>
              <Trans>Invites</Trans>
            </h2>
            <PeopleList>
              <For each={invites()}>
                {(request) => {
                  const by = () => personOf(client(), request.by);
                  return (
                    <PersonRow data-team-invite={request._id}>
                      <TeamLogo
                        url={logo(request.team_info)}
                        name={request.team_info?.name ?? "?"}
                        team={request.team_info}
                        size={40}
                      />
                      <div data-who>
                        <span data-name>
                          <Show when={request.team_info?.tag}>
                            <TeamTag team={request.team_info!} inert />
                          </Show>
                          <bdi>{request.team_info?.name ?? t`A team`}</bdi>
                        </span>
                        <span data-sub>
                          <Trans>
                            Invited by <bdi>{nameOf(by())}</bdi>
                          </Trans>
                        </span>
                      </div>
                      <Actions>
                        <Button
                          size="sm"
                          variant="filled"
                          isDisabled={!!busy()}
                          data-testid="team-invite-accept"
                          onPress={() =>
                            act(request._id, async () => {
                              await api().acceptInvite(request._id);
                              navigate(`/team/${request.team}`);
                            })
                          }
                        >
                          <Trans>Join</Trans>
                        </Button>
                        <Button
                          size="sm"
                          variant="tonal"
                          isDisabled={!!busy()}
                          data-testid="team-invite-decline"
                          onPress={() =>
                            act(request._id, () => api().decline(request._id))
                          }
                        >
                          <Trans>Decline</Trans>
                        </Button>
                      </Actions>
                    </PersonRow>
                  );
                }}
              </For>
            </PeopleList>
          </Box>
        </Show>

        <Box data-testid="team-mine">
          <BoxHead>
            <h2>
              <Trans>Your teams</Trans>
            </h2>
            <Note>
              <Trans>
                {teams()?.length ?? 0} of {TEAM_LIMITS.teamsPerUser}
              </Trans>
            </Note>
          </BoxHead>
          <Show when={teams()} fallback={<Loading />}>
            <Show
              when={teams()!.length}
              fallback={
                <Empty testId="team-mine-empty">
                  <Trans>
                    You're not in a team yet. Create one, or find one that is
                    recruiting.
                  </Trans>
                </Empty>
              }
            >
              <PeopleList>
                <For each={teams()}>
                  {(entry) => (
                    <PersonRow>
                      <TeamLogo
                        url={logo(entry.team)}
                        name={entry.team.name}
                        team={entry.team}
                        size={40}
                      />
                      <div data-who>
                        <TeamLink
                          href={`/team/${entry.team._id}`}
                          data-name
                          onClick={(event) => {
                            event.preventDefault();
                            navigate(`/team/${entry.team._id}`);
                          }}
                        >
                          <TeamTag team={entry.team} inert />
                          <bdi>{entry.team.name}</bdi>
                        </TeamLink>
                        <span data-sub>{labels.role(entry.role)}</span>
                      </div>
                    </PersonRow>
                  )}
                </For>
              </PeopleList>
            </Show>
          </Show>
          <Show when={atLimit()}>
            <Note>
              <Plural
                value={TEAM_LIMITS.teamsPerUser}
                one="A person can be in up to # team."
                other="A person can be in up to # teams."
              />
            </Note>
          </Show>
        </Box>

        <Show when={applications().length}>
          <Box data-testid="team-my-applications">
            <h2>
              <Trans>Applications sent</Trans>
            </h2>
            <PeopleList>
              <For each={applications()}>
                {(request) => (
                  <PersonRow>
                    <TeamLogo
                      url={logo(request.team_info)}
                      name={request.team_info?.name ?? "?"}
                      team={request.team_info}
                      size={40}
                    />
                    <div data-who>
                      <span data-name>
                        <bdi>{request.team_info?.name ?? t`A team`}</bdi>
                      </span>
                      <span data-sub>
                        {labels.requestStatus(request.status)}
                      </span>
                    </div>
                    <Button
                      size="sm"
                      variant="tonal"
                      isDisabled={!!busy()}
                      onPress={() =>
                        act(request._id, () => api().withdraw(request._id))
                      }
                    >
                      <Trans>Withdraw</Trans>
                    </Button>
                  </PersonRow>
                )}
              </For>
            </PeopleList>
          </Box>
        </Show>
      </Body>
    </Page>
  );
}

const TeamLink = styled("a", {
  base: {
    textDecoration: "none",
    borderRadius: "4px",
    _hover: { textDecoration: "underline" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
  },
});
