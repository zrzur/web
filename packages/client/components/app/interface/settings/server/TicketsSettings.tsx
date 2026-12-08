import { For, Show, createMemo, createSignal, onMount } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Channel, Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { TranslatedError, useError } from "@revolt/i18n/errors";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import {
  Button,
  Column,
  FloatingSelect,
  LineTabs,
  MenuItem,
  SettingsNote,
  SettingsRow,
  SettingsSection,
  TextField,
  Toggle,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { usePageSaveRegistration } from "./pageSave";
import { useSaved } from "./savedNotice";
import {
  type RawTickets,
  type TicketForm,
  loadTickets,
  saveTickets,
} from "./tickets/api";
import { type ComponentBlock, clean } from "./tickets/design";
import { FormBuilder, cleanForm, formProblems } from "./tickets/FormBuilder";
import { KindExtras } from "./tickets/KindExtras";
import {
  PerkNote,
  TicketCounter,
  ticketLimit,
  useServerPerks,
} from "./tickets/perks";
import { keepTickets } from "./tickets/store";
import { TicketPanels } from "./tickets/TicketPanels";
import { TicketRooms } from "./tickets/TicketRooms";
import { TicketRules } from "./tickets/TicketRules";
import { WelcomeEditor } from "./tickets/WelcomeEditor";

type DraftType = {
  id: string;
  name: string;
  staff_roles: string[];
  emoji: string;
  description: string;
  /** Its own first message; none: the server's */
  welcome?: ComponentBlock[];
  /** Its own category; empty: the server's */
  category: string;
  /** Filled in when a member opens one; none: the server's form */
  form?: TicketForm;
};

type Draft = {
  category: string;
  staff_roles: string[];
  message: string;
  label: string;
  types: DraftType[];
  /** The designed first message of every ticket; none: the plain one */
  welcome?: ComponentBlock[];
  name_format: string;
  max_open: number;
  per_hour: number;
  open_roles: string[];
  closed_category: string;
  log_channel: string;
  staff_close_only: boolean;
  no_rating: boolean;
  /** The form for kinds without their own; none: no form */
  form?: TicketForm;
  /** Designed messages: a closed ticket, a reminder, the filled-in form */
  closed?: ComponentBlock[];
  reminder?: ComponentBlock[];
  answers?: ComponentBlock[];
  /** Designed messages: reopened, taken, deleted (in the log room) */
  reopened?: ComponentBlock[];
  claimed?: ComponentBlock[];
  deleted?: ComponentBlock[];
  /** The ticket bot; empty: none */
  bot: string;
};

/**
 * What is saved, from the API's own answer when there is one: the app's
 * server model does not keep the kinds' emoji and words or the designs yet
 */
const draftOf = (server: Server, raw?: RawTickets): Draft => {
  const from = raw ?? (server.tickets as RawTickets | undefined);
  return {
    category: from?.category ?? "",
    staff_roles: [...(from?.staff_roles ?? [])],
    message: from?.message ?? "",
    label: from?.label ?? "",
    types: (from?.types ?? []).map((type) => ({
      id: type.id,
      name: type.name,
      staff_roles: [...(type.staff_roles ?? [])],
      emoji: type.emoji ?? "",
      description: type.description ?? "",
      ...(type.welcome?.length ? { welcome: type.welcome } : {}),
      category: type.category ?? "",
      ...(type.form ? { form: type.form } : {}),
    })),
    ...(from?.welcome?.length ? { welcome: from.welcome } : {}),
    name_format: from?.name_format ?? "",
    max_open: from?.max_open || 1,
    per_hour: from?.per_hour || 3,
    open_roles: [...(from?.open_roles ?? [])],
    closed_category: from?.closed_category ?? "",
    log_channel: from?.log_channel ?? "",
    staff_close_only: from?.staff_close_only ?? false,
    no_rating: from?.no_rating ?? false,
    ...(from?.form ? { form: from.form } : {}),
    ...(from?.closed?.length ? { closed: from.closed } : {}),
    ...(from?.reminder?.length ? { reminder: from.reminder } : {}),
    ...(from?.answers?.length ? { answers: from.answers } : {}),
    ...(from?.reopened?.length ? { reopened: from.reopened } : {}),
    ...(from?.claimed?.length ? { claimed: from.claimed } : {}),
    ...(from?.deleted?.length ? { deleted: from.deleted } : {}),
    bot: from?.bot ?? "",
  };
};

const MAX_TYPES = 25;
const newId = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/**
 * Tickets: members open a private channel with the server's staff. The
 * switch saves at once; where tickets go, who answers, the kinds of ticket
 * and the first message are saved together. Under them, the tickets the
 * viewer can see. The server checks all of it (tickets.rs).
 */
export function TicketsSettings(props: { server: Server }) {
  const { t } = useLingui();
  const saved = useSaved();
  const errorText = useError();
  const client = useClient();
  const [pending, setPending] = createSignal(false);
  const [error, setError] = createSignal<unknown>();
  const [raw, setRaw] = createSignal<RawTickets>();
  // eslint-disable-next-line solid/reactivity
  const [draft, setDraft] = createSignal(draftOf(props.server));
  const [tab, setTab] = createSignal<
    "settings" | "panels" | "welcome" | "form" | "rules"
  >("settings");

  const canManage = () => props.server.havePermission("ManageServer");
  // what the server's level includes (proposal 0007); nothing locked until read
  const perks = useServerPerks(() => props.server);
  const typeLimit = () => ticketLimit(perks(), "ticket_types", MAX_TYPES);
  const formsInUse = () =>
    !!stored().form || stored().types.some((type) => !!type.form);
  const designsInUse = () => {
    const now = stored();
    return [
      now.reminder,
      now.answers,
      now.reopened,
      now.claimed,
      now.deleted,
    ].some((blocks) => !!blocks?.length);
  };
  // the API's own answer first: it is fresher than the server model
  const on = () => (raw()?.enabled ?? props.server.tickets?.enabled) === true;
  const stored = () => draftOf(props.server, raw());

  /** The saved settings as the API has them, the draft following along
   * where nothing was changed yet */
  async function reload() {
    const wasClean = !dirty();
    const next = await loadTickets(client(), props.server.id);
    setRaw(next ?? {});
    keepTickets(props.server.id, next);
    if (wasClean) setDraft(stored());
  }
  onMount(() => {
    if (canManage()) void reload().catch(setError);
  });
  const dirty = () => JSON.stringify(draft()) !== JSON.stringify(stored());
  const typeIds = createMemo(() => draft().types.map((type) => type.id), [], {
    equals: (a, b) => a.length === b.length && a.every((id, i) => id === b[i]),
  });
  const formIssues = (form?: TicketForm) =>
    form
      ? formProblems(form, {
          title: "x",
          label: "x",
          options: "x",
          none: "x",
          range: "x",
        }).length
      : 0;
  const typesReady = () =>
    draft().types.every((type) => type.name.trim() && !formIssues(type.form)) &&
    !formIssues(draft().form);
  /** A channel of this server the forms can be tried over */
  const tryChannel = () =>
    props.server.channels.find((c) => c.type === "TextChannel")?.id;

  // Changes join the page's one save bar ("Unsaved changes · Save
  // changes"), as every other part of Overview does; the bar stays in
  // sight wherever on the page the change was made. Only outside a page
  // with that bar does this part show its own Save.
  const inPageBar = usePageSaveRegistration({
    dirty: () => canManage() && dirty(),
    saving: pending,
    // plain words on the bar; the details stay under the section
    error: () => (error() ? errorText(error()) : undefined),
    canSave: typesReady,
    reset: () => setDraft(stored()),
    save: () => send(on(), draft()),
  });

  async function send(enabled: boolean, values: Draft, rooms = raw()?.rooms) {
    if (!canManage() || pending()) return;
    setPending(true);
    setError(undefined);
    try {
      await saveTickets(client(), props.server.id, {
        enabled,
        // rooms are made and let go of on their own; the rest is the draft
        ...(rooms?.length ? { rooms } : {}),
        ...(values.name_format.trim()
          ? { name_format: values.name_format.trim() }
          : {}),
        max_open: values.max_open,
        per_hour: values.per_hour,
        open_roles: values.open_roles,
        ...(values.closed_category
          ? { closed_category: values.closed_category }
          : {}),
        ...(values.log_channel ? { log_channel: values.log_channel } : {}),
        staff_close_only: values.staff_close_only,
        no_rating: values.no_rating,
        category: values.category || undefined,
        staff_roles: values.staff_roles,
        message: values.message.trim() || undefined,
        label: values.label.trim() || undefined,
        types: values.types.map((type) => ({
          id: type.id,
          name: type.name.trim(),
          staff_roles: type.staff_roles,
          ...(type.emoji.trim() ? { emoji: type.emoji.trim() } : {}),
          ...(type.description.trim()
            ? { description: type.description.trim() }
            : {}),
          ...(type.welcome?.length ? { welcome: clean(type.welcome) } : {}),
          ...(type.category ? { category: type.category } : {}),
          ...(type.form ? { form: cleanForm(type.form) } : {}),
        })),
        ...(values.welcome?.length ? { welcome: clean(values.welcome) } : {}),
        ...(values.form ? { form: cleanForm(values.form) } : {}),
        ...(values.closed?.length ? { closed: clean(values.closed) } : {}),
        ...(values.reminder?.length
          ? { reminder: clean(values.reminder) }
          : {}),
        ...(values.answers?.length ? { answers: clean(values.answers) } : {}),
        ...(values.reopened?.length
          ? { reopened: clean(values.reopened) }
          : {}),
        ...(values.claimed?.length ? { claimed: clean(values.claimed) } : {}),
        ...(values.deleted?.length ? { deleted: clean(values.deleted) } : {}),
        ...(values.bot ? { bot: values.bot } : {}),
      });
      // a save of the stored settings (rooms) leaves the draft as it is
      const keepDraft = values !== draft() && dirty();
      const next = await loadTickets(client(), props.server.id);
      setRaw(next);
      keepTickets(props.server.id, next);
      if (!keepDraft) setDraft(stored());
      saved();
    } catch (err) {
      setError(err);
    } finally {
      setPending(false);
    }
  }

  const toggled = (list: string[], id: string) =>
    list.includes(id)
      ? list.filter((role) => role !== id)
      : list.length < 10
        ? [...list, id]
        : list;

  const setType = (id: string, change: Partial<DraftType>) =>
    setDraft((now) => ({
      ...now,
      types: now.types.map((type) =>
        type.id === id ? { ...type, ...change } : type,
      ),
    }));

  const roleChips = (chosen: () => string[], toggle: (id: string) => void) => (
    <Chips>
      <For each={props.server.orderedRoles}>
        {(role) => (
          <Chip
            type="button"
            disabled={!canManage()}
            aria-pressed={chosen().includes(role.id)}
            onClick={() => toggle(role.id)}
          >
            <RoleDot style={{ background: role.colour ?? undefined }} />
            {role.name}
          </Chip>
        )}
      </For>
    </Chips>
  );

  return (
    <Column gap="lg">
      <Show when={!on()}>
        <Notice>
          <Icon name="info" size={16} />
          <Trans>
            Tickets are switched off: members can't open any. Switch them on in
            Features.
          </Trans>
        </Notice>
      </Show>
      <Show when={tab() === "settings" || !canManage()}>
        <SettingsSection>
          <SettingsRow
            icon={<Icon name="folder" size={20} />}
            title={t`Category for new tickets`}
            description={t`Where a new ticket appears in the channel list.`}
            control={(ids) => (
              <SelectWidth>
                <FloatingSelect
                  aria-labelledby={ids.labelId}
                  value={draft().category || "none"}
                  disabled={!canManage()}
                  onChange={(e) => {
                    const value = e.currentTarget.value;
                    setDraft((now) => ({
                      ...now,
                      category: value === "none" ? "" : value,
                    }));
                  }}
                >
                  <MenuItem value="none">
                    <Trans>No category</Trans>
                  </MenuItem>
                  <For each={props.server.categories ?? []}>
                    {(category) => (
                      <MenuItem value={category.id}>{category.title}</MenuItem>
                    )}
                  </For>
                </FloatingSelect>
              </SelectWidth>
            )}
          />
        </SettingsSection>
      </Show>

      <Show when={canManage()}>
        <LineTabs
          aria-label={t`Tickets`}
          ruled
          value={tab()}
          onChange={setTab}
          options={[
            { value: "settings", label: t`Settings` },
            { value: "panels", label: t`Rooms and panels` },
            { value: "form", label: t`Form` },
            { value: "welcome", label: t`Messages` },
            { value: "rules", label: t`Rules` },
          ]}
        />
      </Show>

      <Show when={canManage() && tab() === "rules"}>
        <TicketRules
          server={props.server}
          draft={draft()}
          setDraft={(change) => setDraft(change)}
        />
      </Show>

      <Show when={canManage() && tab() === "panels"}>
        <TicketRooms
          server={props.server}
          rooms={raw()?.rooms ?? []}
          reload={reload}
          setRooms={async (rooms) => {
            // the saved settings with these rooms: changes not saved yet
            // stay in the draft
            await send(on(), stored(), rooms);
            await reload();
          }}
        />
        <TicketPanels
          rooms={raw()?.rooms ?? []}
          server={props.server}
          panels={raw()?.panels ?? []}
          kinds={stored().types.map((type) => ({
            id: type.id,
            name: type.name,
            emoji: type.emoji || undefined,
            description: type.description || undefined,
          }))}
          kindsUnsaved={
            JSON.stringify(draft().types) !== JSON.stringify(stored().types)
          }
          bot={!!stored().bot}
          reload={reload}
        />
      </Show>

      <Show when={canManage() && tab() === "form"}>
        <PerkNote
          server={props.server}
          perks={perks()}
          perk="ticket_forms"
          inUse={formsInUse()}
        />
        <SettingsSection
          title={<Trans>Form when opening a ticket</Trans>}
          description={
            <Trans>
              What a member fills in before their ticket opens: short or long
              answers, menus, choices, checkboxes, members, roles or channels.
              The server posts it as a card in the ticket. A kind can have its
              own form (Settings, under the kind).
            </Trans>
          }
        >
          <SettingsRow
            icon={<Icon name="note-pencil" size={20} />}
            title={t`Ask with a form`}
            description={t`Off: the ticket opens at once.`}
            control={(ids) => (
              <Toggle
                checked={!!draft().form}
                aria-labelledby={ids.labelId}
                data-testid="form-switch"
                onChange={() =>
                  setDraft((now) => ({
                    ...now,
                    form: now.form
                      ? undefined
                      : {
                          custom_id: "zt:form",
                          title: t`Tell us more`,
                          components: [
                            {
                              type: "Field",
                              label: t`What do you need?`,
                              component: {
                                type: "TextInput",
                                custom_id: "need",
                                style: "Paragraph",
                                label: "",
                                required: true,
                                max_length: 1000,
                              },
                            } as ComponentBlock,
                          ],
                        },
                  }))
                }
              />
            )}
          />
          <Show when={draft().form}>
            {(form) => (
              <Inside>
                <FormBuilder
                  value={form()}
                  draggable
                  onChange={(next) =>
                    setDraft((now) => ({ ...now, form: next }))
                  }
                  channelId={tryChannel()}
                />
              </Inside>
            )}
          </Show>
        </SettingsSection>
      </Show>

      <Show when={canManage() && tab() === "welcome"}>
        <PerkNote
          server={props.server}
          perks={perks()}
          perk="ticket_custom_messages"
          inUse={designsInUse()}
        />
        <WelcomeEditor
          server={props.server}
          draft={draft()}
          setDraft={(change) => setDraft(change)}
          bot={!!draft().bot}
        />
      </Show>

      <Show when={tab() === "settings" || !canManage()}>
        <SettingsSection
          title={<Trans>Who answers</Trans>}
          description={<Trans>The roles that see and answer tickets.</Trans>}
        >
          <Inside>
            <Field>
              <Show
                when={props.server.orderedRoles.length}
                fallback={
                  <SettingsNote>
                    <Trans>
                      This server has no roles yet. Until it does, only people
                      who can see every channel answer tickets.
                    </Trans>
                  </SettingsNote>
                }
              >
                {roleChips(
                  () => draft().staff_roles,
                  (id) =>
                    setDraft((now) => ({
                      ...now,
                      staff_roles: toggled(now.staff_roles, id),
                    })),
                )}
              </Show>
            </Field>
          </Inside>
        </SettingsSection>

        <SettingsSection
          title={<Trans>Kinds of ticket</Trans>}
          description={
            <Trans>
              With kinds, a member chooses one when opening a ticket, and each
              kind can go to roles of its own. Without any, there is one kind of
              ticket.
            </Trans>
          }
        >
          <Inside>
            <Field>
              {/* by id: a row keyed by its object is rebuilt on every letter,
                  and the field being typed in loses the cursor */}
              <For each={typeIds()}>
                {(typeId, index) => {
                  const found = () =>
                    draft().types.find((one) => one.id === typeId);
                  const type = {
                    id: typeId,
                    get name() {
                      return found()?.name ?? "";
                    },
                    get emoji() {
                      return found()?.emoji ?? "";
                    },
                    get description() {
                      return found()?.description ?? "";
                    },
                  };
                  return (
                    <TypeCard data-testid={`tickets-type-${index()}`}>
                      <TypeHead>
                        <EmojiBox>
                          <TextField
                            label={t`Emoji`}
                            maxlength={32}
                            disabled={!canManage()}
                            value={type.emoji}
                            placeholder="🎫"
                            onInput={(e) =>
                              setType(type.id, { emoji: e.currentTarget.value })
                            }
                          />
                        </EmojiBox>
                        <TextField
                          label={t`Name`}
                          maxlength={32}
                          disabled={!canManage()}
                          value={type.name}
                          placeholder={t`Support`}
                          onInput={(e) =>
                            setType(type.id, { name: e.currentTarget.value })
                          }
                        />
                        <RemoveType
                          type="button"
                          disabled={!canManage()}
                          aria-label={t`Remove this kind`}
                          title={t`Remove this kind`}
                          onClick={() =>
                            setDraft((now) => ({
                              ...now,
                              types: now.types.filter(
                                (one) => one.id !== type.id,
                              ),
                            }))
                          }
                        >
                          <Icon name="trash" size={18} />
                        </RemoveType>
                      </TypeHead>
                      <TextField
                        label={t`Line under it in a menu (optional)`}
                        maxlength={100}
                        disabled={!canManage()}
                        value={type.description}
                        placeholder={t`Questions, problems with your account…`}
                        onInput={(e) =>
                          setType(type.id, {
                            description: e.currentTarget.value,
                          })
                        }
                      />
                      <Show when={props.server.orderedRoles.length}>
                        <FieldLabel>
                          <Trans>Answered by (none: the roles above)</Trans>
                        </FieldLabel>
                        {roleChips(
                          () =>
                            draft().types.find((one) => one.id === type.id)
                              ?.staff_roles ?? [],
                          (id) =>
                            setType(type.id, {
                              staff_roles: toggled(
                                draft().types.find((one) => one.id === type.id)
                                  ?.staff_roles ?? [],
                                id,
                              ),
                            }),
                        )}
                      </Show>
                      <KindExtras
                        server={props.server}
                        disabled={!canManage()}
                        category={found()?.category ?? ""}
                        name={type.name}
                        form={found()?.form}
                        channelId={tryChannel()}
                        onCategory={(category) =>
                          setType(type.id, { category })
                        }
                        onForm={(form) => setType(type.id, { form })}
                      />
                    </TypeCard>
                  );
                }}
              </For>
              <AddRow>
                <TicketCounter
                  server={props.server}
                  used={draft().types.length}
                  max={typeLimit().max}
                  raised={typeLimit().raised}
                  testId="tickets-types-count"
                />
              </AddRow>
              <Show when={draft().types.length < typeLimit().max}>
                <AddRow>
                  <Button
                    size="sm"
                    variant="tonal"
                    isDisabled={!canManage()}
                    data-testid="tickets-add-type"
                    onPress={() =>
                      setDraft((now) => ({
                        ...now,
                        types: [
                          ...now.types,
                          {
                            id: newId(),
                            name: "",
                            staff_roles: [],
                            emoji: "",
                            description: "",
                            category: "",
                          },
                        ],
                      }))
                    }
                  >
                    <Trans>Add a kind</Trans>
                  </Button>
                </AddRow>
              </Show>
            </Field>
          </Inside>
        </SettingsSection>

        <SettingsSection
          title={<Trans>Name of the entry</Trans>}
          description={
            <Trans>
              What members see in the server's menu. Empty: "Open a ticket".
            </Trans>
          }
        >
          <Inside>
            <TextField
              aria-label={t`Name of the entry`}
              maxlength={32}
              disabled={!canManage()}
              value={draft().label}
              placeholder={t`Open a ticket`}
              data-testid="tickets-label"
              onInput={(e) => {
                const value = e.currentTarget.value;
                setDraft((now) => ({ ...now, label: value }));
              }}
            />
          </Inside>
        </SettingsSection>

        <SettingsSection title={<Trans>First message in a ticket</Trans>}>
          <Inside>
            <TextField
              aria-label={t`First message in a ticket`}
              autosize
              min-rows={2}
              maxlength={500}
              counter
              disabled={!canManage()}
              value={draft().message}
              placeholder={t`Tell us what you need and we will answer here.`}
              onInput={(e) => {
                const value = e.currentTarget.value;
                setDraft((now) => ({ ...now, message: value }));
              }}
            />

            <Show when={!inPageBar && dirty()}>
              <Actions>
                <Button
                  variant="text"
                  isDisabled={pending()}
                  onPress={() => setDraft(stored())}
                >
                  <Trans>Reset</Trans>
                </Button>
                <Button
                  isDisabled={pending() || !typesReady()}
                  data-testid="tickets-save"
                  onPress={() => void send(on(), draft())}
                >
                  <Trans>Save</Trans>
                </Button>
              </Actions>
            </Show>
          </Inside>
        </SettingsSection>
      </Show>

      <SettingsNote>
        <Trans>
          A ticket is a private channel: only the member who opened it, the
          roles you pick and the people who see every channel can read it.
        </Trans>
      </SettingsNote>
      <Show when={error()}>
        <div role="alert">
          <TranslatedError error={error()} />
        </div>
      </Show>

      <TicketBoard server={props.server} />
    </Column>
  );
}

/**
 * The tickets of a server that the viewer can see: how many are open, how
 * many are taken, and each ticket with its state.
 */
function TicketBoard(props: { server: Server }) {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();
  const { pop } = useModals();

  const tickets = createMemo(() =>
    props.server.channels
      .filter((channel) => channel.ticket)
      .sort((a, b) => b.ticket!.number - a.ticket!.number),
  );
  const open = () => tickets().filter((channel) => !channel.ticket!.closed);
  const taken = () => open().filter((channel) => channel.ticket!.claimedById);
  const nameOf = (id: string | undefined) =>
    id
      ? (client().serverMembers.getByKey({ server: props.server.id, user: id })
          ?.displayName ??
        client().users.get(id)?.displayName ??
        "")
      : "";

  const go = (channel: Channel) => {
    pop();
    navigate(`/server/${props.server.id}/channel/${channel.id}`);
  };

  return (
    <Show when={tickets().length}>
      <SettingsSection
        title={<Trans>Tickets you can see</Trans>}
        description={
          <Trans>Open, taken and closed tickets, newest first.</Trans>
        }
      >
        <Inside data-testid="ticket-board">
          <Counts>
            <Count>
              <strong data-testid="board-open">{open().length}</strong>
              <Trans>Open</Trans>
            </Count>
            <Count>
              <strong data-testid="board-taken">{taken().length}</strong>
              <Trans>Taken</Trans>
            </Count>
            <Count>
              <strong>{tickets().length - open().length}</strong>
              <Trans>Closed</Trans>
            </Count>
          </Counts>
        </Inside>
        <For each={tickets().slice(0, 50)}>
          {(channel) => (
            <SettingsRow
              navigational
              icon={<Icon name="ticket" size={20} />}
              title={channel.name}
              onClick={() => go(channel)}
              description={
                <>
                  {[
                    channel.ticket!.kind,
                    nameOf(channel.ticket!.openerId),
                    channel.ticket!.closed
                      ? t`Closed`
                      : channel.ticket!.claimedById
                        ? t`Taken by ${nameOf(channel.ticket!.claimedById)}`
                        : t`Waiting`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </>
              }
            />
          )}
        </For>
      </SettingsSection>
    </Show>
  );
}

/** The padded inside of a settings card, for what is not a row */
const Inside = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "16px",
    padding: "16px",
    _phone: { padding: "12px" },
  },
});

const Field = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "8px", minWidth: 0 },
});

const FieldLabel = styled("span", {
  base: {
    fontSize: "12px",
    fontWeight: 700,
    color: "var(--z-fg-secondary)",
  },
});

const SelectWidth = styled("div", {
  base: { width: "min(260px, 100%)" },
});

const Chips = styled("div", {
  base: { display: "flex", flexWrap: "wrap", gap: "8px" },
});

const Chip = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    minHeight: "34px",
    paddingInline: "12px",
    borderRadius: "999px",
    border: "1px solid var(--z-border-subtle)",
    background: "none",
    color: "var(--z-fg-secondary)",
    fontFamily: "inherit",
    fontSize: "14px",
    cursor: "pointer",
    _hover: { background: "var(--z-nav-hover)" },
    _disabled: { cursor: "default", opacity: 0.6 },
    "&[aria-pressed=true]": {
      borderColor: "var(--z-accent)",
      background: "color-mix(in srgb, var(--z-accent) 16%, transparent)",
      color: "var(--z-fg-primary)",
    },
    _phone: { minHeight: "44px" },
  },
});

const RoleDot = styled("span", {
  base: {
    width: "10px",
    height: "10px",
    borderRadius: "50%",
    background: "var(--z-fg-muted)",
  },
});

const TypeCard = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "12px",
    borderRadius: "8px",
    border: "1px solid var(--z-border-subtle)",
  },
});

const TypeHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-end",
    gap: "8px",
    "& > :nth-child(2)": { flex: 1, minWidth: 0 },
  },
});

const EmojiBox = styled("div", { base: { width: "80px", flexShrink: 0 } });

const RemoveType = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    // the settings' one quiet icon button: colour only, red to remove
    width: "32px",
    height: "32px",
    border: "none",
    borderRadius: "6px",
    background: "none",
    color: "var(--z-fg-muted)",
    cursor: "pointer",
    "--z-icon-color": "currentColor",
    _hover: { color: "var(--z-danger)" },
    _focusVisible: { outline: "2px solid var(--z-focus)" },
    _phone: { width: "44px", height: "44px" },
  },
});

const AddRow = styled("div", { base: { display: "flex" } });

const Actions = styled("div", {
  base: { display: "flex", justifyContent: "flex-end", gap: "8px" },
});

const Counts = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
    gap: "8px",
    _phone: { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
  },
});

const Count = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    padding: "12px",
    borderRadius: "8px",
    background: "var(--z-bg-raised)",
    fontSize: "12px",
    color: "var(--z-fg-secondary)",
    "& strong": {
      fontSize: "20px",
      fontWeight: 700,
      color: "var(--z-fg-primary)",
      fontVariantNumeric: "tabular-nums",
    },
  },
});

const Notice = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    padding: "10px 12px",
    borderRadius: "8px",
    background: "color-mix(in srgb, var(--z-accent) 12%, transparent)",
    fontSize: "13px",
    color: "var(--z-fg-primary)",
  },
});
