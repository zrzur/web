import {
  Match,
  Show,
  Switch,
  createEffect,
  createSignal,
  on,
  onCleanup,
} from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useVoice } from "@revolt/rtc";
import type { ShareCap } from "@revolt/rtc/screenShare";
import { Button } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { commentaryChannel } from "./Commentary";
import {
  canReopen,
  clockOf,
  closedReason,
  minutesLeft,
  onAirOf,
} from "./commentaryTime";
import { onTournamentEvent } from "./live";
import { LevelLock, LiveDot, TournamentError } from "./parts";
import { type ServerPerks, serverPerks, tournamentsOn } from "./serverSettings";
import {
  type Tournament,
  type TournamentView,
  errorReason,
  forgetRunning,
  runningTournaments,
  tournamentApi,
} from "./tournamentApi";

/** The running tournament whose commentary room this channel is */
export function findCommentaryTournament(
  list: Tournament[],
  channelId: string,
): Tournament | undefined {
  return list.find(
    (item) =>
      item.commentary?.enabled !== false &&
      commentaryChannel(item) === channelId,
  );
}

/**
 * The strip over a tournament's commentary room (proposal 0007, "Server
 * cost"): how long it has been on air, on a free server the time left, a
 * calm notice ten minutes before the time limit closes it (or when the
 * server says so with `TournamentCommentaryClosing`), and once it closed
 * "The broadcast ended" with a reopen button for organisers, referees and
 * the commentators. Any other voice room shows nothing, and so does a
 * server that does not send `on_air_since` yet.
 */
export function CommentaryStrip(props: { channel: Channel }) {
  const { t } = useLingui();
  const client = useClient();
  const voice = useVoice();
  /** Zrzur sends this listener the voice only: too many are watching */
  const voiceOnly = () =>
    voice.voiceOnly?.() === true && voice.channel()?.id === props.channel.id;

  const serverId = () => props.channel.serverId;
  const [tournament, setTournament] = createSignal<Tournament>();
  const [view, setView] = createSignal<Omit<TournamentView, "tournament">>({});
  const [announced, setAnnounced] = createSignal<number>();
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<unknown>();
  /** Why the last reopen was refused (`daily_limit`, `instance_busy`) */
  const [refusal, setRefusal] = createSignal<string>();
  const reason = () =>
    closedReason(limited(), refusal(), tournament()?.commentary?.closed_reason);
  // a room switched off or a tournament that is over can't go back on air
  const reopenable = () =>
    reason() === "daily_limit" || reason() === "instance_busy";

  let token = 0;
  const loadView = async (server: string, id: string) => {
    const mine = token;
    try {
      const { tournament: value, ...rest } = await tournamentApi(client()).get(
        server,
        id,
      );
      if (mine !== token) return;
      setTournament(value);
      setView(rest);
    } catch {
      // the room still works; the strip just stays as it was
    }
  };
  const find = async () => {
    const server = serverId();
    const mine = ++token;
    setTournament(undefined);
    setView({});
    setAnnounced(undefined);
    if (!server || !tournamentsOn(client(), server)) return;
    try {
      const list = await runningTournaments(client(), server);
      if (mine !== token) return;
      const found = findCommentaryTournament(list, props.channel.id);
      if (!found) return;
      setTournament(found);
      void loadView(server, found._id);
    } catch {
      // not a commentary room as far as this client can tell
    }
  };
  // the server's tournament settings arrive after the page: look again then
  createEffect(
    on(
      () => [
        props.channel.id,
        !!serverId() && tournamentsOn(client(), serverId()!),
      ],
      () => void find(),
    ),
  );

  onTournamentEvent(client(), (event) => {
    const current = tournament();
    if (event.server && event.server !== serverId()) return;
    if (event.kind === "closing") {
      if (current && event.tournament === current._id)
        setAnnounced(event.closesAt ?? Date.now() + 10 * 60 * 1000);
      return;
    }
    if (event.kind === "tournament" || event.kind === "delete")
      forgetRunning(event.server ?? serverId());
    if (event.kind !== "tournament") return;
    if (!current) {
      // a room made just now (the tournament started)
      if (
        event.object &&
        commentaryChannel(event.object) === props.channel.id
      ) {
        setTournament(event.object);
        void loadView(event.object.server, event.object._id);
      }
      return;
    }
    if (event.tournament !== current._id) return;
    if (event.object) setTournament(event.object);
    else if (event.partial) setTournament({ ...current, ...event.partial });
    else void loadView(current.server, current._id);
  });

  // the organisers switched the commentary off: its room goes away, so the
  // call in it ends too instead of showing "connected" to a room that is gone
  createEffect(
    on(
      () => {
        const value = tournament();
        return (
          !!value &&
          (value.commentary?.enabled === false ||
            (value.commentary !== undefined &&
              commentaryChannel(value) !== props.channel.id))
        );
      },
      (off) => {
        if (off && voice.channel()?.id === props.channel.id)
          voice.disconnect();
      },
      { defer: true },
    ),
  );

  // a new commentary session (reopened) or a close forgets the announced end
  createEffect(
    on(
      () => [
        tournament()?.commentary?.on_air_since,
        tournament()?.commentary?.closed_at,
      ],
      () => setAnnounced(undefined),
      { defer: true },
    ),
  );

  const [now, setNow] = createSignal(Date.now());
  const timer = setInterval(() => setNow(Date.now()), 1000);
  onCleanup(() => clearInterval(timer));

  const perks = (): ServerPerks =>
    serverId() ? serverPerks(client(), serverId()!) : {};
  const hours = () => perks().tournament_commentary_hours;
  const air = () => onAirOf(tournament(), hours(), now(), announced());
  /** A free server: the broadcast has a time limit */
  const limited = () => (hours() ?? 0) > 0 || air().limited;
  const server = () => client().servers.get(serverId() ?? "");
  const allowed = () => canReopen(tournament(), client().user?.id, view());

  const reopen = async () => {
    const value = tournament();
    if (!value || pending()) return;
    setPending(true);
    setError(undefined);
    try {
      const next = await tournamentApi(client()).commentaryOpen(
        value.server,
        value._id,
      );
      if (next && typeof next === "object" && "_id" in next)
        setTournament(next);
      setAnnounced(undefined);
    } catch (err) {
      setError(err);
      setRefusal(errorReason(err));
    } finally {
      setPending(false);
    }
  };

  // the free time is per server per day (UTC); without the number the
  // line still says Level 3 has no limit
  const limitLine = () =>
    hours()
      ? t`On free servers the commentary runs up to ${plural(hours()!, { one: "# hour", other: "# hours" })} a day; Level 3 has no limit.`
      : t`Level 3 has no commentary time limit.`;

  return (
    <Show when={tournament() && (air().since !== undefined || air().ended)}>
      <Strip data-testid="commentary-strip" role="status">
        <Show
          when={air().ended}
          fallback={
            <>
              <Line>
                <LiveDot aria-hidden="true" />
                <Icon name="microphone" size={16} />
                <span data-testid="commentary-on-air">
                  {t`On air`} <bdi dir="ltr">{clockOf(air().elapsed ?? 0)}</bdi>
                </span>
                <Show when={limited() && air().left !== undefined}>
                  <span aria-hidden="true">·</span>
                  <span data-testid="commentary-time-left">
                    <Trans>
                      <bdi dir="ltr">{clockOf(air().left!)}</bdi> left today
                    </Trans>
                  </span>
                </Show>
              </Line>
              <Show when={voiceOnly()}>
                <Calm data-testid="commentary-voice-only">
                  <span>
                    {t`Zrzur is showing the voice only right now: too many people are watching.`}
                  </span>
                </Calm>
              </Show>
              <Show when={air().closing}>
                <Calm data-testid="commentary-closing">
                  <span>
                    {t`The commentary closes in ${plural(minutesLeft(air().left ?? 0), { one: "# minute", other: "# minutes" })}.`}{" "}
                    <Show when={limited()}>{limitLine()}</Show>
                  </span>
                  <Show when={limited()}>
                    <LevelLock server={server()} />
                  </Show>
                </Calm>
              </Show>
            </>
          }
        >
          <Line data-testid="commentary-ended">
            <Icon name="microphone-slash" size={16} />
            <strong>
              <Trans>The commentary has closed</Trans>
            </strong>
          </Line>
          <Switch
            fallback={
              <Calm data-testid="commentary-busy">
                <span>{t`Zrzur is busy right now. Try again later.`}</span>
              </Calm>
            }
          >
            <Match when={reason() === "daily_limit"}>
              <Calm data-testid="commentary-used-up">
                <span>
                  {t`Today's commentary time is used up; it opens again tomorrow. Level 3 has no limit.`}
                </span>
                <LevelLock server={server()} />
              </Calm>
            </Match>
            <Match when={reason() === "organiser"}>
              <Calm data-testid="commentary-switched-off">
                <span>{t`The organisers turned the commentary off.`}</span>
              </Calm>
            </Match>
            <Match when={reason() === "tournament_over"}>
              <Calm data-testid="commentary-over">
                <span>{t`The tournament has finished, so the commentary closed.`}</span>
              </Calm>
            </Match>
          </Switch>
          <Show when={allowed() && reopenable()}>
            <div>
              <Button
                size="sm"
                variant="tonal"
                isDisabled={pending()}
                data-testid="commentary-reopen"
                onPress={() => void reopen()}
              >
                <Icon name="microphone" size={14} />
                <Trans>Reopen the commentary</Trans>
              </Button>
            </div>
          </Show>
          <Show when={error()}>
            <small role="alert">
              <TournamentError error={error()} server={server()} />
            </small>
          </Show>
        </Show>
      </Strip>
    </Show>
  );
}

/**
 * Beside the share button of a commentator in the commentary room: the
 * quality the room allows, and on a free server what Level 3 gives
 */
export function CommentaryShareQuality(props: {
  cap: ShareCap;
  serverId?: string;
}) {
  const { t } = useLingui();
  const client = useClient();
  const perks = (): ServerPerks =>
    props.serverId ? serverPerks(client(), props.serverId) : {};
  const top = () => {
    const value = perks().top?.tournament_screen_quality;
    return value === 720 || value === 1080 ? value : 1080;
  };
  // the same words as the share dialog's qualities (not translated there)
  const label = (cap: ShareCap) =>
    cap === 720 ? "720p · 30 FPS" : "1080p · 60 FPS";
  const raised = () => props.cap < top();

  return (
    <Quality
      data-testid="commentary-share-quality"
      title={t`Screen share in the commentary room: up to ${label(props.cap)}`}
    >
      <span dir="ltr">{label(props.cap)}</span>
      <Show when={raised()}>
        <span class="top">{t`${label(top())} with Level 3`}</span>
        <LevelLock server={client().servers.get(props.serverId ?? "")} />
      </Show>
    </Quality>
  );
}

const Strip = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "6px",
    margin: "0 12px 8px",
    padding: "8px 12px",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
    "& small": { fontSize: "12px" },
  },
});

const Line = styled("div", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "8px",
    fontWeight: 600,
    fontVariantNumeric: "tabular-nums",
    "--z-icon-color": "var(--z-fg-secondary)",
    "& strong": { color: "var(--z-fg-primary)" },
  },
});

/** A calm line: muted text, no warning colour */
const Calm = styled("div", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "6px",
    fontSize: "12px",
    color: "var(--z-fg-muted)",
  },
});

const Quality = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "6px",
    paddingInline: "4px",
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--z-fg-secondary)",
    fontVariantNumeric: "tabular-nums",
    "& .top": { fontWeight: 400, color: "var(--z-fg-muted)" },
  },
});
