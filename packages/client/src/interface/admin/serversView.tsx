import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

import {
  type SectionProps,
  ActionButton,
  Buttons,
  Facts,
  Loaded,
  Muted,
  Rows,
  Search,
  Stack,
  Status,
  can,
  num,
  useActions,
  useLoad,
  useStaff,
  when,
} from "./kit";
import { who } from "./labels";
import { Avatar, Box, Columns, CopyId, Page } from "./page";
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
  // the open server is in the address: /admin/servers/<id>
  const openId = () => props.path?.[0];
  const setOpenId = (id: string | undefined) =>
    props.go?.(id ? `servers/${id}` : "servers");
  const [server, reloadServer] = useLoad(props, openId, (id) =>
    staff.server(id),
  );
  const [to, setTo] = createSignal("");
  const [name, setName] = createSignal<string>();
  const [about, setAbout] = createSignal<string>();

  function edit(
    s: ServerDetail,
    change: {
      name?: string;
      description?: string;
      clear_icon?: boolean;
      clear_banner?: boolean;
    },
    words: string,
  ) {
    actions.ask({
      title: t`Change the server`,
      summary: `${s.name}: ${words}`,
      reason: true,
      run: (reason) => staff.editServer(s.id, reason, change),
      done: () => {
        setName(undefined);
        setAbout(undefined);
        reload();
        reloadServer();
      },
    });
  }
  const pic = (tag: "icons" | "banners", fileId?: string | null) =>
    fileId && props.files
      ? `${props.files}/${tag}/${encodeURIComponent(fileId)}`
      : undefined;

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
      <Show when={!openId()}>
        <Search
          placeholder={t`Server name or id`}
          initial={search()}
          onSearch={(text) => setSearch(text)}
        />
      </Show>
      <actions.Done />
      <Show when={!openId()}>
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
      </Show>
        <Show when={openId()}>
          <Loaded data={server}>
            {(s) => (
              <Page
                back={{ label: t`Servers`, onClick: () => setOpenId(undefined) }}
                picture={
                  <Avatar size={56} square name={s.name} src={pic("icons", s.icon)} />
                }
                title={<bdi>{s.name}</bdi>}
                subtitle={
                  <>
                    <CopyId id={s.id} />
                    <ServerMarks server={s} />
                  </>
                }
              >
              <Columns>
              <div>
              <Box title={t`As members see it`}>
                <Banner
                  style={
                    pic("banners", s.banner)
                      ? { "background-image": `url("${pic("banners", s.banner)}")` }
                      : undefined
                  }
                />
                <Show
                  when={s.description}
                  fallback={
                    <Muted>
                      <Trans>No description.</Trans>
                    </Muted>
                  }
                >
                  <p dir="auto" style={{ "white-space": "pre-wrap", "unicode-bidi": "plaintext" }}>
                    {s.description}
                  </p>
                </Show>
              </Box>
              <Show when={s.channel_list?.length}>
                <Box title={t`Channels (${num(s.channel_list!.length)})`}>
                  <ChannelGrid>
                    <For each={s.channel_list}>
                      {(c) => (
                        <span>
                          <Icon
                            name={c.kind === "Voice" ? "speaker-high" : "hash"}
                            size={14}
                          />
                          <bdi>{c.name}</bdi>
                          <Show when={c.nsfw}>
                            <Status tone="bad">18+</Status>
                          </Show>
                        </span>
                      )}
                    </For>
                  </ChannelGrid>
                </Box>
              </Show>
              <Show when={props.owner}>
                <Box title={t`Owner: change the server`} tone="warn" testid="admin-server-owner-edit">
                  <Field>
                    <span>
                      <Trans>Name (1 to 32)</Trans>
                    </span>
                    <input
                      data-testid="admin-server-edit-name"
                      maxLength={32}
                      value={name() ?? s.name}
                      onInput={(e) => setName(e.currentTarget.value)}
                    />
                  </Field>
                  <Field>
                    <span>
                      <Trans>Description (empty removes it)</Trans>
                    </span>
                    <textarea
                      dir="auto"
                      rows={4}
                      maxLength={1024}
                      value={about() ?? s.description ?? ""}
                      onInput={(e) => setAbout(e.currentTarget.value)}
                    />
                  </Field>
                  <Buttons>
                    <ActionButton
                      testid="admin-server-edit-save"
                      disabled={
                        (name() === undefined || name()!.trim() === s.name || !name()!.trim()) &&
                        (about() === undefined || about()!.trim() === (s.description ?? ""))
                      }
                      onClick={() => {
                        const change: { name?: string; description?: string } = {};
                        if (name() !== undefined && name()!.trim() && name()!.trim() !== s.name)
                          change.name = name()!.trim();
                        if (about() !== undefined && about()!.trim() !== (s.description ?? ""))
                          change.description = about()!.trim();
                        edit(s, change, Object.keys(change).join(", "));
                      }}
                    >
                      <Trans>Save</Trans>
                    </ActionButton>
                    <Show when={s.icon}>
                      <ActionButton danger onClick={() => edit(s, { clear_icon: true }, t`remove the picture`)}>
                        <Trans>Remove the picture</Trans>
                      </ActionButton>
                    </Show>
                    <Show when={s.banner}>
                      <ActionButton danger onClick={() => edit(s, { clear_banner: true }, t`remove the banner`)}>
                        <Trans>Remove the banner</Trans>
                      </ActionButton>
                    </Show>
                  </Buttons>
                </Box>
              </Show>
              </div>
              <div>
              <Card data-testid="admin-server">
                <Facts>
                  <dt>
                    <Trans>Owner</Trans>
                  </dt>
                  <dd>{who(s.owner_username, s.owner_id)}</dd>
                  <dt>
                    <Trans>Members</Trans>
                  </dt>
                  <dd>{num(s.members)}</dd>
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
              </div>
              </Columns>
              </Page>
            )}
          </Loaded>
        </Show>
      <actions.Dialog />
    </Stack>
  );
}

const Banner = styled("div", {
  base: {
    height: "140px",
    borderRadius: "12px",
    background: "linear-gradient(135deg, #4C1D95, #1E3A8A)",
    backgroundSize: "cover",
    backgroundPosition: "center",
  },
});

const ChannelGrid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
    gap: "4px 12px",
    fontSize: "14px",
    color: "var(--z-fg-secondary)",
    maxHeight: "320px",
    overflowY: "auto",
    "& > span": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      minWidth: 0,
    },
    "& bdi": { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  },
});
