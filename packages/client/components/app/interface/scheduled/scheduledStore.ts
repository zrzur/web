/**
 * Calls for scheduled messages (`/users/@me/scheduled_messages`) and the
 * list the composer shows. The routes are not in the SDK's typed table yet,
 * so they are called by path, as savedStore does.
 */
import { createSignal } from "solid-js";

import type { Client } from "@zrzur/sdk/solid";

import { knowsEncrypted } from "../../../client/e2ee/registry";
import { E2eeSendError } from "../../../client/e2ee/sendError";

import type { ScheduledMessage } from "./scheduledModel";

type RawApi = {
  get(path: string, params?: object): Promise<unknown>;
  post(path: string, body?: object): Promise<unknown>;
  patch(path: string, body?: object): Promise<unknown>;
  delete(path: string): Promise<unknown>;
};

const raw = (client: Client) => client.api as unknown as RawApi;

export type ScheduledAnswer = {
  scheduled: ScheduledMessage[];
  max_pending: number;
  max_days_ahead: number;
};

const [all, setAll] = createSignal<ScheduledMessage[]>([]);
const [maxDays, setMaxDays] = createSignal(30);
let loadedFor: string | undefined;

/** Every scheduled message of the signed-in person, as last fetched */
export const scheduledMessages = all;
/** How far ahead the server allows, in days */
export const scheduleMaxDays = maxDays;

/**
 * Fetch the list again
 * @param client Client
 */
export async function refreshScheduled(client: Client) {
  const answer = (await raw(client).get(
    "/users/@me/scheduled_messages",
  )) as ScheduledAnswer;
  setAll(answer.scheduled ?? []);
  setMaxDays(answer.max_days_ahead ?? 30);
  return answer;
}

/**
 * Fetch the list once per account (the composer asks on mount)
 * @param client Client
 */
export function loadScheduledOnce(client: Client) {
  const who = client.user?.id;
  if (!who || loadedFor === who) return;
  loadedFor = who;
  refreshScheduled(client).catch(() => {
    loadedFor = undefined;
  });
}

export async function scheduleMessage(
  client: Client,
  data: {
    channel: string;
    content: string;
    send_at: number;
    silent: boolean;
    replies?: { id: string; mention: boolean }[];
  },
) {
  const made = (await raw(client).post(
    "/users/@me/scheduled_messages",
    data,
  )) as ScheduledMessage;
  setAll([...all().filter((m) => m._id !== made._id), made]);
  return made;
}

export async function editScheduled(
  client: Client,
  id: string,
  data: { content?: string; send_at?: number; silent?: boolean },
) {
  // the server keeps it readable until its time (0023); the other calls
  // name their chat and are checked at the client's door
  const channel = all().find((m) => m._id === id)?.channel;
  if (data.content && channel && knowsEncrypted(client, channel))
    throw new E2eeSendError("text_only");
  const edited = (await raw(client).patch(
    `/users/@me/scheduled_messages/${id}`,
    data,
  )) as ScheduledMessage;
  setAll(all().map((m) => (m._id === id ? edited : m)));
  return edited;
}

export async function cancelScheduled(client: Client, id: string) {
  await raw(client).delete(`/users/@me/scheduled_messages/${id}`);
  setAll(all().filter((m) => m._id !== id));
}

/** Tests and sign-out: forget the list */
export function resetScheduled() {
  setAll([]);
  loadedFor = undefined;
}
