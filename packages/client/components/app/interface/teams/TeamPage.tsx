import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
} from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  type LeagueBadge,
  leadBadge,
  leagueApi,
  leaguesAvailable,
} from "@revolt/client/leagues";
import {
  type Team,
  type TeamMember,
  type TeamPerks,
  type TeamRequest,
  TEAM_LIMITS,
  canRecruit,
  sortMembers,
  teamApi,
  teamFileUrl,
  teamLimits,
} from "@revolt/client/teams";
import { noteTeam, onTeamEvent, setShownTeamOf } from "@revolt/client/teamTags";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { Avatar, Button, Header, TextField } from "@revolt/ui";
import { TeamArt } from "@revolt/ui/components/features/profiles/TeamArt";
import { TeamTag } from "@revolt/ui/components/features/profiles/TeamTag";
import { Icon } from "@revolt/ui/icons/Icon";

import { useTeamLabels } from "./labels";
import {
  Actions,
  BackLink,
  Body,
  Box,
  BoxHead,
  Chip,
  ConfirmButton,
  Empty,
  Facts,
  Loading,
  Note,
  Page,
  PeopleList,
  PersonRow,
  Tabs,
  TeamLogo,
  TeamProblem,
  Title,
} from "./parts";
import { nameOf, personOf } from "./people";
import { TeamManage } from "./TeamManage";
import { TagPreview, WearRow, useTagWear } from "./TeamTagWear";
import { TeamWings } from "./TeamWings";

export type TeamTab = "overview" | "wings" | "manage";

/**
 * A team's page (proposal 0008): logo, banner, name, tag, description,
 * games, region, members with their roles, record and trophies, and the
 * way in (accept an invite, or apply). Captains and co-captains also get
 * the Manage tab (TeamManage).
 */
export function TeamPage(props: { teamId: string; tab?: TeamTab }) {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const { openModal } = useModals();
  const labels = useTeamLabels();
  const api = () => teamApi(client());
  const me = () => client().user?.id ?? "";

  const [team, setTeam] = createSignal<Team>();
  const [members, setMembers] = createSignal<TeamMember[]>([]);
  const [perks, setPerks] = createSignal<TeamPerks>();
  const [mine, setMine] = createSignal<TeamRequest[]>([]);
  const [failed, setFailed] = createSignal<unknown>();
  const [league, setLeague] = createSignal<LeagueBadge>();
  const [error, setError] = createSignal<unknown>();
  const [busy, setBusy] = createSignal(false);
  const [applying, setApplying] = createSignal(false);

  let latest = 0;
  async function load() {
    const ask = ++latest;
    const id = props.teamId;
    try {
      const [read, people, requests, wings, badges] = await Promise.all([
        api().get(id),
        api().members(id),
        api()
          .myRequests()
          .catch(() => [] as TeamRequest[]),
        // an older server has no Wings for teams: the team's own word
        api()
          .perks(id)
          .catch(() => undefined),
        // its place in a league (proposal 0030); none on an older server
        leaguesAvailable(client())
          ? leagueApi(client())
              .badges(id)
              .catch(() => [] as LeagueBadge[])
          : Promise.resolve([] as LeagueBadge[]),
      ]);
      if (ask !== latest) return;
      setPerks(wings);
      setLeague(leadBadge(badges));
      // kept for the tag beside names and the team chat's picture
      noteTeam(read);
      setTeam(read);
      setMembers(people);
      setMine(
        requests.filter(
          (request) => request.team === id && request.status === "Pending",
        ),
      );
      setFailed(undefined);
    } catch (err) {
      if (ask === latest) setFailed(err);
    }
  }
  createEffect(
    on(
      () => props.teamId,
      () => void load(),
    ),
  );

  // live: the team, its roster and the requests about it
  const stop = onTeamEvent((event) => {
    if (event.kind === "delete" && event.team === props.teamId) {
      setTeam(undefined);
      setFailed({ type: "NotFound" });
      return;
    }
    if (event.kind === "team" && event.team === props.teamId) {
      if (event.object) setTeam(event.object);
      else void load();
      return;
    }
    if (
      (event.kind === "member" && event.team === props.teamId) ||
      (event.kind === "request" &&
        (!event.request || event.request.team === props.teamId))
    )
      void load();
  });
  onCleanup(stop);

  const myRole = createMemo(
    () => members().find((member) => member._id.user === me())?.role,
  );
  const isCaptain = () => myRole() === "Captain";
  const recruiter = () => canRecruit(myRole());
  /** The team with its Wings, as the perks route says them */
  const withPerks = () =>
    team() && perks()
      ? {
          ...team()!,
          level: perks()!.level,
          wings: perks()!.wings,
          limits: { ...perks()!.limits, ...(team()!.limits ?? {}) },
        }
      : team();
  const limits = () => teamLimits(withPerks());
  const invite = () => mine().find((request) => request.kind === "Invite");
  const application = () =>
    mine().find((request) => request.kind === "Application");
  const tab = (): TeamTab =>
    props.tab === "manage" && recruiter()
      ? "manage"
      : props.tab === "wings" && myRole()
        ? "wings"
        : "overview";
  const wear = useTagWear();

  // the team card's "Apply to join" opens the application at once
  createEffect(
    on(team, (read) => {
      if (
        read?.recruiting.open &&
        !myRole() &&
        typeof location !== "undefined" &&
        new URLSearchParams(location.search).has("apply")
      )
        setApplying(true);
    }),
  );

  const logo = () =>
    teamFileUrl(
      client().configuration?.features.autumn.url,
      team()?.logo,
      "icons",
    );
  /** Its home server: the name and icon the team carries, or the joined one */
  const home = () => {
    const id = team()?.server ?? team()?.home?._id;
    if (!id) return undefined;
    const joined = client().servers.get(id);
    return {
      id,
      name: joined?.name ?? team()?.home?.name,
      icon: joined
        ? joined.iconURL
        : teamFileUrl(
            client().configuration?.features.autumn.url,
            team()?.home?.icon,
            "icons",
          ),
      joined: !!joined,
    };
  };
  /**
   * The team has no home server any more (its server was deleted, or it
   * was made before homes): a team is always tied to a server, so the
   * captain picks a new one
   */
  const homeless = () => !!team() && !team()!.home && !home()?.joined;
  // the banner is a paid look: it pauses while the captain has no Plus
  const banner = () =>
    limits().banner
      ? teamFileUrl(
          client().configuration?.features.autumn.url,
          team()?.banner,
          "banners",
        )
      : undefined;
  const shownTeam = () =>
    team() && {
      ...team()!,
      tag_colour: limits().tag_colour ? team()!.tag_colour : undefined,
      tag_badge: limits().badge ? team()!.tag_badge : undefined,
    };
  const level = () => perks()?.level ?? team()?.level;

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      await load();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  const base = () => `/team/${props.teamId}`;

  return (
    <Page data-testid="team-page">
      <Header placement="primary">
        <Title>
          <BackLink
            href="/teams"
            aria-label={t`My teams`}
            onClick={(event) => {
              event.preventDefault();
              navigate("/teams");
            }}
          >
            <Icon name="arrow-left" size={20} />
          </BackLink>
          <Icon name="users-three" size={20} />
          <h1 dir="auto">{team()?.name ?? t`Team`}</h1>
        </Title>
      </Header>
      <Body>
        <Switch>
          <Match when={failed()}>
            <TeamProblem error={failed()} />
          </Match>
          <Match when={!team()}>
            <Loading />
          </Match>
          <Match when={team()}>
            <Box data-testid="team-head" data-head>
              <Banner
                role="img"
                aria-label={t`Team banner`}
                data-testid={banner() ? "team-banner" : "team-banner-drawn"}
              >
                <TeamArt
                  team={team()!}
                  banner={banner()}
                  colourAllowed={limits().tag_colour}
                  eager
                />
              </Banner>
              <Identity>
                <LogoRing>
                  <TeamLogo
                    url={logo()}
                    name={team()!.name}
                    team={team()}
                    colourAllowed={limits().tag_colour}
                    size={72}
                  />
                </LogoRing>
                <div>
                  <NameLine>
                    <h2 dir="auto" data-testid="team-name">
                      {team()!.name}
                    </h2>
                    <Show when={limits().tag}>
                      <TeamTag team={shownTeam()} inert />
                    </Show>
                  </NameLine>
                  <Meta>
                    {/* on a phone: who you are and the level on one line,
                        the facts on the next */}
                    <Show when={myRole() || level()}>
                      <MetaLead>
                        <Show when={myRole()}>
                          <Chip data-testid="team-my-role">
                            <Show when={myRole() === "Captain"}>
                              <Icon name="crown" size={14} />
                            </Show>
                            {labels.role(myRole()!)}
                          </Chip>
                        </Show>
                        <Show when={level()}>
                          <Chip data-tone="wings" data-testid="team-level-chip">
                            <Icon name="feather" size={14} />
                            <Trans>Level {level()}</Trans>
                          </Chip>
                        </Show>
                      </MetaLead>
                    </Show>
                    <Show when={home()?.name ? home() : undefined}>
                      {(server) => (
                        <HomeChip
                          href={
                            server().joined
                              ? `/server/${server().id}`
                              : undefined
                          }
                          data-testid="team-home"
                          onClick={(event) => {
                            if (!server().joined) return;
                            event.preventDefault();
                            navigate(`/server/${server().id}`);
                          }}
                        >
                          <Show
                            when={server().icon}
                            fallback={<Icon name="house" size={14} />}
                          >
                            <img src={server().icon} alt="" />
                          </Show>
                          <bdi>{server().name}</bdi>
                        </HomeChip>
                      )}
                    </Show>
                    <Show when={league()}>
                      {(badge) => (
                        <HomeChip
                          href={`/leagues/${badge().season}`}
                          data-testid="team-league-chip"
                          data-tone="league"
                          title={badge().name}
                          onClick={(event) => {
                            event.preventDefault();
                            navigate(`/leagues/${badge().season}`);
                          }}
                        >
                          <Icon name="medal" size={14} />
                          <Show
                            when={badge().state === "Active"}
                            fallback={
                              <span>
                                {t`#${badge().rank} in ${badge().name}`}
                              </span>
                            }
                          >
                            <span>
                              {t`#${badge().rank} · ${badge().game.name} league`}
                            </span>
                          </Show>
                        </HomeChip>
                      )}
                    </Show>
                    <Show when={team()!.region}>
                      <Chip>
                        <Icon name="globe" size={14} />
                        {labels.region(team()!.region)}
                      </Chip>
                    </Show>
                    <Chip data-testid="team-member-count">
                      <Icon name="users" size={14} />
                      {t`${labels.number(members().length)} of ${plural(
                        limits().members,
                        { one: "# member", other: "# members" },
                      )}`}
                    </Chip>
                    <Show when={team()!.recruiting.open}>
                      <Chip data-tone="open" data-testid="team-recruiting">
                        <Icon name="megaphone" size={14} />
                        <Trans>Recruiting</Trans>
                      </Chip>
                    </Show>
                  </Meta>
                </div>
              </Identity>

              <Actions data-testid="team-actions">
                <Switch>
                  <Match when={invite()}>
                    <Button
                      size="sm"
                      variant="filled"
                      isDisabled={busy()}
                      data-testid="team-join"
                      onPress={() =>
                        run(() => api().acceptInvite(invite()!._id))
                      }
                    >
                      <Trans>Join</Trans>
                    </Button>
                    <Button
                      size="sm"
                      variant="tonal"
                      isDisabled={busy()}
                      data-testid="team-decline"
                      onPress={() => run(() => api().decline(invite()!._id))}
                    >
                      <Trans>Decline</Trans>
                    </Button>
                  </Match>
                  <Match when={application()}>
                    <Chip data-testid="team-applied">
                      <Icon name="clock" size={14} />
                      <Trans>Application sent</Trans>
                    </Chip>
                    <Button
                      size="sm"
                      variant="tonal"
                      isDisabled={busy()}
                      data-testid="team-withdraw"
                      onPress={() =>
                        run(() => api().withdraw(application()!._id))
                      }
                    >
                      <Trans>Withdraw</Trans>
                    </Button>
                  </Match>
                  <Match when={!myRole() && team()!.recruiting.open}>
                    <Button
                      size="sm"
                      variant="filled"
                      isDisabled={busy() || applying()}
                      data-testid="team-apply"
                      onPress={() => setApplying(true)}
                    >
                      <Trans>Apply to join</Trans>
                    </Button>
                  </Match>
                </Switch>
                <Show when={isCaptain()}>
                  <Button
                    size="sm"
                    variant="tonal"
                    data-testid="team-edit"
                    onPress={() => navigate(`${base()}/edit`)}
                  >
                    <Icon name="pencil-simple" size={16} />
                    <Trans>Edit team</Trans>
                  </Button>
                </Show>
                <Show when={myRole() && team()!.chat}>
                  <Button
                    size="sm"
                    variant="tonal"
                    data-testid="team-chat"
                    onPress={() => navigate(`/channel/${team()!.chat}`)}
                  >
                    <Icon name="chat-circle" size={16} />
                    <Trans>Team chat</Trans>
                  </Button>
                </Show>
                <Show when={!myRole()}>
                  <Button
                    size="sm"
                    variant="text"
                    data-testid="team-report"
                    onPress={() =>
                      openModal({
                        type: "report_content",
                        client: client(),
                        target: {
                          kind: "Team" as never,
                          id: team()!._id,
                          label: team()!.name,
                        } as never,
                      })
                    }
                  >
                    <Trans>Report team</Trans>
                  </Button>
                </Show>
                <Show when={myRole() && !isCaptain()}>
                  <ConfirmButton
                    testId="team-leave"
                    disabled={busy()}
                    onConfirm={() =>
                      run(async () => {
                        await api().remove(props.teamId, me());
                        if (client().user)
                          setShownTeamOf(client().user!.id, null);
                      })
                    }
                  >
                    <Trans>Leave team</Trans>
                  </ConfirmButton>
                </Show>
              </Actions>
              <Show when={error()}>
                <TeamProblem error={error()} />
              </Show>
              <Show when={myRole() && homeless()}>
                <HomeMissing role="status" data-testid="team-no-home">
                  <Icon name="house" size={16} />
                  <span>
                    <Show
                      when={isCaptain()}
                      fallback={
                        <Trans>
                          This team has no home server any more. The captain
                          picks a new one.
                        </Trans>
                      }
                    >
                      <Trans>
                        This team has no home server any more. Pick a new one to
                        keep changing the team.
                      </Trans>
                    </Show>
                  </span>
                  <Show when={isCaptain()}>
                    <Button
                      size="sm"
                      variant="filled"
                      data-testid="team-pick-home"
                      onPress={() => navigate(`${base()}/edit`)}
                    >
                      <Trans>Pick a home server</Trans>
                    </Button>
                  </Show>
                </HomeMissing>
              </Show>
            </Box>

            <Show when={applying()}>
              <ApplyForm
                team={team()!}
                onCancel={() => setApplying(false)}
                onSent={() => {
                  setApplying(false);
                  void load();
                }}
              />
            </Show>

            <Show when={myRole()}>
              <Tabs role="tablist" aria-label={t`Team`}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab() === "overview"}
                  data-testid="team-tab-overview"
                  onClick={() => navigate(base())}
                >
                  <Trans>Overview</Trans>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab() === "wings"}
                  data-testid="team-tab-wings"
                  onClick={() => navigate(`${base()}/wings`)}
                >
                  <Trans>Wings</Trans>
                </button>
                <Show when={recruiter()}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={tab() === "manage"}
                    data-testid="team-tab-manage"
                    onClick={() => navigate(`${base()}/manage`)}
                  >
                    <Trans>Manage</Trans>
                  </button>
                </Show>
              </Tabs>
            </Show>

            <Show when={myRole() && tab() === "overview"}>
              <Box data-testid="team-wear">
                <BoxHead>
                  <h2>
                    <Trans>Your tag</Trans>
                  </h2>
                  <TagPreview
                    team={
                      wear.worn() === props.teamId ? withPerks() : undefined
                    }
                  />
                </BoxHead>
                <WearRow
                  team={withPerks()!}
                  worn={wear.worn() === props.teamId}
                  disabled={wear.saving()}
                  onChange={(on) => void wear.wear(on ? withPerks()! : null)}
                  onGiveWings={() => navigate(`${base()}/wings`)}
                />
                <Show when={wear.error()}>
                  <TeamProblem error={wear.error()} />
                </Show>
              </Box>
            </Show>

            <Switch>
              <Match when={tab() === "wings"}>
                <TeamWings
                  team={withPerks()!}
                  perks={perks()}
                  onChanged={() => void load()}
                />
              </Match>
              <Match when={tab() === "manage"}>
                <TeamManage
                  team={team()!}
                  members={members()}
                  myRole={myRole()!}
                  limits={limits()}
                  onChanged={load}
                />
              </Match>
              <Match when>
                <TeamOverview team={team()!} members={members()} />
              </Match>
            </Switch>
          </Match>
        </Switch>
      </Body>
    </Page>
  );
}

/** About, record, trophies and the roster: what everyone sees */
function TeamOverview(props: { team: Team; members: TeamMember[] }) {
  const { t } = useLingui();
  const client = useClient();
  const { openModal } = useModals();
  const labels = useTeamLabels();

  const founded = () => labels.date(props.team.created_at) || undefined;

  return (
    <>
      <Box data-testid="team-about">
        <h2>
          <Trans>About</Trans>
        </h2>
        <Show
          when={props.team.description}
          fallback={
            <Note>
              <Trans>No description yet.</Trans>
            </Note>
          }
        >
          <About dir="auto" data-testid="team-description">
            {props.team.description}
          </About>
        </Show>
        <Facts>
          <Show when={props.team.games.length}>
            <div>
              <dt>{t({ message: "Games", context: "team fact" })}</dt>
              <dd dir="auto" data-testid="team-games">
                {props.team.games.join(" · ")}
              </dd>
            </div>
          </Show>
          <Show when={props.team.region}>
            <div>
              <dt>{t({ message: "Region", context: "team fact" })}</dt>
              <dd>{labels.region(props.team.region)}</dd>
            </div>
          </Show>
          <Show when={props.team.languages.length}>
            <div>
              <dt>{t({ message: "Languages", context: "team fact" })}</dt>
              <dd data-testid="team-languages">
                {props.team.languages.map(labels.language).join(" · ")}
              </dd>
            </div>
          </Show>
          <Show when={founded()}>
            <div>
              <dt>{t({ message: "Founded", context: "team fact" })}</dt>
              <dd>{founded()}</dd>
            </div>
          </Show>
        </Facts>
        <Show when={props.team.recruiting.open && props.team.recruiting.note}>
          <Note dir="auto" data-testid="team-recruiting-note">
            <Icon name="megaphone" size={14} /> {props.team.recruiting.note}
          </Note>
        </Show>
      </Box>

      <Box data-testid="team-record">
        <h2>{t({ message: "Record", context: "team record" })}</h2>
        <Facts>
          <div>
            <dt>
              <Trans>Tournaments</Trans>
            </dt>
            <dd data-testid="team-record-tournaments">
              {labels.number(props.team.record.tournaments)}
            </dd>
          </div>
          <div>
            <dt>
              <Trans>Tournament wins</Trans>
            </dt>
            <dd data-testid="team-record-wins">
              {labels.number(props.team.record.wins)}
            </dd>
          </div>
          <div>
            <dt>
              <Trans>Matches won</Trans>
            </dt>
            <dd>{labels.number(props.team.record.matches_won)}</dd>
          </div>
          <div>
            <dt>
              <Trans>Matches lost</Trans>
            </dt>
            <dd>{labels.number(props.team.record.matches_lost)}</dd>
          </div>
        </Facts>
        <Show
          when={props.team.trophies.length}
          fallback={
            <Note>
              <Trans>No trophies yet.</Trans>
            </Note>
          }
        >
          <PeopleList data-testid="team-trophies">
            <For each={props.team.trophies}>
              {(trophy) => (
                <PersonRow>
                  <TrophyMark data-place={trophy.placed}>
                    <Icon name="medal" size={20} />
                  </TrophyMark>
                  <div data-who>
                    <span data-name>
                      <bdi>{trophy.tournament_name || t`Tournament`}</bdi>
                    </span>
                    <span data-sub>
                      {labels.placed(trophy.placed)}
                      <Show when={trophy.server_name}>
                        {" · "}
                        <bdi>{trophy.server_name}</bdi>
                      </Show>
                      <Show when={labels.date(trophy.at)}>
                        {" · "}
                        {labels.date(trophy.at)}
                      </Show>
                    </span>
                  </div>
                </PersonRow>
              )}
            </For>
          </PeopleList>
        </Show>
      </Box>

      <Box data-testid="team-members">
        <h2>
          <Trans>Members</Trans>
        </h2>
        <Show
          when={props.members.length}
          fallback={<Empty>{t`No members yet.`}</Empty>}
        >
          <PeopleList>
            <For each={sortMembers(props.members)}>
              {(member) => {
                const user = () => personOf(client(), member._id.user);
                return (
                  <PersonRow data-member={member._id.user}>
                    <Avatar
                      size={32}
                      src={user()?.avatarURL}
                      fallback={nameOf(user())}
                    />
                    <div data-who>
                      <PersonButton
                        type="button"
                        data-name
                        disabled={!user()}
                        onClick={() =>
                          user() &&
                          openModal({ type: "user_profile", user: user()! })
                        }
                      >
                        <bdi>{nameOf(user())}</bdi>
                      </PersonButton>
                    </div>
                    <Chip data-role={member.role}>
                      <Show when={member.role === "Captain"}>
                        <Icon name="crown" size={14} />
                      </Show>
                      {labels.role(member.role)}
                    </Chip>
                  </PersonRow>
                );
              }}
            </For>
          </PeopleList>
        </Show>
      </Box>
    </>
  );
}

/** A short message and the team's questions; the captain decides */
function ApplyForm(props: {
  team: Team;
  onCancel: () => void;
  onSent: () => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const [message, setMessage] = createSignal("");
  const [answers, setAnswers] = createSignal<string[]>(
    props.team.recruiting.questions.map(() => ""),
  );
  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<unknown>();

  async function send() {
    setBusy(true);
    setError(undefined);
    try {
      await teamApi(client()).apply(props.team._id, {
        message: message().trim() || undefined,
        answers: answers().map((answer) => answer.trim()),
      });
      props.onSent();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Box data-testid="team-apply-form">
      <BoxHead>
        <h2>
          <Trans>Apply to {props.team.name}</Trans>
        </h2>
      </BoxHead>
      <TextField
        label={t`Message (optional)`}
        value={message()}
        maxlength={TEAM_LIMITS.message}
        counter
        autosize
        min-rows={2}
        max-rows={6}
        placeholder={t`Say who you are and what you play.`}
        onInput={(event) => setMessage(event.currentTarget.value)}
        data-testid="team-apply-message"
      />
      <For each={props.team.recruiting.questions}>
        {(question, index) => (
          <TextField
            label={question}
            value={answers()[index()]}
            maxlength={TEAM_LIMITS.answer}
            counter
            required
            onInput={(event) => {
              const next = [...answers()];
              next[index()] = event.currentTarget.value;
              setAnswers(next);
            }}
            data-testid="team-apply-answer"
          />
        )}
      </For>
      <Show when={error()}>
        <TeamProblem error={error()} />
      </Show>
      <Actions>
        <Button
          size="sm"
          variant="filled"
          isDisabled={busy() || answers().some((answer) => !answer.trim())}
          data-testid="team-apply-send"
          onPress={() => void send()}
        >
          <Trans>Send application</Trans>
        </Button>
        <Button size="sm" variant="text" onPress={props.onCancel}>
          <Trans>Cancel</Trans>
        </Button>
      </Actions>
    </Box>
  );
}

/** The banner across the top of the head box, edge to edge */
const Banner = styled("div", {
  base: {
    position: "relative",
    height: "140px",
    margin: "-16px -16px -44px",
    overflow: "hidden",
    borderStartStartRadius: "inherit",
    borderStartEndRadius: "inherit",
    _phone: { height: "100px", marginBlockEnd: "-36px" },
  },
});

/** The logo over the banner's edge, on the box's own colour */
const LogoRing = styled("div", {
  base: {
    position: "relative",
    flexShrink: 0,
    padding: "4px",
    borderRadius: "20px",
    background: "var(--z-box-solid, var(--z-bg-raised))",
    lineHeight: 0,
  },
});

const Identity = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    alignItems: "flex-start",
    gap: "12px",
    minWidth: 0,
    paddingInlineStart: "4px",
    // the words start under the banner; the logo sits over its edge
    "& > div:last-child": {
      display: "flex",
      flexDirection: "column",
      gap: "8px",
      minWidth: 0,
      paddingBlockStart: "50px",
      _phone: { paddingBlockStart: "42px" },
    },
  },
});

const NameLine = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    "--team-tag-space": "0px",
    minWidth: 0,
    "& h2": {
      margin: 0,
      minWidth: 0,
      fontSize: "20px",
      fontWeight: 700,
      lineHeight: "28px",
      overflowWrap: "anywhere",
    },
  },
});

const About = styled("p", {
  base: {
    margin: 0,
    fontSize: "14px",
    lineHeight: "22px",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    color: "var(--z-fg-primary)",
  },
});

const PersonButton = styled("button", {
  base: {
    padding: 0,
    border: 0,
    background: "none",
    font: "inherit",
    textAlign: "start",
    cursor: "pointer",
    borderRadius: "4px",
    _hover: { textDecoration: "underline" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
    _disabled: { cursor: "default", textDecoration: "none" },
  },
});

const TrophyMark = styled("span", {
  base: {
    display: "grid",
    placeItems: "center",
    flex: "none",
    width: "32px",
    height: "32px",
    borderRadius: "var(--z-radius-sm, 8px)",
    background: "var(--z-bg-input)",
    "--z-icon-color": "var(--z-fg-secondary)",
    "&[data-place='1']": { "--z-icon-color": "var(--z-warning)" },
  },
});

/** The facts under the name: role, level, region, members, recruiting */
/** Role and level: part of the row, a row of their own on a phone */
const MetaLead = styled("span", {
  base: {
    display: "contents",
    _phone: {
      display: "flex",
      alignItems: "center",
      flexWrap: "wrap",
      gap: "8px",
      flexBasis: "100%",
    },
  },
});

/** The home server: a chip that opens it for its members */
const HomeChip = styled("a", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    minHeight: "24px",
    paddingInline: "4px 10px",
    borderRadius: "999px",
    border: "1px solid color-mix(in srgb, var(--z-accent) 45%, transparent)",
    background: "color-mix(in srgb, var(--z-accent) 10%, transparent)",
    color: "var(--z-fg-primary)",
    fontSize: "13px",
    fontWeight: 600,
    textDecoration: "none",
    "--z-icon-color": "var(--z-accent)",
    "&[href]": { cursor: "pointer" },
    "&[href]:hover": {
      background: "color-mix(in srgb, var(--z-accent) 18%, transparent)",
    },
    "&:not([href])": { paddingInlineStart: "6px" },
    // a league place: an icon, not a picture, at the start
    "&[data-tone=league]": { paddingInlineStart: "8px" },
    "& img": {
      width: "18px",
      height: "18px",
      borderRadius: "6px",
      objectFit: "cover",
    },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

const Meta = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "8px",
    marginBlockStart: "6px",
  },
});

/** A team without a home server: what it means and, for the captain, the fix */
const HomeMissing = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "8px 12px",
    padding: "10px 12px",
    borderRadius: "var(--z-box-radius, 12px)",
    border:
      "1px solid color-mix(in srgb, var(--z-status-warning, #f0b429) 45%, transparent)",
    background:
      "color-mix(in srgb, var(--z-status-warning, #f0b429) 10%, transparent)",
    fontSize: "14px",
    color: "var(--z-fg-primary)",
    "& > span": { flex: "1 1 220px", minWidth: 0 },
    "& .z-icon": { "--z-icon-color": "var(--z-status-warning, #f0b429)" },
  },
});
