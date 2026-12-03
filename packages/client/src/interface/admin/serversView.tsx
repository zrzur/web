import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import {
  type SectionProps,
  ActionButton,
  Buttons,
  Facts,
  Loaded,
  Muted,
  PickOne,
  Rows,
  Search,
  Split,
  Stack,
  Status,
  can,
  useActions,
  useLoad,
  useStaff,
  when,
} from "./kit";
import { who } from "./labels";
import { Card, Field } from "./parts";
import {
  type ServerAction,
  type ServerDetail,
  type ServerRow,
  SERVER_FLAG,
} from "./staffApi";

/** Official, verified, partner and 18+ labels of a server */
export function ServerMarks(props: { server: ServerRow }) {
  return (
    <>
      <Show when={props.server.flags & SERVER_FLAG.official}>
        <Status tone="good">
          <Trans>Official</Trans>
        </Status>
      </Show>
      <Show when={props.server.flags & SERVER_FLAG.verified}>
        <Status tone="info">
          <Trans>Verified</Trans>
        </Status>
      </Show>
      <Show when={props.server.flags & SERVER_FLAG.partner}>
        <Status tone="info">
          <Trans>Partner</Trans>
        </Status>
      </Show>
      <Show when={props.server.nsfw}>
        <Status tone="warn">18+</Status>
      </Show>
    </>
  );
}

/** Servers: find any server, see it, and act on it */
export function ServersSection(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const actions = useActions(props);

  const [search, setSearch] = createSignal("");
  const [list, reload] = useLoad(
    props,
    () => ({ q: search() }),
    (s) => staff.servers(s.q || undefined),
  );
  const [openId, setOpenId] = createSignal<string>();
  const [server, reloadServer] = useLoad(props, openId, (id) =>
    staff.server(id),
  );
  const [to, setTo] = createSignal("");

  function act(s: ServerDetail, action: ServerAction) {
    const words: Record<ServerAction, string> = {
      unverify: t`Take the Verified mark`,
      unpartner: t`End the partnership`,
      mark_nsfw: t`Mark as 18+`,
      unmark_nsfw: t`Remove the 18+ mark`,
      transfer: t`Give the server to another owner`,
      delete: t`Delete the server`,
    };
    setTo("");
    actions.ask({
      title: words[action],
      summary: `${words[action]}: ${s.name}`,
      fields: () => (
        <Show when={action === "transfer"}>
          <Field>
            <span>
              <Trans>
                Account id of the new owner (a member of the server)
              </Trans>
            </span>
            <input
              data-testid="admin-transfer-to"
              maxLength={26}
              value={to()}
              onInput={(e) => setTo(e.currentTarget.value.trim())}
            />
          </Field>
        </Show>
      ),
      fieldsReady: () => action !== "transfer" || to().length === 26,
      reason: true,
      run: (reason) =>
        staff.serverAction(
          s.id,
          action,
          reason,
          action === "transfer" ? to() : undefined,
        ),
      done: () => {
        if (action === "delete") setOpenId(undefined);
        reload();
        reloadServer();
      },
    });
  }

  return (
    <Stack data-testid="admin-servers">
      <Search
        placeholder={t`Server name or id`}
        onSearch={(text) => {
          setSearch(text);
          setOpenId(undefined);
        }}
      />
      <actions.Done />
      <Split>
        <Loaded data={list}>
          {(rows) => (
            <Show
              when={rows.length}
              fallback={
                <Muted>
                  <Trans>No server found.</Trans>
                </Muted>
              }
            >
              <Rows>
                <For each={rows}>
                  {(row) => (
                    <li data-active={openId() === row.id ? "" : undefined}>
                      <button
                        type="button"
                        data-testid="admin-server-row"
                        onClick={() => setOpenId(row.id)}
                      >
                        <span class="grow">
                          <strong>{row.name}</strong>
                          <br />
                          <small>{who(row.owner_username, row.owner_id)}</small>
                        </span>
                        <ServerMarks server={row} />
                      </button>
                    </li>
                  )}
                </For>
              </Rows>
            </Show>
          )}
        </Loaded>
        <Show
          when={openId()}
          fallback={
            <PickOne>
              <Trans>Open a server to see it.</Trans>
            </PickOne>
          }
        >
          <Loaded data={server}>
            {(s) => (
              <Card data-testid="admin-server">
                <h2>
                  {s.name} <ServerMarks server={s} />
                </h2>
                <Show when={s.description}>
                  <p>{s.description}</p>
                </Show>
                <Facts>
                  <dt>
                    <Trans>Server id</Trans>
                  </dt>
                  <dd>{s.id}</dd>
                  <dt>
                    <Trans>Owner</Trans>
                  </dt>
                  <dd>{who(s.owner_username, s.owner_id)}</dd>
                  <dt>
                    <Trans>Members</Trans>
                  </dt>
                  <dd>{s.members.toLocaleString()}</dd>
                  <dt>
                    <Trans>Channels</Trans>
                  </dt>
                  <dd>{s.channels}</dd>
                  <dt>
                    <Trans>Roles</Trans>
                  </dt>
                  <dd>{s.roles}</dd>
                  <dt>
                    <Trans>Created</Trans>
                  </dt>
                  <dd>{when(s.created_at)}</dd>
                  <dt>
                    <Trans>Reports about it</Trans>
                  </dt>
                  <dd>{s.reports_about}</dd>
                </Facts>
                <Muted>
                  <Trans>
                    Verified and Partner are given only by approving an
                    application, in Badges and programs.
                  </Trans>
                </Muted>
                <Show when={can(props, "platform.servers.restrict")}>
                  <Buttons>
                    <Show when={s.flags & SERVER_FLAG.verified}>
                      <ActionButton onClick={() => act(s, "unverify")}>
                        <Trans>Take the Verified mark</Trans>
                      </ActionButton>
                    </Show>
                    <Show when={s.flags & SERVER_FLAG.partner}>
                      <ActionButton onClick={() => act(s, "unpartner")}>
                        <Trans>End the partnership</Trans>
                      </ActionButton>
                    </Show>
                    <ActionButton
                      testid="admin-server-nsfw"
                      onClick={() =>
                        act(s, s.nsfw ? "unmark_nsfw" : "mark_nsfw")
                      }
                    >
                      {s.nsfw ? t`Remove the 18+ mark` : t`Mark as 18+`}
                    </ActionButton>
                    <Show
                      when={props.owner && !(s.flags & SERVER_FLAG.official)}
                    >
                      <ActionButton onClick={() => act(s, "transfer")}>
                        <Trans>Give to another owner</Trans>
                      </ActionButton>
                      <ActionButton
                        testid="admin-server-delete"
                        danger
                        onClick={() => act(s, "delete")}
                      >
                        <Trans>Delete the server</Trans>
                      </ActionButton>
                    </Show>
                  </Buttons>
                </Show>
              </Card>
            )}
          </Loaded>
        </Show>
      </Split>
      <actions.Dialog />
    </Stack>
  );
}
