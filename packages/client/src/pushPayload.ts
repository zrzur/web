/**
 * What a push says, read for the service worker (serviceWorker.ts). Kept
 * apart so tests can read pushes without a worker.
 */

interface ChannelPartial {
  channel_type: string;
  name?: string;
}

export interface StoatPushNotification {
  title?: string;
  author?: string;
  body: string;
  icon?: string;
  channel?: ChannelPartial;
  url?: string;
  /** Usually the channel id */
  tag?: string;
  /** A picture sent with the message */
  image?: string;
  /** When it was sent (ms) */
  timestamp?: number;
  /** Shown even over an open page (a test from Settings) */
  always?: boolean;
}

/**
 * The push's words, whatever came: every push must show something (a push
 * that shows nothing makes the browser show its own line, and Safari stops
 * sending to the site). An empty or broken one used to show nothing (owner,
 * 2026-11-29). Older servers sent the whole message without a title: the
 * title is made from the author and the channel then.
 */
export function readPush(text: string | undefined): StoatPushNotification {
  let push: StoatPushNotification;
  try {
    push = text ? (JSON.parse(text) as StoatPushNotification) : { body: "" };
  } catch {
    push = { body: "" };
  }
  if (typeof push !== "object" || push === null) push = { body: "" };
  if (typeof push.body !== "string") push.body = "";

  if (!push.title) {
    if (push.channel) {
      push.title =
        push.channel.channel_type === "DirectMessage"
          ? push.author || "Zrzur"
          : `${push.author} in ${push.channel.name}`;
    } else {
      push.title = "Zrzur";
    }
  }
  return push;
}
