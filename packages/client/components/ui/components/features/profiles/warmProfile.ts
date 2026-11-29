import type { QueryClient } from "@tanstack/solid-query";
import type { Client, User } from "@zrzur/sdk/solid";

import { type FullProfile, fetchFullProfile } from "./linkedGames";
import { readBannerColour } from "./profileTheme";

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
  void queries
    .prefetchQuery({
      queryKey: ["profile", user.id],
      queryFn: () => fetchFullProfile(client, user),
      // a profile loaded a moment ago is not loaded again
      staleTime: 30_000,
    })
    .then(() =>
      readBannerColour(
        queries.getQueryData<FullProfile>(["profile", user.id])?.bannerURL,
      ),
    );
}
