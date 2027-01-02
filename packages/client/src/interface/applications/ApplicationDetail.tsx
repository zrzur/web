import { AvatarDecoration } from "@revolt/ui/components/features/profiles/AvatarDecoration";
import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { TranslatedError } from "@revolt/i18n/errors";
import { Markdown } from "@revolt/markdown";
import { Avatar, Button, Dialog, TextField } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { LevelLock } from "../perks/LevelLock";
import { belowTop, perkLocked, serverPerks } from "../perks/serverPerks";

import { AnswerFiles } from "./AnswerFiles";
import {
  type ApplicationForm,
  type ApplicationView,
  type Vote,
  MAX_NOTE,
  MAX_REASON,
  applicationApi,
  sentAt,
  stampMs,
  ulidTime,
} from "./applicationApi";
import { isolate, useApplicationLabels } from "./labels";
import { personAvatar, personName } from "./people";
import { daysSince, tally } from "./rules";
import { StatusChip } from "./StatusChip";

/**
 * One application as a reviewer sees it: who applied (their account and
 * member age and roles), the answers, the votes and private notes of the
 * reviewers (Level 3), and accepting or refusing with a reason. The
 * applicant never sees votes or notes; the server keeps them from them.
 *
 * Layout: the applicant across the top; below it the answers and the notes
 * (what is read), and beside them the decision and the votes (what is
 * done), as the tournaments page puts its actions beside the facts. One
 * column on narrow screens, the decision first.
 */
export function ApplicationDetail(props: {
  server: Server;
  view: ApplicationView;
  /** The form, when the reader sees it: the roles accepting gives */
  form?: ApplicationForm;
  onChange: (next: ApplicationView) => void;
}) {
  const application = () => props.view.application;
  const { t } = useLingui();
  const client = useClient();
  const labels = useApplicationLabels();
  const api = () => applicationApi(client());
  const me = () => client().user?.id;

  const perks = () => serverPerks(client(), props.server.id);
  // the server sends the switch; a server that sent none decides itself
  const votesLocked = () => perkLocked(perks(), "application_votes");

  const member = () => props.view.member;
  const name = () =>
    member()?.nickname ||
    props.view.user?.display_name ||
    props.view.user?.username ||
    personName(client(), props.server.id, application().user) ||
    t`Someone`;
  // the account's age from its id (a ULID carries when it was made)
  const accountDays = () => daysSince(ulidTime(application().user));
  const memberDays = () => daysSince(stampMs(member()?.joined_at));
  const roles = () =>
    (member()?.roles ?? [])
      .map((id) => props.server.roles.get(id))
      .filter((role) => !!role)
      .sort((a, b) => a!.rank - b!.rank);

  const date = (ms: number) => labels.date(ms, true);

  const votes = () => tally(application().votes);
  const myVote = () =>
    application().votes?.find((vote) => vote.user === me())?.vote;
  const pending = () => application().status === "Pending";

  const [busy, setBusy] = createSignal(false);
  const [error, setError] = createSignal<unknown>();
  async function run(action: () => Promise<ApplicationView>) {
    setBusy(true);
    setError(undefined);
    try {
      props.onChange(await action());
    } catch (err) {
      setError(err);
      throw err;
    } finally {
      setBusy(false);
    }
  }

  const vote = (value: Vote) =>
    run(() => api().vote(props.server.id, application()._id, value)).catch(
      () => undefined,
    );

  const [note, setNote] = createSignal("");
  const addNote = () =>
    run(() => api().note(props.server.id, application()._id, note())).then(
      () => setNote(""),
      () => undefined,
    );

  const [deciding, setDeciding] = createSignal<"accept" | "refuse">();
  const [reason, setReason] = createSignal("");
  const decide = () =>
    run(() =>
      deciding() === "accept"
        ? api().accept(props.server.id, application()._id, reason())
        : api().refuse(props.server.id, application()._id, reason()),
    ).then(() => setReason(""));

  // who decided and when, each kept whole inside the sentence
  const decisionByline = () => {
    const when = date(stampMs(application().decided_at));
    const decider = application().decided_by;
    if (!decider) return when ? isolate(when) : "";
    const who = isolate(personName(client(), props.server.id, decider));
    if (!when) return t`By ${who}`;
    const at = isolate(when);
    return t`By ${who} · ${at}`;
  };

  const roleNames = (ids: string[]) =>
    ids
      .map((id) => props.server.roles.get(id)?.name)
      .filter(Boolean)
      .join(", ");

  /** The decision: the two buttons while it waits, then who decided */
  const decision = () => (
    <Box aria-label={t`Decision`} data-testid="application-decision">
      <BoxTitle>
        <TitleIcon>
          <Icon name="gavel" size={16} />
        </TitleIcon>
        <Trans>Decision</Trans>
      </BoxTitle>
      <Show
        when={pending()}
        fallback={
          <>
            <StatusChip data-status={application().status}>
              {labels.status(application().status)}
            </StatusChip>
            <Muted data-testid="application-decision-byline">
              {decisionByline()}
            </Muted>
            <Show when={application().reason}>
              <Quote dir="auto">{application().reason}</Quote>
            </Show>
          </>
        }
      >
        <Show when={props.form?.roles_on_accept.length}>
          <Muted>
            {t`Accepting gives: ${roleNames(props.form!.roles_on_accept)}`}
          </Muted>
        </Show>
        <DecideButtons>
          <Button
            size="sm"
            variant="filled"
            isDisabled={busy()}
            data-testid="application-accept"
            onPress={() => setDeciding("accept")}
          >
            <Icon name="check" size={18} />
            <Trans>Accept</Trans>
          </Button>
          <Button
            size="sm"
            variant="tonal"
            isDisabled={busy()}
            data-testid="application-refuse"
            onPress={() => setDeciding("refuse")}
          >
            <Icon name="x" size={18} />
            <Trans>Refuse</Trans>
          </Button>
        </DecideButtons>
      </Show>
    </Box>
  );

  return (
    <Detail data-testid="application-detail">
      <Box data-hero="">
        <Person>
          <AvatarDecoration
            decoration={
              client().users.get(application().user)?.style?.decoration
            }
            file={
              client().users.get(application().user)?.style?.decoration_file
            }
            size={56}
          >
            <Avatar
              size={56}
              src={personAvatar(client(), props.server.id, application().user)}
              fallback={name()}
            />
          </AvatarDecoration>
          <PersonText>
            <strong dir="auto">{name()}</strong>
            <Show when={application().title}>
              <small dir="auto">{application().title}</small>
            </Show>
          </PersonText>
          <StatusChip data-status={application().status}>
            {labels.status(application().status)}
          </StatusChip>
        </Person>
        <Facts>
          <div>
            <dt>
              <Trans context="application sent">Sent</Trans>
            </dt>
            <dd>{isolate(date(sentAt(application())))}</dd>
          </div>
          <Show when={!Number.isNaN(accountDays())}>
            <div>
              <dt>
                <Trans context="application facts">Account age</Trans>
              </dt>
              <dd data-testid="application-account-age">
                {labels.days(accountDays())}
              </dd>
            </div>
          </Show>
          <div>
            <dt>
              <Trans context="application facts">In this server</Trans>
            </dt>
            <Show
              when={!Number.isNaN(memberDays())}
              fallback={
                <dd>
                  <Trans>Not a member of this server any more</Trans>
                </dd>
              }
            >
              <dd data-testid="application-member-for">
                {labels.days(memberDays())}
              </dd>
            </Show>
          </div>
        </Facts>
        <Show when={roles().length}>
          <Roles aria-label={t`Roles`}>
            <For each={roles()}>
              {(role) => (
                <RoleChip>
                  <RoleDot style={{ background: role!.colour ?? undefined }} />
                  {role!.name}
                </RoleChip>
              )}
            </For>
          </Roles>
        </Show>
      </Box>

      <Columns>
        <Side>
          {decision()}

          <Box aria-label={t`Votes`}>
            <BoxHead>
              <BoxTitle>
                <TitleIcon>
                  <Icon name="poll" size={16} />
                </TitleIcon>
                <Trans>Votes</Trans>
              </BoxTitle>
              <Show when={votesLocked() && belowTop(perks())}>
                <LevelLock server={props.server} />
              </Show>
            </BoxHead>
            <Show
              when={!votesLocked()}
              fallback={
                <Muted>
                  <Trans>
                    Reviewers' votes and private notes come with Level 3.
                  </Trans>
                </Muted>
              }
            >
              <VoteRow>
                <VoteButton
                  type="button"
                  data-vote="yes"
                  disabled={busy() || !pending()}
                  aria-pressed={myVote() === "Yes"}
                  data-testid="application-vote-yes"
                  onClick={() => void vote("Yes")}
                >
                  <Icon name="check" size={18} />
                  {t`Yes · ${labels.number(votes().yes)}`}
                </VoteButton>
                <VoteButton
                  type="button"
                  data-vote="no"
                  disabled={busy() || !pending()}
                  aria-pressed={myVote() === "No"}
                  data-testid="application-vote-no"
                  onClick={() => void vote("No")}
                >
                  <Icon name="x" size={18} />
                  {t`No · ${labels.number(votes().no)}`}
                </VoteButton>
              </VoteRow>
              <Show when={application().votes?.length}>
                <Muted data-testid="application-voters">
                  {(application().votes ?? [])
                    .map((v) => {
                      const voter = isolate(
                        personName(client(), props.server.id, v.user),
                      );
                      return v.vote === "Yes"
                        ? t`${voter}: yes`
                        : t`${voter}: no`;
                    })
                    .join(" · ")}
                </Muted>
              </Show>
            </Show>
          </Box>
        </Side>

        <Main>
          <Box aria-label={t`Answers`}>
            <BoxTitle>
              <TitleIcon>
                <Icon name="chat-centered-text" size={16} />
              </TitleIcon>
              <Trans>Answers</Trans>
            </BoxTitle>
            <Answers>
              <For each={application().answers}>
                {(answer) => (
                  <Answer>
                    <dt dir="auto">{answer.label}</dt>
                    <dd dir="auto">
                      <Show
                        when={answer.files?.length ? answer.files : undefined}
                        fallback={
                          <Show
                            when={answer.value.trim()}
                            fallback={
                              <Muted>
                                <Trans>No answer</Trans>
                              </Muted>
                            }
                          >
                            <Markdown content={answer.value} />
                          </Show>
                        }
                      >
                        {(files) => <AnswerFiles files={files()} />}
                      </Show>
                    </dd>
                  </Answer>
                )}
              </For>
            </Answers>
          </Box>

          <Show when={!votesLocked()}>
            <Box aria-label={t`Private notes`}>
              <BoxHead>
                <BoxTitle>
                  <TitleIcon>
                    <Icon name="lock-simple" size={16} />
                  </TitleIcon>
                  <Trans>Private notes</Trans>
                </BoxTitle>
              </BoxHead>
              <Muted>
                <Trans>
                  Only reviewers see these. The applicant never does.
                </Trans>
              </Muted>
              <Show when={application().notes?.length}>
                <Notes>
                  <For each={application().notes}>
                    {(item) => (
                      <li>
                        <Avatar
                          size={28}
                          src={personAvatar(
                            client(),
                            props.server.id,
                            item.user,
                          )}
                          fallback={personName(
                            client(),
                            props.server.id,
                            item.user,
                          )}
                        />
                        <div>
                          <NoteHead>
                            <strong dir="auto">
                              {personName(client(), props.server.id, item.user)}
                            </strong>
                            <small>{date(stampMs(item.at))}</small>
                          </NoteHead>
                          <NoteText dir="auto">{item.text}</NoteText>
                        </div>
                      </li>
                    )}
                  </For>
                </Notes>
              </Show>
              <NoteForm>
                <TextField
                  aria-label={t`Write a private note`}
                  placeholder={t`Write a private note`}
                  autosize
                  maxlength={MAX_NOTE}
                  counter
                  value={note()}
                  disabled={busy()}
                  onInput={(e) => setNote(e.currentTarget.value)}
                />
                <Button
                  size="sm"
                  variant={note().trim() ? "filled" : "tonal"}
                  isDisabled={busy() || !note().trim()}
                  data-testid="application-note-add"
                  onPress={() => void addNote()}
                >
                  <Trans>Add note</Trans>
                </Button>
              </NoteForm>
            </Box>
          </Show>

          <Show when={error()}>
            <Problem role="alert">
              <TranslatedError error={error()} />
            </Problem>
          </Show>
        </Main>
      </Columns>

      <Dialog
        size="sm"
        iconName={deciding() === "accept" ? "check-circle" : "x-circle"}
        show={!!deciding()}
        onClose={() => setDeciding(undefined)}
        title={
          deciding() === "accept" ? (
            <Trans>Accept this application?</Trans>
          ) : (
            <Trans>Refuse this application?</Trans>
          )
        }
        description={
          deciding() === "accept" ? (
            <Trans>
              The roles of the form are given and the applicant gets a message.
            </Trans>
          ) : (
            <Trans>
              The applicant gets a message with your reason, and must wait
              before applying again.
            </Trans>
          )
        }
        actions={[
          { text: <Trans>Cancel</Trans> },
          {
            text:
              deciding() === "accept" ? (
                <Trans>Accept</Trans>
              ) : (
                <Trans>Refuse</Trans>
              ),
            variant: deciding() === "accept" ? "primary" : "destructive",
            isLoading: busy(),
            onClick: decide,
          },
        ]}
        isDisabled={busy()}
      >
        <TextField
          label={t`Reason (optional)`}
          autosize
          maxlength={MAX_REASON}
          counter
          value={reason()}
          onInput={(e) => setReason(e.currentTarget.value)}
        />
      </Dialog>
    </Detail>
  );
}

const Detail = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    // fields sit below the card, not above it (owner, 2026-12-07: the light
    // field colour read as a pale patch); the card's edge keeps them found
    "--z-field-bg": "color-mix(in srgb, var(--z-bg-app) 70%, var(--z-bg-chat))",
  },
});

/** The answers and notes beside the decision and votes; one column narrow */
const Columns = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) 300px",
    gridTemplateAreas: '"main side"',
    alignItems: "start",
    gap: "16px",
    "@media (max-width: 860px)": {
      gridTemplateColumns: "minmax(0, 1fr)",
      gridTemplateAreas: '"side" "main"',
    },
  },
});

const Main = styled("div", {
  base: {
    gridArea: "main",
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    minWidth: 0,
  },
});

const Side = styled("div", {
  base: {
    gridArea: "side",
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    minWidth: 0,
  },
});

/** A group of things, as the groups in Settings and on a tournament */
const Box = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    minWidth: 0,
    padding: "20px",
    borderRadius: "var(--z-shape-card, var(--z-box-radius))",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    boxShadow: "var(--z-card-lift)",
    "&[data-hero]": { gap: "16px" },
    _phone: { padding: "16px" },
  },
});

const BoxHead = styled("header", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    "--z-icon-color": "var(--z-fg-muted)",
    "& > h2": { flex: 1, minWidth: 0 },
  },
});

/** A box's title with its icon in a quiet tile, as the tournaments' boxes */
const BoxTitle = styled("h2", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    margin: 0,
    fontSize: "15px",
    lineHeight: "20px",
    fontWeight: 650,
    color: "var(--z-fg-primary)",
  },
});

const TitleIcon = styled("span", {
  base: {
    flex: "none",
    width: "30px",
    height: "30px",
    display: "grid",
    placeItems: "center",
    borderRadius: "var(--z-radius-sm, 8px)",
    background: "color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "currentColor",
  },
});

const Person = styled("div", {
  base: { display: "flex", alignItems: "center", gap: "14px", minWidth: 0 },
});

const PersonText = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    "& strong": {
      fontSize: "18px",
      fontWeight: 700,
      lineHeight: "24px",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& small": {
      fontSize: "13px",
      color: "var(--z-fg-secondary)",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
});

/** The old name, for the screens that still import it */
export { StatusChip };
export const Status = StatusChip;

const Facts = styled("dl", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(96px, 1fr))",
    gap: "12px 16px",
    margin: 0,
    paddingTop: "16px",
    borderTop: "1px solid var(--z-border-subtle)",
    "& > div": {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      minWidth: 0,
    },
    "& dt": {
      fontSize: "12px",
      fontWeight: 600,
      color: "var(--z-fg-muted)",
    },
    "& dd": {
      margin: 0,
      fontSize: "14px",
      color: "var(--z-fg-primary)",
      overflowWrap: "anywhere",
    },
  },
});

const Roles = styled("div", {
  base: { display: "flex", flexWrap: "wrap", gap: "6px" },
});

const RoleChip = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    minHeight: "24px",
    paddingInline: "10px",
    borderRadius: "999px",
    border: "1px solid var(--z-border-subtle)",
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
  },
});

const RoleDot = styled("span", {
  base: {
    width: "8px",
    height: "8px",
    borderRadius: "50%",
    background: "var(--z-fg-muted)",
  },
});

const Answers = styled("dl", {
  base: {
    display: "flex",
    flexDirection: "column",
    margin: 0,
  },
});

const Answer = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    paddingBlock: "12px",
    "&:first-child": { paddingTop: 0 },
    "&:last-child": { paddingBottom: 0 },
    "& + &": { borderTop: "1px solid var(--z-border-subtle)" },
    "& dt": {
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--z-fg-secondary)",
      overflowWrap: "anywhere",
    },
    "& dd": {
      margin: 0,
      fontSize: "15px",
      lineHeight: "22px",
      color: "var(--z-fg-primary)",
      whiteSpace: "pre-wrap",
      overflowWrap: "anywhere",
    },
  },
});

const Muted = styled("span", {
  base: {
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
  },
});

const VoteRow = styled("div", {
  base: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" },
});

/**
 * A vote: both sides look alike until chosen; the chosen one takes the
 * colour of what it means (yes the success tone, no the danger tone)
 */
const VoteButton = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px",
    height: "40px",
    paddingInline: "12px",
    borderRadius: "var(--z-radius-md, 10px)",
    border: "1px solid var(--z-border-subtle)",
    background: "transparent",
    color: "var(--z-fg-primary)",
    fontFamily: "inherit",
    fontSize: "14px",
    fontWeight: 600,
    fontVariantNumeric: "tabular-nums",
    cursor: "pointer",
    "--z-icon-color": "var(--z-fg-muted)",
    _hover: { background: "var(--z-nav-hover)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    _disabled: {
      cursor: "default",
      opacity: 0.6,
      _hover: { background: "transparent" },
    },
    "&[data-vote=yes][aria-pressed=true]": {
      borderColor:
        "color-mix(in srgb, var(--z-status-success, var(--z-status-success)) 55%, transparent)",
      background:
        "color-mix(in srgb, var(--z-status-success, var(--z-status-success)) 14%, transparent)",
      "--z-icon-color": "var(--z-status-success, var(--z-status-success))",
    },
    "&[data-vote=no][aria-pressed=true]": {
      borderColor: "color-mix(in srgb, var(--z-danger) 55%, transparent)",
      background: "color-mix(in srgb, var(--z-danger) 14%, transparent)",
      "--z-icon-color": "var(--z-danger)",
    },
  },
});

const Notes = styled("ul", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    margin: 0,
    padding: 0,
    listStyle: "none",
    "& > li": {
      display: "flex",
      alignItems: "flex-start",
      gap: "10px",
      minWidth: 0,
    },
    "& > li > div": { flex: 1, minWidth: 0 },
  },
});

const NoteHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "baseline",
    gap: "8px",
    "& strong": { fontSize: "13px", fontWeight: 650 },
    "& small": { fontSize: "12px", color: "var(--z-fg-muted)" },
  },
});

const NoteText = styled("p", {
  base: {
    margin: 0,
    fontSize: "14px",
    lineHeight: "20px",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
  },
});

const Quote = styled("p", {
  base: {
    margin: 0,
    paddingInlineStart: "12px",
    borderInlineStart: "2px solid var(--z-border-subtle)",
    fontSize: "14px",
    lineHeight: "20px",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
  },
});

const NoteForm = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: "8px",
    "& > :first-child": { alignSelf: "stretch" },
  },
});

const DecideButtons = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "1fr 1fr",
    gap: "8px",
    "& > *": { width: "100%" },
  },
});

const Problem = styled("p", {
  base: { margin: 0, fontSize: "13px", color: "var(--z-danger)" },
});
