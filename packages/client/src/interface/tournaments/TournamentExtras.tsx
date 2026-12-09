import { For, Show, createMemo, createResource, createSignal } from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import { Button, TextField } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { eventAppOrigin } from "../events/eventLinks";

import { gameName } from "./GameArt";
import { useTournamentLabels } from "./labels";
import { Box, BoxHead, Chip, Note, Problem, TournamentError } from "./parts";
import {
  type MvpVote,
  type Participant,
  type Tournament,
  stampMs,
  tournamentApi,
} from "./tournamentApi";
import { mvpCandidates, mvpOpen } from "./tournamentRules";

/** Save a calendar file the browser can open in any calendar app */
export function saveCalendar(text: string, name: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/calendar;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "tournament"}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * "Add to calendar": puts the tournament in the calendar of your account
 * (My events → Calendar, on every device), beside the events you go to
 * (owner, 2026-12-07). Pressed again it comes out. The small button next
 * to it still downloads an .ics file for Google, Outlook or Apple.
 */
export function CalendarButton(props: {
  server: Server;
  tournament: Tournament;
}) {
  const { t } = useLingui();
  const client = useClient();
  const state = useState();
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<unknown>();
  const saved = () => state.calendar.has(props.tournament._id);
  const toggle = () => {
    if (saved()) {
      state.calendar.remove(props.tournament._id);
      return;
    }
    const starts = stampMs(props.tournament.starts_at);
    if (Number.isNaN(starts)) return;
    state.calendar.add(props.tournament._id, {
      server: props.server.id,
      name: props.tournament.name,
      starts_at: new Date(starts).toISOString(),
      game: gameName(props.tournament),
    });
  };
  const download = async () => {
    if (pending()) return;
    setPending(true);
    setError(undefined);
    try {
      const text = await tournamentApi(client()).calendar(
        props.server.id,
        props.tournament._id,
      );
      saveCalendar(text, props.tournament.name);
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  };
  return (
    <>
      <CalendarPair>
        <Button
          size="sm"
          variant={saved() ? "filled" : "tonal"}
          data-testid="calendar-add"
          data-saved={saved() || undefined}
          aria-pressed={saved()}
          onPress={toggle}
        >
          <Icon name={saved() ? "check" : "calendar"} size={16} />
          <Show when={saved()} fallback={<Trans>Add to calendar</Trans>}>
            <Trans>In your calendar</Trans>
          </Show>
        </Button>
        <Button
          size="sm"
          variant="tonal"
          isDisabled={pending()}
          data-testid="calendar-download"
          aria-label={t`Download an .ics file for Google Calendar, Outlook or Apple Calendar`}
          onPress={() => void download()}
        >
          <Icon name="download-simple" size={16} />
        </Button>
      </CalendarPair>
      <Show when={error()}>
        <Problem role="alert">
          <TournamentError error={error()} server={props.server} />
        </Problem>
      </Show>
    </>
  );
}

const CalendarPair = styled("span", {
  base: { display: "inline-flex", alignItems: "center", gap: "6px" },
});

/** The public page's address (`/t/<id>`), for anyone, signed in or not */
export const publicLink = (origin: string, t: Pick<Tournament, "_id">) =>
  `${origin.replace(/\/$/, "")}/t/${encodeURIComponent(t._id)}`;

/** Copy the public page's link (public tournaments past their draft) */
export function ShareButton(props: { tournament: Tournament }) {
  const { t } = useLingui();
  const client = useClient();
  // the app address of this Zrzur, not the page the app happens to run on
  const origin = () =>
    eventAppOrigin(client().configuration?.app, location.origin);
  const [copied, setCopied] = createSignal<"yes" | "no">();
  const copy = () => {
    const done = (value: "yes" | "no") => {
      setCopied(value);
      setTimeout(() => setCopied(undefined), 2500);
    };
    if (!navigator.clipboard) return done("no");
    navigator.clipboard.writeText(publicLink(origin(), props.tournament)).then(
      () => done("yes"),
      () => done("no"),
    );
  };
  return (
    <Show when={props.tournament.public && props.tournament.status !== "Draft"}>
      <Button
        size="sm"
        variant="tonal"
        data-testid="share-link"
        aria-label={t`Copy the link to the public bracket`}
        onPress={copy}
      >
        <Icon name={copied() === "yes" ? "check" : "link"} size={16} />
        {copied() === "yes"
          ? t`Link copied`
          : copied() === "no"
            ? t`Couldn't copy the link`
            : t`Copy link`}
      </Button>
    </Show>
  );
}

/** The veto, the league's round days and the weekly repeat, as facts */
export function MoreFacts(props: { tournament: Tournament }) {
  const { t } = useLingui();
  const labels = useTournamentLabels();
  return (
    <>
      <Show when={props.tournament.veto}>
        {(veto) => (
          <div>
            <dt>{t`Map veto`}</dt>
            <dd title={veto().maps.join(" · ")}>
              {t`${plural(veto().maps.length, { one: "# map", other: "# maps" })}, ${plural(veto().bans, { one: "# ban", other: "# bans" })}`}
            </dd>
          </div>
        )}
      </Show>
      <Show when={props.tournament.round_days}>
        {(days) => (
          <div>
            <dt>{t`Rounds`}</dt>
            <dd>{t`${plural(days(), { one: "# day each", other: "# days each" })}, players pick the time`}</dd>
          </div>
        )}
      </Show>
      <Show when={props.tournament.repeat_weekly}>
        <div>
          <dt>{t`Repeats`}</dt>
          <dd>{t`Every week`}</dd>
        </div>
      </Show>
    </>
  );
}

/** Links to the edition this one was copied from, and the next one */
export function Editions(props: { server: Server; tournament: Tournament }) {
  const navigate = useNavigate();
  const go = (id: string) =>
    navigate(`/server/${props.server.id}/tournaments/${id}`);
  return (
    <Show when={props.tournament.copied_from || props.tournament.next_edition}>
      <EditionLinks data-testid="editions">
        <Show when={props.tournament.copied_from}>
          {(id) => (
            <Button size="xs" variant="text" onPress={() => go(id())}>
              <Icon name="caret-left" size={14} />
              <Trans>Previous edition</Trans>
            </Button>
          )}
        </Show>
        <Show when={props.tournament.next_edition}>
          {(id) => (
            <Button
              size="xs"
              variant="text"
              data-testid="next-edition"
              onPress={() => go(id())}
            >
              <Trans>Next edition</Trans>
              <Icon name="caret-right" size={14} />
            </Button>
          )}
        </Show>
      </EditionLinks>
    </Show>
  );
}

/**
 * The vote for the most valuable player, after the final: everyone who
 * played votes once for someone else who played, for three days; then the
 * MVP gets a trophy on their profile.
 */
export function MvpPanel(props: {
  server: Server;
  tournament: Tournament;
  participants: Participant[];
  now: number;
  userName: (user: string) => string;
}) {
  const { t } = useLingui();
  const client = useClient();
  const labels = useTournamentLabels();
  const me = () => client().user?.id;
  const [vote, { mutate }] = createResource(
    () =>
      props.tournament.status === "Finished" ? props.tournament._id : undefined,
    (id) =>
      tournamentApi(client())
        .mvp(props.server.id, id)
        .catch(() => undefined),
  );
  const [query, setQuery] = createSignal("");
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<unknown>();

  const winner = () => props.tournament.mvp ?? vote()?.mvp ?? undefined;
  const open = () => !!vote() && mvpOpen(props.tournament, vote()!, props.now);
  const players = createMemo(() => mvpCandidates(props.participants));
  const voter = () => !!me() && players().includes(me()!);
  const total = () =>
    (vote()?.counts ?? []).reduce((sum, row) => sum + row.votes, 0);
  const leaders = () =>
    [...(vote()?.counts ?? [])].sort((a, b) => b.votes - a.votes).slice(0, 5);
  const choices = createMemo(() => {
    const words = query().trim().toLowerCase();
    return players()
      .filter((user) => user !== me())
      .filter(
        (user) => !words || props.userName(user).toLowerCase().includes(words),
      )
      .slice(0, 12);
  });

  const cast = async (user: string) => {
    if (pending()) return;
    setPending(true);
    setError(undefined);
    try {
      const next: MvpVote = await tournamentApi(client()).voteMvp(
        props.server.id,
        props.tournament._id,
        user,
      );
      mutate(next);
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  };

  return (
    <Show when={winner() || vote()}>
      <Box data-testid="mvp">
        <BoxHead>
          <h2>
            <Trans>Most valuable player</Trans>
          </h2>
          <Show when={open()}>
            <Chip data-testid="mvp-closes">
              {t`Vote closes ${labels.when(vote()!.closes_at)}`}
            </Chip>
          </Show>
        </BoxHead>
        <Show
          when={winner()}
          fallback={
            <Show when={!open()}>
              <Note>
                <Trans>The vote is closed.</Trans>
              </Note>
            </Show>
          }
        >
          {(user) => (
            <Winner data-testid="mvp-winner">
              <Icon name="star" size={20} />
              <strong dir="auto">{props.userName(user())}</strong>
              <Note>
                <Trans>Voted MVP by the players. It's on their profile.</Trans>
              </Note>
            </Winner>
          )}
        </Show>

        <Show when={!winner() && leaders().length}>
          <Tally data-testid="mvp-tally">
            <For each={leaders()}>
              {(row) => (
                <li data-mine={row.user === vote()?.mine ? "" : undefined}>
                  <span dir="auto">{props.userName(row.user)}</span>
                  <Bar
                    aria-hidden="true"
                    style={{
                      "--share": `${total() ? (row.votes / total()) * 100 : 0}%`,
                    }}
                  />
                  <b>{labels.number(row.votes)}</b>
                </li>
              )}
            </For>
          </Tally>
        </Show>

        <Show when={open() && !winner()}>
          <Show
            when={voter()}
            fallback={
              <Note>
                <Trans>Players of this tournament vote.</Trans>
              </Note>
            }
          >
            <Show when={vote()?.mine}>
              {(mine) => (
                <Note data-testid="mvp-mine">
                  <Trans>
                    You voted for <bdi>{props.userName(mine())}</bdi>. A vote
                    can't be changed.
                  </Trans>
                </Note>
              )}
            </Show>
            {/* one vote each: the server refuses a second (already_voted) */}
            <Show when={!vote()?.mine}>
              <TextField
                label={t`Find a player`}
                value={query()}
                onInput={(event) => setQuery(event.currentTarget.value)}
                data-testid="mvp-search"
              />
              <Choices>
                <For
                  each={choices()}
                  fallback={
                    <Note>
                      <Trans>No player by that name.</Trans>
                    </Note>
                  }
                >
                  {(user) => (
                    <li>
                      <span dir="auto">{props.userName(user)}</span>
                      <Button
                        size="xs"
                        variant={vote()?.mine === user ? "filled" : "tonal"}
                        isDisabled={pending() || vote()?.mine === user}
                        data-testid="mvp-vote"
                        onPress={() => void cast(user)}
                      >
                        {vote()?.mine === user ? t`Your vote` : t`Vote`}
                      </Button>
                    </li>
                  )}
                </For>
              </Choices>
            </Show>
          </Show>
        </Show>
        <Show when={error()}>
          <Problem role="alert" data-testid="mvp-error">
            <TournamentError error={error()} server={props.server} />
          </Problem>
        </Show>
      </Box>
    </Show>
  );
}

const EditionLinks = styled("div", {
  base: { display: "flex", gap: "8px", flexWrap: "wrap" },
});

const Winner = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "8px",
    "--z-icon-color": "var(--z-accent)",
    "& strong": { fontSize: "16px" },
    "& p": { flexBasis: "100%" },
  },
});

const Tally = styled("ol", {
  base: {
    margin: 0,
    padding: 0,
    listStyle: "none",
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    "& li": {
      display: "grid",
      gridTemplateColumns: "minmax(0, 10rem) 1fr auto",
      alignItems: "center",
      gap: "8px",
      fontSize: "13px",
    },
    "& li span": {
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& li b": { fontVariantNumeric: "tabular-nums" },
    "& li[data-mine] span": { fontWeight: 650 },
  },
});

const Bar = styled("i", {
  base: {
    height: "6px",
    borderRadius: "999px",
    background: "var(--z-bg-input)",
    overflow: "hidden",
    position: "relative",
    _after: {
      content: '""',
      position: "absolute",
      insetBlock: 0,
      insetInlineStart: 0,
      width: "var(--share)",
      borderRadius: "inherit",
      background: "var(--z-accent)",
    },
  },
});

const Choices = styled("ul", {
  base: {
    margin: 0,
    padding: 0,
    listStyle: "none",
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
    gap: "6px",
    "& li": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: "6px 8px",
      borderRadius: "var(--z-radius-sm, 8px)",
      background: "var(--z-bg-input)",
      fontSize: "13px",
    },
    "& li span": {
      flex: 1,
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
});
