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
import { GameArt, gameName } from "./GameArt";
import { useTournamentLabels } from "./labels";
import { Box, Facts, Note, StatusChip } from "./parts";
import {
  type Participant,
  type PublicTournament,
  fileUrl,
  publicCalendarPath,
} from "./tournamentApi";
import { MoreFacts } from "./TournamentExtras";
import { placesTaken } from "./tournamentRules";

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

  /** After signing in the app comes back to this page */
  function signIn() {
    state.layout.setNextPath(location.pathname);
    navigate("/login");
  }

  return (
    <Shell data-testid="public-tournament">
      <Switch>
        <Match when={data.error && !last()}>
          <Empty data-testid="public-tournament-missing">
            <Icon name="trophy" size={32} />
            <h1>
              <Trans>This tournament can't be shown</Trans>
            </h1>
            <Note>
              <Trans>
                It may have been removed, or it is only for the members of its
                server.
              </Trans>
            </Note>
            <Button size="sm" variant="tonal" onPress={() => void refetch()}>
              <Trans>Try again</Trans>
            </Button>
          </Empty>
        </Match>
        <Match when={loaded()}>
          {(value) => (
            <>
              <Hero>
                <Show
                  when={icon()}
                  fallback={
                    <GameArt
                      tournament={value().tournament}
                      size={56}
                      radius="14px"
                    />
                  }
                >
                  {(src) => (
                    <Logo aria-hidden="true">
                      <img src={src()} alt="" />
                    </Logo>
                  )}
                </Show>
                <div>
                  <Server dir="auto">{value().server_name}</Server>
                  <h1>
                    <bdi>{value().tournament.name}</bdi>
                  </h1>
                  <Line>
                    <StatusChip
                      status={value().tournament.status}
                      label={labels.status(value().tournament.status)}
                    />
                    <Show when={icon()}>
                      <GameArt
                        tournament={value().tournament}
                        size={20}
                        radius="6px"
                      />
                    </Show>
                    <span dir="auto">{gameName(value().tournament)}</span>
                  </Line>
                </div>
              </Hero>

              <Show when={value().tournament.champion}>
                {(id) => (
                  <Champion data-testid="public-champion">
                    <Icon name="trophy" size={16} />
                    <Trans>
                      Champion: <bdi>{name(id())}</bdi>
                    </Trans>
                  </Champion>
                )}
              </Show>

              <Box>
                <Facts>
                  <div>
                    <dt>{t`Format`}</dt>
                    <dd>{labels.format(value().tournament.format)}</dd>
                  </div>
                  <div>
                    <dt>{t`Starts`}</dt>
                    <dd>{labels.when(value().tournament.starts_at, true)}</dd>
                  </div>
                  <div>
                    <dt>{t`Registration`}</dt>
                    <dd>
                      {labels.when(value().tournament.registration_opens_at)} –{" "}
                      {labels.when(value().tournament.registration_closes_at)}
                    </dd>
                  </div>
                  <div>
                    <dt>{t`Entries`}</dt>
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
                </Facts>
                <Line>
                  <Show when={calendar()}>
                    {(href) => (
                      <CalendarLink
                        href={href()}
                        download={`${value().tournament.name}.ics`}
                        data-testid="public-calendar"
                      >
                        <Icon name="calendar" size={16} />
                        <Trans>Add to calendar</Trans>
                      </CalendarLink>
                    )}
                  </Show>
                  <small>{labels.zone()}</small>
                </Line>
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
                    <Trans>Bracket</Trans>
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
    padding: "32px 16px",
    color: "var(--z-fg-primary)",
    background: "var(--z-bg-chat)",
    _phone: { padding: "16px 12px" },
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

const Logo = styled("span", {
  base: {
    flex: "none",
    display: "grid",
    placeItems: "center",
    width: "56px",
    height: "56px",
    borderRadius: "14px",
    overflow: "hidden",
    background: "var(--z-bg-input)",
    "--z-icon-color": "var(--z-fg-secondary)",
    "& img": { width: "100%", height: "100%", objectFit: "cover" },
  },
});

const Server = styled("span", {
  base: { fontSize: "13px", color: "var(--z-fg-secondary)" },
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

const Champion = styled("p", {
  base: {
    margin: 0,
    display: "inline-flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "15px",
    fontWeight: 650,
    "--z-icon-color": "var(--z-accent)",
  },
});

const CalendarLink = styled("a", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    minHeight: "32px",
    paddingInline: "12px",
    borderRadius: "999px",
    background: "var(--z-bg-input)",
    color: "var(--z-fg-primary)",
    fontSize: "13px",
    fontWeight: 600,
    textDecoration: "none",
    _hover: { background: "var(--z-nav-hover)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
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

const Empty = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    margin: "auto",
    textAlign: "center",
    maxWidth: "420px",
    "--z-icon-color": "var(--z-fg-muted)",
    "& h1": { margin: 0, fontSize: "20px", fontWeight: 700 },
  },
});
