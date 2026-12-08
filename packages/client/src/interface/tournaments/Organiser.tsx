import {
  For,
  Show,
  createEffect,
  createMemo,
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
import { Button, DateTimeField, TextField } from "@revolt/ui";
import {
  createSortList,
  sortListStyles,
} from "@revolt/ui/components/utils/sortList";
import { Icon } from "@revolt/ui/icons/Icon";

import { MemberPicker } from "../events/MemberPicker";

import { initialsOf } from "./ChampionTile";
import { useTournamentLabels } from "./labels";
import {
  Actions,
  Box,
  BoxHead,
  Chip,
  ConfirmButton,
  ControlRow,
  EmptyState,
  LimitHint,
  Note,
  Problem,
  SubFilters,
  ToneIcon,
  TournamentError,
  moveWithArrows,
} from "./parts";
import { limitOf, serverPerks } from "./serverSettings";
import {
  type LogEntry,
  type Participant,
  type ParticipantStatus,
  type StateStep,
  type Tournament,
  LOG_PAGE,
  stampMs,
  tournamentApi,
} from "./tournamentApi";
import {
  awaitingApproval,
  keepOrder,
  moveSeed,
  nextSteps,
  nextWeekly,
} from "./tournamentRules";

/** Entries shown per page of the participants list */
export const PAGE = 50;

/** The parts of the organiser's tools an action's answer shows in */
type Section = "run" | "approvals" | "referees" | "seeding";

/**
 * The organiser's tools: the steps taken by hand, editing, referees,
 * seeding (drag, or the arrow buttons) and entries waiting for approval
 */
export function OrganiserTools(props: {
  server: Server;
  tournament: Tournament;
  participants: Participant[];
  onTournament: (tournament: Tournament) => void;
  onParticipants: () => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const labels = useTournamentLabels();
  const api = () => tournamentApi(client());
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<unknown>();
  const [saved, setSaved] = createSignal<string>();
  /** Where the last action was: its answer shows there, next to it */
  const [at, setAt] = createSignal<Section>("run");

  async function run(
    action: () => Promise<unknown>,
    done?: string,
    section: Section = "run",
  ) {
    if (pending()) return;
    setAt(section);
    setPending(true);
    setError(undefined);
    setSaved(undefined);
    try {
      const value = await action();
      if (value && typeof value === "object" && "format" in value)
        props.onTournament(value as Tournament);
      if (done) setSaved(done);
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  }

  const runAt = (
    section: Section,
    action: () => Promise<unknown>,
    done?: string,
  ) => run(action, done, section);

  /** The answer of the last action, when it was in this section */
  const feedback = (section: Section) => (
    <>
      <Show when={at() === section && saved()}>
        <Note role="status">{saved()}</Note>
      </Show>
      <Show when={at() === section && error()}>
        <Problem role="alert" data-testid="organiser-error">
          <TournamentError error={error()} server={props.server} />
        </Problem>
      </Show>
    </>
  );

  const steps = () =>
    nextSteps(props.tournament.status, props.tournament.checkin_minutes);
  /** The life of the tournament as a row of steps, the current one marked */
  const stages = () => [
    { status: "Draft", label: t`Draft` },
    { status: "Registration", label: t`Registration` },
    ...(props.tournament.checkin_minutes
      ? [{ status: "CheckIn", label: t`Check-in` }]
      : []),
    {
      status: "Running",
      label: t({ message: "Playing", context: "tournament step" }),
    },
    {
      status: "Finished",
      label: t({ message: "Finished", context: "tournament list" }),
    },
  ];
  const stageState = (index: number) => {
    const now = stages().findIndex((s) => s.status === props.tournament.status);
    if (props.tournament.status === "Finished") return "done";
    if (now < 0) return "todo";
    return index < now ? "done" : index === now ? "now" : "todo";
  };
  const step = (to: StateStep) =>
    run(() => api().state(props.server.id, props.tournament._id, to));
  const stepLabel = (to: StateStep) =>
    ({
      open: t`Open registration`,
      checkin: t`Open check-in`,
      start: t`Start the tournament`,
      finish: t`Finish the tournament`,
      cancel: t`Cancel the tournament`,
    })[to];

  // referees
  const referees = () =>
    limitOf(serverPerks(client(), props.server.id), "tournament_referees");
  const [refs, setRefs] = createSignal<string[]>([]);
  createEffect(
    on(
      () => props.tournament.referees,
      (value) => setRefs([...(value ?? [])]),
    ),
  );
  const refsChanged = () =>
    refs().join() !== (props.tournament.referees ?? []).join();

  // seeding: the entries with a place, in seed order
  const seedable = createMemo(() =>
    props.participants
      .filter((p) => ["Registered", "CheckedIn"].includes(p.status))
      .sort(
        (a, b) =>
          (a.seed ?? 1e9) - (b.seed ?? 1e9) ||
          stampMs(a.created_at) - stampMs(b.created_at),
      ),
  );
  const [order, setOrder] = createSignal<string[]>([]);
  // an entry event keeps an order not saved yet: only who came or went
  // changes in it; an untouched order follows the server's
  createEffect(
    on(seedable, (list, before) => {
      const ids = list.map((p) => p._id);
      const untouched =
        !before || order().join() === before.map((p) => p._id).join();
      setOrder(untouched ? ids : keepOrder(order(), ids));
    }),
  );
  const seedsChanged = () =>
    order().join() !==
    seedable()
      .map((p) => p._id)
      .join();
  const nameOf = (id: string) =>
    props.participants.find((p) => p._id === id)?.name ?? id;
  const seedDrag = createSortList({
    onMove: (from, to) => setOrder(moveSeed(order(), from, to)),
  });
  onCleanup(() => seedDrag.dispose());
  const canSeed = () =>
    ["Draft", "Registration", "CheckIn"].includes(props.tournament.status);

  // only entries that wait for an organiser: an incomplete team is
  // Pending too, but waits for its players
  const pendingEntries = () =>
    awaitingApproval(props.tournament, props.participants);

  // a new edition: same settings, a new start (a week on by default)
  const over = () =>
    ["Finished", "Cancelled"].includes(props.tournament.status);
  const [againAt, setAgainAt] = createSignal(
    nextWeekly(props.tournament.starts_at, Date.now()),
  );
  const runAgain = () =>
    run(async () => {
      const copy = await api().clone(
        props.server.id,
        props.tournament._id,
        againAt(),
      );
      navigate(`/server/${props.server.id}/tournaments/${copy.tournament._id}`);
    });

  return (
    <Stack data-testid="organiser-tools">
      <Box>
        <BoxHead>
          <h2>
            <Trans>Run the tournament</Trans>
          </h2>
          {/* a finished or cancelled tournament can't be edited */}
          <Show
            when={!["Finished", "Cancelled"].includes(props.tournament.status)}
          >
            <Button
              size="sm"
              variant="tonal"
              onPress={() =>
                navigate(
                  `/server/${props.server.id}/tournaments/${props.tournament._id}/edit`,
                )
              }
              data-testid="tournament-edit"
            >
              <Icon name="pencil-simple" size={16} />
              <Trans>Edit</Trans>
            </Button>
          </Show>
        </BoxHead>
        <Steps data-testid="tournament-steps">
          <For each={stages()}>
            {(stage, index) => (
              <li data-state={stageState(index())}>
                <i aria-hidden="true">
                  <Show
                    when={stageState(index()) === "done"}
                    fallback={labels.number(index() + 1)}
                  >
                    <Icon name="check" size={14} />
                  </Show>
                </i>
                <span>{stage.label}</span>
              </li>
            )}
          </For>
        </Steps>
        <Show when={steps().some((to) => to !== "cancel")}>
          <Note>
            <Trans>
              Each step also happens by itself at its time. Take it now by hand
              if you need to.
            </Trans>
          </Note>
        </Show>
        <Actions>
          <For each={steps().filter((to) => to !== "cancel")}>
            {(to) => (
              <Show
                when={to === "start" || to === "finish"}
                fallback={
                  <Button
                    size="sm"
                    variant={
                      steps().filter((s) => s !== "cancel")[0] === to
                        ? "filled"
                        : "tonal"
                    }
                    isDisabled={pending()}
                    data-testid={`step-${to}`}
                    onPress={() => void step(to)}
                  >
                    {stepLabel(to)}
                  </Button>
                }
              >
                <ConfirmButton
                  disabled={pending()}
                  testId={`step-${to}`}
                  onConfirm={() => step(to)}
                >
                  {stepLabel(to)}
                </ConfirmButton>
              </Show>
            )}
          </For>
        </Actions>
        <Show when={steps().includes("start")}>
          <Note>
            <Trans>
              Starting drops entries that didn't check in, fills free places
              from the waitlist and draws the bracket.
            </Trans>
          </Note>
        </Show>
        <Show when={over()}>
          <Again data-testid="run-again">
            <Show
              when={props.tournament.next_edition}
              fallback={
                <>
                  <Note>
                    <Trans>
                      Run it again: a new draft with the same settings, rules
                      and questions. Entries and results don't carry over.
                    </Trans>
                  </Note>
                  <DateTimeField
                    label={t`The new edition starts`}
                    value={againAt()}
                    min={new Date()}
                    testId="run-again-at"
                    onChange={setAgainAt}
                    action={
                      <Button
                        size="xl"
                        variant="filled"
                        isDisabled={
                          pending() || againAt().getTime() < Date.now()
                        }
                        data-testid="run-again-button"
                        onPress={() => void runAgain()}
                      >
                        <Icon name="arrows-clockwise" size={16} />
                        <Trans>Run again</Trans>
                      </Button>
                    }
                  />
                </>
              }
            >
              {(next) => (
                <Note>
                  <Trans>The next edition is already made.</Trans>{" "}
                  <Button
                    size="xs"
                    variant="text"
                    onPress={() =>
                      navigate(
                        `/server/${props.server.id}/tournaments/${next()}`,
                      )
                    }
                  >
                    <Trans>Open it</Trans>
                  </Button>
                </Note>
              )}
            </Show>
          </Again>
        </Show>
        {feedback("run")}
      </Box>

      <Show when={pendingEntries().length}>
        <Box data-testid="approvals">
          <h2>
            {plural(pendingEntries().length, {
              one: "Waiting for approval (#)",
              other: "Waiting for approval (#)",
            })}
          </h2>
          <List>
            <For each={pendingEntries()}>
              {(entry) => (
                <li>
                  <span dir="auto">{entry.name}</span>
                  <Show when={props.tournament.team_size > 1}>
                    <Note>
                      {t`${entry.members.length} of ${plural(props.tournament.team_size, { one: "# player", other: "# players" })}`}
                    </Note>
                  </Show>
                  <EntryAnswers tournament={props.tournament} entry={entry} />
                  <Actions>
                    <Button
                      size="xs"
                      variant="filled"
                      isDisabled={pending()}
                      data-testid="approve"
                      onPress={() =>
                        void runAt("approvals", async () => {
                          await api().approve(
                            props.server.id,
                            props.tournament._id,
                            entry._id,
                          );
                          props.onParticipants();
                        })
                      }
                    >
                      <Trans>Approve</Trans>
                    </Button>
                    <ConfirmButton
                      disabled={pending()}
                      testId="reject"
                      onConfirm={() =>
                        runAt("approvals", async () => {
                          await api().reject(
                            props.server.id,
                            props.tournament._id,
                            entry._id,
                          );
                          props.onParticipants();
                        })
                      }
                    >
                      <Trans>Reject</Trans>
                    </ConfirmButton>
                  </Actions>
                </li>
              )}
            </For>
          </List>
          {feedback("approvals")}
        </Box>
      </Show>

      <Box>
        <h2>
          <Trans>Referees</Trans>
        </h2>
        <Note>
          <Trans>
            Referees settle disputes, set results and can disqualify, always
            with a reason. Organisers can always do the same.
          </Trans>
        </Note>
        <MemberPicker
          server={props.server}
          label={t`Referees`}
          value={refs()}
          onChange={setRefs}
          max={referees().max ?? 20}
          testId="referees-picker"
        />
        <LimitHint {...referees()} server={props.server} />
        <Show when={refsChanged()}>
          <Actions>
            <Button
              size="sm"
              variant="filled"
              isDisabled={pending()}
              data-testid="referees-save"
              onPress={() =>
                void runAt(
                  "referees",
                  () =>
                    api().referees(
                      props.server.id,
                      props.tournament._id,
                      refs(),
                    ),
                  t`Referees saved.`,
                )
              }
            >
              <Trans>Save referees</Trans>
            </Button>
          </Actions>
        </Show>
        {feedback("referees")}
      </Box>

      <Show when={canSeed() && seedable().length > 1}>
        <Box data-testid="seeding">
          <h2>
            <Trans>Seeding</Trans>
          </h2>
          <Note>
            <Show
              when={props.tournament.manual_seeding}
              fallback={
                <Trans>
                  Seeds are drawn at random when it starts, unless you save an
                  order here. The strongest go first: top seeds meet late.
                </Trans>
              }
            >
              <Trans>Your order is used. The strongest go first.</Trans>
            </Show>
          </Note>
          {/* moved by hand as the channel list is (sortList.ts): the
              arrows stay for the keyboard */}
          <Seeds
            ref={(el) => onCleanup(seedDrag.listen(el))}
            class={sortListStyles}
            aria-label={t`Seeding order`}
          >
            <For each={order()}>
              {(id, index) => (
                <li data-sort-item data-testid="seed-row">
                  <Icon name="dots-six-vertical" size={16} />
                  <b data-sort-number>{index() + 1}</b>
                  <span dir="auto">{nameOf(id)}</span>
                  <button
                    type="button"
                    aria-label={t`Move ${nameOf(id)} up`}
                    disabled={index() === 0}
                    onClick={() =>
                      setOrder(moveSeed(order(), index(), index() - 1))
                    }
                  >
                    <Icon name="caret-up" size={16} />
                  </button>
                  <button
                    type="button"
                    aria-label={t`Move ${nameOf(id)} down`}
                    disabled={index() === order().length - 1}
                    onClick={() =>
                      setOrder(moveSeed(order(), index(), index() + 1))
                    }
                  >
                    <Icon name="caret-down" size={16} />
                  </button>
                </li>
              )}
            </For>
          </Seeds>
          <Show when={seedsChanged()}>
            <Actions>
              <Button
                size="sm"
                variant="filled"
                isDisabled={pending()}
                data-testid="seeds-save"
                onPress={() =>
                  void runAt(
                    "seeding",
                    async () => {
                      await api().seeds(
                        props.server.id,
                        props.tournament._id,
                        order(),
                      );
                      props.onParticipants();
                    },
                    t`Seeding saved.`,
                  )
                }
              >
                <Trans>Save seeding</Trans>
              </Button>
              <Button
                size="sm"
                variant="text"
                onPress={() => setOrder(seedable().map((p) => p._id))}
              >
                <Trans>Undo</Trans>
              </Button>
            </Actions>
          </Show>
          {feedback("seeding")}
        </Box>
      </Show>

      {/* what can't be undone, apart from the steps (spec section 7) */}
      <Show when={steps().includes("cancel")}>
        <DangerZone data-testid="danger-zone">
          <h2>
            <Trans>Danger zone</Trans>
          </h2>
          <Note>
            <Trans>
              Cancelling ends the tournament for everyone. It can't be undone.
            </Trans>
          </Note>
          <div>
            <ConfirmButton
              danger
              outline
              disabled={pending()}
              testId="step-cancel"
              onConfirm={() => step("cancel")}
            >
              {stepLabel("cancel")}
            </ConfirmButton>
          </div>
        </DangerZone>
      </Show>
    </Stack>
  );
}

/**
 * Everyone in the tournament, by status, a page at a time; organisers and
 * referees disqualify from here (with a reason)
 */
export function Participants(props: {
  server: Server;
  tournament: Tournament;
  participants: Participant[];
  canRule: boolean;
  userName: (user: string) => string;
  mine?: string;
  onChanged: () => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const labels = useTournamentLabels();
  const [filter, setFilter] = createSignal<ParticipantStatus | "all">("all");
  const [shown, setShown] = createSignal(PAGE);
  const [dq, setDq] = createSignal<string>();
  const [reason, setReason] = createSignal("");
  const [error, setError] = createSignal<unknown>();
  const [pending, setPending] = createSignal(false);

  const statuses: ParticipantStatus[] = [
    "Registered",
    "CheckedIn",
    "Pending",
    "Waitlisted",
    "Eliminated",
    "Disqualified",
    "Withdrawn",
  ];
  const count = (status: ParticipantStatus) =>
    props.participants.filter((p) => p.status === status).length;
  const list = createMemo(() =>
    props.participants
      .filter((p) => filter() === "all" || p.status === filter())
      .sort(
        (a, b) =>
          (a.seed ?? 1e9) - (b.seed ?? 1e9) ||
          stampMs(a.created_at) - stampMs(b.created_at),
      ),
  );

  /** A solo entry's picture; a team's logo once it has one */
  const pictureOf = (entry: Participant) =>
    props.tournament.team_size > 1
      ? undefined
      : client().users.get(entry.captain)?.avatar?.createFileURL();

  async function disqualify(entry: Participant) {
    if (!reason().trim() || pending()) return;
    setPending(true);
    setError(undefined);
    try {
      await tournamentApi(client()).disqualify(
        props.server.id,
        props.tournament._id,
        entry._id,
        reason().trim(),
      );
      setDq(undefined);
      setReason("");
      props.onChanged();
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  }

  return (
    <Stack data-testid="participants">
      <Show when={statuses.filter((status) => count(status)).length > 1}>
        <SubFilters
          role="radiogroup"
          aria-label={t`Which entries`}
          onKeyDown={moveWithArrows}
        >
          <button
            type="button"
            role="radio"
            aria-checked={filter() === "all"}
            tabIndex={filter() === "all" ? 0 : -1}
            onClick={() => {
              setFilter("all");
              setShown(PAGE);
            }}
          >
            {t`All`} <small>{labels.number(props.participants.length)}</small>
          </button>
          <For each={statuses.filter((status) => count(status))}>
            {(status) => (
              <button
                type="button"
                role="radio"
                aria-checked={filter() === status}
                tabIndex={filter() === status ? 0 : -1}
                data-testid={`participants-${status}`}
                onClick={() => {
                  setFilter(status);
                  setShown(PAGE);
                }}
              >
                {labels.participantStatus(status)}{" "}
                <small>{labels.number(count(status))}</small>
              </button>
            )}
          </For>
        </SubFilters>
      </Show>
      <div id="participants-panel" style={{ display: "contents" }}>
        <Show
          when={list().length}
          fallback={
            <EmptyState
              data-testid="participants-empty"
              icon="users"
              title={t`Nobody here yet.`}
              hint={
                props.tournament.status === "Registration"
                  ? t`Entries show here as players register.`
                  : undefined
              }
            />
          }
        >
          <List>
            <For each={list().slice(0, shown())}>
              {(entry) => (
                <li
                  data-testid="participant-row"
                  data-mine={entry._id === props.mine ? "" : undefined}
                >
                  {/* the seed in its own narrow column, empty before seeding */}
                  <b title={entry.seed ? t`Seed ${entry.seed}` : undefined}>
                    {entry.seed ?? ""}
                  </b>
                  <Pic aria-hidden="true">
                    <Show
                      when={pictureOf(entry)}
                      fallback={<span>{initialsOf(entry.name)}</span>}
                    >
                      {(src) => <img src={src()} alt="" />}
                    </Show>
                  </Pic>
                  <span>
                    <strong>
                      <bdi>{entry.name}</bdi>
                      <Show when={props.canRule && entry.rules_accepted_at}>
                        {(at) => (
                          <i
                            title={t`Accepted the rules ${labels.when(at())}`}
                            aria-label={t`Accepted the rules ${labels.when(at())}`}
                            data-testid="rules-accepted"
                          >
                            <Icon name="books" size={14} />
                          </i>
                        )}
                      </Show>
                    </strong>
                    <Show when={props.tournament.team_size > 1}>
                      <Note>
                        {entry.members
                          .map((member) => props.userName(member))
                          .join(" · ")}
                      </Note>
                      <Show when={entry.substitutes?.length}>
                        <Note data-testid="participant-subs">
                          {t`Substitutes: ${entry
                            .substitutes!.map((sub) => props.userName(sub))
                            .join(" · ")}`}
                        </Note>
                      </Show>
                    </Show>
                    <Show when={entry.dq_reason}>
                      <Note dir="auto">{entry.dq_reason}</Note>
                    </Show>
                    <Show when={props.canRule}>
                      <EntryAnswers
                        tournament={props.tournament}
                        entry={entry}
                        rules={false}
                      />
                    </Show>
                  </span>
                  <Chip
                    data-tone={labels.entryStatus(entry, props.tournament).tone}
                  >
                    <ToneIcon
                      tone={labels.entryStatus(entry, props.tournament).tone}
                    />
                    {labels.entryStatus(entry, props.tournament).label}
                  </Chip>
                  <Show
                    when={
                      props.canRule &&
                      !["Disqualified", "Withdrawn"].includes(entry.status) &&
                      props.tournament.status !== "Finished" &&
                      props.tournament.status !== "Cancelled"
                    }
                  >
                    <Quiet
                      type="button"
                      data-testid="disqualify-open"
                      aria-expanded={dq() === entry._id}
                      aria-label={t`Disqualify ${entry.name}`}
                      title={t`Disqualify`}
                      onClick={() =>
                        setDq(dq() === entry._id ? undefined : entry._id)
                      }
                    >
                      <Icon name="prohibit" size={16} />
                    </Quiet>
                  </Show>
                  <Show when={dq() === entry._id}>
                    <DqForm>
                      <TextField
                        label={t`Reason (shown to them and in the log)`}
                        value={reason()}
                        maxlength={500}
                        data-testid="disqualify-reason"
                        onInput={(event) =>
                          setReason(event.currentTarget.value)
                        }
                      />
                      <ConfirmButton
                        danger
                        size="xl"
                        disabled={pending() || !reason().trim()}
                        testId="disqualify-confirm"
                        onConfirm={() => disqualify(entry)}
                      >
                        {t`Disqualify ${entry.name}`}
                      </ConfirmButton>
                    </DqForm>
                  </Show>
                </li>
              )}
            </For>
          </List>
          <Show when={list().length > shown()}>
            <div>
              <Button
                size="sm"
                variant="tonal"
                onPress={() => setShown(shown() + PAGE)}
                data-testid="participants-more"
              >
                {plural(list().length - shown(), {
                  one: "Show more (# left)",
                  other: "Show more (# left)",
                })}
              </Button>
            </div>
          </Show>
        </Show>
      </div>
      <Show when={error()}>
        <Problem role="alert">
          <TournamentError error={error()} server={props.server} />
        </Problem>
      </Show>
    </Stack>
  );
}

/**
 * An entry's answers to the registration questions, and when it accepted
 * the rules (organisers and referees only: the API sends them to them)
 */
export function EntryAnswers(props: {
  tournament: Tournament;
  entry: Participant;
  /** The rules line; the list of entries shows it as an icon instead */
  rules?: boolean;
}) {
  const { t } = useLingui();
  const labels = useTournamentLabels();
  const rows = () =>
    (props.entry.answers ?? []).map((answer) => ({
      label:
        props.tournament.questions?.find((q) => q.id === answer.question)
          ?.label ?? answer.question,
      value: answer.value,
    }));
  return (
    <Show
      when={
        rows().length ||
        (props.rules !== false && props.entry.rules_accepted_at)
      }
    >
      <Answers data-testid="entry-answers">
        <For each={rows()}>
          {(row) => (
            <div>
              <dt>
                <bdi>{row.label}</bdi>
              </dt>
              <dd dir="auto">{row.value}</dd>
            </div>
          )}
        </For>
        <Show when={props.rules !== false && props.entry.rules_accepted_at}>
          {(at) => (
            <div>
              <dt>{t`Rules`}</dt>
              <dd>{t`Accepted ${labels.when(at())}`}</dd>
            </div>
          )}
        </Show>
      </Answers>
    </Show>
  );
}

/** Every decision of organisers and referees, newest first */
export function TournamentLog(props: {
  server: Server;
  tournament: Tournament;
  userName: (user: string) => string;
  targetName: (id: string) => string | undefined;
}) {
  const { t } = useLingui();
  const client = useClient();
  const labels = useTournamentLabels();
  // newest first, a page at a time
  const [log, setLog] = createSignal<LogEntry[]>();
  const [logError, setLogError] = createSignal<unknown>();
  const [more, setMore] = createSignal(false);
  const [loadingMore, setLoadingMore] = createSignal(false);
  let token = 0;
  async function load(before?: string) {
    const mine = before ? token : ++token;
    if (!before) {
      setLog(undefined);
      setMore(false);
    }
    setLogError(undefined);
    setLoadingMore(!!before);
    try {
      const page = await tournamentApi(client()).log(
        props.server.id,
        props.tournament._id,
        before,
      );
      if (mine !== token) return;
      setLog((list) => [
        ...(before ? (list ?? []) : []),
        ...page.filter((entry) => !list?.some((e) => e._id === entry._id)),
      ]);
      setMore(page.length >= LOG_PAGE);
    } catch (err) {
      if (mine === token) setLogError(err);
    } finally {
      if (mine === token) setLoadingMore(false);
    }
  }
  createEffect(
    on(
      () => props.tournament._id,
      () => void load(),
    ),
  );

  const action = (entry: LogEntry) => {
    if (entry.action === "Commentary") {
      if (entry.reason === "open") return t`opened the commentary room`;
      if (entry.reason === "time_limit")
        return t`closed the commentary room: today's commentary time is used up`;
      if (!entry.target) return t`changed the commentary`;
    }
    return (
      (
        {
          Create: t`created the tournament`,
          Edit: t`edited the tournament`,
          Open: t`opened registration`,
          CheckIn: t`opened check-in`,
          Start: t`started the tournament`,
          Finish: t`finished the tournament`,
          Cancel: t`cancelled the tournament`,
          Referees: t`changed the referees`,
          Approve: t`approved an entry`,
          Reject: t`rejected an entry`,
          Disqualify: t`disqualified an entry`,
          Seeds: t`changed the seeding`,
          Resolve: t`set a match result`,
          NoShow: t`decided a no-show`,
          Promote: t`moved an entry up from the waitlist`,
          Stream: t`set a match stream`,
          Commentary: t`pointed the commentary at a match`,
          Veto: t`banned or picked a map`,
          Schedule: t`set a match time`,
          Clone: t`made a new edition`,
          Mvp: t`closed the MVP vote`,
          Substitute: t`changed a team's substitutes`,
        } as Record<string, string>
      )[entry.action] ?? entry.action
    );
  };
  /** What the log says about it: machine-written reasons in the reader's words */
  const reason = (entry: LogEntry) => {
    const text = entry.reason;
    if (!text) return undefined;
    switch (entry.action) {
      case "Veto": {
        const [action, ...map] = text.split(" ");
        return action === "Ban" || action === "Pick" || action === "Decider"
          ? `${labels.vetoAction(action)}: ${map.join(" ")}`
          : undefined;
      }
      case "Schedule":
        return Number.isNaN(Date.parse(text)) ? undefined : labels.when(text);
      case "Substitute": {
        const [verb, user] = text.split(" ");
        if (verb === "joined" && user)
          return t`${props.userName(user)} joined as a substitute`;
        if (verb === "invite" && user)
          return t`invited ${props.userName(user)} as a substitute`;
        if (verb === "remove" && user)
          return t`removed the substitute ${props.userName(user)}`;
        const swap = text.split(" for ");
        if (swap.length === 2)
          return t`${props.userName(swap[0])} came in for ${props.userName(swap[1])}`;
        return undefined;
      }
      case "CheckIn":
        return text === "late"
          ? t`It opened late, so the start moved back to leave the whole check-in time.`
          : undefined;
      case "NoShow":
        if (text === "both_absent") return t`Neither side showed up.`;
        return text === "no_result"
          ? t`No result came within three hours of the start, so a referee decides.`
          : undefined;
      case "Edit":
        return text === "repeat_weekly_level"
          ? t`It stopped repeating weekly: the server's level no longer includes it.`
          : undefined;
      case "Clone":
        return text === "repeat_weekly"
          ? t`Made by the weekly repeat.`
          : undefined;
      case "Commentary":
      case "Mvp":
        return undefined;
      default:
        // what a person wrote (a cancel, a ruling, a disqualification)
        return `“${text}”`;
    }
  };

  return (
    <Box data-testid="tournament-log">
      <h2>
        <Trans>Log</Trans>
      </h2>
      <Show when={logError()}>
        <TournamentError error={logError()} server={props.server} />
      </Show>
      <Show when={log()} fallback={<Note>…</Note>}>
        <Show
          when={log()!.length}
          fallback={
            <EmptyState
              icon="list-checks"
              title={t`Nothing has been decided yet.`}
              hint={t`Steps, rulings and disqualifications are written here.`}
            />
          }
        >
          <LogList>
            <For each={log()}>
              {(entry) => (
                <li>
                  <time>{labels.when(entry.at)}</time>
                  <span>
                    <strong dir="auto">
                      {entry.actor
                        ? props.userName(entry.actor)
                        : t`Zrzur (on schedule)`}
                    </strong>{" "}
                    {action(entry)}
                    <Show when={entry.target && props.targetName(entry.target)}>
                      {" · "}
                      <bdi>{props.targetName(entry.target!)}</bdi>
                    </Show>
                  </span>
                  <Show when={reason(entry)}>
                    <Note dir="auto">{reason(entry)}</Note>
                  </Show>
                </li>
              )}
            </For>
          </LogList>
          <Show when={more()}>
            <Button
              size="sm"
              variant="tonal"
              isDisabled={loadingMore()}
              data-testid="log-more"
              onPress={() => void load(log()!.at(-1)?._id)}
            >
              <Trans>Show older entries</Trans>
            </Button>
          </Show>
        </Show>
      </Show>
    </Box>
  );
}

const Stack = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "16px", minWidth: 0 },
});

const List = styled("ul", {
  base: {
    margin: 0,
    padding: 0,
    listStyle: "none",
    display: "flex",
    flexDirection: "column",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    "& > li": {
      display: "flex",
      alignItems: "center",
      flexWrap: "wrap",
      gap: "8px 12px",
      padding: "10px 12px",
      borderBottom: "1px solid var(--z-border-subtle)",
      fontSize: "14px",
    },
    "& > li:last-child": { borderBottom: 0 },
    "& > li > span:first-of-type": {
      flex: "1 1 220px",
      minWidth: 0,
      display: "flex",
      flexDirection: "column",
      gap: "2px",
    },
    "& > li > b": {
      minWidth: "24px",
      textAlign: "center",
      fontSize: "12px",
      fontWeight: 600,
      fontVariantNumeric: "tabular-nums",
      color: "var(--z-fg-muted)",
    },
    "& > li > span > strong": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      minWidth: 0,
      fontWeight: 650,
      "& > bdi": {
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap",
      },
      "& > i": {
        display: "inline-grid",
        color: "var(--z-fg-muted)",
        "--z-icon-color": "currentColor",
      },
    },
    "& > li[data-mine]": { background: "var(--z-nav-active)" },
  },
});

/** An entry's picture, or its initials */
const Pic = styled("i", {
  base: {
    flex: "none",
    fontStyle: "normal",
    display: "grid",
    placeItems: "center",
    width: "32px",
    height: "32px",
    borderRadius: "999px",
    overflow: "hidden",
    background: "color-mix(in srgb, var(--z-fg-primary) 9%, transparent)",
    color: "var(--z-fg-secondary)",
    fontSize: "12px",
    fontWeight: 700,
    "& img": { width: "100%", height: "100%", objectFit: "cover" },
  },
});

/** A quiet icon action at a row's end; the danger colour on hover */
const Quiet = styled("button", {
  base: {
    flex: "none",
    display: "grid",
    placeItems: "center",
    width: "32px",
    height: "32px",
    borderRadius: "var(--z-radius-sm, 8px)",
    border: 0,
    background: "transparent",
    color: "var(--z-fg-muted)",
    cursor: "pointer",
    "--z-icon-color": "currentColor",
    _hover: {
      color: "var(--z-danger)",
      background: "color-mix(in srgb, var(--z-danger) 12%, transparent)",
    },
    "&[aria-expanded=true]": {
      color: "var(--z-danger)",
      background: "color-mix(in srgb, var(--z-danger) 12%, transparent)",
    },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

/** The steps of a tournament: numbered circles joined by a line */
const Steps = styled("ol", {
  base: {
    display: "flex",
    margin: "4px 0 0",
    padding: 0,
    listStyle: "none",
    counterReset: "none",
    "& > li": {
      position: "relative",
      flex: 1,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: "8px",
      minWidth: 0,
      fontSize: "12px",
      fontWeight: 600,
      color: "var(--z-fg-muted)",
      textAlign: "center",
    },
    // the line to the step before
    "& > li + li::before": {
      content: '""',
      position: "absolute",
      top: "13px",
      insetInlineEnd: "calc(50% + 18px)",
      width: "calc(100% - 36px)",
      height: "2px",
      borderRadius: "2px",
      background: "var(--z-border-subtle, var(--z-card-border))",
    },
    "& > li[data-state=done] + li::before, & > li[data-state=done] + li[data-state=now]::before":
      { background: "var(--z-accent)" },
    "& i": {
      display: "grid",
      placeItems: "center",
      width: "28px",
      height: "28px",
      borderRadius: "999px",
      fontStyle: "normal",
      fontSize: "12px",
      fontWeight: 700,
      border: "2px solid var(--z-border-subtle, var(--z-card-border))",
      color: "var(--z-fg-muted)",
      "--z-icon-color": "currentColor",
    },
    "& > li[data-state=done]": { color: "var(--z-fg-secondary)" },
    "& > li[data-state=done] i": {
      borderColor: "var(--z-accent)",
      background: "var(--z-accent)",
      color: "var(--z-on-accent, #fff)",
    },
    "& > li[data-state=now]": { color: "var(--z-fg-primary)" },
    "& > li[data-state=now] i": {
      borderColor: "var(--z-accent)",
      color: "var(--z-accent-text, var(--z-accent))",
      boxShadow:
        "0 0 0 4px color-mix(in srgb, var(--z-accent) 18%, transparent)",
    },
    "& span": {
      maxWidth: "100%",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
});

/** The danger zone at the end of Manage: a red edge, nothing filled */
const DangerZone = styled(Box, {
  base: {
    borderColor:
      "color-mix(in srgb, var(--z-danger) 40%, var(--z-border-subtle))",
  },
});

const Again = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "8px" },
});

const Answers = styled("dl", {
  base: {
    margin: "4px 0 0",
    display: "flex",
    flexWrap: "wrap",
    gap: "4px 16px",
    fontSize: "12px",
    "& > div": { display: "flex", gap: "6px", minWidth: 0 },
    "& dt": { color: "var(--z-fg-muted)" },
    "& dt::after": { content: '":"' },
    "& dd": {
      margin: 0,
      color: "var(--z-fg-secondary)",
      overflowWrap: "anywhere",
    },
  },
});

/** The reason and its button: a ControlRow across the whole entry row */
const DqForm = styled(ControlRow, {
  base: { flexBasis: "100%" },
});

const Seeds = styled("ol", {
  base: {
    margin: 0,
    padding: 0,
    listStyle: "none",
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    "& li": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: "6px 8px",
      borderRadius: "var(--z-radius-sm, 8px)",
      background: "var(--z-bg-input)",
      fontSize: "14px",
      "--z-icon-color": "var(--z-fg-muted)",
    },
    // the grip, the seed, the name (the rest of the row), the arrows
    "& li > [data-icon]": { flexShrink: 0 },
    "& li b": {
      minWidth: "24px",
      flexShrink: 0,
      fontVariantNumeric: "tabular-nums",
    },
    // while a row moves, the seeds read as they will be
    "& li b[data-sort-at]": { fontSize: 0 },
    "& li b[data-sort-at]::after": {
      content: "attr(data-sort-at)",
      fontSize: "14px",
    },
    // the name only: every span would stretch the icons too
    "& li > span[dir]": {
      flex: 1,
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& li button": {
      display: "inline-grid",
      placeItems: "center",
      width: "28px",
      height: "28px",
      border: 0,
      borderRadius: "6px",
      background: "transparent",
      color: "var(--z-fg-secondary)",
      cursor: "pointer",
      _hover: { background: "var(--z-nav-hover)" },
      _disabled: { opacity: 0.3, cursor: "default" },
      _focusVisible: { outline: "2px solid var(--z-focus)" },
    },
  },
});

const LogList = styled("ol", {
  base: {
    margin: 0,
    padding: 0,
    listStyle: "none",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    fontSize: "14px",
    "& li": { display: "flex", flexDirection: "column", gap: "2px" },
    "& time": { fontSize: "12px", color: "var(--z-fg-muted)" },
  },
});
