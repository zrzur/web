import { For, Match, Show, Switch, createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

import { BotMarks, CheckList, Profile, useIntentNames } from "./botsView";
import {
  type SectionProps,
  ActionButton,
  Buttons,
  Loaded,
  Muted,
  Search,
  Status,
  Tabs,
  can,
  num,
  useActions,
  useLoad,
  useStaff,
} from "./kit";
import { toneOf, useLabels, who } from "./labels";
import {
  Ago,
  Avatar,
  Box,
  Columns,
  CopyId,
  Facts,
  languageName,
  OutLink,
  Page,
  Table,
  TableBox,
} from "./page";
import { Field } from "./parts";
import type {
  DiscoverDecision,
  DiscoverDetail,
  DiscoverEntry,
  DiscoverListed,
  DiscoverServer,
} from "./staffApi";

// the tab stays while the person opens a request and comes back
const [discoverTab, setDiscoverTab] = createSignal<"requests" | "listed">(
  "requests",
);

/** The words of a Discover status, which may carry a reason */
export function discoverStatus(status: DiscoverEntry["request"]["status"]): {
  key: string;
  reason?: string | null;
} {
  if (typeof status === "string") return { key: status };
  const [key, reason] = Object.entries(status)[0] ?? ["Pending", null];
  return { key, reason };
}

const kindOf = (entry: DiscoverEntry) =>
  entry.request.type === "Bot" ? "bot" : "server";

/**
 * Discover: servers and bots that asked to be listed. The queue is a table;
 * each request opens as a full review page (`/admin/discover/<kind>/<id>`)
 * with everything about the server or bot, a preview of its Discover card,
 * the reviewer's checks and the decision.
 */
export function DiscoverSection(props: SectionProps) {
  return (
    <Switch fallback={<DiscoverLists {...props} />}>
      <Match when={props.path?.[1] && props.path}>
        {(path) => (
          <DiscoverPage
            {...props}
            kind={path()[0] === "bot" ? "bot" : "server"}
            targetId={path()[1]}
          />
        )}
      </Match>
    </Switch>
  );
}

function DiscoverLists(props: SectionProps) {
  const { t } = useLingui();
  return (
    <>
      <Tabs
        value={discoverTab()}
        onChange={(value) => setDiscoverTab(() => value)}
        tabs={[
          { id: "requests", label: t`Requests` },
          { id: "listed", label: t`Listed now` },
        ]}
      />
      <Show when={discoverTab() === "listed"} fallback={<DiscoverQueue {...props} />}>
        <DiscoverListedNow {...props} />
      </Show>
    </>
  );
}

/**
 * Everything shown on Discover now: each row opens the server or bot, and
 * the team can take it off Discover with a reason the owner reads.
 */
function DiscoverListedNow(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const actions = useActions(props);
  const decide = () => can(props, "platform.reviews.discover");
  const [query, setQuery] = createSignal("");
  const [why, setWhy] = createSignal("");
  const [list, reload] = useLoad(
    props,
    () => ({ q: query() }),
    ({ q }) => staff.discoverListed(q),
  );

  const pic = (entry: DiscoverListed) =>
    entry.icon && props.files
      ? `${props.files}/${entry.kind === "Bot" ? "avatars" : "icons"}/${encodeURIComponent(entry.icon)}`
      : undefined;
  const open = (entry: DiscoverListed) =>
    props.go?.(`${entry.kind === "Bot" ? "bots" : "servers"}/${entry.id}`);
  // a bot listed without a request comes off through its own settings
  const removable = (entry: DiscoverListed) =>
    entry.has_request || entry.kind === "Bot";

  function remove(entry: DiscoverListed) {
    setWhy("");
    actions.ask({
      title: t`Remove it from Discover`,
      summary: entry.name,
      fields: () => (
        <Field>
          <span>{t`Why (the owner reads it, 3 to 300 characters)`}</span>
          <textarea
            data-testid="admin-discover-reason"
            rows={3}
            maxLength={300}
            value={why()}
            onInput={(e) => setWhy(e.currentTarget.value)}
          />
        </Field>
      ),
      fieldsReady: () => why().trim().length >= 3,
      run: () =>
        entry.has_request
          ? staff.decideDiscover(entry.kind === "Bot" ? "bot" : "server", entry.id, {
              decision: "Remove",
              reason: why().trim(),
            })
          : staff.editBot(entry.id, why().trim(), { discoverable: false }),
      done: reload,
    });
  }

  return (
    <>
      <actions.Done />
      <Search
        placeholder={t`Search by name`}
        initial={query()}
        onSearch={(text) => setQuery(text)}
      />
      <Loaded data={list}>
        {(rows) => (
          <Show
            when={rows.length}
            fallback={
              <Muted>
                <Trans>Nothing is listed on Discover.</Trans>
              </Muted>
            }
          >
            <Muted>
              {(() => {
                const servers = num(rows.filter((r) => r.kind === "Server").length);
                const bots = num(rows.filter((r) => r.kind === "Bot").length);
                return t`${servers} servers and ${bots} bots on Discover`;
              })()}
            </Muted>
            <TableBox data-testid="admin-discover-listed">
              <Table>
                <thead>
                  <tr>
                    <th>{t`Name`}</th>
                    <th>{t`Kind`}</th>
                    <th>{t`Members or servers`}</th>
                    <th>{t`Status`}</th>
                    <Show when={decide()}>
                      <th />
                    </Show>
                  </tr>
                </thead>
                <tbody>
                  <For each={rows}>
                    {(entry) => (
                      <tr data-testid="admin-discover-listed-entry" onClick={() => open(entry)}>
                        <td>
                          <div class="main">
                            <Avatar
                              size={24}
                              square={entry.kind === "Server"}
                              name={entry.name}
                              src={pic(entry)}
                            />{" "}
                            <bdi>{entry.name}</bdi>
                          </div>
                          <Show when={entry.description}>
                            <div class="sub">
                              <bdi>{entry.description}</bdi>
                            </div>
                          </Show>
                        </td>
                        <td>
                          <Status tone="info">
                            {entry.kind === "Bot" ? t`Bot` : t`Server`}
                          </Status>
                        </td>
                        <td>{num(entry.count)}</td>
                        <td>
                          <Status tone="good">
                            <Trans>Listed</Trans>
                          </Status>{" "}
                          <Show when={entry.featured}>
                            <Status tone="good">
                              <Trans>Featured</Trans>
                            </Status>
                          </Show>
                        </td>
                        <Show when={decide()}>
                          <td onClick={(e) => e.stopPropagation()}>
                            <Show
                              when={removable(entry)}
                              fallback={<Muted>{t`No request on file`}</Muted>}
                            >
                              <ActionButton
                                danger
                                testid="admin-discover-remove"
                                onClick={() => remove(entry)}
                              >
                                <Trans>Remove from Discover</Trans>
                              </ActionButton>
                            </Show>
                          </td>
                        </Show>
                      </tr>
                    )}
                  </For>
                </tbody>
              </Table>
            </TableBox>
          </Show>
        )}
      </Loaded>
      <actions.Dialog />
    </>
  );
}

function DiscoverQueue(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const [list] = useLoad(props, () => true, () => staff.discover());
  return (
    <Loaded data={list}>
      {(rows) => (
        <Show
          when={rows.length}
          fallback={
            <Muted>
              <Trans>Nothing is waiting for Discover.</Trans>
            </Muted>
          }
        >
          <TableBox data-testid="admin-discover">
            <Table>
              <thead>
                <tr>
                  <th>{t`Name`}</th>
                  <th>{t`Kind`}</th>
                  <th>{t`Members or servers`}</th>
                  <th>{t`Category`}</th>
                  <th>{t`Language`}</th>
                  <th>{t`Status`}</th>
                </tr>
              </thead>
              <tbody>
                <For each={rows}>
                  {(entry) => {
                    const status = () => discoverStatus(entry.request.status);
                    return (
                      <tr
                        data-testid="admin-discover-entry"
                        data-unread={status().key === "Pending" ? "" : undefined}
                        onClick={() =>
                          props.go?.(`discover/${kindOf(entry)}/${entry.request.id}`)
                        }
                      >
                        <td>
                          <div class="main">
                            <bdi>{entry.name}</bdi>
                          </div>
                          <Show when={entry.description}>
                            <div class="sub">
                              <bdi>{entry.description}</bdi>
                            </div>
                          </Show>
                        </td>
                        <td>
                          <Status tone="info">
                            {entry.request.type === "Bot" ? t`Bot` : t`Server`}
                          </Status>
                        </td>
                        <td>{num(entry.count)}</td>
                        <td>{entry.request.category ?? "—"}</td>
                        <td>{languageName(entry.request.language)}</td>
                        <td>
                          <Status tone={toneOf(status().key)}>
                            {L.review(status().key)}
                          </Status>
                        </td>
                      </tr>
                    );
                  }}
                </For>
              </tbody>
            </Table>
          </TableBox>
        </Show>
      )}
    </Loaded>
  );
}

function DiscoverPage(
  props: SectionProps & { kind: "server" | "bot"; targetId: string },
) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const intents = useIntentNames();
  const actions = useActions(props);
  const decide = () => can(props, "platform.reviews.discover");
  const [why, setWhy] = createSignal("");
  const [checks, setChecks] = createSignal<Record<string, boolean>>({});

  const [detail, reload] = useLoad(
    props,
    () => [props.kind, props.targetId] as const,
    ([kind, targetId]) => staff.discoverDetail(kind, targetId),
  );

  const pic = (tag: string, fileId: string | null | undefined) =>
    fileId && props.files
      ? `${props.files}/${tag}/${encodeURIComponent(fileId)}`
      : undefined;

  const CHECKS = () =>
    props.kind === "server"
      ? [
          { id: "name", label: t`The name, picture and banner follow the rules` },
          { id: "description", label: t`The description is clear and true` },
          { id: "nsfw", label: t`Adult channels, if any, are marked 18+` },
          { id: "channels", label: t`The channels match what the server says it is` },
          { id: "reports", label: t`No open reports that should stop it` },
        ]
      : [
          { id: "profile", label: t`The name, picture and description follow the rules` },
          { id: "links", label: t`The privacy policy and terms open` },
          { id: "commands", label: t`The commands work and do what they say` },
          { id: "reports", label: t`No open reports that should stop it` },
        ];
  const allChecked = () => CHECKS().every((c) => checks()[c.id]);

  function ask(d: DiscoverDetail, name: string, decision: DiscoverDecision | undefined, featured?: boolean) {
    setWhy("");
    const words: Record<DiscoverDecision, string> = {
      Review: t`Start the review`,
      Approve: t`List it in Discover`,
      Deny: t`Refuse the request`,
      Remove: t`Remove it from Discover`,
    };
    const needsWhy = decision === "Deny" || decision === "Remove";
    actions.ask({
      title: decision ? words[decision] : featured ? t`Feature it` : t`Stop featuring it`,
      summary: name,
      fields: () => (
        <Show when={decision && decision !== "Review"}>
          <Field>
            <span>
              {needsWhy
                ? t`Why (the owner reads it, 3 to 300 characters)`
                : t`A note for the owner (optional)`}
            </span>
            <textarea
              data-testid="admin-discover-reason"
              rows={3}
              maxLength={300}
              value={why()}
              onInput={(e) => setWhy(e.currentTarget.value)}
            />
          </Field>
        </Show>
      ),
      fieldsReady: () => !needsWhy || why().trim().length >= 3,
      run: () =>
        staff.decideDiscover(props.kind, props.targetId, {
          decision,
          reason: why().trim() || undefined,
          featured,
        }),
      done: reload,
    });
  }

  return (
    <Loaded data={detail}>
      {(d) => {
        const status = () => discoverStatus(d.request.status);
        const name = () =>
          d.server?.name ?? d.bot?.display_name ?? d.bot?.username ?? props.targetId;
        return (
          <Page
            testid="admin-discover-page"
            back={{ label: t`Discover`, onClick: () => props.go?.("discover") }}
            picture={
              <Avatar
                size={56}
                square={props.kind === "server"}
                name={name()}
                src={
                  props.kind === "server"
                    ? pic("icons", d.server?.icon)
                    : pic("avatars", d.bot?.avatar)
                }
              />
            }
            title={<bdi>{name()}</bdi>}
            subtitle={
              <>
                <Status tone="info">{props.kind === "bot" ? t`Bot` : t`Server`}</Status>
                <Status tone={toneOf(status().key)}>{L.review(status().key)}</Status>
                <Show when={d.request.featured}>
                  <Status tone="good">
                    <Trans>Featured</Trans>
                  </Status>
                </Show>
                <Show when={d.request.submitted_at}>
                  <span>
                    <Trans>Asked</Trans> <Ago ms={d.request.submitted_at!} />
                  </span>
                </Show>
                <CopyId id={props.targetId} />
              </>
            }
          >
            <actions.Done />
            <Columns>
              <div>
                <Box title={t`How it will look on Discover`} testid="admin-discover-preview">
                  <DiscoverCard>
                    <div
                      class="banner"
                      style={
                        (props.kind === "server"
                          ? pic("banners", d.server?.banner)
                          : pic("backgrounds", d.bot?.banner))
                          ? {
                              "background-image": `url("${
                                props.kind === "server"
                                  ? pic("banners", d.server?.banner)
                                  : pic("backgrounds", d.bot?.banner)
                              }")`,
                            }
                          : undefined
                      }
                    />
                    <div class="body">
                      <Avatar
                        size={52}
                        square={props.kind === "server"}
                        name={name()}
                        src={
                          props.kind === "server"
                            ? pic("icons", d.server?.icon)
                            : pic("avatars", d.bot?.avatar)
                        }
                      />
                      <strong>
                        <bdi>{name()}</bdi>
                      </strong>
                      <p dir="auto">
                        {d.server?.description ?? d.bot?.description ?? t`No description.`}
                      </p>
                      <div class="tags">
                        <For each={d.request.tags ?? []}>{(tag) => <span>#{tag}</span>}</For>
                      </div>
                      <small>
                        <Icon name="users" size={14} />{" "}
                        {props.kind === "server"
                          ? t`${num(d.server?.members ?? 0)} members`
                          : t`In ${num(d.bot?.servers ?? 0)} servers`}
                      </small>
                    </div>
                  </DiscoverCard>
                </Box>
                <Show when={d.server}>
                  {(server) => <ServerParts server={server()} />}
                </Show>
                <Show when={d.bot}>
                  {(bot) => (
                    <>
                      <Profile>
                        <div
                          class="banner"
                          style={
                            pic("backgrounds", bot().banner)
                              ? { "background-image": `url("${pic("backgrounds", bot().banner)}")` }
                              : undefined
                          }
                        />
                        <div class="who">
                          <Avatar size={64} name={name()} src={pic("avatars", bot().avatar)} />
                          <div>
                            <strong>
                              <bdi>{name()}</bdi>
                            </strong>
                            <small>
                              <BotMarks bot={bot()} />
                            </small>
                          </div>
                        </div>
                        <p class="desc" dir="auto">
                          {bot().description ?? t`No description.`}
                        </p>
                      </Profile>
                      <Box title={t`Links`}>
                        <Facts
                          rows={[
                            [t`Privacy policy`, <OutLink href={bot().privacy_policy_url} />],
                            [t`Terms of service`, <OutLink href={bot().terms_of_service_url} />],
                            [t`Website`, <OutLink href={bot().website_url} />],
                            [t`Support`, <OutLink href={bot().support_url} />],
                          ]}
                        />
                      </Box>
                      <Show when={bot().commands?.length}>
                        <Box title={t`Commands`}>
                          <Facts
                            rows={(bot().commands ?? []).map(
                              (c) => [`/${c.name}`, c.description] as [string, string],
                            )}
                          />
                        </Box>
                      </Show>
                    </>
                  )}
                </Show>
                <Show when={decide()}>
                  <Box
                    title={t`Before you decide`}
                    tone={allChecked() ? "good" : "warn"}
                    testid="admin-discover-checks"
                  >
                    <CheckList>
                      <For each={CHECKS()}>
                        {(c) => (
                          <label>
                            <input
                              type="checkbox"
                              data-testid={`admin-discover-check-${c.id}`}
                              checked={!!checks()[c.id]}
                              onChange={(e) =>
                                setChecks({ ...checks(), [c.id]: e.currentTarget.checked })
                              }
                            />
                            <span>{c.label}</span>
                          </label>
                        )}
                      </For>
                    </CheckList>
                    <Buttons>
                      <Show when={status().key === "Pending"}>
                        <ActionButton onClick={() => ask(d, name(), "Review")}>
                          <Trans>Start the review</Trans>
                        </ActionButton>
                      </Show>
                      <ActionButton
                        primary
                        testid="admin-discover-approve"
                        disabled={!allChecked()}
                        onClick={() => ask(d, name(), "Approve")}
                      >
                        <Trans>List it</Trans>
                      </ActionButton>
                      <ActionButton danger onClick={() => ask(d, name(), "Deny")}>
                        <Trans>Refuse</Trans>
                      </ActionButton>
                      <Show when={status().key === "Approved"}>
                        <ActionButton danger onClick={() => ask(d, name(), "Remove")}>
                          <Trans>Remove from Discover</Trans>
                        </ActionButton>
                      </Show>
                      <ActionButton onClick={() => ask(d, name(), undefined, !d.request.featured)}>
                        {d.request.featured ? t`Stop featuring` : t`Feature it`}
                      </ActionButton>
                    </Buttons>
                    <Show when={!allChecked()}>
                      <Muted>
                        <Trans>Tick every check to list it. Refusing needs no ticks.</Trans>
                      </Muted>
                    </Show>
                  </Box>
                </Show>
              </div>
              <div>
                <Box title={t`The request`}>
                  <Facts
                    rows={[
                      [t`Category`, d.request.category],
                      [t`Language`, languageName(d.request.language)],
                      [t`Tags`, d.request.tags?.join(", ")],
                      [t`Last decision`, d.request.acted_at ? <Ago ms={d.request.acted_at} /> : null],
                      [t`Reason given`, status().reason],
                    ]}
                  />
                </Box>
                <Show when={d.server}>
                  {(server) => (
                    <Box title={t`The server`}>
                      <Facts
                        rows={[
                          [t`Owner`, <bdi>{who(server().owner_name, server().owner_id)}</bdi>],
                          [t`Members`, num(server().members)],
                          [t`Made`, server().created_at ? <Ago ms={server().created_at!} /> : null],
                          [t`Channels`, num(server().channels.length)],
                          [t`Marked 18+`, server().nsfw ? t`Yes` : t`No`],
                          [t`Reports about it`, num(d.reports_about)],
                        ]}
                      />
                      <Buttons>
                        <Show when={can(props, "platform.servers.read")}>
                          <ActionButton onClick={() => props.go?.(`servers/${server().id}`)}>
                            <Trans>Open the server</Trans>
                          </ActionButton>
                        </Show>
                        <Show when={can(props, "platform.users.read")}>
                          <ActionButton onClick={() => props.go?.(`users/${server().owner_id}`)}>
                            <Trans>Open the owner</Trans>
                          </ActionButton>
                        </Show>
                      </Buttons>
                    </Box>
                  )}
                </Show>
                <Show when={d.bot}>
                  {(bot) => (
                    <Box title={t`The bot`}>
                      <Facts
                        rows={[
                          [t`Owner`, <bdi>{who(bot().owner_username, bot().owner_id)}</bdi>],
                          [t`In servers`, num(bot().servers)],
                          [t`Intents approved`, intents(bot().approved_intents)],
                          [t`Reports about it`, num(d.reports_about)],
                        ]}
                      />
                      <Buttons>
                        <ActionButton onClick={() => props.go?.(`bots/${bot().id}`)}>
                          <Trans>Open the bot</Trans>
                        </ActionButton>
                      </Buttons>
                    </Box>
                  )}
                </Show>
              </div>
            </Columns>
            <actions.Dialog />
          </Page>
        );
      }}
    </Loaded>
  );
}

/** The server's banner, channels and categories, as its members see them */
function ServerParts(props: { server: DiscoverServer }) {
  const { t } = useLingui();
  const byId = createMemo(
    () => new Map(props.server.channels.map((c) => [c.id, c])),
  );
  const loose = createMemo(() => {
    const inside = new Set(props.server.categories.flatMap((c) => c.channels));
    return props.server.channels.filter((c) => !inside.has(c.id));
  });
  const icon = (kind: string) => (kind === "Voice" ? "speaker-high" : "hash");
  return (
    <Box title={t`Channels (${num(props.server.channels.length)})`} testid="admin-discover-channels">
      <Channels>
        <For each={loose()}>
          {(c) => (
            <li>
              <Icon name={icon(c.kind) as "hash"} size={14} />
              <bdi>{c.name}</bdi>
              <Show when={c.nsfw}>
                <Status tone="bad">18+</Status>
              </Show>
            </li>
          )}
        </For>
        <For each={props.server.categories}>
          {(cat) => (
            <>
              <li class="cat">
                <bdi>{cat.title}</bdi>
              </li>
              <For each={cat.channels.map((id) => byId().get(id)).filter(Boolean)}>
                {(c) => (
                  <li>
                    <Icon name={icon(c!.kind) as "hash"} size={14} />
                    <bdi>{c!.name}</bdi>
                    <Show when={c!.nsfw}>
                      <Status tone="bad">18+</Status>
                    </Show>
                  </li>
                )}
              </For>
            </>
          )}
        </For>
      </Channels>
    </Box>
  );
}

const DiscoverCard = styled("div", {
  base: {
    width: "100%",
    maxWidth: "380px",
    borderRadius: "16px",
    overflow: "hidden",
    background: "var(--z-bg-raised)",
    border: "1px solid var(--z-border-subtle)",
    "& .banner": {
      height: "120px",
      background: "linear-gradient(135deg, #4C1D95, #1E3A8A)",
      backgroundSize: "cover",
      backgroundPosition: "center",
    },
    "& .body": {
      display: "flex",
      flexDirection: "column",
      gap: "8px",
      padding: "0 16px 16px",
      "& > span": {
        marginTop: "-26px",
        border: "4px solid var(--z-bg-raised)",
      },
      "& strong": { fontSize: "18px" },
      "& p": {
        color: "var(--z-fg-secondary)",
        fontSize: "14px",
        lineClamp: 3,
      },
      "& .tags": {
        display: "flex",
        flexWrap: "wrap",
        gap: "6px",
        "& span": {
          fontSize: "12px",
          padding: "2px 8px",
          borderRadius: "999px",
          background: "var(--z-card-bg)",
          color: "var(--z-fg-muted)",
        },
      },
      "& small": {
        display: "inline-flex",
        alignItems: "center",
        gap: "4px",
        color: "var(--z-fg-muted)",
      },
    },
  },
});

const Channels = styled("ul", {
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    maxHeight: "420px",
    overflowY: "auto",
    "& li": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: "4px 8px",
      borderRadius: "6px",
      fontSize: "14px",
      color: "var(--z-fg-secondary)",
    },
    "& li.cat": {
      marginTop: "8px",
      fontSize: "11px",
      fontWeight: 700,
      letterSpacing: "0.05em",
      textTransform: "uppercase",
      color: "var(--z-fg-muted)",
    },
  },
});
