/**
 * Ticket settings as the API serves them, with what the app's server
 * model does not keep yet (kinds' emoji and words, the designed messages,
 * the panels), and the panel routes (tickets.rs).
 */
import type { Client } from "@zrzur/sdk/solid";

import type { ComponentBlock } from "./design";

export type RawKind = {
  id: string;
  name: string;
  staff_roles?: string[];
  emoji?: string;
  description?: string;
  welcome?: ComponentBlock[];
  /** Category tickets of this kind go to; none: the server's */
  category?: string;
  /** The form filled in when opening a ticket of this kind; none: the server's */
  form?: TicketForm;
};

/** A ticket's form: up to 5 fields of any kind but file uploads, with text */
export type TicketForm = {
  custom_id: string;
  title: string;
  components: ComponentBlock[];
};

/** One filled-in field, by its id */
export type FieldValue = {
  custom_id: string;
  value?: string;
  values?: string[];
  checked?: boolean;
};

export type Panel = {
  id: string;
  name: string;
  channel: string;
  message?: string;
  /** The design as made, variables not yet filled in */
  content?: string;
  components?: ComponentBlock[];
};

export type RawTickets = {
  enabled?: boolean;
  category?: string;
  staff_roles?: string[];
  message?: string;
  label?: string;
  opened?: number;
  types?: RawKind[];
  welcome?: ComponentBlock[];
  panels?: Panel[];
  /** Channels members open tickets in, shown with a ticket icon */
  rooms?: string[];
  /** A new ticket's channel name: {number}, {user}, {kind} */
  name_format?: string;
  /** Open tickets a member may have (1-5; 0: 1) */
  max_open?: number;
  /** Tickets a member may open an hour (1-10; 0: 3) */
  per_hour?: number;
  /** Only these roles open tickets; none: everyone */
  open_roles?: string[];
  /** Where closed tickets move to */
  closed_category?: string;
  /** Where openings, takings and closings are written */
  log_channel?: string;
  /** Only the staff close tickets */
  staff_close_only?: boolean;
  /** The member is not asked to rate the help */
  no_rating?: boolean;
  /** The form for kinds without their own */
  form?: TicketForm;
  /** Posted when a ticket closes: zt:reopen, zt:transcript, zt:delete */
  closed?: ComponentBlock[];
  /** Posted when the staff remind the opener, who is notified */
  reminder?: ComponentBlock[];
  /** The card with the filled-in form: {answers}, {form.title} */
  answers?: ComponentBlock[];
  /** Posted in the ticket when the staff open it again: {staff} */
  reopened?: ComponentBlock[];
  /** Posted in the ticket when a staff member takes it: {staff} */
  claimed?: ComponentBlock[];
  /** Written in the log room when a ticket is deleted: {staff}, {user} */
  deleted?: ComponentBlock[];
  /** The bot connected to tickets: in every ticket, gets its own controls */
  bot?: string;
};

export type PanelBody = {
  name: string;
  channel: string;
  content?: string;
  components: ComponentBlock[];
};

type Api = {
  get(path: string): Promise<unknown>;
  post(path: string, body?: unknown): Promise<unknown>;
  patch(path: string, body?: unknown): Promise<unknown>;
  delete(path: string): Promise<unknown>;
};

/** The client's API without its typed paths: these routes are newer than it */
const api = (client: Client) => client.api as unknown as Api;

export async function loadTickets(client: Client, serverId: string) {
  const server = (await api(client).get(`/servers/${serverId}`)) as {
    tickets?: RawTickets | null;
  };
  return server.tickets ?? undefined;
}

export async function saveTickets(
  client: Client,
  serverId: string,
  tickets: Omit<RawTickets, "opened" | "panels">,
) {
  await api(client).patch(`/servers/${serverId}`, { tickets });
}

/** A new ticket room: everyone reads it, only managers write there */
export const createRoom = (
  client: Client,
  serverId: string,
  body: { name: string; category?: string },
) =>
  api(client).post(`/servers/${serverId}/tickets/rooms`, body) as Promise<{
    _id: string;
  }>;

/** Open a ticket, with what was filled in on its form */
export const openTicket = (
  client: Client,
  serverId: string,
  body: { kind?: string; subject?: string; fields?: FieldValue[] },
) =>
  api(client).post(`/servers/${serverId}/tickets`, body) as Promise<{
    _id: string;
  }>;

/** Ask the opener to answer: the server writes its reminder and pings them */
export const remindTicket = (
  client: Client,
  serverId: string,
  channelId: string,
) => api(client).post(`/servers/${serverId}/tickets/${channelId}/remind`);

/** Delete a closed ticket (its staff, the ticket bot or a manager) */
export const deleteTicket = (
  client: Client,
  serverId: string,
  channelId: string,
) => api(client).delete(`/servers/${serverId}/tickets/${channelId}`);

export const createPanel = (
  client: Client,
  serverId: string,
  body: PanelBody,
) =>
  api(client).post(
    `/servers/${serverId}/tickets/panels`,
    body,
  ) as Promise<Panel>;

export const editPanel = (
  client: Client,
  serverId: string,
  panelId: string,
  body: PanelBody,
) =>
  api(client).patch(
    `/servers/${serverId}/tickets/panels/${panelId}`,
    body,
  ) as Promise<Panel>;

export const deletePanel = (
  client: Client,
  serverId: string,
  panelId: string,
) => api(client).delete(`/servers/${serverId}/tickets/panels/${panelId}`);

/**
 * A panel's design, to change it: as it was made, or (a panel from before
 * designs were kept) as it is posted now
 */
export async function loadPanelMessage(client: Client, panel: Panel) {
  if (panel.components?.length)
    return { content: panel.content ?? "", components: panel.components };
  if (!panel.message) return undefined;
  try {
    const message = (await api(client).get(
      `/channels/${panel.channel}/messages/${panel.message}`,
    )) as { content?: string | null; components?: ComponentBlock[] | null };
    return {
      content: message.content ?? "",
      components: message.components ?? [],
    };
  } catch {
    // removed by someone: the panel is designed anew
    return undefined;
  }
}
