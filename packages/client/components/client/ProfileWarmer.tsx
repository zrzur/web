import { useQueryClient } from "@tanstack/solid-query";
import { onCleanup } from "solid-js";

import {
  setProfileWarmer,
  warmProfile,
} from "@revolt/ui/components/features/profiles/warmProfile";

import { useClient } from ".";

/**
 * A pointer resting on a name loads that person's card before the click,
 * so it opens in their banner's colours at once (owner, 2026-11-29).
 */
export function ProfileWarmer() {
  const client = useClient();
  const queries = useQueryClient();

  setProfileWarmer((user) => {
    // no client before sign-in: nothing to load yet
    const current = client();
    if (current) warmProfile(queries, current, user);
  });
  onCleanup(() => setProfileWarmer(undefined));

  return null;
}
