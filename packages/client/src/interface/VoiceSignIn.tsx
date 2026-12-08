import { Match, Switch, createResource, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Client } from "@zrzur/sdk/solid";

import { useClient } from "@revolt/client";
import {
  Body,
  BotName,
  Dots,
  Hint,
  Lead,
  Pair,
  Who,
} from "@revolt/modal/modals/consentParts";
import { useLocation, useNavigate } from "@revolt/routing";
import { Avatar, Dialog } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { handoffCode } from "./voiceSignInCode";

/** What a waiting handoff asks for (GET /auth/session/handoff/:code) */
interface HandoffInfo {
  name: string;
  same_network: boolean;
}

type RawApi = {
  baseURL: string;
  config: { headers?: Record<string, string> };
};

/**
 * The SDK's route table does not know these routes yet, and it drops
 * requests it does not know: plain requests with the session's headers
 */
async function handoffRequest<T>(
  client: Client,
  method: "GET" | "POST",
  path: string,
): Promise<T | undefined> {
  const api = client.api as unknown as RawApi;
  const response = await fetch(`${api.baseURL}/auth/session/handoff/${path}`, {
    method,
    headers: api.config.headers,
  });
  if (!response.ok) throw response.status;
  const text = await response.text();
  return text ? (JSON.parse(text) as T) : undefined;
}

/**
 * `/voice-sign-in?code=…`: Zrzur Voice (or another Zrzur app on this
 * computer) asks to be signed in with this account. Allow gives it a
 * session of its own; nothing of this session is shared with it.
 */
export function VoiceSignIn() {
  const { t } = useLingui();
  const client = useClient();
  const location = useLocation();
  const navigate = useNavigate();
  const code = () => handoffCode(location.search);

  const [info] = createResource(code, (value) =>
    handoffRequest<HandoffInfo>(client(), "GET", value),
  );
  const [busy, setBusy] = createSignal(false);
  const [done, setDone] = createSignal(false);
  const [error, setError] = createSignal<string>();

  const close = () => navigate("/app");

  async function allow() {
    const value = code();
    if (!value || busy()) return;
    setBusy(true);
    setError(undefined);
    try {
      await handoffRequest(client(), "POST", `${value}/allow`);
      setDone(true);
    } catch {
      setError(t`This request has expired. Start again in Zrzur Voice.`);
    } finally {
      setBusy(false);
    }
  }

  const me = () => client().user;

  return (
    <main style={BASE_STYLE}>
      <Switch>
        <Match when={!code() || info.error}>
          <Dialog
            size="sm"
            show
            onClose={close}
            actions={[{ text: <Trans>Close</Trans> }]}
          >
            <Body>
              <Who>
                <Icon name="warning" size={28} />
                <BotName>
                  <Trans>This request has expired</Trans>
                </BotName>
                <Lead role="alert">
                  <Trans>
                    Requests last five minutes and work once. Choose “Continue
                    with Zrzur” in Zrzur Voice again.
                  </Trans>
                </Lead>
              </Who>
            </Body>
          </Dialog>
        </Match>
        <Match when={info.loading}>
          <Dialog size="sm" show onClose={close}>
            <Lead>
              <Trans>Loading…</Trans>
            </Lead>
          </Dialog>
        </Match>
        <Match when={done()}>
          <Dialog
            size="sm"
            show
            onClose={close}
            actions={[{ text: <Trans>Done</Trans> }]}
          >
            <Body data-voice-sign-in-done>
              <Who>
                <Icon name="check-circle" size={28} />
                <BotName>
                  <Trans>You're signed in to Zrzur Voice</Trans>
                </BotName>
                <Lead>
                  <Trans>You can go back to Zrzur Voice now.</Trans>
                </Lead>
              </Who>
            </Body>
          </Dialog>
        </Match>
        <Match when={info()}>
          {(request) => (
            <Dialog
              size="sm"
              show
              onClose={close}
              isDisabled={busy()}
              actions={[
                { text: <Trans>Cancel</Trans> },
                {
                  text: <Trans>Allow</Trans>,
                  onClick: () => {
                    void allow();
                    return false;
                  },
                  isDisabled: busy() || !request().same_network,
                  isLoading: busy(),
                },
              ]}
            >
              <Body data-voice-sign-in>
                <Pair aria-hidden="true">
                  <div style={MARK_STYLE}>
                    <Icon name="headphones" size={34} />
                  </div>
                  <Dots>
                    <span />
                    <span />
                    <span />
                  </Dots>
                  <Avatar
                    size={64}
                    src={me()?.animatedAvatarURL}
                    fallback={me()?.displayName ?? me()?.username}
                  />
                </Pair>
                <Who>
                  {/* the headline is fixed: the name below is chosen by
                      whoever asked, so it never stands in for the program */}
                  <BotName>Zrzur Voice</BotName>
                  <Lead>
                    <Trans>
                      wants to sign in as {me()?.displayName ?? me()?.username}
                    </Trans>
                  </Lead>
                  <Lead dir="auto" data-voice-device>
                    “{request().name}”
                  </Lead>
                </Who>
                <Hint>
                  {request().same_network ? (
                    <Trans>
                      Allow only if you just chose “Continue with Zrzur” in
                      Zrzur Voice on this computer. It gets a sign-in of its
                      own, which you can remove in Settings → Sessions.
                    </Trans>
                  ) : (
                    <Trans>
                      This request comes from another network. Open it on the
                      computer where Zrzur Voice is running.
                    </Trans>
                  )}
                </Hint>
                {error() && <Hint role="alert">{error()}</Hint>}
              </Body>
            </Dialog>
          )}
        </Match>
      </Switch>
    </main>
  );
}

// Inline, not styled(): the app's one CSS file is installed with the shell,
// and this page is rarely opened
const BASE_STYLE = {
  width: "100%",
  "min-height": "0",
  display: "flex",
  "justify-content": "center",
  padding: "32px 16px",
  color: "var(--z-fg-primary)",
};

/** Zrzur Voice's mark beside your picture */
const MARK_STYLE = {
  width: "64px",
  height: "64px",
  "border-radius": "18px",
  display: "grid",
  "place-items": "center",
  background: "var(--z-bg-raised)",
  color: "var(--z-accent, #E0195F)",
};
