/**
 * A private call (a DM or a group) that only this account is still in ends
 * by itself after a while: someone who left the other side, or a call
 * answered and then left, must not keep the call open for ever. Server
 * voice channels are places people stay in, and never end like this.
 */

/** How long a private call stays open with nobody else in it */
export const ALONE_CALL_MS = 3 * 60 * 1000;

/** Whether a call in a channel of this type ends when left alone */
export function endsWhenAlone(channelType: string | undefined): boolean {
  return channelType === "DirectMessage" || channelType === "Group";
}
