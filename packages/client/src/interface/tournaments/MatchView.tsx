import {
  For,
  Show,
  createEffect,
  createResource,
  createSignal,
  on,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useInstance } from "@revolt/instance";
import { useModals } from "@revolt/modal";
import { isOwnDomain } from "@revolt/modal/modals/ownLink";
import { useNavigate } from "@revolt/routing";
import { useState } from "@revolt/state";
import {
  Avatar,
  Button,
  NumberStepper,
  Segmented,
  TextField,
} from "@revolt/ui";
import {
  defaultAvatarFor,
  withDefaultAvatar,
} from "@revolt/ui/components/features/profiles/sampleAvatars";
import { Icon } from "@revolt/ui/icons/Icon";

import { entryPictureUrl } from "./EntryPicture";

import { bracketOf } from "./bracketLayout";
import { CommentaryBadge } from "./Commentary";
import { GameArt } from "./GameArt";
import { useTournamentLabels } from "./labels";
import { SchedulePanel, VetoPanel } from "./MatchExtras";
import { matchTitle } from "./MatchList";
import {
  Actions,
  Box,
  BoxHead,
  Chip,
  ControlRow,
  Field,
  LiveBadge,
  Note,
  Problem,
  ToneIcon,
  TournamentError,
} from "./parts";
import {
  type LogEntry,
  type Match,
  type MatchReport,
  type MatchSlot,
  type Participant,
  type Tournament,
  fileUrl,
  tournamentApi,
} from "./tournamentApi";
import {
  MAX_SCORE,
  canSetResult,
  noShowFrom,
  scoreProblem,
} from "./tournamentRules";

/** Screenshots a report may carry (the server's limit) */
const MAX_EVIDENCE = 4;

/**
 * One match: both sides, best of, ready, the score each side reports with
 * screenshots, the dispute and the referee's decision, the stream and the
 * match rooms
 */
export function MatchView(props: {
  server: Server;
  tournament: Tournament;
  match: Match;
  /** Every match of the tournament (what this one fed) */
  matches?: Match[];
  participants: Participant[];
  /** The viewer's own entry */
  entry?: Participant;
  referee: boolean;
  organiser: boolean;
  now: number;
  name: (participant?: string | null) => string;
  userName: (user: string) => string;
  onChanged: (match: Match) => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const instance = useInstance();
  const { openModal } = useModals();
  const state = useState();
  const navigate = useNavigate();
  const labels = useTournamentLabels();
  const api = () => tournamentApi(client());
  const me = () => client().user?.id;

  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<unknown>();
  async function run(action: () => Promise<Match | Tournament | void>) {
    if (pending()) return;
    setPending(true);
    setError(undefined);
    try {
      const value = await action();
      if (value && "round" in value) props.onChanged(value);
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  }

  const participant = (slot: MatchSlot) =>
    props.participants.find((p) => p._id === props.match[slot]);
  const sideName = (slot: MatchSlot) =>
    participant(slot)?.name ?? t`To be decided`;
  /** The side the viewer reports for: captain of a side, or the solo player */
  const mySide = (): MatchSlot | undefined => {
    if (!props.entry || props.entry.captain !== me()) return undefined;
    if (props.match.a === props.entry._id) return "a";
    if (props.match.b === props.entry._id) return "b";
    return undefined;
  };
  /** The viewer's own entry plays in this match (captain or not) */
  const inThisMatch = () =>
    !!props.entry &&
    (props.match.a === props.entry._id || props.match.b === props.entry._id);
  const playing = () =>
    ["Ready", "Running", "Disputed"].includes(props.match.status);
  const ready = (slot: MatchSlot) =>
    slot === "a" ? !!props.match.ready_a : !!props.match.ready_b;
  const report = (slot: MatchSlot) => props.match.reports?.[slot] ?? undefined;
  const isFinal = () => {
    const part = bracketOf(props.match.bracket);
    return part.kind === "GrandFinal";
  };
  const noShowLeft = () => {
    const at = noShowFrom(props.match, props.tournament);
    if (at === undefined || props.match.status !== "Ready") return undefined;
    return at + props.tournament.no_show_minutes * 60_000 - props.now;
  };
  const commentator = () =>
    !!me() && (props.tournament.commentary?.commentators ?? []).includes(me()!);

  // report form
  const [scoreA, setScoreA] = createSignal(0);
  const [scoreB, setScoreB] = createSignal(0);
  const [evidence, setEvidence] = createSignal<{ id: string; name: string }[]>(
    [],
  );
  const [uploading, setUploading] = createSignal(false);
  let fileInput: HTMLInputElement | undefined;
  /** The most games one side can win */
  const scoreMax = () =>
    props.match.best_of <= 1
      ? MAX_SCORE
      : Math.floor(props.match.best_of / 2) + 1;
  const [triedReport, setTriedReport] = createSignal(false);
  // your own last report fills the form, after a reload too; a live update
  // never overwrites what you have started to change
  let scoreTyped = false;
  createEffect(
    on(
      () => {
        const side = mySide();
        return side ? report(side) : undefined;
      },
      (mine) => {
        if (!mine || scoreTyped) return;
        setScoreA(mine.score_a);
        setScoreB(mine.score_b);
      },
    ),
  );
  const reportProblem = () =>
    scoreProblem(props.match.best_of, scoreA(), scoreB());
  const problemText = (problem?: string) =>
    problem === "tie"
      ? t`A match has a winner: the scores can't be level.`
      : problem === "tooMany"
        ? props.match.best_of <= 1
          ? t`Scores go up to ${MAX_SCORE}.`
          : t`More games than a best of ${props.match.best_of} has.`
        : problem === "short"
          ? t`The winner needs ${Math.floor(props.match.best_of / 2) + 1} wins in a best of ${props.match.best_of}.`
          : problem === "negative"
            ? t`Scores are whole numbers, 0 or more.`
            : undefined;

  async function addEvidence(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    setError(undefined);
    try {
      for (const file of [...files].slice(
        0,
        MAX_EVIDENCE - evidence().length,
      )) {
        const id = await client().uploadFile(
          "attachments",
          file,
          instance.mediaUrl,
        );
        setEvidence([...evidence(), { id, name: file.name }]);
      }
    } catch (err) {
      setError(err);
    } finally {
      setUploading(false);
    }
  }

  const sendReport = () => {
    setTriedReport(true);
    if (reportProblem()) return;
    void run(() =>
      api().report(props.server.id, props.tournament._id, props.match._id, {
        score_a: scoreA(),
        score_b: scoreB(),
        evidence: evidence().map((file) => file.id),
      }),
    );
  };

  // referee form
  const [refA, setRefA] = createSignal(0);
  const [refB, setRefB] = createSignal(0);
  const [refWinner, setRefWinner] = createSignal<MatchSlot>("a");
  const [refReason, setRefReason] = createSignal("");
  const [triedResolve, setTriedResolve] = createSignal(false);
  const resolveProblem = () => {
    if (!refReason().trim()) return t`Say why, for the log.`;
    if (refA() < 0 || refB() < 0) return problemText("negative");
    if (refWinner() === "a" && refA() < refB())
      return t`The winner's score is lower than the other side's.`;
    if (refWinner() === "b" && refB() < refA())
      return t`The winner's score is lower than the other side's.`;
    return undefined;
  };
  const resolve = () => {
    setTriedResolve(true);
    if (resolveProblem()) return;
    const winner = props.match[refWinner()];
    if (!winner) return;
    void run(() =>
      api().resolve(props.server.id, props.tournament._id, props.match._id, {
        score_a: refA(),
        score_b: refB(),
        winner,
        reason: refReason().trim(),
      }),
    );
  };

  const [stream, setStream] = createSignal(props.match.stream_url ?? "");
  // the field follows live updates until someone types in it
  let streamTyped = false;
  createEffect(
    on(
      () => props.match.stream_url,
      (url) => {
        if (!streamTyped) setStream(url ?? "");
      },
      { defer: true },
    ),
  );
  const streamProblem = () =>
    stream().trim() && !/^https:\/\/\S+$/i.test(stream().trim())
      ? t`A stream address starts with https://`
      : undefined;

  const channelHref = (id?: string | null) =>
    id && client().channels.get(id)
      ? `/server/${props.server.id}/channel/${id}`
      : undefined;

  /** A person's own picture, or their default face: never initials */
  const pictureOf = (id: string) => {
    props.userName(id); // asks the server for people not known yet
    return (
      withDefaultAvatar(client().users.get(id)?.avatarURL) ??
      defaultAvatarFor(id)
    );
  };
  /** A side's picture: the player's avatar, or the team's logo */
  const entryPicture = (entry: Participant) =>
    entryPictureUrl(client(), entry, props.tournament.team_size);

  /** "Quarter-final · Match 3": the round, and which of its matches */
  const title = () => {
    const round = matchTitle(
      labels,
      props.tournament,
      props.matches ?? [props.match],
      props.match,
    );
    const siblings = (props.matches ?? []).filter(
      (m) =>
        m.round === props.match.round &&
        bracketOf(m.bracket).kind === bracketOf(props.match.bracket).kind &&
        bracketOf(m.bracket).index === bracketOf(props.match.bracket).index,
    ).length;
    const number = props.match.position + 1;
    return siblings > 1 ? `${round} · ${t`Match ${number}`}` : round;
  };

  /** The referee's decision as the log keeps it (who and why) */
  const [settled] = createResource(
    () =>
      (props.referee || props.organiser) &&
      props.match.result?.decided === "Referee"
        ? props.match._id
        : undefined,
    async (id) =>
      (
        await api()
          .log(props.server.id, props.tournament._id)
          .catch(() => [] as LogEntry[])
      )
        .filter((item) => item.action === "Resolve" && item.target === id)
        .at(-1),
  );

  /** Both sides reported, and not the same score */
  const reportsDiffer = () => {
    const a = report("a");
    const b = report("b");
    return !!a && !!b && (a.score_a !== b.score_a || a.score_b !== b.score_b);
  };

  /** Who won: a side's entry id against the result */
  const won = (slot: MatchSlot) => {
    const p = participant(slot);
    const result = props.match.result;
    return !!result && !!p && result.winner === p._id;
  };

  /**
   * One side of the face-off: the picture over the name, who plays, and
   * the side's state under them (winner, ready), centred in its half
   */
  const side = (slot: MatchSlot) => {
    const p = participant(slot);
    return (
      <Fighter
        data-won={won(slot) ? "" : undefined}
        data-lost={props.match.result && !won(slot) ? "" : undefined}
        data-mine={p && p._id === props.entry?._id ? "" : undefined}
        data-testid={`match-side-${slot}`}
      >
        <Portrait>
          <Avatar
            size={64}
            src={p ? entryPicture(p) : undefined}
            fallback={p ? p.name : "?"}
          />
          <Show when={won(slot)}>
            <Crown aria-hidden="true">
              <Icon name="trophy" size={14} />
            </Crown>
          </Show>
        </Portrait>
        <SideName dir="auto">{p ? p.name : t`To be decided`}</SideName>
        <Show
          when={p && props.tournament.team_size > 1}
          fallback={
            <Show when={p && client().users.get(p.captain)?.username}>
              {(username) => <Handle>@{username()}</Handle>}
            </Show>
          }
        >
          <Members>
            <For each={p!.members}>
              {(member) => (
                <span>
                  <Avatar
                    size={20}
                    src={pictureOf(member)}
                    fallback={props.userName(member)}
                  />
                  <bdi>{props.userName(member)}</bdi>
                </span>
              )}
            </For>
          </Members>
        </Show>
        <Show when={won(slot)}>
          <Chip data-tone="success">
            <Icon name="trophy" size={14} />
            {t`Winner`}
          </Chip>
        </Show>
        <Show when={props.match.status === "Ready" && p}>
          <Chip data-tone={ready(slot) ? undefined : "warning"}>
            {ready(slot) ? t`Ready` : t`Not ready yet`}
          </Chip>
        </Show>
        <Show when={p && mySide() && mySide() !== slot}>
          <Button
            size="xs"
            variant="text"
            onPress={() =>
              openModal({
                type: "report_content",
                client: client(),
                target: {
                  kind: "User",
                  id: p!.captain,
                  label: `${p!.name} · ${props.tournament.name}`,
                },
              })
            }
          >
            <Icon name="flag" size={14} />
            <Trans>Report</Trans>
          </Button>
        </Show>
      </Fighter>
    );
  };

  /** A report says who won and by how much, never a bare "0–1" */
  const reportLine = (slot: MatchSlot, value: MatchReport) => {
    const winner = value.score_a > value.score_b ? "a" : "b";
    const high = Math.max(value.score_a, value.score_b);
    const low = Math.min(value.score_a, value.score_b);
    // left to right in every language, as a score is written ("2–1")
    const score = `⁦${high}–${low}⁩`;
    return (
      <ReportRow data-testid={`report-${slot}`}>
        <strong dir="auto">{participant(slot)?.name ?? "?"}</strong>
        {/* a function child: the names may arrive after the report */}
        <span>
          {(() => {
            const winnerName = sideName(winner);
            return (
              <Trans>
                says <bdi>{winnerName}</bdi> won {score}
              </Trans>
            );
          })()}
        </span>
        <Note>
          <Show when={props.tournament.team_size > 1}>
            <bdi>{props.userName(value.by)}</bdi>
            {" · "}
          </Show>
          {labels.when(value.at)}
        </Note>
        <Show when={value.evidence.length}>
          <Shots>
            <For each={value.evidence}>
              {(file, index) => (
                <a
                  href={fileUrl(instance.mediaUrl, file)}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={t`Screenshot ${index() + 1}`}
                >
                  <img
                    src={fileUrl(instance.mediaUrl, file)}
                    alt={t`Screenshot ${index() + 1}`}
                    loading="lazy"
                  />
                </a>
              )}
            </For>
          </Shots>
        </Show>
      </ReportRow>
    );
  };

  return (
    <Stack data-testid="match-view">
      <Box>
        <BoxHead>
          <GameArt tournament={props.tournament} size={36} radius="8px" />
          <h2 data-testid="match-title">{title()}</h2>
          <Show
            when={props.match.status !== "Running"}
            fallback={
              <LiveBadge data-testid="match-status">
                {t({ message: "Live", context: "tournament status" })}
              </LiveBadge>
            }
          >
            <Chip
              data-testid="match-status"
              data-tone={
                props.match.status === "Disputed" ? "warning" : undefined
              }
            >
              <ToneIcon
                tone={props.match.status === "Disputed" ? "warning" : undefined}
              />
              {labels.matchStatus(props.match.status)}
            </Chip>
          </Show>
        </BoxHead>
        <CommentaryBadge
          tournament={props.tournament}
          match={props.match._id}
        />
        {/* the face-off: side A, the score between them, side B; in
            Arabic A sits on the right, as it is read first */}
        <Faceoff>
          {side("a")}
          <Middle>
            <Show
              when={props.match.result}
              fallback={
                <Versus aria-hidden="true">
                  <Trans context="tournament match">vs</Trans>
                </Versus>
              }
            >
              {(result) => (
                <ScoreLine data-testid="match-score">
                  <Score data-won={won("a") ? "" : undefined}>
                    {result().score_a}
                  </Score>
                  <Colon aria-hidden="true">:</Colon>
                  <Score data-won={won("b") ? "" : undefined}>
                    {result().score_b}
                  </Score>
                </ScoreLine>
              )}
            </Show>
            <small>{t`Best of ${props.match.best_of}`}</small>
          </Middle>
          {side("b")}
        </Faceoff>
        <Show when={props.match.result}>
          {(result) => (
            <Note data-testid="match-result">
              {t`${props.name(result().winner)} won ${Math.max(result().score_a, result().score_b)}–${Math.min(result().score_a, result().score_b)}.`}{" "}
              {labels.decided(result().decided)}
            </Note>
          )}
        </Show>
        <Show when={settled()}>
          {(item) => (
            <Settled data-testid="match-settled">
              <Icon name="gavel" size={16} />
              <div>
                <span>
                  <Trans>
                    Settled by <bdi>{props.userName(item().actor)}</bdi>,{" "}
                    {labels.when(item().at)}
                  </Trans>
                </span>
                <Show when={item().reason}>
                  <q>
                    <bdi>{item().reason}</bdi>
                  </q>
                </Show>
              </div>
            </Settled>
          )}
        </Show>
        <Show when={isFinal() && props.tournament.status === "Finished"}>
          <Note>
            <Icon name="trophy" size={14} />{" "}
            <Trans>The grand final decided the champion.</Trans>
          </Note>
        </Show>

        {/* rooms, stream: at most 32 matches have rooms at once */}
        <Show
          when={
            props.tournament.room_category &&
            !props.match.text_channel &&
            !props.match.voice_channel &&
            ["Ready", "Running"].includes(props.match.status)
          }
        >
          <Note data-testid="match-no-room">
            <Trans>
              This match plays without its own rooms: only so many matches can
              have them at once.
            </Trans>
          </Note>
        </Show>
        <Actions>
          <Show when={channelHref(props.match.text_channel)}>
            {(href) => (
              <Button
                size="sm"
                variant="tonal"
                onPress={() => navigate(href())}
              >
                <Icon name="hash" size={16} />
                <Trans>Match chat</Trans>
              </Button>
            )}
          </Show>
          <Show when={channelHref(props.match.voice_channel)}>
            {(href) => (
              <Button
                size="sm"
                variant="tonal"
                onPress={() => navigate(href())}
              >
                <Icon name="speaker-high" size={16} />
                <Trans>Match voice</Trans>
              </Button>
            )}
          </Show>
          <Show when={props.match.stream_url}>
            <StreamLink
              href={props.match.stream_url!}
              target="_blank"
              rel="noopener noreferrer nofollow ugc"
              data-testid="match-stream"
              onClick={(event) => {
                // a referee or organiser typed this address: the same
                // warning as a link in a message before leaving Zrzur
                let url: URL;
                try {
                  url = new URL(props.match.stream_url!);
                } catch {
                  event.preventDefault();
                  return;
                }
                if (url.protocol !== "https:") {
                  event.preventDefault();
                  return;
                }
                if (isOwnDomain(url) || state.linkSafety.isTrusted(url)) return;
                event.preventDefault();
                openModal({
                  type: "link_warning",
                  url,
                  display: url.toString(),
                });
              }}
            >
              <Icon name="video-camera" size={16} />
              <Trans>Watch the stream</Trans>
              <Icon name="arrow-square-out" size={14} />
            </StreamLink>
          </Show>
          <Show
            when={
              (commentator() || props.organiser) &&
              props.tournament.commentary?.enabled &&
              props.tournament.commentary.match !== props.match._id &&
              playing()
            }
          >
            <Button
              size="sm"
              variant="tonal"
              isDisabled={pending()}
              data-testid="commentary-point"
              onPress={() =>
                void run(() =>
                  api().commentaryMatch(
                    props.server.id,
                    props.tournament._id,
                    props.match._id,
                  ),
                )
              }
            >
              <Icon name="microphone" size={16} />
              <Trans>Comment on this match</Trans>
            </Button>
          </Show>
        </Actions>
      </Box>

      {/* ready */}
      <Show when={props.match.status === "Ready" && mySide()}>
        <Box data-testid="match-ready">
          <Show
            when={!ready(mySide()!)}
            fallback={
              <Note>
                <Trans>
                  You said you're ready. The match starts when both sides are.
                </Trans>
              </Note>
            }
          >
            <p>
              <Show
                when={props.tournament.team_size > 1}
                fallback={
                  <Trans>Your match is ready. Say so when you're there.</Trans>
                }
              >
                <Trans>
                  Your match is ready. Say so when your team is there.
                </Trans>
              </Show>
            </p>
            <Actions>
              <Button
                size="sm"
                variant="filled"
                isDisabled={pending()}
                data-testid="ready-button"
                onPress={() =>
                  void run(() =>
                    api().ready(
                      props.server.id,
                      props.tournament._id,
                      props.match._id,
                    ),
                  )
                }
              >
                <Icon name="check" size={16} />
                <Show
                  when={props.tournament.team_size > 1}
                  fallback={<Trans>I'm ready</Trans>}
                >
                  <Trans>We're ready</Trans>
                </Show>
              </Button>
              <Show when={noShowLeft() !== undefined}>
                <Note>{t`A side not ready in ${labels.countdown(noShowLeft()!)} loses by no-show.`}</Note>
              </Show>
            </Actions>
          </Show>
        </Box>
      </Show>

      {/* league time, map veto */}
      <SchedulePanel
        server={props.server}
        tournament={props.tournament}
        match={props.match}
        mySide={mySide()}
        referee={props.referee || props.organiser}
        now={props.now}
        sideName={sideName}
        onChanged={props.onChanged}
      />
      <Show when={props.tournament.veto && props.match.a && props.match.b}>
        <VetoPanel
          server={props.server}
          tournament={props.tournament}
          veto={props.tournament.veto!}
          match={props.match}
          mySide={mySide()}
          referee={props.referee || props.organiser}
          now={props.now}
          sideName={sideName}
          onChanged={props.onChanged}
        />
      </Show>

      {/* dispute */}
      <Show when={props.match.status === "Disputed"}>
        <DisputeNote role="status" data-testid="match-disputed">
          <Icon name="warning" size={20} />
          <div>
            <strong>
              <Trans>
                The reports don't match. A referee looks at both and decides.
              </Trans>
            </strong>
            <Show when={!report("a") && !report("b")}>
              <span>
                <Trans>Neither side showed up in time.</Trans>
              </span>
            </Show>
          </div>
        </DisputeNote>
      </Show>

      {/* reports */}
      <Show when={report("a") || report("b")}>
        <Box>
          <BoxHead>
            <h2>
              <Trans>Reported scores</Trans>
            </h2>
            <Show when={reportsDiffer()}>
              <Chip data-tone="warning" data-testid="reports-differ">
                <ToneIcon tone="warning" />
                {t`The reports differed`}
              </Chip>
            </Show>
          </BoxHead>
          <Show when={report("a")}>{(value) => reportLine("a", value())}</Show>
          <Show when={report("b")}>{(value) => reportLine("b", value())}</Show>
          <Show
            when={
              (report("a") ? 1 : 0) + (report("b") ? 1 : 0) === 1 &&
              props.match.status !== "Done"
            }
          >
            <Note>
              <Trans>
                Waiting for the other side's report. The same score from both
                decides the match.
              </Trans>
            </Note>
          </Show>
        </Box>
      </Show>

      {/* report your score */}
      <Show
        when={
          mySide() &&
          ["Ready", "Running", "Disputed"].includes(props.match.status) &&
          props.match.a &&
          props.match.b
        }
      >
        <Box data-testid="report-form">
          <h2>
            <Show
              when={report(mySide()!)}
              fallback={<Trans>Report the score</Trans>}
            >
              <Trans>Change your report</Trans>
            </Show>
          </h2>
          <ScoreEntry
            nameA={participant("a")?.name}
            nameB={participant("b")?.name}
            a={scoreA()}
            b={scoreB()}
            max={scoreMax()}
            invalid={triedReport() && !!reportProblem()}
            onA={(value) => {
              scoreTyped = true;
              setScoreA(value);
            }}
            onB={(value) => {
              scoreTyped = true;
              setScoreB(value);
            }}
            id="report-score"
          />
          <Show when={triedReport() && reportProblem()}>
            <Problem role="alert" data-testid="report-problem">
              {problemText(reportProblem())}
            </Problem>
          </Show>
          <Field>
            <span>
              <Trans>Screenshots (optional)</Trans>
            </span>
            <input
              ref={fileInput}
              type="file"
              hidden
              accept="image/png,image/jpeg,image/webp"
              multiple
              data-testid="report-files"
              onChange={(event) => {
                void addEvidence(event.currentTarget.files);
                event.currentTarget.value = "";
              }}
            />
            <Upload>
              <Button
                size="xl"
                variant="tonal"
                isDisabled={uploading() || evidence().length >= MAX_EVIDENCE}
                data-testid="report-add-files"
                onPress={() => fileInput?.click()}
              >
                <Icon name="upload-simple" size={16} />
                <Show when={uploading()} fallback={t`Add screenshots`}>
                  {t`Uploading…`}
                </Show>
              </Button>
              <small>{t`Up to ${MAX_EVIDENCE}. They help a referee if the reports differ.`}</small>
            </Upload>
          </Field>
          <Show when={evidence().length}>
            <Files>
              <For each={evidence()}>
                {(file) => (
                  <li>
                    <Icon name="image" size={14} />
                    <span dir="auto">{file.name}</span>
                    <button
                      type="button"
                      aria-label={t`Remove ${file.name}`}
                      onClick={() =>
                        setEvidence(evidence().filter((f) => f.id !== file.id))
                      }
                    >
                      <Icon name="x" size={14} />
                    </button>
                  </li>
                )}
              </For>
            </Files>
          </Show>
          <Actions>
            <Button
              size="sm"
              variant="filled"
              isDisabled={pending() || uploading()}
              data-testid="report-send"
              onPress={sendReport}
            >
              <Trans>Send the score</Trans>
            </Button>
          </Actions>
        </Box>
      </Show>

      {/* referee: a decided match only while what it fed is undecided; not
          in a match you play in (the server refuses it: own_match) */}
      <Show
        when={
          props.referee &&
          !inThisMatch() &&
          props.match.a &&
          props.match.b &&
          props.tournament.status === "Running" &&
          canSetResult(props.match, props.matches ?? [])
        }
      >
        <Box data-testid="resolve-form">
          <h2>
            <Show
              when={props.match.status === "Done"}
              fallback={<Trans>Decide as referee</Trans>}
            >
              <Trans>Change the result as referee</Trans>
            </Show>
          </h2>
          <Note>
            <Trans>
              Your decision ends any dispute and is written in the tournament's
              log.
            </Trans>
          </Note>
          <ScoreEntry
            nameA={participant("a")?.name}
            nameB={participant("b")?.name}
            a={refA()}
            b={refB()}
            max={MAX_SCORE}
            onA={(n) => {
              setRefA(n);
              if (n !== refB()) setRefWinner(n > refB() ? "a" : "b");
            }}
            onB={(n) => {
              setRefB(n);
              if (n !== refA()) setRefWinner(n > refA() ? "b" : "a");
            }}
            id="resolve-score"
          />
          <Field data-testid="resolve-winner" data-wide="">
            <span id="resolve-winner-label">
              <Trans>Winner</Trans>
            </span>
            <Segmented
              value={refWinner()}
              aria-labelledby="resolve-winner-label"
              onChange={setRefWinner}
              options={[
                {
                  value: "a" as MatchSlot,
                  label: <span dir="auto">{participant("a")?.name}</span>,
                },
                {
                  value: "b" as MatchSlot,
                  label: <span dir="auto">{participant("b")?.name}</span>,
                },
              ]}
            />
          </Field>
          <TextField
            label={t`Reason`}
            value={refReason()}
            maxlength={500}
            data-testid="resolve-reason"
            onInput={(event) => setRefReason(event.currentTarget.value)}
          />
          <Show when={triedResolve() && resolveProblem()}>
            <Problem role="alert" data-testid="resolve-problem">
              {resolveProblem()}
            </Problem>
          </Show>
          <Actions>
            <Button
              size="sm"
              variant="filled"
              isDisabled={pending()}
              data-testid="resolve-send"
              onPress={resolve}
            >
              <Trans>Set the result</Trans>
            </Button>
          </Actions>
        </Box>
      </Show>

      {/* stream */}
      <Show
        when={
          (props.referee || props.organiser) && props.match.status !== "Done"
        }
      >
        <Box>
          <h2>
            <Trans>Stream</Trans>
          </h2>
          <ControlRow>
            <TextField
              label={t`Stream address`}
              value={stream()}
              placeholder="https://"
              type="url"
              maxlength={256}
              data-testid="stream-address"
              onInput={(event) => {
                streamTyped = true;
                setStream(event.currentTarget.value);
              }}
            />
            <Button
              size="xl"
              variant="tonal"
              isDisabled={
                pending() ||
                !!streamProblem() ||
                !stream().trim() ||
                stream().trim() === (props.match.stream_url ?? "")
              }
              data-testid="stream-save"
              onPress={() =>
                void run(() =>
                  api().stream(
                    props.server.id,
                    props.tournament._id,
                    props.match._id,
                    stream().trim(),
                  ),
                )
              }
            >
              {t`Save stream`}
            </Button>
          </ControlRow>
          <Show when={streamProblem()}>
            <Problem role="alert">{streamProblem()}</Problem>
          </Show>
          {/* removing only makes sense once there is a stream */}
          <Show when={props.match.stream_url}>
            <Actions>
              <Button
                size="sm"
                variant="text"
                isDisabled={pending()}
                data-testid="stream-remove"
                onPress={() => {
                  streamTyped = false;
                  setStream("");
                  void run(() =>
                    api().stream(
                      props.server.id,
                      props.tournament._id,
                      props.match._id,
                      "",
                    ),
                  );
                }}
              >
                <Icon name="x" size={16} />
                {t`Remove stream`}
              </Button>
            </Actions>
          </Show>
        </Box>
      </Show>

      <Show when={error()}>
        <Problem role="alert" data-testid="match-error">
          <TournamentError error={error()} server={props.server} />
        </Problem>
      </Show>
    </Stack>
  );
}

/**
 * Score entry laid out like a scoreboard: each side's name over its
 * stepper, a colon between them. Side A comes first in reading order, so
 * it sits on the right in Arabic, as the sides do in the header.
 */
function ScoreEntry(props: {
  nameA?: string;
  nameB?: string;
  a: number;
  b: number;
  max: number;
  invalid?: boolean;
  onA: (score: number) => void;
  onB: (score: number) => void;
  /** Test ids: `<id>-a`, `<id>-b` */
  id: string;
}) {
  const side = (slot: MatchSlot) => (
    <ScoreSide>
      <ScoreName dir="auto" title={slot === "a" ? props.nameA : props.nameB}>
        {slot === "a" ? props.nameA : props.nameB}
      </ScoreName>
      <NumberStepper
        size="lg"
        min={0}
        max={props.max}
        value={slot === "a" ? props.a : props.b}
        aria-label={slot === "a" ? props.nameA : props.nameB}
        aria-invalid={props.invalid}
        data-testid={`${props.id}-${slot}`}
        id={`${props.id}-${slot}`}
        onChange={(n) => (slot === "a" ? props.onA : props.onB)(n ?? 0)}
      />
    </ScoreSide>
  );
  return (
    <Scoreboard>
      {side("a")}
      <ScoreColon aria-hidden="true">:</ScoreColon>
      {side("b")}
    </Scoreboard>
  );
}

const Scoreboard = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1fr)",
    alignItems: "end",
    gap: "12px",
    padding: "12px",
    borderRadius: "var(--z-radius, 10px)",
    background: "var(--z-tile-bg, var(--z-bg-input))",
  },
});

const ScoreSide = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    minWidth: 0,
  },
});

const ScoreName = styled("span", {
  base: {
    fontSize: "14px",
    fontWeight: 650,
    lineHeight: 1.5,
    textAlign: "center",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

const ScoreColon = styled("span", {
  base: {
    height: "56px",
    display: "grid",
    placeItems: "center",
    fontSize: "24px",
    fontWeight: 700,
    color: "var(--z-fg-muted)",
  },
});

const Upload = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "8px",
    "& small": { fontSize: "12px", color: "var(--z-fg-muted)" },
  },
});

const Stack = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "16px", minWidth: 0 },
});

/**
 * The face-off: two halves and the score between them. One band in the
 * box's own tones (no colour on the surface); the winner shows on their
 * picture (an accent ring and a trophy) and in the bright score, the other
 * side steps back.
 */
const Faceoff = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1fr)",
    // both pictures on one line, whatever is under each name
    alignItems: "start",
    gap: "16px",
    padding: "24px 16px",
    borderRadius: "var(--z-shape-inner, 12px)",
    border: "1px solid var(--z-border-subtle, var(--z-card-border))",
    background: "color-mix(in srgb, var(--z-fg-primary) 2.5%, transparent)",
    _phone: { gap: "8px", padding: "16px 8px" },
  },
});

const Fighter = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    textAlign: "center",
    gap: "6px",
    minWidth: 0,
    "& > [data-tone]": { marginTop: "4px" },
  },
});

/** The picture, with the winner's ring and trophy */
const Portrait = styled("div", {
  base: {
    position: "relative",
    marginBottom: "6px",
    borderRadius: "50%",
    padding: "3px",
    boxShadow: "0 0 0 2px transparent",
    "[data-won] > &": { boxShadow: "0 0 0 2px var(--z-accent)" },
    "[data-lost] > &": { opacity: 0.7 },
  },
});

const Crown = styled("span", {
  base: {
    position: "absolute",
    insetInlineEnd: "-4px",
    bottom: "-2px",
    display: "grid",
    placeItems: "center",
    width: "26px",
    height: "26px",
    borderRadius: "50%",
    background: "var(--z-accent)",
    border: "3px solid var(--z-box-solid)",
    color: "white",
    "--z-icon-color": "white",
  },
});

const SideName = styled("strong", {
  base: {
    maxWidth: "100%",
    fontSize: "18px",
    lineHeight: "24px",
    fontWeight: 700,
    overflowWrap: "anywhere",
    "[data-lost] > &": { color: "var(--z-fg-secondary)" },
  },
});

const Handle = styled("small", {
  base: { fontSize: "13px", color: "var(--z-fg-muted)" },
});

/** Who plays for a team: each with their small picture */
const Members = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: "4px 12px",
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
    "& > span": { display: "inline-flex", alignItems: "center", gap: "6px" },
  },
});

/** Between the sides: the score (or "vs"), the best-of under it */
const Middle = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "8px",
    // the score level with the pictures' middle (picture 64 + ring 6)
    paddingTop: "10px",
    "& > small": {
      fontSize: "12px",
      fontWeight: 600,
      color: "var(--z-fg-muted)",
      whiteSpace: "nowrap",
    },
  },
});

/** Side A's score first in reading order, as the sides are */
const ScoreLine = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "4px 18px",
    borderRadius: "14px",
    background: "var(--z-bg-input)",
    border: "1px solid var(--z-border-subtle, var(--z-card-border))",
  },
});

const Score = styled("span", {
  base: {
    minWidth: "28px",
    textAlign: "center",
    fontSize: "28px",
    lineHeight: "44px",
    fontWeight: 750,
    fontVariantNumeric: "tabular-nums",
    color: "var(--z-fg-muted)",
    "&[data-won]": { color: "var(--z-fg-primary)" },
    _phone: { fontSize: "24px", lineHeight: "36px", minWidth: "20px" },
  },
});

const Colon = styled("span", {
  base: {
    fontSize: "24px",
    fontWeight: 700,
    color: "var(--z-fg-muted)",
  },
});

const Versus = styled("span", {
  base: {
    display: "grid",
    placeItems: "center",
    width: "52px",
    height: "52px",
    borderRadius: "50%",
    background: "var(--z-bg-input)",
    border: "1px solid var(--z-border-subtle, var(--z-card-border))",
    fontSize: "14px",
    fontWeight: 800,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
    color: "var(--z-fg-secondary)",
  },
});

/**
 * A dispute waiting for a referee: the plain box, the warning colour only
 * on its small icon (owner: no yellow frames, bars or fills)
 */
const DisputeNote = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "12px",
    padding: "12px 16px",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    fontSize: "14px",
    lineHeight: "20px",
    "--z-icon-color": "var(--z-warning)",
    "& > svg": { flex: "none" },
    "& > div": { display: "flex", flexDirection: "column", gap: "2px" },
    "& span": { fontSize: "13px", color: "var(--z-fg-secondary)" },
  },
});

/** The referee's decision: who, when, and the reason in their words */
const Settled = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "10px",
    padding: "10px 12px",
    borderRadius: "var(--z-shape-inner, 12px)",
    border: "1px solid var(--z-border-subtle, var(--z-card-border))",
    background: "color-mix(in srgb, var(--z-fg-primary) 2.5%, transparent)",
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
    "& > svg": { flex: "none", marginTop: "2px" },
    "& > div": {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      minWidth: 0,
    },
    "& q": { color: "var(--z-fg-primary)", overflowWrap: "anywhere" },
  },
});

const StreamLink = styled("a", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    minHeight: "32px",
    paddingInline: "12px",
    borderRadius: "999px",
    background: "var(--z-bg-input)",
    color: "var(--z-fg-primary)",
    fontSize: "14px",
    fontWeight: 600,
    textDecoration: "none",
    _hover: { background: "var(--z-nav-hover)" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
  },
});

const ReportRow = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "baseline",
    gap: "4px 8px",
    fontSize: "14px",
    paddingBlock: "8px",
    borderBottom: "1px solid var(--z-border-subtle)",
    "&:last-of-type": { borderBottom: 0 },
  },
});

const Shots = styled("div", {
  base: {
    flexBasis: "100%",
    display: "flex",
    gap: "8px",
    flexWrap: "wrap",
    "& img": {
      width: "96px",
      height: "64px",
      objectFit: "cover",
      borderRadius: "6px",
      border: "1px solid var(--z-border-subtle)",
    },
  },
});

const Files = styled("ul", {
  base: {
    margin: 0,
    padding: 0,
    listStyle: "none",
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    fontSize: "13px",
    "& li": { display: "flex", alignItems: "center", gap: "6px" },
    "& li span": {
      flex: 1,
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& button": {
      border: 0,
      background: "transparent",
      color: "var(--z-fg-secondary)",
      cursor: "pointer",
      display: "inline-grid",
      placeItems: "center",
      width: "28px",
      height: "28px",
      borderRadius: "6px",
      _hover: { background: "var(--z-nav-hover)" },
    },
  },
});
