/**
 * A verified bot's official server: the server its owner picks gets the
 * custom link zrzur.cc/<code>, made by the server from the bot's name. The
 * owner never types the code; this is only the preview shown before linking.
 */

/**
 * The link name made from a bot's name, as the server makes it: lowercase,
 * every run of other characters one hyphen (none at either end). Empty
 * when nothing of the name is left (a name with only Arabic letters).
 */
export function officialCode(name: string | undefined): string {
  return (name ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Whether the bot is in one of the owner's servers, as far as we know */
export type Membership = "member" | "absent" | "unknown";

/** What `PUT /bots/{id}/official_server` answers (a ServerVanityInvite) */
export interface OfficialLink {
  code: string;
  channel?: string;
  claimed_at?: string;
  via?: string;
}
