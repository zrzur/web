import { For, Show, createEffect, createSignal, on } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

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
  Tabs,
  can,
  num,
  useActions,
  useLoad,
  useStaff,
  when,
} from "./kit";
import { who } from "./labels";
import { Avatar, Box, Columns, CopyId, Page, PicturePick } from "./page";
import {
  PersonPicker,
  ServerChannels,
  ServerMembers,
  ServerRoles,
} from "./serverParts";
import { Card, Field } from "./parts";
import {
  EntityLink,
  ServerBots,
  ServerInvites,
  ServerReports,
} from "./serverMore";
import {
  type ServerAction,
  type ServerDetail,
  type ServerRow,
  type UserRow,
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
  const [to, setTo] = createSignal<UserRow>();
  const [name, setName] = createSignal<string>();
  const [about, setAbout] = createSignal<string>();
  const [newIcon, setNewIcon] = createSignal<File>();
  const [newBanner, setNewBanner] = createSignal<File>();
  const [tab, setTab] = createSignal<
    "about" | "channels" | "roles" | "members" | "invites" | "bots" | "reports"
  >("about");
  // another server opens on its first tab
  createEffect(on(openId, () => setTab("about"), { defer: true }));

  function edit(
    s: ServerDetail,
    change: {
      name?: string;
      description?: string;
      clear_icon?: boolean;
      clear_banner?: boolean;
    },
    words: string,
    pictures?: { icon?: File; banner?: File },
  ) {
    actions.ask({
      title: t`Change the server`,
      summary: `${s.name}: ${words}`,
      reason: true,
      run: async (reason) => {
        // the pictures go up only now, after the code was confirmed
        const files: { icon?: string; banner?: string } = {};
        if (pictures?.icon && props.upload)
          files.icon = await props.upload("icons", pictures.icon);
        if (pictures?.banner && props.upload)
          files.banner = await props.upload("banners", pictures.banner);
        return staff.editServer(s.id, reason, { ...change, ...files });
      },
      done: () => {
        setName(undefined);
        setAbout(undefined);
        setNewIcon(undefined);
        setNewBanner(undefined);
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
    setTo(undefined);
    actions.ask({
      title: words[action],
      summary:
        action === "transfer"
          ? t`${s.name}: give it to another account. They become the owner; the old owner stays a member. Use this when the owner's account was stolen.`
          : `${words[action]}: ${s.name}`,
      fields: () => (
        <Show when={action === "transfer"}>
          <Field as="div">
            <span>
              <Trans>The new owner</Trans>
            </span>
            <PersonPicker
              api={props.api}
              onEnded={props.onEnded}
              picked={to()}
              onPick={setTo}
              testid="admin-transfer-to"
            />
          </Field>
        </Show>
      ),
      fieldsReady: () =>
        action !== "transfer" || (!!to() && to()!.id !== s.owner_id),
      reason: true,
      run: (reason) =>
        staff.serverAction(
          s.id,
          action,
          reason,
          action === "transfer" ? to()!.id : undefined,
        ),
      done: () => {
        if (action === "delete") setOpenId(undefined);
        reload();
        reloadServer();
      },
    });
  }

  // a new server for any account, with the app's usual channels and roles
  const [newName, setNewName] = createSignal("");
  const [newAbout, setNewAbout] = createSignal("");
  const [newOwner, setNewOwner] = createSignal<UserRow>();
  function create() {
    setNewName("");
    setNewAbout("");
    setNewOwner(undefined);
    let made: string | undefined;
    actions.ask({
      title: t`Create a server`,
      summary: t`A new server with the usual channels and roles, owned by the person you choose.`,
      reason: true,
      fields: () => (
        <>
          <Field>
            <span>
              <Trans>Name</Trans>
            </span>
            <input
              dir="auto"
              maxLength={32}
              data-testid="admin-new-server-name"
              value={newName()}
              onInput={(e) => setNewName(e.currentTarget.value)}
            />
          </Field>
          <Field as="div">
            <span>
              <Trans>Owner</Trans>
            </span>
            <PersonPicker
              api={props.api}
              onEnded={props.onEnded}
              picked={newOwner()}
              onPick={setNewOwner}
              testid="admin-new-server-owner"
            />
          </Field>
          <Field>
            <span>
              <Trans>Description (optional)</Trans>
            </span>
            <textarea
              dir="auto"
              rows={2}
              maxLength={1024}
              value={newAbout()}
              onInput={(e) => setNewAbout(e.currentTarget.value)}
            />
          </Field>
        </>
      ),
      fieldsReady: () => newName().trim().length >= 1 && !!newOwner(),
      run: async (reason) => {
        const out = await staff.createServer(
          newName().trim(),
          newOwner()!.id,
          reason,
          newAbout().trim() || undefined,
        );
        made = out.id;
      },
      done: () => {
        reload();
        if (made) setOpenId(made);
      },
    });
  }

  return (
    <Stack data-testid="admin-servers">
      <Show when={!openId()}>
        <TopRow>
          <Search
            placeholder={t`Server name or id`}
            initial={search()}
            onSearch={(text) => setSearch(text)}
          />
          <Show when={props.owner}>
            <ActionButton primary testid="admin-server-create" onClick={create}>
              <Trans>Create a server</Trans>
            </ActionButton>
          </Show>
        </TopRow>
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
              <Tabs
                value={tab()}
                onChange={setTab}
                tabs={[
                  { id: "about", label: t`About` },
                  { id: "channels", label: t`Channels`, count: s.channel_list?.length ?? s.channels },
                  { id: "roles", label: t`Roles`, count: s.roles },
                  { id: "members", label: t`Members`, count: s.members },
                  { id: "invites", label: t`Invites` },
                  { id: "bots", label: t`Bots` },
                  ...(can(props, "platform.reports.read")
                    ? [
                        {
                          id: "reports" as const,
                          label: t`Reports`,
                          count: s.reports_about,
                        },
                      ]
                    : []),
                ]}
              />
              <Show when={tab() === "channels"}>
                <ServerChannels
                  {...props}
                  server={s}
                  ask={actions.ask}
                  done={() => reloadServer()}
                />
              </Show>
              <Show when={tab() === "roles"}>
                <ServerRoles {...props} server={s} ask={actions.ask} />
              </Show>
              <Show when={tab() === "members"}>
                <ServerMembers {...props} server={s} />
              </Show>
              <Show when={tab() === "invites"}>
                <ServerInvites {...props} serverId={s.id} />
              </Show>
              <Show when={tab() === "bots"}>
                <ServerBots {...props} serverId={s.id} />
              </Show>
              <Show when={tab() === "reports"}>
                <ServerReports {...props} serverId={s.id} />
              </Show>
              <Show when={tab() === "about"}>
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
                  <PicturePick
                    label={t`Server picture`}
                    shape="square"
                    current={pic("icons", s.icon)}
                    file={newIcon()}
                    onPick={setNewIcon}
                    testid="admin-server-pick-icon"
                  />
                  <PicturePick
                    label={t`Server banner`}
                    shape="wide"
                    current={pic("banners", s.banner)}
                    file={newBanner()}
                    onPick={setNewBanner}
                    testid="admin-server-pick-banner"
                  />
                  <Buttons>
                    <ActionButton
                      testid="admin-server-edit-pictures"
                      disabled={!newIcon() && !newBanner()}
                      onClick={() =>
                        edit(s, {}, t`new pictures`, {
                          icon: newIcon(),
                          banner: newBanner(),
                        })
                      }
                    >
                      <Trans>Save the pictures</Trans>
                    </ActionButton>
                  </Buttons>
                </Box>
              </Show>
              </Show>
              </div>
              <div>
              <Card data-testid="admin-server">
                <Facts>
                  <dt>
                    <Trans>Owner</Trans>
                  </dt>
                  <dd>
                    <EntityLink
                      to={`users/${s.owner_id}`}
                      go={props.go}
                      testid="admin-server-owner"
                    >
                      {who(s.owner_username, s.owner_id)}
                    </EntityLink>
                  </dd>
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
                  <dt>
                    <Trans>On Discover</Trans>
                  </dt>
                  <dd>{s.discoverable ? t`Listed` : t`Not listed`}</dd>
                  <dt>
                    <Trans>Status</Trans>
                  </dt>
                  <dd>
                    <ServerMarks server={s} />
                    <Show when={!s.flags && !s.nsfw}>
                      <Trans>An ordinary server</Trans>
                    </Show>
                  </dd>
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

const TopRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    "& > :first-child": { flex: 1, minWidth: 0 },
  },
});
