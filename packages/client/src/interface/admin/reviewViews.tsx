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
import { CheckList } from "./botsView";
import { toneOf, useLabels } from "./labels";
import { Box, Columns, CopyId, Page } from "./page";
import { Card, Field } from "./parts";
import type {
  CommunityItem,
  CreatorRecord,
  StaffApi,
} from "./staffApi";
import { FloatingSelect } from "@revolt/ui/components/design/FloatingSelect";
import { MenuItem } from "@revolt/ui/components/design/Menu";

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
const [designTab, setDesignTab] = createSignal<DesignTab>("pending");

export function DesignsSection(props: SectionProps) {
  return (
    <Show
      when={props.path?.[0] === "review" && props.path?.[1]}
      fallback={<DesignLists {...props} />}
    >
      {(designId) => <DesignPage {...props} designId={designId()} />}
    </Show>
  );
}

function DesignLists(props: SectionProps) {
  const { t } = useLingui();
  const tab = designTab;
  const setTab = setDesignTab;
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
                      <button
                        type="button"
                        class="open"
                        data-testid="admin-design-open"
                        onClick={() =>
                          props.go?.(`designs/review/${item._id}`)
                        }
                      >
                        <DesignImage
                          staff={staff}
                          id={item._id}
                          pending={pending()}
                        />
                        <h3>{pending() ? item.pending!.name : item.name}</h3>
                      </button>
                      <Facts>
                        <dt>
                          <Trans>Kind</Trans>
                        </dt>
                        <dd>{L.designKind(item.kind)}</dd>
                        <dt>
                          <Trans>Creator</Trans>
                        </dt>
                        <dd>
                          <bdi>
                            {queue.latest?.creators.find(
                              (c) => c._id === item.creator_id,
                            )?.display_name ?? item.creator_id}
                          </bdi>
                        </dd>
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

/**
 * One design as a full page: the picture large (the live one beside the
 * new version when there is one), everything the creator gave, the rights
 * they confirmed, the creator, and the decision.
 */
function DesignPage(props: SectionProps & { designId: string }) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const actions = useActions(props);
  const [queue, reload] = useLoad(props, () => true, () => staff.reviewQueue());
  const [why, setWhy] = createSignal("");
  const [checks, setChecks] = createSignal<Record<string, boolean>>({});

  const found = () => {
    const q = queue.latest;
    if (!q) return undefined;
    for (const list of ["revisions", "pending", "reported"] as const) {
      const item = q[list].find((x) => x._id === props.designId);
      if (item) return { item, list };
    }
    return null;
  };
  const creator = (id: string) =>
    queue.latest?.creators.find((c) => c._id === id);
  const others = (item: CommunityItem) => {
    const q = queue.latest;
    if (!q) return [];
    const all = [...q.pending, ...q.revisions, ...q.reported];
    return all.filter(
      (x, i) =>
        x.creator_id === item.creator_id &&
        x._id !== item._id &&
        all.findIndex((y) => y._id === x._id) === i,
    );
  };

  const CHECKS = () => [
    { id: "own", label: t`It is the creator's own work, or the rights they named cover it` },
    { id: "rules", label: t`Nothing in it breaks the content rules` },
    { id: "quality", label: t`It looks right at every size it is shown` },
    { id: "text", label: t`The name and description are fitting` },
  ];
  const allChecked = () => CHECKS().every((c) => checks()[c.id]);

  function decide(item: CommunityItem, action: "approve" | "reject" | "suspend") {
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
        return action === "approve" ? w.length === 0 || w.length >= 3 : w.length >= 3;
      },
      run: () => staff.decideDesign(item._id, action, why().trim(), item.version ?? 0),
      done: () => props.go?.("designs"),
    });
  }

  return (
    <Loaded data={queue}>
      {() => (
        <Show
          when={found()}
          fallback={
            <Page
              back={{ label: t`Designs`, onClick: () => props.go?.("designs") }}
              title={<Trans>Design</Trans>}
            >
              <Muted>
                <Trans>This design is not waiting for a decision any more.</Trans>
              </Muted>
            </Page>
          }
        >
          {(hit) => {
            const item = () => hit().item;
            const revision = () => hit().list === "revisions" && !!item().pending;
            const who = () => creator(item().creator_id);
            return (
              <Page
                testid="admin-design-page"
                back={{ label: t`Designs`, onClick: () => props.go?.("designs") }}
                title={<bdi>{revision() ? item().pending!.name : item().name}</bdi>}
                subtitle={
                  <>
                    <span>{L.designKind(item().kind)}</span>
                    <Status tone={toneOf(item().status)}>{L.review(item().status)}</Status>
                    <Show when={revision()}>
                      <Status tone="info">
                        <Trans>New version {item().pending!.revision}</Trans>
                      </Status>
                    </Show>
                    <Show when={item().reports}>
                      <Status tone="bad">
                        <Trans>{num(item().reports!)} reports</Trans>
                      </Status>
                    </Show>
                  </>
                }
              >
                <actions.Done />
                <Columns>
                  <div>
                    <Box title={revision() ? t`Now and the new version` : t`The design`}>
                      <Big>
                        <Show when={revision()}>
                          <figure>
                            <figcaption>{t`Live now`}</figcaption>
                            <DesignImage staff={staff} id={item()._id} pending={false} />
                          </figure>
                        </Show>
                        <figure>
                          <Show when={revision()}>
                            <figcaption>{t`New version`}</figcaption>
                          </Show>
                          <DesignImage staff={staff} id={item()._id} pending={revision()} />
                        </figure>
                      </Big>
                    </Box>
                    <Box title={t`What the creator wrote`}>
                      <Facts>
                        <dt>{t`Name`}</dt>
                        <dd>
                          <bdi>{revision() ? item().pending!.name : item().name}</bdi>
                        </dd>
                        <dt>{t`Description`}</dt>
                        <dd dir="auto">
                          {(revision() ? item().pending!.description : item().description) ?? "—"}
                        </dd>
                        <dt>{t`Tags`}</dt>
                        <dd>{item().tags?.join(", ") || "—"}</dd>
                        <Show when={revision() && item().pending!.name !== item().name}>
                          <dt>{t`Name now`}</dt>
                          <dd>
                            <bdi>{item().name}</bdi>
                          </dd>
                        </Show>
                      </Facts>
                    </Box>
                    <Box title={t`Rights the creator confirmed`} tone={item().rights?.third_party || item().rights?.ai_parts ? "warn" : undefined}>
                      <Facts>
                        <dt>{t`Terms version`}</dt>
                        <dd>{item().rights?.terms_version ?? "—"}</dd>
                        <dt>{t`Confirmed`}</dt>
                        <dd>{item().rights ? when(item().rights!.confirmed_at) : "—"}</dd>
                        <dt>{t`Parts by others`}</dt>
                        <dd dir="auto">{item().rights?.third_party ?? t`None named`}</dd>
                        <dt>{t`Parts made with AI`}</dt>
                        <dd dir="auto">{item().rights?.ai_parts ?? t`None named`}</dd>
                      </Facts>
                    </Box>
                    <Show when={can(props, "platform.reviews.designs")}>
                      <Box title={t`Before you decide`} tone={allChecked() ? "good" : "warn"}>
                        <CheckList>
                          <For each={CHECKS()}>
                            {(c) => (
                              <label>
                                <input
                                  type="checkbox"
                                  checked={!!checks()[c.id]}
                                  onChange={(e) => setChecks({ ...checks(), [c.id]: e.currentTarget.checked })}
                                />
                                <span>{c.label}</span>
                              </label>
                            )}
                          </For>
                        </CheckList>
                        <Buttons>
                          <Show when={hit().list !== "reported"}>
                            <ActionButton
                              primary
                              testid="admin-design-approve"
                              disabled={!allChecked()}
                              onClick={() => decide(item(), "approve")}
                            >
                              <Trans>Publish</Trans>
                            </ActionButton>
                            <ActionButton onClick={() => decide(item(), "reject")}>
                              <Trans>Reject</Trans>
                            </ActionButton>
                          </Show>
                          <Show when={item().status === "Published"}>
                            <ActionButton danger onClick={() => decide(item(), "suspend")}>
                              <Trans>Suspend</Trans>
                            </ActionButton>
                          </Show>
                        </Buttons>
                      </Box>
                    </Show>
                  </div>
                  <div>
                    <Box title={t`The creator`}>
                      <Facts>
                        <dt>{t`Name`}</dt>
                        <dd>
                          <bdi>{who()?.display_name ?? item().creator_id}</bdi>
                        </dd>
                        <dt>{t`Verified creator`}</dt>
                        <dd>{who()?.verified ? t`Yes` : t`No`}</dd>
                        <dt>{t`Account id`}</dt>
                        <dd>
                          <CopyId id={item().creator_id} />
                        </dd>
                      </Facts>
                      <Show when={can(props, "platform.users.read")}>
                        <Buttons>
                          <ActionButton onClick={() => props.go?.(`users/${item().creator_id}`)}>
                            <Trans>Open the creator</Trans>
                          </ActionButton>
                        </Buttons>
                      </Show>
                    </Box>
                    <Box title={t`The design so far`}>
                      <Facts>
                        <dt>{t`Revision`}</dt>
                        <dd>{item().revision}</dd>
                        <dt>{t`Published`}</dt>
                        <dd>{item().published_at ? when(item().published_at!) : "—"}</dd>
                        <dt>{t`Used by`}</dt>
                        <dd>{num(item().popularity)}</dd>
                        <dt>{t`Last review note`}</dt>
                        <dd dir="auto">{item().review_note ?? "—"}</dd>
                        <Show when={revision()}>
                          <dt>{t`New version sent`}</dt>
                          <dd>{when(item().pending!.submitted_at)}</dd>
                        </Show>
                      </Facts>
                    </Box>
                    <Show when={others(item()).length}>
                      <Box title={t`Their other designs waiting`}>
                        <Rows>
                          <For each={others(item())}>
                            {(other) => (
                              <li>
                                <button type="button" onClick={() => props.go?.(`designs/review/${other._id}`)}>
                                  <span class="grow">
                                    <strong>
                                      <bdi>{other.pending?.name ?? other.name}</bdi>
                                    </strong>
                                  </span>
                                  <Status tone={toneOf(other.status)}>{L.review(other.status)}</Status>
                                </button>
                              </li>
                            )}
                          </For>
                        </Rows>
                      </Box>
                    </Show>
                  </div>
                </Columns>
                <actions.Dialog />
              </Page>
            );
          }}
        </Show>
      )}
    </Loaded>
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
      <div style={{ "max-width": "240px" }}>
        <FloatingSelect
          value={status()}
          onChange={(e) => setStatus(e.currentTarget.value)}
        >
          <MenuItem value="all">{t`All`}</MenuItem>
          <MenuItem value="Published">{L.review("Published")}</MenuItem>
          <MenuItem value="PendingReview">{L.review("PendingReview")}</MenuItem>
          <MenuItem value="Rejected">{L.review("Rejected")}</MenuItem>
          <MenuItem value="Suspended">{L.review("Suspended")}</MenuItem>
        </FloatingSelect>
      </div>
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
    "& button.open": {
      display: "flex",
      flexDirection: "column",
      gap: "10px",
      padding: 0,
      border: "none",
      background: "transparent",
      color: "inherit",
      textAlign: "start",
      cursor: "pointer",
      _hover: { "& h3": { textDecoration: "underline" } },
    },
  },
});

const Big = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
    gap: "12px",
    "& figure": {
      margin: 0,
      display: "flex",
      flexDirection: "column",
      gap: "6px",
      "& > div": { height: "340px" },
      "& figcaption": {
        fontSize: "12px",
        fontWeight: 700,
        color: "var(--z-fg-muted)",
        textTransform: "uppercase",
      },
    },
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
    padding: "12px",
    boxSizing: "border-box",
    // small designs grow to fill the frame, so details can be checked
    "& img": { width: "100%", height: "100%", objectFit: "contain" },
  },
});
