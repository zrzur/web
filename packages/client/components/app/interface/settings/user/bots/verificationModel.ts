/**
 * Bot verification as the owner sees it (`GET /bots/{id}/verification`),
 * reduced to what the Verification tab shows. Kept free of the interface
 * so each state and rule is tested on its own (verificationModel.test.ts).
 */

/** Every status a request can have on the server */
export type VerificationStatus =
  | "Pending"
  | "ChangesRequested"
  | "Approved"
  | "Denied"
  | "Revoked"
  | "Withdrawn";

export interface VerificationRequest {
  _id: string;
  bot_id: string;
  statement: string;
  website?: string;
  support?: string;
  privacy_policy_url?: string;
  terms_of_service_url?: string;
  intents?: number;
  status: VerificationStatus | string;
  created_at: number;
  updated_at?: number;
  decided_at?: number;
  decision_note?: string;
}

export interface VerificationCheck {
  code: string;
  met?: boolean;
  value?: number;
  needed?: number;
}

export interface VerificationState {
  verified: boolean;
  request?: VerificationRequest;
  can_apply_at?: number;
  checks?: VerificationCheck[];
}

/**
 * Where the bot stands, one word per card on the tab:
 * - `draft`: never asked, or ready to ask again
 * - `waiting`: a person will read it
 * - `changes`: the reviewer asked for changes; edit and send again
 * - `verified`: the mark shows
 * - `refused`: not verified this time
 * - `removed`: the mark was taken away
 * - `withdrawn`: the owner took the request back
 */
export type Stage =
  | "draft"
  | "waiting"
  | "changes"
  | "verified"
  | "refused"
  | "removed"
  | "withdrawn";

export function stageOf(state: VerificationState): Stage {
  // a verified bot may have a newer request for more intents
  const status = state.request?.status;
  if (status === "Pending") return "waiting";
  if (status === "ChangesRequested") return "changes";
  if (state.verified) return "verified";
  if (status === "Denied") return "refused";
  if (status === "Revoked") return "removed";
  if (status === "Withdrawn") return "withdrawn";
  return "draft";
}

/** The request can still be changed (or withdrawn) by its owner */
export const isOpen = (stage: Stage) =>
  stage === "waiting" || stage === "changes";

/**
 * A new request may be sent now: nothing is open and no waiting time runs.
 * A verified bot asks again only for privileged intents it doesn't have.
 */
export function canApplyNow(
  state: VerificationState,
  missingIntents: number,
  now = Date.now(),
) {
  const stage = stageOf(state);
  if (isOpen(stage)) return false;
  if (state.verified) return missingIntents !== 0;
  return !state.can_apply_at || state.can_apply_at <= now;
}

/** Privileged intents switched on but not approved yet */
export const missingIntents = (enabled: number, approved: number) =>
  enabled & ~approved;

/** One thing a request needs, and whether the bot or the owner has it */
export interface Requirement {
  code:
    | "description"
    | "privacy"
    | "terms"
    | "email"
    | "adult"
    | "owner"
    | "bot_active";
  met: boolean;
  /** where to fix it: a tab of the bot, or the owner's account */
  fix?: "overview" | "account";
}

/** The owner's lines that stop a request (the server's own list) */
const OWNER_LINES = ["email", "adult", "owner", "bot_active"] as const;

/**
 * What a request needs, in the order the tab lists it. The bot's own
 * details first (fixed on its General tab), then the owner's. `owner` and
 * `bot_active` only show when they fail: they are not things to do.
 */
export function requirements(input: {
  description: string;
  privacy: string;
  terms: string;
  checks: VerificationCheck[];
}): Requirement[] {
  const list: Requirement[] = [
    {
      code: "description",
      met: !!input.description.trim(),
      fix: "overview",
    },
    { code: "privacy", met: !!input.privacy.trim(), fix: "overview" },
    { code: "terms", met: !!input.terms.trim(), fix: "overview" },
  ];
  for (const code of OWNER_LINES) {
    const line = input.checks.find((check) => check.code === code);
    // an older server sends no checklist: nothing to show for these
    if (!line) continue;
    const met = line.met !== false;
    if ((code === "owner" || code === "bot_active") && met) continue;
    list.push({
      code,
      met,
      fix: code === "email" || code === "adult" ? "account" : undefined,
    });
  }
  return list;
}

/** Lines a person on the team weighs; they never stop a request */
export const teamLines = (checks: VerificationCheck[]) =>
  checks.filter(
    (line) => line.code === "bot_age" || line.code === "legit_servers",
  );

/** The server's limits for the statement (DataBotVerification) */
export const STATEMENT_MIN = 20;
export const STATEMENT_MAX = 1000;
