import { type JSX, For, Show } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import {
  type SectionProps,
  Loaded,
  Muted,
  Rows,
  Status,
  num,
  useLoad,
  useStaff,
  when,
} from "./kit";
import { useLabels } from "./labels";
import { Avatar } from "./page";
import { type ServerCensus, type UserServer } from "./staffApi";

/** A name that opens the thing it names (a person, a server, a bot) */
export function EntityLink(props: {
  to: string;
  go?: (to: string) => void;
  children: JSX.Element;
  testid?: string;
}) {
  return (
    <Show when={props.go} fallback={<bdi>{props.children}</bdi>}>
      <LinkButton
        type="button"
        data-testid={props.testid}
        onClick={() => props.go?.(props.to)}
      >
        <bdi>{props.children}</bdi>
      </LinkButton>
    </Show>
  );
}

const LinkButton = styled("button", {
  base: {
    background: "none",
    border: "none",
    padding: 0,
    font: "inherit",
    color: "var(--md-sys-color-primary)",
    cursor: "pointer",
    textDecoration: "underline",
    textAlign: "start",
    _hover: { textDecoration: "none" },
  },
});

/** The invites of a server */
export function ServerInvites(props: SectionProps & { serverId: string }) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const [invites] = useLoad(
    props,
    () => props.serverId,
    (id) => staff.serverInvites(id),
  );
  return (
    <Loaded data={invites}>
      {(list) => (
        <Show
          when={list.length}
          fallback={
            <Muted>
              <Trans>This server has no invites.</Trans>
            </Muted>
          }
        >
          <Rows data-testid="admin-server-invites">
            <For each={list}>
              {(invite) => (
                <li>
                  <div>
                    <span class="grow">
                      <strong dir="ltr">{invite.code}</strong>
                      <br />
                      <small>
                        <Trans>Made by</Trans>{" "}
                        <EntityLink
                          to={`users/${invite.creator_id}`}
                          go={props.go}
                        >
                          {invite.creator_username ?? invite.creator_id}
                        </EntityLink>
                        <Show when={invite.created_at}>
                          {" · "}
                          {when(invite.created_at)}
                        </Show>
                        <Show when={invite.expires_at}>
                          {" · "}
                          <Trans>Ends</Trans> {when(invite.expires_at)}
                        </Show>
                      </small>
                    </span>
                    <Show when={invite.vanity}>
                      <Status tone="info">
                        <Trans>Custom link</Trans>
                      </Status>
                    </Show>
                    <Status>
                      {invite.max_uses
                        ? t`${num(invite.uses)} of ${num(invite.max_uses)} uses`
                        : t`${num(invite.uses)} uses`}
                    </Status>
                  </div>
                </li>
              )}
            </For>
          </Rows>
        </Show>
      )}
    </Loaded>
  );
}

/** A note when the census did not read every member */
export function CensusNote(props: { census: ServerCensus }) {
  const { t } = useLingui();
  return (
    <Show when={!props.census.complete}>
      <Muted>
        {t`Counted among the first ${num(props.census.scanned)} members only.`}
      </Muted>
    </Show>
  );
}

/** The bots that are members of a server */
export function ServerBots(props: SectionProps & { serverId: string }) {
  const staff = useStaff(props);
  const [census] = useLoad(
    props,
    () => props.serverId,
    (id) => staff.serverCensus(id),
  );
  return (
    <Loaded data={census}>
      {(c) => (
        <>
          <Show
            when={c.bots.length}
            fallback={
              <Muted>
                <Trans>No bots in this server.</Trans>
              </Muted>
            }
          >
            <Rows data-testid="admin-server-bots">
              <For each={c.bots}>
                {(bot) => (
                  <li>
                    <div>
                      <span class="grow">
                        <strong>
                          <EntityLink to={`bots/${bot.id}`} go={props.go}>
                            {bot.username}#{bot.discriminator}
                          </EntityLink>
                        </strong>
                        <br />
                        <small>
                          <Show when={bot.owner_id}>
                            <Trans>Owner</Trans>{" "}
                            <EntityLink
                              to={`users/${bot.owner_id}`}
                              go={props.go}
                            >
                              {bot.owner_id}
                            </EntityLink>
                            {" · "}
                          </Show>
                          <Trans>Joined</Trans> {when(bot.joined_at)}
                        </small>
                      </span>
                    </div>
                  </li>
                )}
              </For>
            </Rows>
          </Show>
          <CensusNote census={c} />
        </>
      )}
    </Loaded>
  );
}

/** Reports about a server, newest first */
export function ServerReports(props: SectionProps & { serverId: string }) {
  const staff = useStaff(props);
  const L = useLabels();
  const [cases] = useLoad(
    props,
    () => props.serverId,
    (id) => staff.serverReports(id),
  );
  return (
    <Loaded data={cases}>
      {(list) => (
        <Show
          when={list.length}
          fallback={
            <Muted>
              <Trans>No reports about this server.</Trans>
            </Muted>
          }
        >
          <Rows data-testid="admin-server-reports">
            <For each={list}>
              {(report) => (
                <li>
                  <button
                    type="button"
                    onClick={() => props.go?.(`reports/${report.id}`)}
                  >
                    <span class="grow">
                      <strong>{L.category(report.category)}</strong> ·{" "}
                      {L.caseStatus(report.status)}
                      <br />
                      <small>
                        {report.reference} · {when(report.created_at)}
                      </small>
                    </span>
                  </button>
                </li>
              )}
            </For>
          </Rows>
        </Show>
      )}
    </Loaded>
  );
}

/** The servers of an account, each opening its page */
export function ServerList(
  props: SectionProps & { servers: UserServer[]; empty: JSX.Element },
) {
  return (
    <Show when={props.servers.length} fallback={<Muted>{props.empty}</Muted>}>
      <Rows>
        <For each={props.servers}>
          {(server) => (
            <li>
              <button
                type="button"
                data-testid="admin-user-server"
                onClick={() => props.go?.(`servers/${server.id}`)}
              >
                <Avatar
                  size={28}
                  square
                  name={server.name}
                  src={
                    server.icon && props.files
                      ? `${props.files}/icons/${encodeURIComponent(server.icon)}`
                      : undefined
                  }
                />
                <span class="grow">
                  <strong>
                    <bdi>{server.name}</bdi>
                  </strong>
                </span>
              </button>
            </li>
          )}
        </For>
      </Rows>
    </Show>
  );
}

/** What an account owns and where it is: servers and bots */
export function UserEntities(props: SectionProps & { userId: string }) {
  const staff = useStaff(props);
  const [overview] = useLoad(
    props,
    () => props.userId,
    (id) => staff.userOverview(id),
  );
  return (
    <Loaded data={overview}>
      {(o) => (
        <Stack data-testid="admin-user-entities">
          <h4>
            <Trans>Servers they own</Trans>
          </h4>
          <ServerList
            {...props}
            servers={o.owned}
            empty={<Trans>None.</Trans>}
          />
          <h4>
            <Trans>Other servers they are in</Trans>{" "}
            <small>{num(o.member_of_total)}</small>
          </h4>
          <ServerList
            {...props}
            servers={o.member_of}
            empty={<Trans>None.</Trans>}
          />
          <h4>
            <Trans>Bots they own</Trans>
          </h4>
          <Show
            when={o.bots.length}
            fallback={
              <Muted>
                <Trans>None.</Trans>
              </Muted>
            }
          >
            <Rows>
              <For each={o.bots}>
                {(bot) => (
                  <li>
                    <button
                      type="button"
                      onClick={() => props.go?.(`bots/${bot.id}`)}
                    >
                      <span class="grow">
                        <strong>
                          <bdi>
                            {bot.username}#{bot.discriminator}
                          </bdi>
                        </strong>
                      </span>
                      <Show when={bot.public}>
                        <Status tone="info">
                          <Trans>Public</Trans>
                        </Status>
                      </Show>
                    </button>
                  </li>
                )}
              </For>
            </Rows>
          </Show>
        </Stack>
      )}
    </Loaded>
  );
}

const Stack = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    "& h4": { margin: "6px 0 0", fontSize: "13px" },
    "& h4 small": { color: "var(--z-fg-muted)", fontWeight: 400 },
  },
});
