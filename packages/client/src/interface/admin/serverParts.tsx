import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

import {
  type PendingAction,
  type SectionProps,
  ActionButton,
  Loaded,
  Muted,
  Rows,
  Status,
  can,
  fileUrl,
  useLoad,
  useStaff,
} from "./kit";
import { sessionEnded } from "./adminApi";
import { Ago, Avatar } from "./page";
import { Field } from "./parts";
import type { ServerDetail, ServerMember, UserRow } from "./staffApi";
import { ColourWell } from "@revolt/ui/components/design/ColourWell";

/*
 * The inside of a server for the team (owner, 2026-12-03): its channels,
 * roles and members, each changed through the confirm step. Lists come a
 * page at a time from the server, so a server of a million members opens
 * as fast as one of ten.
 */

type Ask = (action: PendingAction) => void;

/** Find an account by name, @username or id, and pick it */
export function PersonPicker(props: {
  api: SectionProps["api"];
  onEnded: () => void;
  picked: UserRow | undefined;
  onPick: (user: UserRow | undefined) => void;
  testid?: string;
}) {
  const { t } = useLingui();
  const staff = useStaff(props as SectionProps);
  const [text, setText] = createSignal("");
  const [query, setQuery] = createSignal("");
  let timer: ReturnType<typeof setTimeout> | undefined;
  const [found] = useLoad(
    props as SectionProps,
    () => (query().length >= 2 ? query() : false),
    (q) => staff.users(q as string),
  );
  return (
    <PickerBox data-testid={props.testid}>
      <Show
        when={props.picked}
        fallback={
          <>
            <input
              type="search"
              dir="auto"
              maxLength={64}
              data-testid={props.testid ? `${props.testid}-search` : undefined}
              placeholder={t`Name, @username or account id`}
              value={text()}
              onInput={(e) => {
                const v = e.currentTarget.value;
                setText(v);
                clearTimeout(timer);
                // asks the server only after typing stops for a moment
                timer = setTimeout(() => setQuery(v.trim().replace(/^@/, "")), 250);
              }}
            />
            <Show when={query().length >= 2}>
              <Loaded data={found}>
                {(rows) => (
                  <Show
                    when={rows.filter((r) => !r.bot).length}
                    fallback={
                      <Muted>
                        <Trans>No account found.</Trans>
                      </Muted>
                    }
                  >
                    <Rows>
                      <For each={rows.filter((r) => !r.bot).slice(0, 6)}>
                        {(row) => (
                          <li>
                            <button
                              type="button"
                              data-testid="admin-person-option"
                              onClick={() => props.onPick(row)}
                            >
                              <Avatar size={28} name={row.display_name ?? row.username} />
                              <span class="grow">
                                <strong>
                                  <bdi>{row.display_name ?? row.username}</bdi>
                                </strong>{" "}
                                <small>
                                  <bdi>
                                    @{row.username}#{row.discriminator}
                                  </bdi>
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
            </Show>
          </>
        }
      >
        {(user) => (
          <div class="picked">
            <Avatar size={32} name={user().display_name ?? user().username} />
            <span class="grow">
              <strong>
                <bdi>{user().display_name ?? user().username}</bdi>
              </strong>
              <small>
                <bdi>
                  @{user().username}#{user().discriminator}
                </bdi>
              </small>
            </span>
            <button type="button" onClick={() => props.onPick(undefined)}>
              <Trans>Change</Trans>
            </button>
          </div>
        )}
      </Show>
    </PickerBox>
  );
}

/** The channels of a server; edit or delete one */
export function ServerChannels(
  props: SectionProps & { server: ServerDetail; ask: Ask; done: () => void },
) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const [name, setName] = createSignal("");
  const [about, setAbout] = createSignal("");
  const [adult, setAdult] = createSignal(false);
  const mayEdit = () => props.owner || can(props, "platform.servers.restrict");
  const kindName = (kind: string) =>
    ({
      Text: t`Text`,
      Voice: t`Voice`,
      Announcement: t`Announcement`,
      Forum: t`Forum`,
      Thread: t`Thread`,
      Ticket: t`Ticket`,
    })[kind] ?? kind;

  type Channel = NonNullable<ServerDetail["channel_list"]>[number];
  function edit(c: Channel) {
    setName(c.name);
    setAbout(c.description ?? "");
    setAdult(!!c.nsfw);
    props.ask({
      title: t`Change a channel`,
      summary: `${props.server.name}: #${c.name}`,
      reason: true,
      fields: () => (
        <>
          <Field>
            <span>
              <Trans>Name</Trans>
            </span>
            <input
              data-testid="admin-channel-name"
              dir="auto"
              maxLength={32}
              value={name()}
              onInput={(e) => setName(e.currentTarget.value)}
            />
          </Field>
          <Field>
            <span>
              <Trans>Description</Trans>
            </span>
            <textarea
              dir="auto"
              rows={3}
              maxLength={1024}
              value={about()}
              onInput={(e) => setAbout(e.currentTarget.value)}
            />
          </Field>
          <label class="check">
            <input
              type="checkbox"
              checked={adult()}
              onChange={(e) => setAdult(e.currentTarget.checked)}
            />
            <Trans>18+ channel</Trans>
          </label>
        </>
      ),
      fieldsReady: () =>
        !!name().trim() &&
        (name().trim() !== c.name ||
          about().trim() !== (c.description ?? "") ||
          adult() !== !!c.nsfw),
      run: (reason) => {
        const change: { name?: string; description?: string; nsfw?: boolean } = {};
        if (name().trim() !== c.name) change.name = name().trim();
        if (about().trim() !== (c.description ?? "")) change.description = about().trim();
        if (adult() !== !!c.nsfw) change.nsfw = adult();
        return staff.editChannel(props.server.id, c.id, reason, change);
      },
      done: props.done,
    });
  }

  // channels under their category, in the server's order; the rest last
  const groups = () => {
    const all = props.server.channel_list ?? [];
    const byId = new Map(all.map((c) => [c.id, c]));
    const seen = new Set<string>();
    const out: { title: string | null; channels: Channel[] }[] = [];
    for (const category of props.server.categories ?? []) {
      const channels = category.channels
        .map((id) => byId.get(id))
        .filter((c): c is Channel => !!c);
      channels.forEach((c) => seen.add(c.id));
      out.push({ title: category.title, channels });
    }
    const rest = all.filter((c) => !seen.has(c.id));
    if (rest.length) out.unshift({ title: null, channels: rest });
    return out;
  };

  function remove(c: Channel) {
    props.ask({
      title: t`Delete a channel`,
      summary: t`${props.server.name}: delete #${c.name} and its messages`,
      reason: true,
      run: (reason) => staff.deleteChannel(props.server.id, c.id, reason),
      done: props.done,
    });
  }

  return (
    <Show
      when={props.server.channel_list?.length}
      fallback={
        <Muted>
          <Trans>This server has no channels.</Trans>
        </Muted>
      }
    >
      <For each={groups()}>
        {(group) => (
          <>
            <Show when={group.title !== null}>
              <GroupTitle>
                <bdi>{group.title}</bdi>
              </GroupTitle>
            </Show>
            <Rows data-testid="admin-server-channels">
              <For each={group.channels}>
                  {(c) => (
                    <li>
                      <div>
                        <Icon name={c.kind === "Voice" ? "speaker-high" : "hash"} size={16} />
                        <span class="grow">
                          <strong>
                            <bdi>{c.name}</bdi>
                          </strong>
                          <Show when={c.description}>
                            <br />
                            <small dir="auto">{c.description}</small>
                          </Show>
                        </span>
                        <Show when={c.nsfw}>
                          <Status tone="bad">18+</Status>
                        </Show>
                        <Show when={mayEdit()}>
                          <ActionButton testid="admin-channel-edit" onClick={() => edit(c)}>
                            <Trans>Change</Trans>
                          </ActionButton>
                        </Show>
                        <Show when={props.owner}>
                          <ActionButton danger onClick={() => remove(c)}>
                            <Trans>Delete</Trans>
                          </ActionButton>
                        </Show>
                      </div>
                    </li>
                  )}
                </For>
            </Rows>
          </>
        )}
      </For>
    </Show>
  );
}

/** The roles of a server, by rank; rename or recolour one */
export function ServerRoles(
  props: SectionProps & { server: ServerDetail; ask: Ask },
) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const [roles, reload] = useLoad(props, () => props.server.id, (id) => staff.serverRoles(id));
  const [census] = useLoad(props, () => props.server.id, (id) => staff.serverCensus(id));
  const [name, setName] = createSignal("");
  const [colour, setColour] = createSignal("");
  const mayEdit = () => props.owner || can(props, "platform.servers.restrict");
  const colourOk = () => !colour() || /^#[0-9a-fA-F]{6}$/.test(colour());

  const permissionsText = (bits?: number) => {
    const count = countBits(bits);
    return t`${count} permissions`;
  };
  const membersText = (roleId: string) => {
    const c = census();
    const count = `${c?.role_members[roleId] ?? 0}${c?.complete ? "" : "+"}`;
    return t`${count} members`;
  };

  function edit(role: { id: string; name: string; colour?: string | null }) {
    setName(role.name);
    setColour(role.colour && /^#[0-9a-fA-F]{6}$/.test(role.colour) ? role.colour : "");
    props.ask({
      title: t`Change a role`,
      summary: `${props.server.name}: ${role.name}`,
      reason: true,
      fields: () => (
        <>
          <Field>
            <span>
              <Trans>Name</Trans>
            </span>
            <input
              data-testid="admin-role-name"
              dir="auto"
              maxLength={32}
              value={name()}
              onInput={(e) => setName(e.currentTarget.value)}
            />
          </Field>
          <Field>
            <span>
              <Trans>Colour (empty for none)</Trans>
            </span>
            <span class="colour">
              <ColourWell
                label={t`Colour`}
                value={colour() || "#99AAB5"}
                onInput={(value) => setColour(value.toUpperCase())}
              />
              <input
                dir="ltr"
                maxLength={7}
                placeholder="#RRGGBB"
                value={colour()}
                onInput={(e) => setColour(e.currentTarget.value.trim())}
              />
            </span>
          </Field>
        </>
      ),
      fieldsReady: () =>
        !!name().trim() &&
        colourOk() &&
        (name().trim() !== role.name || (colour() || null) !== (role.colour ?? null)),
      run: (reason) => {
        const change: { name?: string; colour?: string } = {};
        if (name().trim() !== role.name) change.name = name().trim();
        // the server removes the colour on "" (null means "no change")
        if ((colour() || null) !== (role.colour ?? null)) change.colour = colour() || "";
        return staff.editRole(props.server.id, role.id, reason, change);
      },
      done: reload,
    });
  }

  return (
    <Loaded data={roles}>
      {(list) => (
        <Show
          when={list.length}
          fallback={
            <Muted>
              <Trans>This server has no roles.</Trans>
            </Muted>
          }
        >
          <Rows data-testid="admin-server-roles">
            <For each={list}>
              {(role) => (
                <li>
                  <div>
                    <Swatch style={{ background: role.colour ?? "var(--z-fg-muted)" }} />
                    <span class="grow">
                      <strong>
                        <bdi>{role.name}</bdi>
                      </strong>
                    </span>
                    <Show when={role.hoist}>
                      <Status>
                        <Trans>Shown apart</Trans>
                      </Status>
                    </Show>
                    <Status>{permissionsText(role.permissions_allow)}</Status>
                    <Show when={census()}>
                      <Status>{membersText(role.id)}</Status>
                    </Show>
                    <Show when={mayEdit()}>
                      <ActionButton testid="admin-role-edit" onClick={() => edit(role)}>
                        <Trans>Change</Trans>
                      </ActionButton>
                    </Show>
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

const PAGE = 50;

/** The members of a server: a search, then 50 at a time */
export function ServerMembers(props: SectionProps & { server: ServerDetail }) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const [query, setQuery] = createSignal("");
  const [pages, setPages] = createSignal<ServerMember[][]>([]);
  const [after, setAfter] = createSignal<string>();
  const [first] = useLoad(
    props,
    () => ({ id: props.server.id, q: query() }),
    async (s) => {
      const rows = await staff.serverMembers(s.id, { q: s.q || undefined, limit: PAGE });
      setPages([rows]);
      setAfter(rows.length === PAGE ? rows[rows.length - 1].user_id : undefined);
      return rows;
    },
  );
  const [more, setMore] = createSignal(false);
  const [moreFailed, setMoreFailed] = createSignal(false);
  const loadMore = async () => {
    setMoreFailed(false);
    const cursor = after();
    if (!cursor) return;
    setMore(true);
    const asked = query();
    try {
      const rows = await staff.serverMembers(props.server.id, {
        q: asked || undefined,
        after: cursor,
        limit: PAGE,
      });
      // the search changed while this page loaded: it belongs to the old list
      if (asked !== query()) return;
      setPages((p) => [...p, rows]);
      setAfter(rows.length === PAGE ? rows[rows.length - 1].user_id : undefined);
    } catch (error) {
      if (sessionEnded(error)) props.onEnded();
      else setMoreFailed(true);
    } finally {
      setMore(false);
    }
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (
    <MembersBox>
      <input
        type="search"
        dir="auto"
        maxLength={32}
        data-testid="admin-member-search"
        placeholder={t`@username or account id`}
        onInput={(e) => {
          const v = e.currentTarget.value.trim().replace(/^@/, "");
          clearTimeout(timer);
          timer = setTimeout(() => setQuery(v), 250);
        }}
      />
      <Loaded data={first}>
        {() => (
          <Show
            when={pages().flat().length}
            fallback={
              <Muted>
                <Trans>No member found.</Trans>
              </Muted>
            }
          >
            <Rows data-testid="admin-server-members">
              <For each={pages().flat()}>
                {(m) => (
                  <li>
                    <button type="button" onClick={() => props.go?.(`users/${m.user_id}`)}>
                      <Avatar
                        size={32}
                        name={m.nickname ?? m.display_name ?? m.username}
                        src={fileUrl(props, "avatars", m.avatar)}
                      />
                      <span class="grow">
                        <strong>
                          <bdi>{m.nickname ?? m.display_name ?? m.username}</bdi>
                        </strong>
                        <br />
                        <small>
                          <Show
                            when={m.username}
                            fallback={<Trans>Account deleted</Trans>}
                          >
                            <bdi>
                              @{m.username}#{m.discriminator}
                            </bdi>
                          </Show>
                          <Show when={m.joined_at}>
                            {" · "}
                            <Trans>
                              joined <Ago ms={m.joined_at} />
                            </Trans>
                          </Show>
                        </small>
                      </span>
                      <Show when={m.user_id === props.server.owner_id}>
                        <Status tone="info">
                          <Trans>Owner</Trans>
                        </Status>
                      </Show>
                      <Icon name="caret-right" size={14} />
                    </button>
                  </li>
                )}
              </For>
            </Rows>
            <Show when={moreFailed()}>
              <Muted role="alert">
                <Trans>This could not be loaded. Try again.</Trans>
              </Muted>
            </Show>
            <Show when={after()}>
              <ActionButton disabled={more()} onClick={() => void loadMore()}>
                <Show when={more()} fallback={<Trans>Show more</Trans>}>
                  <Trans>Loading…</Trans>
                </Show>
              </ActionButton>
            </Show>
          </Show>
        )}
      </Loaded>
    </MembersBox>
  );
}

const PickerBox = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    "& input": {
      padding: "10px 12px",
      borderRadius: "10px",
      border: "1px solid var(--z-border-subtle)",
      background: "var(--z-bg-raised)",
      color: "var(--z-fg-primary)",
      font: "inherit",
    },
    "& .picked": {
      display: "flex",
      alignItems: "center",
      gap: "10px",
      padding: "10px 12px",
      borderRadius: "10px",
      background: "var(--z-bg-raised)",
      "& .grow": { display: "flex", flexDirection: "column", flex: 1, minWidth: 0 },
      "& small": { color: "var(--z-fg-muted)", fontSize: "12px" },
      "& button": {
        border: "none",
        background: "transparent",
        color: "var(--z-accent)",
        cursor: "pointer",
        font: "inherit",
        fontWeight: 600,
      },
    },
  },
});

const MembersBox = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    "& > input": {
      padding: "10px 12px",
      borderRadius: "10px",
      border: "1px solid var(--z-border-subtle)",
      background: "var(--z-bg-raised)",
      color: "var(--z-fg-primary)",
      font: "inherit",
    },
  },
});

const GroupTitle = styled("h4", {
  base: {
    margin: "10px 0 4px",
    fontSize: "12px",
    textTransform: "uppercase",
    color: "var(--z-fg-muted)",
  },
});

/** How many permission bits a role allows */
export function countBits(bits: number | undefined): number {
  if (!bits) return 0;
  let n = BigInt(Math.trunc(bits));
  let count = 0;
  while (n > 0n) {
    count += Number(n & 1n);
    n >>= 1n;
  }
  return count;
}

const Swatch = styled("span", {
  base: {
    width: "12px",
    height: "12px",
    borderRadius: "50%",
    flexShrink: 0,
  },
});
