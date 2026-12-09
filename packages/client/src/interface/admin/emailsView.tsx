import { For, Match, Show, Switch, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { FloatingSelect } from "@revolt/ui/components/design/FloatingSelect";
import { MenuItem } from "@revolt/ui/components/design/Menu";
import {
  type SectionProps,
  ActionButton,
  Buttons,
  Filters,
  Loaded,
  Muted,
  Status,
  Tabs,
  num,
  useLoad,
  useStaff,
  when,
} from "./kit";
import { Ago, Box, Facts, Page, Table, TableBox } from "./page";
import type { EmailKind, EmailLogEntry, EmailTemplate } from "./staffApi";

const KINDS: EmailKind[] = [
  "verify",
  "reset",
  "reset_existing",
  "deletion",
  "suspension",
  "account_change",
  "notice",
  "statement",
];

/** Words for the kinds of email */
export function useEmailKind() {
  const { t } = useLingui();
  const names: Record<EmailKind, string> = {
    verify: t`Confirm the account`,
    reset: t`Reset the password`,
    reset_existing: t`Already has an account`,
    deletion: t`Confirm deleting the account`,
    suspension: t`Account suspended`,
    account_change: t`Confirm an account change`,
    notice: t`A message from the team`,
    statement: t`Statement of reasons and receipts`,
  };
  const why: Record<EmailKind, string> = {
    verify: t`Sent when someone signs up, with the link that confirms the address.`,
    reset: t`Sent when someone asks to reset their password.`,
    reset_existing: t`Sent when someone signs up with an address that already has an account.`,
    deletion: t`Sent when someone asks to delete their account, with the link that confirms it.`,
    suspension: t`Sent when an account is suspended.`,
    account_change: t`Sent when the team changes someone's email or two-factor setting at their request.`,
    notice: t`Sent with an announcement to one person, when "also by email" is chosen.`,
    statement: t`Sent in the reader's language: why a decision was taken (DSA), and receipts.`,
  };
  return {
    name: (k: EmailKind) => names[k] ?? k,
    why: (k: EmailKind) => why[k] ?? "",
  };
}

type EmailTab = "templates" | "sent";

/**
 * Emails (owner and founder): every email Zrzur sends, shown as it arrives,
 * and the record of what went out (to whom, partly hidden, and whether it
 * was delivered to the mail service). Bodies and links are never kept: they
 * carry sign-in tokens.
 */
export function EmailsSection(props: SectionProps) {
  const { t } = useLingui();
  const [tab, setTab] = createSignal<EmailTab>(
    props.path?.[0] === "sent" ? "sent" : "templates",
  );
  return (
    <Switch
      fallback={
        <Wrap data-testid="admin-emails">
          <Status_ {...props} />
          <Tabs
            value={tab()}
            onChange={(v) => setTab(() => v)}
            tabs={[
              { id: "templates", label: t`What the emails look like` },
              { id: "sent", label: t`Sent emails` },
            ]}
          />
          <Show when={tab() === "templates"} fallback={<SentLog {...props} />}>
            <Templates {...props} />
          </Show>
        </Wrap>
      }
    >
      <Match when={props.path?.[0] === "template" && props.path?.[1]}>
        {(key) => <TemplatePage {...props} kind={key() as EmailKind} />}
      </Match>
    </Switch>
  );
}

function Status_(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const K = useEmailKind();
  const [status] = useLoad(
    props,
    () => true,
    () => staff.emailStatus(),
  );
  return (
    <Loaded data={status}>
      {(s) => (
        <Cards data-testid="admin-email-status">
          <div data-tone={s.configured ? "good" : "bad"}>
            <small>{t`Email sending`}</small>
            <strong>
              {s.configured ? t`Ready to send` : t`Not set up yet`}
            </strong>
            <span>
              <bdi>{s.from ?? "—"}</bdi>
            </span>
          </div>
          <div>
            <small>{t`Sent today`}</small>
            <strong>{num(s.sent_day)}</strong>
            <span>
              <Trans>{num(s.sent_week)} this week</Trans>
            </span>
          </div>
          <div data-tone={s.failed_day ? "bad" : undefined}>
            <small>{t`Failed today`}</small>
            <strong>{num(s.failed_day)}</strong>
            <span>
              <Trans>{num(s.failed_week)} this week</Trans>
            </span>
          </div>
          <div data-tone={s.last_failure ? "warn" : undefined}>
            <small>{t`Last failure`}</small>
            <Show when={s.last_failure} fallback={<strong>—</strong>}>
              {(f) => (
                <>
                  <strong>{K.name(f().kind)}</strong>
                  <span>
                    <Ago ms={f().at} /> · <code>{f().error}</code>
                  </span>
                </>
              )}
            </Show>
          </div>
        </Cards>
      )}
    </Loaded>
  );
}

function Templates(props: SectionProps) {
  const staff = useStaff(props);
  const K = useEmailKind();
  const [templates] = useLoad(
    props,
    () => true,
    () => staff.emailTemplates(),
  );
  return (
    <Loaded data={templates}>
      {(list) => (
        <Gallery>
          <For each={list}>
            {(template) => (
              <button
                type="button"
                data-testid="admin-email-template"
                onClick={() => props.go?.(`emails/template/${template.key}`)}
              >
                <Preview template={template} small />
                <div class="meta">
                  <strong>{K.name(template.key)}</strong>
                  <span>{K.why(template.key)}</span>
                </div>
              </button>
            )}
          </For>
        </Gallery>
      )}
    </Loaded>
  );
}

function TemplatePage(props: SectionProps & { kind: EmailKind }) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const K = useEmailKind();
  const [templates] = useLoad(
    props,
    () => true,
    () => staff.emailTemplates(),
  );
  const [view, setView] = createSignal<"html" | "text">("html");
  return (
    <Loaded data={templates}>
      {(list) => (
        <Show
          when={list.find((x) => x.key === props.kind)}
          fallback={
            <Muted>
              <Trans>There is no such email.</Trans>
            </Muted>
          }
        >
          {(template) => (
            <Page
              testid="admin-email-template-page"
              back={{ label: t`Emails`, onClick: () => props.go?.("emails") }}
              title={K.name(template().key)}
              subtitle={K.why(template().key)}
            >
              <Box title={t`How it arrives`}>
                <Facts
                  rows={[
                    [t`From`, <bdi>{template().from}</bdi>],
                    [t`Subject`, <bdi>{template().title}</bdi>],
                    [
                      t`Formats`,
                      template().html
                        ? t`Designed (HTML) and plain text`
                        : t`Plain text only`,
                    ],
                  ]}
                />
                <Muted>
                  <Trans>
                    Shown with sample details; a real email carries the person's
                    own link.
                  </Trans>
                </Muted>
              </Box>
              <Show when={template().html}>
                <Tabs
                  value={view()}
                  onChange={(v) => setView(() => v)}
                  tabs={[
                    { id: "html", label: t`Designed` },
                    { id: "text", label: t`Plain text` },
                  ]}
                />
              </Show>
              <Mail>
                <header>
                  <div>
                    <small>{t`From`}</small> <bdi>{template().from}</bdi>
                  </div>
                  <div>
                    <small>{t`Subject`}</small>{" "}
                    <strong>
                      <bdi>{template().title}</bdi>
                    </strong>
                  </div>
                </header>
                <Show
                  when={view() === "html" && template().html}
                  fallback={<pre dir="auto">{template().text}</pre>}
                >
                  <Preview template={template()} />
                </Show>
              </Mail>
            </Page>
          )}
        </Show>
      )}
    </Loaded>
  );
}

/**
 * The designed email in a sealed frame: no scripts, no forms, no way to
 * reach the panel; links open nowhere from here.
 */
function Preview(props: { template: EmailTemplate; small?: boolean }) {
  const doc = () =>
    props.template.html ??
    `<pre style="font:14px/1.5 system-ui;white-space:pre-wrap;padding:16px;margin:0">${escapeHtml(
      props.template.text,
    )}</pre>`;
  return (
    <Frame data-small={props.small ? "" : undefined}>
      <iframe
        title={props.template.title}
        sandbox=""
        referrerPolicy="no-referrer"
        srcdoc={`<base target="_blank"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: https:; style-src 'unsafe-inline'">${doc()}`}
        tabIndex={props.small ? -1 : 0}
      />
    </Frame>
  );
}

function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function SentLog(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const K = useEmailKind();
  const [kind, setKind] = createSignal<EmailKind | "">("");
  const [extra, setExtra] = createSignal<EmailLogEntry[]>([]);
  const [more, setMore] = createSignal(true);
  const [log] = useLoad(
    props,
    () => ({ kind: kind() }),
    async (f) => {
      setExtra([]);
      const rows = await staff.emailLog({
        kind: f.kind || undefined,
        limit: 50,
      });
      setMore(rows.length >= 50);
      return rows;
    },
  );
  const rows = () => [...(log.latest ?? []), ...extra()];
  async function loadMore() {
    const last = rows()[rows().length - 1];
    if (!last) return;
    const next = await staff.emailLog({
      kind: kind() || undefined,
      before: last.at,
      limit: 50,
    });
    setMore(next.length >= 50);
    setExtra([...extra(), ...next]);
  }
  return (
    <>
      <Filters>
        <FloatingSelect
          aria-label={t`Kind`}
          data-testid="admin-email-kind"
          value={kind()}
          onChange={(e) => setKind(e.currentTarget.value as EmailKind | "")}
        >
          <MenuItem value="">{t`Every kind`}</MenuItem>
          <For each={KINDS}>
            {(k) => <MenuItem value={k}>{K.name(k)}</MenuItem>}
          </For>
        </FloatingSelect>
        <Muted>
          <Trans>
            Kept for 90 days. Addresses are partly hidden; what the email said
            and its links are never kept.
          </Trans>
        </Muted>
      </Filters>
      <Loaded data={log}>
        {() => (
          <Show
            when={rows().length}
            fallback={
              <Muted>
                <Trans>No emails sent yet.</Trans>
              </Muted>
            }
          >
            <TableBox>
              <Table data-testid="admin-email-log">
                <thead>
                  <tr>
                    <th>{t`Kind`}</th>
                    <th>{t`To`}</th>
                    <th>{t`Subject`}</th>
                    <th>{t`Result`}</th>
                    <th>{t`When`}</th>
                  </tr>
                </thead>
                <tbody>
                  <For each={rows()}>
                    {(row) => (
                      <tr
                        onClick={() =>
                          row.user_id && props.go?.(`users/${row.user_id}`)
                        }
                      >
                        <td>{K.name(row.kind)}</td>
                        <td>
                          <div class="main">
                            <bdi dir="ltr">{row.address_masked}</bdi>
                          </div>
                          <Show when={row.user_name ?? row.user_id}>
                            <div class="sub">
                              <bdi>{row.user_name ?? row.user_id}</bdi>
                            </div>
                          </Show>
                        </td>
                        <td>
                          <bdi>{row.subject}</bdi>
                        </td>
                        <td>
                          <Show
                            when={row.ok}
                            fallback={
                              <Status tone="bad">
                                {t`Failed`}
                                <Show when={row.error}>: {row.error}</Show>
                              </Status>
                            }
                          >
                            <Status tone="good">{t`Sent`}</Status>
                          </Show>
                        </td>
                        <td class="sub" title={when(row.at)}>
                          <Ago ms={row.at} />
                        </td>
                      </tr>
                    )}
                  </For>
                </tbody>
              </Table>
            </TableBox>
            <Show when={more()}>
              <Buttons>
                <ActionButton onClick={() => void loadMore()}>
                  <Trans>Load more</Trans>
                </ActionButton>
              </Buttons>
            </Show>
          </Show>
        )}
      </Loaded>
    </>
  );
}

const Wrap = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "16px" },
});

const Cards = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
    gap: "12px",
    "& > div": {
      display: "flex",
      flexDirection: "column",
      gap: "4px",
      padding: "14px 16px",
      borderRadius: "14px",
      border: "1px solid var(--z-border-subtle)",
      background: "var(--z-card-bg)",
      minWidth: 0,
      "& small": { color: "var(--z-fg-muted)", fontSize: "12px" },
      "& strong": { fontSize: "20px", fontWeight: 700 },
      "& span": {
        fontSize: "12px",
        color: "var(--z-fg-muted)",
        overflowWrap: "anywhere",
      },
    },
    "& > div[data-tone=good]": {
      borderColor:
        "color-mix(in srgb, var(--z-status-success) 50%, transparent)",
    },
    "& > div[data-tone=bad]": {
      borderColor: "color-mix(in srgb, var(--z-danger) 55%, transparent)",
    },
    "& > div[data-tone=warn]": {
      borderColor:
        "color-mix(in srgb, var(--z-status-warning) 55%, transparent)",
    },
  },
});

const Gallery = styled("div", {
  base: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
    gap: "14px",
    "& > button": {
      display: "flex",
      flexDirection: "column",
      padding: 0,
      borderRadius: "14px",
      border: "1px solid var(--z-border-subtle)",
      background: "var(--z-card-bg)",
      color: "var(--z-fg-primary)",
      overflow: "hidden",
      cursor: "pointer",
      textAlign: "start",
      _hover: { borderColor: "var(--z-focus)" },
      "& .meta": {
        display: "flex",
        flexDirection: "column",
        gap: "4px",
        padding: "12px 14px",
        borderTop: "1px solid var(--z-border-subtle)",
        "& span": { fontSize: "12px", color: "var(--z-fg-muted)" },
      },
    },
  },
});

const Frame = styled("div", {
  base: {
    background: "#ffffff",
    "& iframe": {
      display: "block",
      width: "100%",
      height: "min(70vh, 760px)",
      border: "none",
      background: "#ffffff",
    },
    "&[data-small]": {
      height: "190px",
      overflow: "hidden",
      pointerEvents: "none",
      "& iframe": {
        width: "200%",
        height: "380px",
        transform: "scale(0.5)",
        transformOrigin: "top left",
        _rtl: { transformOrigin: "top right" },
      },
    },
  },
});

const Mail = styled("section", {
  base: {
    borderRadius: "14px",
    border: "1px solid var(--z-border-subtle)",
    overflow: "hidden",
    background: "var(--z-card-bg)",
    "& > header": {
      display: "flex",
      flexDirection: "column",
      gap: "4px",
      padding: "12px 16px",
      borderBottom: "1px solid var(--z-border-subtle)",
      fontSize: "14px",
      "& small": { color: "var(--z-fg-muted)", marginInlineEnd: "6px" },
    },
    "& pre": {
      margin: 0,
      padding: "16px",
      whiteSpace: "pre-wrap",
      unicodeBidi: "plaintext",
      // a value in another script stays on the page's side
      textAlign: "left",
      "&:dir(rtl)": { textAlign: "right" },
      overflowWrap: "anywhere",
      font: "14px/1.6 var(--z-font-mono, monospace)",
      color: "var(--z-fg-primary)",
    },
  },
});
