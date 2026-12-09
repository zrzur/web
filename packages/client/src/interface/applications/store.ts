import { createSignal } from "solid-js";

import type { Client } from "@zrzur/sdk/solid";

import {
  type Application,
  type FormList,
  type ServerApplications,
  applicationApi,
  applicationOf,
  formOf,
  settingsOf,
} from "./applicationApi";

/**
 * What the app keeps of a server's applications: its settings (the switch,
 * the reviewer roles, the log channel), its forms as the reader sees them
 * (with whether they manage them and which they review) and the number of
 * applications waiting. The app's server model has none of it yet, so it
 * is read here once per server, then kept fresh by the gateway
 * (`ServerUpdate`, `ApplicationFormUpdate`, `ApplicationFormDelete`,
 * `ApplicationUpdate`).
 */

export const OFF: ServerApplications = {
  enabled: false,
  reviewer_roles: [],
  log_channel: null,
};

const NONE: FormList = { forms: [], manager: false, reviews: [] };

/** Whether this Zrzur node has applications at all (`[features] applications`) */
export function applicationsAvailable(client?: Client): boolean {
  return (
    (client?.configuration?.features as Record<string, unknown> | undefined)
      ?.applications === true
  );
}

const [settings, setSettings] = createSignal<
  Record<string, ServerApplications>
>({});
const [forms, setForms] = createSignal<Record<string, FormList>>({});
/** Why the forms could not be loaded, by server, until they are */
const [formErrors, setFormErrors] = createSignal<Record<string, unknown>>({});
const [pending, setPending] = createSignal<Record<string, number>>({});
/** The last change of an application seen over the gateway, by server */
const [touched, setTouched] = createSignal<Record<string, number>>({});

const askedSettings = new Set<string>();
const askedForms = new Set<string>();
const askedPending = new Set<string>();
const listening = new WeakSet<Client>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

/** Keep what was just loaded or saved */
export function keepSettings(serverId: string, value: ServerApplications) {
  askedSettings.add(serverId);
  setSettings((now) => ({ ...now, [serverId]: value }));
}

export function keepForms(serverId: string, list: FormList) {
  askedForms.add(serverId);
  if (formErrors()[serverId] !== undefined)
    setFormErrors(({ [serverId]: _, ...rest }) => rest);
  setForms((now) => ({ ...now, [serverId]: list }));
}

/** One form is new or changed: put it in the list */
export function keepForm(serverId: string, form: FormList["forms"][number]) {
  const now = forms()[serverId] ?? NONE;
  keepForms(serverId, {
    ...now,
    forms: [...now.forms.filter((item) => item._id !== form._id), form],
  });
}

export function dropForm(serverId: string, formId: string) {
  const now = forms()[serverId];
  if (!now) return;
  keepForms(serverId, {
    ...now,
    forms: now.forms.filter((item) => item._id !== formId),
    reviews: now.reviews.filter((id) => id !== formId),
  });
}

export function keepPending(serverId: string, count: number) {
  askedPending.add(serverId);
  setPending((now) => ({ ...now, [serverId]: count }));
}

/** Do something shortly after: several changes often come together */
function soon(key: string, run: () => void) {
  clearTimeout(timers.get(key));
  timers.set(key, setTimeout(run, 1_000));
}

/** Follow the gateway events of one client (once) */
function listen(client: Client) {
  if (listening.has(client)) return;
  listening.add(client);
  client.events.on("event", (event) => {
    const update = event as unknown as Record<string, unknown> & {
      type: string;
    };
    switch (update.type) {
      case "ServerUpdate": {
        const id = update.id as string | undefined;
        const data = update.data as { applications?: unknown } | undefined;
        const clear = update.clear as string[] | undefined;
        if (!id) return;
        if (data && "applications" in data)
          keepSettings(id, settingsOf(data.applications));
        else if (clear?.includes("Applications")) keepSettings(id, OFF);
        return;
      }
      case "ApplicationFormUpdate": {
        const form = formOf(update);
        if (!form.server || !askedForms.has(form.server)) return;
        // who reviews it may have changed with it: ask again
        soon(`forms:${form.server}`, () =>
          serverForms(client, form.server, true),
        );
        keepForm(form.server, form);
        return;
      }
      case "ApplicationFormDelete": {
        const server = update.server as string | undefined;
        if (server) dropForm(server, update.id as string);
        return;
      }
      case "ApplicationUpdate": {
        const application = applicationOf(update.application);
        const server = (update.server as string) || application.server;
        if (!server) return;
        setTouched((now) => ({ ...now, [server]: Date.now() }));
        if (askedPending.has(server))
          soon(`pending:${server}`, () => countPending(client, server));
        return;
      }
    }
  });
}

/**
 * The server's applications settings; undefined until loaded. Off on a
 * node without applications.
 */
export function serverApplications(
  client: Client,
  serverId: string,
): ServerApplications | undefined {
  if (!applicationsAvailable(client)) return OFF;
  listen(client);
  if (!askedSettings.has(serverId)) {
    askedSettings.add(serverId);
    applicationApi(client)
      .settings(serverId)
      .then((value) => keepSettings(serverId, value))
      .catch(() => askedSettings.delete(serverId));
  }
  return settings()[serverId];
}

/** Whether applications show in this server now */
export function applicationsOn(client: Client | undefined, serverId: string) {
  return !!client && serverApplications(client, serverId)?.enabled === true;
}

/**
 * The server's forms as the reader sees them (open ones, plus every form
 * for managers and the forms they review); empty until loaded. `refresh`
 * loads them again.
 */
export function serverFormList(
  client: Client,
  serverId: string,
  refresh = false,
): FormList {
  listen(client);
  if (refresh || !askedForms.has(serverId)) {
    askedForms.add(serverId);
    applicationApi(client)
      .forms(serverId)
      .then((list) => keepForms(serverId, list))
      .catch((err) => {
        askedForms.delete(serverId);
        setFormErrors((now) => ({ ...now, [serverId]: err ?? true }));
      });
  }
  return forms()[serverId] ?? NONE;
}

/**
 * Whether the server's forms (and so whether the reader reviews here) are
 * known yet. Until they are, `serverFormList` is the empty list, which
 * reads as "not a reviewer".
 */
export function serverFormsState(
  client: Client,
  serverId: string,
): "loading" | "failed" | "ready" {
  if (forms()[serverId]) return "ready";
  // no new request here: a failure must not ask again and again
  if (formErrors()[serverId] !== undefined) return "failed";
  serverFormList(client, serverId);
  return "loading";
}

/** Ask for the forms again after a failure */
export function retryForms(client: Client, serverId: string) {
  // asked first, so the page showing "loading" again does not ask twice
  serverFormList(client, serverId, true);
  setFormErrors(({ [serverId]: _, ...rest }) => rest);
}

export const serverForms = (
  client: Client,
  serverId: string,
  refresh = false,
) => serverFormList(client, serverId, refresh).forms;

/** The forms, loaded now if they are not yet */
export async function loadForms(client: Client, serverId: string) {
  listen(client);
  if (forms()[serverId]) return forms()[serverId];
  const list = await applicationApi(client).forms(serverId);
  keepForms(serverId, list);
  return list;
}

/** Forms people can apply with now */
export const openForms = (list: FormList["forms"]) =>
  list.filter((form) => form.open);

/** Whether the reader reviews any form here (managers review them all) */
export const isReviewer = (list: FormList) =>
  list.manager || list.reviews.length > 0;

function countPending(client: Client, serverId: string) {
  applicationApi(client)
    .list(serverId, { status: "Pending", limit: 1 })
    .then((page) =>
      keepPending(serverId, page.pending ?? page.applications.length),
    )
    .catch(() => askedPending.delete(serverId));
}

/** Applications waiting for a decision, for a reviewer; undefined until counted */
export function pendingCount(
  client: Client,
  serverId: string,
): number | undefined {
  listen(client);
  if (!askedPending.has(serverId)) {
    askedPending.add(serverId);
    countPending(client, serverId);
  }
  return pending()[serverId];
}

/** When an application of this server last changed (for lists to reload) */
export const lastChange = (serverId: string) => touched()[serverId] ?? 0;

/** Count again after a decision made here */
export function recount(client: Client, serverId: string) {
  if (askedPending.has(serverId)) countPending(client, serverId);
}

/** An application changed here: put it in the lists that know it */
export function replaced(list: Application[], next: Application) {
  return list.map((item) => (item._id === next._id ? next : item));
}

/** For tests: forget everything */
export function resetApplicationsStore() {
  askedSettings.clear();
  askedForms.clear();
  askedPending.clear();
  setSettings({});
  setForms({});
  setPending({});
  setTouched({});
}
