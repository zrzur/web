/** The boxes of this part (modals/ActivityModal.tsx) and what they answer */
import type { Came } from "./known";
import type { InviteLink } from "./links";
import type { ActivityPermission, AppCard } from "./types";

export type BoxView =
  /** everything that may be opened in this room or chat */
  | { view: "shelf"; channel: string }
  /** one of them, from a link */
  | { view: "card"; channel?: string; card: AppCard; came: Came }
  /** what runs in a room, from the address the app was opened with */
  | { view: "room"; link: InviteLink }
  /** who made it, what it sees, what it asks for: before anything opens */
  | {
      view: "start";
      channel: string;
      card: AppCard;
      asks: { id: ActivityPermission; on: boolean }[];
      /** the answers are sent; else those given before hold */
      asking: boolean;
      join?: string;
      came: Came;
    }
  | {
      view: "permissions";
      channel: string;
      app: string;
      session: string;
      permissions: ActivityPermission[];
    }
  | {
      view: "sign_in";
      channel: string;
      app: string;
      session: string;
      scopes: string[];
      challenge: string | null;
    }
  | { view: "link"; url: string }
  | { view: "picture"; name: string }
  | {
      view: "share";
      what: "invite" | "picture";
      words: string | null;
      /** the app's own link, after the words */
      link?: string;
      /** a picture made anew by the app (pictures.ts) */
      picture?: string;
      /** whose words these are */
      by?: string;
    }
  | { view: "watch_note"; starts: boolean };

export type BoxAnswers = {
  shelf: never;
  card: never;
  room: never;
  start: never;
  permissions: ActivityPermission[];
  sign_in: string;
  link: true;
  picture: string;
  share: true;
  watch_note: true;
};
