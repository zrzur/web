import { For, Match, Show, Switch, createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

import {
  ActionButton,
  Buttons,
  Loaded,
  Muted,
  type SectionProps,
  num,
  useActions,
  useLoad,
  useStaff,
} from "./kit";
import { sessionEnded } from "./adminApi";
import { Box, CopyId, Page } from "./page";
import type { DataCollection, DataDocument } from "./staffApi";
import { FloatingSelect } from "@revolt/ui/components/design/FloatingSelect";
import { MenuItem } from "@revolt/ui/components/design/Menu";

/*
 * The owner's data browser (owner, 2026-12-03): every collection of the
 * database, read page by page along the id, so it stays fast with millions
 * of records. Secrets never leave the server ("•••"). A change goes
 * straight to the database after a fresh code and a reason, and the audit
 * log keeps each value before and after.
 */

const PAGE = 50;

/** The id the routes take (members: "<server>:<user>") */
export function docId(doc: DataDocument): string {
  const id = doc._id;
  return typeof id === "string" ? id : `${id.server}:${id.user}`;
}

function useCollectionName() {
  const { t } = useLingui();
  return (name: string) =>
    ({
      users: t`Users`,
      accounts: t`Accounts (sign-in)`,
      sessions: t`Signed-in devices`,
      servers: t`Servers`,
      channels: t`Channels`,
      server_members: t`Server members`,
      messages: t`Messages`,
      bots: t`Bots`,
      channel_invites: t`Invites`,
      emojis: t`Emojis`,
      channel_webhooks: t`Webhooks`,
      safety_reports: t`Reports`,
      support_tickets: t`Support tickets`,
      attachments: t`Files`,
    })[name] ?? name;
}

export function DataSection(props: SectionProps) {
  const collection = () => props.path?.[0];
  const document = () => props.path?.[1];
  return (
    <Switch fallback={<Collections {...props} />}>
      <Match when={collection() && document()}>
        <DocumentPage {...props} collection={collection()!} id={document()!} />
      </Match>
      <Match when={collection()}>
        <ListPage {...props} collection={collection()!} />
      </Match>
    </Switch>
  );
}

function Collections(props: SectionProps) {
  const staff = useStaff(props);
  const name = useCollectionName();
  const [list] = useLoad(props, () => true, () => staff.dataCollections());
  return (
    <>
      <Box>
        <Muted>
          <Trans>
            Every record of Zrzur, as it is stored. Passwords, tokens, keys and
            email addresses are never shown. Changes need a code and a reason
            and are kept in the audit log.
          </Trans>
        </Muted>
      </Box>
      <Loaded data={list}>
        {(rows) => (
          <Grid>
            <For each={rows}>
              {(c: DataCollection) => (
                <button
                  type="button"
                  data-testid="admin-data-collection"
                  onClick={() => props.go?.(`data/${c.name}`)}
                >
                  <strong>{name(c.name)}</strong>
                  <code dir="ltr">{c.name}</code>
                  <span class="count">
                    <Trans>about {num(c.estimated_count)}</Trans>
                  </span>
                </button>
              )}
            </For>
          </Grid>
        )}
      </Loaded>
    </>
  );
}

/** A short line that tells documents apart */
function headline(doc: DataDocument): string {
  for (const key of ["display_name", "username", "name", "subject", "filename", "content", "title"]) {
    const v = doc[key];
    if (typeof v === "string" && v.trim()) return v;
  }
  const content = doc.content as Record<string, unknown> | undefined;
  if (content && typeof content === "object" && typeof content.report_reason === "string")
    return `${content.type ?? ""} ${content.report_reason}`.trim();
  return "";
}

function ListPage(props: SectionProps & { collection: string }) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const name = useCollectionName();
  const [info] = useLoad(props, () => true, () => staff.dataCollections());
  const filters = () =>
    info.latest?.find((c) => c.name === props.collection)?.filters ?? [];

  const [field, setField] = createSignal("");
  const [value, setValue] = createSignal("");
  const [filter, setFilter] = createSignal<{ field: string; value: string }>();
  const [more, setMore] = createSignal<DataDocument[]>([]);
  const [end, setEnd] = createSignal(false);
  const [loadingMore, setLoadingMore] = createSignal(false);
  const [moreFailed, setMoreFailed] = createSignal(false);

  const [first] = useLoad(
    props,
    () => ({ c: props.collection, f: filter() }),
    async ({ c, f }) => {
      setMore([]);
      const rows = await staff.dataList(c, undefined, f, PAGE);
      setEnd(rows.length < PAGE);
      return rows;
    },
  );
  const rows = () => [...(first.latest ?? []), ...more()];

  async function loadMore() {
    const last = rows().at(-1);
    if (!last) return;
    setLoadingMore(true);
    setMoreFailed(false);
    const asked = filter();
    try {
      const next = await staff.dataList(props.collection, docId(last), asked, PAGE);
      // the filter changed while this page loaded: it belongs to the old list
      if (asked !== filter()) return;
      setMore([...more(), ...next]);
      setEnd(next.length < PAGE);
    } catch (error) {
      if (sessionEnded(error)) props.onEnded();
      else setMoreFailed(true);
    } finally {
      setLoadingMore(false);
    }
  }

  return (
    <Page
      title={name(props.collection)}
      subtitle={<code dir="ltr">{props.collection}</code>}
      back={{ label: t`Database`, onClick: () => props.go?.("data") }}
    >
      <Box>
        <Show
          when={filters().length}
          fallback={
            <Muted>
              <Trans>This collection can only be read in order.</Trans>
            </Muted>
          }
        >
          <FilterRow
            onSubmit={(e) => {
              e.preventDefault();
              const f = field() || filters()[0];
              setFilter(value().trim() ? { field: f, value: value().trim() } : undefined);
            }}
          >
            <FloatingSelect
              aria-label={t`Field`}
              data-testid="admin-data-field"
              value={field() || filters()[0]}
              onChange={(e) => setField(e.currentTarget.value)}
            >
              <For each={filters()}>{(f) => <MenuItem value={f}>{f}</MenuItem>}</For>
            </FloatingSelect>
            <input
              type="search"
              dir="auto"
              data-testid="admin-data-value"
              placeholder={t`Exact value, for example an id`}
              value={value()}
              maxLength={128}
              onInput={(e) => setValue(e.currentTarget.value)}
            />
            <button type="submit" data-testid="admin-data-find">
              <Icon name="magnifying-glass" size={16} />
              <Trans>Find</Trans>
            </button>
            <Show when={filter()}>
              <button
                type="button"
                onClick={() => {
                  setValue("");
                  setFilter(undefined);
                }}
              >
                <Trans>Show all</Trans>
              </button>
            </Show>
          </FilterRow>
        </Show>
        <Muted>
          <Trans>Oldest first, {PAGE} at a time.</Trans>
        </Muted>
        <Loaded data={first}>
          {() => (
            <Show
              when={rows().length}
              fallback={
                <Muted>
                  <Trans>Nothing found.</Trans>
                </Muted>
              }
            >
              <DocList>
                <For each={rows()}>
                  {(doc) => (
                    <li>
                      <button
                        type="button"
                        data-testid="admin-data-row"
                        onClick={() =>
                          props.go?.(`data/${props.collection}/${encodeURIComponent(docId(doc))}`)
                        }
                      >
                        <code dir="ltr">{docId(doc)}</code>
                        <bdi>{headline(doc)}</bdi>
                      </button>
                    </li>
                  )}
                </For>
              </DocList>
              <Show when={moreFailed()}>
                <Muted role="alert">
                  <Trans>This could not be loaded. Try again.</Trans>
                </Muted>
              </Show>
              <Show when={!end()}>
                <Buttons>
                  <ActionButton
                    testid="admin-data-more"
                    disabled={loadingMore()}
                    onClick={() => void loadMore()}
                  >
                    <Trans>Show more</Trans>
                  </ActionButton>
                </Buttons>
              </Show>
            </Show>
          )}
        </Loaded>
      </Box>
    </Page>
  );
}

type Leaf = {
  path: string;
  value: unknown;
  /** Can be changed here (a plain value, not a secret, not the id) */
  editable: boolean;
};

const SECRET = "•••";

function isDate(v: unknown): v is { $date: string } {
  return !!v && typeof v === "object" && "$date" in (v as object);
}

/** Every value of a document with its dotted path; arrays stay whole */
function leaves(doc: unknown, prefix = ""): Leaf[] {
  if (!doc || typeof doc !== "object" || Array.isArray(doc) || isDate(doc)) return [];
  const out: Leaf[] = [];
  for (const [key, value] of Object.entries(doc as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === "object" && !Array.isArray(value) && !isDate(value)) {
      const inner = leaves(value, path);
      if (inner.length) {
        out.push(...inner);
        continue;
      }
    }
    const plain =
      value === null ||
      ["string", "number", "boolean"].includes(typeof value);
    out.push({
      path,
      value,
      editable: plain && value !== SECRET && !path.startsWith("_id"),
    });
  }
  return out;
}

function shown(value: unknown): string {
  if (isDate(value)) return new Date(value.$date).toLocaleString();
  if (typeof value === "string") return value;
  if (Array.isArray(value))
    return value.length
      ? value.map((v) => (typeof v === "string" ? v : JSON.stringify(v))).join(", ")
      : "—";
  return JSON.stringify(value);
}

/** Paths that hold an account or a server, and where they open */
const LINKS: Record<string, "users" | "servers"> = {
  owner: "users",
  user_id: "users",
  author: "users",
  author_id: "users",
  uploader_id: "users",
  creator: "users",
  creator_id: "users",
  "_id.user": "users",
  server: "servers",
  "_id.server": "servers",
};

function DocumentPage(props: SectionProps & { collection: string; id: string }) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const name = useCollectionName();
  const actions = useActions(props);
  const id = () => decodeURIComponent(props.id);
  const [doc, reload] = useLoad(
    props,
    () => ({ c: props.collection, id: id() }),
    ({ c, id }) => staff.dataDocument(c, id),
  );
  const [editing, setEditing] = createSignal(false);
  const [changed, setChanged] = createSignal<Record<string, string>>({});
  const [removed, setRemoved] = createSignal<string[]>([]);
  const owner = () => !!props.owner;

  const all = createMemo(() => (doc.latest ? leaves(doc.latest) : []));
  const count = () => Object.keys(changed()).length + removed().length;

  /** The typed text as the same kind of value the field had */
  function typed(leaf: Leaf, text: string): unknown {
    if (text === "null") return null;
    if (typeof leaf.value === "number") {
      const n = Number(text);
      // an empty field is not 0: it stays text and the server refuses it
      return text.trim() !== "" && Number.isFinite(n) ? n : text;
    }
    if (typeof leaf.value === "boolean") return text === "true";
    return text;
  }

  function save() {
    const set: Record<string, unknown> = {};
    for (const [path, text] of Object.entries(changed())) {
      const leaf = all().find((l) => l.path === path);
      if (leaf) set[path] = typed(leaf, text);
    }
    const unset = removed();
    const lines = [
      ...Object.entries(set).map(([p, v]) => `${p} → ${shown(v)}`),
      ...unset.map((p) => t`${p}: removed`),
    ];
    actions.ask({
      title: t`Change a record`,
      summary: `${props.collection} ${id()}: ${lines.join("; ")}`,
      reason: true,
      fields: () => (
        <Muted>
          <Trans>
            This writes to the database directly. The app may show the old value
            until its cache expires.
          </Trans>
        </Muted>
      ),
      run: (reason) => staff.dataEdit(props.collection, id(), reason, set, unset),
      done: () => {
        setChanged({});
        setRemoved([]);
        setEditing(false);
        reload();
      },
    });
  }

  return (
    <Page
      title={<code dir="ltr">{id()}</code>}
      subtitle={name(props.collection)}
      back={{ label: name(props.collection), onClick: () => props.go?.(`data/${props.collection}`) }}
      actions={
        <Show when={owner() && doc.latest}>
          <Show
            when={editing()}
            fallback={
              <ActionButton testid="admin-data-edit" onClick={() => setEditing(true)}>
                <Icon name="pencil-simple" size={16} />
                <Trans>Edit</Trans>
              </ActionButton>
            }
          >
            <ActionButton
              onClick={() => {
                setEditing(false);
                setChanged({});
                setRemoved([]);
              }}
            >
              <Trans>Cancel</Trans>
            </ActionButton>
            <ActionButton
              primary
              testid="admin-data-save"
              disabled={!count() || actions.busy()}
              onClick={save}
            >
              <Trans>Save {count()} changes</Trans>
            </ActionButton>
          </Show>
        </Show>
      }
    >
      <actions.Done />
      <Loaded data={doc}>
        {() => (
          <Box>
            <Fields data-testid="admin-data-document">
              <For each={all()}>
                {(leaf) => {
                  const gone = () => removed().includes(leaf.path);
                  const link = () => {
                    const to = LINKS[leaf.path];
                    return to && typeof leaf.value === "string" && leaf.value !== SECRET
                      ? `${to}/${leaf.value}`
                      : undefined;
                  };
                  return (
                    <div class="row" data-gone={gone() ? "" : undefined}>
                      <dt>
                        <code dir="ltr">{leaf.path}</code>
                      </dt>
                      <dd>
                        <Show
                          when={editing() && leaf.editable && !gone()}
                          fallback={
                            <span class="value" data-secret={leaf.value === SECRET ? "" : undefined}>
                              <Show
                                when={leaf.path === "_id" && typeof leaf.value === "string"}
                                fallback={<bdi>{shown(leaf.value)}</bdi>}
                              >
                                <CopyId id={leaf.value as string} />
                              </Show>
                              <Show when={link()}>
                                {(to) => (
                                  <button type="button" class="open" onClick={() => props.go?.(to())}>
                                    <Icon name="arrow-square-out" size={14} />
                                    <Trans>Open</Trans>
                                  </button>
                                )}
                              </Show>
                            </span>
                          }
                        >
                          <Show
                            when={typeof leaf.value === "boolean"}
                            fallback={
                              <input
                                dir="auto"
                                data-testid="admin-data-input"
                                data-path={leaf.path}
                                value={changed()[leaf.path] ?? shown(leaf.value)}
                                onInput={(e) => {
                                  const text = e.currentTarget.value;
                                  const next = { ...changed() };
                                  if (text === shown(leaf.value)) delete next[leaf.path];
                                  else next[leaf.path] = text;
                                  setChanged(next);
                                }}
                              />
                            }
                          >
                            <FloatingSelect
                              data-path={leaf.path}
                              value={changed()[leaf.path] ?? String(leaf.value)}
                              onChange={(e) => {
                                const text = e.currentTarget.value;
                                const next = { ...changed() };
                                if (text === String(leaf.value)) delete next[leaf.path];
                                else next[leaf.path] = text;
                                setChanged(next);
                              }}
                            >
                              <MenuItem value="true">true</MenuItem>
                              <MenuItem value="false">false</MenuItem>
                            </FloatingSelect>
                          </Show>
                        </Show>
                        <Show when={editing() && leaf.editable}>
                          <button
                            type="button"
                            class="remove"
                            aria-label={gone() ? t`Keep` : t`Remove`}
                            title={gone() ? t`Keep` : t`Remove`}
                            onClick={() => {
                              if (gone()) {
                                setRemoved(removed().filter((p) => p !== leaf.path));
                                return;
                              }
                              // one path is either changed or removed, never both
                              const next = { ...changed() };
                              delete next[leaf.path];
                              setChanged(next);
                              setRemoved([...removed(), leaf.path]);
                            }}
                          >
                            <Icon name={gone() ? "arrow-counter-clockwise" : "trash"} size={14} />
                          </button>
                        </Show>
                      </dd>
                    </div>
                  );
                }}
              </For>
            </Fields>
          </Box>
        )}
      </Loaded>
      <actions.Dialog />
    </Page>
  );
}

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))",
    gap: "10px",
    "& button": {
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-start",
      gap: "4px",
      padding: "14px 16px",
      borderRadius: "12px",
      border: "1px solid var(--z-border-subtle)",
      background: "var(--z-card-bg)",
      color: "var(--z-fg-primary)",
      font: "inherit",
      textAlign: "start",
      cursor: "pointer",
      _hover: { borderColor: "var(--z-fg-muted)" },
    },
    "& strong": { fontSize: "15px" },
    "& code": { fontSize: "12px", color: "var(--z-fg-muted)" },
    "& .count": { fontSize: "13px", color: "var(--z-fg-secondary)", fontVariantNumeric: "tabular-nums" },
  },
});

const FilterRow = styled("form", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    "& > div:has(> button[aria-haspopup=menu])": {
      width: "auto",
      flex: "0 1 220px",
      minWidth: "160px",
    },
    "& input": {
      padding: "8px 10px",
      borderRadius: "9px",
      border: "1px solid var(--z-border-subtle)",
      background: "var(--z-bg-raised)",
      color: "var(--z-fg-primary)",
      font: "inherit",
      fontSize: "14px",
      flex: 1,
      minWidth: "200px",
    },
    "& > button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      padding: "8px 14px",
      borderRadius: "9px",
      border: "1px solid var(--z-border-subtle)",
      background: "var(--z-bg-raised)",
      color: "var(--z-fg-primary)",
      font: "inherit",
      cursor: "pointer",
    },
  },
});

const DocList = styled("ul", {
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    "& li + li": { borderTop: "1px solid var(--z-border-subtle)" },
    "& button": {
      width: "100%",
      display: "flex",
      alignItems: "center",
      gap: "16px",
      padding: "9px 8px",
      border: "none",
      borderRadius: "8px",
      background: "transparent",
      color: "var(--z-fg-primary)",
      font: "inherit",
      textAlign: "start",
      cursor: "pointer",
      _hover: { background: "var(--z-hover)" },
    },
    "& code": { fontSize: "12px", color: "var(--z-fg-muted)", flexShrink: 0 },
    "& bdi": { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "14px" },
  },
});

const Fields = styled("dl", {
  base: {
    margin: 0,
    display: "flex",
    flexDirection: "column",
    "& .row": {
      display: "grid",
      gridTemplateColumns: "minmax(160px, 30%) 1fr",
      gap: "12px",
      alignItems: "center",
      padding: "7px 4px",
      borderTop: "1px solid var(--z-border-subtle)",
    },
    "& .row:first-child": { borderTop: "none" },
    "& .row[data-gone] .value": { textDecoration: "line-through", opacity: 0.5 },
    "& dt code": { fontSize: "12px", color: "var(--z-fg-muted)", overflowWrap: "anywhere" },
    "& dd": { margin: 0, display: "flex", alignItems: "center", gap: "8px", minWidth: 0 },
    "& .value": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      minWidth: 0,
      fontSize: "14px",
      overflowWrap: "anywhere",
    },
    "& .value[data-secret]": { color: "var(--z-fg-muted)", letterSpacing: "0.1em" },
    "& input, & select": {
      flex: 1,
      minWidth: 0,
      padding: "6px 9px",
      borderRadius: "8px",
      border: "1px solid var(--z-border-subtle)",
      background: "var(--z-bg-raised)",
      color: "var(--z-fg-primary)",
      font: "inherit",
      fontSize: "14px",
    },
    "& .open, & .remove": {
      display: "inline-flex",
      alignItems: "center",
      gap: "4px",
      padding: "4px 6px",
      border: "none",
      background: "transparent",
      color: "var(--z-fg-muted)",
      font: "inherit",
      fontSize: "12px",
      cursor: "pointer",
      "--z-icon-color": "var(--z-fg-muted)",
      _hover: { color: "var(--z-fg-primary)", "--z-icon-color": "var(--z-fg-primary)" },
    },
  },
});
