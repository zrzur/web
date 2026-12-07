import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { TranslatedError } from "@revolt/i18n/errors";
import { Markdown } from "@revolt/markdown";
import { Avatar, Button, Dialog, TextField } from "@revolt/ui";

import { LevelLock } from "../perks/LevelLock";
import { belowTop, perkLocked, serverPerks } from "../perks/serverPerks";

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

/**
 * One application as a reviewer sees it: who applied (their account and
 * member age and roles), the answers, the votes and private notes of the
 * reviewers (Level 3), and accepting or refusing with a reason. The
 * applicant never sees votes or notes; the server keeps them from them.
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

  return (
    <Detail data-testid="application-detail">
      <Card>
        <Person>
          <Avatar
            size={48}
            src={personAvatar(client(), props.server.id, application().user)}
            fallback={name()}
          />
          <PersonText>
            <strong dir="auto">{name()}</strong>
            <small>
              {[
                application().title ? isolate(application().title!) : "",
                t`Sent ${isolate(date(sentAt(application())))}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </PersonText>
          <Status data-status={application().status}>
            {labels.status(application().status)}
          </Status>
        </Person>
        <Facts>
          <Show when={!Number.isNaN(accountDays())}>
            <span data-testid="application-account-age">
              {labels.accountAge(accountDays())}
            </span>
          </Show>
          <Show
            when={!Number.isNaN(memberDays())}
            fallback={
              <span>
                <Trans>Not a member of this server any more</Trans>
              </span>
            }
          >
            <span data-testid="application-member-for">
              {labels.memberFor(memberDays())}
            </span>
          </Show>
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
      </Card>

      <Section aria-label={t`Answers`}>
        <SectionTitle>
          <Trans>Answers</Trans>
        </SectionTitle>
        <Answers>
          <For each={application().answers}>
            {(answer) => (
              <Answer>
                <dt dir="auto">{answer.label}</dt>
                <dd dir="auto">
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
                </dd>
              </Answer>
            )}
          </For>
        </Answers>
      </Section>

      <Section aria-label={t`Votes`}>
        <SectionHead>
          <SectionTitle>
            <Trans>Votes</Trans>
          </SectionTitle>
          <Show when={votesLocked() && belowTop(perks())}>
            <LevelLock server={props.server} />
          </Show>
        </SectionHead>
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
            <Button
              size="sm"
              variant={myVote() === "Yes" ? "filled" : "tonal"}
              isDisabled={busy() || !pending()}
              aria-pressed={myVote() === "Yes"}
              data-testid="application-vote-yes"
              onPress={() => void vote("Yes")}
            >
              {t`Yes · ${labels.number(votes().yes)}`}
            </Button>
            <Button
              size="sm"
              variant={myVote() === "No" ? "filled" : "tonal"}
              isDisabled={busy() || !pending()}
              aria-pressed={myVote() === "No"}
              data-testid="application-vote-no"
              onPress={() => void vote("No")}
            >
              {t`No · ${labels.number(votes().no)}`}
            </Button>
          </VoteRow>
          <Show when={application().votes?.length}>
            <Muted data-testid="application-voters">
              {(application().votes ?? [])
                .map((v) => {
                  const voter = isolate(
                    personName(client(), props.server.id, v.user),
                  );
                  return v.vote === "Yes" ? t`${voter}: yes` : t`${voter}: no`;
                })
                .join(" · ")}
            </Muted>
          </Show>
        </Show>
      </Section>

      <Show when={!votesLocked()}>
        <Section aria-label={t`Private notes`}>
          <SectionTitle>
            <Trans>Private notes</Trans>
          </SectionTitle>
          <Muted>
            <Trans>Only reviewers see these. The applicant never does.</Trans>
          </Muted>
          <Show when={application().notes?.length}>
            <Notes>
              <For each={application().notes}>
                {(item) => (
                  <li>
                    <NoteHead>
                      <strong dir="auto">
                        {personName(client(), props.server.id, item.user)}
                      </strong>
                      <small>{date(stampMs(item.at))}</small>
                    </NoteHead>
                    <NoteText dir="auto">{item.text}</NoteText>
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
              variant="tonal"
              isDisabled={busy() || !note().trim()}
              data-testid="application-note-add"
              onPress={() => void addNote()}
            >
              <Trans>Add note</Trans>
            </Button>
          </NoteForm>
        </Section>
      </Show>

      <Show
        when={pending()}
        fallback={
          <Section aria-label={t`Decision`}>
            <SectionTitle>
              <Trans>Decision</Trans>
            </SectionTitle>
            <Muted data-testid="application-decision-byline">
              {decisionByline()}
            </Muted>
            <Show when={application().reason}>
              <NoteText dir="auto">{application().reason}</NoteText>
            </Show>
          </Section>
        }
      >
        <Decide>
          <Show when={props.form?.roles_on_accept.length}>
            <Muted>
              {t`Accepting gives: ${roleNames(props.form!.roles_on_accept)}`}
            </Muted>
          </Show>
          <DecideButtons>
            <Button
              size="sm"
              variant="tonal"
              isDisabled={busy()}
              data-testid="application-refuse"
              onPress={() => setDeciding("refuse")}
            >
              <Trans>Refuse</Trans>
            </Button>
            <Button
              size="sm"
              variant="filled"
              isDisabled={busy()}
              data-testid="application-accept"
              onPress={() => setDeciding("accept")}
            >
              <Trans>Accept</Trans>
            </Button>
          </DecideButtons>
        </Decide>
      </Show>

      <Show when={error()}>
        <Problem role="alert">
          <TranslatedError error={error()} />
        </Problem>
      </Show>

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
          { text: <Trans>Cancel</Trans>, variant: "text" },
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
  base: { display: "flex", flexDirection: "column", gap: "20px" },
});

const Card = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "16px",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
  },
});

const Person = styled("div", {
  base: { display: "flex", alignItems: "center", gap: "12px", minWidth: 0 },
});

const PersonText = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    "& strong": {
      fontSize: "16px",
      fontWeight: 650,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& small": { fontSize: "13px", color: "var(--z-fg-secondary)" },
  },
});

export const Status = styled("span", {
  base: {
    flex: "none",
    paddingInline: "8px",
    minHeight: "20px",
    display: "inline-flex",
    alignItems: "center",
    borderRadius: "999px",
    background: "var(--z-bg-input)",
    color: "var(--z-fg-secondary)",
    fontSize: "12px",
    fontWeight: 600,
    "&[data-status=Accepted]": { color: "var(--z-success, #55DCC8)" },
    "&[data-status=Refused]": { color: "var(--z-danger)" },
    "&[data-status=Pending]": { color: "var(--z-fg-primary)" },
  },
});

const Facts = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "4px 16px",
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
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
    paddingInline: "8px",
    borderRadius: "999px",
    border: "1px solid var(--z-border-subtle)",
    fontSize: "12px",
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

const Section = styled("section", {
  base: { display: "flex", flexDirection: "column", gap: "8px" },
});

const SectionHead = styled("div", {
  base: { display: "flex", alignItems: "center", gap: "8px" },
});

const SectionTitle = styled("h2", {
  base: {
    margin: 0,
    fontSize: "13px",
    fontWeight: 700,
    color: "var(--z-fg-secondary)",
  },
});

const Answers = styled("dl", {
  base: {
    display: "flex",
    flexDirection: "column",
    margin: 0,
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    overflow: "hidden",
  },
});

const Answer = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    padding: "12px 16px",
    "& + &::before": {
      content: "''",
      position: "absolute",
      top: 0,
      insetInline: "16px",
      height: "1px",
      background: "var(--z-border-subtle)",
    },
    "& dt": {
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--z-fg-secondary)",
      overflowWrap: "anywhere",
    },
    "& dd": {
      margin: 0,
      fontSize: "14px",
      lineHeight: "20px",
      color: "var(--z-fg-primary)",
      whiteSpace: "pre-wrap",
      overflowWrap: "anywhere",
    },
  },
});

const Muted = styled("span", {
  base: { fontSize: "13px", color: "var(--z-fg-secondary)" },
});

const VoteRow = styled("div", {
  base: { display: "flex", flexWrap: "wrap", gap: "8px" },
});

const Notes = styled("ul", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
});

const NoteHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "baseline",
    gap: "8px",
    "& strong": { fontSize: "13px", fontWeight: 600 },
    "& small": { fontSize: "12px", color: "var(--z-fg-secondary)" },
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

const NoteForm = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-end",
    gap: "8px",
    "& > :first-child": { alignSelf: "stretch" },
  },
});

const Decide = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: "12px",
    paddingTop: "4px",
  },
});

const DecideButtons = styled("div", {
  base: { display: "flex", gap: "8px", marginInlineStart: "auto" },
});

const Problem = styled("p", {
  base: { margin: 0, fontSize: "13px", color: "var(--z-danger)" },
});
