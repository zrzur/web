import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createSignal,
  on,
  onCleanup,
} from "solid-js";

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
import { toneOf, useLabels } from "./labels";
import { Card, Field } from "./parts";
import type {
  CommunityItem,
  CreatorRecord,
  DiscoverDecision,
  DiscoverEntry,
  StaffApi,
} from "./staffApi";

/** The words of a Discover status, which may carry a reason */
function discoverStatus(status: DiscoverEntry["request"]["status"]): {
  key: string;
  reason?: string | null;
} {
  if (typeof status === "string") return { key: status };
  const [key, reason] = Object.entries(status)[0] ?? ["Pending", null];
  return { key, reason };
}

/** Discover: servers and bots that asked to be listed */
export function DiscoverSection(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const actions = useActions(props);
  const decide = () => can(props, "platform.reviews.discover");
  const [list, reload] = useLoad(
    props,
    () => true,
    () => staff.discover(),
  );
  const [why, setWhy] = createSignal("");

  function ask(
    entry: DiscoverEntry,
    decision: DiscoverDecision | undefined,
    featured?: boolean,
  ) {
    setWhy("");
    const words: Record<DiscoverDecision, string> = {
      Review: t`Start the review`,
      Approve: t`List it in Discover`,
      Deny: t`Refuse the request`,
      Remove: t`Remove it from Discover`,
    };
    const needsWhy = decision === "Deny" || decision === "Remove";
    actions.ask({
      title: decision
        ? words[decision]
        : featured
          ? t`Feature it`
          : t`Stop featuring it`,
      summary: `${entry.name}`,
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
        staff.decideDiscover(
          entry.request.type === "Bot" ? "bot" : "server",
          entry.request.id,
          {
            decision,
            reason: why().trim() || undefined,
            featured,
          },
        ),
      done: reload,
    });
  }

  return (
    <Stack data-testid="admin-discover">
      <actions.Done />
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
            <For each={rows}>
              {(entry) => {
                const status = () => discoverStatus(entry.request.status);
                return (
                  <Card data-testid="admin-discover-entry">
                    <h3>
                      {entry.name}{" "}
                      <Status tone="info">
                        {entry.request.type === "Bot" ? t`Bot` : t`Server`}
                      </Status>{" "}
                      <Status tone={toneOf(status().key)}>
                        {L.review(status().key)}
                      </Status>
                      <Show when={entry.request.featured}>
                        {" "}
                        <Status tone="good">
                          <Trans>Featured</Trans>
                        </Status>
                      </Show>
                    </h3>
                    <Show when={entry.description}>
                      <p>{entry.description}</p>
                    </Show>
                    <Facts>
                      <dt>
                        <Trans>Owner</Trans>
                      </dt>
                      <dd>{entry.owner}</dd>
                      <dt>
                        {entry.request.type === "Bot"
                          ? t`In servers`
                          : t`Members`}
                      </dt>
                      <dd>{num(entry.count)}</dd>
                      <Show when={entry.request.category}>
                        <dt>
                          <Trans>Category</Trans>
                        </dt>
                        <dd>{entry.request.category}</dd>
                      </Show>
                      <Show when={entry.request.language}>
                        <dt>
                          <Trans>Language</Trans>
                        </dt>
                        <dd>{entry.request.language}</dd>
                      </Show>
                      <Show when={entry.request.tags?.length}>
                        <dt>
                          <Trans>Tags</Trans>
                        </dt>
                        <dd>{entry.request.tags!.join(", ")}</dd>
                      </Show>
                    </Facts>
                    <Show when={decide()}>
                      <Buttons>
                        <Show when={status().key === "Pending"}>
                          <ActionButton onClick={() => ask(entry, "Review")}>
                            <Trans>Start the review</Trans>
                          </ActionButton>
                        </Show>
                        <ActionButton
                          testid="admin-discover-approve"
                          onClick={() => ask(entry, "Approve")}
                        >
                          <Trans>List it</Trans>
                        </ActionButton>
                        <ActionButton danger onClick={() => ask(entry, "Deny")}>
                          <Trans>Refuse</Trans>
                        </ActionButton>
                        <ActionButton
                          onClick={() =>
                            ask(entry, undefined, !entry.request.featured)
                          }
                        >
                          {entry.request.featured
                            ? t`Stop featuring`
                            : t`Feature it`}
                        </ActionButton>
                      </Buttons>
                    </Show>
                  </Card>
                );
              }}
            </For>
          </Show>
        )}
      </Loaded>
      <actions.Dialog />
    </Stack>
  );
}

/** A design file, fetched with the staff session and shown from memory */
function DesignImage(props: { staff: StaffApi; id: string; pending: boolean }) {
  const { t } = useLingui();
  const [url, setUrl] = createSignal<string>();
  let disposed = false;
  let asked = 0;
  // one object URL at a time: the old one is freed when another design is
  // shown, a late answer after the card is gone is freed at once
  const show = (next?: string) => {
    const old = url();
    setUrl(next);
    if (old) URL.revokeObjectURL(old);
  };
  createEffect(
    on(
      () => [props.id, props.pending] as const,
      ([id, pending]) => {
        const mine = ++asked;
        show(undefined);
        props.staff
          .designFile(id, pending)
          .then((file) => {
            const next = URL.createObjectURL(file);
            if (disposed || mine !== asked) URL.revokeObjectURL(next);
            else show(next);
          })
          .catch(() => undefined);
      },
    ),
  );
  onCleanup(() => {
    disposed = true;
    show(undefined);
  });
  return (
    <Show when={url()} fallback={<Preview data-empty="" />}>
      <Preview>
        <img src={url()} alt={t`The design`} />
      </Preview>
    </Show>
  );
}

type DesignTab = "pending" | "revisions" | "reported" | "all" | "creators";

/** Designs: what creators sent, new versions, reports, and the creators */
export function DesignsSection(props: SectionProps) {
  const { t } = useLingui();
  const [tab, setTab] = createSignal<DesignTab>("pending");
  return (
    <Stack data-testid="admin-designs">
      <Tabs
        value={tab()}
        onChange={(value) => setTab(() => value)}
        tabs={[
          { id: "pending", label: t`Waiting for review` },
          { id: "revisions", label: t`New versions` },
          { id: "reported", label: t`Reported` },
          { id: "all", label: t`All designs` },
          { id: "creators", label: t`Creators` },
        ]}
      />
      <Switch>
        <Match when={tab() === "all"}>
          <AllDesigns {...props} />
        </Match>
        <Match when={tab() === "creators"}>
          <Creators {...props} />
        </Match>
        <Match when={true}>
          <Queue
            {...props}
            list={tab() as "pending" | "revisions" | "reported"}
          />
        </Match>
      </Switch>
    </Stack>
  );
}

function Queue(
  props: SectionProps & { list: "pending" | "revisions" | "reported" },
) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const actions = useActions(props);
  const [queue, reload] = useLoad(
    props,
    () => true,
    () => staff.reviewQueue(),
  );
  const [why, setWhy] = createSignal("");

  function decide(
    item: CommunityItem,
    action: "approve" | "reject" | "suspend",
  ) {
    setWhy("");
    const words = {
      approve: t`Publish it`,
      reject: t`Reject it`,
      suspend: t`Suspend it`,
    };
    actions.ask({
      title: words[action],
      summary: `${words[action]}: ${item.pending?.name ?? item.name}`,
      fields: () => (
        <Field>
          <span>
            {action === "approve"
              ? t`A note for the creator (optional)`
              : t`Why (the creator reads it, 3 to 300 characters)`}
          </span>
          <textarea
            data-testid="admin-design-reason"
            rows={3}
            maxLength={300}
            value={why()}
            onInput={(e) => setWhy(e.currentTarget.value)}
          />
        </Field>
      ),
      fieldsReady: () => {
        const w = why().trim();
        return action === "approve"
          ? w.length === 0 || w.length >= 3
          : w.length >= 3;
      },
      run: () =>
        staff.decideDesign(item._id, action, why().trim(), item.version ?? 0),
      done: reload,
    });
  }

  const items = () => queue()?.[props.list] ?? [];

  return (
    <Stack>
      <actions.Done />
      <Loaded data={queue}>
        {() => (
          <Show
            when={items().length}
            fallback={
              <Muted>
                <Trans>Nothing here.</Trans>
              </Muted>
            }
          >
            <Grid>
              <For each={items()}>
                {(item) => {
                  const pending = () =>
                    props.list === "revisions" && !!item.pending;
                  return (
                    <Card data-testid="admin-design">
                      <DesignImage
                        staff={staff}
                        id={item._id}
                        pending={pending()}
                      />
                      <h3>{pending() ? item.pending!.name : item.name}</h3>
                      <Facts>
                        <dt>
                          <Trans>Kind</Trans>
                        </dt>
                        <dd>{L.designKind(item.kind)}</dd>
                        <dt>
                          <Trans>Creator</Trans>
                        </dt>
                        <dd>{item.creator_id}</dd>
                        <dt>
                          <Trans>Status</Trans>
                        </dt>
                        <dd>
                          <Status tone={toneOf(item.status)}>
                            {L.review(item.status)}
                          </Status>
                        </dd>
                        <Show when={item.reports}>
                          <dt>
                            <Trans>Reports</Trans>
                          </dt>
                          <dd>{item.reports}</dd>
                        </Show>
                        <Show
                          when={
                            item.rights?.third_party || item.rights?.ai_parts
                          }
                        >
                          <dt>
                            <Trans>Rights</Trans>
                          </dt>
                          <dd>
                            {[item.rights?.third_party, item.rights?.ai_parts]
                              .filter(Boolean)
                              .join(" · ")}
                          </dd>
                        </Show>
                        <Show when={pending()}>
                          <dt>
                            <Trans>Sent</Trans>
                          </dt>
                          <dd>{when(item.pending!.submitted_at)}</dd>
                        </Show>
                      </Facts>
                      <Show when={item.description}>
                        <Muted>{item.description}</Muted>
                      </Show>
                      <Show when={can(props, "platform.reviews.designs")}>
                        <Buttons>
                          <Show when={props.list !== "reported"}>
                            <ActionButton
                              testid="admin-design-approve"
                              onClick={() => decide(item, "approve")}
                            >
                              <Trans>Publish</Trans>
                            </ActionButton>
                            <ActionButton
                              onClick={() => decide(item, "reject")}
                            >
                              <Trans>Reject</Trans>
                            </ActionButton>
                          </Show>
                          <Show when={item.status === "Published"}>
                            <ActionButton
                              danger
                              onClick={() => decide(item, "suspend")}
                            >
                              <Trans>Suspend</Trans>
                            </ActionButton>
                          </Show>
                        </Buttons>
                      </Show>
                    </Card>
                  );
                }}
              </For>
            </Grid>
          </Show>
        )}
      </Loaded>
      <actions.Dialog />
    </Stack>
  );
}

function AllDesigns(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const [search, setSearch] = createSignal("");
  const [status, setStatus] = createSignal("all");
  const [list] = useLoad(
    props,
    () => ({ q: search(), status: status() }),
    (s) => staff.designs({ q: s.q || undefined, status: s.status }),
  );
  return (
    <Stack>
      <Search placeholder={t`Design name or id`} onSearch={setSearch} />
      <select
        value={status()}
        onChange={(e) => setStatus(e.currentTarget.value)}
        style={{ "max-width": "240px" }}
      >
        <option value="all">{t`All`}</option>
        <option value="Published">{L.review("Published")}</option>
        <option value="PendingReview">{L.review("PendingReview")}</option>
        <option value="Rejected">{L.review("Rejected")}</option>
        <option value="Suspended">{L.review("Suspended")}</option>
      </select>
      <Loaded data={list}>
        {(rows) => (
          <Show
            when={rows.length}
            fallback={
              <Muted>
                <Trans>No design found.</Trans>
              </Muted>
            }
          >
            <Rows>
              <For each={rows}>
                {(row) => (
                  <li>
                    <div>
                      <span class="grow">
                        <strong>{row.name}</strong> · {L.designKind(row.kind)}
                        <br />
                        <small>
                          {row.creator ?? row.creator_id}
                          <Show when={row.reports}>
                            {" "}
                            · {t`${row.reports} reports`}
                          </Show>
                        </small>
                      </span>
                      <Status tone={toneOf(row.status)}>
                        {L.review(row.status)}
                      </Status>
                    </div>
                  </li>
                )}
              </For>
            </Rows>
          </Show>
        )}
      </Loaded>
    </Stack>
  );
}

function Creators(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const actions = useActions(props);
  const [search, setSearch] = createSignal("");
  const [list, reload] = useLoad(
    props,
    () => ({ q: search() }),
    (s) => staff.creators(s.q || undefined),
  );

  function change(
    record: CreatorRecord,
    action: "grant" | "suspend" | "revoke" | "reinstate",
  ) {
    const words = {
      grant: t`Make a creator`,
      suspend: t`Suspend as a creator`,
      revoke: t`Take the creator status`,
      reinstate: t`Bring back as a creator`,
    };
    actions.ask({
      title: words[action],
      summary: `${words[action]}: @${record.user.username}`,
      reason: true,
      run: (reason) => staff.changeCreator(record.user._id, action, reason),
      done: reload,
    });
  }

  return (
    <Stack>
      <Search
        placeholder={t`Find a person to make a creator`}
        onSearch={setSearch}
      />
      <actions.Done />
      <Loaded data={list}>
        {(rows) => (
          <Show
            when={rows.length}
            fallback={
              <Muted>
                <Trans>No creators yet.</Trans>
              </Muted>
            }
          >
            <Rows>
              <For each={rows}>
                {(record) => (
                  <li>
                    <div>
                      <span class="grow">
                        <strong>
                          {record.user.display_name ?? record.user.username}
                        </strong>
                        <br />
                        <small>
                          <bdi>@{record.user.username}</bdi>
                        </small>
                      </span>
                      <Show when={record.creator}>
                        <Status tone={toneOf(record.creator)}>
                          {L.review(record.creator)}
                        </Status>
                      </Show>
                      <Show when={can(props, "platform.creators.manage")}>
                        <Buttons>
                          <Show when={!record.creator}>
                            <ActionButton
                              onClick={() => change(record, "grant")}
                            >
                              <Trans>Make a creator</Trans>
                            </ActionButton>
                          </Show>
                          <Show when={record.creator === "Active"}>
                            <ActionButton
                              onClick={() => change(record, "suspend")}
                            >
                              <Trans>Suspend</Trans>
                            </ActionButton>
                            <ActionButton
                              danger
                              onClick={() => change(record, "revoke")}
                            >
                              <Trans>Take it</Trans>
                            </ActionButton>
                          </Show>
                          <Show
                            when={
                              record.creator === "Suspended" ||
                              record.creator === "Revoked"
                            }
                          >
                            <ActionButton
                              onClick={() => change(record, "reinstate")}
                            >
                              <Trans>Bring back</Trans>
                            </ActionButton>
                          </Show>
                        </Buttons>
                      </Show>
                    </div>
                  </li>
                )}
              </For>
            </Rows>
          </Show>
        )}
      </Loaded>
      <actions.Dialog />
    </Stack>
  );
}

const Grid = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
    gap: "12px",
  },
});

const Preview = styled("div", {
  base: {
    height: "160px",
    borderRadius: "12px",
    background:
      "repeating-conic-gradient(var(--z-bg-raised) 0% 25%, transparent 0% 50%) 50% / 16px 16px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    "& img": { maxWidth: "100%", maxHeight: "100%", objectFit: "contain" },
  },
});
