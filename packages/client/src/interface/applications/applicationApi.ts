import type { API, Client } from "@zrzur/sdk/solid";

import type {
  FieldValue,
  TicketForm,
} from "@revolt/app/interface/settings/server/tickets/api";
import { cleanForm } from "../../../components/app/interface/settings/server/tickets/form";

/**
 * Zrzur Applications: the types and routes of proposal 0011 (workspace
 * `docs/proposals/0011-applications.md`), as the server answers them
 * (`/servers/{id}/member_applications/...`, `/users/@me/applications`).
 * The SDK does not know them yet, so the routes go through `client.api.raw`
 * and the gateway events through `client.events.on("event")`. Nothing here
 * decides anything: the server checks every route and every right.
 *
 * The questions of a form are a ticket form (`Modal`, custom id `za:form`):
 * the same fields, editor and filling-in as a ticket's form.
 */

/** A timestamp: ISO 8601 (as the API sends dates) or milliseconds */
export type Stamp = string | number;

/** Custom id of an application form */
export const FORM_ID = "za:form";

/** Longest form title and description, private note and decision reason */
export const MAX_TITLE = 64;
export const MAX_DESCRIPTION = 1000;
export const MAX_NOTE = 500;
export const MAX_REASON = 500;
/** Days before a refused person may apply again (0–90) */
export const MAX_COOLDOWN = 90;
/** Pending applications a form takes at once (1–1000; 50 by default) */
export const MAX_PENDING = 1000;
export const DEFAULT_PENDING = 50;
/** Days of account and member age a form may ask for (0–3650) */
export const MAX_AGE_DAYS = 3650;
/** Reviewer roles and required roles a list holds at most */
export const MAX_ROLE_LIST = 10;
/** Fields a form holds whatever the level says, and its blocks */
export const MAX_QUESTIONS = 25;
export const MAX_FORM_BLOCKS = 50;

export type ApplicationForm = {
  _id: string;
  server: string;
  title: string;
  description?: string | null;
  /** The questions: a ticket form */
  form: TicketForm;
  roles_on_accept: string[];
  /** None: the server's reviewer roles review it */
  reviewer_roles: string[];
  requirements: {
    min_account_age_days: number;
    min_member_days: number;
    roles_any: string[];
  };
  cooldown_days: number;
  max_pending: number;
  open: boolean;
  panel?: { channel: string; message: string } | null;
  created_at?: Stamp;
  updated_at?: Stamp;
};

export type ApplicationStatus =
  | "Pending"
  | "Accepted"
  | "Refused"
  | "Withdrawn";
export const STATUSES: ApplicationStatus[] = [
  "Pending",
  "Accepted",
  "Refused",
  "Withdrawn",
];

export type Vote = "Yes" | "No";

export type Application = {
  _id: string;
  form: string;
  server: string;
  user: string;
  /** The form's title when they applied */
  title: string;
  /** Each answer as it was shown: the question's words then, the answer as text */
  answers: {
    question: string;
    label: string;
    value: string;
    /** The files sent for a file question */
    files?: API.File[];
  }[];
  status: ApplicationStatus;
  /** Reviewers only */
  decided_by?: string | null;
  reason?: string | null;
  /** Reviewers only */
  votes: { user: string; vote: Vote; at?: Stamp }[];
  /** Reviewers only */
  notes: { user: string; text: string; at?: Stamp }[];
  created_at?: Stamp;
  decided_at?: Stamp | null;
};

/** A person as the lists send them (the API's user, the parts used here) */
export type RawUser = {
  _id: string;
  username?: string;
  display_name?: string | null;
};

/** A member as the lists send them (the parts used here) */
export type RawMember = {
  _id: { server: string; user: string };
  joined_at?: Stamp;
  nickname?: string | null;
  roles?: string[];
};

/** The server's applications settings (the switch, reviewers, log channel) */
export type ServerApplications = {
  enabled: boolean;
  reviewer_roles: string[];
  log_channel?: string | null;
};

/** What a create or edit of a form sends */
export type FormBody = {
  title: string;
  description: string;
  form: TicketForm;
  roles_on_accept: string[];
  reviewer_roles: string[];
  requirements: ApplicationForm["requirements"];
  cooldown_days: number;
  max_pending: number;
  open: boolean;
};

/** `GET /forms`: the forms one person sees, and what they may do */
export type FormList = {
  forms: ApplicationForm[];
  /** May change the forms (Manage Server) */
  manager: boolean;
  /** Ids of the forms whose applications they review */
  reviews: string[];
};

/** A page of applications with the people who applied */
export type ApplicationPage = {
  applications: Application[];
  users: RawUser[];
  members: RawMember[];
  /** Pending applications of every form the reader reviews */
  pending?: number;
};

/** One application with its applicant, and whether the reader reviews it */
export type ApplicationView = {
  application: Application;
  user?: RawUser;
  member?: RawMember;
  reviewer: boolean;
};

/** A timestamp as milliseconds (NaN when there is none) */
export const stampMs = (value?: Stamp | null) =>
  value === undefined || value === null
    ? NaN
    : typeof value === "number"
      ? value
      : Date.parse(value);

/** When a ULID was made, in ms (the API's ids are ULIDs) */
export function ulidTime(id: string): number {
  const digits = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  let time = 0;
  for (const char of id.slice(0, 10).toUpperCase()) {
    const at = digits.indexOf(char);
    if (at < 0) return NaN;
    time = time * 32 + at;
  }
  return time;
}

/** When an application was sent */
export const sentAt = (application: Application) => {
  const at = stampMs(application.created_at);
  return Number.isNaN(at) ? ulidTime(application._id) : at;
};

const num = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) ? value : undefined;
const str = (value: unknown) => (typeof value === "string" ? value : "");
const strings = (value: unknown) =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];

/** An empty set of questions */
export const emptyQuestions = (): TicketForm => ({
  custom_id: FORM_ID,
  title: "",
  components: [],
});

/** A form, whatever parts the server sent */
export function formOf(raw: unknown): ApplicationForm {
  const value = (raw ?? {}) as Record<string, unknown>;
  const requirements = (value.requirements ?? {}) as Record<string, unknown>;
  const panel = value.panel as ApplicationForm["panel"];
  const form = value.form as TicketForm | undefined;
  return {
    _id: str(value._id),
    server: str(value.server),
    title: str(value.title),
    description: str(value.description) || null,
    form:
      form && Array.isArray(form.components)
        ? {
            custom_id: FORM_ID,
            title: str(form.title),
            components: form.components,
          }
        : emptyQuestions(),
    roles_on_accept: strings(value.roles_on_accept),
    reviewer_roles: strings(value.reviewer_roles),
    requirements: {
      min_account_age_days: num(requirements.min_account_age_days) ?? 0,
      min_member_days: num(requirements.min_member_days) ?? 0,
      roles_any: strings(requirements.roles_any),
    },
    cooldown_days: num(value.cooldown_days) ?? 0,
    max_pending: num(value.max_pending) ?? DEFAULT_PENDING,
    open: value.open === true,
    panel:
      panel && typeof panel === "object" && typeof panel.channel === "string"
        ? panel
        : null,
    created_at: value.created_at as Stamp | undefined,
    updated_at: value.updated_at as Stamp | undefined,
  };
}

/** An application, whatever parts the server sent */
export function applicationOf(raw: unknown): Application {
  const value = (raw ?? {}) as Record<string, unknown>;
  const status = str(value.status);
  const list = <T>(key: string) =>
    Array.isArray(value[key]) ? (value[key] as T[]) : [];
  return {
    _id: str(value._id),
    form: str(value.form),
    server: str(value.server),
    user: str(value.user),
    title: str(value.title),
    answers: list<Application["answers"][number]>("answers").map((a) => ({
      question: str(a?.question),
      label: str(a?.label),
      value: str(a?.value),
      ...(Array.isArray(a?.files) && a.files.length
        ? { files: a.files as API.File[] }
        : {}),
    })),
    status: (STATUSES as string[]).includes(status)
      ? (status as ApplicationStatus)
      : "Pending",
    decided_by: str(value.decided_by) || null,
    reason: str(value.reason) || null,
    votes: list("votes"),
    notes: list("notes"),
    created_at: value.created_at as Stamp | undefined,
    decided_at: (value.decided_at as Stamp | undefined) ?? null,
  };
}

/** The server's applications settings, whatever parts the server sent */
export function settingsOf(raw: unknown): ServerApplications {
  const value = (raw ?? {}) as Record<string, unknown>;
  return {
    enabled: value.enabled === true,
    reviewer_roles: strings(value.reviewer_roles),
    log_channel: str(value.log_channel) || null,
  };
}

/** A list, whether the server sends it bare or inside an object */
export function listOf<T>(answer: unknown, key: string): T[] {
  if (Array.isArray(answer)) return answer as T[];
  const inner = (answer as Record<string, unknown> | null)?.[key];
  return Array.isArray(inner) ? (inner as T[]) : [];
}

export function formListOf(answer: unknown): FormList {
  const record = (
    answer && typeof answer === "object" && !Array.isArray(answer) ? answer : {}
  ) as Record<string, unknown>;
  return {
    forms: listOf<unknown>(answer, "forms").map(formOf),
    manager: record.manager === true,
    reviews: strings(record.reviews),
  };
}

export function pageOf(answer: unknown): ApplicationPage {
  const record = (
    answer && typeof answer === "object" && !Array.isArray(answer) ? answer : {}
  ) as Record<string, unknown>;
  return {
    applications: listOf<unknown>(answer, "applications").map(applicationOf),
    users: listOf<RawUser>(record.users, "users"),
    members: listOf<RawMember>(record.members, "members"),
    pending: num(record.pending),
  };
}

export function viewOf(answer: unknown): ApplicationView {
  const record = (answer ?? {}) as Record<string, unknown>;
  if (record.application && typeof record.application === "object")
    return {
      application: applicationOf(record.application),
      user: (record.user as RawUser | undefined) ?? undefined,
      member: (record.member as RawMember | undefined) ?? undefined,
      reviewer: record.reviewer === true,
    };
  return { application: applicationOf(answer), reviewer: false };
}

/** The body a create or edit sends */
export function formBody(form: ApplicationForm): FormBody {
  return {
    title: form.title.trim(),
    // an empty text removes the description
    description: (form.description ?? "").trim(),
    form: {
      // empty words are dropped and empty settings left out, as for tickets
      ...cleanForm(form.form),
      custom_id: FORM_ID,
      title: form.title.trim().slice(0, 45) || form.form.title,
    },
    roles_on_accept: form.roles_on_accept,
    reviewer_roles: form.reviewer_roles,
    requirements: form.requirements,
    cooldown_days: form.cooldown_days,
    max_pending: form.max_pending,
    open: form.open,
  };
}

const id = encodeURIComponent;

export const query = (
  params: Record<string, string | number | undefined | null>,
) => {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${id(k)}=${id(String(v))}`);
  return parts.length ? `?${parts.join("&")}` : "";
};

/** Every route of the feature, for one client */
export function applicationApi(client: Client) {
  const call = <T>(
    method: "get" | "post" | "put" | "patch" | "delete",
    path: string,
    body?: unknown,
  ) => client.api.raw<T>(method, path, body);
  // `member_applications`: `/servers/{id}/applications` is the bot
  // platform's installed apps (`serverAppsApi`), a different feature
  const base = (server: string) => `/servers/${id(server)}/member_applications`;
  const form = (server: string, f: string) => `${base(server)}/forms/${id(f)}`;
  const one = (server: string, a: string) => `${base(server)}/${id(a)}`;

  return {
    forms: async (server: string) =>
      formListOf(await call("get", `${base(server)}/forms`)),
    createForm: async (server: string, body: FormBody) =>
      formOf(await call("post", `${base(server)}/forms`, body)),
    editForm: async (server: string, f: string, body: Partial<FormBody>) =>
      formOf(await call("patch", form(server, f), body)),
    deleteForm: (server: string, f: string) =>
      call<void>("delete", form(server, f)),
    /**
     * Post (or post again) the form's panel: its title, description and an
     * Apply button. Without a label the button reads "Apply".
     */
    /** `label` is the button's (the server's default: "Apply") */
    postPanel: async (
      server: string,
      f: string,
      channel: string,
      label?: string,
    ) =>
      formOf(
        await call("post", `${form(server, f)}/panel`, {
          channel,
          ...(label ? { label } : {}),
        }),
      ),
    apply: async (server: string, f: string, answers: FieldValue[]) =>
      applicationOf(
        await call("post", `${form(server, f)}/apply`, { answers }),
      ),

    /** Oldest first; `after` continues after an application id */
    list: async (
      server: string,
      filter: {
        form?: string;
        status?: ApplicationStatus;
        after?: string;
        limit?: number;
      } = {},
    ) => pageOf(await call("get", `${base(server)}${query(filter)}`)),
    get: async (server: string, a: string) =>
      viewOf(await call("get", one(server, a))),
    vote: async (server: string, a: string, vote: Vote) =>
      viewOf(await call("post", `${one(server, a)}/vote`, { vote })),
    note: async (server: string, a: string, text: string) =>
      viewOf(
        await call("post", `${one(server, a)}/notes`, { text: text.trim() }),
      ),
    accept: async (server: string, a: string, reason?: string) =>
      viewOf(
        await call(
          "post",
          `${one(server, a)}/accept`,
          reason?.trim() ? { reason: reason.trim() } : {},
        ),
      ),
    refuse: async (server: string, a: string, reason?: string) =>
      viewOf(
        await call(
          "post",
          `${one(server, a)}/refuse`,
          reason?.trim() ? { reason: reason.trim() } : {},
        ),
      ),
    /** Take back one's own pending application */
    withdraw: (server: string, a: string) =>
      call<void>("delete", one(server, a)),

    /** Newest first; `before` continues before an application id */
    mine: async (before?: string) =>
      listOf<unknown>(
        await call("get", `/users/@me/applications${query({ before })}`),
        "applications",
      ).map(applicationOf),

    /** The server's own record: its applications settings */
    settings: async (server: string) =>
      settingsOf(
        (
          await call<{ applications?: unknown }>(
            "get",
            `/servers/${id(server)}`,
          )
        )?.applications,
      ),
    /** The settings are replaced whole */
    saveSettings: async (server: string, settings: ServerApplications) => {
      const body = {
        enabled: settings.enabled,
        reviewer_roles: settings.reviewer_roles,
        ...(settings.log_channel ? { log_channel: settings.log_channel } : {}),
      };
      const answer = await call<{ applications?: unknown } | undefined>(
        "patch",
        `/servers/${id(server)}`,
        { applications: body },
      );
      return answer && "applications" in answer
        ? settingsOf(answer.applications)
        : settingsOf(body);
    },
  };
}

export type ApplicationApi = ReturnType<typeof applicationApi>;
