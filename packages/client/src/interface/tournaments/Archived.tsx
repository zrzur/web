import { For, Show, createMemo } from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { Icon } from "@revolt/ui/icons/Icon";

import { useTournamentLabels } from "./labels";
import { Box, LevelLock, Note } from "./parts";
import { TOP_LEVEL, serverPerks } from "./serverSettings";
import { finalStandings } from "./standings";
import type { Participant, ServerStanding, Tournament } from "./tournamentApi";

/**
 * The note on an archived tournament (proposal 0007, "Server cost"): the
 * free plan keeps the full history (matches, log, votes) for a number of
 * days, then only the summary, final standings and trophies
 */
export function ArchivedNote(props: { server: Server }) {
  const { t } = useLingui();
  const client = useClient();
  const perks = () => serverPerks(client(), props.server.id);
  const days = () => perks().tournament_history_days;
  // only once the perks are in: before that the level is not known
  const belowTop = () =>
    perks().level !== undefined && perks().level! < TOP_LEVEL;
  return (
    <Note data-testid="tournament-archived">
      <Show
        when={days()}
        fallback={t`The full history of this tournament (matches, log and votes) is no longer kept. The summary, final standings and trophies stay.`}
      >
        {t`On the free plan, the full history of a tournament (matches, log and votes) is kept for ${plural(days()!, { one: "# day", other: "# days" })}. The summary, final standings and trophies stay.`}
      </Show>{" "}
      <Show when={belowTop()}>
        {t`Level 3 keeps everything.`} <LevelLock server={props.server} />
      </Show>
    </Note>
  );
}

/** Final standings and trophies of an archived tournament */
export function ArchivedStandings(props: {
  tournament: Tournament;
  participants: Participant[];
  standings: ServerStanding[][];
  name: (participant?: string | null) => string;
  userName: (user: string) => string;
  mine?: string;
}) {
  const { t } = useLingui();
  const labels = useTournamentLabels();
  const tables = createMemo(() =>
    finalStandings(
      props.tournament.champion,
      props.participants,
      props.standings,
      (p) => props.name(p),
    ),
  );

  return (
    <Box data-testid="archived-standings">
      <h2>
        <Trans>Final standings</Trans>
      </h2>
      <Show when={props.tournament.champion || props.tournament.mvp}>
        <Trophies data-testid="archived-trophies">
          <Show when={props.tournament.champion}>
            <span>
              <Icon name="trophy" size={16} />
              <Trans>
                Champion: <bdi>{props.name(props.tournament.champion)}</bdi>
              </Trans>
            </span>
          </Show>
          <Show when={props.tournament.mvp}>
            <span>
              <Icon name="star" size={16} />
              <Trans>
                MVP: <bdi>{props.userName(props.tournament.mvp!)}</bdi>
              </Trans>
            </span>
          </Show>
        </Trophies>
      </Show>
      <Show
        when={tables().length}
        fallback={
          <Note>
            <Trans>No standings were kept for this tournament.</Trans>
          </Note>
        }
      >
        <For each={tables()}>
          {(table) => (
            <Group data-testid="archived-table">
              <Show when={table.group !== undefined}>
                <h3>{labels.part({ kind: "Group", index: table.group! })}</h3>
              </Show>
              <Rows>
                <For each={table.rows}>
                  {(row) => (
                    <li
                      data-testid="archived-row"
                      data-mine={
                        row.participant === props.mine ? "" : undefined
                      }
                    >
                      <span class="place">{row.place ?? "–"}</span>
                      <bdi class="name">{props.name(row.participant)}</bdi>
                      <Show
                        when={row.participant === props.tournament.champion}
                      >
                        <Icon name="trophy" size={14} />
                      </Show>
                      <Show when={row.won !== undefined}>
                        <span class="score">
                          {t`${row.won!} W · ${row.lost ?? 0} L`}
                        </span>
                      </Show>
                    </li>
                  )}
                </For>
              </Rows>
            </Group>
          )}
        </For>
      </Show>
    </Box>
  );
}

/** One table: the league, or one group with its name */
const Group = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    "& h3": {
      margin: 0,
      fontSize: "13px",
      fontWeight: 650,
      color: "var(--z-fg-secondary)",
    },
  },
});

const Trophies = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px 16px",
    fontSize: "14px",
    fontWeight: 600,
    "--z-icon-color": "var(--z-accent)",
    "& > span": { display: "inline-flex", alignItems: "center", gap: "6px" },
  },
});

const Rows = styled("ol", {
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    "& li": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      paddingBlock: "8px",
      fontSize: "14px",
      borderBottom: "1px solid var(--z-border-subtle)",
      "--z-icon-color": "var(--z-accent)",
    },
    "& li:last-child": { borderBottom: 0 },
    "& li[data-mine]": { fontWeight: 650 },
    "& .place": {
      minWidth: "24px",
      textAlign: "center",
      fontVariantNumeric: "tabular-nums",
      color: "var(--z-fg-muted)",
    },
    "& .name": {
      flex: 1,
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& .score": {
      fontSize: "12px",
      color: "var(--z-fg-muted)",
      fontVariantNumeric: "tabular-nums",
    },
  },
});
