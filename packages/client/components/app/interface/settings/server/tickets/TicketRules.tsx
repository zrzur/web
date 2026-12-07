import { For, Show, createResource } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import {
  FloatingSelect,
  MenuItem,
  SettingsRow,
  SettingsSection,
  TextField,
  Toggle,
} from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { perkLocked } from "../../../../../../src/interface/tournaments/serverSettings";
import { fetchAllMembers } from "../members/fetchMemberPage";
import { PerkNote, useServerPerks } from "./perks";

type RulesDraft = {
  name_format: string;
  max_open: number;
  per_hour: number;
  open_roles: string[];
  closed_category: string;
  log_channel: string;
  staff_close_only: boolean;
  no_rating: boolean;
  /** The bot connected to tickets; empty: none */
  bot: string;
};

/** A ticket channel's name as the server makes it (tickets.rs format_name) */
export function sampleName(format: string, kind: string, user: string) {
  if (!format.trim()) return "ticket-0042";
  const name = format
    .replaceAll("{number}", "0042")
    .replaceAll("{user}", user)
    .replaceAll("{kind}", kind)
    .split(/\s+/)
    .filter(Boolean)
    .join("-")
    .toLowerCase()
    .slice(0, 32);
  return name.replace(/-/g, "") ? name : "ticket-0042";
}

const NAME_PARTS = ["{number}", "{user}", "{kind}"];

/**
 * Every rule of the server's tickets: what a ticket's channel is called,
 * how many a member keeps open and opens an hour, who may open one, what
 * closing does and where the server notes it all. Saved with the page's
 * save bar.
 */
export function TicketRules<D extends RulesDraft>(props: {
  server: Server;
  draft: D;
  setDraft: (change: (now: D) => D) => void;
}) {
  const { t } = useLingui();
  const canManage = () => props.server.havePermission("ManageServer");
  // what the server's level includes (proposal 0007)
  const perks = useServerPerks(() => props.server);
  const set = (change: Partial<RulesDraft>) =>
    props.setDraft((now) => ({ ...now, ...change }));

  let nameField: HTMLInputElement | undefined;
  const insert = (part: string) => {
    const now = props.draft.name_format;
    const at = nameField?.selectionStart ?? now.length;
    const next = (now.slice(0, at) + part + now.slice(at)).slice(0, 32);
    set({ name_format: next });
    queueMicrotask(() => {
      nameField?.focus();
      nameField?.setSelectionRange(at + part.length, at + part.length);
    });
  };

  // the server's bots, for the ticket bot
  const client = useClient();
  const [bots] = createResource(
    () => props.server.id,
    async () =>
      (await fetchAllMembers(client(), props.server))
        .filter((member) => member.user?.bot)
        .map((member) => ({
          id: member.id.user,
          name:
            member.displayName ?? member.user?.displayName ?? member.id.user,
        })),
  );

  const textChannels = () =>
    props.server.channels.filter((c) => c.type === "TextChannel" && !c.ticket);

  const number = (
    value: number,
    max: number,
    label: string,
    onChange: (value: number) => void,
  ) => (
    <SelectWidth>
      <FloatingSelect
        aria-label={label}
        value={String(value)}
        disabled={!canManage()}
        onChange={(e) => onChange(Number(e.currentTarget.value))}
      >
        <For each={Array.from({ length: max }, (_, i) => i + 1)}>
          {(n) => <MenuItem value={String(n)}>{n}</MenuItem>}
        </For>
      </FloatingSelect>
    </SelectWidth>
  );

  const toggled = (list: string[], id: string) =>
    list.includes(id)
      ? list.filter((role) => role !== id)
      : list.length < 10
        ? [...list, id]
        : list;

  return (
    <>
      <SettingsSection
        title={<Trans>Ticket channels</Trans>}
        description={
          <Trans>
            The name a new ticket's channel gets. Closed tickets are called
            closed-0042.
          </Trans>
        }
      >
        <Inside>
          <TextField
            ref={nameField}
            label={t`Name of a new ticket`}
            maxlength={32}
            disabled={!canManage()}
            value={props.draft.name_format}
            placeholder="ticket-{number}"
            data-testid="tickets-name-format"
            onInput={(e) => set({ name_format: e.currentTarget.value })}
          />
          <Parts>
            <span>
              <Trans>Fill in:</Trans>
            </span>
            <For each={NAME_PARTS}>
              {(part) => (
                <Part
                  type="button"
                  disabled={!canManage()}
                  onClick={() => insert(part)}
                >
                  {part}
                </Part>
              )}
            </For>
          </Parts>
          <Sample>
            <Icon name="hash" size={16} />
            <span data-testid="tickets-name-sample">
              {sampleName(props.draft.name_format, t`support`, "sara")}
            </span>
          </Sample>
        </Inside>
      </SettingsSection>

      <SettingsSection title={<Trans>Limits</Trans>}>
        <SettingsRow
          icon={<Icon name="ticket" size={20} />}
          title={t`Open tickets per member`}
          description={t`With one, opening again takes them to the ticket they have.`}
          control={() =>
            number(props.draft.max_open, 5, t`Open tickets per member`, (n) =>
              set({ max_open: n }),
            )
          }
        />
        <SettingsRow
          icon={<Icon name="clock" size={20} />}
          title={t`New tickets per member in an hour`}
          description={t`Keeps one member from filling the channel list.`}
          control={() =>
            number(
              props.draft.per_hour,
              10,
              t`New tickets per member in an hour`,
              (n) => set({ per_hour: n }),
            )
          }
        />
      </SettingsSection>

      <SettingsSection
        title={<Trans>Who can open a ticket</Trans>}
        description={
          <Trans>
            No role chosen: every member. With roles: only members who have one
            of them.
          </Trans>
        }
      >
        <Inside>
          <Show
            when={props.server.orderedRoles.length}
            fallback={
              <Muted>
                <Trans>This server has no roles yet: every member can.</Trans>
              </Muted>
            }
          >
            <Chips>
              <For each={props.server.orderedRoles}>
                {(role) => (
                  <Chip
                    type="button"
                    disabled={!canManage()}
                    aria-pressed={props.draft.open_roles.includes(role.id)}
                    onClick={() =>
                      set({
                        open_roles: toggled(props.draft.open_roles, role.id),
                      })
                    }
                  >
                    <RoleDot style={{ background: role.colour ?? undefined }} />
                    {role.name}
                  </Chip>
                )}
              </For>
            </Chips>
          </Show>
        </Inside>
      </SettingsSection>

      <SettingsSection title={<Trans>Closing</Trans>}>
        <PerkNote
          server={props.server}
          perks={perks()}
          perk="ticket_archive"
          inUse={!!props.draft.closed_category}
        />
        <SettingsRow
          icon={<Icon name="archive" size={20} />}
          title={t`Closed tickets go to`}
          description={t`Keeps open tickets apart from finished ones.`}
          control={(ids) => (
            <SelectWidth>
              <FloatingSelect
                aria-labelledby={ids.labelId}
                value={props.draft.closed_category || "stay"}
                disabled={
                  !canManage() ||
                  (perkLocked(perks(), "ticket_archive") &&
                    !props.draft.closed_category)
                }
                onChange={(e) => {
                  const value = e.currentTarget.value;
                  set({ closed_category: value === "stay" ? "" : value });
                }}
              >
                <MenuItem value="stay">
                  <Trans>They stay where they are</Trans>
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
        <SettingsRow
          icon={<Icon name="shield-check" size={20} />}
          title={t`Only the team closes tickets`}
          description={t`The member who opened it can't close it.`}
          disabled={!canManage()}
          onClick={() =>
            set({ staff_close_only: !props.draft.staff_close_only })
          }
          control={(ids) => (
            <Toggle
              checked={props.draft.staff_close_only}
              disabled={!canManage()}
              onChange={() =>
                set({ staff_close_only: !props.draft.staff_close_only })
              }
              aria-labelledby={ids.labelId}
            />
          )}
        />
        <SettingsRow
          icon={<Icon name="star" size={20} />}
          title={t`Ask how the help was`}
          description={t`A member closing their ticket gives 1 to 5 stars.`}
          disabled={!canManage()}
          onClick={() => set({ no_rating: !props.draft.no_rating })}
          control={(ids) => (
            <Toggle
              checked={!props.draft.no_rating}
              disabled={!canManage()}
              onChange={() => set({ no_rating: !props.draft.no_rating })}
              aria-labelledby={ids.labelId}
            />
          )}
        />
      </SettingsSection>

      <SettingsSection
        title={<Trans>Ticket log</Trans>}
        description={
          <Trans>
            The server writes a line there when a ticket is opened, taken,
            closed or opened again, with who did it.
          </Trans>
        }
      >
        <SettingsRow
          icon={<Icon name="clock-counter-clockwise" size={20} />}
          title={t`Log channel`}
          control={(ids) => (
            <SelectWidth>
              <FloatingSelect
                aria-labelledby={ids.labelId}
                value={props.draft.log_channel || "none"}
                disabled={!canManage()}
                onChange={(e) => {
                  const value = e.currentTarget.value;
                  set({ log_channel: value === "none" ? "" : value });
                }}
              >
                <MenuItem value="none">
                  <Trans>No log</Trans>
                </MenuItem>
                <For each={textChannels()}>
                  {(c) => <MenuItem value={c.id}>#{c.name}</MenuItem>}
                </For>
              </FloatingSelect>
            </SelectWidth>
          )}
        />
      </SettingsSection>

      <SettingsSection
        title={<Trans>Ticket bot</Trans>}
        description={
          <Trans>
            A bot of this server joins every ticket. It can open tickets for
            members, close, take and remind, and it answers the buttons and
            menus of your own on the ticket messages.
          </Trans>
        }
      >
        <PerkNote
          server={props.server}
          perks={perks()}
          perk="ticket_bot"
          inUse={!!props.draft.bot}
        />
        <SettingsRow
          icon={<Icon name="robot" size={20} />}
          title={t`Connected bot`}
          description={
            bots()?.length === 0
              ? t`Add a bot to the server first (Apps).`
              : undefined
          }
          control={(ids) => (
            <SelectWidth>
              <FloatingSelect
                aria-labelledby={ids.labelId}
                value={props.draft.bot || "none"}
                disabled={
                  !canManage() ||
                  (perkLocked(perks(), "ticket_bot") && !props.draft.bot)
                }
                data-testid="ticket-bot"
                onChange={(e) => {
                  const value = e.currentTarget.value;
                  set({ bot: value === "none" ? "" : value });
                }}
              >
                <MenuItem value="none">
                  <Trans>No bot</Trans>
                </MenuItem>
                <For each={bots() ?? []}>
                  {(bot) => <MenuItem value={bot.id}>{bot.name}</MenuItem>}
                </For>
                <Show
                  when={
                    props.draft.bot &&
                    !(bots() ?? []).some((bot) => bot.id === props.draft.bot)
                  }
                >
                  <MenuItem value={props.draft.bot}>{props.draft.bot}</MenuItem>
                </Show>
              </FloatingSelect>
            </SelectWidth>
          )}
        />
      </SettingsSection>
    </>
  );
}

const Inside = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    padding: "16px",
    _phone: { padding: "12px" },
  },
});

const SelectWidth = styled("div", {
  base: { width: "min(220px, 100%)" },
});

const Parts = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "6px",
    fontSize: "12px",
    color: "var(--z-fg-secondary)",
  },
});

const Part = styled("button", {
  base: {
    paddingInline: "8px",
    minHeight: "26px",
    borderRadius: "6px",
    border: "1px solid var(--z-border-subtle)",
    background: "var(--z-bg-raised)",
    color: "var(--z-fg-primary)",
    fontFamily: "var(--fonts-monospace, monospace)",
    fontSize: "12px",
    cursor: "pointer",
    _hover: { borderColor: "var(--z-accent)" },
    _phone: { minHeight: "36px" },
  },
});

const Sample = styled("div", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    alignSelf: "flex-start",
    paddingInline: "10px",
    minHeight: "32px",
    borderRadius: "6px",
    background: "var(--z-nav-selected)",
    color: "var(--z-fg-primary)",
    fontSize: "14px",
    fontWeight: 500,
    "--z-icon-color": "currentColor",
  },
});

const Muted = styled("span", {
  base: { fontSize: "13px", color: "var(--z-fg-secondary)" },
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
