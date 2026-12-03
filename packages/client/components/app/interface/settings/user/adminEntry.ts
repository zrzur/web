import { createSignal } from "solid-js";

import type { Client } from "@zrzur/sdk/solid";

/**
 * Whether to show the Admin panel entry: only to Zrzur Team members the
 * panel gate lets in now. Only decides whether the entry is shown; the
 * server checks every request, and the panel asks for a code to open.
 */
const [entry, setEntry] = createSignal<{ user: string; show: boolean }>();
let loading: Promise<unknown> | undefined;

export function adminEntryShown(client: Client): boolean {
  const user = client.user?.id;
  if (!user) return false;
  const known = entry();
  if (known?.user === user) return known.show;
  if (!loading) {
    loading = client.api
      .raw<{ staff: boolean; admitted: boolean }>("get", "/staff/access")
      .then((access) =>
        setEntry({ user, show: !!access.staff && !!access.admitted }),
      )
      .catch(() => setEntry({ user, show: false }))
      .finally(() => (loading = undefined));
  }
  return false;
}
