/** Crockford base32, as the server checks device ids */
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/**
 * A new end-to-end encryption device id: `D` and 26 random characters
 * (130 bits). Others see it instead of the session id.
 */
export function newDeviceId(): string {
  const random = crypto.getRandomValues(new Uint8Array(26));
  return "D" + Array.from(random, (b) => ALPHABET[b & 31]).join("");
}
