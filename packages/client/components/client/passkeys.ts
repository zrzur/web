/**
 * Passkeys (proposal 0026): the browser side of WebAuthn. The server sends a
 * one-time challenge; the device (or password manager) signs it after the
 * person unlocks it. Only ES256 keys, user verification required.
 */

/** Smallest part of the API these calls need (the client's `api`) */
export type PasskeyApi = {
  post(path: never, body?: never, init?: never): Promise<unknown>;
};

type Challenge = {
  challenge: string;
  rp_id: string;
  user?: { id: string; name: string };
  exclude?: string[];
};

/** The answer to a sign-in challenge, as `DataLogin.passkey` */
export type PasskeyAssertion = {
  id: string;
  client_data_json: string;
  authenticator_data: string;
  signature: string;
};

/** Whether this browser can use passkeys at all */
export function passkeysSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.PublicKeyCredential !== "undefined" &&
    typeof navigator !== "undefined" &&
    !!navigator.credentials &&
    hostTakesPasskeys(window.location.hostname)
  );
}

/**
 * Whether a passkey can be made for this address: browsers refuse an IP
 * address ("This is an invalid domain", owner 2026-12-11, the app opened
 * on 127.0.0.1); a name such as localhost or zrzur.com works
 */
export function hostTakesPasskeys(hostname: string): boolean {
  if (!hostname) return false;
  if (hostname.startsWith("[") || hostname.includes(":")) return false;
  return !/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname);
}

/** Base64url without padding */
export function toBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  const array = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (const byte of array) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** Base64url (with or without padding) to bytes */
export function fromBase64Url(text: string): Uint8Array {
  const base64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Two minutes to unlock the device */
const TIMEOUT = 120_000;
/** COSE ES256: the only kind the server accepts */
const ES256 = -7;

/**
 * Sign in: a challenge from the server, signed by a passkey the person
 * picks. Throws "PasskeyCancelled" when they close the browser's dialog.
 */
export async function getPasskeyAssertion(
  api: PasskeyApi,
): Promise<PasskeyAssertion> {
  const challenge = (await api.post(
    "/auth/passkey/challenge" as never,
  )) as Challenge;
  let credential: PublicKeyCredential | null;
  try {
    credential = (await navigator.credentials.get({
      publicKey: {
        challenge: fromBase64Url(challenge.challenge) as BufferSource,
        rpId: challenge.rp_id,
        userVerification: "required",
        timeout: TIMEOUT,
      },
    })) as PublicKeyCredential | null;
  } catch (error) {
    throw cancelledOr(error);
  }
  if (!credential) throw "PasskeyCancelled";
  const response = credential.response as AuthenticatorAssertionResponse;
  return {
    id: toBase64Url(credential.rawId),
    client_data_json: toBase64Url(response.clientDataJSON),
    authenticator_data: toBase64Url(response.authenticatorData),
    signature: toBase64Url(response.signature),
  };
}

/**
 * Add a passkey to the signed-in account. `ticket` is a validated MFA
 * ticket (the password or a code, asked just before).
 */
export async function createPasskey(
  api: PasskeyApi,
  ticket: string,
  name: string,
): Promise<void> {
  const challenge = (await api.post(
    "/auth/passkey/register/challenge" as never,
    undefined as never,
    { headers: { "X-MFA-Ticket": ticket } } as never,
  )) as Challenge;
  let credential: PublicKeyCredential | null;
  try {
    credential = (await navigator.credentials.create({
      publicKey: {
        challenge: fromBase64Url(challenge.challenge) as BufferSource,
        rp: { id: challenge.rp_id, name: "Zrzur" },
        user: {
          id: fromBase64Url(challenge.user!.id) as BufferSource,
          name: challenge.user!.name,
          displayName: challenge.user!.name,
        },
        pubKeyCredParams: [{ type: "public-key", alg: ES256 }],
        excludeCredentials: (challenge.exclude ?? []).map((id) => ({
          type: "public-key" as const,
          id: fromBase64Url(id) as BufferSource,
        })),
        authenticatorSelection: {
          residentKey: "required",
          requireResidentKey: true,
          userVerification: "required",
        },
        attestation: "none",
        timeout: TIMEOUT,
      },
    })) as PublicKeyCredential | null;
  } catch (error) {
    throw cancelledOr(error);
  }
  if (!credential) throw "PasskeyCancelled";
  const response = credential.response as AuthenticatorAttestationResponse;
  await api.post(
    "/auth/passkey/register" as never,
    {
      name,
      client_data_json: toBase64Url(response.clientDataJSON),
      authenticator_data: toBase64Url(response.getAuthenticatorData()),
    } as never,
  );
}

/** The browser's "not allowed" is how a closed dialog looks */
function cancelledOr(error: unknown): unknown {
  if (
    error instanceof DOMException &&
    (error.name === "NotAllowedError" || error.name === "AbortError")
  ) {
    return "PasskeyCancelled";
  }
  // this device already has a passkey for the account
  if (error instanceof DOMException && error.name === "InvalidStateError") {
    return "PasskeyExists";
  }
  return error;
}
