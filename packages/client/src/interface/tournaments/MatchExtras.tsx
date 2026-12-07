import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { Button, DateTimeField } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { useTournamentLabels } from "./labels";
import {
  Box,
  BoxHead,
  Chip,
  ControlRow,
  Note,
  Problem,
  TournamentError,
} from "./parts";
import {
  type Match,
  type MatchSlot,
  type Tournament,
  type TournamentVeto,
  stampMs,
  tournamentApi,
} from "./tournamentApi";
import {
  roundWindow,
  schedulable,
  seriesMaps,
  vetoRemaining,
  vetoTurn,
} from "./tournamentRules";

type Props = {
  server: Server;
  tournament: Tournament;
  match: Match;
  /** The side the viewer is captain of */
  mySide?: MatchSlot;
  /** Organiser or referee */
  referee: boolean;
  now: number;
  /** A side's name ("To be decided" while empty) */
  sideName: (slot: MatchSlot) => string;
  onChanged: (match: Match) => void;
};

/** A request that shows its own error and hands the new match up */
function useRun(props: Props) {
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<unknown>();
  const run = async (action: () => Promise<Match>) => {
    if (pending()) return;
    setPending(true);
    setError(undefined);
    try {
      props.onChanged(await action());
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  };
  return { pending, error, run };
}

/**
 * The map veto before a match: the captains ban in turn (side A first),
 * then pick a map for each game; the last map left is the decider. Every
 * map shows what happened to it and by whom; the captain whose turn it is
 * presses a map to ban or pick it.
 */
export function VetoPanel(props: Props & { veto: TournamentVeto }) {
  const { t } = useLingui();
  const client = useClient();
  const labels = useTournamentLabels();
  const { pending, error, run } = useRun(props);

  const turn = () => vetoTurn(props.veto, props.match);
  const open = () =>
    ["Ready", "Running"].includes(props.match.status) &&
    !props.match.reports?.a &&
    !props.match.reports?.b &&
    !!props.match.a &&
    !!props.match.b;
  const myTurn = () => open() && !!turn() && turn()!.slot === props.mySide;
  const stepOf = (map: string) =>
    (props.match.veto ?? []).find((step) => step.map === map);
  const left = () => vetoRemaining(props.veto, props.match);
  const series = () => seriesMaps(props.match);

  const status = () => {
    const now = turn();
    if (!now)
      return series().length
        ? t`The veto is over. Maps in play order below.`
        : t`The veto is over.`;
    if (!open()) return t`The veto starts when the match is ready.`;
    const name = props.sideName(now.slot);
    if (now.slot === props.mySide)
      return now.action === "Ban"
        ? t`Your turn: ban a map.`
        : t`Your turn: pick the map for game ${series().length + 1}.`;
    return now.action === "Ban"
      ? t`Waiting for ${name} to ban a map.`
      : t`Waiting for ${name} to pick a map.`;
  };

  return (
    <Box data-testid="veto">
      <BoxHead>
        <h2>
          <Trans>Map veto</Trans>
        </h2>
        <Chip>
          {t`${labels.number((props.match.veto ?? []).length)} of ${labels.number(
            Math.min(
              props.veto.maps.length,
              props.veto.bans + props.match.best_of,
            ),
          )} steps`}
        </Chip>
      </BoxHead>
      <Note
        data-testid="veto-status"
        data-turn={myTurn() ? "" : undefined}
        aria-live="polite"
      >
        {status()}
      </Note>
      <Maps role="group" aria-label={t`Maps`}>
        <For each={props.veto.maps}>
          {(map) => {
            const step = () => stepOf(map);
            const game = () => series().indexOf(map) + 1;
            return (
              <MapTile
                type="button"
                data-testid="veto-map"
                data-state={step()?.action.toLowerCase() ?? "open"}
                data-side={step()?.slot ?? undefined}
                disabled={!myTurn() || !!step() || pending()}
                aria-label={
                  step()
                    ? `${map}: ${labels.vetoAction(step()!.action)}`
                    : myTurn()
                      ? turn()!.action === "Ban"
                        ? t`Ban ${map}`
                        : t`Pick ${map}`
                      : map
                }
                onClick={() =>
                  void run(() =>
                    tournamentApi(client()).veto(
                      props.server.id,
                      props.tournament._id,
                      props.match._id,
                      map,
                    ),
                  )
                }
              >
                <strong dir="auto">{map}</strong>
                <Show
                  when={step()}
                  fallback={
                    <Show when={myTurn()}>
                      <small>
                        {turn()!.action === "Ban" ? t`Ban` : t`Pick`}
                      </small>
                    </Show>
                  }
                >
                  {(done) => (
                    <small>
                      <Show
                        when={done().action !== "Ban"}
                        fallback={
                          <>
                            <Icon name="prohibit" size={12} />
                            {done().slot
                              ? t`Banned by ${props.sideName(done().slot!)}`
                              : labels.vetoAction("Ban")}
                          </>
                        }
                      >
                        {done().action === "Decider"
                          ? t`Game ${game()} · decider`
                          : t`Game ${game()} · ${props.sideName(done().slot!)}`}
                      </Show>
                    </small>
                  )}
                </Show>
              </MapTile>
            );
          }}
        </For>
      </Maps>
      <Show when={!turn() && series().length}>
        <Note data-testid="veto-series">
          <Icon name="game-controller" size={14} />{" "}
          {series()
            .map((map, index) => `${index + 1}. ${map}`)
            .join(" · ")}
        </Note>
      </Show>
      <Show when={open() && turn() && left().length === 1}>
        <Note>
          <Trans>The last map left becomes the decider by itself.</Trans>
        </Note>
      </Show>
      <Show when={error()}>
        <Problem role="alert" data-testid="veto-error">
          <TournamentError error={error()} server={props.server} />
        </Problem>
      </Show>
    </Box>
  );
}

/**
 * League and group play: when the match is played. A captain proposes a
 * time inside the round's days, the other captain agrees (or proposes
 * another); an organiser or a referee sets it at once. Times show in the
 * viewer's own time zone.
 */
export function SchedulePanel(props: Props) {
  const { t } = useLingui();
  const client = useClient();
  const labels = useTournamentLabels();
  const { pending, error, run } = useRun(props);

  const window = () =>
    roundWindow(props.tournament, props.match.round, props.match.ready_at);
  const scheduled = () => stampMs(props.match.scheduled_at);
  const proposal = () => props.match.proposal ?? undefined;
  const theirs = () =>
    !!proposal() && !!props.mySide && proposal()!.slot !== props.mySide;
  const canSet = () =>
    props.tournament.status === "Running" &&
    props.match.status !== "Done" &&
    !props.match.result &&
    (props.referee || !!props.mySide);

  const start = () => {
    const w = window();
    const soon = Math.ceil((props.now + 60 * 60_000) / (15 * 60_000));
    const earliest = new Date(soon * 15 * 60_000);
    if (w && earliest.getTime() < w.from) return new Date(w.from);
    return earliest;
  };
  const [at, setAt] = createSignal<Date>(start());
  const problem = () => {
    const ms = at().getTime();
    if (ms < props.now) return t`Pick a time that hasn't passed yet.`;
    const w = window();
    if (w && (ms < w.from || ms >= w.until))
      return t`Pick a time inside this round's days.`;
    return undefined;
  };
  const send = (value: Date) =>
    run(() =>
      tournamentApi(client()).schedule(
        props.server.id,
        props.tournament._id,
        props.match._id,
        value,
      ),
    );

  return (
    <Show when={schedulable(props.tournament, props.match)}>
      <Box data-testid="schedule">
        <BoxHead>
          <h2>
            <Trans>Match time</Trans>
          </h2>
          <Show when={!Number.isNaN(scheduled())}>
            <Chip data-testid="schedule-agreed" data-tone="success">
              <Icon name="check" size={12} />
              <Trans>Agreed</Trans>
            </Chip>
          </Show>
        </BoxHead>
        <Show when={window()}>
          {(w) => (
            <Note>
              {t`Round ${props.match.round} is played between ${labels.when(w().from)} and ${labels.when(w().until)}.`}
            </Note>
          )}
        </Show>
        <Show
          when={!Number.isNaN(scheduled())}
          fallback={
            <Note data-testid="schedule-none">
              <Trans>No time agreed yet.</Trans>
            </Note>
          }
        >
          <When data-testid="schedule-when">
            <Icon name="calendar" size={16} />
            <strong>{labels.when(scheduled(), true)}</strong>
            <small>{labels.zone()}</small>
          </When>
        </Show>
        <Show when={proposal()}>
          {(p) => (
            <Proposal data-testid="schedule-proposal">
              <span>
                {t`${props.sideName(p().slot)} proposed ${labels.when(p().at, true)}.`}
              </span>
              <Show when={theirs() && canSet()}>
                <Button
                  size="sm"
                  variant="filled"
                  isDisabled={pending()}
                  data-testid="schedule-accept"
                  onPress={() => void send(new Date(stampMs(p().at)))}
                >
                  <Icon name="check" size={16} />
                  <Trans>Agree to this time</Trans>
                </Button>
              </Show>
              <Show when={!theirs() && p().slot === props.mySide}>
                <Note>
                  <Trans>Waiting for the other captain to agree.</Trans>
                </Note>
              </Show>
            </Proposal>
          )}
        </Show>
        <Show when={canSet()}>
          {/* one row, one height: the field's message goes under the row */}
          <ControlRow>
            <DateTimeField
              label={
                props.referee
                  ? t`Set the time`
                  : proposal()
                    ? t`Or propose another time`
                    : t`Propose a time`
              }
              value={at()}
              min={new Date(Math.max(props.now, window()?.from ?? 0))}
              error={false}
              testId="schedule-at"
              onChange={setAt}
            />
            <Button
              size="xl"
              variant={props.referee || !proposal() ? "filled" : "tonal"}
              isDisabled={pending() || !!problem()}
              data-testid="schedule-send"
              onPress={() => void send(at())}
            >
              {props.referee ? t`Set the time` : t`Propose`}
            </Button>
          </ControlRow>
          <Show when={problem()}>
            <Problem role="alert" data-testid="schedule-problem">
              {problem()}
            </Problem>
          </Show>
          <Note>
            <Show
              when={props.referee}
              fallback={
                <Trans>
                  The time is agreed when the other captain proposes the same
                  one. Both sides are reminded 10 minutes before.
                </Trans>
              }
            >
              <Trans>
                As an organiser or referee you set the time for both sides.
              </Trans>
            </Show>
          </Note>
        </Show>
        <Show when={error()}>
          <Problem role="alert" data-testid="schedule-error">
            <TournamentError error={error()} server={props.server} />
          </Problem>
        </Show>
      </Box>
    </Show>
  );
}

const Maps = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(132px, 1fr))",
    gap: "8px",
  },
});

const MapTile = styled("button", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "4px",
    minHeight: "56px",
    padding: "10px 12px",
    borderRadius: "var(--z-radius-sm, 8px)",
    border: "1px solid var(--z-border-subtle)",
    background: "var(--z-bg-input)",
    color: "var(--z-fg-primary)",
    font: "inherit",
    textAlign: "start",
    cursor: "pointer",
    transition: "border-color 120ms, background 120ms",
    "& strong": {
      fontSize: "14px",
      fontWeight: 650,
      overflowWrap: "anywhere",
    },
    "& small": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      fontSize: "12px",
      color: "var(--z-fg-secondary)",
      "--z-icon-color": "currentColor",
    },
    _hover: { borderColor: "var(--z-border-strong)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "1px",
    },
    _disabled: {
      cursor: "default",
      _hover: { borderColor: "var(--z-border-subtle)" },
    },
    "&[data-state=ban]": {
      opacity: 0.55,
      "& strong": { textDecoration: "line-through" },
    },
    "&[data-state=pick], &[data-state=decider]": {
      borderColor: "var(--z-accent)",
      boxShadow: "inset 0 0 0 1px var(--z-accent)",
    },
  },
});

const When = styled("p", {
  base: {
    margin: 0,
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "8px",
    fontSize: "15px",
    "& small": { fontSize: "12px", color: "var(--z-fg-muted)" },
  },
});

const Proposal = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "8px 12px",
    padding: "10px 12px",
    borderRadius: "var(--z-radius-sm, 8px)",
    background: "var(--z-bg-input)",
    fontSize: "14px",
    "& > span": { flex: "1 1 200px", minWidth: 0 },
  },
});

