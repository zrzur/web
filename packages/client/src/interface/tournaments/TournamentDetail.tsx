import {
  For,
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
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useNavigate } from "@revolt/routing";
import { Button, Header, useSnackbar } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { ArchivedNote, ArchivedStandings } from "./Archived";
import { Bracket } from "./Bracket";
import { currentMatchOf, roadOf } from "./bracketLayout";
import { ChampionTile, finalOf } from "./ChampionTile";
import { CommentaryBadge } from "./Commentary";
import { EntryAction, EntryPanel } from "./EntryPanel";
import { EntryStamp } from "./EntryStamp";
import { FormatGlyph } from "./FormatGlyph";
import { GameArt, GameCover, gameName } from "./GameArt";
import { useTournamentLabels } from "./labels";
import { upsert, useTournamentData } from "./live";
import { LiveNow, MatchGroups } from "./MatchList";
import { MatchView } from "./MatchView";
import { OrganiserTools, Participants, TournamentLog } from "./Organiser";
import {
  BackLink,
  Body,
  Box,
  EmptyState,
  Facts,
  Note,
  Page,
  Problem,
  StatusChip,
  Tabs,
  Title,
  TournamentError,
  moveWithArrows,
} from "./parts";
import { RoadToFinal } from "./RoadToFinal";
import {
  type LogEntry,
  type Participant,
  type Match as TMatch,
  type Tournament,
  canManageTournaments,
  tournamentApi,
} from "./tournamentApi";
import {
  CalendarButton,
  Editions,
  MoreFacts,
  MvpPanel,
  ShareButton,
} from "./TournamentExtras";
import {
  hasFinal,
  ownEntry,
  placesTaken,
  withInvitingTeam,
} from "./tournamentRules";

type Tab =
  | "road"
  | "bracket"
  | "matches"
  | "participants"
  | "manage"
  | "log"
  | "standings";

/**
 * A tournament's page: what it is (game, format, dates, region, prize,
 * rules), you in it, and the live bracket, matches, participants, and for
 * organisers the tools and the log. A match opens in place
 * (`/<t>/matches/<m>`).
 */
export function TournamentDetail(props: {
  server: Server;
  tournamentId: string;
  matchId?: string;
  tab?: string;
}) {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const labels = useTournamentLabels();

  const data = useTournamentData(
    client,
    () => props.server.id,
    () => props.tournamentId,
  );

  // A tournament deleted while its page is open (its server went away):
  // leave the page and say why
  let snackbar: ReturnType<typeof useSnackbar> | undefined;
  try {
    snackbar = useSnackbar();
  } catch {
    snackbar = undefined;
  }
  createEffect(
    on(data.deleted, (gone) => {
      if (!gone) return;
      // the toast first, on the app's own layer, so it outlives this page;
      // then leave once it is on screen
      snackbar?.show({
        message: t`This tournament was deleted.`,
        closeable: true,
        replaceActive: true,
      });
      const server = props.server.id;
      requestAnimationFrame(() =>
        navigate(
          client().servers.get(server)
            ? `/server/${server}/tournaments`
            : "/app",
        ),
      );
    }),
  );

  // countdowns stay right while the page is open
  const [now, setNow] = createSignal(Date.now());
  const timer = setInterval(() => setNow(Date.now()), 1000);
  onCleanup(() => clearInterval(timer));

  const me = () => client().user?.id;
  const tournament = () => data.tournament();
  const participants = () => data.participants() ?? [];
  const matches = () => data.matches() ?? [];
  const organiser = () =>
    data.view().organiser ?? canManageTournaments(props.server);
  const referee = () =>
    data.view().referee ??
    (organiser() || (!!me() && (tournament()?.referees ?? []).includes(me()!)));
  const entry = (): Participant | undefined =>
    ownEntry(participants(), data.view().entry, me());
  const current = () => currentMatchOf(matches(), entry()?._id);

  const base = () =>
    `/server/${props.server.id}/tournaments/${props.tournamentId}`;
  const [tab, setTab] = createSignal<Tab>("bracket");
  createEffect(
    on(
      () => props.tab,
      (value) => {
        if (
          value &&
          [
            "road",
            "bracket",
            "matches",
            "participants",
            "manage",
            "log",
            "standings",
          ].includes(value)
        )
          setTab(value as Tab);
      },
    ),
  );
  // the bracket waits for the start; until then the entries matter more
  createEffect(
    on(
      () => tournament()?.status,
      (status, before) => {
        if (before || props.tab) return;
        if (status && ["Draft", "Registration", "CheckIn"].includes(status))
          setTab(organiser() && status === "Draft" ? "manage" : "participants");
      },
    ),
  );

  const names = createMemo(
    () => new Map(participants().map((p) => [p._id, p.name])),
  );
  const name = (id?: string | null) =>
    id ? (names().get(id) ?? t`Unknown entry`) : t`To be decided`;

  // people by their display name, asked for once each
  const asked = new Set<string>();
  const userName = (id: string) => {
    const user = client().users.get(id);
    if (!user && !asked.has(id)) {
      asked.add(id);
      void client()
        .users.fetch(id)
        .catch(() => undefined);
    }
    return user?.displayName ?? user?.username ?? t`Someone`;
  };

  const openMatch = (match: TMatch) =>
    navigate(`${base()}/matches/${match._id}`);
  const opened = () => matches().find((m) => m._id === props.matchId);

  const champion = () => {
    const id = tournament()?.champion;
    return id ? name(id) : undefined;
  };
  /** The champion's own picture: a solo player's avatar (teams have none) */
  const championAvatar = () => {
    const id = tournament()?.champion;
    const entry = participants().find((p) => p._id === id);
    if (!entry || tournament()!.team_size > 1) return undefined;
    return client().users.get(entry.captain)?.avatar?.createFileURL();
  };
  const final = () => finalOf(tournament(), matches(), name);
  /** A solo entry's picture (a team shows its initials) */
  const avatarOf = (id: string) => {
    const entry = participants().find((p) => p._id === id);
    if (!entry || (tournament()?.team_size ?? 1) > 1) return undefined;
    return client().users.get(entry.captain)?.avatar?.createFileURL();
  };
  const [details, setDetails] = createSignal(false);
  // once play has started the server's count leaves out the entries that
  // are out, so the places would read "1 of 4" at the end: count them here
  const playing = () =>
    ["Running", "Finished"].includes(tournament()?.status ?? "");
  const taken = () =>
    playing() && data.participants()
      ? placesTaken(participants())
      : (data.view().registered ??
        (data.participants() ? placesTaken(participants()) : undefined));
  const waiting = () =>
    data.view().waitlisted ??
    participants().filter((p) => p.status === "Waitlisted").length;
  const [rulesOpen, setRulesOpen] = createSignal(false);
  const playingNow = () =>
    ["Running", "Finished", "Cancelled"].includes(tournament()?.status ?? "");

  const onEntry = (value?: Participant) => {
    if (value && data.participants())
      data.setParticipants(upsert(participants(), value));
    void data.reloadParticipants();
  };

  /**
   * The free plan kept the full history for its days (proposal 0007): the
   * summary, final standings and trophies stay; bracket, matches and log go
   */
  const archived = () => tournament()?.archived === true;
  createEffect(
    on(
      () => [archived(), tab()] as const,
      ([gone, now]) => {
        if (gone && now !== "standings" && now !== "manage")
          setTab("standings");
      },
    ),
  );

  const tabs = (): { id: Tab; label: string }[] =>
    archived()
      ? [
          { id: "standings", label: t`Final standings` },
          ...(organiser() ? [{ id: "manage" as Tab, label: t`Manage` }] : []),
        ]
      : [
          ...(roadOf(matches())
            ? [{ id: "road" as Tab, label: t`Road to the final` }]
            : []),
          { id: "bracket", label: t`Bracket` },
          { id: "matches", label: t`Matches` },
          { id: "participants", label: t`Participants` },
          ...(organiser() && tournament()?.status !== "Cancelled"
            ? [{ id: "manage" as Tab, label: t`Manage` }]
            : []),
          ...(organiser() || referee()
            ? [{ id: "log" as Tab, label: t`Log` }]
            : []),
        ];
  const disputed = () =>
    matches().filter((m) => m.status === "Disputed").length;

  return (
    <Page data-testid="tournament-detail">
      <Header placement="primary">
        <Title>
          <BackLink
            href={
              props.matchId ? base() : `/server/${props.server.id}/tournaments`
            }
            onClick={(event) => {
              event.preventDefault();
              navigate(
                props.matchId
                  ? base()
                  : `/server/${props.server.id}/tournaments`,
              );
            }}
            data-testid="tournament-back"
          >
            <span>
              {props.matchId
                ? (tournament()?.name ?? t`Tournaments`)
                : t`Tournaments`}
            </span>
            <Icon name="caret-right" size={16} />
          </BackLink>
          <h1 dir="auto">
            {props.matchId
              ? opened()
                ? [
                    <bdi>{name(opened()!.a)}</bdi>,
                    " – ",
                    <bdi>{name(opened()!.b)}</bdi>,
                  ]
                : t`Match`
              : (tournament()?.name ?? "")}
          </h1>
        </Title>
      </Header>
      <Body
        data-wide={
          (tab() === "bracket" || tab() === "road") && !props.matchId
            ? ""
            : undefined
        }
      >
        <Switch>
          <Match when={data.deleted()}>
            <Problem role="alert" data-testid="tournament-gone">
              <Trans>This tournament was deleted.</Trans>
            </Problem>
          </Match>
          <Match when={data.error() && !tournament()}>
            <Problem role="alert" data-testid="tournament-error">
              <TournamentError error={data.error()} server={props.server} />
              <Button size="sm" variant="tonal" onPress={data.reload}>
                <Trans>Try again</Trans>
              </Button>
            </Problem>
          </Match>
          <Match when={!tournament()}>
            <Skeleton aria-hidden="true" />
          </Match>
          <Match when={props.matchId && archived()}>
            <Problem role="status">
              <ArchivedNote server={props.server} />
            </Problem>
          </Match>
          <Match when={props.matchId}>
            <Show
              when={opened()}
              fallback={
                <Show
                  when={data.matches()}
                  fallback={<Skeleton aria-hidden="true" />}
                >
                  <Problem role="alert">
                    <Trans>This match is not part of the tournament.</Trans>
                  </Problem>
                </Show>
              }
            >
              {/* one view per match: a form's state never carries over to
                  the next match (keyed by id, so a live update of the same
                  match keeps what is typed) */}
              <Show when={opened()?._id} keyed>
                {(_id: string) => (
                  <MatchView
                    server={props.server}
                    tournament={tournament()!}
                    match={opened()!}
                    matches={matches()}
                    participants={participants()}
                    entry={entry()}
                    referee={referee()}
                    organiser={organiser()}
                    now={now()}
                    name={name}
                    userName={userName}
                    onChanged={(value) =>
                      data.setMatches(upsert(matches(), value))
                    }
                  />
                )}
              </Show>
            </Show>
          </Match>
          <Match when={tournament()}>
            {(value) => (
              <>
                {/* what it is (owner, 2026-12-07: "use every part of it"):
                    the game's picture as a band with the actions on it, the
                    mark and the name, four numbers that matter, then the
                    rest of the details and the rules */}
                <Hero data-testid="tournament-header" data-cover="">
                  <GameCover tournament={value()} />
                  <HeroActions data-testid="hero-actions">
                    <Show
                      when={!["Finished", "Cancelled"].includes(value().status)}
                    >
                      <CalendarButton
                        server={props.server}
                        tournament={value()}
                      />
                    </Show>
                    <ShareButton tournament={value()} />
                  </HeroActions>
                  <HeroBody>
                    <HeroArt>
                      <GameArt tournament={value()} size={84} radius="16px" />
                      <EntryStamp tournament={value()} entry={entry()} />
                    </HeroArt>
                    <HeroText>
                      <HeroTop>
                        <GameName dir="auto">{gameName(value())}</GameName>
                        <Show when={value().status === "Running"}>
                          <StatusChip
                            status={value().status}
                            label={labels.status(value().status)}
                            live={matches().some((m) => m.status === "Running")}
                          />
                        </Show>
                        <CommentaryBadge tournament={value()} />
                      </HeroTop>
                      <h2>
                        <bdi>{value().name}</bdi>
                      </h2>
                      <Editions server={props.server} tournament={value()} />
                    </HeroText>
                    {/* your place: one button beside the name (owner,
                        2026-12-08: "press a button and you are in") */}
                    <EntryAction
                      server={props.server}
                      tournament={value()}
                      participants={withInvitingTeam(
                        participants(),
                        data.view().entry,
                        me(),
                      )}
                      entry={entry()}
                      now={now()}
                      onChanged={onEntry}
                    />
                  </HeroBody>

                  <Stats data-testid="tournament-stats">
                    <Stat>
                      <StatIcon>
                        <Icon name="calendar" size={20} />
                      </StatIcon>
                      <StatHead>{playing() ? t`Started` : t`Starts`}</StatHead>
                      <strong>{labels.day(value().starts_at)}</strong>
                      <small>
                        {labels.time(value().starts_at)} · {labels.zone()}
                      </small>
                      <Show
                        when={
                          !playingNow() &&
                          new Date(value().starts_at).getTime() > now()
                        }
                      >
                        <em data-testid="tournament-zone">
                          {t`Starts in ${labels.countdown(new Date(value().starts_at).getTime() - now())}`}
                        </em>
                      </Show>
                    </Stat>
                    <Stat>
                      <StatIcon>
                        <Icon name="users-three" size={20} />
                      </StatIcon>
                      <StatHead>{t`Places`}</StatHead>
                      <strong data-testid="tournament-places">
                        {taken() !== undefined
                          ? t`${labels.number(taken()!)} of ${labels.number(value().max_participants)}`
                          : labels.number(value().max_participants)}
                      </strong>
                      <Fill aria-hidden="true">
                        <i
                          style={{
                            width: `${Math.min(100, Math.round(((taken() ?? 0) / Math.max(1, value().max_participants)) * 100))}%`,
                          }}
                        />
                      </Fill>
                      <Show when={waiting()}>
                        <small>
                          {plural(waiting(), {
                            one: "# waiting",
                            other: "# waiting",
                          })}
                        </small>
                      </Show>
                    </Stat>
                    <Stat>
                      <StatIcon>
                        <FormatGlyph format={value().format} />
                      </StatIcon>
                      <StatHead>{t`Format`}</StatHead>
                      <strong>{labels.format(value().format)}</strong>
                      <small>
                        {value().team_size > 1
                          ? t`Teams of ${value().team_size}`
                          : t`Solo`}
                      </small>
                    </Stat>
                    <Show
                      when={value().prize}
                      fallback={
                        <Stat>
                          <StatIcon>
                            <Icon name="game-controller" size={20} />
                          </StatIcon>
                          <StatHead>{t`Matches`}</StatHead>
                          <strong>{t`Best of ${value().best_of.default}`}</strong>
                          <Show
                            when={
                              value().best_of.final &&
                              hasFinal(value().format) &&
                              value().best_of.final !== value().best_of.default
                            }
                          >
                            <small>
                              {t`Final: best of ${value().best_of.final!}`}
                            </small>
                          </Show>
                        </Stat>
                      }
                    >
                      <Stat data-prize="">
                        <StatIcon>
                          <Icon name="trophy" size={20} />
                        </StatIcon>
                        <StatHead>{t`Prize`}</StatHead>
                        <strong>
                          <bdi>{value().prize}</bdi>
                        </strong>
                      </Stat>
                    </Show>
                  </Stats>

                  <LiveNow
                    tournament={value()}
                    matches={matches()}
                    name={name}
                    onOpen={openMatch}
                  />

                  <MoreDetails>
                    <HeroFacts data-open={details() ? "" : undefined}>
                      <div data-extra="">
                        <dt>{t`Registration`}</dt>
                        <dd>
                          {labels.range(
                            value().registration_opens_at,
                            value().registration_closes_at,
                          )}
                        </dd>
                      </div>
                      <Show when={value().prize}>
                        <div data-extra="">
                          <dt>{t`Matches`}</dt>
                          <dd>
                            {t`Best of ${value().best_of.default}`}
                            <Show
                              when={
                                value().best_of.final &&
                                hasFinal(value().format) &&
                                value().best_of.final !==
                                  value().best_of.default
                              }
                            >
                              {/* its own line: a part never breaks inside */}
                              <small data-line="">
                                {t`Final: best of ${value().best_of.final!}`}
                              </small>
                            </Show>
                          </dd>
                        </div>
                      </Show>
                      <div data-extra="">
                        <dt>{t`Check-in`}</dt>
                        <dd>
                          {value().checkin_minutes
                            ? t`${plural(value().checkin_minutes, { one: "# minute before the start", other: "# minutes before the start" })}`
                            : t`No check-in`}
                        </dd>
                      </div>
                      <div data-extra="">
                        <dt>{t`Region`}</dt>
                        <dd>{labels.region(value().region)}</dd>
                      </div>
                      <MoreFacts tournament={value()} />
                    </HeroFacts>
                    <DetailsToggle
                      type="button"
                      aria-expanded={details()}
                      data-testid="hero-details"
                      onClick={() => setDetails(!details())}
                    >
                      <Icon
                        name={details() ? "caret-up" : "caret-down"}
                        size={16}
                      />
                      {details() ? t`Fewer details` : t`Details`}
                    </DetailsToggle>
                  </MoreDetails>

                  <Show when={value().rules}>
                    <Rules data-open={rulesOpen() ? "" : undefined}>
                      <button
                        type="button"
                        aria-expanded={rulesOpen()}
                        onClick={() => setRulesOpen(!rulesOpen())}
                        data-testid="rules-toggle"
                      >
                        <Icon name="books" size={18} />
                        <span>
                          <Trans>Rules</Trans>
                        </span>
                        <Icon
                          name={rulesOpen() ? "caret-up" : "caret-down"}
                          size={16}
                        />
                      </button>
                      <Show when={rulesOpen()}>
                        <p dir="auto" data-testid="rules">
                          {value().rules}
                        </p>
                      </Show>
                    </Rules>
                  </Show>
                </Hero>

                {/* the champion, under the header (owner, 2026-12-08: not above it) */}
                <Show when={champion()}>
                  <ChampionTile
                    data-testid="tournament-champion"
                    name={champion()!}
                    avatar={championAvatar()}
                    final={final()}
                    prize={value().prize}
                    mvp={
                      <Show when={value().mvp}>
                        {(mvp) => (
                          <span data-testid="tournament-mvp">
                            <Icon name="star" size={14} />
                            {t`MVP`} <bdi>{userName(mvp())}</bdi>
                          </span>
                        )}
                      </Show>
                    }
                  />
                </Show>

                <Show when={value().status === "Cancelled"}>
                  <CancelledNotice
                    server={props.server}
                    tournament={value()}
                    userName={userName}
                    canRead={organiser() || referee()}
                  />
                </Show>
                <Show when={archived()}>
                  <ArchivedNote server={props.server} />
                </Show>
                <Show when={value().status === "Draft"}>
                  <Note>
                    <Trans>
                      A draft: only organisers see it until registration opens.
                    </Trans>
                  </Note>
                </Show>

                <Show when={value().status !== "Cancelled"}>
                  <EntryPanel
                    server={props.server}
                    tournament={value()}
                    participants={withInvitingTeam(
                      participants(),
                      data.view().entry,
                      me(),
                    )}
                    entry={entry()}
                    current={current()}
                    now={now()}
                    name={userName}
                    onChanged={onEntry}
                    onOpenMatch={openMatch}
                  />
                </Show>
                <MvpPanel
                  server={props.server}
                  tournament={value()}
                  participants={participants()}
                  now={now()}
                  userName={userName}
                />

                <Tabs
                  role="tablist"
                  aria-label={t`Tournament`}
                  onKeyDown={moveWithArrows}
                >
                  <For each={tabs()}>
                    {(item) => (
                      <button
                        type="button"
                        role="tab"
                        id={`tournament-tab-${item.id}`}
                        aria-selected={tab() === item.id}
                        aria-controls="tournament-panel"
                        tabIndex={tab() === item.id ? 0 : -1}
                        data-testid={`tournament-tab-${item.id}`}
                        onClick={() => setTab(item.id)}
                      >
                        {item.label}
                        <Show
                          when={
                            item.id === "matches" && referee() && disputed()
                          }
                        >
                          <Alert
                            aria-label={plural(disputed(), {
                              one: "# disputed match",
                              other: "# disputed matches",
                            })}
                          >
                            {disputed()}
                          </Alert>
                        </Show>
                      </button>
                    )}
                  </For>
                </Tabs>

                <div
                  role="tabpanel"
                  id="tournament-panel"
                  aria-labelledby={`tournament-tab-${tab()}`}
                  style={{ display: "contents" }}
                >
                  <Switch>
                    <Match when={archived() && tab() === "standings"}>
                      <ArchivedStandings
                        tournament={value()}
                        participants={participants()}
                        standings={
                          data.standings().length
                            ? data.standings()
                            : (value().final_standings ?? [])
                        }
                        name={name}
                        userName={userName}
                        mine={entry()?._id}
                      />
                    </Match>
                    <Match when={archived() && tab() !== "manage"}>
                      {null}
                    </Match>
                    <Match when={tab() === "road"}>
                      <RoadToFinal
                        tournament={value()}
                        matches={matches()}
                        name={name}
                        mine={entry()?._id}
                        hrefOf={(match) => `${base()}/matches/${match._id}`}
                        onOpen={openMatch}
                      />
                    </Match>
                    <Match when={tab() === "bracket"}>
                      <Show
                        when={data.matches()}
                        fallback={<Skeleton aria-hidden="true" />}
                      >
                        <Bracket
                          tournament={value()}
                          matches={matches()}
                          standings={data.standings()}
                          name={name}
                          mine={entry()?._id}
                          seedOf={(id) =>
                            participants().find((p) => p._id === id)?.seed
                          }
                          hrefOf={(match) => `${base()}/matches/${match._id}`}
                          onOpen={openMatch}
                        />
                      </Show>
                    </Match>
                    <Match when={tab() === "matches"}>
                      <Show
                        when={matches().some((m) => m.a && m.b)}
                        fallback={
                          <EmptyState
                            icon="calendar"
                            title={
                              value().status === "Cancelled"
                                ? t`Cancelled before the bracket was drawn.`
                                : t`No matches yet`
                            }
                            hint={
                              value().status === "Cancelled"
                                ? undefined
                                : t`The matches are drawn when the tournament starts.`
                            }
                          />
                        }
                      >
                        <MatchGroups
                          tournament={value()}
                          matches={matches()}
                          name={name}
                          mine={entry()?._id}
                          seedOf={(id) =>
                            participants().find((p) => p._id === id)?.seed
                          }
                          avatarOf={avatarOf}
                          onOpen={openMatch}
                        />
                      </Show>
                    </Match>
                    <Match when={tab() === "participants"}>
                      <Show
                        when={data.participants()}
                        fallback={<Skeleton aria-hidden="true" />}
                      >
                        <Participants
                          server={props.server}
                          tournament={value()}
                          participants={participants()}
                          canRule={referee()}
                          userName={userName}
                          mine={entry()?._id}
                          onChanged={() => void data.reloadParticipants()}
                        />
                      </Show>
                    </Match>
                    <Match when={tab() === "manage" && organiser()}>
                      <OrganiserTools
                        server={props.server}
                        tournament={value()}
                        participants={participants()}
                        onTournament={(next) => data.setTournament(next)}
                        onParticipants={() => void data.reloadParticipants()}
                      />
                    </Match>
                    <Match when={tab() === "log" && (organiser() || referee())}>
                      <TournamentLog
                        server={props.server}
                        tournament={value()}
                        userName={userName}
                        targetName={(id) =>
                          names().get(id) ??
                          (() => {
                            // a match by its two sides, as the bracket shows it
                            const m = matches().find((x) => x._id === id);
                            return m
                              ? `${name(m.a)} – ${name(m.b)}`
                              : undefined;
                          })()
                        }
                      />
                    </Match>
                  </Switch>
                </div>
              </>
            )}
          </Match>
        </Switch>
      </Body>
    </Page>
  );
}

const Hero = styled(Box, {
  base: {
    position: "relative",
    gap: 0,
    padding: 0,
    overflow: "hidden",
    // the stats follow the header's own width, not the window's (the
    // member list or a side panel can narrow it)
    containerType: "inline-size",
  },
});

const HeroBody = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    alignItems: "flex-end",
    gap: "18px",
    padding: "0 24px 20px",
    _phone: {
      flexDirection: "column",
      alignItems: "flex-start",
      gap: "12px",
      padding: "0 16px 16px",
    },
  },
});

/** The game's mark; over a cover it gets a ring of the card's colour */
const HeroArt = styled("div", {
  base: {
    position: "relative",
    flex: "none",
    display: "flex",
    // the mark stands on the band's lower edge, ringed in the box colour
    borderRadius: "19px",
    boxShadow: "0 0 0 4px var(--z-box-solid), 0 10px 24px rgb(0 0 0 / 0.35)",
  },
});

const HeroText = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    paddingBlockEnd: "2px",
    "& > h2": {
      margin: 0,
      fontSize: "28px",
      fontWeight: 750,
      lineHeight: 1.25,
      overflowWrap: "anywhere",
      _phone: { fontSize: "20px" },
    },
    // Arabic needs more room between lines than Latin
    "&:lang(ar) > h2, & > h2:lang(ar)": { lineHeight: 1.5 },
  },
});

const HeroTop = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flexWrap: "wrap",
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--z-fg-secondary)",
  },
});

const GameName = styled("span", {
  base: {
    minWidth: 0,
    maxWidth: "100%",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

/**
 * The facts; on a phone only when, places and format show until Details
 * opens the rest, so the main action stays in view
 */
const HeroFacts = styled(Facts, {
  base: {
    gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
    _phone: {
      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
      "&:not([data-open]) > [data-extra]": { display: "none" },
    },
  },
});

/**
 * The four numbers that matter, in one row under the name, on the header's
 * own ground (owner, 2026-12-08: the strip in a box of another colour did
 * not belong): each an icon in its tile, the word, the value and a line
 * under it, divided by hairlines
 */
const Stats = styled("div", {
  base: {
    // each cell as wide as what it says, the room left shared out evenly,
    // so a long format or time never breaks onto a second line
    display: "flex",
    margin: "4px 24px 24px",
    "& > div": { flex: "1 1 auto" },
    "& > div + div": {
      borderInlineStart:
        "1px solid var(--z-border-subtle, var(--z-card-border))",
    },
    "& > div:first-child": { paddingInlineStart: 0 },
    "& > div > strong, & > div > small": { whiteSpace: "nowrap" },
    // too narrow for four in a row: two by two (owner, 2026-12-08: the prize
    // was cut off at the end)
    "@container (max-width: 900px)": {
      display: "grid",
      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
      rowGap: "20px",
      "& > div > strong, & > div > small": { whiteSpace: "normal" },
      "& > div:nth-child(3)": {
        borderInlineStart: "none",
        paddingInlineStart: 0,
      },
    },
    _phone: { margin: "0 16px 16px", rowGap: "16px" },
  },
});

/** [icon] word / value / line */
const Stat = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "40px minmax(0, 1fr)",
    columnGap: "12px",
    rowGap: "2px",
    alignContent: "start",
    minWidth: 0,
    paddingInline: "20px",
    _phone: {
      gridTemplateColumns: "32px minmax(0, 1fr)",
      columnGap: "10px",
      paddingInline: "10px",
    },
    "& > :not(:first-child)": { gridColumn: "2" },
    "& > strong": {
      maxWidth: "100%",
      fontSize: "16px",
      lineHeight: "22px",
      fontWeight: 700,
      color: "var(--z-fg-primary)",
      overflowWrap: "anywhere",
      fontVariantNumeric: "tabular-nums",
    },
    "& > small": {
      fontSize: "13px",
      lineHeight: "18px",
      color: "var(--z-fg-secondary)",
      fontVariantNumeric: "tabular-nums",
    },
    // the countdown: the one line in colour, it is what people look for
    "& > em": {
      marginTop: "2px",
      fontStyle: "normal",
      fontSize: "12px",
      lineHeight: "16px",
      fontWeight: 600,
      color: "var(--z-accent-text, #FF7AA8)",
      fontVariantNumeric: "tabular-nums",
    },
  },
});

/** The word over the value */
const StatHead = styled("div", {
  base: {
    fontSize: "12px",
    lineHeight: "16px",
    fontWeight: 600,
    color: "var(--z-fg-muted)",
  },
});

/** The icon in its tile, on the start side of the cell */
const StatIcon = styled("span", {
  base: {
    gridColumn: "1",
    gridRow: "1 / span 4",
    alignSelf: "start",
    width: "40px",
    height: "40px",
    display: "grid",
    placeItems: "center",
    borderRadius: "var(--z-shape-control, 10px)",
    background: "color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
    boxShadow:
      "inset 0 0 0 1px color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "currentColor",
    "& > svg": { width: "22px", height: "22px" },
    _phone: { width: "32px", height: "32px" },
    "[data-prize] &": {
      color: "var(--z-gold, #FFD66B)",
      background: "color-mix(in srgb, var(--z-gold, #FFD66B) 14%, transparent)",
      boxShadow:
        "inset 0 0 0 1px color-mix(in srgb, var(--z-gold, #FFD66B) 22%, transparent)",
    },
  },
});

/** How full it is */
const Fill = styled("span", {
  base: {
    display: "block",
    alignSelf: "stretch",
    minWidth: "120px",
    height: "4px",
    marginBlock: "4px 2px",
    borderRadius: "999px",
    background: "color-mix(in srgb, var(--z-fg-primary) 10%, transparent)",
    overflow: "hidden",
    "& > i": {
      display: "block",
      height: "100%",
      borderRadius: "inherit",
      background: "var(--z-accent)",
      transition: "width 300ms ease",
    },
  },
});

/** The rest of the details, under a hairline */
const MoreDetails = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    margin: "0 24px",
    padding: "16px 0 20px",
    borderBlockStart: "1px solid var(--z-border-subtle, var(--z-card-border))",
    _phone: { margin: "0 16px", padding: "12px 0 12px" },
  },
});

const DetailsToggle = styled("button", {
  base: {
    display: "none",
    _phone: {
      alignSelf: "flex-start",
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      minHeight: "44px",
      border: 0,
      padding: 0,
      background: "transparent",
      color: "var(--z-fg-secondary)",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 600,
      cursor: "pointer",
    },
  },
});

/** On the band's top end: add to calendar, the file, the link */
const HeroActions = styled("div", {
  base: {
    position: "absolute",
    top: "14px",
    insetInlineEnd: "14px",
    zIndex: 1,
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: "8px",
    maxWidth: "calc(100% - 28px)",
    // glass buttons, so they read on any picture
    "& button": {
      background: "rgb(10 11 18 / 0.55) !important",
      backdropFilter: "blur(10px) saturate(1.2)",
      border: "1px solid rgb(255 255 255 / 0.14) !important",
      color: "#FFFFFF !important",
      "--z-icon-color": "#FFFFFF",
      _hover: { background: "rgb(10 11 18 / 0.72) !important" },
    },
    _phone: { top: "10px", insetInlineEnd: "10px" },
  },
});

/** The rules: a full-width row at the foot of the box that opens */
const Rules = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    borderBlockStart: "1px solid var(--z-border-subtle, var(--z-card-border))",
    "& > button": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      width: "100%",
      minHeight: "52px",
      border: 0,
      padding: "0 24px",
      background: "transparent",
      color: "var(--z-fg-primary)",
      font: "inherit",
      fontSize: "14px",
      fontWeight: 650,
      cursor: "pointer",
      textAlign: "start",
      "--z-icon-color": "var(--z-fg-secondary)",
      "& > span:not([aria-hidden])": { flex: 1, textAlign: "start" },
      _hover: {
        background: "color-mix(in srgb, var(--z-fg-primary) 4%, transparent)",
      },
      _focusVisible: {
        outline: "2px solid var(--z-focus)",
        outlineOffset: "-2px",
      },
      _phone: { padding: "0 16px" },
    },
    "& p": {
      margin: 0,
      padding: "0 24px 20px",
      whiteSpace: "pre-wrap",
      fontSize: "14px",
      lineHeight: "22px",
      color: "var(--z-fg-secondary)",
      overflowWrap: "anywhere",
      _phone: { padding: "0 16px 16px" },
    },
  },
});

const Alert = styled("span", {
  base: {
    minWidth: "18px",
    height: "18px",
    paddingInline: "5px",
    borderRadius: "999px",
    display: "inline-grid",
    placeItems: "center",
    fontSize: "11px",
    fontWeight: 700,
    // the app's counter: red with white figures, like unread mentions
    background: "var(--z-badge)",
    color: "#FFFFFF",
  },
});

const Skeleton = styled("div", {
  base: {
    height: "160px",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-bg-raised)",
    animation: "pulse 1.6s ease-in-out infinite",
    _motionReduce: { animation: "none" },
  },
});

/**
 * A cancelled tournament says so in red, with who cancelled it and why when
 * the reader may see the log (organisers and referees)
 */
function CancelledNotice(props: {
  server: Server;
  tournament: Tournament;
  userName: (id: string) => string;
  canRead: boolean;
}) {
  const { t } = useLingui();
  const client = useClient();
  const labels = useTournamentLabels();
  const [entry] = createResource(
    () => (props.canRead ? props.tournament._id : undefined),
    async (id) =>
      (
        await tournamentApi(client())
          .log(props.server.id, id)
          .catch(() => [] as LogEntry[])
      ).find((item) => item.action === "Cancel"),
  );
  return (
    <CancelBox role="status" data-testid="tournament-cancelled">
      <Icon name="x-circle" size={20} />
      <div>
        <strong>{t`This tournament was cancelled.`}</strong>
        <Show when={entry()}>
          {(item) => (
            <>
              <span>
                <Trans>
                  By <bdi>{props.userName(item().actor)}</bdi>,{" "}
                  {labels.when(item().at)}
                </Trans>
              </span>
              <Show when={item().reason}>
                <q>
                  <bdi>{item().reason}</bdi>
                </q>
              </Show>
            </>
          )}
        </Show>
      </div>
    </CancelBox>
  );
}

const CancelBox = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "12px",
    padding: "12px 16px",
    borderRadius: "var(--z-radius, 10px)",
    border: "1px solid color-mix(in srgb, var(--z-danger) 40%, transparent)",
    background: "color-mix(in srgb, var(--z-danger) 10%, var(--z-box-solid))",
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "var(--z-danger)",
    "& > div": {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      minWidth: 0,
    },
    "& strong": { fontSize: "14px", color: "var(--z-fg-primary)" },
    "& q": { fontStyle: "italic", overflowWrap: "anywhere" },
  },
});
