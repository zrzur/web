import type { Channel, Client } from "@zrzur/sdk/solid";

/**
 * Whether a still of a screen in this channel may be shown: only to someone
 * who could walk in. A locked room (Connect taken away) shows nothing of
 * what is shared in it to the people outside (owner, 2026-11-30: anyone
 * could hover a locked room and see the screen). The server refuses it the
 * same way; this keeps the app from asking.
 */
export function mayPreviewStream(channel: Channel, inside: boolean) {
  return inside || channel.havePermission("Connect");
}

/**
 * Hovering (or focusing) someone who shares their screen shows a still of
 * it. The row is read when the event comes (it is gone by the time the card
 * has loaded); a pointer that left meanwhile shows nothing.
 */
export function streamPreviewHover(who: {
  sharing: () => boolean;
  client: () => Client;
  channel: () => Channel;
  userId: () => string;
  name: () => string;
  /** you are in this call yourself */
  inside?: () => boolean;
}) {
  let hovering = false;
  let hide: (() => void) | undefined;
  return {
    enter(event: Event) {
      const row = event.currentTarget as HTMLElement;
      hovering = true;
      if (!who.sharing()) return;
      if (!mayPreviewStream(who.channel(), who.inside?.() ?? false)) return;
      return import("./StreamPreviewCard").then((card) => {
        if (hovering)
          hide = card.show(
            row,
            who.client(),
            who.channel(),
            who.userId(),
            who.name(),
          );
      });
    },
    leave() {
      hovering = false;
    },
    /** The row is gone: take its card with it */
    dispose() {
      hide?.();
    },
  };
}
