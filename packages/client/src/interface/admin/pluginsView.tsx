import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { FloatingSelect } from "@revolt/ui/components/design/FloatingSelect";
import { MenuItem } from "@revolt/ui/components/design/Menu";
import { errorType } from "./adminApi";
import {
  type SectionProps,
  ActionButton,
  Buttons,
  Filters,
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
} from "./kit";
import { toneOf } from "./labels";
import { Ago, Box, Facts } from "./page";
import { ErrorLine } from "./parts";
import { EntityLink } from "./serverMore";
import type { PluginDecision, PluginReviewItem, PluginRow } from "./staffApi";

/** A plugin list that failed: switched off, refused, or not reached */
function Failed(props: { error: unknown }) {
  return (
    <ErrorLine role="alert">
      {errorType(props.error) === "PluginsDisabled" ? (
        <Trans>Plugins are switched off on this server.</Trans>
      ) : errorType(props.error) === "MissingPlatformPermission" ? (
        <Trans>Your rank may not see this.</Trans>
      ) : (
        <Trans>This could not be loaded. Try again.</Trans>
      )}
    </ErrorLine>
  );
}

/**
 * Plugins: releases waiting for review (`platform.reports.read`, decided
 * with `platform.reports.resolve`) and the whole catalogue
 * (`platform.users.read`).
 */
export function PluginsSection(props: SectionProps) {
  const { t } = useLingui();
  const queue = () => can(props, "platform.reports.read");
  const catalogue = () => can(props, "platform.users.read");
  const [tab, setTab] = createSignal<"queue" | "all">(
    queue() ? "queue" : "all",
  );
  return (
    <Stack data-testid="admin-plugins">
      <Show when={queue() && catalogue()}>
        <Tabs
          value={tab()}
          onChange={(value) => setTab(() => value)}
          tabs={[
            { id: "queue", label: t`Waiting for review` },
            { id: "all", label: t`All plugins` },
          ]}
        />
      </Show>
      <Show
        when={queue() && (tab() === "queue" || !catalogue())}
        fallback={<Catalogue {...props} />}
      >
        <Queue {...props} />
      </Show>
    </Stack>
  );
}

function Queue(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const actions = useActions(props);
  const decide = () => can(props, "platform.reports.resolve");
  const [list, reload] = useLoad(
    props,
    () => true,
    () => staff.pluginQueue(),
  );
  const [verify, setVerify] = createSignal(false);
  const [risky, setRisky] = createSignal(false);

  function approve(item: PluginReviewItem) {
    setVerify(false);
    setRisky(false);
    const high = item.release.risk === "High";
    actions.ask({
      title: t`Approve the release`,
      summary: t`${item.plugin.name} ${item.release.version}: it goes out to everyone who installed the plugin.`,
      fields: () => (
        <>
          <Show when={item.publisher && !item.publisher.verified}>
            <label class="check">
              <input
                type="checkbox"
                checked={verify()}
                onChange={(e) => setVerify(e.currentTarget.checked)}
              />
              <Trans>Also mark the publisher as verified</Trans>
            </label>
          </Show>
          <Show when={high}>
            <label class="check">
              <input
                type="checkbox"
                data-testid="admin-plugin-ack-risk"
                checked={risky()}
                onChange={(e) => setRisky(e.currentTarget.checked)}
              />
              <Trans>
                I read the code: this release may do a lot, and I accept that.
              </Trans>
            </label>
          </Show>
        </>
      ),
      fieldsReady: () => !high || risky(),
      reason: "optional",
      run: (reason) =>
        staff.decidePlugin(item.release._id, "approve", {
          reason,
          verify_publisher: verify(),
          acknowledge_high_risk: risky(),
        }),
      done: reload,
    });
  }

  function reject(item: PluginReviewItem) {
    actions.ask({
      title: t`Reject the release`,
      summary: t`${item.plugin.name} ${item.release.version}: it is not published. The publisher reads your reason.`,
      reason: true,
      run: (reason) =>
        staff.decidePlugin(item.release._id, "reject", { reason }),
      done: reload,
    });
  }

  return (
    <Stack>
      <actions.Done />
      <Show when={!list.error} fallback={<Failed error={list.error} />}>
        <Loaded data={list}>
          {(items) => (
            <Show
              when={items.length}
              fallback={
                <Muted>
                  <Trans>No release is waiting for review.</Trans>
                </Muted>
              }
            >
              <For each={items}>
                {(item) => (
                  <Box
                    testid="admin-plugin-release"
                    tone={item.release.risk === "High" ? "warn" : undefined}
                    title={
                      <>
                        <bdi>{item.plugin.name}</bdi> {item.release.version}
                      </>
                    }
                    aside={<Ago ms={item.release.submitted_at} />}
                  >
                    <p dir="auto">{item.plugin.summary}</p>
                    <Facts
                      rows={[
                        [
                          t`Publisher`,
                          item.publisher ? (
                            <>
                              <EntityLink
                                to={`users/${item.publisher._id}`}
                                go={props.go}
                              >
                                {item.publisher.display_name ??
                                  item.publisher.username}
                              </EntityLink>{" "}
                              <Show when={item.publisher.verified}>
                                <Status tone="good">
                                  <Trans>Verified</Trans>
                                </Status>
                              </Show>
                              <Show when={item.publisher.suspended}>
                                <Status tone="bad">
                                  <Trans>Suspended</Trans>
                                </Status>
                              </Show>
                            </>
                          ) : (
                            item.plugin.publisher_id
                          ),
                        ],
                        [
                          t`Risk`,
                          <Status
                            tone={
                              item.release.risk === "High"
                                ? "bad"
                                : item.release.risk === "Medium"
                                  ? "warn"
                                  : "good"
                            }
                          >
                            {item.release.risk === "High"
                              ? t`High`
                              : item.release.risk === "Medium"
                                ? t`Medium`
                                : t`Low`}
                          </Status>,
                        ],
                        [
                          t`Replaces`,
                          item.current?.version ??
                            t`Nothing: the first release`,
                        ],
                        [
                          t`Permissions`,
                          item.release.permissions.length ? (
                            <Chips>
                              <For each={item.release.permissions}>
                                {(p) => (
                                  <code
                                    data-new={
                                      item.new_permissions.includes(p)
                                        ? ""
                                        : undefined
                                    }
                                  >
                                    {p}
                                  </code>
                                )}
                              </For>
                            </Chips>
                          ) : (
                            t`None`
                          ),
                        ],
                        [t`Kind`, item.release.entrypoint],
                        [
                          t`Size`,
                          `${num(Math.ceil(item.release.size / 1024))} KB`,
                        ],
                        [t`Changes`, item.release.changelog],
                      ]}
                    />
                    <Show when={item.new_permissions.length}>
                      <Muted>
                        <Trans>
                          Highlighted permissions are new in this release.
                        </Trans>
                      </Muted>
                    </Show>
                    <Show when={item.release.scan.length}>
                      <Rows>
                        <For each={item.release.scan}>
                          {(finding) => (
                            <li>
                              <div>
                                <span class="grow">
                                  <strong>{finding.rule}</strong>
                                  <br />
                                  <small>{finding.message}</small>
                                </span>
                                <Status tone={finding.block ? "bad" : "warn"}>
                                  {finding.block ? t`Blocks` : t`Check`}
                                </Status>
                              </div>
                            </li>
                          )}
                        </For>
                      </Rows>
                    </Show>
                    <Show when={item.release.code}>
                      {(code) => (
                        <Code>
                          <summary>
                            <Trans>Read the code</Trans>
                          </summary>
                          <pre dir="ltr">{code()}</pre>
                        </Code>
                      )}
                    </Show>
                    <Show when={decide()}>
                      <Buttons>
                        <ActionButton
                          primary
                          testid="admin-plugin-approve"
                          disabled={item.release.scan.some((f) => f.block)}
                          onClick={() => approve(item)}
                        >
                          <Trans>Approve</Trans>
                        </ActionButton>
                        <ActionButton
                          danger
                          testid="admin-plugin-reject"
                          onClick={() => reject(item)}
                        >
                          <Trans>Reject</Trans>
                        </ActionButton>
                      </Buttons>
                    </Show>
                  </Box>
                )}
              </For>
            </Show>
          )}
        </Loaded>
      </Show>
      <actions.Dialog />
    </Stack>
  );
}

function Catalogue(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const actions = useActions(props);
  const decide = () => can(props, "platform.reports.resolve");
  const [status, setStatus] = createSignal("all");
  const [search, setSearch] = createSignal("");
  const [reported, setReported] = createSignal(false);
  const [list, reload] = useLoad(
    props,
    () => ({ status: status(), q: search(), reported: reported() }),
    (s) =>
      staff.plugins({
        status: s.status,
        q: s.q || undefined,
        reported: s.reported || undefined,
      }),
  );

  const statusName = (value: string) =>
    ({
      Listed: t`Listed`,
      Draft: t`Draft`,
      Suspended: t`Suspended`,
      Removed: t`Removed`,
    })[value] ?? value;

  function act(row: PluginRow, action: PluginDecision) {
    const words: Partial<Record<PluginDecision, string>> = {
      suspend: t`Suspend the plugin`,
      reinstate: t`Bring the plugin back`,
      remove: t`Remove the plugin for good`,
      verify: t`Verify the publisher`,
      suspend_publisher: t`Suspend the publisher`,
      reinstate_publisher: t`Bring the publisher back`,
    };
    const publisher = action.endsWith("publisher") || action === "verify";
    actions.ask({
      title: words[action] ?? action,
      summary: publisher
        ? `${words[action]}: ${row.publisher ?? row.publisher_id}`
        : `${words[action]}: ${row.name}`,
      reason: ["reinstate", "verify", "reinstate_publisher"].includes(action)
        ? "optional"
        : true,
      run: (reason) =>
        staff.decidePlugin(publisher ? row.publisher_id : row.id, action, {
          reason,
        }),
      done: reload,
    });
  }

  return (
    <Stack>
      <Filters>
        <Search
          placeholder={t`Plugin name`}
          initial={search()}
          onSearch={setSearch}
        />
        <FloatingSelect
          value={status()}
          onChange={(e) => setStatus(e.currentTarget.value)}
        >
          <MenuItem value="all">{t`All`}</MenuItem>
          <For each={["Listed", "Draft", "Suspended", "Removed"]}>
            {(value) => <MenuItem value={value}>{statusName(value)}</MenuItem>}
          </For>
        </FloatingSelect>
        <label>
          <input
            type="checkbox"
            checked={reported()}
            onChange={(e) => setReported(e.currentTarget.checked)}
          />{" "}
          <Trans>Reported only</Trans>
        </label>
      </Filters>
      <actions.Done />
      <Show when={!list.error} fallback={<Failed error={list.error} />}>
        <Loaded data={list}>
          {(rows) => (
            <Show
              when={rows.length}
              fallback={
                <Muted>
                  <Trans>No plugin found.</Trans>
                </Muted>
              }
            >
              <Rows>
                <For each={rows}>
                  {(row) => (
                    <li>
                      <div data-testid="admin-plugin-row">
                        <span class="grow">
                          <strong>
                            <bdi>{row.name}</bdi>
                          </strong>
                          <Show when={row.latest_version}>
                            {" "}
                            {row.latest_version}
                          </Show>
                          <br />
                          <small>
                            <bdi>{row.publisher ?? row.publisher_id}</bdi> ·{" "}
                            <Trans>{num(row.install_count)} installs</Trans>
                            <Show when={row.reports}>
                              {" · "}
                              <Trans>{num(row.reports)} reports</Trans>
                            </Show>
                          </small>
                        </span>
                        <Show when={row.official}>
                          <Status tone="good">
                            <Trans>Official</Trans>
                          </Status>
                        </Show>
                        <Status tone={toneOf(row.status)}>
                          {statusName(row.status)}
                        </Status>
                        <Show when={decide() && row.status !== "Removed"}>
                          <Buttons>
                            <Show
                              when={row.status === "Suspended"}
                              fallback={
                                <ActionButton
                                  danger
                                  onClick={() => act(row, "suspend")}
                                >
                                  <Trans>Suspend</Trans>
                                </ActionButton>
                              }
                            >
                              <ActionButton
                                onClick={() => act(row, "reinstate")}
                              >
                                <Trans>Bring back</Trans>
                              </ActionButton>
                            </Show>
                            <ActionButton
                              danger
                              onClick={() => act(row, "remove")}
                            >
                              <Trans>Remove</Trans>
                            </ActionButton>
                            <ActionButton onClick={() => act(row, "verify")}>
                              <Trans>Verify the publisher</Trans>
                            </ActionButton>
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
      </Show>
      <actions.Dialog />
    </Stack>
  );
}

const Chips = styled("span", {
  base: {
    display: "inline-flex",
    flexWrap: "wrap",
    gap: "4px",
    "& code": {
      paddingInline: "6px",
      borderRadius: "6px",
      background: "var(--z-bg-raised)",
      fontSize: "12px",
    },
    "& code[data-new]": {
      background:
        "color-mix(in srgb, var(--z-status-warning) 22%, transparent)",
      fontWeight: 700,
    },
  },
});

const Code = styled("details", {
  base: {
    "& summary": {
      cursor: "pointer",
      fontWeight: 600,
      fontSize: "13px",
    },
    "& pre": {
      marginTop: "8px",
      maxHeight: "360px",
      overflow: "auto",
      padding: "12px",
      borderRadius: "10px",
      background: "var(--z-bg-raised)",
      fontFamily: "var(--z-font-mono, monospace)",
      fontSize: "12px",
      textAlign: "start",
      whiteSpace: "pre",
    },
  },
});
