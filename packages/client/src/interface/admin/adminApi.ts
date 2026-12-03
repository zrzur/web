import type { Client } from "@zrzur/sdk/solid";

/**
 * The admin panel's side of the staff API.
 *
 * Every rule that matters is on the server: the panel gate (who may open a
 * staff session at all), the permission of every route, a staff session of
 * ten minutes at most, and a fresh authenticator code for every change. This
 * file only carries the session token, which lives in memory and nowhere
 * else (never localStorage, never a cookie): closing the tab ends it.
 */

/** Header that carries the staff session */
export const STAFF_HEADER = "x-staff-session";

/** One team rank, as the server sends it */
export type AccessRank = {
  key: string;
  name: string;
  level: number;
  depts: string[];
};

/** `GET /staff/access`: whether to show the Admin entry, and in which look */
export type PanelAccess = {
  staff: boolean;
  admitted: boolean;
  owner: boolean;
  founder: boolean;
  totp: boolean;
  ranks: AccessRank[];
};

/** `POST /staff/session` */
export type OpenedSession = {
  token: string;
  expires_at: number;
  idle_timeout_ms: number;
};

/** `GET /staff/me` */
export type StaffMe = {
  user_id: string;
  username: string;
  display_name?: string | null;
  roles: string[];
  permissions: string[];
  session_expires_at: number;
  idle_timeout_ms: number;
  step_up_until?: number | null;
  access_expires_at?: number | null;
};

type CountWindow = {
  total: number;
  last_24h: number;
  last_7d: number;
  last_30d: number;
};

/** `GET /staff/stats` */
export type PlatformStats = {
  generated_at: number;
  users: CountWindow;
  online_users?: number | null;
  servers: CountWindow;
  channels_total: number;
  messages_last_hour: number;
  messages_last_24h: number;
  open_reports?: number | null;
  /** v3: from an estimated count */
  bots_total?: number;
  /** v3: rooms and people in voice now, over every voice server */
  voice_rooms?: { rooms: number; participants: number } | null;
};

/** One rank of the ladder (`GET /staff/ranks`) */
export type LadderRank = {
  key: string;
  name: string;
  level: number;
  depts: string[];
  roles: string[];
  class: "open" | "appointed";
  adult: boolean;
  assignable: boolean;
  /** v3: the panel's group of the rank */
  section?: RankSection;
  /** v3: who may give it: "owner", then rank keys; empty when nobody may */
  who_grants?: string[];
  /** v3: the platform permissions its roles carry */
  permissions?: string[];
};

export type RankSection =
  | "leadership"
  | "safety"
  | "support"
  | "review"
  | "engineering"
  | "community";

export type RanksFeed = {
  ladder: LadderRank[];
  members: { user: string; ranks: string[]; active: boolean }[];
  owners: string[];
};

/** `GET/PUT /staff/panel-gate` */
export type PanelGate = {
  open_level: number;
  departments: string[];
  version: number;
  updated_at: number;
  updated_by: string;
  known_departments: string[];
};

/** An error body from the API */
export type ApiError = {
  type?: string;
  error?: string;
  permission?: string;
};

type Failure = { status?: number; body?: ApiError; cause?: Failure };

/** A failed call; Solid keeps a thrown non-Error value as `cause` */
function failure(error: unknown): Failure | undefined {
  const f = error as Failure | undefined;
  return f?.body || f?.status ? f : f?.cause;
}

/** Whether the server answered at all (a lost connection has no status) */
export function answered(error: unknown): boolean {
  return !!failure(error)?.status;
}

/** The server's own words for a refused change, if it sent any */
export function errorText(error: unknown): string | undefined {
  const body = failure(error)?.body;
  return typeof body?.error === "string" ? body.error : undefined;
}

/** The error `type` of a failed call, if the server sent one */
export function errorType(error: unknown): string | undefined {
  const body = failure(error)?.body;
  return body?.type;
}

/**
 * Whether the server refused because the staff session is over (ten
 * minutes passed, signed out elsewhere, the gate closed, the rank taken)
 */
export function sessionEnded(error: unknown): boolean {
  const status = failure(error)?.status;
  const type = errorType(error);
  // a wrong code is 401 too, and must not end the session
  if (type === "InvalidCredentials") return false;
  return type === "InvalidSession" || (status === 401 && !type);
}

/** Whether the server wants a fresh code for this change */
export function needsCode(error: unknown): boolean {
  return errorType(error) === "NotElevated";
}

/** Six digits, nothing else: what an authenticator app shows */
export function isCode(value: string): boolean {
  return /^\d{6}$/.test(value.trim());
}

/** Anything not signed in with a staff session */
export const accessApi = (client: Client) => ({
  access: () => client.api.raw<PanelAccess>("get", "/staff/access"),
  open: (totpCode: string) =>
    client.api.raw<OpenedSession>("post", "/staff/session", {
      totp_code: totpCode.trim(),
    }),
});

/** The routes of a staff session */
export function adminApi(client: Client, token: string) {
  const call = <T>(
    method: "get" | "post" | "put" | "patch" | "delete",
    path: string,
    body?: unknown,
  ) =>
    client.api.raw<T>(method, path, body, {
      headers: { [STAFF_HEADER]: token },
    });
  /** A file the staff session may read (a design under review) */
  const blob = (path: string) =>
    client.api.raw<Blob>("get", path, undefined, {
      headers: { [STAFF_HEADER]: token },
      responseType: "blob",
    });
  return {
    call,
    blob,
    me: () => call<StaffMe>("get", "/staff/me"),
    stats: () => call<PlatformStats>("get", "/staff/stats"),
    ranks: () => call<RanksFeed>("get", "/staff/ranks"),
    gate: () => call<PanelGate>("get", "/staff/panel-gate"),
    setGate: (
      openLevel: number,
      departments: string[],
      version: number,
      reason: string,
    ) =>
      call<PanelGate>("put", "/staff/panel-gate", {
        open_level: openLevel,
        departments,
        version,
        reason,
      }),
    setRank: (userId: string, rank: string, give: boolean, reason: string) =>
      call<{ user_id: string; ranks: string[]; roles: string[] }>(
        "post",
        `/staff/members/${encodeURIComponent(userId)}/ranks`,
        { rank, give, reason },
      ),
    identityCheck: (userId: string, checked: boolean, reason: string) =>
      call<unknown>(
        "post",
        `/staff/members/${encodeURIComponent(userId)}/identity-check`,
        { checked, reason },
      ),
    stepUp: (totpCode: string) =>
      call<{ step_up_until: number }>("post", "/staff/session/step-up", {
        totp_code: totpCode.trim(),
      }),
    close: () => call<void>("delete", "/staff/session"),
    /**
     * Sign the staff session out as the tab closes or reloads: a request
     * that outlives the page (the session would otherwise live on for up to
     * ten minutes with nobody holding it).
     */
    closeOnLeave: () => {
      const { baseURL, headers } = client.api.config;
      try {
        void fetch(`${baseURL}/staff/session`, {
          method: "DELETE",
          keepalive: true,
          headers: {
            ...headers,
            "content-type": "application/json",
            [STAFF_HEADER]: token,
          },
          body: "{}",
        }).catch(() => undefined);
      } catch {
        // nothing to do: the session ends on its own
      }
    },
  };
}

export type AdminApi = ReturnType<typeof adminApi>;

/**
 * Make one change the way the panel always does: the person's fresh code
 * first (a step-up the server uses up on this one change), then the change.
 * The "type موافق" confirmation happens before this is called.
 */
export async function withCode<T>(
  api: AdminApi,
  code: string,
  change: () => Promise<T>,
): Promise<T> {
  await api.stepUp(code);
  return change();
}

/** Milliseconds left in a session, never below zero */
export function timeLeft(expiresAt: number, now: number): number {
  return Math.max(0, expiresAt - now);
}

/** `9:05` from milliseconds */
export function clock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
