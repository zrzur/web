import { For, Show, createMemo, createSignal } from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useInstance } from "@revolt/instance";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Button, Header } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { HeaderIcon } from "../common/CommonHeader";

import { useTournamentLabels } from "./labels";
import { useServerTournaments } from "./live";
import {
  Body,
  LevelLock,
  Note,
  Page,
  Problem,
  StatusChip,
  Tabs,
  Title,
  TournamentError,
  moveWithArrows,
} from "./parts";
import { TOP_LEVEL, serverPerks } from "./serverSettings";
import {
  type Tournament,
  canManageTournaments,
  fileUrl,
  stampMs,
} from "./tournamentApi";
import { type ListKind, listOf } from "./tournamentRules";

/**
 * The tournaments of a server in three lists: coming up (drafts only for
 * organisers), live and finished; newest changes arrive over the gateway
 */
export function TournamentList(props: { server: Server }) {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const state = useState();
  const labels = useTournamentLabels();

  const [tab, setTab] = createSignal<ListKind>("upcoming");
  // every open tournament, the finished ones a page at a time
  const list = useServerTournaments(client, () => props.server.id, {
    finished: true,
  });

  const organiser = () => canManageTournaments(props.server);
  const items = () => [...list.open(), ...list.finished()];
  const shown = createMemo(() =>
    items()
      .filter((item) => listOf(item.status) === tab())
      .sort((a, b) =>
        tab() === "finished"
          ? stampMs(b.starts_at) - stampMs(a.starts_at)
          : stampMs(a.starts_at) - stampMs(b.starts_at),
      ),
  );
  const count = (kind: ListKind) =>
    items().filter((item) => listOf(item.status) === kind).length;
  /** "50+" while more finished tournaments are still to read */
  const countLabel = (kind: ListKind) =>
    kind === "finished" && list.more()
      ? `${labels.number(count(kind))}+`
      : labels.number(count(kind));

  // proposal 0007: how many may be under way at once comes from the server
  const perks = () => serverPerks(client(), props.server.id);
  const active = () =>
    items().filter((item) => listOf(item.status) !== "finished").length;
  const atLimit = () => {
    const max = perks().tournaments_active;
    return max !== undefined && active() >= max;
  };
  const belowTop = () => (perks().level ?? TOP_LEVEL) < TOP_LEVEL;

  const create = () => navigate(`/server/${props.server.id}/tournaments/new`);

  return (
    <Page data-testid="tournaments-page">
      <Header placement="primary">
        <Title>
          <Show
            when={state.appDrawer()}
            fallback={<Icon name="trophy" size={20} />}
          >
            <HeaderIcon>
              <Icon name="trophy" size={20} />
            </HeaderIcon>
          </Show>
          <h1>{t`Tournaments`}</h1>
        </Title>
        <Show when={organiser()}>
          <Button
            size="sm"
            variant="filled"
            isDisabled={atLimit()}
            onPress={create}
            data-testid="tournaments-new"
          >
            <Icon name="plus" size={16} />
            <Trans>New tournament</Trans>
          </Button>
        </Show>
      </Header>
      <Body>
        <Tabs
          role="tablist"
          aria-label={t`Which tournaments`}
          onKeyDown={moveWithArrows}
        >
          <For
            each={
              [
                ["upcoming", t`Upcoming`],
                ["live", t({ message: "Live", context: "tournament status" })],
                [
                  "finished",
                  t({ message: "Finished", context: "tournament list" }),
                ],
              ] as const
            }
          >
            {([id, label]) => (
              <button
                type="button"
                role="tab"
                id={`tournaments-tab-${id}`}
                aria-selected={tab() === id}
                aria-controls="tournaments-panel"
                tabIndex={tab() === id ? 0 : -1}
                data-testid={`tournaments-tab-${id}`}
                onClick={() => setTab(id)}
              >
                <Show when={id === "live" && count("live")}>
                  <LiveMark aria-hidden="true" />
                </Show>
                {label}
                <Show when={count(id)}>
                  <Small>{countLabel(id)}</Small>
                </Show>
              </button>
            )}
          </For>
        </Tabs>
        <div
          role="tabpanel"
          id="tournaments-panel"
          aria-labelledby={`tournaments-tab-${tab()}`}
          style={{ display: "contents" }}
        >
          <Show when={organiser() && atLimit()}>
            <Problem role="status" data-testid="tournaments-limit">
              <span>
                <Trans>
                  This server is running as many tournaments as its level allows
                  ({perks().tournaments_active}). Finish or cancel one to start
                  another.
                </Trans>
              </span>
              <Show when={belowTop()}>
                <LevelLock server={props.server} />
              </Show>
            </Problem>
          </Show>

          <Show when={list.error()}>
            <Problem role="alert">
              <TournamentError error={list.error()} server={props.server} />
              <Button
                size="sm"
                variant="tonal"
                onPress={() => void list.reload()}
              >
                <Trans>Try again</Trans>
              </Button>
            </Problem>
          </Show>

          <Show when={list.loading() && !list.loaded()}>
            <Cards>
              <Skeleton aria-hidden="true" />
              <Skeleton aria-hidden="true" />
            </Cards>
          </Show>

          <Show when={list.loaded()}>
            <Show
              when={shown().length}
              fallback={
                <Empty data-testid="tournaments-empty">
                  <Icon name="trophy" size={24} />
                  <strong>
                    {tab() === "upcoming"
                      ? t`No tournaments coming up.`
                      : tab() === "live"
                        ? t`No tournament is being played right now.`
                        : t`No finished tournaments yet.`}
                  </strong>
                  <Show
                    when={organiser() && tab() === "upcoming" && !atLimit()}
                  >
                    <Note>
                      <Trans>
                        Set one up: registration, check-in, the bracket and the
                        match rooms all run here.
                      </Trans>
                    </Note>
                    <Button size="sm" variant="tonal" onPress={create}>
                      <Trans>New tournament</Trans>
                    </Button>
                  </Show>
                </Empty>
              }
            >
              <Cards data-testid="tournaments-list">
                <For each={shown()}>
                  {(item) => (
                    <TournamentCard
                      tournament={item}
                      href={`/server/${props.server.id}/tournaments/${item._id}`}
                    />
                  )}
                </For>
              </Cards>
            </Show>
            <Show when={tab() === "finished" && list.more()}>
              <div>
                <Button
                  size="sm"
                  variant="tonal"
                  isDisabled={list.loading()}
                  onPress={() => void list.loadMore()}
                  data-testid="tournaments-more"
                >
                  <Trans>Show more</Trans>
                </Button>
              </div>
            </Show>
          </Show>
        </div>
      </Body>
    </Page>
  );
}

/** One tournament as a card: game, name, when, format, places */
export function TournamentCard(props: {
  tournament: Tournament;
  href: string;
  /** Discover: the server it runs in */
  serverName?: string;
}) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const instance = useInstance();
  const labels = useTournamentLabels();
  const icon = () =>
    fileUrl(instance.mediaUrl, props.tournament.game.icon, "icons");
  const places = () => {
    const taken = props.tournament.participant_count;
    const max = props.tournament.max_participants;
    return taken === undefined
      ? t`${plural(max, { one: "# place", other: "# places" })}`
      : t`${labels.number(taken)} of ${plural(max, { one: "# place", other: "# places" })}`;
  };

  return (
    <Card
      href={props.href}
      data-testid="tournament-card"
      data-status={props.tournament.status}
      onClick={(event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        navigate(props.href);
      }}
    >
      <GameMark aria-hidden="true">
        <Show
          when={icon()}
          fallback={<Icon name="game-controller" size={24} />}
        >
          <img src={icon()} alt="" loading="lazy" />
        </Show>
      </GameMark>
      <CardText>
        <CardTop>
          <Game dir="auto">{props.tournament.game.name}</Game>
          <StatusChip
            status={props.tournament.status}
            label={labels.status(props.tournament.status)}
          />
        </CardTop>
        <CardName dir="auto">{props.tournament.name}</CardName>
        <CardFacts>
          <span>
            <Icon name="calendar" size={14} />
            {labels.when(props.tournament.starts_at)}
          </span>
          <span>{labels.format(props.tournament.format)}</span>
          <span>
            <Icon name="users" size={14} />
            {places()}
          </span>
          <Show when={props.tournament.team_size > 1}>
            <span>{t`Teams of ${props.tournament.team_size}`}</span>
          </Show>
          <Show when={props.tournament.region !== "All"}>
            <span>
              <Icon name="globe" size={14} />
              {labels.region(props.tournament.region)}
            </span>
          </Show>
          <Show when={props.serverName}>
            <span dir="auto">
              <Icon name="users-three" size={14} />
              {props.serverName}
            </span>
          </Show>
        </CardFacts>
        <Show when={props.tournament.prize}>
          <Prize>
            <Icon name="medal" size={14} />
            <bdi>{props.tournament.prize}</bdi>
          </Prize>
        </Show>
      </CardText>
    </Card>
  );
}

const Small = styled("span", {
  base: {
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--z-fg-muted)",
    fontVariantNumeric: "tabular-nums",
  },
});

const LiveMark = styled("span", {
  base: {
    width: "8px",
    height: "8px",
    borderRadius: "999px",
    background: "var(--z-live)",
  },
});

export const Cards = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
    gap: "12px",
    _phone: { gridTemplateColumns: "minmax(0, 1fr)" },
  },
});

const Card = styled("a", {
  base: {
    display: "flex",
    gap: "12px",
    minWidth: 0,
    padding: "16px",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    color: "inherit",
    textDecoration: "none",
    transition: "background 120ms ease",
    _hover: { background: "var(--z-bg-raised)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    "&[data-status=Cancelled]": { opacity: 0.7 },
  },
});

const GameMark = styled("span", {
  base: {
    flex: "none",
    display: "grid",
    placeItems: "center",
    width: "48px",
    height: "48px",
    borderRadius: "12px",
    overflow: "hidden",
    background: "var(--z-bg-input)",
    "--z-icon-color": "var(--z-fg-secondary)",
    "& img": { width: "100%", height: "100%", objectFit: "cover" },
  },
});

const CardText = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
});

const CardTop = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    justifyContent: "space-between",
  },
});

const Game = styled("span", {
  base: {
    minWidth: 0,
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--z-fg-secondary)",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

const CardName = styled("strong", {
  base: {
    fontSize: "16px",
    fontWeight: 650,
    lineHeight: "22px",
    overflowWrap: "anywhere",
  },
});

const CardFacts = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "4px 12px",
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "var(--z-fg-muted)",
    "& > span": { display: "inline-flex", alignItems: "center", gap: "4px" },
  },
});

const Prize = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "4px",
    fontSize: "13px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    "--z-icon-color": "var(--z-fg-secondary)",
  },
});

export const Empty = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: "8px",
    padding: "40px 16px",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    "--z-icon-color": "var(--z-fg-muted)",
    "& strong": { fontSize: "15px" },
  },
});

export const Skeleton = styled("div", {
  base: {
    height: "112px",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-bg-raised)",
    animation: "pulse 1.6s ease-in-out infinite",
    _motionReduce: { animation: "none" },
  },
});
