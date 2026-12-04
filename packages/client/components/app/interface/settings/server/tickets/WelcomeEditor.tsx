import { For, Match, Show, Switch, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import {
  FloatingSelect,
  MenuItem,
  SettingsRow,
  SettingsSection,
  Toggle,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import type { ComponentBlock } from "./design";
import { MessageStudio } from "./MessageStudio";
import { templates } from "./templates";

type Kind = {
  id: string;
  name: string;
  emoji: string;
  description: string;
  welcome?: ComponentBlock[];
};

type WelcomeDraft = {
  types: Kind[];
  welcome?: ComponentBlock[];
  closed?: ComponentBlock[];
  reminder?: ComponentBlock[];
  answers?: ComponentBlock[];
  reopened?: ComponentBlock[];
  claimed?: ComponentBlock[];
  deleted?: ComponentBlock[];
};

/** The messages the server writes in a ticket (deleted: in the log room) */
type Message =
  | "welcome"
  | "answers"
  | "reminder"
  | "claimed"
  | "closed"
  | "reopened"
  | "deleted";

/**
 * The first message of a new ticket, designed: one for every ticket, and,
 * where a kind needs its own, one for that kind. The server posts it in
 * the ticket with the member's name and the ticket's number filled in; its
 * buttons close, take or save the ticket. Saved with the page's save bar.
 */
export function WelcomeEditor<D extends WelcomeDraft>(props: {
  server: Server;
  draft: D;
  setDraft: (change: (now: D) => D) => void;
  /** The server has a ticket bot */
  bot?: boolean;
}) {
  const { t } = useLingui();
  const [message, setMessage] = createSignal<Message>("welcome");
  // "" is every ticket; otherwise a kind's id
  const [which, setWhich] = createSignal("");
  // shown as is: where the answers go in the designed card
  const slot = "{answers}";
  // shown as is: who took, reopened or deleted the ticket
  const staff = "{staff}";

  const kind = () => props.draft.types.find((type) => type.id === which());
  const blocks = () =>
    message() !== "welcome"
      ? props.draft[message() as "closed"]
      : which()
        ? kind()?.welcome
        : props.draft.welcome;
  const place = () =>
    message() === "welcome" ? "ticket" : (message() as Exclude<Message, "welcome">);

  const starter = () =>
    templates(
      place(),
      [],
      {
        panelTitle: "",
        panelBody: "",
        panelPick: "",
        openButton: "",
        welcomeTitle: t`Ticket ${"{ticket.number}"}`,
        welcomeBody: t`Welcome ${"{user}"}! Tell us what you need and the team will answer here.`,
        actionsPick: t`Ticket actions`,
        close: t`Close`,
        claim: t`Take ticket`,
        transcript: t`Save the conversation`,
        openedBy: t`Opened by ${"{user}"}`,
        remind: t`Remind`,
        reminderBody: t`${"{user}"}, the team is waiting for your answer.`,
        reopen: t`Reopen`,
        delete: t`Delete`,
        closedTitle: t`Ticket closed`,
        closedBy: t`Closed by ${"{closer}"}`,
        reopenedBody: t`${"{staff}"} opened this ticket again.`,
        claimedBody: t`${"{staff}"} took this ticket and will help you.`,
        deletedBody: t`Ticket ${"{ticket.number}"} of ${"{user}"} was deleted by ${"{staff}"}.`,
      },
      { card: "", buttons: "", menu: "", plain: "", desk: "desk" },
    )[0].build();

  function set(next: ComponentBlock[] | undefined) {
    const id = which();
    const which_ = message();
    if (which_ !== "welcome") {
      props.setDraft((now) => ({ ...now, [which_]: next }));
      return;
    }
    props.setDraft((now) =>
      id
        ? {
            ...now,
            types: now.types.map((type) =>
              type.id === id ? { ...type, welcome: next } : type,
            ),
          }
        : { ...now, welcome: next },
    );
  }

  return (
    <>
      <SettingsSection
        title={<Trans>Messages in a ticket</Trans>}
        description={
          <Trans>
            Design every message the server writes in a ticket: when it
            opens, what the member filled in, when the team reminds them, and
            when it is taken, closed, reopened or deleted.
          </Trans>
        }
      >
        <Inside>
          <FloatingSelect
            aria-label={t`Which message`}
            value={message()}
            onChange={(e) => setMessage(e.currentTarget.value as Message)}
          >
            <MenuItem value="welcome">{t`When it opens`}</MenuItem>
            <MenuItem value="answers">{t`Filled-in form`}</MenuItem>
            <MenuItem value="reminder">{t`Reminder`}</MenuItem>
            <MenuItem value="claimed">{t`When it's taken`}</MenuItem>
            <MenuItem value="closed">{t`When it closes`}</MenuItem>
            <MenuItem value="reopened">{t`When it's reopened`}</MenuItem>
            <MenuItem value="deleted">{t`When it's deleted`}</MenuItem>
          </FloatingSelect>
          <Hint>
            <Switch>
              <Match when={message() === "welcome"}>
                <Trans>
                  The first words in a new ticket. Its buttons close, take,
                  save the ticket or remind the member.
                </Trans>
              </Match>
              <Match when={message() === "answers"}>
                <Trans>
                  The card with what the member filled in on the form. Put{" "}
                  {slot} where the answers go.
                </Trans>
              </Match>
              <Match when={message() === "reminder"}>
                <Trans>
                  Written when the team presses Remind: the member is
                  notified.
                </Trans>
              </Match>
              <Match when={message() === "closed"}>
                <Trans>
                  Written when a ticket closes, for the team: reopen, save
                  the conversation or delete the ticket.
                </Trans>
              </Match>
              <Match when={message() === "claimed"}>
                <Trans>
                  Written in the ticket when a team member takes it.{" "}
                  {staff} is who took it.
                </Trans>
              </Match>
              <Match when={message() === "reopened"}>
                <Trans>
                  Written in the ticket when the team opens it again.{" "}
                  {staff} is who reopened it.
                </Trans>
              </Match>
              <Match when={message() === "deleted"}>
                <Trans>
                  Written in the log room when a ticket is deleted: the ticket
                  itself is gone. {staff} is who deleted it.
                </Trans>
              </Match>
            </Switch>
          </Hint>
        </Inside>
        <Show when={message() === "welcome" && props.draft.types.length}>
          <Inside>
            <FieldLabel>
              <Trans>For</Trans>
            </FieldLabel>
            <FloatingSelect
              aria-label={t`For`}
              value={which()}
              onChange={(e) => setWhich(e.currentTarget.value)}
            >
              <MenuItem value="">{t`Every ticket`}</MenuItem>
              <For each={props.draft.types}>
                {(type) => (
                  <MenuItem value={type.id}>
                    {[type.emoji, type.name || t`(no name)`]
                      .filter(Boolean)
                      .join(" ")}
                  </MenuItem>
                )}
              </For>
            </FloatingSelect>
          </Inside>
        </Show>
        <SettingsRow
          icon={<Icon name="paint-brush" size={20} />}
          title={
            message() === "welcome" && which() ? (
              <Trans>Its own message</Trans>
            ) : (
              <Trans>A designed message</Trans>
            )
          }
          description={
            message() !== "welcome"
              ? t`Off: the server's own simple card.`
              : which()
                ? t`Off: tickets of this kind get the message for every ticket.`
                : t`Off: the plain message from Settings.`
          }
          onClick={() => set(blocks() ? undefined : starter())}
          control={(ids) => (
            <Toggle
              checked={!!blocks()}
              onChange={() => set(blocks() ? undefined : starter())}
              aria-labelledby={ids.labelId}
              aria-describedby={ids.descriptionId}
              data-testid="welcome-switch"
            />
          )}
        />
      </SettingsSection>

      {/* a studio of its own for each message: its undo is that message's */}
      <For each={[`${message()}:${which()}`]}>
        {() => (
      <Show when={blocks()}>
        {(list) => (
          <SettingsSection>
            <Inside>
              <MessageStudio
                place={place()}
                bot={props.bot}
                withContent={false}
                value={{ content: "", components: list() }}
                onChange={(design) => set(design.components)}
                kinds={[]}
                server={props.server}
              />
            </Inside>
          </SettingsSection>
        )}
      </Show>
        )}
      </For>
    </>
  );
}

const Inside = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "16px",
    _phone: { padding: "12px" },
  },
});

const FieldLabel = styled("span", {
  base: { fontSize: "12px", fontWeight: 700, color: "var(--z-fg-secondary)" },
});

const Hint = styled("span", {
  base: { fontSize: "13px", color: "var(--z-fg-secondary)" },
});
