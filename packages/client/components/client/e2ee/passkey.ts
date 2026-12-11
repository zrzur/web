/**
 * Passkeys that unlock encryption (WebAuthn PRF, proposal 0023).
 *
 * The passkey's PRF output is the secret that opens the bundle key. It comes
 * from the device's secure chip (Windows Hello, Face ID, Android, a security
 * key) at each unlock and is handed straight to the encryption Worker; the
 * browser profile never stores it. Nothing here signs anyone in.
 */
import { hostTakesPasskeys } from "../passkeys";

/** The fixed PRF input: every Zrzur passkey gives one secret for it */
async function prfSalt(): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode("zrzur e2ee prf v1"),
    ),
  );
}

/** Whether this browser can make passkeys at all */
export function passkeysAvailable(): boolean {
  return (
    typeof window !== "undefined" &&
    "PublicKeyCredential" in window &&
    !!navigator.credentials &&
    // never on an IP address: the browser refuses it as a passkey's domain
    hostTakesPasskeys(location.hostname)
  );
}

export type PasskeySecret = {
  credentialId: Uint8Array;
  prf: Uint8Array;
};

/**
 * Touch a passkey and get its PRF secret
 * @param allow Credential ids that may answer (none: any of this site's)
 * @returns undefined when the passkey has no PRF
 */
export async function passkeySecret(
  allow: Uint8Array[],
): Promise<PasskeySecret | undefined> {
  const got = (await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      userVerification: "required",
      allowCredentials: allow.map((id) => ({
        type: "public-key",
        id: id as Uint8Array<ArrayBuffer>,
      })),
      extensions: { prf: { eval: { first: await prfSalt() } } },
    },
  })) as PublicKeyCredential | null;
  if (!got) return undefined;
  const first = (
    got.getClientExtensionResults() as {
      prf?: { results?: { first?: ArrayBuffer } };
    }
  ).prf?.results?.first;
  if (!first) return undefined;
  return {
    credentialId: new Uint8Array(got.rawId),
    prf: new Uint8Array(first),
  };
}

/**
 * Make a new passkey for unlocking encryption, then touch it once more for
 * its PRF secret (most authenticators give it only when asked)
 * @returns undefined when the passkey made has no PRF
 */
export async function createPasskey(user: {
  id: string;
  name: string;
}): Promise<PasskeySecret | undefined> {
  const created = (await navigator.credentials.create({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: "Zrzur", id: location.hostname },
      user: {
        id: new TextEncoder().encode(user.id),
        name: user.name,
        displayName: user.name,
      },
      pubKeyCredParams: [
        { type: "public-key", alg: -7 },
        { type: "public-key", alg: -257 },
      ],
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "required",
      },
      extensions: { prf: { eval: { first: await prfSalt() } } },
    },
  })) as PublicKeyCredential | null;
  if (!created) return undefined;
  const results = created.getClientExtensionResults() as {
    prf?: { enabled?: boolean; results?: { first?: ArrayBuffer } };
  };
  const credentialId = new Uint8Array(created.rawId);
  if (results.prf?.results?.first) {
    return { credentialId, prf: new Uint8Array(results.prf.results.first) };
  }
  if (results.prf?.enabled === false) return undefined;
  return passkeySecret([credentialId]);
}
