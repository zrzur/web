import {
  For,
  Match,
  Show,
  Switch,
  createMemo,
  createSignal,
  onCleanup,
} from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

import { translatedError } from "@revolt/i18n/errors";
import { FloatingSelect } from "@revolt/ui/components/design/FloatingSelect";
import { MenuItem } from "@revolt/ui/components/design/Menu";
import {
  type SectionProps,
  type Tone,
  ActionButton,
  Buttons,
  Filters,
  Loaded,
  Muted,
  Status,
  Tabs,
  can,
  num,
  useActions,
  useLoad,
  useStaff,
  when,
} from "./kit";
import { toneOf, useLabels, who } from "./labels";
import {
  Ago,
  Avatar,
  Box,
  Columns,
  CopyId,
  Facts,
  Page,
  Table,
  TableBox,
  clockTime,
  dayName,
  waited,
} from "./page";
import { Field } from "./parts";
import {
  type SavedReply,
  type Ticket,
  type TicketEvent,
  type TicketMessage,
  type TicketPriority,
  type TicketStatus,
  TICKET_CATEGORIES,
  TICKET_PRIORITIES,
} from "./staffApi";
import { MessageFiles, MessageText, useFilePick } from "./ticketFiles";

type TicketTab =
  | "waiting"
  | "mine"
  | "unassigned"
  | "Open"
  | "Answered"
  | "Closed"
  | "all";

// the queue's tab and filters stay while the person opens tickets and
// comes back (for this visit of the panel only)
const [tab, setTab] = createSignal<TicketTab>("waiting");
const [category, setCategory] = createSignal("");
const [priority, setPriority] = createSignal<TicketPriority | "">("");
const [search, setSearch] = createSignal("");

/** Words for priorities */
export function usePriorityName() {
  const { t } = useLingui();
  const names: Record<TicketPriority, string> = {
    Urgent: t`Urgent`,
    High: t`High`,
    Normal: t`Normal`,
    Low: t`Low`,
  };
  return (p: TicketPriority | undefined) => names[p ?? "Normal"];
}

const priorityTone = (p: TicketPriority | undefined): Tone =>
  p === "Urgent"
    ? "bad"
    : p === "High"
      ? "warn"
      : p === "Low"
        ? "neutral"
        : "info";

/**
 * Tickets: the support desk. The queue is a table; a ticket opens as its
 * own page (`/admin/tickets/<id>`) with the conversation in the middle and
 * the person and the ticket's details beside it.
 */
export function TicketsSection(props: SectionProps) {
  return (
    <Switch fallback={<TicketQueue {...props} />}>
      <Match when={props.path?.[0] === "replies"}>
        <SavedReplies {...props} />
      </Match>
      <Match when={props.path?.[0]}>
        {(ticketId) => <TicketPage {...props} ticketId={ticketId()} />}
      </Match>
    </Switch>
  );
}

// ------------------------------------------------------------------ queue

function TicketQueue(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const priorityName = usePriorityName();

  const [counts, reloadCounts] = useLoad(
    props,
    () => true,
    () => staff.ticketCounts().catch(() => undefined),
  );

  const filter = () => ({
    tab: tab(),
    category: category(),
    priority: priority(),
    q: search(),
  });
  const [extra, setExtra] = createSignal<Ticket[]>([]);
  const [more, setMore] = createSignal(true);
  const [list, reload] = useLoad(props, filter, async (f) => {
    setExtra([]);
    const rows = await staff.tickets(query(f));
    setMore(rows.length >= 50);
    return f.tab === "waiting" ? rows.filter((row) => row.waiting) : rows;
  });

  function query(f: ReturnType<typeof filter>, before?: number) {
    return {
      status:
        f.tab === "waiting"
          ? ("Open" as TicketStatus)
          : f.tab === "Open" || f.tab === "Answered" || f.tab === "Closed"
            ? f.tab
            : undefined,
      assigned:
        f.tab === "mine" ? "me" : f.tab === "unassigned" ? "none" : undefined,
      category: f.category || undefined,
      priority: f.priority || undefined,
      q: f.q || undefined,
      before,
    };
  }

  async function loadMore() {
    const rows = [...(list() ?? []), ...extra()];
    const last = rows[rows.length - 1];
    if (!last) return;
    const next = await staff.tickets(query(filter(), last.updated_at));
    setMore(next.length >= 50);
    setExtra([
      ...extra(),
      ...next.filter((r) => filter().tab !== "waiting" || r.waiting),
    ]);
  }

  // new tickets show without reloading the page
  const every = setInterval(() => {
    reload();
    reloadCounts();
  }, 30_000);
  onCleanup(() => clearInterval(every));

  const rows = () => [...(list.latest ?? []), ...extra()];
  const c = () => counts.latest ?? undefined;

  return (
    <QueueBox data-testid="admin-tickets">
      <Head>
        <Tabs
          value={tab()}
          onChange={(value) => setTab(() => value)}
          tabs={[
            {
              id: "waiting",
              label: t`Waiting for an answer`,
              count: c()?.waiting,
            },
            { id: "mine", label: t`Mine`, count: c()?.mine },
            {
              id: "unassigned",
              label: t`Nobody on it`,
              count: c()?.unassigned,
            },
            { id: "Open", label: t`Open`, count: c()?.open },
            {
              id: "Answered",
              label: t`Waiting for the person`,
              count: c()?.answered,
            },
            { id: "Closed", label: t`Closed`, count: c()?.closed },
            { id: "all", label: t`All` },
          ]}
        />
        <ActionButton
          testid="admin-saved-replies"
          onClick={() => props.go?.("tickets/replies")}
        >
          <Trans>Saved replies</Trans>
        </ActionButton>
      </Head>
      <Filters>
        <SearchInput
          onSubmit={(event) => {
            event.preventDefault();
            const input = event.currentTarget.elements.namedItem(
              "q",
            ) as HTMLInputElement;
            setSearch(input.value.trim());
          }}
        >
          <Icon name="magnifying-glass" size={16} />
          <input
            name="q"
            type="search"
            maxLength={100}
            value={search()}
            data-testid="admin-ticket-search"
            placeholder={t`Subject, ticket id or person's id`}
            onInput={(e) => !e.currentTarget.value && setSearch("")}
          />
        </SearchInput>
        <FloatingSelect
          aria-label={t`Kind`}
          data-testid="admin-ticket-category"
          value={category()}
          onChange={(e) => setCategory(e.currentTarget.value)}
        >
          <MenuItem value="">{t`Every kind`}</MenuItem>
          <For each={TICKET_CATEGORIES}>
            {(k) => <MenuItem value={k}>{L.ticketCategory(k)}</MenuItem>}
          </For>
        </FloatingSelect>
        <FloatingSelect
          aria-label={t`Priority`}
          data-testid="admin-ticket-priority-filter"
          value={priority()}
          onChange={(e) =>
            setPriority(e.currentTarget.value as TicketPriority | "")
          }
        >
          <MenuItem value="">{t`Every priority`}</MenuItem>
          <For each={TICKET_PRIORITIES}>
            {(p) => <MenuItem value={p}>{priorityName(p)}</MenuItem>}
          </For>
        </FloatingSelect>
      </Filters>
      <Loaded data={list}>
        {() => (
          <Show
            when={rows().length}
            fallback={
              <EmptyQueue>
                <Icon name="tray" size={28} />
                <span>
                  <Trans>No tickets here.</Trans>
                </span>
              </EmptyQueue>
            }
          >
            <TableBox>
              <Table>
                <thead>
                  <tr>
                    <th>{t`Subject`}</th>
                    <th>{t`From`}</th>
                    <th>{t`Kind`}</th>
                    <th>{t`Priority`}</th>
                    <th>{t`Status`}</th>
                    <th>{t`Handled by`}</th>
                    <th>{t`Waiting`}</th>
                    <th>{t`Last change`}</th>
                  </tr>
                </thead>
                <tbody>
                  <For each={rows()}>
                    {(row) => (
                      <tr
                        data-testid="admin-ticket-row"
                        data-unread={row.waiting ? "" : undefined}
                        tabIndex={0}
                        onClick={() => props.go?.(`tickets/${row.id}`)}
                        onKeyDown={(e) =>
                          e.key === "Enter" && props.go?.(`tickets/${row.id}`)
                        }
                      >
                        <td>
                          <div class="main">
                            <bdi>{row.subject}</bdi>
                          </div>
                          <div class="sub">
                            {t`${plural(row.message_count, {
                              one: "# message",
                              other: "# messages",
                            })}`}
                          </div>
                        </td>
                        <td>
                          <bdi>{who(row.user, row.user_id)}</bdi>
                        </td>
                        <td>{L.ticketCategory(row.category)}</td>
                        <td>
                          <Status tone={priorityTone(row.priority)}>
                            {priorityName(row.priority)}
                          </Status>
                        </td>
                        <td>
                          <Status tone={toneOf(row.status)}>
                            {L.ticketStatus(row.status)}
                          </Status>
                        </td>
                        <td>
                          <Show
                            when={row.assignee}
                            fallback={<span class="sub">{t`Nobody yet`}</span>}
                          >
                            <bdi>{row.assignee}</bdi>
                          </Show>
                        </td>
                        <td>
                          <Show
                            when={row.waiting}
                            fallback={<span class="sub">—</span>}
                          >
                            <Status tone="warn">
                              {waited(row.waiting_since ?? row.updated_at)}
                            </Status>
                          </Show>
                        </td>
                        <td class="sub">
                          <Ago ms={row.updated_at} />
                        </td>
                      </tr>
                    )}
                  </For>
                </tbody>
              </Table>
            </TableBox>
            <Show when={more()}>
              <Buttons>
                <ActionButton onClick={() => void loadMore()}>
                  <Trans>Load more</Trans>
                </ActionButton>
              </Buttons>
            </Show>
          </Show>
        )}
      </Loaded>
    </QueueBox>
  );
}

// ------------------------------------------------------------ one ticket

type Line =
  | { kind: "day"; at: number }
  | { kind: "message"; at: number; message: TicketMessage }
  | { kind: "event"; at: number; event: TicketEvent };

function TicketPage(props: SectionProps & { ticketId: string }) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const priorityName = usePriorityName();
  const actions = useActions(props);
  const manage = () => can(props, "platform.support.manage");

  const [ticket, reloadTicket] = useLoad(
    props,
    () => props.ticketId,
    (ticketId) => staff.ticket(ticketId),
  );
  // the person's answer shows while the page is open
  const every = setInterval(() => reloadTicket(), 15_000);
  onCleanup(() => clearInterval(every));

  const [person] = useLoad(
    props,
    () => can(props, "platform.users.read") && ticket.latest?.user_id,
    (userId) => staff.user(userId as string),
  );
  const [theirs] = useLoad(
    props,
    () => ticket.latest?.user_id,
    (userId) => staff.tickets({ user: userId as string }),
  );
  const [replies] = useLoad(
    props,
    () => manage(),
    () => staff.savedReplies().catch(() => [] as SavedReply[]),
  );

  const [draft, setDraft] = createSignal("");
  const [internal, setInternal] = createSignal(false);
  const picked = useFilePick();
  const canSend = () =>
    (!!draft().trim() || picked.files().length > 0) && !actions.busy();

  function send(item: Ticket, close: boolean) {
    const text = draft().trim();
    const files = picked.files();
    if (!text && !files.length) return;
    const note = internal();
    actions.ask({
      title: note
        ? t`Add a staff note`
        : close
          ? t`Answer and close the ticket`
          : t`Send the answer`,
      summary: [
        note
          ? t`A note on "${item.subject}" that only the team sees`
          : t`Answer ${who(item.user, item.user_id)} on "${item.subject}"`,
        files.length > 0
          ? t`${plural(files.length, { one: "With # file", other: "With # files" })}`
          : "",
      ]
        .filter(Boolean)
        .join(" · "),
      run: async () => {
        // Files go up only now, after the code, so nothing is left
        // behind when the change is cancelled.
        const ids: string[] = [];
        for (const file of files) {
          if (!props.upload)
            throw translatedError(t`Files cannot be sent here.`);
          ids.push(await props.upload("attachments", file));
        }
        return staff.replyTicket(item.id, text, note, close && !note, ids);
      },
      done: () => {
        setDraft("");
        picked.clear();
        reloadTicket();
      },
    });
  }

  function change(
    item: Ticket,
    action:
      | "assign"
      | "unassign"
      | "close"
      | "reopen"
      | "priority"
      | "category",
    to?: string,
    label?: string,
  ) {
    const words = {
      assign: t`Take the ticket`,
      unassign: t`Let go of the ticket`,
      close: t`Close the ticket`,
      reopen: t`Open the ticket again`,
      priority: t`Change the priority`,
      category: t`Change the kind`,
    };
    actions.ask({
      title: words[action],
      summary: label
        ? `${words[action]}: ${label} · ${item.subject}`
        : `${words[action]}: ${item.subject}`,
      run: () => staff.changeTicket(item.id, action, to),
      done: reloadTicket,
    });
  }

  /** Messages and what happened to the ticket, in time order, with days */
  const lines = createMemo((): Line[] => {
    const item = ticket.latest;
    if (!item) return [];
    const all: Line[] = [
      ...(item.messages ?? []).map(
        (message) =>
          ({ kind: "message", at: message.created_at, message }) as Line,
      ),
      ...(item.events ?? []).map(
        (event) => ({ kind: "event", at: event.at, event }) as Line,
      ),
    ].sort((a, b) => a.at - b.at);
    const out: Line[] = [];
    let day = "";
    for (const line of all) {
      const d = new Date(line.at).toDateString();
      if (d !== day) {
        day = d;
        out.push({ kind: "day", at: line.at });
      }
      out.push(line);
    }
    return out;
  });

  let scroller: HTMLDivElement | undefined;
  let seen = 0;
  const scrollDown = () => {
    const count = lines().length;
    if (scroller && count !== seen) {
      seen = count;
      queueMicrotask(
        () => scroller && (scroller.scrollTop = scroller.scrollHeight),
      );
    }
  };

  const eventText = (event: TicketEvent) => {
    const by = event.by_name ?? event.by;
    switch (event.kind) {
      case "assigned":
        return t`${by} took the ticket`;
      case "unassigned":
        return t`${by} let go of the ticket`;
      case "priority":
        return t`${by} set the priority to ${priorityName(event.value as TicketPriority)}`;
      case "category":
        return t`${by} changed the kind to ${L.ticketCategory(event.value ?? "")}`;
      case "closed":
        return t`${by} closed the ticket`;
      case "reopened":
        return t`${by} opened the ticket again`;
    }
  };

  return (
    // not keyed: the 15 s refresh must not rebuild the page (typing, an
    // open confirm step and the scroll position stay as they are)
    <Show
      when={ticket.latest}
      fallback={<Loaded data={ticket}>{() => <></>}</Loaded>}
    >
      {(item) => (
        <Page
          testid="admin-ticket"
          back={{ label: t`Tickets`, onClick: () => props.go?.("tickets") }}
          title={<bdi>{item().subject}</bdi>}
          subtitle={
            <>
              <CopyId id={item().id} />
              <Status tone={toneOf(item().status)}>
                {L.ticketStatus(item().status)}
              </Status>
              <Status tone={priorityTone(item().priority)}>
                {priorityName(item().priority)}
              </Status>
              <span>{L.ticketCategory(item().category)}</span>
              <span>
                <Trans>Opened</Trans> <Ago ms={item().created_at} />
              </span>
            </>
          }
          actions={
            <Show when={manage()}>
              <Show
                when={item().assigned_to}
                fallback={
                  <ActionButton
                    testid="admin-ticket-take"
                    onClick={() => change(item(), "assign")}
                  >
                    <Trans>Take it</Trans>
                  </ActionButton>
                }
              >
                <ActionButton onClick={() => change(item(), "unassign")}>
                  <Trans>Let go</Trans>
                </ActionButton>
              </Show>
              <Show
                when={item().status === "Closed"}
                fallback={
                  <ActionButton danger onClick={() => change(item(), "close")}>
                    <Trans>Close</Trans>
                  </ActionButton>
                }
              >
                <ActionButton onClick={() => change(item(), "reopen")}>
                  <Trans>Open again</Trans>
                </ActionButton>
              </Show>
            </Show>
          }
        >
          <actions.Done />
          <Columns>
            <div>
              <Chat>
                <div
                  class="scroll"
                  ref={(el) => {
                    scroller = el;
                    scrollDown();
                  }}
                  data-testid="admin-ticket-thread"
                >
                  <Show when={item().in_reply_to}>
                    <div class="context">
                      <Icon name="arrow-u-up-left" size={14} />
                      <span>
                        <Trans>In reply to the official message:</Trans>{" "}
                        <bdi>{item().in_reply_to}</bdi>
                      </span>
                    </div>
                  </Show>
                  <For each={lines()}>
                    {(line) => {
                      scrollDown();
                      return (
                        <Switch>
                          <Match when={line.kind === "day"}>
                            <div class="day">
                              <span>{dayName(line.at)}</span>
                            </div>
                          </Match>
                          <Match when={line.kind === "event" && line}>
                            {(l) => (
                              <div
                                class="event"
                                data-testid="admin-ticket-event"
                              >
                                <span>
                                  {eventText(
                                    (l() as Extract<Line, { kind: "event" }>)
                                      .event,
                                  )}
                                </span>
                                <time title={when(l().at)}>
                                  {clockTime(l().at)}
                                </time>
                              </div>
                            )}
                          </Match>
                          <Match when={line.kind === "message" && line}>
                            {(l) => {
                              const m = (
                                l() as Extract<Line, { kind: "message" }>
                              ).message;
                              return (
                                <div
                                  class="bubble"
                                  data-testid="admin-ticket-message"
                                  data-side={m.staff ? "staff" : "person"}
                                  data-internal={m.internal ? "" : undefined}
                                >
                                  <header>
                                    <strong>
                                      <bdi>{who(m.author, m.author_id)}</bdi>
                                    </strong>
                                    <Show when={m.staff && !m.internal}>
                                      <small class="tag">
                                        <Trans>Support team</Trans>
                                      </small>
                                    </Show>
                                    <Show when={m.internal}>
                                      <small class="tag note">
                                        <Trans>
                                          Staff note: the person does not see it
                                        </Trans>
                                      </small>
                                    </Show>
                                    <time title={when(m.created_at)}>
                                      {clockTime(m.created_at)}
                                    </time>
                                  </header>
                                  <Show when={m.body}>
                                    <MessageText text={m.body} />
                                  </Show>
                                  <MessageFiles
                                    {...props}
                                    attachments={m.attachments ?? []}
                                  />
                                </div>
                              );
                            }}
                          </Match>
                        </Switch>
                      );
                    }}
                  </For>
                </div>
                <Show
                  when={manage()}
                  fallback={
                    <Muted>
                      <Trans>
                        Your rank may read tickets but not answer them.
                      </Trans>
                    </Muted>
                  }
                >
                  <Composer
                    data-note={internal() ? "" : undefined}
                    onDragOver={picked.zone.onDragOver}
                    onDrop={picked.zone.onDrop}
                    onPaste={picked.zone.onPaste}
                  >
                    <div class="modes" role="tablist">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={!internal()}
                        data-testid="admin-ticket-mode-reply"
                        onClick={() => setInternal(false)}
                      >
                        <Trans>Answer the person</Trans>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={internal()}
                        data-testid="admin-ticket-mode-note"
                        onClick={() => setInternal(true)}
                      >
                        <Trans>Staff note</Trans>
                      </button>
                      <Show when={replies.latest?.length}>
                        <FloatingSelect
                          aria-label={t`Insert a saved reply`}
                          data-testid="admin-ticket-insert-reply"
                          value=""
                          onChange={(e) => {
                            const reply = replies.latest?.find(
                              (r) => r.id === e.currentTarget.value,
                            );
                            if (reply)
                              setDraft(
                                draft().trim()
                                  ? `${draft().trimEnd()}\n\n${reply.body}`
                                  : reply.body,
                              );
                          }}
                        >
                          <MenuItem value="">{t`Saved replies…`}</MenuItem>
                          <For each={replies.latest}>
                            {(r) => <MenuItem value={r.id}>{r.title}</MenuItem>}
                          </For>
                        </FloatingSelect>
                      </Show>
                    </div>
                    <textarea
                      data-testid="admin-ticket-draft"
                      dir="auto"
                      rows={4}
                      maxLength={4000}
                      placeholder={
                        internal()
                          ? t`A note for the team only`
                          : t`Write your answer to ${who(item().user, item().user_id)}`
                      }
                      value={draft()}
                      onInput={(e) => setDraft(e.currentTarget.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                          e.preventDefault();
                          send(item(), false);
                        }
                      }}
                    />
                    <picked.Chosen />
                    <div class="foot">
                      <picked.Button />
                      <small>
                        {num(draft().length)} / {num(4000)} ·{" "}
                        <Trans>Ctrl+Enter sends</Trans>
                      </small>
                      <Buttons>
                        <Show when={!internal() && item().status !== "Closed"}>
                          <ActionButton
                            disabled={!canSend()}
                            onClick={() => send(item(), true)}
                          >
                            <Trans>Answer and close</Trans>
                          </ActionButton>
                        </Show>
                        <ActionButton
                          primary
                          testid={
                            internal()
                              ? "admin-ticket-note"
                              : "admin-ticket-answer"
                          }
                          disabled={!canSend()}
                          onClick={() => send(item(), false)}
                        >
                          {internal() ? (
                            <Trans>Add the note</Trans>
                          ) : (
                            <Trans>Send the answer</Trans>
                          )}
                        </ActionButton>
                      </Buttons>
                    </div>
                  </Composer>
                </Show>
              </Chat>
            </div>
            <div>
              <Box title={t`The person`} testid="admin-ticket-person">
                <Show
                  when={person.latest}
                  fallback={
                    <Facts
                      rows={[
                        [
                          t`Account`,
                          <bdi>{who(item().user, item().user_id)}</bdi>,
                        ],
                      ]}
                    />
                  }
                >
                  {(u) => (
                    <>
                      <PersonHead>
                        <Avatar
                          name={u().display_name ?? u().username}
                          size={44}
                        />
                        <div>
                          <strong>
                            <bdi>{u().display_name ?? u().username}</bdi>
                          </strong>
                          <small>
                            <bdi>
                              {u().username}#{u().discriminator}
                            </bdi>
                          </small>
                        </div>
                      </PersonHead>
                      <Facts
                        rows={[
                          [t`Account made`, <Ago ms={u().created_at} />],
                          [
                            t`Standing`,
                            u().banned ? (
                              <Status tone="bad">{t`Banned`}</Status>
                            ) : u().suspended ? (
                              <Status tone="warn">{t`Suspended`}</Status>
                            ) : (
                              <Status tone="good">{t`In good standing`}</Status>
                            ),
                          ],
                          [t`Servers`, num(u().servers)],
                          [t`Reports about them`, num(u().reports_about)],
                        ]}
                      />
                      <Buttons>
                        <Show when={can(props, "platform.users.read")}>
                          <ActionButton
                            onClick={() => props.go?.(`users/${u().id}`)}
                          >
                            <Trans>Open their page</Trans>
                          </ActionButton>
                        </Show>
                        {/* lost two-step sign-in, a new email, signed-in devices */}
                        <Show
                          when={
                            props.owner || can(props, "platform.users.recover")
                          }
                        >
                          <ActionButton
                            testid="admin-ticket-account-help"
                            onClick={() => props.go?.(`users/${u().id}/help`)}
                          >
                            <Trans>Account help</Trans>
                          </ActionButton>
                        </Show>
                      </Buttons>
                    </>
                  )}
                </Show>
              </Box>
              <Box title={t`The ticket`} testid="admin-ticket-details">
                <Facts
                  rows={[
                    [t`Status`, L.ticketStatus(item().status)],
                    [t`Handled by`, item().assignee ?? t`Nobody yet`],
                    [t`Opened`, when(item().created_at)],
                    [t`Last change`, when(item().updated_at)],
                    [
                      t`Closed`,
                      item().closed_at ? when(item().closed_at) : null,
                    ],
                    [
                      t`About`,
                      item().related ? <CopyId id={item().related!} /> : null,
                    ],
                  ]}
                />
                <Show when={manage()}>
                  <Field>
                    <span>
                      <Trans>Priority</Trans>
                    </span>
                    <FloatingSelect
                      data-testid="admin-ticket-priority"
                      value={item().priority ?? "Normal"}
                      onChange={(e) => {
                        const next = e.currentTarget.value as TicketPriority;
                        e.currentTarget.value = item().priority ?? "Normal";
                        change(item(), "priority", next, priorityName(next));
                      }}
                    >
                      <For each={TICKET_PRIORITIES}>
                        {(p) => (
                          <MenuItem value={p}>{priorityName(p)}</MenuItem>
                        )}
                      </For>
                    </FloatingSelect>
                  </Field>
                  <Field>
                    <span>
                      <Trans>Kind</Trans>
                    </span>
                    <FloatingSelect
                      data-testid="admin-ticket-kind"
                      value={item().category}
                      onChange={(e) => {
                        const next = e.currentTarget.value;
                        e.currentTarget.value = item().category;
                        change(
                          item(),
                          "category",
                          next,
                          L.ticketCategory(next),
                        );
                      }}
                    >
                      <For each={TICKET_CATEGORIES}>
                        {(k) => (
                          <MenuItem value={k}>{L.ticketCategory(k)}</MenuItem>
                        )}
                      </For>
                    </FloatingSelect>
                  </Field>
                </Show>
              </Box>
              <Show when={(theirs.latest?.length ?? 0) > 1}>
                <Box title={t`Their other tickets`}>
                  <OtherTickets>
                    <For
                      each={theirs.latest?.filter((x) => x.id !== item().id)}
                    >
                      {(other) => (
                        <li>
                          <button
                            type="button"
                            onClick={() => props.go?.(`tickets/${other.id}`)}
                          >
                            <bdi>{other.subject}</bdi>
                            <span>
                              <Status tone={toneOf(other.status)}>
                                {L.ticketStatus(other.status)}
                              </Status>
                              <Ago ms={other.updated_at} />
                            </span>
                          </button>
                        </li>
                      )}
                    </For>
                  </OtherTickets>
                </Box>
              </Show>
            </div>
          </Columns>
          <actions.Dialog />
        </Page>
      )}
    </Show>
  );
}

// --------------------------------------------------------- saved replies

function SavedReplies(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const actions = useActions(props);
  const manage = () => can(props, "platform.support.manage");
  const [list, reload] = useLoad(
    props,
    () => true,
    () => staff.savedReplies(),
  );

  const [editing, setEditing] = createSignal<SavedReply | "new">();
  const [title, setTitle] = createSignal("");
  const [body, setBody] = createSignal("");

  function open(reply: SavedReply | "new") {
    setEditing(reply);
    setTitle(reply === "new" ? "" : reply.title);
    setBody(reply === "new" ? "" : reply.body);
  }

  function save() {
    const target = editing();
    if (!target) return;
    const tt = title().trim();
    const bb = body().trim();
    actions.ask({
      title: target === "new" ? t`Add a saved reply` : t`Change a saved reply`,
      summary: tt,
      run: () =>
        target === "new"
          ? staff.addSavedReply(tt, bb)
          : staff.editSavedReply(target.id, tt, bb),
      done: () => {
        setEditing(undefined);
        reload();
      },
    });
  }

  function remove(reply: SavedReply) {
    actions.ask({
      title: t`Remove a saved reply`,
      summary: reply.title,
      run: () => staff.removeSavedReply(reply.id),
      done: reload,
    });
  }

  return (
    <Page
      testid="admin-saved-replies-page"
      back={{ label: t`Tickets`, onClick: () => props.go?.("tickets") }}
      title={<Trans>Saved replies</Trans>}
      subtitle={
        <Trans>
          Answers the team uses often. They are inserted into the answer box,
          where they can be changed before sending.
        </Trans>
      }
      actions={
        <Show when={manage()}>
          <ActionButton testid="admin-reply-new" onClick={() => open("new")}>
            <Trans>New saved reply</Trans>
          </ActionButton>
        </Show>
      }
    >
      <actions.Done />
      <Show when={editing()}>
        <Box
          title={
            editing() === "new" ? t`New saved reply` : t`Change the saved reply`
          }
        >
          <Field>
            <span>
              <Trans>Title (only the team sees it)</Trans>
            </span>
            <input
              data-testid="admin-reply-title"
              maxLength={80}
              value={title()}
              onInput={(e) => setTitle(e.currentTarget.value)}
            />
          </Field>
          <Field>
            <span>
              <Trans>The answer</Trans>
            </span>
            <textarea
              data-testid="admin-reply-body"
              dir="auto"
              rows={6}
              maxLength={4000}
              value={body()}
              onInput={(e) => setBody(e.currentTarget.value)}
            />
          </Field>
          <Buttons>
            <ActionButton onClick={() => setEditing(undefined)}>
              <Trans>Cancel</Trans>
            </ActionButton>
            <ActionButton
              testid="admin-reply-save"
              disabled={!title().trim() || !body().trim() || actions.busy()}
              onClick={save}
            >
              <Trans>Save</Trans>
            </ActionButton>
          </Buttons>
        </Box>
      </Show>
      <Loaded data={list}>
        {(rows) => (
          <Show
            when={rows.length}
            fallback={
              <Muted>
                <Trans>No saved replies yet.</Trans>
              </Muted>
            }
          >
            <For each={rows}>
              {(reply) => (
                <Box
                  title={<bdi>{reply.title}</bdi>}
                  aside={<Ago ms={reply.updated_at} />}
                >
                  <ReplyText dir="auto">{reply.body}</ReplyText>
                  <Show when={manage()}>
                    <Buttons>
                      <ActionButton onClick={() => open(reply)}>
                        <Trans>Change</Trans>
                      </ActionButton>
                      <ActionButton danger onClick={() => remove(reply)}>
                        <Trans>Remove</Trans>
                      </ActionButton>
                    </Buttons>
                  </Show>
                </Box>
              )}
            </For>
          </Show>
        )}
      </Loaded>
      <actions.Dialog />
    </Page>
  );
}

// ------------------------------------------------------------------ looks

const QueueBox = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "14px" },
});

const Head = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    flexWrap: "wrap",
    "& > :first-child": { flex: 1, minWidth: 0 },
  },
});

const SearchInput = styled("form", {
  base: {
    flex: 1,
    minWidth: "240px",
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "0 12px",
    borderRadius: "10px",
    border: "1px solid var(--z-border-subtle)",
    background: "var(--z-bg-raised)",
    color: "var(--z-fg-muted)",
    _focusWithin: { borderColor: "var(--z-focus)" },
    "& input": {
      flex: 1,
      minWidth: 0,
      padding: "9px 0",
      border: "none",
      outline: "none",
      background: "transparent",
      color: "var(--z-fg-primary)",
    },
  },
});

const EmptyQueue = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "10px",
    padding: "56px 16px",
    borderRadius: "14px",
    border: "1px dashed var(--z-border-subtle)",
    color: "var(--z-fg-muted)",
  },
});

const Chat = styled("section", {
  base: {
    display: "flex",
    flexDirection: "column",
    borderRadius: "14px",
    border: "1px solid var(--z-border-subtle)",
    background: "var(--z-card-bg)",
    overflow: "hidden",
    "& .scroll": {
      height: "min(62vh, 720px)",
      minHeight: "320px",
      overflowY: "auto",
      padding: "18px 20px",
      display: "flex",
      flexDirection: "column",
      gap: "10px",
    },
    "& .context": {
      display: "flex",
      gap: "8px",
      alignItems: "flex-start",
      padding: "10px 12px",
      borderRadius: "10px",
      background: "var(--z-bg-raised)",
      fontSize: "13px",
      color: "var(--z-fg-secondary)",
    },
    "& .day": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      margin: "6px 0",
      color: "var(--z-fg-muted)",
      fontSize: "12px",
      fontWeight: 600,
      _before: {
        content: '""',
        flex: 1,
        height: "1px",
        background: "var(--z-border-subtle)",
      },
      _after: {
        content: '""',
        flex: 1,
        height: "1px",
        background: "var(--z-border-subtle)",
      },
    },
    "& .event": {
      alignSelf: "center",
      display: "flex",
      gap: "8px",
      fontSize: "12px",
      color: "var(--z-fg-muted)",
      padding: "4px 10px",
      borderRadius: "999px",
      background: "var(--z-bg-raised)",
    },
    "& .bubble": {
      maxWidth: "min(78%, 640px)",
      padding: "10px 14px",
      borderRadius: "14px",
      background: "var(--z-bg-raised)",
      alignSelf: "flex-start",
      borderStartStartRadius: "4px",
      "& header": {
        display: "flex",
        alignItems: "center",
        gap: "8px",
        flexWrap: "wrap",
        fontSize: "12px",
        color: "var(--z-fg-muted)",
        marginBottom: "4px",
        "& strong": { color: "var(--z-fg-primary)", fontSize: "13px" },
        "& time": { marginInlineStart: "auto" },
      },
      "& .tag": {
        padding: "1px 6px",
        borderRadius: "6px",
        background: "color-mix(in srgb, #3B82F6 18%, transparent)",
        color: "#93C5FD",
        fontWeight: 600,
      },
      "& .tag.note": {
        background:
          "color-mix(in srgb, var(--z-status-warning) 20%, transparent)",
        color: "#FCD34D",
      },
      "& p": {
        margin: 0,
        whiteSpace: "pre-wrap",
        unicodeBidi: "plaintext",
        // a value in another script stays on the page's side
        textAlign: "left",
        "&:dir(rtl)": { textAlign: "right" },
        overflowWrap: "anywhere",
        lineHeight: 1.55,
        color: "var(--z-fg-primary)",
      },
    },
    "& .bubble[data-side=staff]": {
      alignSelf: "flex-end",
      borderStartStartRadius: "14px",
      borderStartEndRadius: "4px",
      background: "color-mix(in srgb, #3B82F6 24%, var(--z-box-solid))",
      border: "1px solid color-mix(in srgb, #3B82F6 35%, transparent)",
    },
    "& .bubble[data-internal]": {
      alignSelf: "stretch",
      maxWidth: "none",
      borderRadius: "10px",
      background:
        "color-mix(in srgb, var(--z-status-warning) 10%, var(--z-box-solid))",
      border:
        "1px dashed color-mix(in srgb, var(--z-status-warning) 60%, transparent)",
    },
    "& > p": {
      padding: "12px 20px",
      borderTop: "1px solid var(--z-border-subtle)",
    },
  },
});

const Composer = styled("div", {
  base: {
    borderTop: "1px solid var(--z-border-subtle)",
    padding: "12px 16px 14px",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    background: "var(--z-card-bg)",
    "&[data-note]": {
      background:
        "color-mix(in srgb, var(--z-status-warning) 7%, var(--z-box-solid))",
    },
    "& .modes": {
      display: "flex",
      alignItems: "center",
      gap: "4px",
      "& > button": {
        padding: "6px 12px",
        borderRadius: "8px",
        border: "none",
        background: "transparent",
        color: "var(--z-fg-muted)",
        fontWeight: 600,
        cursor: "pointer",
        _hover: { color: "var(--z-fg-primary)" },
      },
      "& > button[aria-selected=true]": {
        background: "var(--z-bg-raised)",
        color: "var(--z-fg-primary)",
      },
      "& > div:has(> button[aria-haspopup=menu])": {
        marginInlineStart: "auto",
        width: "auto",
        minWidth: "180px",
      },
    },
    "& textarea": {
      width: "100%",
      resize: "vertical",
      minHeight: "96px",
      padding: "10px 12px",
      borderRadius: "10px",
      border: "1px solid var(--z-border-subtle)",
      background: "var(--z-bg-raised)",
      color: "var(--z-fg-primary)",
      fontSize: "15px",
      lineHeight: 1.5,
      outline: "none",
      _focusVisible: { borderColor: "var(--z-focus)" },
    },
    "& .foot": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      flexWrap: "wrap",
      "& small": { flex: 1, color: "var(--z-fg-muted)" },
      "& .attach": {
        padding: "6px",
        border: "none",
        background: "transparent",
        display: "grid",
        placeItems: "center",
        cursor: "pointer",
        "--z-icon-color": "var(--z-fg-secondary)",
        _hover: { "--z-icon-color": "var(--z-fg-primary)" },
      },
    },
  },
});

const PersonHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    "& div": { display: "flex", flexDirection: "column", minWidth: 0 },
    "& small": { color: "var(--z-fg-muted)" },
  },
});

const OtherTickets = styled("ul", {
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    "& button": {
      width: "100%",
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-start",
      gap: "4px",
      padding: "8px 10px",
      borderRadius: "10px",
      border: "none",
      background: "transparent",
      color: "var(--z-fg-primary)",
      cursor: "pointer",
      textAlign: "start",
      _hover: { background: "var(--z-hover)" },
      "& span": {
        display: "flex",
        gap: "8px",
        alignItems: "center",
        fontSize: "12px",
        color: "var(--z-fg-muted)",
      },
    },
  },
});

const ReplyText = styled("p", {
  base: {
    whiteSpace: "pre-wrap",
    unicodeBidi: "plaintext",
    // a value in another script stays on the page's side
    textAlign: "left",
    "&:dir(rtl)": { textAlign: "right" },
    overflowWrap: "anywhere",
    color: "var(--z-fg-secondary)",
  },
});
