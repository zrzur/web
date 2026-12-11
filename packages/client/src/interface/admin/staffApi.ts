import type { AdminApi } from "./adminApi";

/**
 * The staff routes the panel's sections use, typed after the server's own
 * shapes. Nothing here decides anything: the server checks every route.
 */

const q = (
  params: Record<string, string | number | boolean | undefined | null>,
) => {
  const parts = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(
      ([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`,
    );
  return parts.length ? `?${parts.join("&")}` : "";
};
const id = encodeURIComponent;

// ---- users ----
export type UserRow = {
  id: string;
  username: string;
  discriminator: string;
  display_name: string | null;
  created_at: number | null;
  bot: boolean;
  suspended: boolean;
  banned: boolean;
  deleted: boolean;
  privileged: boolean;
  official: boolean;
  email?: string;
};
export type UserDetail = UserRow & {
  /** File ids of the profile picture and banner, when the API sends them */
  avatar?: string | null;
  banner?: string | null;
  online: boolean;
  servers: number;
  sessions: number;
  account?: {
    verified: boolean;
    disabled: boolean;
    mfa_enabled: boolean;
    deletion_pending: boolean;
  };
  reports_about: number;
  suspended_until: string | null;
  /** Holds an active staff rank: protected, like a privileged account */
  staff?: boolean;
};

/** One signed-in device of an account (never its token) */
export type UserSession = {
  id: string;
  name: string;
  last_seen?: number | null;
  created_at?: number | null;
};

// ---- official accounts ----
export type OfficialAccount = {
  id: string;
  user_id: string;
  username: string;
  discriminator: string;
  display_name?: string | null;
  avatar?: string | null;
  banner?: string | null;
  bio?: string | null;
  bot: boolean;
  /** Kept by the server: the mark can't be removed */
  seeded: boolean;
};
export type OfficialRequest = {
  id: string;
  user_id: string;
  username?: string | null;
  grant: boolean;
  requested_by: string;
  requested_by_name?: string | null;
  reason: string;
  status: "Pending" | "Confirmed" | "Refused" | "Withdrawn" | "Expired";
  created_at: number;
  expires_at: number;
  decided_by?: string | null;
  decided_at?: number | null;
};

// ---- safety ----
export type SafetyCategory =
  | "Harassment"
  | "HateOrThreats"
  | "Spam"
  | "ScamFraud"
  | "Impersonation"
  | "MaliciousLinks"
  | "Malware"
  | "PrivacyViolation"
  | "PersonalInformation"
  | "SexualContent"
  | "SelfHarm"
  | "IllegalContent"
  | "BotAbuse"
  | "MisleadingApplication"
  | "UnauthorisedContent"
  | "IntellectualProperty"
  | "Underage"
  | "Other";
export const SAFETY_CATEGORIES: SafetyCategory[] = [
  "Harassment",
  "HateOrThreats",
  "Spam",
  "ScamFraud",
  "Impersonation",
  "MaliciousLinks",
  "Malware",
  "PrivacyViolation",
  "PersonalInformation",
  "SexualContent",
  "SelfHarm",
  "IllegalContent",
  "BotAbuse",
  "MisleadingApplication",
  "UnauthorisedContent",
  "IntellectualProperty",
  "Underage",
  "Other",
];
export type SafetyStatus =
  | "Submitted"
  | "Queued"
  | "UnderReview"
  | "MoreInfoRequired"
  | "Escalated"
  | "ActionTaken"
  | "NoViolation"
  | "Duplicate"
  | "Closed"
  | "Appealed"
  | "AppealResolved";
export type SafetyPriority = "Low" | "Normal" | "High" | "Urgent";
export type SafetyActionKind =
  | "Warning"
  | "RemoveMessage"
  | "SuspendAccount"
  | "BanAccount"
  | "DisableBot"
  | "RemoveDiscoverListing"
  | "SuspendCommunityItem"
  | "SuspendCreator"
  | "ClearActivity"
  | "BlockActivityApp"
  | "BlockActivityPicture";
export type SafetyTarget = {
  kind: string;
  id: string;
  facet?: string;
  message_id?: string;
};
export type SafetyCase = {
  _id: string;
  reference: string;
  reporter_id: string;
  target: SafetyTarget;
  target_owner_id?: string;
  server_id?: string;
  category: SafetyCategory;
  subcategory?: string;
  description: string;
  status: SafetyStatus;
  priority: SafetyPriority;
  assignee_id?: string;
  resolution?: {
    decided_by: string;
    decided_at: number;
    public_note?: string;
    action_ids?: string[];
  };
  duplicate_of?: string;
  info_request?: string;
  created_at: number;
  updated_at: number;
  closed_at?: number;
  version: number;
  legal_hold: boolean;
};
export type SafetyAction = {
  _id: string;
  case_id?: string;
  actor_id: string;
  kind: SafetyActionKind;
  target: SafetyTarget;
  subject_user_id?: string;
  category: SafetyCategory;
  public_reason: string;
  internal_note?: string;
  created_at: number;
  expires_at?: number;
  revoked?: { actor_id: string; reason: string; at: number };
};
export type SafetyAppeal = {
  _id: string;
  action_id: string;
  case_id?: string;
  user_id: string;
  statement: string;
  status: "Pending" | "Upheld" | "Overturned";
  reviewer_id?: string;
  decision_note?: string;
  created_at: number;
  decided_at?: number;
};
export type SafetyLogEntry = {
  _id: string;
  actor_id: string;
  event: string;
  from?: string;
  to?: string;
  text?: string;
  created_at: number;
};
export type SafetyEvidence = {
  _id: string;
  kind: string;
  object_id: string;
  captured_at: number;
  author_id?: string;
  title?: string;
  content?: string;
  context: { id: string; author_id: string; content: string }[];
};
export type SafetyCaseDetails = {
  case: SafetyCase;
  evidence: SafetyEvidence[];
  log: SafetyLogEntry[];
  actions: SafetyAction[];
  related: SafetyCase[];
  distinct_reporters: number;
  appeals: SafetyAppeal[];
};
export type SafetyUserHistory = {
  actions: SafetyAction[];
  appeals: SafetyAppeal[];
  reported: SafetyCase[];
  linked_accounts: string[];
};
export type ActionInput = {
  kind: SafetyActionKind;
  category?: SafetyCategory;
  public_reason: string;
  internal_note?: string;
  duration_days?: number;
};

export type WordCategory =
  | "Harassment"
  | "HateOrThreats"
  | "SexualContent"
  | "Spam"
  | "Other";
export const WORD_CATEGORIES: WordCategory[] = [
  "Harassment",
  "HateOrThreats",
  "SexualContent",
  "Spam",
  "Other",
];
export type PlatformWord = {
  _id: string;
  pattern: string;
  category: WordCategory;
  allow: boolean;
  note?: string;
  added_by: string;
  created_at: number;
};

// ---- support ----
export type TicketStatus = "Open" | "Answered" | "Closed";
/** A file sent with a ticket message (an upload with tag `attachments`) */
export type TicketAttachment = {
  id: string;
  tag: string;
  filename: string;
  content_type: string;
  size: number;
  width?: number;
  height?: number;
};
export type TicketMessage = {
  id: string;
  author_id: string;
  author: string | null;
  staff: boolean;
  internal: boolean;
  body: string;
  created_at: number;
  attachments?: TicketAttachment[];
};
/** One collection of the database, for the owner's data browser */
export type DataCollection = {
  name: string;
  estimated_count: number;
  /** The fields a list may be filtered on */
  filters: string[];
};
/** A raw document (MongoDB relaxed JSON; secrets are "•••") */
export type DataDocument = {
  _id: string | { server: string; user: string };
} & Record<string, unknown>;
export type TicketPriority = "Low" | "Normal" | "High" | "Urgent";
export const TICKET_PRIORITIES: TicketPriority[] = [
  "Urgent",
  "High",
  "Normal",
  "Low",
];
export const TICKET_CATEGORIES = [
  "account",
  "billing",
  "safety",
  "bug",
  "feature",
  "other",
] as const;
export type TicketEvent = {
  kind:
    | "assigned"
    | "unassigned"
    | "priority"
    | "category"
    | "closed"
    | "reopened";
  by: string;
  by_name: string | null;
  value: string | null;
  at: number;
};
export type TicketCounts = {
  waiting: number;
  mine: number;
  unassigned: number;
  open: number;
  answered: number;
  closed: number;
};
export type SavedReply = {
  id: string;
  title: string;
  body: string;
  created_by: string;
  updated_at: number;
};
export type Ticket = {
  id: string;
  user_id: string;
  user: string | null;
  category: string;
  subject: string;
  status: TicketStatus;
  assigned_to: string | null;
  assignee: string | null;
  related: string | null;
  created_at: number;
  updated_at: number;
  closed_at: number | null;
  message_count: number;
  waiting: boolean;
  messages?: TicketMessage[];
  in_reply_to?: string;
  priority?: TicketPriority;
  /** While waiting: when the person's oldest unanswered message came */
  waiting_since?: number | null;
  /** Single view only */
  events?: TicketEvent[];
};
export type Langs = { ar: string; en: string; de: string };
export type Notice = {
  _id: string;
  user_id?: string;
  title: Langs;
  body: Langs;
  link?: string;
  tone: "info" | "warning" | "important";
  created_by: string;
  created_at: number;
  expires_at?: number;
  withdrawn_at?: number;
  emailed: boolean;
  pushed: boolean;
  user: string | null;
  live: boolean;
};
export type NoticeInput = {
  user?: string;
  title: Langs;
  body: Langs;
  link?: string;
  tone: Notice["tone"];
  expires_in_days?: number;
  email?: boolean;
};
export type PolicyChange = {
  _id: string;
  created_time: string;
  effective_time: string;
  description: string;
  url: string;
  translations?: Langs;
  created_by?: string;
};

// ---- servers ----
export type ServerRow = {
  id: string;
  name: string;
  owner_id: string;
  owner_username: string | null;
  created_at: number | null;
  channels: number;
  roles: number;
  nsfw: boolean;
  flags: number;
};
export type ServerDetail = ServerRow & {
  description: string | null;
  members: number;
  icon?: string | null;
  banner?: string | null;
  discoverable?: boolean;
  channel_list?: {
    id: string;
    name: string;
    kind: string;
    nsfw?: boolean;
    /** Hidden from everyone by default */
    private?: boolean;
    description?: string | null;
  }[];
  /** The server's categories, in order (older servers: none) */
  categories?: { id: string; title: string; channels: string[] }[];
  channels_by_type: { kind: string; count: number }[];
  reports_about: number;
};
/** One invite of a server (`GET /staff/servers/<id>/invites`) */
export type ServerInvite = {
  code: string;
  channel_id: string;
  creator_id: string;
  creator_username: string | null;
  uses: number;
  max_uses: number | null;
  expires_at: number | null;
  vanity: boolean;
  created_at: number | null;
};
/** Bots and role member counts (`GET /staff/servers/<id>/census`) */
export type ServerCensus = {
  scanned: number;
  /** All members were read: the counts are exact */
  complete: boolean;
  role_members: Record<string, number>;
  bots: {
    id: string;
    username: string;
    discriminator: string;
    owner_id: string | null;
    joined_at: number;
  }[];
};
/** A report in a short list (`GET /staff/servers/<id>/reports`) */
export type CaseRow = {
  id: string;
  reference: string;
  category: string;
  status: string;
  priority: string;
  created_at: number;
};
/** Servers and bots of an account (`GET /staff/users/<id>/overview`) */
export type UserServer = {
  id: string;
  name: string;
  icon: string | null;
  owner: boolean;
  flags: number;
};
export type UserOverview = {
  owned: UserServer[];
  member_of: UserServer[];
  member_of_total: number;
  bots: {
    id: string;
    username: string;
    discriminator: string;
    public: boolean;
    discoverable: boolean;
  }[];
};
/** One member of a server (`GET /staff/servers/<id>/members`) */
export type ServerMember = {
  user_id: string;
  username: string;
  discriminator: string;
  display_name?: string | null;
  avatar?: string | null;
  nickname?: string | null;
  roles: string[];
  joined_at?: number | string | null;
};
/** One role of a server, by rank (`GET /staff/servers/<id>/roles`) */
export type ServerRole = {
  id: string;
  name: string;
  colour?: string | null;
  rank: number;
  hoist?: boolean;
  permissions_allow?: number;
};
export type ServerAction =
  | "unverify"
  | "unpartner"
  | "mark_nsfw"
  | "unmark_nsfw"
  | "transfer"
  | "delete";
export const SERVER_FLAG = { official: 1, verified: 2, partner: 4 } as const;

// ---- bots ----
export type BotRow = {
  id: string;
  username: string | null;
  discriminator: string | null;
  owner_id: string;
  owner_username: string | null;
  public: boolean;
  discoverable: boolean;
  verified: boolean;
  official: boolean;
  suspended: boolean;
};
export type Verification = {
  id: string;
  bot_id: string;
  owner_id: string;
  statement: string;
  website: string | null;
  support: string | null;
  privacy_policy_url: string | null;
  terms_of_service_url: string | null;
  intents: number;
  status:
    | "Pending"
    | "Approved"
    | "Denied"
    | "Revoked"
    | "ChangesRequested"
    | "Withdrawn";
  created_at: number;
  updated_at?: number | null;
  decided_at: number | null;
  decided_by: string | null;
  decision_note: string | null;
};
export type VerificationEntry = Verification & {
  bot: BotRow | null;
  servers: number;
};
export type BotDetail = BotRow & {
  servers: number;
  interactions_url: string | null;
  terms_of_service_url: string | null;
  privacy_policy_url: string | null;
  verifications: Verification[];
  display_name?: string | null;
  avatar?: string | null;
  banner?: string | null;
  description?: string | null;
  website_url?: string | null;
  support_url?: string | null;
  interactions_endpoint?: string | null;
  default_permissions?: number | null;
  privileged_intents?: number;
  approved_intents?: number;
  analytics?: boolean;
  show_creator?: boolean;
  created_at?: number | null;
  commands?: { name: string; description: string }[];
  reports_about?: number;
};
/** The fields the owner may change on a bot; a missing one stays */
export type BotEdit = {
  display_name?: string;
  description?: string;
  website_url?: string;
  support_url?: string;
  terms_of_service_url?: string;
  privacy_policy_url?: string;
  public?: boolean;
  discoverable?: boolean;
  approved_intents?: number;
  /** Permission bits it asks for when invited */
  default_permissions?: number;
  analytics?: boolean;
  show_creator?: boolean;
  /** Stop sending its interactions to its HTTPS address */
  clear_interactions_endpoint?: boolean;
  /** A new token: the old one stops working at once */
  reset_token?: boolean;
};
/** Privileged gateway intents (v0::GatewayIntents bits) */
export const PRIVILEGED_INTENTS = {
  message_content: 1 << 10,
  members: 1 << 11,
  presence: 1 << 12,
} as const;

// ---- discover ----
export type DiscoverStatus =
  | "Pending"
  | "UnderReview"
  | { Removed: string | null }
  | { Denied: string | null }
  | { Approved: string | null };
export type DiscoverEntry = {
  request: {
    type: "Bot" | "Server";
    id: string;
    status: DiscoverStatus;
    tags?: string[];
    category?: string;
    language?: string;
    featured: boolean;
  };
  name: string;
  description?: string;
  owner: string;
  count: number;
};
export type DiscoverDecision = "Review" | "Approve" | "Deny" | "Remove";
/** A server or bot shown on Discover now */
export type DiscoverListed = {
  kind: "Server" | "Bot";
  id: string;
  name: string;
  description?: string | null;
  icon?: string | null;
  owner: string;
  count: number;
  /** Whether a request is on file (the Remove decision needs one) */
  has_request: boolean;
  featured: boolean;
};
export type ChannelKind = string;
export type DiscoverServer = {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  banner: string | null;
  owner_id: string;
  owner_name: string | null;
  members: number;
  created_at: number | null;
  nsfw: boolean;
  flags: number;
  discoverable: boolean;
  channels: { id: string; name: string; kind: ChannelKind; nsfw: boolean }[];
  categories: { id: string; title: string; channels: string[] }[];
};
export type DiscoverDetail = {
  request: DiscoverEntry["request"] & {
    submitted_at?: number | null;
    acted_by?: string | null;
    acted_at?: number | null;
  };
  server?: DiscoverServer;
  bot?: BotDetail;
  reports_about: number;
};

// ---- emails ----
export type EmailKind =
  | "verify"
  | "reset"
  | "reset_existing"
  | "deletion"
  | "suspension"
  | "account_change"
  | "notice"
  | "statement";
export type EmailTemplate = {
  key: EmailKind;
  title: string;
  from: string;
  text: string;
  html: string | null;
};
export type EmailLogEntry = {
  id: string;
  kind: EmailKind;
  user_id: string | null;
  user_name?: string | null;
  address_masked: string;
  subject: string;
  ok: boolean;
  error: string | null;
  at: number;
};
export type EmailStatus = {
  configured: boolean;
  from: string | null;
  sent_day: number;
  failed_day: number;
  sent_week: number;
  failed_week: number;
  last_failure: { at: number; kind: EmailKind; error: string } | null;
};

// ---- designs ----
export type DesignStatus =
  | "Draft"
  | "PendingReview"
  | "ChangesRequested"
  | "Published"
  | "Rejected"
  | "Suspended"
  | "Archived";
export type CommunityItem = {
  _id: string;
  kind: "Decoration" | "Nameplate" | "Effect" | "Frame";
  name: string;
  creator_id: string;
  status: DesignStatus;
  description?: string;
  tags?: string[];
  revision: number;
  published_at?: number;
  popularity: number;
  review_note?: string;
  pending?: {
    revision: number;
    name: string;
    description?: string;
    status: DesignStatus;
    submitted_at: number;
    review_note?: string;
  };
  reports?: number;
  version?: number;
  rights?: {
    terms_version: string;
    confirmed_at: number;
    third_party?: string;
    ai_parts?: string;
  };
};
export type ReviewQueue = {
  pending: CommunityItem[];
  revisions: CommunityItem[];
  reported: CommunityItem[];
  creators: { _id: string; display_name: string; verified: boolean }[];
};
export type DesignRow = {
  id: string;
  kind: CommunityItem["kind"];
  name: string;
  creator_id: string;
  creator: string | null;
  status: DesignStatus;
  description: string | null;
  tags: string[];
  revision: number;
  published_at: number | null;
  popularity: number;
  reports: number;
  pending_revision: boolean;
  review_note: string | null;
};

// ---- badges ----
export type BadgeInfo = {
  id: string;
  bit: number;
  category: string;
  tier: number;
  priority: number;
  rule: string;
  retired: boolean;
};
export type BadgeGrant = {
  badge: string;
  source: string;
  granted_by: string;
  granted_at: number;
  reason: string | null;
  expires_at: number | null;
  revoked_at: number | null;
  revoke_reason: string | null;
  hidden: boolean;
  held: boolean;
};
export type UserBadges = {
  user: {
    _id: string;
    username: string;
    discriminator: string;
    display_name?: string;
  };
  grants: BadgeGrant[];
  log: {
    _id: string;
    badge: string;
    actor_id: string;
    action: string;
    reason: string | null;
    created_at: number;
  }[];
  eligibility: {
    badge: string;
    allowed: boolean;
    reason: string | null;
    /** a program badge the Owner or Leadership may give directly */
    direct?: boolean;
  }[];
  revocable: string[];
};
export type BadgeRequest = {
  id: string;
  user_id: string;
  badge: string;
  grant: boolean;
  reason: string;
  requested_by: string;
  requested_via: string;
  status: "Pending" | "Approved" | "Refused" | "Expired";
  created_at: number;
  expires_at: number;
  decided_by: string | null;
  decided_at: number | null;
};
export type BadgeChange =
  | ({ status: "applied"; request?: BadgeRequest } & BadgeGrant)
  | { status: "pending"; request: BadgeRequest };
export type CommunityCheck = {
  server_id: string;
  server_name: string | null;
  owner_id: string;
  members: number;
  counted: number;
  join_burst: number;
  signup_burst: number;
  status: "Clear" | "Held" | "Released" | "Refused";
  checked_at: number;
};
export type ApplicationRow = {
  id: string;
  program: "partner" | "verified_server" | "verified_bot" | "content_creator";
  status:
    | "Submitted"
    | "InReview"
    | "MoreInfo"
    | "Approved"
    | "Refused"
    | "Withdrawn"
    | "Ended";
  applicant_id: string;
  applicant_name: string | null;
  target_id: string;
  target_name: string | null;
  exception: boolean;
  created_at: number;
  submitted_at: number | null;
  reviewer_id: string | null;
  first_approval_by: string | null;
  appeal_status: "Open" | "Upheld" | "Rejected" | null;
  recheck_due: boolean;
  conflict: boolean;
};
export type ApplicationDetail = ApplicationRow & {
  statement: string;
  links: string[];
  checks: { code: string; met?: boolean; value?: number; needed?: number }[];
  live_checks: {
    code: string;
    met?: boolean;
    value?: number;
    needed?: number;
  }[];
  reasons: string[];
  note: string | null;
  reviews: {
    reviewer_id: string;
    action: string;
    reasons: string[];
    note: string | null;
    created_at: number;
  }[];
  reason_codes: string[];
};
export type CreatorRecord = {
  user: {
    _id: string;
    username: string;
    discriminator: string;
    display_name?: string;
  };
  permissions: string[];
  creator?: "Active" | "Suspended" | "Revoked";
  updated_at?: number;
};

// ---- bugs ----
export type BugStatus =
  | "Open"
  | "Triaged"
  | "NeedsInfo"
  | "Confirmed"
  | "Fixed"
  | "Duplicate"
  | "NotABug";
export const BUG_STATUSES: BugStatus[] = [
  "Open",
  "Triaged",
  "NeedsInfo",
  "Confirmed",
  "Fixed",
  "Duplicate",
  "NotABug",
];
/** What a reviewer may do with a report (`POST /staff/bugs/<id>/review`) */
export type BugAction =
  | "triage"
  | "need_info"
  | "confirm"
  | "fix"
  | "duplicate"
  | "not_a_bug"
  | "reopen";
export type BugReport = {
  _id: string;
  author_id: string;
  kind: "Bug" | "Security" | "Feedback";
  title: string;
  description: string;
  steps: string | null;
  expected: string | null;
  actual: string | null;
  platform: string;
  device?: string | null;
  app_version: string | null;
  feature?: string | null;
  attachments?: { _id: string; filename?: string }[];
  status: BugStatus;
  severity: string | null;
  duplicate_of?: string | null;
  reviewer_note?: string | null;
  verified?: boolean;
  history?: {
    actor_id: string;
    status: string;
    note?: string | null;
    created_at: number;
  }[];
  created_at: number;
  updated_at: number;
};
export type BugReview = {
  report: BugReport;
  author: {
    _id?: string;
    username: string;
    discriminator: string;
    display_name?: string;
  } | null;
  possible_duplicates: string[];
};

// ---- player teams ----
export type TeamRole = "Captain" | "CoCaptain" | "Member";
/** A team as staff see it (`GET /staff/teams`, the server's `Team`) */
export type StaffTeam = {
  _id: string;
  name: string;
  tag: string;
  tag_badge?: string;
  tag_colour?: string;
  logo?: { _id: string } | null;
  crest?: { shape: string; symbol: string; colour: string } | null;
  server?: string;
  home?: { _id: string; name: string } | null;
  description?: string;
  games?: string[];
  region?: string;
  languages?: string[];
  captain: string;
  record?: {
    tournaments: number;
    wins: number;
    matches_won: number;
    matches_lost: number;
  };
  member_count: number;
  featured?: boolean;
  created_at: string;
  updated_at: string;
};
export type StaffTeamMember = {
  team: string;
  user: string;
  role: TeamRole;
  joined_at: string;
};
export type TeamAction = "rename" | "clear_logo" | "disband";

// ---- plugins ----
/** `GET /staff/plugins`: one plugin of the catalogue */
export type PluginRow = {
  id: string;
  name: string;
  summary: string;
  category: string;
  publisher_id: string;
  publisher: string | null;
  status: string;
  official: boolean;
  latest_version: string | null;
  install_count: number;
  reports: number;
  created_at: number;
  updated_at: number;
};
/** `GET /staff/plugins/review`: one release waiting for review */
export type PluginReviewItem = {
  plugin: {
    _id: string;
    name: string;
    summary: string;
    category: string;
    status: string;
    official: boolean;
    publisher_id: string;
    latest_version?: string;
    install_count: number;
    reports?: number;
  };
  publisher?: {
    _id: string;
    username: string;
    discriminator: string;
    display_name?: string;
    verified: boolean;
    suspended: boolean;
  };
  release: {
    _id: string;
    plugin_id: string;
    version: string;
    code?: string;
    code_sha256?: string;
    package_sha256: string;
    size: number;
    permissions: string[];
    risk: "Low" | "Medium" | "High" | string;
    entrypoint: string;
    platforms: string[];
    min_app_version: string;
    status: string;
    changelog?: string;
    scan: { rule: string; block: boolean; message: string }[];
    submitted_at: number;
  };
  current?: { _id: string; version: string; permissions: string[] };
  new_permissions: string[];
};
export type PluginDecision =
  | "approve"
  | "reject"
  | "revoke"
  | "suspend"
  | "reinstate"
  | "remove"
  | "verify"
  | "suspend_publisher"
  | "reinstate_publisher";

// ---- beta program ----
export type BetaFeature = {
  _id: string;
  name: string;
  description: string | null;
  enabled: boolean;
  all_testers: boolean;
  updated_at: number;
};
export type BetaStatus =
  | "Requested"
  | "Invited"
  | "Active"
  | "Removed"
  | "Completed";
export type BetaMember = {
  user: {
    _id: string;
    username: string;
    discriminator: string;
    display_name?: string;
  };
  status: BetaStatus;
  features: string[];
  created_at: number;
  joined_at: number | null;
  ended_at: number | null;
  contributions: number;
  note: string | null;
};
export type BetaMemberAction =
  | "invite"
  | "approve"
  | "remove"
  | "complete"
  | "features";

// ---- change requests ----
/** Fields a change request may clear */
export const CLEARABLE_FIELDS = [
  "Avatar",
  "ProfileBackground",
  "DisplayName",
  "Pronouns",
  "StatusText",
  "ProfileContent",
] as const;
export type ClearableField = (typeof CLEARABLE_FIELDS)[number];
/** `GET /staff/users/<id>/change-requests` */
export type ChangeRequest = {
  _id: string;
  reason: string;
  changes: {
    display_name?: string;
    pronouns?: string;
    status_text?: string;
    bio?: string;
    remove?: string[];
  };
  /** Pending, Accepted, Declined, Cancelled or Expired */
  status: string;
  created_at: number;
  expires_at: number;
  /** "•••" without `users.pii.read` */
  email?: string;
  reset_totp: boolean;
  requested_by: string;
  decided_at: number | null;
};

// ---- audit and security ----
export type AuditEntry = {
  _id: string;
  seq: number;
  actor_id: string;
  action: string;
  permission?: string;
  target_kind?: string;
  target_id?: string;
  reason?: string;
  outcome: "success" | "denied" | "failed";
  summary?: string;
  created_at: number;
};
export type SecurityWindow = {
  denied: number;
  failed: number;
  failed_sign_ins: number;
  failed_step_ups: number;
  sessions_revoked: number;
};
export type SecurityOverview = {
  day: SecurityWindow;
  week: SecurityWindow;
  top_denied: { actor_id: string; count: number }[];
  recent: AuditEntry[];
  scanned: number;
};

// ---- billing ----
export type OrderStatus =
  | "Created"
  | "Pending"
  | "RequiresAction"
  | "Processing"
  | "Paid"
  | "Failed"
  | "Cancelled"
  | "Refunded"
  | "PartiallyRefunded"
  | "Disputed";
export type AdminOrder = {
  order: {
    _id: string;
    product: { type: string } & Record<string, unknown>;
    kind: string;
    amount: number;
    currency: string;
    status: OrderStatus;
    provider: string;
    created_at: string;
    paid_at?: string;
    failure?: string;
    test: boolean;
    quantity?: number;
    amount_refunded: number;
    fulfilled: boolean;
    invoice_url?: string;
    receipt_url?: string;
    withdraw_until?: string;
  };
  user_id: string;
  provider_checkout_id?: string;
  provider_payment_id?: string;
  provider_subscription_id?: string;
  provider_invoice_id?: string;
  fulfilment: string;
  fulfilment_error?: string;
  dispute_status?: string;
};
/** Prices by country (P7-06): one country's purchasing-power tier */
export type PriceRegionView = {
  country: string;
  tier: number;
  /** Share of the base price, in percent (100 while prices by country are off) */
  percent: number;
  built_in_tier: number;
  /** Staff moved it away from the built-in tier */
  changed: boolean;
};

/** `GET /staff/billing/prices` */
export type PriceRegions = {
  enabled: boolean;
  /** Share of the base price per tier, tier 1 first */
  tiers: number[];
  countries: PriceRegionView[];
};

/** `GET /staff/billing/audit`: one step of the billing record */
export type BillingAuditEntry = {
  _id: string;
  actor_id: string;
  action: string;
  order_id?: string;
  user_id?: string;
  detail?: string;
  created_at: string;
};
/** What a grant answers: the person's Plus and feathers now */
export type BillingOverview = {
  plus?: {
    _id: string;
    current_period_end: string;
    source: string;
  } | null;
  supercharges: { _id: string; source: string; server_id?: string }[];
};
export type BillingSummary = {
  mode: string;
  provider: string;
  live_gate: { name: string; passed: boolean }[];
  orders_by_status: { status: OrderStatus; count: number }[];
  webhooks_failed: number;
  webhooks_pending: number;
  open_issues: number;
};
export type WebhookEvent = {
  _id: string;
  event_type: string;
  status: string;
  attempts: number;
  received_at: string;
  last_error?: string;
};
export type ReconciliationIssue = {
  _id: string;
  kind: string;
  order_id?: string;
  user_id?: string;
  detail: string;
  found_at: string;
  resolved: boolean;
};

/** `GET /staff/stats/monthly`: what was created each UTC month */
export type MonthCount = {
  /** `YYYY-MM` */
  month: string;
  start: number;
  users: number;
  servers: number;
  messages: number;
  bots: number;
};

/** One checked service in `GET /staff/health/services` */
export type ServiceCheck = {
  id: string;
  kind: "database" | "redis" | "events" | "files" | "proxy" | "voice";
  name: string;
  ok: boolean;
  latency_ms?: number | null;
  detail?: string | null;
  rooms?: number | null;
  participants?: number | null;
};

/** `GET /staff/health/services`: every service, checked when asked */
export type ServicesHealth = {
  generated_at: number;
  api: {
    version: string;
    started_at?: number | null;
    uptime_s?: number | null;
  };
  host?: {
    cpu_percent: number;
    cpu_count: number;
    load_1m: number;
    memory_used: number;
    memory_total: number;
    /** null when the machine could not read its disk */
    disk_used: number | null;
    disk_total: number | null;
    /** The hottest sensor, °C; null when the machine reports none */
    temperature_c?: number | null;
    temperatures?: { label: string; celsius: number }[];
  } | null;
  services: ServiceCheck[];
  database_stats?: {
    engine: string;
    data_bytes?: number;
    storage_bytes?: number;
    index_bytes?: number;
    collections: { name: string; documents: number; size_bytes?: number }[];
  } | null;
};

/** `GET /staff/operations/metrics`: requests per route since the API started */
export type ApiMetrics = {
  since: number;
  requests: number;
  client_errors: number;
  server_errors: number;
  routes: {
    route: string;
    requests: number;
    client_errors: number;
    server_errors: number;
    average_ms: number;
    max_ms: number;
  }[];
};

export function staffApi(api: AdminApi) {
  const { call } = api;
  return {
    // users
    users: (search?: string, before?: string) =>
      call<UserRow[]>("get", `/staff/users${q({ q: search, before })}`),
    user: (userId: string) =>
      call<UserDetail>("get", `/staff/users/${id(userId)}`),
    editUser: (
      userId: string,
      reason: string,
      edit: {
        display_name?: string;
        clear_avatar?: boolean;
        clear_banner?: boolean;
        clear_profile_text?: boolean;
        /** A file id uploaded by this staff member (tag avatars) */
        avatar?: string;
        /** A file id uploaded by this staff member (tag backgrounds) */
        banner?: string;
        /** The "about me" text; empty removes it */
        profile_text?: string;
      },
    ) =>
      call<UserDetail>("post", `/staff/users/${id(userId)}/edit`, {
        reason,
        ...edit,
      }),
    // official accounts
    official: () =>
      call<{ accounts: OfficialAccount[]; requests: OfficialRequest[] }>(
        "get",
        "/staff/official",
      ),
    proposeOfficial: (userId: string, grant: boolean, reason: string) =>
      call<OfficialRequest>("post", `/staff/users/${id(userId)}/official`, {
        grant,
        reason,
      }),
    confirmOfficial: (requestId: string) =>
      call<OfficialRequest>(
        "post",
        `/staff/official/requests/${id(requestId)}/confirm`,
      ),
    refuseOfficial: (requestId: string, reason: string) =>
      call<OfficialRequest>(
        "post",
        `/staff/official/requests/${id(requestId)}/refuse`,
        { reason },
      ),
    createOfficial: (reason: string, username: string, displayName: string) =>
      call<OfficialAccount | OfficialRequest>(
        "post",
        "/staff/official/create",
        {
          reason,
          username,
          display_name: displayName,
        },
      ),
    sendOfficial: (
      accountId: string,
      reason: string,
      to: string,
      content: string,
    ) =>
      call<unknown>("post", `/staff/official/${id(accountId)}/send`, {
        reason,
        to,
        content,
      }),

    // the owner's data browser: raw documents, secrets shown as "•••"
    dataCollections: () =>
      call<DataCollection[]>("get", "/staff/data/collections"),
    dataList: (
      collection: string,
      after?: string,
      filter?: { field: string; value: string },
      limit = 50,
    ) =>
      call<DataDocument[]>(
        "get",
        `/staff/data/${id(collection)}${q({ after, limit, field: filter?.field, value: filter?.value })}`,
      ),
    dataDocument: (collection: string, docId: string) =>
      call<DataDocument>("get", `/staff/data/${id(collection)}/${id(docId)}`),
    dataEdit: (
      collection: string,
      docId: string,
      reason: string,
      set: Record<string, unknown>,
      unset: string[],
    ) =>
      call<DataDocument>(
        "post",
        `/staff/data/${id(collection)}/${id(docId)}/edit`,
        {
          reason,
          set,
          unset,
        },
      ),

    // account help (owner, or `platform.users.recover`)
    removeTwoFactor: (userId: string, reason: string, identityNote: string) =>
      call<void>("post", `/staff/users/${id(userId)}/remove-2fa`, {
        reason,
        identity_note: identityNote,
      }),
    setEmail: (
      userId: string,
      reason: string,
      identityNote: string,
      email: string,
    ) =>
      call<void>("post", `/staff/users/${id(userId)}/set-email`, {
        reason,
        identity_note: identityNote,
        email,
      }),
    userSessions: (userId: string) =>
      call<UserSession[]>("get", `/staff/users/${id(userId)}/sessions`),
    revokeSession: (userId: string, sessionId: string, reason: string) =>
      call<void>(
        "post",
        `/staff/users/${id(userId)}/sessions/${id(sessionId)}/revoke`,
        { reason },
      ),
    revokeUserSessions: (userId: string, reason: string) =>
      call<number>("post", `/staff/users/${id(userId)}/revoke-sessions`, {
        reason,
      }),
    userAction: (
      userId: string,
      body: {
        kind: "Warning" | "SuspendAccount" | "BanAccount";
        category: SafetyCategory;
        public_reason: string;
        internal_note?: string;
        duration_days?: number;
      },
    ) => call<SafetyAction>("post", `/staff/users/${id(userId)}/actions`, body),
    userHistory: (userId: string) =>
      call<SafetyUserHistory>("get", `/staff/safety/users/${id(userId)}`),
    linkUsers: (userId: string, otherId: string, note?: string) =>
      call<unknown>("post", `/staff/users/${id(userId)}/links`, {
        other_id: otherId,
        note: note || null,
      }),
    deleteRequest: (userId: string, reason: string, category: SafetyCategory) =>
      call<{ after: number }>(
        "post",
        `/staff/users/${id(userId)}/delete-request`,
        { reason, category },
      ),
    cancelDeleteRequest: (userId: string, reason: string) =>
      call<unknown>(
        "post",
        `/staff/users/${id(userId)}/delete-request/cancel`,
        { reason },
      ),
    deleteOwned: (userId: string, reason: string) =>
      call<{
        deleted_server_count: number;
        deleted_bot_count: number;
        skipped?: unknown[];
      }>("post", `/staff/users/${id(userId)}/delete-owned`, { reason }),
    deletions: () =>
      call<{ user_id: string; username: string | null; after: number }[]>(
        "get",
        "/staff/deletions",
      ),
    userBadges: (userId: string) =>
      call<UserBadges>("get", `/staff/users/${id(userId)}/badges`),
    /** Owner or Leadership: a program badge without the backing record */
    giveBadgeDirectly: (userId: string, badge: string, reason: string) =>
      call<{ status: string }>(
        "post",
        `/staff/users/${id(userId)}/badges/give-directly`,
        { badge, reason },
      ),
    badge: (userId: string, give: boolean, badge: string, reason: string) =>
      call<BadgeChange>(
        "post",
        `/staff/users/${id(userId)}/badges/${give ? "grant" : "revoke"}`,
        { badge, reason },
      ),
    changeRequests: (userId: string) =>
      call<ChangeRequest[]>(
        "get",
        `/staff/users/${id(userId)}/change-requests`,
      ),
    changeRequest: (
      userId: string,
      changes: {
        display_name?: string;
        pronouns?: string;
        status_text?: string;
        bio?: string;
        remove?: string[];
      },
      reason: string,
    ) =>
      call<ChangeRequest>(
        "post",
        `/staff/users/${id(userId)}/change-requests`,
        { changes, reason },
      ),
    cancelChangeRequest: (requestId: string) =>
      call<ChangeRequest>(
        "post",
        `/staff/change-requests/${id(requestId)}/cancel`,
      ),
    /** An emailed link the person confirms: a new email, or two-factor off */
    securityRequest: (
      userId: string,
      kind: "email" | "two_factor",
      reason: string,
      newEmail?: string,
    ) =>
      call<ChangeRequest>(
        "post",
        `/staff/users/${id(userId)}/security-requests`,
        { kind, reason, new_email: newEmail ?? null },
      ),

    // safety
    cases: (filter: {
      status?: string;
      assignee?: string;
      search?: string;
      oldest?: boolean;
      before?: string;
    }) =>
      call<{ cases: SafetyCase[]; next?: string }>(
        "get",
        `/staff/safety/cases${q(filter)}`,
      ),
    caseDetails: (caseId: string) =>
      call<SafetyCaseDetails>("get", `/staff/safety/cases/${id(caseId)}`),
    caseStatus: (
      caseId: string,
      body: {
        status: SafetyStatus;
        public_note?: string;
        note?: string;
        version: number;
      },
    ) =>
      call<SafetyCase>(
        "post",
        `/staff/safety/cases/${id(caseId)}/status`,
        body,
      ),
    editCase: (
      caseId: string,
      body: {
        assignee_id?: string;
        priority?: SafetyPriority;
        duplicate_of?: string;
        legal_hold?: boolean;
        version: number;
      },
    ) => call<SafetyCase>("patch", `/staff/safety/cases/${id(caseId)}`, body),
    caseNote: (caseId: string, text: string) =>
      call<SafetyCase>("post", `/staff/safety/cases/${id(caseId)}/notes`, {
        text,
      }),
    caseAction: (caseId: string, body: ActionInput & { version: number }) =>
      call<SafetyAction>(
        "post",
        `/staff/safety/cases/${id(caseId)}/actions`,
        body,
      ),
    revokeAction: (actionId: string, reason: string) =>
      call<SafetyAction>(
        "post",
        `/staff/safety/actions/${id(actionId)}/revoke`,
        { reason },
      ),
    appeals: (status: "Pending" | "Upheld" | "Overturned" | "all") =>
      call<SafetyAppeal[]>("get", `/staff/safety/appeals${q({ status })}`),
    decideAppeal: (appealId: string, overturn: boolean, note: string) =>
      call<SafetyAppeal>("post", `/staff/safety/appeals/${id(appealId)}`, {
        overturn,
        note,
      }),
    words: () => call<PlatformWord[]>("get", "/staff/words"),
    addWord: (body: {
      pattern: string;
      category: WordCategory;
      allow: boolean;
      note?: string;
      reason: string;
    }) => call<PlatformWord>("post", "/staff/words", body),
    removeWord: (wordId: string, reason: string) =>
      call<void>("delete", `/staff/words/${id(wordId)}`, { reason }),
    checkWords: (text: string) =>
      call<{ category: WordCategory | null }>("post", "/staff/words/check", {
        text,
      }),

    // support
    tickets: (filter: {
      status?: TicketStatus;
      assigned?: string;
      category?: string;
      user?: string;
      before?: number;
      q?: string;
      priority?: TicketPriority;
    }) => call<Ticket[]>("get", `/staff/support/tickets${q(filter)}`),
    ticketCounts: () => call<TicketCounts>("get", "/staff/support/counts"),
    savedReplies: () => call<SavedReply[]>("get", "/staff/support/replies"),
    addSavedReply: (title: string, body: string) =>
      call<SavedReply>("post", "/staff/support/replies", { title, body }),
    editSavedReply: (replyId: string, title: string, body: string) =>
      call<SavedReply>("post", `/staff/support/replies/${id(replyId)}`, {
        title,
        body,
      }),
    removeSavedReply: (replyId: string) =>
      call<void>("delete", `/staff/support/replies/${id(replyId)}`, {}),
    ticket: (ticketId: string) =>
      call<Ticket>("get", `/staff/support/tickets/${id(ticketId)}`),
    replyTicket: (
      ticketId: string,
      body: string,
      internal: boolean,
      close: boolean,
      attachments?: string[],
    ) =>
      call<Ticket>("post", `/staff/support/tickets/${id(ticketId)}/messages`, {
        body,
        internal,
        close,
        ...(attachments?.length ? { attachments } : {}),
      }),
    changeTicket: (
      ticketId: string,
      action:
        | "assign"
        | "unassign"
        | "close"
        | "reopen"
        | "priority"
        | "category",
      to?: string,
    ) =>
      call<Ticket>("post", `/staff/support/tickets/${id(ticketId)}`, {
        action,
        to: to ?? null,
      }),
    notices: (user?: string) =>
      call<Notice[]>("get", `/staff/notices${q({ user })}`),
    sendNotice: (body: NoticeInput) =>
      call<Notice>("post", "/staff/notices", body),
    withdrawNotice: (noticeId: string, reason: string) =>
      call<void>("post", `/staff/notices/${id(noticeId)}/withdraw`, { reason }),
    policies: () => call<PolicyChange[]>("get", "/staff/policies"),
    addPolicy: (messages: Langs, url: string, effectiveInDays: number) =>
      call<PolicyChange>("post", "/staff/policies", {
        messages,
        url,
        effective_in_days: effectiveInDays,
      }),
    withdrawPolicy: (policyId: string, reason: string) =>
      call<void>("post", `/staff/policies/${id(policyId)}/withdraw`, {
        reason,
      }),
    bugs: (security: boolean, status?: string) =>
      call<BugReview[]>("get", `/staff/bugs${q({ security, status })}`),
    bug: (bugId: string) => call<BugReview>("get", `/staff/bugs/${id(bugId)}`),
    reviewBug: (
      bugId: string,
      action: BugAction,
      updatedAt: number,
      note?: string,
      severity?: string,
      duplicateOf?: string,
    ) =>
      call<BugReview>("post", `/staff/bugs/${id(bugId)}/review`, {
        action,
        updated_at: updatedAt,
        note: note || null,
        severity: severity || null,
        duplicate_of: duplicateOf || null,
      }),

    // player teams
    teams: (search?: string, after?: string) =>
      call<{ teams: StaffTeam[]; next: string | null }>(
        "get",
        `/staff/teams${q({ q: search, after })}`,
      ),
    team: (teamId: string) =>
      call<{ team: StaffTeam; members: StaffTeamMember[] }>(
        "get",
        `/staff/teams/${id(teamId)}`,
      ),
    teamAction: (
      teamId: string,
      action: TeamAction,
      reason: string,
      rename?: { name: string; tag?: string },
    ) =>
      call<{ id: string; deleted: boolean; team?: StaffTeam }>(
        "post",
        `/staff/teams/${id(teamId)}/actions`,
        { action, reason, ...(rename ?? {}) },
      ),

    // plugins
    plugins: (filter: { status?: string; q?: string; reported?: boolean }) =>
      call<PluginRow[]>("get", `/staff/plugins${q(filter)}`),
    pluginQueue: () => call<PluginReviewItem[]>("get", "/staff/plugins/review"),
    decidePlugin: (
      targetId: string,
      action: PluginDecision,
      options: {
        reason?: string;
        verify_publisher?: boolean;
        acknowledge_high_risk?: boolean;
      } = {},
    ) =>
      call<unknown>("post", `/staff/plugins/review/${id(targetId)}`, {
        action,
        reason: options.reason || null,
        verify_publisher: !!options.verify_publisher,
        acknowledge_high_risk: !!options.acknowledge_high_risk,
      }),

    // beta program
    betaFeatures: () => call<BetaFeature[]>("get", "/staff/beta/features"),
    saveBetaFeature: (feature: {
      id: string;
      name: string;
      description?: string | null;
      enabled: boolean;
      all_testers: boolean;
    }) =>
      call<BetaFeature>("post", "/staff/beta/features", {
        ...feature,
        description: feature.description || null,
      }),
    betaMembers: (status?: BetaStatus) =>
      call<BetaMember[]>("get", `/staff/beta/members${q({ status })}`),
    betaMember: (
      user: string,
      action: BetaMemberAction,
      features?: string[],
      note?: string,
    ) =>
      call<BetaMember>("post", "/staff/beta/members", {
        user,
        action,
        features: features ?? null,
        note: note || null,
      }),

    // servers
    servers: (search?: string, before?: string) =>
      call<ServerRow[]>("get", `/staff/servers${q({ q: search, before })}`),
    server: (serverId: string) =>
      call<ServerDetail>("get", `/staff/servers/${id(serverId)}`),
    serverInvites: (serverId: string) =>
      call<ServerInvite[]>("get", `/staff/servers/${id(serverId)}/invites`),
    serverCensus: (serverId: string) =>
      call<ServerCensus>("get", `/staff/servers/${id(serverId)}/census`),
    serverReports: (serverId: string) =>
      call<CaseRow[]>("get", `/staff/servers/${id(serverId)}/reports`),
    userOverview: (userId: string) =>
      call<UserOverview>("get", `/staff/users/${id(userId)}/overview`),
    /** Owner only: a new server for `owner` */
    createServer: (
      name: string,
      owner: string,
      reason: string,
      description?: string,
    ) =>
      call<{ id: string; name: string; owner: string }>(
        "post",
        "/staff/servers/create",
        {
          name,
          owner,
          reason,
          ...(description ? { description } : {}),
        },
      ),
    editServer: (
      serverId: string,
      reason: string,
      edit: {
        name?: string;
        description?: string;
        clear_icon?: boolean;
        clear_banner?: boolean;
        /** File ids uploaded by this staff member (tags icons, banners) */
        icon?: string;
        banner?: string;
      },
    ) =>
      call<ServerDetail>("post", `/staff/servers/${id(serverId)}/edit`, {
        reason,
        ...edit,
      }),
    serverMembers: (
      serverId: string,
      filter: { q?: string; after?: string; limit?: number },
    ) =>
      call<ServerMember[]>(
        "get",
        `/staff/servers/${id(serverId)}/members${q(filter)}`,
      ),
    serverRoles: (serverId: string) =>
      call<ServerRole[]>("get", `/staff/servers/${id(serverId)}/roles`),
    editChannel: (
      serverId: string,
      channelId: string,
      reason: string,
      edit: { name?: string; description?: string; nsfw?: boolean },
    ) =>
      call<unknown>(
        "post",
        `/staff/servers/${id(serverId)}/channels/${id(channelId)}/edit`,
        { reason, ...edit },
      ),
    deleteChannel: (serverId: string, channelId: string, reason: string) =>
      call<void>(
        "post",
        `/staff/servers/${id(serverId)}/channels/${id(channelId)}/delete`,
        { reason },
      ),
    editRole: (
      serverId: string,
      roleId: string,
      reason: string,
      /** colour "" removes it */
      edit: { name?: string; colour?: string },
    ) =>
      call<unknown>(
        "post",
        `/staff/servers/${id(serverId)}/roles/${id(roleId)}/edit`,
        { reason, ...edit },
      ),
    serverAction: (
      serverId: string,
      action: ServerAction,
      reason: string,
      to?: string,
    ) =>
      call<{
        id: string;
        owner: string;
        flags: number | null;
        nsfw: boolean;
        deleted: boolean;
      }>("post", `/staff/servers/${id(serverId)}/actions`, {
        action,
        reason,
        to: to ?? null,
      }),

    // bots
    bots: (search?: string) =>
      call<BotRow[]>("get", `/staff/bots${q({ q: search })}`),
    bot: (botId: string) => call<BotDetail>("get", `/staff/bots/${id(botId)}`),
    editBot: (botId: string, reason: string, edit: BotEdit) =>
      call<BotDetail>("post", `/staff/bots/${id(botId)}/edit`, {
        reason,
        ...edit,
      }),
    disableBot: (
      botId: string,
      category: SafetyCategory,
      publicReason: string,
    ) =>
      call<SafetyAction>("post", `/staff/bots/${id(botId)}/disable`, {
        category,
        public_reason: publicReason,
      }),
    verifications: (status: string) =>
      call<VerificationEntry[]>(
        "get",
        `/staff/bot-verifications${q({ status })}`,
      ),
    decideVerification: (
      requestId: string,
      approve: boolean,
      changes: boolean,
      note: string,
    ) =>
      call<Verification>("post", `/staff/bot-verifications/${id(requestId)}`, {
        approve,
        changes,
        note: note || null,
      }),
    unverifyBot: (botId: string, reason: string) =>
      call<void>("post", `/staff/bots/${id(botId)}/unverify`, { reason }),
    deleteBot: (botId: string, reason: string) =>
      call<unknown>("post", `/staff/bots/${id(botId)}/delete`, { reason }),

    // discover
    discover: () => call<DiscoverEntry[]>("get", "/staff/discover/requests"),
    discoverListed: (query?: string) =>
      call<DiscoverListed[]>(
        "get",
        `/staff/discover/listed${q({ q: query || undefined })}`,
      ),
    discoverDetail: (kind: "server" | "bot", targetId: string) =>
      call<DiscoverDetail>(
        "get",
        `/staff/discover/requests/${kind}/${id(targetId)}`,
      ),

    monthly: (months = 12) =>
      call<MonthCount[]>("get", `/staff/stats/monthly${q({ months })}`),
    services: () => call<ServicesHealth>("get", "/staff/health/services"),
    metrics: () => call<ApiMetrics>("get", "/staff/operations/metrics"),

    daily: (metric: "users" | "servers" | "messages", days = 30) =>
      call<{ day: string; start: number; count: number }[]>(
        "get",
        `/staff/stats/daily${q({ metric, days })}`,
      ),

    // emails (owner and founder)
    emailTemplates: () =>
      call<EmailTemplate[]>("get", "/staff/emails/templates"),
    emailLog: (filter: { kind?: EmailKind; before?: number; limit?: number }) =>
      call<EmailLogEntry[]>("get", `/staff/emails/log${q(filter)}`),
    emailStatus: () => call<EmailStatus>("get", "/staff/emails/status"),
    decideDiscover: (
      kind: "server" | "bot",
      targetId: string,
      body: {
        decision?: DiscoverDecision;
        reason?: string;
        featured?: boolean;
      },
    ) =>
      call<void>(
        "post",
        `/staff/discover/requests/${kind}/${id(targetId)}`,
        body,
      ),

    // designs
    reviewQueue: () => call<ReviewQueue>("get", "/staff/designs/review"),
    designFile: (designId: string, pending: boolean) =>
      api.blob(`/staff/designs/review/${id(designId)}/file${q({ pending })}`),
    decideDesign: (
      designId: string,
      action: "approve" | "reject" | "suspend",
      reason: string,
      version: number,
    ) =>
      call<CommunityItem>("post", `/staff/designs/review/${id(designId)}`, {
        action,
        reason: reason || null,
        version,
      }),
    designs: (filter: {
      status?: string;
      kind?: string;
      q?: string;
      reported?: boolean;
    }) => call<DesignRow[]>("get", `/staff/designs${q(filter)}`),
    creators: (search?: string) =>
      call<CreatorRecord[]>("get", `/staff/creators${q({ q: search })}`),
    changeCreator: (
      userId: string,
      action: "grant" | "suspend" | "revoke" | "reinstate",
      reason: string,
    ) =>
      call<CreatorRecord>("post", `/staff/creators/${id(userId)}`, {
        action,
        reason,
      }),

    // badges
    catalogue: () => call<BadgeInfo[]>("get", "/staff/badges/catalogue"),
    badgeRequests: () => call<BadgeRequest[]>("get", "/staff/badges/requests"),
    approveBadgeRequest: (requestId: string) =>
      call<BadgeChange>(
        "post",
        `/staff/badges/requests/${id(requestId)}/approve`,
      ),
    refuseBadgeRequest: (requestId: string) =>
      call<BadgeRequest>(
        "post",
        `/staff/badges/requests/${id(requestId)}/refuse`,
      ),
    communityChecks: (status?: string) =>
      call<CommunityCheck[]>("get", `/staff/badges/community${q({ status })}`),
    decideCommunity: (serverId: string, release: boolean, reason: string) =>
      call<CommunityCheck>(
        "post",
        `/staff/badges/community/${id(serverId)}/${release ? "release" : "refuse"}`,
        { reason },
      ),
    applications: (status?: string) =>
      call<ApplicationRow[]>(
        "get",
        `/staff/badges/applications${q({ status })}`,
      ),
    application: (appId: string) =>
      call<ApplicationDetail>("get", `/staff/badges/applications/${id(appId)}`),
    takeApplication: (appId: string) =>
      call<ApplicationDetail>(
        "post",
        `/staff/badges/applications/${id(appId)}/take`,
      ),
    decideApplication: (
      appId: string,
      decision: "approve" | "refuse" | "more_info",
      reasons: string[],
      note: string,
    ) =>
      call<ApplicationDetail>(
        "post",
        `/staff/badges/applications/${id(appId)}/decide`,
        { decision, reasons, note: note || null },
      ),

    // audit and security
    audit: (filter: {
      before?: number;
      actor?: string;
      target?: string;
      limit?: number;
    }) => call<AuditEntry[]>("get", `/staff/audit${q(filter)}`),
    verifyAudit: () =>
      call<{
        checked: number;
        from_seq: number;
        ok: boolean;
        first_bad_seq: number | null;
      }>("get", "/staff/audit/verify"),
    security: () => call<SecurityOverview>("get", "/staff/security"),

    // billing
    billingSummary: () => call<BillingSummary>("get", "/staff/billing/summary"),
    orders: (filter: { status?: string; member?: string; failed?: boolean }) =>
      call<AdminOrder[]>("get", `/staff/billing/orders${q(filter)}`),
    webhooks: () => call<WebhookEvent[]>("get", "/staff/billing/webhooks"),
    billingIssues: () =>
      call<ReconciliationIssue[]>("get", "/staff/billing/issues"),
    refund: (orderId: string, reason: string, amount?: number) =>
      call<AdminOrder>("post", `/staff/billing/orders/${id(orderId)}/refund`, {
        reason,
        amount: amount ?? null,
      }),
    deliver: (orderId: string) =>
      call<AdminOrder>("post", `/staff/billing/orders/${id(orderId)}/deliver`),
    retryWebhook: (eventId: string) =>
      call<WebhookEvent>(
        "post",
        `/staff/billing/webhooks/${id(eventId)}/retry`,
      ),
    reconcile: () =>
      call<ReconciliationIssue[]>("post", "/staff/billing/reconcile"),
    order: (orderId: string) =>
      call<AdminOrder>("get", `/staff/billing/orders/${id(orderId)}`),
    billingAudit: (filter: {
      order?: string;
      member?: string;
      limit?: number;
    }) => call<BillingAuditEntry[]>("get", `/staff/billing/audit${q(filter)}`),
    grantPlus: (user: string, days: number, reason: string) =>
      call<BillingOverview>("post", "/staff/billing/grants", {
        user,
        days,
        reason,
      }),
    grantFeathers: (grant: {
      user?: string;
      server?: string;
      count: number;
      days: number;
      reason: string;
    }) =>
      call<BillingOverview>("post", "/staff/billing/grants/feathers", {
        user: grant.user || null,
        server: grant.server || null,
        count: grant.count,
        days: grant.days,
        reason: grant.reason,
      }),
    priceRegions: () => call<PriceRegions>("get", "/staff/billing/prices"),
    /** `tier` left out: back to the tier that comes with the code */
    setPriceRegion: (country: string, tier: number | null, reason: string) =>
      call<PriceRegionView>("put", `/staff/billing/prices/${id(country)}`, {
        tier,
        reason,
      }),
    /** `grant` left out: the given Plus ends */
    endGrant: (user: string, reason: string, grant?: string) =>
      call<BillingOverview>("post", "/staff/billing/grants/end", {
        user,
        grant: grant || null,
        reason,
      }),
  };
}

export type StaffApi = ReturnType<typeof staffApi>;
