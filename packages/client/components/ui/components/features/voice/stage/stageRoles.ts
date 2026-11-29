import type { StageState } from "@revolt/rtc/voiceExtrasStore";

/** Where someone is on a stage */
export type StageRole = "speaker" | "hand" | "audience";

/**
 * Split the people in a stage call into speakers, raised hands and the rest
 * of the audience. Speakers and hands come from the stage state (only those
 * still in the call), the audience is everyone else in the call.
 * @param state Stage state
 * @param inCall Ids of everyone in the call
 * @param me Your id
 */
export function stageRoles(state: StageState, inCall: string[], me: string) {
  const present = new Set(inCall);
  // you are in the call as soon as you joined, even before the roster says so
  if (me) present.add(me);
  const speakers = state.speakers.filter((id) => present.has(id));
  const hands = state.hands.filter(
    (id) => present.has(id) && !speakers.includes(id),
  );
  const taken = new Set([...speakers, ...hands]);
  const audience = [...present].filter((id) => !taken.has(id));
  const mine: StageRole = speakers.includes(me)
    ? "speaker"
    : hands.includes(me)
      ? "hand"
      : "audience";
  return { speakers, hands, audience, mine };
}

/**
 * Whether you may act on someone on a stage (give them the floor, send them
 * back, lower their hand): the server's own rule (stage.rs, assert_outranks),
 * so the panel never offers a button the server refuses. Yourself always;
 * the owner acts on anyone, nobody on the owner; else only someone of a
 * lower rank. A rank not known here (member not loaded yet) is left to the
 * server.
 * @param ownerId The server's owner, none outside a server
 * @param me Your id
 * @param target Who you act on
 * @param ranking A member's rank (lower is higher up), undefined if unknown
 */
export function mayActOn(
  ownerId: string | undefined,
  me: string,
  target: string,
  ranking: (id: string) => number | undefined,
) {
  if (target === me || ownerId === undefined || ownerId === me) return true;
  if (ownerId === target) return false;
  const ours = ranking(me);
  const theirs = ranking(target);
  if (ours === undefined || theirs === undefined) return true;
  return theirs > ours;
}
