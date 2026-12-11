import type { API } from "@zrzur/sdk/solid";

/**
 * After many wrong passwords for one address the server asks for a captcha
 * with every sign-in for it (answer `CaptchaFailed`, only when the server
 * has a captcha set up). The login form then runs the captcha on the next
 * try; the error already tells the person to try again.
 */
export function asksForCaptcha(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { type?: unknown }).type === "CaptchaFailed"
  );
}

/**
 * The sign-in body: the captcha token only when there is one, and
 * `keep_account` only when the person chose "Keep my account" for an account
 * they asked to delete
 */
export function loginCredentials(
  email: string,
  password: string,
  captcha?: string | null,
  keepAccount?: boolean,
): API.DataLogin {
  // `captcha` and `keep_account` are newer, optional fields of the body
  return {
    email,
    password,
    ...(captcha ? { captcha } : {}),
    ...(keepAccount ? { keep_account: true } : {}),
  } as API.DataLogin;
}
