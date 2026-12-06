import { Match, Show, Switch, createResource } from "solid-js";

import { Trans } from "@lingui/solid/macro";
import type { Client } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useInstance } from "@revolt/instance";
import { RenderAnchor } from "@revolt/markdown/plugins/anchors";

/** The system message kinds tournaments post */
export const TOURNAMENT_KINDS = [
  "tournament_registration_open",
  "tournament_started",
  "tournament_match_result",
  "tournament_champion",
  "tournament_match_ready",
] as const;

export type TournamentKind = (typeof TOURNAMENT_KINDS)[number];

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
};

/**
 * The kind of a tournament system message the SDK does not know yet: it
 * turns them into text "<kind> is not supported."
 */
export function tournamentKindOf(content: string | undefined) {
  const kind = /^(tournament_[a-z_]+) is not supported\.$/.exec(
    content ?? "",
  )?.[1];
  return (TOURNAMENT_KINDS as readonly string[]).includes(kind ?? "")
    ? (kind as TournamentKind)
    : undefined;
}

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
      <strong>{system()?.name}</strong>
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
              <strong>{system()!.winner_name}</strong> beat{" "}
              <strong>{system()!.loser_name}</strong>{" "}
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
              <strong>{system()!.champion_name}</strong> won {link()}.
              Congratulations!
            </Trans>
          </Match>
          <Match when={props.kind === "tournament_match_ready"}>
            <Trans>
              Your match in {link()} is ready.{" "}
              <RenderAnchor href={matchHref()}>Open the match</RenderAnchor> and
              mark yourselves ready.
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
