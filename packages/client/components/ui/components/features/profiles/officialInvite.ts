import { Accessor, createEffect, createSignal, onCleanup } from "solid-js";

import { useClient } from "@revolt/client";
import { isInviteCode } from "@revolt/modal/modals/inviteLink";

/** How long a bot's support-server code is kept (ms) */
const KEEP_MS = 5 * 60 * 1000;

const kept = new Map<string, { code?: string; at: number }>();
const asked = new Map<string, Promise<string | undefined>>();

/**
 * The invite code of a verified bot's official server (its support server,
 * zrzur.cc/<code>), from the bot's public page: `official_server_invite`,
 * there only while the bot is verified and the link is active. The SDK's
 * PublicBot doesn't carry it yet, so it is read from the raw answer; one
 * request per bot for a few minutes, however many cards ask.
 */
export function useOfficialInvite(
  botId: Accessor<string | undefined>,
  verified: Accessor<boolean | undefined>,
): Accessor<string | undefined> {
  const client = useClient();
  const [code, setCode] = createSignal<string>();

  createEffect(() => {
    const id = botId();
    if (!id || !verified()) return setCode(undefined);
    const known = kept.get(id);
    if (known && Date.now() - known.at < KEEP_MS) return setCode(known.code);
    setCode(undefined);

    let current = true;
    onCleanup(() => (current = false));
    let request = asked.get(id);
    if (!request) {
      request = client()
        .api.get(`/bots/${id as ""}/invite`)
        .then((answer) => {
          const value = (
            answer as unknown as { official_server_invite?: unknown }
          ).official_server_invite;
          return typeof value === "string" && isInviteCode(value)
            ? value
            : undefined;
        })
        .catch(() => undefined)
        .then((value) => {
          kept.set(id, { code: value, at: Date.now() });
          asked.delete(id);
          return value;
        });
      asked.set(id, request);
    }
    void request.then((value) => current && setCode(value));
  });

  return code;
}

/** For tests: forget what was kept */
export function forgetOfficialInvites() {
  kept.clear();
  asked.clear();
}
