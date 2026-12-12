import { Match, Switch, createSignal } from "solid-js";

import { Trans } from "@lingui/solid/macro";

import { useApi } from "@revolt/client";
import { TranslatedError } from "@revolt/i18n/errors";
import { useNavigate, useParams } from "@revolt/routing";

import { AuthButton, FlowActions, FlowText, FlowTitle } from "./Flow";

const SUPPORT = "support@zrzur.com";

type State = "ask" | "submitting" | "done" | { error: unknown };

/** The kind of a refusal: the server's own type, or a plain string */
export function revertErrorKind(error: unknown): string | undefined {
  if (typeof error === "string") return error;
  if (typeof error === "object" && error !== null) {
    const type = (error as { type?: unknown }).type;
    return typeof type === "string" ? type : undefined;
  }
  return undefined;
}

/**
 * "This wasn't me" from the mail to the old address after an e-mail change.
 * Nothing happens until the person presses the button: the link may be
 * opened by a mail scanner, and taking the account back signs out every
 * device.
 */
export default function FlowRevertEmail() {
  const api = useApi();
  const params = useParams();
  const navigate = useNavigate();
  const [state, setState] = createSignal<State>("ask");

  async function takeBack() {
    if (state() !== "ask") return;
    setState("submitting");
    try {
      await api.post(
        `/auth/account/revert_email/${params.id}/${params.token}` as never,
      );
      setState("done");
    } catch (error) {
      setState({ error });
    }
  }

  const kind = () => {
    const current = state();
    return typeof current === "object"
      ? revertErrorKind(current.error)
      : undefined;
  };

  return (
    <Switch>
      <Match when={state() === "done"}>
        <FlowTitle
          subtitle={
            <Trans>
              Your old e-mail address is back and every device is signed out.
              Check your inbox for the link to choose a new password.
            </Trans>
          }
        >
          <Trans>Your account is yours again</Trans>
        </FlowTitle>
        <FlowActions>
          <AuthButton onPress={() => navigate("/login/auth")}>
            <Trans>Log in</Trans>
          </AuthButton>
        </FlowActions>
      </Match>
      <Match when={typeof state() === "object"}>
        <FlowTitle
          subtitle={
            <Switch
              fallback={
                <span role="alert">
                  <TranslatedError
                    error={(state() as { error: unknown }).error}
                  />
                </span>
              }
            >
              <Match when={kind() === "InvalidToken"}>
                <Trans>
                  This link is invalid, has run out or was already used. If
                  someone else changed your e-mail address, write to{" "}
                  <a href={`mailto:${SUPPORT}`}>{SUPPORT}</a>.
                </Trans>
              </Match>
              <Match when={kind() === "InvalidOperation"}>
                <Trans>
                  Another account uses this e-mail address now. Write to{" "}
                  <a href={`mailto:${SUPPORT}`}>{SUPPORT}</a> from this address
                  and we'll help you.
                </Trans>
              </Match>
            </Switch>
          }
        >
          <Trans>We couldn't take your account back</Trans>
        </FlowTitle>
        <FlowActions back="/login/auth" />
      </Match>
      <Match when={true}>
        <FlowTitle
          subtitle={
            <Trans>
              Your old e-mail address goes back on the account, every device is
              signed out, the current password stops working, two-factor sign-in
              and passkeys added since the change are removed, and we send a link
              to this address to choose a new password.
            </Trans>
          }
        >
          <Trans>Wasn't it you who changed your e-mail?</Trans>
        </FlowTitle>
        <FlowText>
          <Trans>Only do this if you didn't change the address yourself.</Trans>
        </FlowText>
        <FlowActions back="/login/auth">
          <AuthButton
            status={state() === "submitting" ? "submitting" : "ready"}
            onPress={takeBack}
          >
            <Trans>Take my account back</Trans>
          </AuthButton>
        </FlowActions>
      </Match>
    </Switch>
  );
}
