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

export const createPanel = (client: Client, serverId: string, body: PanelBody) =>
  api(client).post(`/servers/${serverId}/tickets/panels`, body) as Promise<Panel>;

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

export const deletePanel = (client: Client, serverId: string, panelId: string) =>
  api(client).delete(`/servers/${serverId}/tickets/panels/${panelId}`);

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
