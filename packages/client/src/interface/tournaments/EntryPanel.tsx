import { For, Show, createSignal } from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { Button, Checkbox, MenuItem, TextField } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { GameArt } from "./GameArt";

import { MemberPicker } from "../events/MemberPicker";

import { useTournamentLabels } from "./labels";
import {
  Actions,
  Box,
  BoxHead,
  Chip,
  ConfirmButton,
  Note,
  Problem,
  Select,
  ToneIcon,
  TournamentError,
} from "./parts";
import {
  type Match,
  type Participant,
  type Tournament,
  stampMs,
  tournamentApi,
} from "./tournamentApi";
import {
  ANSWER_MAX,
  LIMITS,
  answersOf,
  canInvite,
  checkInWindow,
  invitesFor,
  registrationMissing,
  registrationOpen,
  substituteFor,
  substituteInvitesFor,
  waitlistPosition,
} from "./tournamentRules";

/**
 * "You" in a tournament: register (alone, or as a team's captain), the
 * team (invite, accept, leave), the waitlist position, check-in with its
 * countdown, withdrawing, and the match waiting for you.
 */
export function EntryPanel(props: {
  server: Server;
  tournament: Tournament;
  participants: Participant[];
  entry?: Participant;
  current?: Match;
  now: number;
  name: (user: string) => string;
  onChanged: (entry?: Participant) => void;
  onOpenMatch: (match: Match) => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const labels = useTournamentLabels();
  const api = () => tournamentApi(client());
  const me = () => client().user?.id;

  const [teamName, setTeamName] = createSignal("");
  const [answers, setAnswers] = createSignal<Record<string, string>>({});
  const [accepted, setAccepted] = createSignal(false);
  /** "I accept the rules" for each invitation, by team */
  const [inviteRules, setInviteRules] = createSignal<Record<string, boolean>>(
    {},
  );
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<unknown>();

  async function run<T>(action: () => Promise<T>, then?: (value: T) => void) {
    if (pending()) return;
    setPending(true);
    setError(undefined);
    try {
      const value = await action();
      then?.(value);
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  }

  const solo = () => props.tournament.team_size <= 1;
  const open = () => registrationOpen(props.tournament, props.now);
  const window = () => checkInWindow(props.tournament);
  // the server takes a check-in only in the CheckIn status
  const checkInOpen = () => props.tournament.status === "CheckIn";
  const captain = () => !!props.entry && props.entry.captain === me();
  /** The team you are a substitute for */
  const standingBy = () => substituteFor(props.participants, me());
  /** The other side of your match, once it is known */
  const opponent = (match: Match) => {
    const other = match.a === props.entry?._id ? match.b : match.a;
    return other
      ? props.participants.find((p) => p._id === other)?.name
      : undefined;
  };
  const invites = () => invitesFor(props.participants, me());
  /** Open invitations to you: to play (registration open) or to stand by */
  const invitations = () => [
    ...(open() ? invites() : []).map((team) => ({ team, substitute: false })),
    ...(["Finished", "Cancelled"].includes(props.tournament.status)
      ? []
      : substituteInvitesFor(props.participants, me())
    ).map((team) => ({ team, substitute: true })),
  ];
  const position = () => waitlistPosition(props.participants, props.entry);
  const canWithdraw = () =>
    !!props.entry &&
    ["Registration", "CheckIn", "Draft"].includes(props.tournament.status) &&
    !["Withdrawn", "Disqualified", "Eliminated"].includes(props.entry.status);
  const teamOpen = () =>
    !!props.entry &&
    !solo() &&
    canInvite(props.tournament, props.entry, props.now);
  const startsIn = () => stampMs(props.tournament.starts_at) - props.now;

  // substitutes: up to 2 per team, swapped in by the captain between matches
  const subs = () => props.entry?.substitutes ?? [];
  const subInvites = () => props.entry?.invited_substitutes ?? [];
  /** Substitutes and invitations to be one share the 2 seats */
  const subSeats = () => subs().length + subInvites().length;
  const subsOpen = () =>
    !solo() && !["Finished", "Cancelled"].includes(props.tournament.status);
  const [swapOut, setSwapOut] = createSignal("");
  const [swapIn, setSwapIn] = createSignal("");
  const swapOuts = () =>
    (props.entry?.members ?? []).filter((m) => m !== props.entry?.captain);

  const questions = () => props.tournament.questions ?? [];
  /** What still keeps the register button off: a required answer, the rules */
  const missing = () =>
    registrationMissing(props.tournament, answers(), accepted());
  /** Why the register button is off, in the form's own order */
  const why = () => {
    const unanswered = questions().some(
      (q) => q.required && !(answers()[q.id] ?? "").trim(),
    );
    if (unanswered) return t`Answer the required questions to register.`;
    if (!solo() && !teamName().trim()) return t`Name your team to register.`;
    if (props.tournament.rules_acceptance && !accepted())
      return t`Accept the rules to register.`;
    return undefined;
  };
  const register = () =>
    run(
      () =>
        api().register(props.server.id, props.tournament._id, {
          teamName: solo() ? undefined : teamName().trim(),
          answers: answersOf(questions(), answers()),
          acceptRules: accepted(),
        }),
      (entry) => props.onChanged(entry),
    );

  // once play has begun a box that only says you are not in it is noise:
  // it shows for those who play, stand by, or can still enter
  const shown = () =>
    !!props.entry ||
    !!standingBy() ||
    invitations().length > 0 ||
    !["Running", "Finished", "Cancelled"].includes(props.tournament.status);

  return (
    <Show when={shown()}>
      <Box data-testid="entry-panel" aria-label={t`Your entry`}>
        <BoxHead>
          <h2>
            <Trans>You</Trans>
          </h2>
          <Show when={props.entry}>
            {(entry) => {
              const status = () =>
                labels.entryStatus(entry(), props.tournament);
              return (
                <Chip data-testid="entry-status" data-tone={status().tone}>
                  <ToneIcon tone={status().tone} />
                  {status().label}
                </Chip>
              );
            }}
          </Show>
          <Show when={!props.entry && standingBy()}>
            <Chip data-testid="entry-status" data-tone="success">
              <ToneIcon tone="success" />
              {t({ message: "Substitute", context: "tournament entry" })}
            </Chip>
          </Show>
        </BoxHead>

        {/* a substitute: in a team's squad, not an entry of their own */}
        <Show when={!props.entry && standingBy()}>
          {(team) => (
            <Note data-testid="entry-substitute">
              <Trans>
                You're a substitute for <bdi>{team().name}</bdi>. The captain
                can swap you in between matches.
              </Trans>
            </Note>
          )}
        </Show>

        {/* not in it yet */}
        <Show when={!props.entry && !standingBy()}>
          <Show
            when={open()}
            fallback={
              <Note data-testid="entry-closed">
                {props.tournament.status === "Draft"
                  ? t`Registration opens ${labels.when(props.tournament.registration_opens_at)}.`
                  : ["Running", "Finished", "Cancelled"].includes(
                        props.tournament.status,
                      )
                    ? t`You're not taking part in this tournament.`
                    : t`Registration is closed.`}
              </Note>
            }
          >
            <Show when={questions().length}>
              <Questions data-testid="entry-questions">
                <For each={questions()}>
                  {(question) => (
                    <TextField
                      label={
                        question.required
                          ? question.label
                          : t`${question.label} (optional)`
                      }
                      value={answers()[question.id] ?? ""}
                      maxlength={ANSWER_MAX}
                      required={question.required}
                      onInput={(event) =>
                        setAnswers({
                          ...answers(),
                          [question.id]: event.currentTarget.value,
                        })
                      }
                      data-testid={`answer-${question.id}`}
                    />
                  )}
                </For>
              </Questions>
            </Show>
            <Show when={!solo()}>
              <TextField
                label={t`Team name`}
                value={teamName()}
                maxlength={32}
                onInput={(event) => setTeamName(event.currentTarget.value)}
                data-testid="team-name"
              />
            </Show>
            {/* the rules come last, right before the button they unlock */}
            <Show when={props.tournament.rules_acceptance}>
              <Checkbox
                checked={accepted()}
                onChange={(event) => setAccepted(event.currentTarget.checked)}
                data-testid="accept-rules"
              >
                <Trans>I have read the rules and accept them.</Trans>
              </Checkbox>
            </Show>
            <Actions>
              <Show
                when={solo()}
                fallback={
                  <Button
                    size="sm"
                    variant="filled"
                    isDisabled={pending() || !teamName().trim() || missing()}
                    onPress={() => void register()}
                    data-testid="register-team"
                  >
                    <Icon name="users-three" size={16} />
                    <Trans>Create team and register</Trans>
                  </Button>
                }
              >
                <Button
                  size="sm"
                  variant="filled"
                  isDisabled={pending() || missing()}
                  onPress={() => void register()}
                  data-testid="register"
                >
                  <Trans>Register</Trans>
                </Button>
              </Show>
              <Note data-testid="register-why">
                {why() ??
                  t`Registration closes ${labels.when(props.tournament.registration_closes_at)}.`}
              </Note>
            </Actions>
            <Show when={props.tournament.eligibility.approval_required}>
              <Note>
                <Trans>An organiser approves each entry.</Trans>
              </Note>
            </Show>
          </Show>
          {/* teams that want you: as a player while registration is open, as
            a substitute until the tournament is over */}
          <For each={invitations()}>
            {(invite) => (
              <Invite
                data-testid={
                  invite.substitute ? "substitute-invite" : "team-invite"
                }
              >
                <Icon name="users-three" size={16} />
                <span>
                  <Show
                    when={invite.substitute}
                    fallback={
                      <Trans>
                        <strong dir="auto">{invite.team.name}</strong> invited
                        you to their team.
                      </Trans>
                    }
                  >
                    <Trans>
                      <strong dir="auto">{invite.team.name}</strong> asked you
                      to be one of their substitutes.
                    </Trans>
                  </Show>
                </span>
                <Show when={props.tournament.rules_acceptance}>
                  <Checkbox
                    checked={!!inviteRules()[invite.team._id]}
                    onChange={(event) =>
                      setInviteRules({
                        ...inviteRules(),
                        [invite.team._id]: event.currentTarget.checked,
                      })
                    }
                    data-testid="team-accept-rules"
                  >
                    <Trans>I have read the rules and accept them.</Trans>
                  </Checkbox>
                </Show>
                <Actions>
                  <Button
                    size="sm"
                    variant="filled"
                    isDisabled={
                      pending() ||
                      (!!props.tournament.rules_acceptance &&
                        !inviteRules()[invite.team._id])
                    }
                    onPress={() =>
                      void run(
                        () =>
                          api().accept(
                            props.server.id,
                            props.tournament._id,
                            invite.team._id,
                            !!inviteRules()[invite.team._id],
                          ),
                        (entry) => props.onChanged(entry),
                      )
                    }
                    data-testid="team-accept"
                  >
                    {invite.substitute
                      ? t`Become a substitute`
                      : t`Join the team`}
                  </Button>
                  <Button
                    size="sm"
                    variant="text"
                    isDisabled={pending()}
                    onPress={() =>
                      void run<unknown>(
                        () =>
                          invite.substitute
                            ? api().removeSubstitute(
                                props.server.id,
                                props.tournament._id,
                                invite.team._id,
                                me()!,
                              )
                            : api().withdrawInvite(
                                props.server.id,
                                props.tournament._id,
                                invite.team._id,
                                me()!,
                              ),
                        () => props.onChanged(),
                      )
                    }
                    data-testid="team-decline"
                  >
                    <Trans>Decline</Trans>
                  </Button>
                </Actions>
              </Invite>
            )}
          </For>
        </Show>

        {/* in it */}
        <Show when={props.entry}>
          {(entry) => (
            <>
              <Show when={!solo()}>
                <Team>
                  <strong dir="auto">{entry().name}</strong>
                  <ul>
                    <For each={entry().members}>
                      {(member) => (
                        <li>
                          <span dir="auto">{props.name(member)}</span>
                          <Show when={member === entry().captain}>
                            <Chip>
                              <Trans>Captain</Trans>
                            </Chip>
                          </Show>
                        </li>
                      )}
                    </For>
                    <For each={entry().invited}>
                      {(member) => (
                        <li data-invited data-testid="team-invited">
                          <span dir="auto">{props.name(member)}</span>
                          <Chip>
                            <Trans>Invited</Trans>
                          </Chip>
                          <Show when={captain()}>
                            <Button
                              size="xs"
                              variant="text"
                              isDisabled={pending()}
                              aria-label={t`Withdraw the invitation to ${props.name(member)}`}
                              data-testid="team-withdraw-invite"
                              onPress={() =>
                                void run(
                                  () =>
                                    api().withdrawInvite(
                                      props.server.id,
                                      props.tournament._id,
                                      entry()._id,
                                      member,
                                    ),
                                  () => props.onChanged(),
                                )
                              }
                            >
                              <Trans>Withdraw</Trans>
                            </Button>
                          </Show>
                        </li>
                      )}
                    </For>
                  </ul>
                  <Note>
                    {t`${entry().members.length} of ${plural(props.tournament.team_size, { one: "# player", other: "# players" })}`}
                    <Show
                      when={
                        entry().members.length < props.tournament.team_size &&
                        entry().status === "Pending"
                      }
                    >
                      {" · "}
                      <Trans>
                        The team gets its place once it is complete.
                      </Trans>
                    </Show>
                  </Note>
                  <Show when={subsOpen() && (subSeats() || captain())}>
                    <Subs data-testid="substitutes">
                      <span>
                        {t`Substitutes (${subSeats()} of ${LIMITS.substitutes})`}
                      </span>
                      <Show
                        when={subSeats()}
                        fallback={
                          <Note>
                            <Trans>
                              Name up to two substitutes. You can swap one in
                              for a player between matches.
                            </Trans>
                          </Note>
                        }
                      >
                        <ul>
                          <For each={subs()}>
                            {(sub) => (
                              <li data-testid="substitute">
                                <span dir="auto">{props.name(sub)}</span>
                                <Show when={captain()}>
                                  <Button
                                    size="xs"
                                    variant="text"
                                    isDisabled={pending()}
                                    aria-label={t`Remove ${props.name(sub)}`}
                                    onPress={() =>
                                      void run(
                                        () =>
                                          api().removeSubstitute(
                                            props.server.id,
                                            props.tournament._id,
                                            entry()._id,
                                            sub,
                                          ),
                                        () => props.onChanged(),
                                      )
                                    }
                                  >
                                    <Icon name="x" size={12} />
                                  </Button>
                                </Show>
                              </li>
                            )}
                          </For>
                          <For each={subInvites()}>
                            {(sub) => (
                              <li data-testid="substitute-invited">
                                <span dir="auto">{props.name(sub)}</span>
                                <Chip>
                                  <Trans>Invited</Trans>
                                </Chip>
                                <Show when={captain()}>
                                  <Button
                                    size="xs"
                                    variant="text"
                                    isDisabled={pending()}
                                    aria-label={t`Withdraw the invitation to ${props.name(sub)}`}
                                    data-testid="substitute-withdraw"
                                    onPress={() =>
                                      void run(
                                        () =>
                                          api().removeSubstitute(
                                            props.server.id,
                                            props.tournament._id,
                                            entry()._id,
                                            sub,
                                          ),
                                        () => props.onChanged(),
                                      )
                                    }
                                  >
                                    <Trans>Withdraw</Trans>
                                  </Button>
                                </Show>
                              </li>
                            )}
                          </For>
                        </ul>
                      </Show>
                      <Show when={captain() && subSeats() < LIMITS.substitutes}>
                        <MemberPicker
                          server={props.server}
                          label={t`Add a substitute`}
                          value={[]}
                          max={1}
                          exclude={[
                            ...entry().members,
                            ...entry().invited,
                            ...subs(),
                            ...subInvites(),
                          ]}
                          onChange={(ids) => {
                            const user = ids[0];
                            if (user)
                              void run(
                                () =>
                                  api().addSubstitute(
                                    props.server.id,
                                    props.tournament._id,
                                    entry()._id,
                                    user,
                                  ),
                                (value) => props.onChanged(value),
                              );
                          }}
                          testId="substitute-picker"
                        />
                      </Show>
                      <Show
                        when={captain() && subs().length && swapOuts().length}
                      >
                        <Swap data-testid="swap">
                          <Select
                            value={swapOut()}
                            aria-label={t`Player to take out`}
                            data-testid="swap-out"
                            onChange={(event) =>
                              setSwapOut(event.currentTarget.value)
                            }
                          >
                            <MenuItem value="">{t`Player out…`}</MenuItem>
                            <For each={swapOuts()}>
                              {(member) => (
                                <MenuItem value={member}>
                                  {props.name(member)}
                                </MenuItem>
                              )}
                            </For>
                          </Select>
                          <Icon name="arrows-down-up" size={16} />
                          <Select
                            value={swapIn()}
                            aria-label={t`Substitute to bring in`}
                            data-testid="swap-in"
                            onChange={(event) =>
                              setSwapIn(event.currentTarget.value)
                            }
                          >
                            <MenuItem value="">{t`Substitute in…`}</MenuItem>
                            <For each={subs()}>
                              {(sub) => (
                                <MenuItem value={sub}>
                                  {props.name(sub)}
                                </MenuItem>
                              )}
                            </For>
                          </Select>
                          <Button
                            size="xl"
                            variant="tonal"
                            isDisabled={
                              pending() ||
                              !swapOuts().includes(swapOut()) ||
                              !subs().includes(swapIn())
                            }
                            data-testid="swap-button"
                            onPress={() =>
                              void run(
                                () =>
                                  api().swap(
                                    props.server.id,
                                    props.tournament._id,
                                    entry()._id,
                                    swapOut(),
                                    swapIn(),
                                  ),
                                (value) => {
                                  setSwapOut("");
                                  setSwapIn("");
                                  props.onChanged(value);
                                },
                              )
                            }
                          >
                            <Trans>Swap</Trans>
                          </Button>
                        </Swap>
                      </Show>
                    </Subs>
                  </Show>
                  <Show when={captain() && teamOpen()}>
                    <MemberPicker
                      server={props.server}
                      label={t`Invite a player`}
                      value={[]}
                      max={1}
                      exclude={[...entry().members, ...entry().invited]}
                      onChange={(ids) => {
                        const user = ids[0];
                        if (user)
                          void run(
                            () =>
                              api().invite(
                                props.server.id,
                                props.tournament._id,
                                entry()._id,
                                user,
                              ),
                            (value) => props.onChanged(value),
                          );
                      }}
                      testId="team-invite-picker"
                    />
                  </Show>
                </Team>
              </Show>

              <Show when={entry().status === "Pending" && solo()}>
                <Note>
                  <Trans>Your entry waits for an organiser's approval.</Trans>
                </Note>
              </Show>
              <Show when={position()}>
                <Note data-testid="waitlist-position">
                  {t`You're number ${position()} on the waitlist. If a place frees up, you move up by yourself.`}
                </Note>
              </Show>
              <Show when={entry().status === "Disqualified"}>
                <Problem>
                  <strong>
                    <Trans>Disqualified</Trans>
                  </strong>
                  <Show when={entry().dq_reason}>
                    <span dir="auto">{entry().dq_reason}</span>
                  </Show>
                </Problem>
              </Show>

              {/* check-in */}
              <Show
                when={
                  window() &&
                  ["Registered", "CheckedIn", "Waitlisted"].includes(
                    entry().status,
                  ) &&
                  ["Registration", "CheckIn"].includes(props.tournament.status)
                }
              >
                <CheckIn data-testid="checkin">
                  <Show
                    when={
                      entry().status !== "CheckedIn" && !entry().checked_in_at
                    }
                    fallback={
                      <StateLine data-testid="checked-in">
                        <StateTile data-tone="success">
                          <Icon name="check" size={20} />
                        </StateTile>
                        <StateText>
                          <strong>
                            <Trans>You're checked in</Trans>
                          </strong>
                          <small>
                            <Trans>Be ready when play starts.</Trans>
                          </small>
                        </StateText>
                      </StateLine>
                    }
                  >
                    <Show
                      when={checkInOpen()}
                      fallback={
                        <span>
                          {window()!.opens > props.now
                            ? t`Check-in opens in ${labels.countdown(window()!.opens - props.now)}.`
                            : t`Check-in opens in a moment.`}
                        </span>
                      }
                    >
                      <Show when={!solo() && !captain()}>
                        <span>
                          <Trans>Your captain checks the team in.</Trans>
                        </span>
                      </Show>
                      <Show when={solo() || captain()}>
                        <Button
                          size="sm"
                          variant="filled"
                          isDisabled={pending()}
                          data-testid="checkin-button"
                          onPress={() =>
                            void run(
                              () =>
                                api().checkIn(
                                  props.server.id,
                                  props.tournament._id,
                                ),
                              (value) => props.onChanged(value),
                            )
                          }
                        >
                          <Icon name="check" size={16} />
                          <Trans>Check in</Trans>
                        </Button>
                      </Show>
                      <Countdown
                        data-testid="checkin-countdown"
                        aria-live="off"
                      >
                        {t`Closes in ${labels.countdown(window()!.closes - props.now)}`}
                      </Countdown>
                    </Show>
                  </Show>
                </CheckIn>
              </Show>

              {/* your match */}
              <Show when={props.current}>
                {(match) => (
                  <Current
                    type="button"
                    data-testid="current-match"
                    data-status={match().status}
                    onClick={() => props.onOpenMatch(match())}
                  >
                    <GameArt
                      tournament={props.tournament}
                      size={40}
                      radius="8px"
                    />
                    <CurrentText>
                      <strong>
                        {match().status === "Disputed"
                          ? t`Your match is disputed: a referee decides.`
                          : match().status === "Pending"
                            ? t`Your next match waits for its other side.`
                            : t`Your match is ready. Open it to play and report the score.`}
                      </strong>
                      <Show when={opponent(match())}>
                        {(name) => (
                          <small>
                            <Trans>
                              Against <bdi>{name()}</bdi>
                            </Trans>
                          </small>
                        )}
                      </Show>
                    </CurrentText>
                    <Icon name="caret-right" size={18} />
                  </Current>
                )}
              </Show>
              <Show
                when={
                  props.tournament.status === "Registration" && startsIn() > 0
                }
              >
                <Note>{t`Play starts in ${labels.countdown(startsIn())}.`}</Note>
              </Show>

              <Actions>
                <Show when={!solo() && !captain() && canWithdraw()}>
                  <ConfirmButton
                    testId="team-leave"
                    disabled={pending()}
                    onConfirm={() =>
                      run(
                        () =>
                          api().leave(
                            props.server.id,
                            props.tournament._id,
                            entry()._id,
                          ),
                        () => props.onChanged(undefined),
                      )
                    }
                  >
                    <Trans>Leave the team</Trans>
                  </ConfirmButton>
                </Show>
                <Show when={(solo() || captain()) && canWithdraw()}>
                  <ConfirmButton
                    testId="withdraw"
                    disabled={pending()}
                    onConfirm={() =>
                      run(
                        () =>
                          api().withdraw(props.server.id, props.tournament._id),
                        () => props.onChanged(undefined),
                      )
                    }
                  >
                    {solo()
                      ? t({ message: "Withdraw", context: "tournament entry" })
                      : t`Withdraw the team`}
                  </ConfirmButton>
                </Show>
              </Actions>
            </>
          )}
        </Show>

        <Show when={error()}>
          <Problem role="alert" data-testid="entry-error">
            <TournamentError error={error()} server={props.server} />
          </Problem>
        </Show>
      </Box>
    </Show>
  );
}

const Subs = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    paddingTop: "8px",
    borderTop: "1px solid var(--z-border-subtle)",
    "& > span": {
      fontSize: "12px",
      fontWeight: 650,
      color: "var(--z-fg-secondary)",
    },
  },
});

const Swap = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "8px",
    "--z-icon-color": "var(--z-fg-muted)",
    "& > :not(svg):not(button)": { flex: "1 1 160px", minWidth: 0 },
    "& > button": { flex: "none" },
  },
});

const Questions = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "12px" },
});

const Invite = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flexWrap: "wrap",
    padding: "8px 12px",
    borderRadius: "var(--z-radius-sm, 8px)",
    background: "var(--z-bg-input)",
    fontSize: "14px",
    "& > span": { flex: 1, minWidth: 0 },
  },
});

const Team = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    "& > strong": { fontSize: "15px" },
    "& ul": {
      margin: 0,
      padding: 0,
      listStyle: "none",
      display: "flex",
      flexWrap: "wrap",
      gap: "6px",
    },
    "& li": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: "4px 8px",
      borderRadius: "999px",
      background: "var(--z-bg-input)",
      fontSize: "13px",
    },
    "& li[data-invited]": { color: "var(--z-fg-muted)" },
  },
});

/**
 * Check-in, as a small well in the box (owner, 2026-12-07: "check-in is not
 * right yet"): the state in a tile, its words, and the action at the end
 */
const CheckIn = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    flexWrap: "wrap",
    padding: "12px 14px",
    borderRadius: "var(--z-shape-inner, 12px)",
    border: "1px solid var(--z-field-border, var(--z-border-subtle))",
    background: "var(--z-field-bg, var(--z-bg-input))",
    fontSize: "14px",
    lineHeight: "20px",
    "& > span": { display: "inline-flex", alignItems: "center", gap: "6px" },
  },
});

/** A state: its tile, then a bold line and a quiet one */
const StateLine = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minWidth: 0,
    flex: 1,
  },
});

const StateTile = styled("span", {
  base: {
    flex: "none",
    width: "40px",
    height: "40px",
    display: "grid !important",
    placeItems: "center",
    borderRadius: "var(--z-shape-control, 10px)",
    background: "color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
    "--z-icon-color": "var(--z-fg-secondary)",
    "&[data-tone=success]": {
      background:
        "color-mix(in srgb, var(--z-status-success, #55DCC8) 14%, transparent)",
      "--z-icon-color": "var(--z-status-success, #55DCC8)",
    },
  },
});

const StateText = styled("span", {
  base: {
    display: "flex !important",
    flexDirection: "column",
    alignItems: "flex-start !important",
    gap: "2px !important",
    minWidth: 0,
    "& strong": { fontSize: "14px", lineHeight: "20px", fontWeight: 650 },
    "& small": {
      fontSize: "13px",
      lineHeight: "18px",
      color: "var(--z-fg-secondary)",
    },
  },
});

const Countdown = styled("span", {
  base: {
    fontVariantNumeric: "tabular-nums",
    fontWeight: 650,
    color: "var(--z-fg-secondary)",
  },
});

const Current = styled("button", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    padding: "12px",
    borderRadius: "var(--z-radius, 10px)",
    border: "1px solid var(--z-accent)",
    background: "color-mix(in srgb, var(--z-accent) 8%, var(--z-box-solid))",
    color: "var(--z-fg-primary)",
    font: "inherit",
    fontSize: "14px",
    textAlign: "start",
    cursor: "pointer",
    transition: "background var(--z-motion-fast, 120ms) ease",
    _hover: {
      background: "color-mix(in srgb, var(--z-accent) 14%, var(--z-box-solid))",
    },
    "&[data-status=Disputed]": {
      borderColor: "var(--z-card-border)",
      background: "var(--z-box-solid)",
    },
    "&[data-status=Pending]": {
      borderColor: "var(--z-border-strong)",
      background: "var(--z-box-bg)",
    },
    "& strong": { fontWeight: 650, lineHeight: 1.45 },
    "& small": { fontSize: "13px", color: "var(--z-fg-secondary)" },
    "--z-icon-color": "var(--z-fg-secondary)",
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

// the text beside the game tile; the tile keeps its own size
const CurrentText = styled("span", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
  },
});
