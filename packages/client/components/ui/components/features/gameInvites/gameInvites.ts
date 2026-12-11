/**
 * Invites to play and Ask to Join (proposal 0031, P7-08). The server keeps
 * a game's join secret out of every message; Join asks for it and hands it
 * to the desktop app, which passes it to the game or starts the game. The
 * browser can only meet people in voice.
 */
import type { API, Client } from "@zrzur/sdk/solid";

import { desktopActivity } from "@revolt/client/ActivityWorker";

export type GameRef = API.GameRef;
export type GameJoin = API.GameJoin;
export type GameJoinRequest = API.GameJoinRequest;
export type MessageGameInvite = API.MessageGameInvite;

/** What pressing Join led to */
export type JoinOutcome =
  /** The running game got the join secret */
  | "sent"
  /** The game is starting and gets the secret when it connects */
  | "launched"
  /** Only voice: no game to hand anything to here */
  | "voice"
  /** Nothing to do on this device */
  | "unavailable";

/** Ask the server where an invite leads (members of its chat only) */
export function joinInvite(
  client: Client,
  inviteId: string,
): Promise<GameJoin> {
  return client.api.post(`/game-invites/${inviteId as ""}/join`);
}

/** Ask the person playing to let you in */
export function askToJoin(
  client: Client,
  userId: string,
): Promise<GameJoinRequest> {
  return client.api.post(`/game-invites/requests/${userId as ""}`);
}

/**
 * Answer a request to join your game. Accepting hands over your game's join
 * secret, read from the desktop app at that moment.
 */
export async function answerJoinRequest(
  client: Client,
  request: GameJoinRequest,
  accept: boolean,
): Promise<void> {
  if (!accept) {
    await client.api.post(
      `/game-invites/requests/${request._id as ""}/decline`,
    );
    return;
  }
  const secret = await ownJoinSecret(request.game.application_id);
  await client.api.post(`/game-invites/requests/${request._id as ""}/accept`, {
    ...(secret ? { secret } : {}),
  });
}

/** Your own game's join secret, when the desktop app has one */
export async function ownJoinSecret(
  applicationId: string | null | undefined,
): Promise<string | undefined> {
  const bridge = desktopActivity();
  if (!applicationId || !bridge?.joinSecret) return undefined;
  try {
    return (await bridge.joinSecret(applicationId)) ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * Go where a join leads: the game through the desktop app when it can
 * (hand over the secret, or start a Steam game from Zrzur's list), else
 * voice when there is a channel to meet in
 */
export async function followJoin(join: GameJoin): Promise<JoinOutcome> {
  const bridge = desktopActivity();
  if (bridge?.join) {
    try {
      const answer = await bridge.join({
        applicationId: join.game.application_id ?? undefined,
        gameId: join.game.game_id ?? undefined,
        name: join.game.name,
        secret: join.secret ?? undefined,
      });
      if (answer === "sent" || answer === "launched") return answer;
    } catch {
      // the desktop app could not do it: voice is still there
    }
  }
  return join.voice_channel ? "voice" : "unavailable";
}

/** Whether an invite can no longer be used */
export function inviteExpired(
  invite: Pick<MessageGameInvite, "expires_at">,
  now: number = Date.now(),
): boolean {
  const end = new Date(invite.expires_at).getTime();
  return !Number.isFinite(end) || end <= now;
}

/** Minutes left (rounded up), at least 1 while it is still valid */
export function minutesLeft(
  invite: Pick<MessageGameInvite, "expires_at">,
  now: number = Date.now(),
): number {
  return Math.max(
    1,
    Math.ceil((new Date(invite.expires_at).getTime() - now) / 60_000),
  );
}

/**
 * Whether the viewer may see "Ask to join" on someone's activity: the
 * activity says the game takes people in, and the person allows it for
 * friends only (the viewer must be one) or for everyone who sees it. The
 * server checks again.
 */
export function canAskToJoin(
  audience: "Friends" | "Mutual" | null | undefined,
  viewerIsFriend: boolean,
  own: boolean,
): boolean {
  if (own || !audience) return false;
  return audience === "Mutual" || viewerIsFriend;
}

/** A game the desktop app sees you playing, to invite others to */
export type OwnGame = {
  game: GameRef;
  party?: { size: number; max: number };
  /** The game takes people in (it set a join secret) */
  joinable: boolean;
};

type Detected = {
  rpc?: {
    type?: string;
    name?: string | null;
    application_id?: string | null;
    party?: { size: number; max: number } | null;
    joinable?: boolean;
  } | null;
  desktop?: { type?: string; name?: string | null } | null;
  rpcGameId?: string;
  desktopGameId?: string;
};

/**
 * The game to offer in "Invite to …": what an app reports first (it may
 * take people in), else a game the desktop app saw running. Only "Playing".
 * The picture is left out: the server shows invites without one, and only
 * pictures already on Zrzur's servers would be kept.
 */
export function ownGame(detected: Detected | undefined): OwnGame | undefined {
  const rpc = detected?.rpc;
  if (rpc?.name && (rpc.type ?? "Playing") === "Playing") {
    return {
      game: {
        name: rpc.name,
        application_id: rpc.application_id ?? undefined,
        game_id: detected?.rpcGameId,
      },
      party: rpc.party ?? undefined,
      joinable: !!rpc.joinable,
    };
  }
  const desktop = detected?.desktop;
  if (desktop?.name && detected?.desktopGameId) {
    return {
      game: { name: desktop.name, game_id: detected.desktopGameId },
      joinable: false,
    };
  }
  return undefined;
}
