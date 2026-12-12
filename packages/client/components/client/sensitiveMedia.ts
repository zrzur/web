import { createSignal } from "solid-js";

import type { Client, Message } from "@zrzur/sdk/solid";

import { isUnder18 } from "./shield";

/**
 * Sensitive-media filter (workspace proposal 0026): pictures that a check
 * on this device flags as sexual are blurred or hidden, as the person chose
 * for each kind of conversation. The check runs here, in a worker; nothing
 * is sent anywhere, and the server only keeps the choice
 * (`UserPrivacy.media_filter`). It works the same in end-to-end encrypted
 * conversations, because it looks at the picture after it was decrypted.
 *
 * The server turns it on (`features.media_safety`) and says where the model
 * is (`features.media_safety.url`). Without a model nothing is flagged.
 */

/** What the app does with a flagged picture */
export type MediaFilterAction = "Show" | "Blur" | "Hide";

/** The choice for each kind of conversation */
export type MediaFilter = {
  /** Direct messages and groups with friends */
  friends: MediaFilterAction;
  /** Direct messages and groups with everyone else */
  others: MediaFilterAction;
  /** Server channels */
  servers: MediaFilterAction;
};

/** What the server uses until the person chooses */
export const DEFAULT_MEDIA_FILTER: MediaFilter = {
  friends: "Show",
  others: "Blur",
  servers: "Blur",
};

/**
 * The filter under 18 (or without a stated age), as the server keeps it:
 * nothing shown unblurred; pictures from people who aren't friends hidden
 * unless blurring was chosen
 * @param filter The saved choice
 * @returns The choice in force
 */
export function filterForYoung(filter: MediaFilter): MediaFilter {
  return {
    friends: filter.friends === "Show" ? "Blur" : filter.friends,
    others: filter.others === "Show" ? "Hide" : filter.others,
    servers: filter.servers === "Show" ? "Blur" : filter.servers,
  };
}

/**
 * Where the on-device model is, when the server turns the filter on
 * @param client Signed-in client
 * @returns The model's address, or undefined: no filter
 */
export function mediaSafetyModel(client?: Client): string | undefined {
  const feature = (
    client?.configuration?.features as
      | { media_safety?: { enabled?: boolean; url?: string } }
      | undefined
  )?.media_safety;
  return feature?.enabled && feature.url ? feature.url : undefined;
}

/** Whether this server knows the filter at all (for the settings page) */
export function mediaSafetyOn(client?: Client): boolean {
  return (
    (
      client?.configuration?.features as
        | { media_safety?: { enabled?: boolean } }
        | undefined
    )?.media_safety?.enabled === true
  );
}

const [savedFilter, setSavedFilter] = createSignal<MediaFilter>();

/**
 * The signed-in person's filter as the server last answered it (privacy
 * settings); the defaults until then
 */
export function myMediaFilter(): MediaFilter {
  const filter = savedFilter() ?? DEFAULT_MEDIA_FILTER;
  return isUnder18() ? filterForYoung(filter) : filter;
}

/**
 * Keep the filter the server answered (privacy settings, sign-in)
 * @param filter The filter, when the server sent one
 */
export function rememberMediaFilter(filter?: Partial<MediaFilter>) {
  if (!filter) return;
  setSavedFilter({ ...DEFAULT_MEDIA_FILTER, ...filter });
}

let loading: Promise<void> | undefined;

/**
 * Read the signed-in person's filter once per visit, the first time a
 * picture needs it (the defaults apply until it arrives)
 * @param client Signed-in client
 */
export function loadMediaFilter(client?: Client) {
  if (loading || savedFilter() || !client) return;
  loading = client.users
    .fetchPrivacy()
    .then((privacy) =>
      rememberMediaFilter(
        (privacy as { media_filter?: Partial<MediaFilter> }).media_filter,
      ),
    )
    .catch(() => {
      loading = undefined;
    });
}

/**
 * What to do with a flagged picture, from where it was sent and who sent it
 */
export function sensitiveMediaAction(options: {
  filter: MediaFilter;
  /** Type of the channel it was sent in */
  channelType?: string;
  /** Sent by the signed-in person: never covered */
  fromSelf: boolean;
  /** Sent by a friend */
  fromFriend: boolean;
  /** The server blurs flagged pictures for every member */
  serverFilter?: boolean;
}): "blur" | "block" | undefined {
  if (options.fromSelf) return undefined;
  const direct =
    options.channelType === "DirectMessage" || options.channelType === "Group";
  let action: MediaFilterAction = direct
    ? options.fromFriend
      ? options.filter.friends
      : options.filter.others
    : options.filter.servers;
  // a server's own filter only tightens
  if (!direct && options.serverFilter && action === "Show") action = "Blur";
  return action === "Blur" ? "blur" : action === "Hide" ? "block" : undefined;
}

/**
 * What to do with a flagged picture of a message, for the signed-in person
 * @param message The message the picture belongs to
 */
export function sensitiveMediaFor(message?: Message) {
  if (!message) return undefined;
  return sensitiveMediaAction({
    filter: myMediaFilter(),
    channelType: message.channel?.type,
    fromSelf: !!message.author?.self,
    fromFriend: message.author?.relationship === "Friend",
    serverFilter: message.channel?.server?.mediaFilter,
  });
}

/** Score at or above which a picture counts as flagged */
export const FLAG_SCORE = 0.8;

/** Checks a picture: the probability that it is sexual, 0 to 1 */
export type PictureCheck = (
  pictureUrl: string,
  modelUrl: string,
) => Promise<number>;

let check: PictureCheck | undefined;

/**
 * Use another check (tests)
 * @param next The check, or undefined for the worker
 */
export function setPictureCheck(next?: PictureCheck) {
  check = next;
  answers.clear();
}

/** One answer per picture for this visit */
const answers = new Map<string, Promise<boolean>>();

/**
 * Whether a picture is flagged. Answers are kept per picture for this
 * visit; a check that fails counts as not flagged (the cover is a help, not
 * a guarantee, and a broken model must not hide every picture).
 * @param pictureUrl Address of the picture (same origin or the media server)
 * @param modelUrl Address of the model
 */
export function isFlagged(
  pictureUrl: string,
  modelUrl: string,
): Promise<boolean> {
  const known = answers.get(pictureUrl);
  if (known) return known;
  const run = (check ?? workerCheck)(pictureUrl, modelUrl)
    .then((score) => score >= FLAG_SCORE)
    .catch(() => false);
  answers.set(pictureUrl, run);
  return run;
}

let worker: Worker | undefined;
let nextId = 0;
const waiting = new Map<number, (score: number) => void>();

/**
 * The check in a worker: the model loads the first time it is needed and
 * stays for the visit
 */
const workerCheck: PictureCheck = (pictureUrl, modelUrl) => {
  if (!worker) {
    worker = new Worker(new URL("./sensitiveMediaWorker.ts", import.meta.url), {
      type: "module",
      name: "sensitive-media",
    });
    worker.onmessage = (event: MessageEvent<{ id: number; score: number }>) => {
      waiting.get(event.data.id)?.(event.data.score);
      waiting.delete(event.data.id);
    };
  }
  const id = nextId++;
  return new Promise<number>((resolve) => {
    // a picture the model can't answer for in time counts as not flagged
    const timer = setTimeout(() => {
      waiting.delete(id);
      resolve(0);
    }, 20_000);
    waiting.set(id, (score) => {
      clearTimeout(timer);
      resolve(score);
    });
    worker!.postMessage({ id, pictureUrl, modelUrl });
  });
};
