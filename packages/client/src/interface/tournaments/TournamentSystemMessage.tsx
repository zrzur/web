import { Match, Show, Switch, createResource } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import type { Client } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useInstance } from "@revolt/instance";
import { RenderAnchor } from "@revolt/markdown/plugins/anchors";

import { useTournamentLabels } from "./labels";
import { type TournamentKind, tournamentKindOf } from "./systemKinds";

export { tournamentKindOf };

/** A tournament system message, as the API sends it */
export type TournamentSystem = {
  type: TournamentKind;
  id: string;
  name: string;
  match_id?: string;
  winner_name?: string;
  loser_name?: string;
  score_winner?: number;
  score_loser?: number;
  champion?: string;
  champion_name?: string;
  /** Check-in: when it closes (the start) */
  closes_at?: string | number;
  /** Rescheduled: the new start, and check-in minutes before it */
  starts_at?: string | number;
  checkin_minutes?: number;
  /** Cancelled on its own (`not_enough_participants`, `tournaments_turned_off`) or disputed (`reports_differ`, `no_result`, `both_absent`) */
  reason?: string;
  /** A reported result, side a then side b */
  score_a?: number;
  score_b?: number;
};

/** Messages read once each (they never change) */
const known = new Map<string, Promise<TournamentSystem | undefined>>();

/** The message's own fields, read from the API once */
export function readTournamentSystem(
  client: Client,
  channel: string,
  message: string,
) {
  let found = known.get(message);
  if (!found) {
    found = client.api
      .raw<{ system?: TournamentSystem }>(
        "get",
        `/channels/${encodeURIComponent(channel)}/messages/${encodeURIComponent(message)}`,
      )
      .then((answer) => answer?.system)
      .catch(() => {
        known.delete(message);
        return undefined;
      });
    known.set(message, found);
  }
  return found;
}

/**
 * Registration open, started, a match result, the champion and "your match
 * is ready", each with a link to the tournament or the match
 */
export function TournamentSystemMessage(props: {
  kind: TournamentKind;
  channelId: string;
  messageId: string;
  serverId?: string;
}) {
  const client = useClient();
  const instance = useInstance();
  const labels = useTournamentLabels();
  const [system] = createResource(
    () => [props.channelId, props.messageId] as const,
    ([channel, message]) => readTournamentSystem(client(), channel, message),
  );

  const href = (path = "") =>
    instance.href(
      `/server/${props.serverId}/tournaments/${system()?.id ?? ""}${path}`,
    );
  const link = () => (
    <RenderAnchor href={href()}>
      <strong dir="auto">{system()?.name}</strong>
    </RenderAnchor>
  );
  const matchHref = () => href(`/matches/${system()?.match_id ?? ""}`);

  return (
    <Line data-testid="tournament-system" data-kind={props.kind}>
      <Show
        when={system()}
        fallback={
          <Switch fallback={<Trans>A tournament has news.</Trans>}>
            <Match when={props.kind === "tournament_registration_open"}>
              <Trans>Registration for a tournament is open.</Trans>
            </Match>
            <Match when={props.kind === "tournament_started"}>
              <Trans>A tournament has started.</Trans>
            </Match>
            <Match when={props.kind === "tournament_champion"}>
              <Trans>A tournament has its champion.</Trans>
            </Match>
          </Switch>
        }
      >
        <Switch>
          <Match when={props.kind === "tournament_registration_open"}>
            <Trans>Registration is open for {link()}. Sign up now!</Trans>
          </Match>
          <Match when={props.kind === "tournament_started"}>
            <Trans>{link()} has started. Good luck to everyone!</Trans>
          </Match>
          <Match when={props.kind === "tournament_match_result"}>
            <Trans>
              <strong dir="auto">{system()!.winner_name}</strong> beat{" "}
              <strong dir="auto">{system()!.loser_name}</strong>{" "}
              <RenderAnchor href={matchHref()}>
                <bdi>
                  {system()!.score_winner}–{system()!.score_loser}
                </bdi>
              </RenderAnchor>{" "}
              in {link()}.
            </Trans>
          </Match>
          <Match when={props.kind === "tournament_champion"}>
            <Trans>
              <strong dir="auto">{system()!.champion_name}</strong> won {link()}
              . Congratulations!
            </Trans>
          </Match>
          <Match when={props.kind === "tournament_match_ready"}>
            <Trans>
              Your match in {link()} is ready.{" "}
              <RenderAnchor href={matchHref()}>Open the match</RenderAnchor> and
              mark yourselves ready.
            </Trans>
          </Match>
          <Match when={props.kind === "tournament_checkin_open"}>
            <Trans>
              Check-in for {link()} is open until{" "}
              <bdi>{labels.when(system()!.closes_at)}</bdi>. Check in on the
              tournament page to keep your place.
            </Trans>
          </Match>
          <Match when={props.kind === "tournament_checkin_reminder"}>
            <Trans>
              Check-in for {link()} closes soon (
              <bdi>{labels.when(system()!.closes_at)}</bdi>). If you have not
              checked in yet, do it now or you lose your place.
            </Trans>
          </Match>
          <Match when={props.kind === "tournament_checkin_missed"}>
            <Trans>
              {link()} has started. Entries that did not check in lost their
              place.
            </Trans>
          </Match>
          <Match when={props.kind === "tournament_cancelled"}>
            <Switch fallback={<Trans>{link()} was called off.</Trans>}>
              <Match when={system()!.reason === "not_enough_participants"}>
                <Trans>
                  {link()} was called off: not enough entries checked in.
                </Trans>
              </Match>
              <Match when={system()!.reason === "tournaments_turned_off"}>
                <Trans>
                  {link()} was called off: tournaments were turned off in this
                  server.
                </Trans>
              </Match>
            </Switch>
          </Match>
          <Match when={props.kind === "tournament_rescheduled"}>
            <Show
              when={system()!.checkin_minutes}
              fallback={
                <Trans>
                  {link()} has a new start:{" "}
                  <bdi>{labels.when(system()!.starts_at)}</bdi>.
                </Trans>
              }
            >
              <Trans>
                {link()} has a new start:{" "}
                <bdi>{labels.when(system()!.starts_at)}</bdi>. Check-in opens{" "}
                {system()!.checkin_minutes} minutes before.
              </Trans>
            </Show>
          </Match>
          <Match when={props.kind === "tournament_promoted"}>
            <Trans>
              Good news: you moved up from the waitlist and have a place in{" "}
              {link()}.
            </Trans>
          </Match>
          <Match when={props.kind === "tournament_waitlisted"}>
            <Trans>
              The places in {link()} were reduced: you are on the waitlist
              again.
            </Trans>
          </Match>
          <Match when={props.kind === "tournament_match_disputed"}>
            <Switch
              fallback={
                <Trans>
                  A <RenderAnchor href={matchHref()}>match</RenderAnchor> in{" "}
                  {link()} needs a referee.
                </Trans>
              }
            >
              <Match when={system()!.reason === "reports_differ"}>
                <Trans>
                  The two sides reported different results in a{" "}
                  <RenderAnchor href={matchHref()}>match</RenderAnchor> in{" "}
                  {link()}. A referee is needed.
                </Trans>
              </Match>
              <Match when={system()!.reason === "no_result"}>
                <Trans>
                  A <RenderAnchor href={matchHref()}>match</RenderAnchor> in{" "}
                  {link()} has no result yet. A referee is needed.
                </Trans>
              </Match>
              <Match when={system()!.reason === "both_absent"}>
                <Trans>
                  Neither side showed up for a{" "}
                  <RenderAnchor href={matchHref()}>match</RenderAnchor> in{" "}
                  {link()}. A referee is needed.
                </Trans>
              </Match>
            </Switch>
          </Match>
          <Match when={props.kind === "tournament_result_reported"}>
            <Trans>
              A result was reported in {link()}:{" "}
              <RenderAnchor href={matchHref()}>
                <bdi>
                  {system()!.score_a}–{system()!.score_b}
                </bdi>
              </RenderAnchor>
              . Open the match and report the same score to confirm it.
            </Trans>
          </Match>
        </Switch>
      </Show>
    </Line>
  );
}

const Line = styled("span", {
  base: {
    overflowWrap: "anywhere",
  },
});
