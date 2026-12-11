import { For, Match, Show, Switch, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import { useApi, useClientLifecycle } from "@revolt/client";
import {
  isAgeRefusal,
  isUnderMinimumAge,
  toBirthMonth,
} from "@revolt/client/age";
import {
  AgeRefusedText,
  UnderMinimumConfirmText,
} from "@revolt/client/ageTexts";
import { State, TransitionType } from "@revolt/client/Controller";
import {
  getPasskeyAssertion,
  passkeysSupported,
} from "@revolt/client/passkeys";
import { TranslatedError } from "@revolt/i18n/errors";
import { useInstance } from "@revolt/instance";
import { useModals } from "@revolt/modal";
import { A, Navigate } from "@revolt/routing";

import { useState } from "@revolt/state";
import { takePendingInvite } from "../invite/inviteLogic";
import {
  AuthButton,
  FlowActions,
  FlowHelpRow,
  FlowLabelLink,
  FlowLinks,
  FlowText,
  FlowTitle,
} from "./Flow";
import { type MfaAsk, FlowMfaStep } from "./FlowMfaStep";
import {
  type AccountRestriction,
  FlowRestricted,
  isRestrictedSignIn,
} from "./FlowRestricted";
import { Fields, Form, SubmitButton } from "./Form";
import { asksForCaptcha, loginCredentials } from "./loginStepUp";

/**
 * Flow for logging into an account
 *
 * Email and password; an account without a month and year of birth is asked
 * for it right after logging in, before anything else (the server refuses
 * everything else until then).
 */
export default function FlowLogin() {
  const { t } = useLingui();
  const state = useState();
  const modals = useModals();
  const { config } = useInstance();
  // set once the server asks for a captcha after many wrong passwords
  const [stepUp, setStepUp] = createSignal(false);
  // the second step, asked in this card (not a dialog over it)
  const [mfa, setMfa] = createSignal<MfaAsk>();
  // a banned or suspended account: why, in this card
  const [restricted, setRestricted] = createSignal<
    { restriction?: AccountRestriction } | undefined
  >();
  // what was typed, for "Keep my account" (kept only in this card); a
  // passkey is asked again
  let lastSignIn:
    | { email: string; password: string }
    | { passkey: true }
    | undefined;
  const api = useApi();
  // why the last passkey sign-in did not work
  const [passkeyError, setPasskeyError] = createSignal<unknown>();
  const askCode = (
    methods: MfaAsk["methods"],
    submit: MfaAsk["submit"],
  ): Promise<Parameters<MfaAsk["done"]>[0]> =>
    new Promise((resolve) =>
      setMfa({
        methods,
        submit,
        done: (outcome) => {
          setMfa(undefined);
          resolve(outcome);
        },
      }),
    );
  const {
    lifecycle,
    isLoggedIn,
    isError,
    login,
    logout,
    selectUsername,
    declareAge,
  } = useClientLifecycle();
  // its methods use `this`: called on the controller itself
  const controller = useClientLifecycle();

  /**
   * Log into account
   * @param data Form Data
   */
  async function performLogin(data: FormData) {
    // the app is what comes next: fetch it while the server answers
    void import("../../../../src/Interface");
    void import("../../../../src/interface/Home");

    const email = data.get("email") as string;
    const password = data.get("password") as string;

    if (!email || !password) return false;
    lastSignIn = { email, password };

    try {
      return await login(
        loginCredentials(email, password, data.get("captcha") as string),
        modals,
        askCode,
      );
    } catch (error) {
      // went back from the code step: the password form, quietly
      if (error === "Cancelled") return false;
      if (isRestrictedSignIn(error)) {
        setRestricted({ restriction: error.restriction });
        return false;
      }
      if (asksForCaptcha(error) && config.features.captcha.enabled)
        setStepUp(true);
      throw error;
    }
  }

  /**
   * Sign in with a passkey: the browser asks the person to pick one and
   * unlock it. A passkey is both steps, so no code follows.
   */
  async function passkeySignIn(keep = false) {
    void import("../../../../src/Interface");
    setPasskeyError(undefined);
    lastSignIn = { passkey: true };
    try {
      const passkey = await getPasskeyAssertion(api as never);
      await login(
        { passkey, ...(keep ? { keep_account: true } : {}) } as never,
        modals,
        askCode,
      );
      lastSignIn = undefined;
    } catch (error) {
      if (error === "PasskeyCancelled" || error === "Cancelled") return;
      if (isRestrictedSignIn(error)) {
        setRestricted({ restriction: error.restriction });
        return;
      }
      setPasskeyError(error);
    }
  }

  /**
   * "Keep my account": the same sign-in again, now cancelling the deletion
   * the person asked for (the code is asked again if the account has one)
   */
  async function keepAccount() {
    const again = lastSignIn;
    if (!again) return;
    if ("passkey" in again) {
      setRestricted(undefined);
      await passkeySignIn(true);
      return;
    }
    try {
      setRestricted(undefined);
      await login(
        loginCredentials(again.email, again.password, undefined, true),
        modals,
        askCode,
      );
      lastSignIn = undefined;
    } catch (error) {
      if (error === "Cancelled") return;
      if (isRestrictedSignIn(error)) {
        setRestricted({ restriction: error.restriction });
        return;
      }
      throw error;
    }
  }

  /**
   * Leave the error state so the login form works again
   */
  function dismissError() {
    lifecycle.transition({
      type: TransitionType.Dismiss,
    });
  }

  /**
   * Select a new username
   * @param data Form Data
   */
  async function select(data: FormData) {
    const username = data.get("username") as string;
    await selectUsername(username);
  }

  /**
   * Declare the month and year of birth
   * @param data Form Data
   */
  async function declare(data: FormData) {
    const birthMonth = toBirthMonth(
      Number(data.get("birth-year")),
      Number(data.get("birth-month")),
    );

    // below 16: ask once more, so a slip of the finger doesn't end it
    if (isUnderMinimumAge(birthMonth)) {
      setConfirmUnder16(birthMonth);
      return;
    }

    await send(birthMonth);
  }

  /**
   * Send the age. Below the minimum the server removes the new account; the
   * app signs out and says so.
   */
  async function send(birthMonth: string) {
    try {
      await declareAge(birthMonth);
    } catch (error) {
      if (isAgeRefusal(error)) {
        setConfirmUnder16(undefined);
        setRefused(true);
        logout();
        return;
      }
      throw error;
    }
  }

  /**
   * Where to go once signed in: the invite the person came for wins over
   * the last page (the remembered page was lost between the username and
   * age steps, which sent people home without their invite)
   */
  function afterLogin() {
    const invite = takePendingInvite();
    const next = state.layout.popNextPath();
    return invite ? `/invite/${invite}` : (next ?? "/app");
  }

  const [confirmUnder16, setConfirmUnder16] = createSignal<string>();
  const [refused, setRefused] = createSignal(false);

  return (
    <Switch
      fallback={
        <>
          <Show when={mfa()}>{(ask) => <FlowMfaStep ask={ask()} />}</Show>
          {/* kept while the code is asked, so a step that runs out comes
              back here with its reason */}
          <div style={{ display: mfa() ? "none" : "contents" }}>
            <FlowTitle
              subtitle={
                <Trans>Log in to pick up right where you left off.</Trans>
              }
            >
              <Trans>Welcome back</Trans>
            </FlowTitle>
            <Form
              onSubmit={performLogin}
              captcha={stepUp() ? config.features.captcha.key : undefined}
              actions={
                <FlowActions>
                  <SubmitButton>
                    <Trans>Log in</Trans>
                  </SubmitButton>
                </FlowActions>
              }
            >
              {/* "username": password managers fill the sign-in name here */}
              <Fields
                fields={[
                  { field: "email", autocomplete: "username" },
                  {
                    field: "password",
                    // where it is looked for: beside the field it is about
                    labelAside: (
                      <FlowLabelLink href="/login/reset">
                        <Trans>Forgot password?</Trans>
                      </FlowLabelLink>
                    ),
                  },
                ]}
              />
              <FlowHelpRow role="navigation" aria-label={t`Account help`}>
                <A href="/login/resend">
                  <Trans>Resend verification</Trans>
                </A>
                <Show when={passkeysSupported()}>
                  <a
                    href="#"
                    role="button"
                    data-testid="passkey-sign-in"
                    onClick={(event) => {
                      event.preventDefault();
                      void passkeySignIn();
                    }}
                  >
                    <Trans>Sign in with a passkey</Trans>
                  </a>
                </Show>
              </FlowHelpRow>
            </Form>
            <Show when={passkeyError()}>
              <FlowText role="alert">
                <TranslatedError error={passkeyError()} />
              </FlowText>
            </Show>
            {/* adding an account: the ones already signed in here stay a
                tap away */}
            <Show when={state.auth.getAccounts().length}>
              <FlowLinks aria-label={t`Accounts on this device`}>
                <For each={state.auth.getAccounts()}>
                  {(account) => {
                    const name = account.name ?? account.username ?? "…";
                    return (
                      <a
                        href="#"
                        data-testid="return-to-account"
                        onClick={(event) => {
                          event.preventDefault();
                          void controller.returnToAccount(
                            account.session.userId,
                          );
                        }}
                      >
                        <bdi>
                          <Trans>Back to {name}</Trans>
                        </bdi>
                      </a>
                    );
                  }}
                </For>
              </FlowLinks>
            </Show>
          </div>
        </>
      }
    >
      <Match when={restricted()}>
        {(shown) => (
          <FlowRestricted
            restriction={shown().restriction}
            onBack={() => setRestricted(undefined)}
            onKeep={keepAccount}
          />
        )}
      </Match>
      <Match when={refused()}>
        <FlowTitle subtitle={<AgeRefusedText />}>
          <Trans>Sorry, we can't create your account</Trans>
        </FlowTitle>
        <FlowActions>
          <AuthButton onPress={() => setRefused(false)}>
            <Trans>OK</Trans>
          </AuthButton>
        </FlowActions>
      </Match>
      <Match when={isLoggedIn()}>
        <Navigate href={afterLogin()} />
      </Match>
      <Match when={isError() && lifecycle.permanentError === "InvalidSession"}>
        <FlowTitle
          subtitle={
            <Trans>
              Your session ended, possibly because you logged out on another
              device. Log in again to continue.
            </Trans>
          }
        >
          <Trans>You've been logged out</Trans>
        </FlowTitle>
        <FlowActions>
          <AuthButton onPress={dismissError}>
            <Trans>Log in again</Trans>
          </AuthButton>
        </FlowActions>
      </Match>
      <Match when={isError()}>
        <FlowTitle
          subtitle={
            <Trans>
              We couldn't finish logging you in. Try again, and if it keeps
              happening, check your connection to Zrzur.
            </Trans>
          }
        >
          <Trans>Something went wrong</Trans>
        </FlowTitle>
        <FlowActions>
          <AuthButton onPress={dismissError}>
            <Trans>Try again</Trans>
          </AuthButton>
        </FlowActions>
      </Match>
      <Match when={lifecycle.state() === State.LoggingIn}>
        {/* the button shows that it is working */}
        <FlowTitle>
          <Trans>Logging you in…</Trans>
        </FlowTitle>
        <FlowActions>
          <AuthButton status="submitting">
            <Trans>Log in</Trans>
          </AuthButton>
        </FlowActions>
      </Match>
      <Match when={lifecycle.state() === State.AgeRequired && confirmUnder16()}>
        <FlowTitle subtitle={<UnderMinimumConfirmText />}>
          <Trans>The date you entered is under 16</Trans>
        </FlowTitle>
        <FlowActions
          back={() => setConfirmUnder16(undefined)}
          backLabel={<Trans>Go back</Trans>}
        >
          <AuthButton onPress={() => send(confirmUnder16()!)}>
            <Trans>Continue</Trans>
          </AuthButton>
        </FlowActions>
      </Match>
      <Match when={lifecycle.state() === State.AgeRequired}>
        <FlowTitle
          subtitle={
            <Trans>We ask everyone once, to keep younger people safe.</Trans>
          }
        >
          <Trans>Add your month and year of birth</Trans>
        </FlowTitle>
        <Form
          onSubmit={declare}
          actions={
            <FlowActions back={logout} backLabel={<Trans>Log out</Trans>}>
              <SubmitButton>
                <Trans>Continue</Trans>
              </SubmitButton>
            </FlowActions>
          }
        >
          <Fields fields={["birth-month"]} />
        </Form>
      </Match>
      <Match when={lifecycle.state() === State.Onboarding}>
        <FlowTitle>
          <Trans>Choose a username</Trans>
        </FlowTitle>

        <FlowText>
          <Trans>
            Pick a username that you want people to be able to find you by. This
            can be changed later in your user settings.
          </Trans>
        </FlowText>

        <Form
          onSubmit={select}
          actions={
            <FlowActions
              back={() =>
                lifecycle.transition({
                  type: TransitionType.Cancel,
                })
              }
              backLabel={<Trans>Cancel</Trans>}
            >
              <SubmitButton>
                <Trans>Confirm</Trans>
              </SubmitButton>
            </FlowActions>
          }
        >
          <Fields fields={["username"]} />
        </Form>
      </Match>
    </Switch>
  );
}
