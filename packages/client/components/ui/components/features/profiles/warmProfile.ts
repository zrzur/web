import type { QueryClient } from "@tanstack/solid-query";
import type { Client, User } from "@zrzur/sdk/solid";

import { type FullProfile, fetchFullProfile } from "./linkedGames";
import { mutualFor } from "./mutualCache";
import { readBannerColour } from "./profileTheme";

/** A profile loaded this long ago is not loaded again when the card opens */
export const PROFILE_FRESH_MS = 30_000;

/** Long enough that passing over a list doesn't load every profile */
export const WARM_AFTER_MS = 120;

let warmer: ((user: User) => void) | undefined;

/** Set by the app once it has a client and a query cache (see LiveProfiles) */
export function setProfileWarmer(warm: ((user: User) => void) | undefined) {
  warmer = warm;
}

/** Start loading this person's card, if the app can */
export const warmProfileOf = (user: User) => warmer?.(user);

/**
 * Load a profile and its banner's colour before the card opens: the pointer
 * resting on a name is the start of a click, so the card can open in its
 * own colours instead of changing to them a moment later.
 */
export function warmProfile(queries: QueryClient, client: Client, user: User) {
  // the card's code and what both people share, alongside the profile:
  // each used to wait for the one before it
  void import("../../floating/UserCard").catch(() => undefined);
  if (!user.self) {
    void import("./ProfileMutuals").catch(() => undefined);
    void mutualFor(user, client.user?.id ?? "");
  }
  void queries
    .prefetchQuery({
      queryKey: ["profile", user.id],
      queryFn: () => fetchFullProfile(client, user),
      // a profile loaded a moment ago is not loaded again
      staleTime: PROFILE_FRESH_MS,
    })
    .then(() =>
      readBannerColour(
        queries.getQueryData<FullProfile>(["profile", user.id])?.bannerURL,
      ),
    );
}
