/**
 * Activities of a voice room or a chat, in the shapes the server says them.
 * Kept here: the SDK does not know them yet.
 */

/** "Watch together", our own drawing game, or the activity of a bot */
export type ActivityKind = "watch" | "draw" | "app";

export type ActivityPermission =
  | "voice.read"
  | "place.read"
  | "presence.write"
  | "friends.read";

export const PERMISSIONS: readonly ActivityPermission[] = [
  "voice.read",
  "place.read",
  "presence.write",
  "friends.read",
];

export type WatchItem = {
  _id: string;
  source: "youtube" | "file";
  /** a video id, or `<file id>/<name>` */
  media: string;
  title?: string | null;
  added_by: string;
};

export type WatchState = {
  current?: WatchItem | null;
  next?: WatchItem[];
  playing: boolean;
  position_ms: number;
  /** when that was so, by the server's clock */
  at: number;
  host_only?: boolean;
};

/** A file of the file server, as far as it is needed to show it */
export type FileRef = { _id: string; tag?: string } & Record<string, unknown>;

/** A person of an activity by the number its page knows */
export type KnownAs = { id: string; name: string; voice?: boolean };

export type ActivityApp = {
  app_id: string;
  name: string;
  icon?: FileRef | null;
  colour?: string | null;
  developer?: string;
  cover?: FileRef | null;
  server?: string | null;
  /** of a private chat: the number its developer knows */
  room?: string | null;
  max_people?: number;
  test?: boolean;
  /** only told to those who are in it */
  known_as?: Record<string, KnownAs>;
};

export type RoomActivity = {
  _id: string;
  kind: ActivityKind;
  /** missing: a voice room */
  place?: "chat" | "private" | null;
  ends_at?: number | null;
  host: string;
  people: string[];
  revision: number;
  watch?: WatchState | null;
  app?: ActivityApp | null;
};

export type RoomActivityInfo = {
  available?: ActivityKind[];
  activity?: RoomActivity | null;
  tests?: RoomActivity[];
  /** the page to open, after joining our own game */
  open?: string | null;
  now: number;
};

export type AppCard = {
  app_id: string;
  name: string;
  developer?: string;
  description?: string;
  cover?: FileRef | null;
  icon?: FileRef | null;
  colour?: string | null;
  preview?: FileRef | null;
  kind?: string | null;
  tags?: string[];
  min_people?: number | null;
  max_people?: number;
  purchases?: boolean;
  places?: string[];
  platforms?: string[];
  age?: "all" | "sixteen" | "adult";
  permissions?: { id: ActivityPermission; reason: string }[];
  terms_of_service_url?: string;
  privacy_policy_url?: string;
  support_url?: string;
  test?: boolean;
  can_test?: boolean;
  installed?: boolean;
};

/** Something paid for in the list: an activity, or a thing in a shop */
export type AppAd = {
  _id: string;
  advertiser: string;
  payer?: string | null;
} & (
  | { kind: "activity"; app: AppCard }
  | {
      kind: "outside";
      name: string;
      line?: string;
      text?: string;
      icon?: FileRef | null;
      cover?: FileRef | null;
      colour?: string | null;
      tags?: string[];
      shop?: string;
      url: string;
      host?: string;
    }
);

export type AppShelf = {
  place?: string | null;
  can_start?: boolean;
  ours?: ActivityKind[];
  apps?: AppCard[];
  testing?: AppCard[];
  activity?: RoomActivity | null;
  tests?: RoomActivity[];
  ads?: AppAd[];
};

export type AppAllowed = {
  app_id: string;
  test?: boolean;
  name?: string;
  developer?: string;
  allowed?: ActivityPermission[];
  /** what was asked when the person answered */
  asked?: ActivityPermission[] | null;
  signed_in?: string[];
};

export type StartData = {
  consents?: ActivityPermission[];
  join?: string;
  platform: "web";
  lang?: string;
  custom_id?: string;
  referrer_id?: string;
  test?: boolean;
};

export type Opened = {
  result: "opened";
  session: RoomActivity;
  open: string;
  launch_token: string;
  /** the person's number in it */
  person: string;
  referrer?: string | null;
  referrer_id?: string | null;
  allowed?: ActivityPermission[];
};

export type Started =
  | Opened
  | {
      result: "consent_needed";
      app: AppCard;
      allowed?: ActivityPermission[];
    };

export type LinkCard = {
  app: AppCard;
  link: {
    _id: string;
    title: string;
    description?: string;
    picture?: FileRef | null;
    custom_id?: string | null;
  };
};
