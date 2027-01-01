import {
  For,
  Show,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
} from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import { type Message, pollClosed } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { threadIsReadOnly } from "@revolt/app/interface/channels/threadAccess";
import { TranslatedError } from "@revolt/i18n/errors";
import { Emoji } from "@revolt/markdown/emoji";
import { useModals } from "@revolt/modal";
import { Button } from "@revolt/ui/components/design";
import { Icon } from "@revolt/ui/icons/Icon";

import {
  choose,
  pollPercents,
  pollTotal,
  pollWinners,
  showsResults,
  timeLeft,
} from "./pollModel";

/**
 * A poll in the message list, working like the ones people know from
 * Discord: first the answers with their marks at the end of the row, "Show
 * results" and "Vote"; the bars, shares and counts come after voting, on
 * "Show results", or when the poll is over. Single-choice polls behave as
 * radio buttons, multiple-choice ones as checkboxes (arrow keys move between
 * answers). Counts update live.
 */
export function PollCard(props: { message: Message }) {
  const { t } = useLingui();
  const { openModal } = useModals();

  const [now, setNow] = createSignal(new Date());
  onMount(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    onCleanup(() => clearInterval(timer));
  });

  const [busy, setBusy] = createSignal(false);
  // chosen but not sent yet, and whether the shares were asked for
  const [chosen, setChosen] = createSignal<number[]>([]);
  const [asked, setAsked] = createSignal(false);
  const [error, setError] = createSignal<unknown>();

  const poll = () => props.message.poll!;
  const closed = () => pollClosed(poll(), now());
  const total = createMemo(() => pollTotal(poll()));
  const percents = createMemo(() => pollPercents(poll()));
  // a closed poll marks what won (ties too)
  const winners = createMemo(() => (closed() ? pollWinners(poll()) : []));
  const canVote = () =>
    !closed() &&
    !!props.message.channel?.havePermission("React") &&
    !(props.message.channel && threadIsReadOnly(props.message.channel));

  const voted = () => !!poll().me?.length;
  const results = () => showsResults(closed(), voted(), asked(), canVote());

  // Rows are keyed by answer id, not by the answer objects: every vote or
  // event brings a new poll object, and rebuilding the rows would drop the
  // keyboard focus after each press
  const ids = createMemo(() => poll().answers.map((answer) => answer.id), [], {
    equals: (a, b) => a.length === b.length && a.every((id, i) => id === b[i]),
  });
  const answerOf = (id: number) =>
    poll().answers.find((answer) => answer.id === id)!;
  const shareOf = (id: number) =>
    percents()[poll().answers.findIndex((answer) => answer.id === id)] ?? 0;

  // One tab stop for the whole group (your answer, or the first); arrow
  // keys move inside it
  const [active, setActive] = createSignal<number>();
  const tabStop = () =>
    active() ?? poll().me?.find((id) => ids().includes(id)) ?? ids()[0];
  const rows = new Map<number, HTMLButtonElement>();

  function press(answer: number) {
    if (results() || busy()) return;
    setError(undefined);
    setChosen(choose(chosen(), answer, !!poll().allow_multiselect));
  }

  /** "Vote" sends the chosen answers, "Remove vote" takes them all back */
  async function send() {
    if (!canVote() || busy()) return;
    const mine = poll().me ?? [];
    const vote = !mine.length;
    setBusy(true);
    setError(undefined);
    try {
      // one request for each answer; what the server took before an error stays
      for (const answer of vote ? chosen() : [...mine]) {
        if (vote) await props.message.votePoll(answer);
        else await props.message.unvotePoll(answer);
      }
      setChosen([]);
      setAsked(false);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  function onKeyDown(event: KeyboardEvent, id: number) {
    const rtl =
      getComputedStyle(event.currentTarget as Element).direction === "rtl";
    const forward = rtl ? "ArrowLeft" : "ArrowRight";
    const back = rtl ? "ArrowRight" : "ArrowLeft";
    const step =
      event.key === "ArrowDown" || event.key === forward
        ? 1
        : event.key === "ArrowUp" || event.key === back
          ? -1
          : 0;
    if (!step) return;
    event.preventDefault();
    const list = ids();
    const next = list[(list.indexOf(id) + step + list.length) % list.length];
    setActive(next);
    rows.get(next)?.focus();
  }

  const votes = () =>
    t`${plural(total(), { one: "# vote", other: "# votes" })}`;
  const time = () => {
    const { unit, n } = timeLeft(poll().expires_at, now());
    const days = n;
    if (unit === "day")
      return t`${plural(days, { one: "# day", other: "# days" })}`;
    if (unit === "hour")
      return t`${plural(n, { one: "# hour", other: "# hours" })}`;
    return t`${plural(n, { one: "# minute", other: "# minutes" })}`;
  };
  const left = () => t({ context: "poll", message: `${time()} left` });

  return (
    <Card data-testid="poll-card" aria-labelledby={`poll-${props.message.id}`}>
      <Question id={`poll-${props.message.id}`} dir="auto">
        {poll().question}
      </Question>
      <Show when={!closed()}>
        <Hint>
          <Show
            when={poll().allow_multiselect}
            fallback={<Trans>Choose one answer</Trans>}
          >
            <Trans>Choose one or more answers</Trans>
          </Show>
        </Hint>
      </Show>
      <Answers
        role={poll().allow_multiselect ? "group" : "radiogroup"}
        aria-labelledby={`poll-${props.message.id}`}
      >
        <For each={ids()}>
          {(id) => {
            const answer = () => answerOf(id);
            const mine = () => !!poll().me?.includes(id);
            const won = () => winners().includes(id);
            const picked = () => !results() && chosen().includes(id);
            return (
              <Row
                ref={(el) => rows.set(id, el)}
                type="button"
                role={poll().allow_multiselect ? "checkbox" : "radio"}
                aria-checked={mine() || picked()}
                aria-disabled={results()}
                aria-busy={busy()}
                tabIndex={tabStop() === id ? 0 : -1}
                data-mine={mine() || picked()}
                data-winner={won() || undefined}
                data-testid="poll-answer"
                onFocus={() => setActive(id)}
                onClick={() => press(id)}
                onKeyDown={(event) => onKeyDown(event, id)}
              >
                <Show when={results()}>
                  <Bar
                    aria-hidden="true"
                    data-mine={mine()}
                    data-winner={won() || undefined}
                    style={{ "inline-size": `${shareOf(id)}%` }}
                  />
                </Show>
                <Show when={answer().emoji}>
                  <AnswerEmoji aria-hidden="true">
                    <Emoji emoji={answer().emoji!} />
                  </AnswerEmoji>
                </Show>
                <AnswerText dir="auto">{answer().text}</AnswerText>
                <Show
                  when={results()}
                  fallback={
                    <Mark
                      aria-hidden="true"
                      data-mine={picked()}
                      data-multiple={!!poll().allow_multiselect}
                    >
                      <Show when={picked() && poll().allow_multiselect}>
                        <Icon name="check" size={16} />
                      </Show>
                    </Mark>
                  }
                >
                  <Count>
                    {t`${plural(answer().count ?? 0, { one: "# vote", other: "# votes" })}`}
                  </Count>
                  <Share>{shareOf(id)}%</Share>
                  <Show when={won() || mine()}>
                    <Winner
                      data-winner={won() || undefined}
                      aria-label={won() ? t`Most votes` : undefined}
                    >
                      <Icon name={won() ? "medal" : "check"} size={20} />
                    </Winner>
                  </Show>
                </Show>
              </Row>
            );
          }}
        </For>
      </Answers>
      <Footer>
        <Status data-testid="poll-status">
          <Show when={total() > 0} fallback={<span>{votes()}</span>}>
            <Voters
              type="button"
              data-testid="poll-voters"
              title={t`See who voted`}
              onClick={() =>
                openModal({ type: "poll_voters", message: props.message })
              }
            >
              {votes()}
            </Voters>
          </Show>
          <span aria-hidden="true">·</span>
          <span>
            <Show when={closed()} fallback={left()}>
              <Trans context="poll">Poll closed</Trans>
            </Show>
          </span>
          {/* why the answers don't press, while the poll is open */}
          <Show when={!closed() && !canVote()}>
            <span aria-hidden="true">·</span>
            <span>
              <Trans>You can't vote in this channel</Trans>
            </span>
          </Show>
        </Status>
        <Show when={canVote()}>
          <Actions>
            <Show
              when={!voted()}
              fallback={
                <Button
                  size="sm"
                  variant="text"
                  isDisabled={busy()}
                  onPress={() => void send()}
                >
                  <Trans>Remove vote</Trans>
                </Button>
              }
            >
              <Show
                when={!asked()}
                fallback={
                  <Button
                    size="sm"
                    variant="text"
                    onPress={() => setAsked(false)}
                  >
                    <Trans>Back to voting</Trans>
                  </Button>
                }
              >
                <Button size="sm" variant="text" onPress={() => setAsked(true)}>
                  <Trans>Show results</Trans>
                </Button>
                <Button
                  size="sm"
                  variant="filled"
                  isDisabled={busy() || !chosen().length}
                  onPress={() => void send()}
                >
                  <Trans context="poll button">Vote</Trans>
                </Button>
              </Show>
            </Show>
          </Actions>
        </Show>
      </Footer>
      <Show when={error()}>
        <Failure role="alert">
          <TranslatedError error={error()} />
        </Failure>
      </Show>
    </Card>
  );
}

const Card = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    inlineSize: "100%",
    maxInlineSize: "440px",
    marginBlock: "4px",
    padding: "16px",
    borderRadius: "8px",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    minWidth: 0,
  },
});

const Question = styled("h3", {
  base: {
    margin: 0,
    fontSize: "16px",
    lineHeight: "20px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    wordBreak: "break-word",
  },
});

const Hint = styled("p", {
  base: {
    margin: 0,
    fontSize: "14px",
    lineHeight: "18px",
    color: "var(--z-fg-muted)",
  },
});

const Answers = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
  },
});

const Row = styled("button", {
  base: {
    position: "relative",
    isolation: "isolate",
    overflow: "hidden",
    display: "flex",
    alignItems: "center",
    gap: "8px",
    minHeight: "50px",
    paddingBlock: "8px",
    paddingInline: "16px",
    borderRadius: "8px",
    border: "1px solid var(--z-border-subtle)",
    background: "var(--z-bg-input)",
    color: "var(--z-fg-primary)",
    textAlign: "start",
    fontSize: "14px",
    lineHeight: "20px",
    fontWeight: 600,
    cursor: "pointer",
    transition: "border-color var(--z-motion-fast) var(--z-ease-standard)",
    "&:hover:not([aria-disabled='true'])": {
      borderColor: "var(--z-border-strong)",
    },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    "&:active:not([aria-disabled='true'])": {
      background: "var(--z-hover)",
    },
    "&[aria-disabled='true']": { cursor: "default" },
    "&[aria-busy='true']": { opacity: 0.7 },
    "&[data-mine='true']": { borderColor: "var(--z-accent)" },
    "&[data-winner]": { borderColor: "var(--z-status-success)" },
  },
});

const Winner = styled("span", {
  base: {
    flexShrink: 0,
    display: "inline-flex",
    "--z-icon-color": "var(--z-accent)",
    "&[data-winner]": { "--z-icon-color": "var(--z-status-success)" },
  },
});

const Bar = styled("span", {
  base: {
    position: "absolute",
    insetBlock: 0,
    insetInlineStart: 0,
    zIndex: -1,
    background: "var(--z-hover)",
    transition: "inline-size var(--z-motion-base) var(--z-ease-standard)",
    "&[data-mine='true']": { background: "var(--z-accent-muted)" },
    "&[data-winner]": {
      background:
        "color-mix(in srgb, var(--z-status-success) 22%, transparent)",
    },
    "@media (prefers-reduced-motion: reduce)": { transition: "none" },
  },
});

/** What stands at the end of an answer while choosing: a ring with a dot, or
 * a box with a tick where more than one may be chosen */
const Mark = styled("span", {
  base: {
    flexShrink: 0,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    inlineSize: "24px",
    blockSize: "24px",
    borderRadius: "var(--z-radius-pill)",
    border: "2px solid var(--z-border-strong)",
    "--z-icon-color": "var(--z-on-accent)",
    "&[data-mine='true']": { borderColor: "var(--z-accent)" },
    "&[data-mine='true'][data-multiple='false']::after": {
      content: '""',
      inlineSize: "12px",
      blockSize: "12px",
      borderRadius: "var(--z-radius-pill)",
      background: "var(--z-accent)",
    },
    "&[data-multiple='true']": { borderRadius: "6px" },
    "&[data-mine='true'][data-multiple='true']": {
      background: "var(--z-accent)",
    },
  },
});

const AnswerEmoji = styled("span", {
  base: {
    flexShrink: 0,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    inlineSize: "24px",
    blockSize: "24px",
    "--emoji-size": "24px",
    "& img": { margin: 0 },
  },
});

const AnswerText = styled("span", {
  base: {
    flex: 1,
    minWidth: 0,
    wordBreak: "break-word",
  },
});

const Share = styled("span", {
  base: {
    flexShrink: 0,
    fontSize: "16px",
    fontWeight: 700,
    fontVariantNumeric: "tabular-nums",
  },
});

const Count = styled("span", {
  base: {
    flexShrink: 0,
    fontSize: "12px",
    lineHeight: "16px",
    fontWeight: 500,
    color: "var(--z-fg-secondary)",
    fontVariantNumeric: "tabular-nums",
  },
});

const Footer = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "8px",
    minHeight: "32px",
  },
});

const Status = styled("span", {
  base: {
    // stays one line; the buttons go under it where both do not fit
    flex: "1 0 auto",
    maxWidth: "100%",
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "6px",
    fontSize: "14px",
    lineHeight: "20px",
    color: "var(--z-fg-muted)",
  },
});

const Actions = styled("div", {
  base: { flexShrink: 0, display: "flex", alignItems: "center", gap: "8px" },
});

/** The number of votes: a press shows who voted */
const Voters = styled("button", {
  base: {
    padding: 0,
    border: "none",
    background: "transparent",
    color: "inherit",
    font: "inherit",
    cursor: "pointer",
    borderRadius: "var(--z-radius-xs)",
    "&:hover": { textDecoration: "underline" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    _phone: { minHeight: "44px" },
  },
});

const Failure = styled("div", {
  base: {
    color: "var(--z-danger)",
    fontSize: "13px",
  },
});
