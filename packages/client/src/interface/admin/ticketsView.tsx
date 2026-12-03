import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import {
  type SectionProps,
  ActionButton,
  Buttons,
  Facts,
  Loaded,
  Muted,
  PickOne,
  Rows,
  Split,
  Stack,
  Status,
  Tabs,
  Thread,
  can,
  useActions,
  useLoad,
  useStaff,
  when,
} from "./kit";
import { toneOf, useLabels, who } from "./labels";
import { Card, Field } from "./parts";
import type { Ticket } from "./staffApi";

type TicketTab = "waiting" | "mine" | "Open" | "Answered" | "Closed";

/** Tickets: what people sent to support, answered from here */
export function TicketsSection(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const actions = useActions(props);
  const manage = () => can(props, "platform.support.manage");

  const [tab, setTab] = createSignal<TicketTab>("waiting");
  const [list, reload] = useLoad(props, tab, async (current) => {
    const rows = await staff.tickets(
      current === "waiting"
        ? { status: "Open" }
        : current === "mine"
          ? { assigned: "me" }
          : { status: current },
    );
    return current === "waiting" ? rows.filter((row) => row.waiting) : rows;
  });
  const [openId, setOpenId] = createSignal<string>();
  const [ticket, reloadTicket] = useLoad(props, openId, (id) =>
    staff.ticket(id),
  );
  const [draft, setDraft] = createSignal("");

  const refresh = () => {
    reload();
    reloadTicket();
  };

  function reply(item: Ticket, internal: boolean, close: boolean) {
    const text = draft().trim();
    actions.ask({
      title: internal
        ? t`Add a staff note`
        : close
          ? t`Answer and close the ticket`
          : t`Send the answer`,
      summary: internal
        ? t`A note on "${item.subject}" that only the team sees`
        : t`Answer ${who(item.user, item.user_id)} on "${item.subject}"`,
      run: () => staff.replyTicket(item.id, text, internal, close),
      done: () => {
        setDraft("");
        refresh();
      },
    });
  }

  function change(
    item: Ticket,
    action: "assign" | "unassign" | "close" | "reopen",
  ) {
    const words = {
      assign: t`Take the ticket`,
      unassign: t`Let go of the ticket`,
      close: t`Close the ticket`,
      reopen: t`Open the ticket again`,
    };
    actions.ask({
      title: words[action],
      summary: `${words[action]}: ${item.subject}`,
      run: () => staff.changeTicket(item.id, action),
      done: refresh,
    });
  }

  return (
    <Stack data-testid="admin-tickets">
      <Tabs
        value={tab()}
        onChange={(value) => {
          setTab(() => value);
          setOpenId(undefined);
        }}
        tabs={[
          { id: "waiting", label: t`Waiting for an answer` },
          { id: "mine", label: t`Mine` },
          { id: "Open", label: t`Open` },
          { id: "Answered", label: t`Answered` },
          { id: "Closed", label: t`Closed` },
        ]}
      />
      <actions.Done />
      <Split>
        <Loaded data={list}>
          {(rows) => (
            <Show
              when={rows.length}
              fallback={
                <Muted>
                  <Trans>No tickets here.</Trans>
                </Muted>
              }
            >
              <Rows>
                <For each={rows}>
                  {(row) => (
                    <li data-active={openId() === row.id ? "" : undefined}>
                      <button
                        type="button"
                        data-testid="admin-ticket-row"
                        onClick={() => setOpenId(row.id)}
                      >
                        <span class="grow">
                          <strong>{row.subject}</strong>
                          <br />
                          <small>
                            {who(row.user, row.user_id)} ·{" "}
                            {L.ticketCategory(row.category)} ·{" "}
                            {when(row.updated_at)}
                          </small>
                        </span>
                        <Show when={row.waiting}>
                          <Status tone="warn">
                            <Trans>Waiting</Trans>
                          </Status>
                        </Show>
                        <Status tone={toneOf(row.status)}>
                          {L.ticketStatus(row.status)}
                        </Status>
                      </button>
                    </li>
                  )}
                </For>
              </Rows>
            </Show>
          )}
        </Loaded>
        <Show
          when={openId()}
          fallback={
            <PickOne>
              <Trans>Open a ticket to read and answer it.</Trans>
            </PickOne>
          }
        >
          <Loaded data={ticket}>
            {(item) => (
              <Card data-testid="admin-ticket">
                <h2>{item.subject}</h2>
                <Facts>
                  <dt>
                    <Trans>From</Trans>
                  </dt>
                  <dd>{who(item.user, item.user_id)}</dd>
                  <dt>
                    <Trans>Kind</Trans>
                  </dt>
                  <dd>{L.ticketCategory(item.category)}</dd>
                  <dt>
                    <Trans>Status</Trans>
                  </dt>
                  <dd>
                    <Status tone={toneOf(item.status)}>
                      {L.ticketStatus(item.status)}
                    </Status>
                  </dd>
                  <dt>
                    <Trans>Handled by</Trans>
                  </dt>
                  <dd>{item.assignee ?? t`Nobody yet`}</dd>
                  <dt>
                    <Trans>Opened</Trans>
                  </dt>
                  <dd>{when(item.created_at)}</dd>
                </Facts>
                <Show when={item.in_reply_to}>
                  <Muted>
                    <Trans>In reply to: {item.in_reply_to}</Trans>
                  </Muted>
                </Show>
                <Thread>
                  <For each={item.messages ?? []}>
                    {(message) => (
                      <li
                        data-staff={message.staff ? "" : undefined}
                        data-internal={message.internal ? "" : undefined}
                      >
                        <header>
                          <strong>
                            {who(message.author, message.author_id)}
                          </strong>
                          <span>{when(message.created_at)}</span>
                          <Show when={message.internal}>
                            <span>
                              <Trans>Staff note</Trans>
                            </span>
                          </Show>
                        </header>
                        {message.body}
                      </li>
                    )}
                  </For>
                </Thread>
                <Show when={manage()}>
                  <Field>
                    <span>
                      <Trans>Your answer or note</Trans>
                    </span>
                    <textarea
                      data-testid="admin-ticket-draft"
                      rows={4}
                      maxLength={4000}
                      value={draft()}
                      onInput={(e) => setDraft(e.currentTarget.value)}
                    />
                  </Field>
                  <Buttons>
                    <ActionButton
                      testid="admin-ticket-answer"
                      disabled={!draft().trim() || actions.busy()}
                      onClick={() => reply(item, false, false)}
                    >
                      <Trans>Send the answer</Trans>
                    </ActionButton>
                    <ActionButton
                      disabled={!draft().trim() || actions.busy()}
                      onClick={() => reply(item, false, true)}
                    >
                      <Trans>Answer and close</Trans>
                    </ActionButton>
                    <ActionButton
                      testid="admin-ticket-note"
                      disabled={!draft().trim() || actions.busy()}
                      onClick={() => reply(item, true, false)}
                    >
                      <Trans>Add a staff note</Trans>
                    </ActionButton>
                  </Buttons>
                  <Buttons>
                    <Show
                      when={item.assigned_to}
                      fallback={
                        <ActionButton onClick={() => change(item, "assign")}>
                          <Trans>Take it</Trans>
                        </ActionButton>
                      }
                    >
                      <ActionButton onClick={() => change(item, "unassign")}>
                        <Trans>Let go</Trans>
                      </ActionButton>
                    </Show>
                    <Show
                      when={item.status === "Closed"}
                      fallback={
                        <ActionButton
                          danger
                          onClick={() => change(item, "close")}
                        >
                          <Trans>Close</Trans>
                        </ActionButton>
                      }
                    >
                      <ActionButton onClick={() => change(item, "reopen")}>
                        <Trans>Open again</Trans>
                      </ActionButton>
                    </Show>
                  </Buttons>
                </Show>
              </Card>
            )}
          </Loaded>
        </Show>
      </Split>
      <actions.Dialog />
    </Stack>
  );
}
