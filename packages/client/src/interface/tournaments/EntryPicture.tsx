import { Show } from "solid-js";

import { useClient } from "@revolt/client";
import { cachedTeam } from "@revolt/client/teamTags";
import { teamFileUrl } from "@revolt/client/teams";
import { Avatar } from "@revolt/ui";
import { TeamAvatar } from "@revolt/ui/components/features/profiles/TeamAvatar";
import {
  defaultAvatarFor,
  sampleAvatarFor,
  withDefaultAvatar,
} from "@revolt/ui/components/features/profiles/sampleAvatars";
import type { Client } from "@zrzur/sdk/solid";

import type { Participant } from "./tournamentApi";

/**
 * The address of an entry's picture, for the places that draw an image:
 * the player's avatar (or their default face), the team's logo, else a face
 * of the team's name. Never empty for an entry.
 */
export function entryPictureUrl(
  client: Client | undefined,
  entry: Participant,
  teamSize: number,
): string {
  const media = client?.configuration?.features?.autumn?.url;
  if (entry.team) {
    const logo =
      entry.team_logo ?? cachedTeam(client, entry.team)?.logo ?? undefined;
    return teamFileUrl(media, logo, "icons") ?? sampleAvatarFor(entry.name);
  }
  if (teamSize > 1) return sampleAvatarFor(entry.name);
  const user = client?.users?.get(entry.captain);
  if (!user) void client?.users?.fetch(entry.captain)?.catch(() => undefined);
  return withDefaultAvatar(user?.avatarURL) ?? defaultAvatarFor(entry.captain);
}

/**
 * An entry's picture, the same everywhere in a tournament: a player shows
 * their own avatar (or Zrzur's default face, never a letter), a Zrzur team
 * its logo, else its crest, else its monogram, and a team made only for
 * this tournament the default face of its name. Nothing yet: an empty seat.
 */
export function EntryPicture(props: {
  entry?: Participant;
  /** Players per entry: above 1, entries are teams */
  teamSize: number;
  size: number;
}) {
  const client = useClient();
  const media = () => client()?.configuration?.features?.autumn?.url;

  /** The Zrzur team behind the entry, asked for once */
  const team = () => {
    const id = props.entry?.team;
    return id ? cachedTeam(client(), id) : undefined;
  };
  const user = () => {
    const entry = props.entry;
    if (!entry || props.teamSize > 1 || entry.team) return undefined;
    const known = client()?.users?.get(entry.captain);
    if (!known)
      void client()
        ?.users?.fetch(entry.captain)
        ?.catch(() => undefined);
    return known;
  };

  return (
    <Show
      when={props.entry?.team ? props.entry : undefined}
      fallback={
        <Avatar
          size={props.size}
          shape={props.teamSize > 1 ? "rounded-square" : "circle"}
          src={
            !props.entry
              ? undefined
              : props.teamSize > 1
                ? sampleAvatarFor(props.entry.name)
                : (user()?.avatarURL ?? defaultAvatarFor(props.entry.captain))
          }
          fallback={props.entry?.name ?? ""}
        />
      }
    >
      {(entry) => (
        <TeamAvatar
          team={{
            _id: entry().team ?? undefined,
            name: team()?.name ?? entry().name,
            tag_colour: team()?.tag_colour,
            crest: team()?.crest,
          }}
          url={teamFileUrl(media(), entry().team_logo ?? team()?.logo, "icons")}
          size={props.size}
        />
      )}
    </Show>
  );
}
