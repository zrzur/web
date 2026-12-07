import {
  type JSX,
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createSignal,
  on,
  onMount,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { API } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import {
  type Listing,
  ListingCard,
  PrimaryButton,
} from "@revolt/app/interface/discover";
import { useClient } from "@revolt/client";
import {
  type Team,
  type TeamRequest,
  TEAM_LANGUAGES,
  TEAM_REGIONS,
  teamApi,
  teamLimits,
} from "@revolt/client/teams";
import { useNavigate } from "@revolt/routing";
import { Button, FloatingSelect, MenuItem, TextField } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { useTeamLabels } from "./labels";
import { Empty, Loading, Note, TeamProblem } from "./parts";

/** A team as a Discover card: logo, banner, games as tags, its members */
export function teamListing(team: Team): Listing {
  const file = (value: Team["logo"], tag: string) =>
    !value
      ? undefined
      : ((typeof value === "string"
          ? { _id: value, tag }
          : { tag, ...value }) as unknown as API.File);
  return {
    kind: "servers",
    id: team._id,
    name: team.name,
    description: team.recruiting.note || team.description,
    icon: file(team.logo, "icons"),
    // the banner is a paid look: it pauses while the captain has no Plus
    banner: teamLimits(team).banner ? file(team.banner, "banners") : undefined,
    verified: false,
    featured: false,
    tags: team.games,
    language: team.languages[0],
    count: team.member_count ?? 0,
  };
}

/** Highlighted teams (the captain's Plus) first, the rest as they came */
export function recruitingOrder(teams: Team[]) {
  return [
    ...teams.filter((team) => team.featured),
    ...teams.filter((team) => !team.featured),
  ];
}

/** Where the reader stands with a team on Discover */
export type TeamStanding = "member" | "applied" | "invited" | "none";

/**
 * Your own state with a team: Discover lists only `chat` for the teams you
 * are in (the server's rule), the captain is on the team itself, and your
 * pending requests say the rest
 */
export function teamStanding(
  team: Pick<Team, "_id" | "captain" | "chat">,
  me: string | undefined,
  requests: Pick<TeamRequest, "team" | "kind" | "status">[],
): TeamStanding {
  if (team.chat || (me && team.captain === me)) return "member";
  const pending = requests.filter(
    (request) => request.team === team._id && request.status === "Pending",
  );
  if (pending.some((request) => request.kind === "Invite")) return "invited";
  if (pending.some((request) => request.kind === "Application"))
    return "applied";
  return "none";
}

/**
 * Discover's Teams tab (proposal 0008): "Recruiting now", the teams open
 * for applications, filtered by game, region and language. The cards are
 * Discover's own; a card opens the team's page, where one applies.
 */
export function TeamsDiscover(props: {
  /** Discover's grid of cards */
  Grid: (props: { children: JSX.Element }) => JSX.Element;
  /** Discover's results heading */
  Head: (props: { children: JSX.Element }) => JSX.Element;
}) {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const labels = useTeamLabels();

  const [game, setGame] = createSignal("");
  const [region, setRegion] = createSignal("");
  const [language, setLanguage] = createSignal("");
  const [teams, setTeams] = createSignal<Team[]>();
  const [next, setNext] = createSignal<string>();
  const [loadingMore, setLoadingMore] = createSignal(false);
  const [error, setError] = createSignal<unknown>();

  let latest = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const filters = () => ({
    game: game().trim() || undefined,
    region: region() || undefined,
    language: language() || undefined,
  });

  async function load(after?: string) {
    const ask = ++latest;
    if (after) setLoadingMore(true);
    try {
      const page = await teamApi(client()).discover({ ...filters(), after });
      if (ask !== latest) return;
      setTeams(
        after
          ? [...(teams() ?? []), ...page.teams]
          : recruitingOrder(page.teams),
      );
      setNext(page.next);
      setError(undefined);
    } catch (err) {
      if (ask === latest) {
        setError(err);
        setTeams((current) => current ?? []);
      }
    } finally {
      setLoadingMore(false);
    }
  }

  // the game is typed: ask after a pause; the lists ask at once
  createEffect(
    on([region, language], () => {
      clearTimeout(timer);
      void load();
    }),
  );
  createEffect(
    on(
      game,
      () => {
        clearTimeout(timer);
        timer = setTimeout(() => void load(), 350);
      },
      { defer: true },
    ),
  );

  // your invites and applications, so a card shows where you stand
  const [mine, setMine] = createSignal<TeamRequest[]>([]);
  onMount(() =>
    teamApi(client())
      .myRequests()
      .then(setMine)
      .catch(() => undefined),
  );
  const standing = (team: Team) =>
    teamStanding(team, client().user?.id, mine());

  const open = (team: Team) => navigate(`/team/${team._id}`);

  return (
    <>
      <props.Head>
        <div>
          <h2 tabIndex={-1} data-view-heading>
            <Trans>Recruiting now</Trans>
          </h2>
          <Note>
            <Trans>Teams looking for players. Open one to apply.</Trans>
          </Note>
        </div>
        <Button
          size="sm"
          variant="tonal"
          data-testid="discover-my-teams"
          onPress={() => navigate("/teams")}
        >
          <Icon name="users-three" size={16} />
          <Trans>My teams</Trans>
        </Button>
      </props.Head>

      <Filters role="search" aria-label={t`Filter teams`}>
        <TextField
          aria-label={t`Game`}
          value={game()}
          placeholder={t`Game`}
          maxlength={48}
          onInput={(event) => setGame(event.currentTarget.value)}
          data-testid="discover-team-game"
        />
        <FloatingSelect
          aria-label={t`Region`}
          value={region()}
          onChange={(event) => setRegion(event.currentTarget.value)}
          data-testid="discover-team-region"
        >
          <MenuItem value="">{t`Any region`}</MenuItem>
          <For each={TEAM_REGIONS.filter((value) => value !== "All")}>
            {(value) => (
              <MenuItem value={value}>{labels.region(value)}</MenuItem>
            )}
          </For>
        </FloatingSelect>
        <FloatingSelect
          aria-label={t`Language`}
          value={language()}
          onChange={(event) => setLanguage(event.currentTarget.value)}
          data-testid="discover-team-language"
        >
          <MenuItem value="">{t`Any language`}</MenuItem>
          <For each={TEAM_LANGUAGES}>
            {(code) => (
              <MenuItem value={code}>{labels.language(code)}</MenuItem>
            )}
          </For>
        </FloatingSelect>
      </Filters>

      <Switch>
        <Match when={error() && !teams()?.length}>
          <TeamProblem error={error()} />
        </Match>
        <Match when={!teams()}>
          <Loading />
        </Match>
        <Match when={!teams()!.length}>
          <Empty testId="discover-teams-empty">
            <Show
              when={game() || region() || language()}
              fallback={<Trans>No team is recruiting right now.</Trans>}
            >
              <Trans>No team matches these filters.</Trans>
            </Show>
          </Empty>
        </Match>
        <Match when>
          <props.Grid>
            <For each={teams()}>
              {(team) => (
                <ListingCard
                  listing={teamListing(team)}
                  testId={team.featured ? "discover-team-featured" : undefined}
                  onOpen={() => open(team)}
                  action={
                    <PrimaryButton
                      type="button"
                      data-variant="secondary"
                      data-standing={standing(team)}
                      onClick={(event) => {
                        event.stopPropagation();
                        open(team);
                      }}
                    >
                      <Switch fallback={<Trans>Apply to join</Trans>}>
                        <Match when={standing(team) === "member"}>
                          {/* as a server you are in: you go to it */}
                          <Trans>Visit</Trans>
                        </Match>
                        <Match when={standing(team) === "invited"}>
                          <Trans>Join</Trans>
                        </Match>
                        <Match when={standing(team) === "applied"}>
                          <Trans>Application sent</Trans>
                        </Match>
                      </Switch>
                    </PrimaryButton>
                  }
                />
              )}
            </For>
          </props.Grid>
          <Show when={next()}>
            <MoreRow>
              <Button
                size="sm"
                variant="tonal"
                isDisabled={loadingMore()}
                onPress={() => void load(next())}
              >
                <Trans>Load more</Trans>
              </Button>
            </MoreRow>
          </Show>
        </Match>
      </Switch>
    </>
  );
}

const Filters = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 2fr) repeat(2, minmax(0, 1fr))",
    gap: "8px",
    alignItems: "end",
    marginBlockEnd: "8px",
    _phone: { gridTemplateColumns: "minmax(0, 1fr)" },
  },
});

const MoreRow = styled("div", {
  base: {
    display: "flex",
    justifyContent: "center",
    paddingBlock: "16px",
  },
});
