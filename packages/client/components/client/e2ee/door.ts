/**
 * The last look at a message before it leaves (0023), whoever wrote it: the
 * composer, the outbox, a forward, an invite, a poll, a GIF. Readable text
 * never goes into a chat known to be encrypted.
 */
import { E2eeSendError } from "./sendError";

type Request = (
  method: string,
  path: string,
  params?: unknown,
  config?: { body?: unknown },
) => Promise<unknown>;

/** Both ways the SDK sends a request; `post`, `patch`, … go through `req` */
type ApiLike = { req: Request; raw: Request };

type Body = Record<string, unknown>;

const filled = (value: unknown) =>
  Array.isArray(value) ? value.length > 0 : !!value;

/** What the server would store and show as it is */
const READABLE = [
  "content",
  "embeds",
  "components",
  "interactions",
  "masquerade",
  "poll",
  "sticker",
  "game_invite",
] as const;

/** Whether a message carries something only text-in-clear chats can take */
export function hasExtras(body: object): boolean {
  return READABLE.some(
    (name) => name !== "content" && filled((body as Body)[name]),
  );
}

/**
 * Why this request may not leave, if it may not
 * @param known Whether a chat is known to be encrypted
 */
export function heldBack(
  known: (channel: string) => boolean,
  method: string,
  path: string,
  params: unknown,
  rawBody?: unknown,
): E2eeSendError | undefined {
  const body = (params && typeof params === "object" ? params : {}) as Body;
  const route = path.split(/[?#]/)[0].replace(/\/+$/, "");
  const verb = method.toLowerCase();

  if (verb === "post" && route === "/users/@me/scheduled_messages")
    // kept readable by the server until its time
    return typeof body.channel === "string" && known(body.channel)
      ? new E2eeSendError("text_only")
      : undefined;

  const match = /^\/channels\/([^/]+)\/messages(?:\/([^/]+))?$/.exec(route);
  if (!match) return undefined;
  const [, channel, target] = match;
  const sends = verb === "post" && !target;
  const forwards = verb === "post" && target === "forward";
  const edits = verb === "patch" && !!target;
  if ((!sends && !forwards && !edits) || !known(channel)) return undefined;

  if (forwards) return new E2eeSendError("text_only");
  // a body this check cannot read is not let through
  if (rawBody !== undefined) return new E2eeSendError("not_ready");
  if (filled(body.e2ee))
    return READABLE.some((name) => filled(body[name]))
      ? new E2eeSendError("text_only")
      : undefined;
  if (edits)
    // hiding the embeds of an old message says nothing
    return READABLE.some((name) => filled(body[name]))
      ? new E2eeSendError("old_message")
      : undefined;
  if (filled(body.attachments)) return new E2eeSendError("files");
  return new E2eeSendError(hasExtras(body) ? "text_only" : "not_ready");
}

/** Put the check in front of every request of a client */
export function guardApi(api: unknown, known: (channel: string) => boolean) {
  const target = api as Partial<ApiLike> | undefined;
  for (const name of ["req", "raw"] as const) {
    const send = target?.[name];
    if (!target || typeof send !== "function") continue;
    target[name] = async (method, path, params, config) => {
      const held = heldBack(known, method, path, params, config?.body);
      if (held) throw held;
      return send.call(target, method, path, params, config);
    };
  }
}
