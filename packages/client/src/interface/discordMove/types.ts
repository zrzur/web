import type { API } from "@zrzur/sdk/solid";

/**
 * What the server answers for "Move your server from Discord" (proposal
 * 0047, API contract v1.3). The released SDK does not have these routes yet;
 * once it does, these types can come from its `API` namespace.
 */

export type DiscordAnnounceChannel = {
  id: string;
  name: string;
  /** @description `text` or `announcement` */
  kind: string;
  category?: string | null;
};

export type DataDiscordMoveBuild = {
  name: string;
  structure: API.DataServerStructure;
  groups?: DiscordMoveChoice | null;
  /**
   * @default {
   *       "emoji": [],
   *       "stickers": [],
   *       "events": []
   *     }
   */
  skip?: DiscordMoveSkip;
  /** @default true */
  carry_over?: boolean;
  /**
   * @description Role keys never carried over
   * @default []
   */
  no_carry?: string[];
  /**
   * @description Moderation role keys the owner carries over all the same (they are off by default). Held-back roles never carry.
   * @default []
   */
  carry?: string[];
  /** @description An empty server of the owner to build into */
  into?: string | null;
};

export type DiscordMoveSkip = {
  /** @default [] */
  emoji?: string[];
  /** @default [] */
  stickers?: string[];
  /** @default [] */
  events?: string[];
};

export type DiscordMoveChoice = {
  /** @default true */
  look?: boolean;
  /** @default true */
  emoji?: boolean;
  /** @default true */
  stickers?: boolean;
  /** @default true */
  welcome?: boolean;
  /** @default true */
  safety?: boolean;
  /** @default true */
  events?: boolean;
};

export type DiscordRolesSettings = {
  moved: boolean;
  verified_owner: boolean;
  guild_name: string;
  carry_over: boolean;
  /**
   * Format: date-time
   * @description When carry-over ends (30 days after the move unless the owner changed it); nothing is given after that
   */
  carry_until: string;
  /** @description Carry-over is on and its end has not come yet */
  carry_open: boolean;
  roles: DiscordCarryRole[];
};

export type DiscordCarryRole = {
  role: string;
  name: string;
  carry: boolean;
  held_back: boolean;
  /**
   * @description Can moderate at the source: off unless the owner switched it on
   * @default false
   */
  moderation?: boolean;
};

export type DiscordMoveCreated = {
  move: DiscordMove;
  bot_url: string;
};

export type DiscordMove = {
  _id: string;
  guild_id: string;
  guild_name: string;
  guild_icon_url?: string | null;
  role: DiscordGuildRole;
  manage_server: boolean;
  state: DiscordMoveState;
  phase?: string | null;
  /**
   * @default {
   *       "done": 0,
   *       "total": 0
   *     }
   */
  progress?: DiscordMoveProgress;
  error?: DiscordMoveError | null;
  /** @description The Zrzur server, once the structure is built */
  server?: string | null;
  created_at: string;
  updated_at: string;
  /** @description The bot is (as far as Zrzur knows) still in the Discord server */
  bot_in_guild: boolean;
  preview?: DiscordMovePreview | null;
  result?: DiscordMoveResult | null;
};

export type DiscordMovePreview = {
  name: string;
  structure: API.DataServerStructure;
  report: API.ImportReport;
  groups: DiscordMoveGroups;
  /** @description `emoji_over_limit`, `stickers_over_limit`, `lottie_stickers_skipped`, `automod_needs_manage_server`, `welcome_screen_not_readable`, `stage_channels_as_voice`, `member_overwrites_dropped`, `held_back_roles`, `moderation_roles_off` */
  warnings: string[];
};

export type DiscordMoveGroups = {
  channels: DiscordMoveGroup;
  roles: DiscordMoveGroup;
  emoji: DiscordMoveGroup;
  stickers: DiscordMoveGroup;
  look: DiscordMoveLook;
  welcome: DiscordMoveWelcome;
  safety: DiscordMoveSafety;
  events: DiscordMoveGroup;
};

export type DiscordMoveLook = {
  icon: boolean;
  banner: boolean;
  description: boolean;
};

export type DiscordMoveGroup = {
  /**
   * Format: uint32
   * @description How many the source has
   */
  count: number;
  /**
   * Format: uint32
   * @description How many fit this server's limits (emoji, stickers)
   */
  fits?: number | null;
  /** @default [] */
  items?: DiscordMoveItem[];
};

export type DiscordMoveItem = {
  /** @description Channel and role items: the layout key (`c…`, `r…`); others: the Discord id */
  id: string;
  name: string;
  /** @description Channels: `text`, `announcement`, `voice`, `stage`, `forum`; emoji: `animated` or `still`; stickers: `png`, `apng`, `gif` */
  kind?: string | null;
  /** @description Roles: holds control of the server at the source (never carried) */
  held_back?: boolean;
  /** @description Roles: can moderate at the source (kick, ban, timeout, manage channels or messages, mute/deafen/move members, mention everyone, or a control right). Not carried over unless the owner says so. */
  moderation?: boolean;
  /** @description Events: when it starts */
  starts_at?: string | null;
};

export type DiscordMoveSafety = {
  /** Format: uint32 */
  automod_rules: number;
  /** @description They could be read (needs Manage Server) */
  read: boolean;
};

export type DiscordMoveWelcome = {
  /** @description Layout key of the rules channel */
  rules_channel?: string | null;
  welcome_screen: boolean;
  /** Format: uint32 */
  onboarding_questions: number;
};

export type DiscordMoveState =
  | "awaiting_bot"
  | "queued"
  | "reading"
  | "preview_ready"
  | "building"
  | "announcing"
  | "done"
  | "failed"
  | "cancelled";
export type DiscordMoveResult = {
  server: string;
  /** Format: uint32 */
  emoji: number;
  /** Format: uint32 */
  stickers: number;
  /** Format: uint32 */
  events: number;
  /** Format: uint32 */
  automod_rules: number;
  /** @default [] */
  skipped?: DiscordMoveSkipped[];
};

export type DiscordMoveSkipped = {
  /** @description `emoji`, `sticker`, `icon`, `banner`, `event`, `automod` */
  kind: string;
  id: string;
  name: string;
  /** @description `too_large`, `refused`, `not_an_image`, `over_limit`, `unavailable` */
  reason: string;
};

export type DiscordMoveError = {
  /** @description `discord_unavailable`, `discord_forbidden`, `bot_removed`, `rate_limited`, `server_limit`, `server_creation_limit`, `build_failed`, `expired`, `internal` */
  code: string;
  /** @description Resume can carry on from where it stopped */
  resumable: boolean;
  /**
   * Format: int64
   * @description `server_creation_limit`: when a new server may be made again (milliseconds since the epoch), so resume works from then
   */
  resets_at?: number | null;
};

export type DiscordMoveProgress = {
  /** Format: uint32 */
  done: number;
  /** Format: uint32 */
  total: number;
};

export type DiscordGuildRole = "owner" | "admin";
export type DataDiscordRolesEdit = {
  carry_over?: boolean | null;
  /**
   * Format: uint32
   * @description Carry-over ends this many days from now (0 ends it now, at most 90)
   */
  carry_days?: number | null;
  /** @default {} */
  roles?: {
    [key: string]: boolean;
  };
};

export type DiscordMoveLink = {
  discord_user: DiscordUserSummary;
  guilds: DiscordGuildChoice[];
  /**
   * Format: uint32
   * @description Servers left out: neither owner nor administrator there
   */
  hidden: number;
};

export type DiscordUserSummary = {
  id: string;
  name: string;
};

export type DiscordGuildChoice = {
  id: string;
  name: string;
  icon_url?: string | null;
  role: DiscordGuildRole;
};

export type DiscordCarriedServer = {
  /** @description Zrzur server id */
  server: string;
  server_name: string;
  /** @description Name of the Discord server it was moved from */
  guild_name: string;
  /** @description The owner has carry-over on and its end has not come (off: nothing is given any more) */
  carry_over: boolean;
  /**
   * Format: date-time
   * @description When carry-over ends
   */
  carry_until: string;
  /** @description The member is in the server */
  member: boolean;
  roles: DiscordCarriedRole[];
};

export type DiscordCarriedRole = {
  /** @description Zrzur role id */
  id: string;
  name: string;
  /** @description The member has it now (false: given when they join) */
  given: boolean;
};
