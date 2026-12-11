import {
  type JSX,
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createSignal,
  on,
} from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  type LeagueRow,
  type LeagueSeason,
  type LeagueState,
  LEAGUE_FULL_POINTS_ENTRIES,
  LEAGUE_STATES,
  leagueApi,
  leagueGameArt,
  leaguesAvailable,
} from "@revolt/client/leagues";
import { teamFileUrl } from "@revolt/client/teams";
import { useNavigate, useParams } from "@revolt/routing";
import { Button, Header } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { useTeamLabels } from "@revolt/app/interface/teams/labels";
import {
  BackLink,
  Body,
  Box,
  BoxHead,
  Chip,
  Empty,
  Loading,
  Note,
  Page,
  Tabs,
  TeamLogo,
  TeamProblem,
  Title,
} from "@revolt/app/interface/teams/parts";

import { GameArt } from "../tournaments/GameArt";

const PAGE = 50;

/** A season's state in the reader's language */
export function useLeagueLabels() {
  const { t } = useLingui();
  const labels = useTeamLabels();
  const state = (value: LeagueState) =>
    ({
      Upcoming: t({ message: "Upcoming", context: "league season" }),
      Active: t({ message: "Active", context: "league season" }),
      Closed: t({ message: "Finished", context: "league season" }),
    })[value] ?? value;
  /** "#3": a team's rank */
  const rank = (value: number) => `#${labels.number(value)}`;
  return { ...labels, state, rank };
}

/**
 * Leagues (proposal 0030), under the app's own pages:
 *   /leagues            the seasons: active, upcoming, finished
 *   /leagues/<season>   a season's table and how its points work
 */
export function LeaguesRoute() {
  const params = useParams();
  const client = useClient();
  return (
    <Switch>
      <Match when={!leaguesAvailable(client())}>
        <LeaguesFrame>
          <Empty testId="leagues-off">
            <Trans>Leagues aren't available here.</Trans>
          </Empty>
        </LeaguesFrame>
      </Match>
      <Match when={params.season}>
        <SeasonPage season={params.season!} />
      </Match>
      <Match when>
        <SeasonList />
      </Match>
    </Switch>
  );
}

function LeaguesFrame(props: {
  children: JSX.Element;
  title?: string;
  back?: boolean;
}) {
  const { t } = useLingui();
  const navigate = useNavigate();
  return (
    <Page data-testid="leagues">
      <Header placement="primary">
        <Title>
          <Show when={props.back}>
            <BackLink
              href="/leagues"
              aria-label={t`Back to leagues`}
              onClick={(event) => {
                event.preventDefault();
                navigate("/leagues");
              }}
            >
              <Icon name="arrow-left" size={20} />
            </BackLink>
          </Show>
          <Icon name="medal" size={20} />
          <h1 dir="auto">{props.title ?? t`Leagues`}</h1>
        </Title>
      </Header>
      <Body>{props.children}</Body>
    </Page>
  );
}

/** The seasons, by state */
function SeasonList() {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const labels = useLeagueLabels();
  const [state, setState] = createSignal<LeagueState>("Active");
  const [seasons, setSeasons] = createSignal<LeagueSeason[]>();
  const [failed, setFailed] = createSignal<unknown>();

  let latest = 0;
  createEffect(
    on(state, (wanted) => {
      const ask = ++latest;
      setSeasons(undefined);
      leagueApi(client())
        .list({ state: wanted })
        .then((list) => {
          if (ask !== latest) return;
          setSeasons(list);
          setFailed(undefined);
        })
        .catch((error) => ask === latest && setFailed(error));
    }),
  );

  return (
    <LeaguesFrame>
      <Intro>
        <Trans>
          Teams earn ranking points from their places in public tournaments.
          Each season is one game in one region.
        </Trans>
      </Intro>
      <Tabs role="tablist" aria-label={t`Seasons`}>
        <For each={LEAGUE_STATES}>
          {(value) => (
            <button
              type="button"
              role="tab"
              aria-selected={state() === value}
              data-testid={`leagues-tab-${value}`}
              onClick={() => setState(value)}
            >
              {labels.state(value)}
            </button>
          )}
        </For>
      </Tabs>
      <Switch>
        <Match when={failed()}>
          <TeamProblem error={failed()} />
        </Match>
        <Match when={!seasons()}>
          <Loading />
        </Match>
        <Match when={seasons()!.length === 0}>
          <Empty testId="leagues-empty">
            <Switch>
              <Match when={state() === "Active"}>
                <Trans>No season is running right now.</Trans>
              </Match>
              <Match when={state() === "Upcoming"}>
                <Trans>No season is planned yet.</Trans>
              </Match>
              <Match when>
                <Trans>No season has finished yet.</Trans>
              </Match>
            </Switch>
          </Empty>
        </Match>
        <Match when>
          <SeasonCards>
            <For each={seasons()}>
              {(season) => (
                <li>
                  <a
                    href={`/leagues/${season._id}`}
                    data-testid="league-season"
                    onClick={(event) => {
                      event.preventDefault();
                      navigate(`/leagues/${season._id}`);
                    }}
                  >
                    <GameArt
                      tournament={leagueGameArt(season.game)}
                      size={48}
                    />
                    <div>
                      <strong dir="auto">{season.name}</strong>
                      <span>
                        <bdi>{season.game.name}</bdi> ·{" "}
                        {labels.region(season.region)}
                      </span>
                      <span>
                        {labels.date(season.starts_at)} –{" "}
                        {labels.date(season.ends_at)}
                      </span>
                    </div>
                    <Chip
                      data-tone={season.state === "Active" ? "open" : undefined}
                    >
                      {labels.state(season.state)}
                    </Chip>
                    <Icon name="caret-right" size={16} />
                  </a>
                </li>
              )}
            </For>
          </SeasonCards>
        </Match>
      </Switch>
    </LeaguesFrame>
  );
}

/** One season: its table, how points work, its prizes */
function SeasonPage(props: { season: string }) {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const labels = useLeagueLabels();
  const [season, setSeason] = createSignal<LeagueSeason>();
  const [rows, setRows] = createSignal<LeagueRow[]>([]);
  const [total, setTotal] = createSignal(0);
  const [failed, setFailed] = createSignal<unknown>();
  const [more, setMore] = createSignal(false);

  let latest = 0;
  createEffect(
    on(
      () => props.season,
      (id) => {
        const ask = ++latest;
        setSeason(undefined);
        setRows([]);
        leagueApi(client())
          .table(id, PAGE, 0)
          .then((table) => {
            if (ask !== latest) return;
            setSeason(table.season);
            setRows(table.rows);
            setTotal(table.total);
            setFailed(undefined);
          })
          .catch((error) => ask === latest && setFailed(error));
      },
    ),
  );

  async function showMore() {
    setMore(true);
    try {
      const page = await leagueApi(client()).table(
        props.season,
        PAGE,
        rows().length,
      );
      setRows([...rows(), ...page.rows]);
      setTotal(page.total);
    } catch (error) {
      setFailed(error);
    } finally {
      setMore(false);
    }
  }

  const logo = (row: LeagueRow) =>
    teamFileUrl(
      client().configuration?.features.autumn.url,
      row.team.logo,
      "icons",
    );
  const points = () => season()?.points;
  const tiers = () => {
    const p = points();
    if (!p) return [];
    return [
      { place: t`1st place`, value: p.first },
      { place: t`2nd place`, value: p.second },
      { place: t`3rd and 4th`, value: p.top4 },
      { place: t`5th to 8th`, value: p.top8 },
      { place: t`Took part`, value: p.played },
    ];
  };

  return (
    <LeaguesFrame title={season()?.name} back>
      <Switch>
        <Match when={failed()}>
          <TeamProblem error={failed()} />
        </Match>
        <Match when={!season()}>
          <Loading />
        </Match>
        <Match when={season()}>
          <Box data-testid="league-head">
            <SeasonHead>
              <GameArt
                tournament={leagueGameArt(season()!.game)}
                size={64}
                radius="14px"
              />
              <div>
                <h2 dir="auto" data-testid="league-name">
                  {season()!.name}
                </h2>
                <ChipRow>
                  <Chip
                    data-tone={
                      season()!.state === "Active" ? "open" : undefined
                    }
                    data-testid="league-state"
                  >
                    {labels.state(season()!.state)}
                  </Chip>
                  <Chip>
                    <Icon name="game-controller" size={14} />
                    <bdi>{season()!.game.name}</bdi>
                  </Chip>
                  <Chip>
                    <Icon name="globe" size={14} />
                    {labels.region(season()!.region)}
                  </Chip>
                  <Chip>
                    <Icon name="calendar" size={14} />
                    {labels.date(season()!.starts_at)} –{" "}
                    {labels.date(season()!.ends_at)}
                  </Chip>
                </ChipRow>
              </div>
            </SeasonHead>
          </Box>

          <Box data-testid="league-table">
            <BoxHead>
              <h2>
                <Show
                  when={season()!.state === "Closed"}
                  fallback={<Trans>Standings</Trans>}
                >
                  <Trans>Final standings</Trans>
                </Show>
              </h2>
              <Show when={total() > 0}>
                <Note>
                  {t`${plural(total(), { one: "# team", other: "# teams" })}`}
                </Note>
              </Show>
            </BoxHead>
            <Show
              when={rows().length}
              fallback={
                <Empty testId="league-table-empty">
                  <Trans>
                    No team has points yet. Points come when a public tournament
                    of this game ends.
                  </Trans>
                </Empty>
              }
            >
              <TableScroll>
                <Table>
                  <thead>
                    <tr>
                      <th scope="col" data-rank>
                        #
                      </th>
                      <th scope="col" data-name>
                        <Trans>Team</Trans>
                      </th>
                      <th scope="col">
                        <Trans>Points</Trans>
                      </th>
                      <th scope="col" title={t`Tournaments played this season`}>
                        {t({ message: "Played", context: "league table" })}
                      </th>
                      <th scope="col">
                        <Trans>Titles</Trans>
                      </th>
                      <th scope="col" title={t`Places 1 to 4`}>
                        <Trans>Top 4</Trans>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={rows()}>
                      {(row) => (
                        <tr
                          data-testid="league-row"
                          data-podium={row.rank <= 3 ? row.rank : undefined}
                        >
                          <td data-rank>{labels.number(row.rank)}</td>
                          <th scope="row">
                            <a
                              href={`/team/${row.team._id}`}
                              onClick={(event) => {
                                event.preventDefault();
                                navigate(`/team/${row.team._id}`);
                              }}
                            >
                              <TeamLogo
                                url={logo(row)}
                                name={row.team.name}
                                size={24}
                              />
                              <bdi>{row.team.name}</bdi>
                              <TagText>{row.team.tag}</TagText>
                            </a>
                          </th>
                          <td data-points>{labels.number(row.points)}</td>
                          <td>{labels.number(row.played)}</td>
                          <td>{labels.number(row.titles)}</td>
                          <td>{labels.number(row.top4)}</td>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </Table>
              </TableScroll>
              <Show when={rows().length < total()}>
                <Button
                  size="sm"
                  variant="tonal"
                  isDisabled={more()}
                  onPress={() => void showMore()}
                >
                  <Trans>Show more</Trans>
                </Button>
              </Show>
            </Show>
          </Box>

          <Columns>
            <Box data-testid="league-rules">
              <BoxHead>
                <Icon name="list-numbers" size={18} />
                <h2>
                  <Trans>How points work</Trans>
                </h2>
              </BoxHead>
              <PointList>
                <For each={tiers()}>
                  {(tier) => (
                    <li>
                      <span>{tier.place}</span>
                      <strong>
                        {t`${plural(tier.value, { one: "# point", other: "# points" })}`}
                      </strong>
                    </li>
                  )}
                </For>
              </PointList>
              <Rules>
                <li>
                  {t`A team's best ${plural(season()!.best_results, { one: "# result counts", other: "# results count" })}, at most ${season()!.per_server} from one server.`}
                </li>
                <li>
                  {t`A tournament counts when it is public, of this game and region, and has at least ${season()!.min_entries} Zrzur teams.`}
                </li>
                <li>
                  {t`With fewer than ${LEAGUE_FULL_POINTS_ENTRIES} teams, a tournament gives half points.`}
                </li>
                <li>
                  <Trans>
                    Level teams are ordered by titles, then by top-4 places.
                  </Trans>
                </li>
              </Rules>
            </Box>

            <Box data-testid="league-prizes">
              <BoxHead>
                <Icon name="gift" size={18} />
                <h2>
                  <Trans>Prizes</Trans>
                </h2>
              </BoxHead>
              <Show
                when={season()!.prizes.length}
                fallback={
                  <Note>
                    <Trans>This season has no prizes.</Trans>
                  </Note>
                }
              >
                <PointList>
                  <For each={season()!.prizes}>
                    {(prize) => (
                      <li>
                        <span>
                          {prize.from === prize.to
                            ? labels.rank(prize.from)
                            : `${labels.rank(prize.from)} – ${labels.rank(prize.to)}`}
                        </span>
                        <strong dir="auto">
                          {prize.wings
                            ? t`${plural(prize.wings, { one: "# Wing", other: "# Wings" })}`
                            : (prize.note ?? t`To be announced`)}
                        </strong>
                      </li>
                    )}
                  </For>
                </PointList>
                <Note data-testid="league-prizes-note">
                  <Trans>
                    Prizes are not decided yet. Nothing is paid out for now.
                  </Trans>
                </Note>
              </Show>
            </Box>
          </Columns>
        </Match>
      </Switch>
    </LeaguesFrame>
  );
}

const Intro = styled("p", {
  base: {
    margin: 0,
    fontSize: "14px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
  },
});

const SeasonCards = styled("ul", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    margin: 0,
    padding: 0,
    listStyle: "none",
    "& a": {
      display: "flex",
      alignItems: "center",
      gap: "12px",
      minHeight: "44px",
      padding: "12px 16px",
      borderRadius: "var(--z-box-radius)",
      border: "var(--z-box-border)",
      background: "var(--z-box-bg)",
      color: "var(--z-fg-primary)",
      textDecoration: "none",
      "--z-icon-color": "var(--z-fg-muted)",
      _hover: { background: "var(--z-nav-hover)" },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "2px",
      },
      "& > div": {
        flex: 1,
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
        gap: "2px",
      },
      "& strong": {
        fontSize: "15px",
        fontWeight: 650,
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      },
      "& span": { fontSize: "13px", color: "var(--z-fg-secondary)" },
    },
  },
});

const SeasonHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
    "& > div": {
      display: "flex",
      flexDirection: "column",
      gap: "8px",
      minWidth: 0,
    },
    "& h2": { margin: 0, fontSize: "20px", fontWeight: 700 },
  },
});

const ChipRow = styled("div", {
  base: { display: "flex", flexWrap: "wrap", gap: "6px" },
});

const TableScroll = styled("div", {
  base: { overflowX: "auto", marginInline: "-4px", paddingInline: "4px" },
});

/** As a tournament's standings (Bracket.tsx), with the podium marked */
const Table = styled("table", {
  base: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: "13px",
    fontVariantNumeric: "tabular-nums",
    "& th, & td": {
      paddingBlock: "8px",
      paddingInline: "10px",
      textAlign: "center",
      borderBottom: "1px solid var(--z-border-subtle)",
      whiteSpace: "nowrap",
    },
    "& thead th": {
      fontSize: "12px",
      fontWeight: 650,
      color: "var(--z-fg-muted)",
    },
    "& [data-rank]": { width: "40px" },
    "& thead th[data-name]": { textAlign: "start" },
    "& tbody th": {
      textAlign: "start",
      fontWeight: 600,
      maxWidth: "320px",
    },
    "& tbody th a": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      maxWidth: "100%",
      color: "inherit",
      textDecoration: "none",
      "& bdi": { overflow: "hidden", textOverflow: "ellipsis" },
      _hover: { textDecoration: "underline" },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        borderRadius: "4px",
      },
    },
    "& td[data-points]": { fontWeight: 700, color: "var(--z-fg-primary)" },
    "& tr[data-podium] td:first-child": {
      borderInlineStart: "3px solid var(--z-accent)",
      fontWeight: 700,
    },
    "& tbody tr:last-child > *": { borderBottom: 0 },
    // on a phone every column fits: tighter cells, no tag beside the name
    "@media (max-width: 560px)": {
      "& th, & td": { paddingInline: "6px" },
      "& [data-rank]": { width: "28px" },
      "& tbody th": { maxWidth: "128px" },
      "& tbody th a > span:last-child": { display: "none" },
    },
  },
});

const TagText = styled("span", {
  base: {
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--z-fg-muted)",
  },
});

const Columns = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
    gap: "20px",
  },
});

const PointList = styled("ul", {
  base: {
    display: "flex",
    flexDirection: "column",
    margin: 0,
    padding: 0,
    listStyle: "none",
    "& li": {
      display: "flex",
      justifyContent: "space-between",
      gap: "12px",
      paddingBlock: "6px",
      borderBottom: "1px solid var(--z-border-subtle)",
      fontSize: "14px",
      fontVariantNumeric: "tabular-nums",
    },
    "& li:last-child": { borderBottom: 0 },
    "& span": { color: "var(--z-fg-secondary)" },
  },
});

const Rules = styled("ul", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    margin: 0,
    marginTop: "10px",
    padding: 0,
    listStyle: "none",
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-secondary)",
  },
});
