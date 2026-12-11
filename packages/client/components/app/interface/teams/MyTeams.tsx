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
  teamLimits,
} from "@revolt/client/teams";
import { useNavigate } from "@revolt/routing";
import { Button, Header } from "@revolt/ui";
import { TeamArt } from "@revolt/ui/components/features/profiles/TeamArt";
import { TeamShortTag } from "@revolt/ui/components/features/profiles/TeamShortTag";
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
                          <bdi>{request.team_info?.name ?? t`A team`}</bdi>
                          <TeamShortTag tag={request.team_info?.tag} />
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

        <Plain data-testid="team-mine">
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
              <TeamGrid data-testid="team-mine-list">
                <For each={teams()}>
                  {(entry) => {
                    const href = `/team/${entry.team._id}`;
                    const banner = () =>
                      teamLimits(entry.team).banner
                        ? teamFileUrl(
                            client().configuration?.features.autumn.url,
                            entry.team.banner,
                            "banners",
                          )
                        : undefined;
                    return (
                      <li>
                        <TeamCard
                          href={href}
                          data-testid="team-mine-card"
                          onClick={(event) => {
                            if (
                              event.button !== 0 ||
                              event.metaKey ||
                              event.ctrlKey ||
                              event.shiftKey
                            )
                              return;
                            event.preventDefault();
                            navigate(href);
                          }}
                        >
                          <CardBanner>
                            <TeamArt team={entry.team} banner={banner()} />
                          </CardBanner>
                          <CardBody>
                            <CardLogo>
                              <TeamLogo
                                url={logo(entry.team)}
                                name={entry.team.name}
                                team={entry.team}
                                size={56}
                              />
                            </CardLogo>
                            <CardText>
                              <CardName>
                                <bdi>{entry.team.name}</bdi>
                                <TeamShortTag tag={entry.team.tag} />
                              </CardName>
                              <CardFacts>
                                <RoleChip data-role={entry.role}>
                                  {labels.role(entry.role)}
                                </RoleChip>
                                <Show when={entry.team.member_count}>
                                  <span>
                                    <Plural
                                      value={entry.team.member_count!}
                                      one="# member"
                                      other="# members"
                                    />
                                  </span>
                                </Show>
                                <Show when={entry.team.home?.name}>
                                  <span>
                                    <bdi>{entry.team.home!.name}</bdi>
                                  </span>
                                </Show>
                              </CardFacts>
                            </CardText>
                            <Chevron aria-hidden="true">
                              <Icon name="caret-right" size={18} />
                            </Chevron>
                          </CardBody>
                        </TeamCard>
                      </li>
                    );
                  }}
                </For>
              </TeamGrid>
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
        </Plain>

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

/** Your teams with no box around them: a heading, then the cards */
const Plain = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    "& h2": { margin: 0, fontSize: "16px", fontWeight: 700 },
  },
});

/** Your teams, as cards: two or three across, one on phones */
const TeamGrid = styled("ul", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
    gap: "12px",
    margin: 0,
    padding: 0,
    listStyle: "none",
    _phone: { gridTemplateColumns: "1fr" },
  },
});

/** The whole card opens the team */
const TeamCard = styled("a", {
  base: {
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    color: "inherit",
    textDecoration: "none",
    background: "var(--z-bg-raised)",
    border: "1px solid var(--z-border-soft)",
    borderRadius: "14px",
    transition: "border-color .15s, transform .15s, background .15s",
    _hover: {
      borderColor: "var(--z-border-strong, var(--z-fg-muted))",
      background: "var(--z-slate-1, var(--z-bg-raised))",
      transform: "translateY(-1px)",
    },
    _active: { transform: "none" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    "@media (prefers-reduced-motion: reduce)": {
      transition: "none",
      _hover: { transform: "none" },
    },
  },
});

const CardBanner = styled("div", {
  base: { position: "relative", height: "64px", overflow: "hidden" },
});

const CardBody = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "12px",
    padding: "0 14px 14px",
  },
});

/** The crest over the banner's edge */
const CardLogo = styled("div", {
  base: {
    position: "relative",
    zIndex: 1,
    flexShrink: 0,
    marginBlockStart: "-28px",
    padding: "4px",
    borderRadius: "18px",
    background: "var(--z-bg-raised)",
    lineHeight: 0,
  },
});

const CardText = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    flex: 1,
    minWidth: 0,
    paddingBlockStart: "8px",
  },
});

const CardName = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    minWidth: 0,
    fontSize: "16px",
    fontWeight: 700,
    lineHeight: "22px",
    "& bdi": {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
});

const CardFacts = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "4px 10px",
    fontSize: "12px",
    color: "var(--z-fg-secondary)",
    "& > span:not(:first-child)": { whiteSpace: "nowrap" },
  },
});

/** Your place in the team */
const RoleChip = styled("span", {
  base: {
    padding: "1px 8px",
    borderRadius: "999px",
    fontWeight: 600,
    background: "var(--z-slate-2, var(--z-bg-sunken))",
    color: "var(--z-fg-secondary)",
    "&[data-role=Captain]": {
      background: "color-mix(in srgb, var(--z-accent) 18%, transparent)",
      color: "var(--z-accent-ink, var(--z-accent))",
    },
  },
});

const Chevron = styled("span", {
  base: {
    alignSelf: "center",
    flexShrink: 0,
    marginBlockStart: "8px",
    "--z-icon-color": "var(--z-fg-muted)",
    "[dir=rtl] &": { transform: "scaleX(-1)" },
  },
});
