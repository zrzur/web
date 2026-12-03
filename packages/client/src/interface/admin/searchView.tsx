import { For, Show } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import { type SectionProps, Muted, can, useLoad, useStaff } from "./kit";
import { Ago, Box, Page, Table, TableBox } from "./page";
import type { BotRow, ServerRow, Ticket, UserRow } from "./staffApi";

type Found = {
  users?: UserRow[];
  servers?: ServerRow[];
  bots?: BotRow[];
  tickets?: Ticket[];
};

/**
 * One search over what the person may read: people, servers, bots and
 * tickets (by subject, by the person's id, or a ticket's own id). A list
 * their rank may not read is left out.
 */
export function SearchSection(props: SectionProps & { query: string }) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const go = (to: string) => props.go?.(to);

  const [found] = useLoad(
    props,
    // waits for the rank's permissions: before they load, every list would
    // be skipped and the page would wrongly say nothing was found
    () => (props.permissions?.length && props.query) || false,
    async (text) => {
      const out: Found = {};
      let failed: unknown;
      let tried = 0;
      const quiet = <T,>(job: Promise<T>) => {
        tried++;
        return job.catch((error) => {
          failed = error;
          return undefined;
        });
      };
      await Promise.all([
        can(props, "platform.users.read") &&
          quiet(staff.users(text)).then((x) => (out.users = x)),
        can(props, "platform.servers.read") &&
          quiet(staff.servers(text)).then((x) => (out.servers = x)),
        can(props, "platform.users.read") &&
          quiet(staff.bots(text)).then((x) => (out.bots = x)),
        can(props, "platform.support.read") &&
          quiet(staff.tickets({ q: text })).then((x) => (out.tickets = x)),
      ]);
      // every list failed (a session that ended, the server down): say so,
      // never "nothing found"
      if (tried && failed !== undefined && Object.values(out).every((x) => x === undefined))
        throw failed;
      return out;
    },
  );

  const total = () => {
    const f = found.latest;
    return (
      (f?.users?.length ?? 0) +
      (f?.servers?.length ?? 0) +
      (f?.bots?.length ?? 0) +
      (f?.tickets?.length ?? 0)
    );
  };

  return (
    <Page
      testid="admin-search-page"
      title={<Trans>Search results</Trans>}
      subtitle={<bdi>“{props.query}”</bdi>}
    >
      <Show when={found.loading && !found.latest}>
        <Muted>
          <Trans>Searching…</Trans>
        </Muted>
      </Show>
      <Show when={found.error}>
        <Muted role="alert">
          <Trans>The search did not work. Try again in a moment.</Trans>
        </Muted>
      </Show>
      <Show when={!found.error && found.latest && total() === 0}>
        <Muted>
          <Trans>Nothing found. Try a name, a username or an id.</Trans>
        </Muted>
      </Show>
      <Show when={found.latest?.users?.length}>
        <Box title={t`People`}>
          <TableBox>
            <Table>
              <tbody>
                <For each={found.latest?.users}>
                  {(user) => (
                    <tr onClick={() => go(`users/${user.id}`)}>
                      <td>
                        <div class="main">
                          <bdi>{user.display_name ?? user.username}</bdi>
                        </div>
                        <div class="sub">
                          <bdi>
                            {user.username}#{user.discriminator}
                          </bdi>
                        </div>
                      </td>
                      <td class="sub">
                        <Ago ms={user.created_at} />
                      </td>
                    </tr>
                  )}
                </For>
              </tbody>
            </Table>
          </TableBox>
        </Box>
      </Show>
      <Show when={found.latest?.servers?.length}>
        <Box title={t`Servers`}>
          <TableBox>
            <Table>
              <tbody>
                <For each={found.latest?.servers}>
                  {(server) => (
                    <tr onClick={() => go(`servers/${server.id}`)}>
                      <td>
                        <div class="main">
                          <bdi>{server.name}</bdi>
                        </div>
                        <div class="sub">
                          <bdi>{server.owner_username ?? server.owner_id}</bdi>
                        </div>
                      </td>
                      <td class="sub">
                        <Ago ms={server.created_at} />
                      </td>
                    </tr>
                  )}
                </For>
              </tbody>
            </Table>
          </TableBox>
        </Box>
      </Show>
      <Show when={found.latest?.bots?.length}>
        <Box title={t`Bots`}>
          <TableBox>
            <Table>
              <tbody>
                <For each={found.latest?.bots}>
                  {(bot) => (
                    <tr onClick={() => go(`bots/${bot.id}`)}>
                      <td>
                        <div class="main">
                          <bdi>{bot.username ?? bot.id}</bdi>
                        </div>
                        <div class="sub">
                          <bdi>{bot.owner_username ?? bot.owner_id}</bdi>
                        </div>
                      </td>
                    </tr>
                  )}
                </For>
              </tbody>
            </Table>
          </TableBox>
        </Box>
      </Show>
      <Show when={found.latest?.tickets?.length}>
        <Box title={t`Tickets`}>
          <TableBox>
            <Table>
              <tbody>
                <For each={found.latest?.tickets}>
                  {(ticket) => (
                    <tr onClick={() => go(`tickets/${ticket.id}`)}>
                      <td>
                        <div class="main">
                          <bdi>{ticket.subject}</bdi>
                        </div>
                        <div class="sub">
                          <bdi>{ticket.user ?? ticket.user_id}</bdi>
                        </div>
                      </td>
                      <td class="sub">
                        <Ago ms={ticket.updated_at} />
                      </td>
                    </tr>
                  )}
                </For>
              </tbody>
            </Table>
          </TableBox>
        </Box>
      </Show>
    </Page>
  );
}
