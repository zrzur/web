import {
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createResource,
  createSignal,
  on,
  onCleanup,
} from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useApi, useClient, useClientLifecycle } from "@revolt/client";
import { useInstance } from "@revolt/instance";
import { useNavigate, useParams } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Button } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { ArchivedStandings } from "./Archived";
import { Bracket } from "./Bracket";
import { ChampionTile, finalOf } from "./ChampionTile";
import { GameArt, gameName } from "./GameArt";
import { useTournamentLabels } from "./labels";
import { Box, EmptyState, Facts, Note, StatusChip } from "./parts";
import {
  type Participant,
  type PublicTournament,
  fileUrl,
  publicCalendarPath,
} from "./tournamentApi";
import { MoreFacts } from "./TournamentExtras";
import { hasFinal, placesTaken } from "./tournamentRules";

/**
 * Places taken, counted as the tournament page counts them: the waitlist
 * is not a place ("5 of 4" was shown)
 */
const taken = (value: PublicTournament) =>
  value.tournament.participant_count ??
  placesTaken(value.entries as unknown as Participant[]);
/** The waitlist: a count on public pages (its entries are not listed) */
const waiting = (value: PublicTournament) =>
  value.waitlisted ??
  value.entries.filter((entry) => entry.status === "Waitlisted").length;

/** How often a live bracket asks again (ms) */
const REFRESH = 30_000;

/**
 * The read-only page of a public tournament (`/t/<id>`): the bracket or
 * the table, the champion and the dates in the viewer's time zone. It
 * works signed out (nothing about members, only entry names); a member of
 * the server goes to the tournament in the app instead.
 */
export function PublicTournamentPage() {
  const params = useParams();
  const api = useApi();
  const client = useClient();
  const navigate = useNavigate();
  const state = useState();
  const instance = useInstance();
  const labels = useTournamentLabels();
  const { t } = useLingui();
  const { isLoggedIn } = useClientLifecycle();

  const [data, { refetch }] = createResource(
    () => params.id,
    (id) =>
      api.raw<PublicTournament>(
        "get",
        `/discover/tournaments/${encodeURIComponent(id)}`,
        undefined,
        { anonymous: true },
      ),
  );

  // the last good answer: a failed background refresh keeps it on screen
  const [last, setLast] = createSignal<PublicTournament>();
  createEffect(
    on(
      () => params.id,
      () => setLast(undefined),
      { defer: true },
    ),
  );
  createEffect(() => {
    if (!data.error && data()) setLast(data());
  });

  /** The answer; undefined while loading or after a refusal (never throws) */
  const loaded = () => (data.error ? last() : (data() ?? last()));

  // a member of the server sees the whole tournament in the app
  createEffect(
    on([loaded, isLoggedIn], ([value, signedIn]) => {
      if (!value || !signedIn) return;
      const server = value.tournament.server;
      if (client()?.servers.get(server))
        navigate(`/server/${server}/tournaments/${value.tournament._id}`, {
          replace: true,
        });
    }),
  );

  // a live bracket keeps up by itself
  const timer = setInterval(() => {
    if (loaded()?.tournament.status === "Running" && !data.loading)
      void refetch();
  }, REFRESH);
  onCleanup(() => clearInterval(timer));

  const names = createMemo(
    () => new Map((loaded()?.entries ?? []).map((e) => [e._id, e.name])),
  );
  const name = (id?: string | null) =>
    id ? (names().get(id) ?? t`Unknown entry`) : t`To be decided`;
  const tournament = () => loaded()?.tournament;
  /** The server's own icon; without one, the game's art */
  const icon = () => fileUrl(instance.mediaUrl, loaded()?.server_icon, "icons");
  const calendar = () =>
    tournament() &&
    !["Finished", "Cancelled"].includes(tournament()!.status) &&
    `${api.baseURL}${publicCalendarPath(tournament()!._id)}`;

  /** The calendar file, fetched as a download like the app's button does */
  function download(href: string, title: string) {
    const link = document.createElement("a");
    link.href = href;
    link.download = `${title}.ics`;
    link.click();
  }

  /** After signing in the app comes back to this page */
  function signIn() {
    state.layout.setNextPath(location.pathname);
    navigate("/login");
  }

  return (
    <Shell data-testid="public-tournament">
      <Switch>
        <Match when={data.error && !last()}>
          <EmptyState
            data-testid="public-tournament-missing"
            icon="trophy"
            title={t`This tournament can't be shown`}
            hint={t`It may have been removed, or it is only for the members of its server.`}
          >
            <Button size="sm" variant="tonal" onPress={() => void refetch()}>
              <Trans>Try again</Trans>
            </Button>
          </EmptyState>
        </Match>
        <Match when={loaded()}>
          {(value) => (
            <>
              <Hero>
                <GameArt
                  tournament={value().tournament}
                  size={72}
                  radius="14px"
                />
                <div>
                  <Server>
                    <Show when={icon()}>
                      {(src) => (
                        <Logo aria-hidden="true">
                          <img src={src()} alt="" />
                        </Logo>
                      )}
                    </Show>
                    <bdi>{value().server_name}</bdi>
                  </Server>
                  <h1>
                    <bdi>{value().tournament.name}</bdi>
                  </h1>
                  <Line>
                    <StatusChip
                      status={value().tournament.status}
                      label={labels.status(value().tournament.status)}
                    />
                    <span dir="auto">{gameName(value().tournament)}</span>
                  </Line>
                </div>
              </Hero>

              <Show when={value().tournament.champion}>
                {(id) => (
                  <ChampionTile
                    data-testid="public-champion"
                    name={name(id())}
                    final={finalOf(value().tournament, value().matches, name)}
                    prize={value().tournament.prize}
                  />
                )}
              </Show>

              <Box>
                <PublicFacts>
                  <div>
                    <dt>{t`Starts`}</dt>
                    <dd>
                      {labels.when(value().tournament.starts_at, true)}
                      <small>{labels.zone()}</small>
                    </dd>
                  </div>
                  <div>
                    <dt>{t`Registration`}</dt>
                    <dd>
                      {labels.range(
                        value().tournament.registration_opens_at,
                        value().tournament.registration_closes_at,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>{t`Places`}</dt>
                    <dd data-testid="public-places">
                      {t`${labels.number(taken(value()))} of ${labels.number(value().tournament.max_participants)}`}
                      <Show when={waiting(value())}>
                        {" · "}
                        {plural(waiting(value()), {
                          one: "# waiting",
                          other: "# waiting",
                        })}
                      </Show>
                    </dd>
                  </div>
                  <div>
                    <dt>{t`Format`}</dt>
                    <dd>{labels.format(value().tournament.format)}</dd>
                  </div>
                  <div>
                    <dt>{t`Entries`}</dt>
                    <dd>
                      {value().tournament.team_size > 1
                        ? t`Teams of ${value().tournament.team_size}`
                        : t`Solo`}
                    </dd>
                  </div>
                  <div>
                    <dt>{t`Matches`}</dt>
                    <dd data-testid="public-best-of">
                      {t`Best of ${value().tournament.best_of.default}`}
                      <Show
                        when={
                          value().tournament.best_of.final &&
                          hasFinal(value().tournament.format) &&
                          value().tournament.best_of.final !==
                            value().tournament.best_of.default
                        }
                      >
                        {/* as in the app: the final's own line */}
                        <small data-line="">
                          {t`Final: best of ${value().tournament.best_of.final!}`}
                        </small>
                      </Show>
                    </dd>
                  </div>
                  <div>
                    <dt>{t`Region`}</dt>
                    <dd>{labels.region(value().tournament.region)}</dd>
                  </div>
                  <MoreFacts tournament={value().tournament} />
                  <Show when={value().tournament.prize}>
                    <div>
                      <dt>{t`Prize`}</dt>
                      <dd>
                        <bdi>{value().tournament.prize}</bdi>
                      </dd>
                    </div>
                  </Show>
                </PublicFacts>
                <Show when={calendar()}>
                  {(href) => (
                    <Line data-calendar={href()}>
                      <Button
                        size="sm"
                        variant="tonal"
                        data-testid="public-calendar"
                        onPress={() =>
                          download(href(), value().tournament.name)
                        }
                      >
                        <Icon name="calendar" size={16} />
                        <Trans>Add to calendar</Trans>
                      </Button>
                    </Line>
                  )}
                </Show>
              </Box>

              {/* an archived tournament (proposal 0007) kept its standings,
                  not its matches */}
              <Show
                when={!value().tournament.archived}
                fallback={
                  <ArchivedStandings
                    tournament={{ ...value().tournament, mvp: undefined }}
                    participants={value().entries as unknown as Participant[]}
                    standings={
                      value().standings?.length
                        ? value().standings
                        : (value().tournament.final_standings ?? [])
                    }
                    name={name}
                    userName={() => ""}
                  />
                }
              >
                <Box>
                  <h2>
                    {value().tournament.format === "RoundRobin"
                      ? t`Standings`
                      : t`Bracket`}
                  </h2>
                  <Bracket
                    tournament={value().tournament}
                    matches={value().matches}
                    standings={value().standings}
                    name={name}
                    seedOf={(id) =>
                      value().entries.find((e) => e._id === id)?.seed
                    }
                  />
                </Box>
              </Show>

              <Row>
                <Show
                  when={isLoggedIn()}
                  fallback={
                    <>
                      <Note>
                        <Trans>Sign in and join the server to take part.</Trans>
                      </Note>
                      <Button
                        size="sm"
                        variant="filled"
                        onPress={signIn}
                        data-testid="public-sign-in"
                      >
                        <Trans>Sign in</Trans>
                      </Button>
                    </>
                  }
                >
                  <Button
                    size="sm"
                    variant="tonal"
                    onPress={() => navigate("/discover/tournaments")}
                  >
                    <Trans>More tournaments</Trans>
                  </Button>
                </Show>
              </Row>
            </>
          )}
        </Match>
        <Match when={data.loading}>
          <Note aria-busy="true">…</Note>
        </Match>
      </Switch>
    </Shell>
  );
}

const Shell = styled("main", {
  base: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    width: "100%",
    maxWidth: "1100px",
    minHeight: "100dvh",
    marginInline: "auto",
    padding: "32px 16px 64px",
    color: "var(--z-fg-primary)",
    background: "var(--z-bg-chat)",
    _phone: {
      padding: "16px 12px calc(96px + var(--z-safe-bottom, 0px))",
    },
  },
});

const Hero = styled("header", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "16px",
    minWidth: 0,
    "& > div": {
      minWidth: 0,
      display: "flex",
      flexDirection: "column",
      gap: "4px",
    },
    "& h1": {
      margin: 0,
      fontSize: "24px",
      lineHeight: "32px",
      fontWeight: 700,
      overflowWrap: "anywhere",
    },
    _phone: { "& h1": { fontSize: "20px", lineHeight: "28px" } },
  },
});

/** The server's own icon, by its name */
const Logo = styled("span", {
  base: {
    flex: "none",
    width: "20px",
    height: "20px",
    borderRadius: "6px",
    overflow: "hidden",
    "& img": { width: "100%", height: "100%", objectFit: "cover" },
  },
});

const Server = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
  },
});

const Line = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "8px 12px",
    fontSize: "14px",
    "& small": { fontSize: "12px", color: "var(--z-fg-muted)" },
  },
});

const Row = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "flex-end",
    flexWrap: "wrap",
    gap: "8px 12px",
  },
});

/** The app's facts grid: four columns, two on a phone, as in the app */
const PublicFacts = styled(Facts, {
  base: {
    gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
    _phone: { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
  },
});
