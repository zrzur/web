import type { Bot, Client } from "@zrzur/sdk/solid";

/**
 * The token handed back when the bot was made, taken out of the client's
 * copy of the bot so no other view (or a later visit) can read it again.
 * Zrzur keeps only a hash: after this, the token lives only where it was
 * taken to, and "It won't be shown again" holds.
 */
export function takeCreatedToken(
  client: Pick<Client, "bots">,
  bot: Pick<Bot, "id" | "token">,
): string | undefined {
  const token = bot.token || undefined;
  if (token) client.bots.updateUnderlyingObject(bot.id, "token", "");
  return token;
}
