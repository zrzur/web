import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { useQuery, useQueryClient } from "@tanstack/solid-query";
import type { Server } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { TranslatedError } from "@revolt/i18n/errors";
import { Button, FloatingSelect, MenuItem, SettingsRow } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

/**
 * Linked roles (P7-15): a role members take themselves once they have
 * linked an account on that service. Not in the SDK's API document yet, so
 * called through `raw()`.
 */
export type LinkedRole = { role: string; service: string };

/** Services a linked role can ask for, as the server knows them */
export const LINKED_ROLE_SERVICES = [
  "steam",
  "twitch",
  "github",
  "battlenet",
  "spotify",
  "xbox",
  "playstation",
  "bluesky",
] as const;

/** Proper names: the same in every language */
export const LINKED_SERVICE_NAMES: Record<string, string> = {
  steam: "Steam",
  twitch: "Twitch",
  github: "GitHub",
  battlenet: "Battle.net",
  spotify: "Spotify",
  xbox: "Xbox",
  playstation: "PlayStation",
  bluesky: "Bluesky",
};

export const linkedRolesApi = {
  list: (client: ReturnType<ReturnType<typeof useClient>>, server: string) =>
    client.api.raw<LinkedRole[]>("get", `/servers/${server}/linked_roles`),
  set: (
    client: ReturnType<ReturnType<typeof useClient>>,
    server: string,
    role: string,
    service: string,
  ) =>
    client.api.raw<LinkedRole>(
      "put",
      `/servers/${server}/linked_roles/${role}`,
      { service },
    ),
  remove: (
    client: ReturnType<ReturnType<typeof useClient>>,
    server: string,
    role: string,
  ) =>
    client.api.raw<void>("delete", `/servers/${server}/linked_roles/${role}`),
  claim: (
    client: ReturnType<ReturnType<typeof useClient>>,
    server: string,
    role: string,
  ) =>
    client.api.raw<unknown>(
      "post",
      `/servers/${server}/linked_roles/${role}/claim`,
    ),
  unclaim: (
    client: ReturnType<ReturnType<typeof useClient>>,
    server: string,
    role: string,
  ) =>
    client.api.raw<void>(
      "delete",
      `/servers/${server}/linked_roles/${role}/claim`,
    ),
};

/** In a role's settings: which linked account members need to take it */
export function LinkedRoleRow(props: { server: Server; roleId: string }) {
  const { t } = useLingui();
  const client = useClient();
  const queries = useQueryClient();
  const [error, setError] = createSignal<unknown>();
  const key = () => ["linked-roles", props.server.id];
  const list = useQuery(() => ({
    queryKey: key(),
    queryFn: () => linkedRolesApi.list(client(), props.server.id),
  }));
  const current = () =>
    list.data?.find((linked) => linked.role === props.roleId)?.service ?? "";

  async function change(service: string) {
    setError(undefined);
    try {
      if (service) {
        await linkedRolesApi.set(
          client(),
          props.server.id,
          props.roleId,
          service,
        );
      } else {
        await linkedRolesApi.remove(client(), props.server.id, props.roleId);
      }
      await queries.invalidateQueries({ queryKey: key() });
    } catch (err) {
      setError(err);
    }
  }

  return (
    <SettingsRow
      icon={<Icon name="link" size={20} />}
      title={<Trans>Linked role</Trans>}
      description={
        error() ? (
          <TranslatedError error={error()} />
        ) : (
          <Trans>
            Members take this role themselves once they link an account on this
            service, and lose it when they unlink. Only for roles without
            moderator permissions.
          </Trans>
        )
      }
      control={(ids) => (
        <FloatingSelect
          aria-labelledby={ids.labelId}
          aria-label={t`Linked role service`}
          value={current()}
          onChange={(event) => change(event.currentTarget.value)}
        >
          <MenuItem value="">{t`Off`}</MenuItem>
          <For each={[...LINKED_ROLE_SERVICES]}>
            {(service) => (
              <MenuItem value={service}>
                {LINKED_SERVICE_NAMES[service]}
              </MenuItem>
            )}
          </For>
        </FloatingSelect>
      )}
    />
  );
}

/**
 * For a member, in their identity on this server: the linked roles they can
 * take, and the ones they have. Nothing when the server has none.
 */
export function MemberLinkedRoles(props: {
  server: Server;
  memberRoles: string[];
}) {
  const { t } = useLingui();
  const client = useClient();
  const queries = useQueryClient();
  const [busy, setBusy] = createSignal<string>();
  const [failed, setFailed] = createSignal<{ role: string; error: unknown }>();
  const [have, setHave] = createSignal<string[]>(props.memberRoles);
  const list = useQuery(() => ({
    queryKey: ["linked-roles", props.server.id],
    queryFn: () => linkedRolesApi.list(client(), props.server.id),
  }));
  const roles = () =>
    (list.data ?? []).filter((linked) => props.server.roles.get(linked.role));

  async function toggle(linked: LinkedRole) {
    const has = have().includes(linked.role);
    setBusy(linked.role);
    setFailed(undefined);
    try {
      if (has) {
        await linkedRolesApi.unclaim(client(), props.server.id, linked.role);
        setHave((list) => list.filter((id) => id !== linked.role));
      } else {
        await linkedRolesApi.claim(client(), props.server.id, linked.role);
        setHave((list) => [...list, linked.role]);
      }
      queries.invalidateQueries({
        queryKey: ["linked-roles", props.server.id],
      });
    } catch (error) {
      setFailed({ role: linked.role, error });
    } finally {
      setBusy(undefined);
    }
  }

  return (
    <Show when={roles().length}>
      <LinkedList aria-label={t`Linked roles`}>
        <LinkedHeading>
          <Trans>Linked roles</Trans>
        </LinkedHeading>
        <For each={roles()}>
          {(linked) => {
            const service = () =>
              LINKED_SERVICE_NAMES[linked.service] ?? linked.service;
            return (
              <li>
                <span>
                  <bdi>{props.server.roles.get(linked.role)?.name}</bdi>
                  <small>
                    <Show
                      when={failed()?.role === linked.role}
                      fallback={t`Needs a linked ${service()} account`}
                    >
                      <Trans>
                        Link your {service()} account first in Settings,
                        Connections.
                      </Trans>
                    </Show>
                  </small>
                </span>
                <Button
                  size="sm"
                  variant={have().includes(linked.role) ? "outlined" : "filled"}
                  isDisabled={busy() === linked.role}
                  onPress={() => toggle(linked)}
                >
                  {have().includes(linked.role)
                    ? t`Drop`
                    : t({ message: "Take", context: "linked role" })}
                </Button>
              </li>
            );
          }}
        </For>
      </LinkedList>
    </Show>
  );
}

const LinkedList = styled("ul", {
  base: {
    listStyle: "none",
    margin: 0,
    padding: "12px 16px",
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    "& li": {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: "12px",
    },
    "& li > span": {
      display: "flex",
      flexDirection: "column",
      minWidth: 0,
      fontSize: "14px",
    },
    "& small": {
      fontSize: "12px",
      color: "var(--z-fg-secondary)",
    },
  },
});

const LinkedHeading = styled("li", {
  base: {
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--z-fg-secondary)",
  },
});
