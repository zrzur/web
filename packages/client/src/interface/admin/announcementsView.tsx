import { For, Match, Show, Switch, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { Icon } from "@revolt/ui/icons/Icon";

import { FloatingSelect } from "@revolt/ui/components/design/FloatingSelect";
import { MenuItem } from "@revolt/ui/components/design/Menu";
import {
  type SectionProps,
  ActionButton,
  Loaded,
  Muted,
  Status,
  Tabs,
  can,
  useActions,
  useLoad,
  useStaff,
  when,
} from "./kit";
import { Policies } from "./manageViews";
import {
  Ago,
  Box,
  Columns,
  CopyId,
  Facts,
  Page,
  Table,
  TableBox,
} from "./page";
import { Field } from "./parts";
import type { Langs, Notice } from "./staffApi";

const LANGS = ["ar", "en", "de"] as const;
type Lang = (typeof LANGS)[number];
const LANG_NAME: Record<Lang, string> = {
  ar: "العربية",
  en: "English",
  de: "Deutsch",
};
const TITLE_MAX = 100;
const BODY_MAX = 1000;
const empty = (): Langs => ({ ar: "", en: "", de: "" });

const [tab, setTab] = createSignal<"notices" | "policies">("notices");

/**
 * Announcements: notices shown in the app (to everyone or one person),
 * and changes to the legal pages. A notice is written in all three
 * languages beside a live preview of how it shows in the app and in an
 * email, and opens as its own page once sent.
 */
export function AnnouncementsSection(props: SectionProps) {
  const { t } = useLingui();
  // the server shows policy changes to settings.read only, and takes new
  // ones from settings.manage: without either the tab is not offered
  const policies = () =>
    can(props, "platform.settings.read", "platform.settings.manage");
  const shown = () =>
    tab() === "policies" && policies() ? "policies" : "notices";
  return (
    <Switch
      fallback={
        <Wrap data-testid="admin-announcements">
          <Head>
            <Show when={policies()}>
              <Tabs
                value={shown()}
                onChange={(value) => setTab(() => value)}
                tabs={[
                  { id: "notices", label: t`Notices` },
                  { id: "policies", label: t`Policy changes` },
                ]}
              />
            </Show>
            <Show
              when={
                shown() === "notices" &&
                can(
                  props,
                  "platform.support.manage",
                  "platform.settings.manage",
                )
              }
            >
              <ActionButton
                primary
                testid="admin-notice-new"
                onClick={() => props.go?.("announcements/new")}
              >
                <Icon name="megaphone" size={16} />
                <Trans>New announcement</Trans>
              </ActionButton>
            </Show>
          </Head>
          <Show when={shown() === "notices"} fallback={<Policies {...props} />}>
            <NoticeList {...props} />
          </Show>
        </Wrap>
      }
    >
      <Match when={props.path?.[0] === "new"}>
        <Composer {...props} />
      </Match>
      <Match when={props.path?.[0]}>
        {(noticeId) => <NoticePage {...props} noticeId={noticeId()} />}
      </Match>
    </Switch>
  );
}

function useToneName() {
  const { t } = useLingui();
  return (tone: Notice["tone"]) =>
    tone === "warning"
      ? t`Warning`
      : tone === "important"
        ? t`Important`
        : t`Information`;
}

function noticeState(n: Notice): "withdrawn" | "live" | "ended" {
  return n.withdrawn_at ? "withdrawn" : n.live ? "live" : "ended";
}

function NoticeList(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const toneName = useToneName();
  const [list] = useLoad(
    props,
    () => true,
    () => staff.notices(),
  );
  const stateName = (n: Notice) =>
    ({ withdrawn: t`Withdrawn`, live: t`Shown now`, ended: t`Ended` })[
      noticeState(n)
    ];
  return (
    <Loaded data={list}>
      {(rows) => (
        <Show
          when={rows.length}
          fallback={
            <Muted>
              <Trans>No notices yet.</Trans>
            </Muted>
          }
        >
          <TableBox>
            <Table data-testid="admin-notice-list">
              <thead>
                <tr>
                  <th>{t`Title`}</th>
                  <th>{t`To`}</th>
                  <th>{t`Kind`}</th>
                  <th>{t`Status`}</th>
                  <th>{t`Sent`}</th>
                  <th>{t`Shown until`}</th>
                </tr>
              </thead>
              <tbody>
                <For each={rows}>
                  {(n) => (
                    <tr
                      data-testid="admin-notice-row"
                      onClick={() => props.go?.(`announcements/${n._id}`)}
                    >
                      <td>
                        <div class="main">
                          <bdi>{n.title.ar || n.title.en}</bdi>
                        </div>
                        <div class="sub">
                          <bdi>{n.title.en}</bdi>
                        </div>
                      </td>
                      <td>
                        <Show
                          when={n.user_id}
                          fallback={<Status tone="info">{t`Everyone`}</Status>}
                        >
                          <bdi>{n.user ?? n.user_id}</bdi>
                          <Show when={n.emailed}>
                            {" "}
                            <Icon name="envelope" size={13} />
                          </Show>
                        </Show>
                      </td>
                      <td>
                        <Status
                          tone={
                            n.tone === "important"
                              ? "bad"
                              : n.tone === "warning"
                                ? "warn"
                                : "info"
                          }
                        >
                          {toneName(n.tone)}
                        </Status>
                      </td>
                      <td>
                        <Status
                          tone={noticeState(n) === "live" ? "good" : "neutral"}
                        >
                          {stateName(n)}
                        </Status>
                      </td>
                      <td class="sub">
                        <Ago ms={n.created_at} />
                      </td>
                      <td class="sub">
                        {n.expires_at ? when(n.expires_at) : "—"}
                      </td>
                    </tr>
                  )}
                </For>
              </tbody>
            </Table>
          </TableBox>
        </Show>
      )}
    </Loaded>
  );
}

/** How a notice shows in the app: the banner people see until they close it */
function InApp(props: {
  title: string;
  body: string;
  link?: string;
  tone: Notice["tone"];
  lang: Lang;
}) {
  const { t } = useLingui();
  return (
    <AppNotice
      data-tone={props.tone}
      dir={props.lang === "ar" ? "rtl" : "ltr"}
      data-testid="admin-notice-preview-app"
    >
      <Icon
        name={props.tone === "info" ? "info" : "warning-circle"}
        size={20}
      />
      <div>
        <strong>{props.title || t`(no title yet)`}</strong>
        <p>{props.body || t`(no text yet)`}</p>
        <Show when={props.link}>
          <a
            href={props.link}
            target="_blank"
            rel="noopener noreferrer nofollow"
          >
            {props.lang === "ar"
              ? "اعرف المزيد"
              : props.lang === "de"
                ? "Mehr erfahren"
                : "Learn more"}
          </a>
        </Show>
      </div>
      <span class="close" aria-hidden="true">
        ×
      </span>
    </AppNotice>
  );
}

/** How the email looks (the notice email is plain text, in all three languages) */
function AsEmail(props: { title: Langs; body: Langs; link?: string }) {
  const { t } = useLingui();
  return (
    <MailBox data-testid="admin-notice-preview-email">
      <header>
        <div>
          <small>{t`From`}</small> Zrzur
        </div>
        <div>
          <small>{t`Subject`}</small> <strong>A message from Zrzur</strong>
        </div>
      </header>
      <For each={LANGS}>
        {(lang) => (
          <section dir={lang === "ar" ? "rtl" : "ltr"}>
            <strong>{props.title[lang] || "…"}</strong>
            <p>{props.body[lang] || "…"}</p>
            <Show when={props.link}>
              <p class="link">{props.link}</p>
            </Show>
          </section>
        )}
      </For>
    </MailBox>
  );
}

function Composer(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const actions = useActions(props);
  const everyoneAllowed = () => can(props, "platform.settings.manage");
  const oneAllowed = () => can(props, "platform.support.manage");

  const [toEveryone, setToEveryone] = createSignal(everyoneAllowed());
  const [user, setUser] = createSignal("");
  const [title, setTitle] = createSignal<Langs>(empty());
  const [body, setBody] = createSignal<Langs>(empty());
  const [link, setLink] = createSignal("");
  const [tone, setTone] = createSignal<Notice["tone"]>("info");
  const [days, setDays] = createSignal(7);
  const [email, setEmail] = createSignal(false);
  const [lang, setLang] = createSignal<Lang>("ar");

  // the person, looked up as the id is typed: their name shows before sending
  const [person] = useLoad(
    props,
    () =>
      !toEveryone() &&
      /^[0-9A-HJKMNP-TV-Z]{26}$/.test(user().trim()) &&
      user().trim(),
    (id) => staff.user(id as string).catch(() => null),
  );

  const langDone = (l: Lang) =>
    title()[l].trim().length >= 1 &&
    title()[l].trim().length <= TITLE_MAX &&
    body()[l].trim().length >= 1 &&
    body()[l].trim().length <= BODY_MAX;
  const linkOk = () => !link().trim() || /^https:\/\/\S+$/.test(link().trim());
  const ready = () =>
    LANGS.every(langDone) &&
    (toEveryone() || !!person.latest) &&
    linkOk() &&
    days() >= 1 &&
    days() <= 365;

  function send() {
    const audience = toEveryone()
      ? t`everyone, in the app`
      : `${person.latest?.username ?? user().trim()}${email() ? t`, in the app and by email` : t`, in the app`}`;
    actions.ask({
      title: toEveryone()
        ? t`Send a notice to everyone`
        : t`Send a notice to one person`,
      summary: t`"${title().ar || title().en}" to ${audience}, shown for ${days()} days`,
      run: () =>
        staff.sendNotice({
          user: toEveryone() ? undefined : user().trim(),
          title: title(),
          body: body(),
          link: link().trim() || undefined,
          tone: tone(),
          expires_in_days: days(),
          email: !toEveryone() && email(),
        }),
      done: () => props.go?.("announcements"),
    });
  }

  return (
    <Page
      testid="admin-notice-composer"
      back={{
        label: t`Announcements`,
        onClick: () => props.go?.("announcements"),
      }}
      title={<Trans>New announcement</Trans>}
      subtitle={
        <Trans>
          Written in all three languages; each person sees it in the language of
          their app.
        </Trans>
      }
      actions={
        <ActionButton
          primary
          testid="admin-notice-send"
          disabled={!ready() || actions.busy()}
          onClick={send}
        >
          <Trans>Send</Trans>
        </ActionButton>
      }
    >
      <Columns
        stickySide
        style={{ "grid-template-columns": "minmax(0, 1fr) minmax(0, 1fr)" }}
      >
        <div>
          <Box title={t`Who gets it`}>
            <Segments>
              <Show when={everyoneAllowed()}>
                <button
                  type="button"
                  aria-pressed={toEveryone()}
                  data-testid="admin-notice-everyone"
                  onClick={() => setToEveryone(true)}
                >
                  <Icon name="users-three" size={16} />
                  <Trans>Everyone</Trans>
                </button>
              </Show>
              <Show when={oneAllowed()}>
                <button
                  type="button"
                  aria-pressed={!toEveryone()}
                  data-testid="admin-notice-one"
                  onClick={() => setToEveryone(false)}
                >
                  <Icon name="user" size={16} />
                  <Trans>One person</Trans>
                </button>
              </Show>
            </Segments>
            <Show when={!toEveryone()}>
              <Field>
                <span>
                  <Trans>Their account id</Trans>
                </span>
                <input
                  data-testid="admin-notice-user"
                  dir="ltr"
                  maxLength={26}
                  value={user()}
                  onInput={(e) => setUser(e.currentTarget.value)}
                />
                <small>
                  <Show
                    when={person.latest}
                    fallback={
                      user().trim().length === 26 && !person.loading ? (
                        <span class="bad">{t`No account with this id.`}</span>
                      ) : (
                        t`26 letters and digits, from their page in the panel.`
                      )
                    }
                  >
                    {(p) => (
                      <span class="good">
                        <Trans>Goes to</Trans>{" "}
                        <bdi>
                          {p().display_name ?? p().username} ({p().username}#
                          {p().discriminator})
                        </bdi>
                      </span>
                    )}
                  </Show>
                </small>
              </Field>
              <label class="check">
                <input
                  type="checkbox"
                  checked={email()}
                  onChange={(e) => setEmail(e.currentTarget.checked)}
                />
                <span>
                  <Trans>Also send it by email</Trans>
                </span>
              </label>
            </Show>
            <Show when={toEveryone()}>
              <Muted>
                <Trans>
                  To everyone it is shown in the app only: no mass email, no
                  push.
                </Trans>
              </Muted>
            </Show>
          </Box>
          <Box title={t`The message`}>
            <LangTabs role="tablist">
              <For each={LANGS}>
                {(l) => (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={lang() === l}
                    data-testid={`admin-notice-lang-${l}`}
                    onClick={() => setLang(l)}
                  >
                    <span
                      class="dot"
                      data-done={langDone(l) ? "" : undefined}
                    />
                    {LANG_NAME[l]}
                  </button>
                )}
              </For>
            </LangTabs>
            <Field>
              <span>
                <Trans>Title</Trans> ({LANG_NAME[lang()]})
              </span>
              <input
                data-testid={`admin-notice-title-${lang()}`}
                dir={lang() === "ar" ? "rtl" : "ltr"}
                maxLength={TITLE_MAX}
                value={title()[lang()]}
                onInput={(e) =>
                  setTitle({ ...title(), [lang()]: e.currentTarget.value })
                }
              />
              <small>
                {title()[lang()].length} / {TITLE_MAX}
              </small>
            </Field>
            <Field>
              <span>
                <Trans>Text</Trans> ({LANG_NAME[lang()]})
              </span>
              <textarea
                data-testid={`admin-notice-body-${lang()}`}
                dir={lang() === "ar" ? "rtl" : "ltr"}
                rows={6}
                maxLength={BODY_MAX}
                value={body()[lang()]}
                onInput={(e) =>
                  setBody({ ...body(), [lang()]: e.currentTarget.value })
                }
              />
              <small>
                {body()[lang()].length} / {BODY_MAX}
              </small>
            </Field>
            <Show when={!LANGS.every(langDone)}>
              <Muted>
                <Trans>
                  Fill in the title and text in every language (the dot turns
                  green).
                </Trans>
              </Muted>
            </Show>
          </Box>
          <Box title={t`How it shows`}>
            <Field>
              <span>
                <Trans>Kind</Trans>
              </span>
              <FloatingSelect
                value={tone()}
                onChange={(e) =>
                  setTone(e.currentTarget.value as Notice["tone"])
                }
              >
                <MenuItem value="info">{t`Information`}</MenuItem>
                <MenuItem value="warning">{t`Warning`}</MenuItem>
                <MenuItem value="important">{t`Important`}</MenuItem>
              </FloatingSelect>
            </Field>
            <Field>
              <span>
                <Trans>Shown for (days, 1 to 365)</Trans>
              </span>
              <input
                type="number"
                min={1}
                max={365}
                value={days()}
                onInput={(e) => setDays(Number(e.currentTarget.value))}
              />
            </Field>
            <Field>
              <span>
                <Trans>Link (optional, https)</Trans>
              </span>
              <input
                dir="ltr"
                maxLength={300}
                value={link()}
                onInput={(e) => setLink(e.currentTarget.value)}
              />
              <Show when={!linkOk()}>
                <small class="bad">{t`A link must start with https://`}</small>
              </Show>
            </Field>
          </Box>
        </div>
        <div>
          <Box title={t`In the app`} aside={LANG_NAME[lang()]}>
            <InApp
              title={title()[lang()]}
              body={body()[lang()]}
              link={linkOk() ? link().trim() || undefined : undefined}
              tone={tone()}
              lang={lang()}
            />
          </Box>
          <Show when={!toEveryone() && email()}>
            <Box title={t`By email`}>
              <AsEmail
                title={title()}
                body={body()}
                link={link().trim() || undefined}
              />
            </Box>
          </Show>
        </div>
      </Columns>
      <actions.Dialog />
    </Page>
  );
}

function NoticePage(props: SectionProps & { noticeId: string }) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const toneName = useToneName();
  const actions = useActions(props);
  const [list, reload] = useLoad(
    props,
    () => true,
    () => staff.notices(),
  );
  const [lang, setLang] = createSignal<Lang>("ar");

  function withdraw(n: Notice) {
    actions.ask({
      title: t`Withdraw the notice`,
      summary: n.title.ar || n.title.en,
      reason: true,
      run: (reason) => staff.withdrawNotice(n._id, reason),
      done: reload,
    });
  }

  return (
    <Loaded data={list}>
      {(rows) => (
        <Show
          when={rows.find((n) => n._id === props.noticeId)}
          fallback={
            <Muted>
              <Trans>This notice is not there any more.</Trans>
            </Muted>
          }
        >
          {(n) => (
            <Page
              testid="admin-notice-page"
              back={{
                label: t`Announcements`,
                onClick: () => props.go?.("announcements"),
              }}
              title={<bdi>{n().title.ar || n().title.en}</bdi>}
              subtitle={
                <>
                  <CopyId id={n()._id} />
                  <Status
                    tone={noticeState(n()) === "live" ? "good" : "neutral"}
                  >
                    {
                      {
                        withdrawn: t`Withdrawn`,
                        live: t`Shown now`,
                        ended: t`Ended`,
                      }[noticeState(n())]
                    }
                  </Status>
                  <span>
                    <Trans>Sent</Trans> <Ago ms={n().created_at} />
                  </span>
                </>
              }
              actions={
                <Show
                  when={
                    n().live &&
                    can(
                      props,
                      n().user_id
                        ? "platform.support.manage"
                        : "platform.settings.manage",
                    )
                  }
                >
                  <ActionButton
                    danger
                    testid="admin-notice-withdraw"
                    onClick={() => withdraw(n())}
                  >
                    <Trans>Withdraw</Trans>
                  </ActionButton>
                </Show>
              }
            >
              <actions.Done />
              <Columns>
                <div>
                  <Box title={t`As people see it`}>
                    <LangTabs role="tablist">
                      <For each={LANGS}>
                        {(l) => (
                          <button
                            type="button"
                            role="tab"
                            aria-selected={lang() === l}
                            onClick={() => setLang(l)}
                          >
                            {LANG_NAME[l]}
                          </button>
                        )}
                      </For>
                    </LangTabs>
                    <InApp
                      title={n().title[lang()]}
                      body={n().body[lang()]}
                      link={n().link}
                      tone={n().tone}
                      lang={lang()}
                    />
                  </Box>
                  <Show when={n().emailed}>
                    <Box title={t`The email it sent`}>
                      <AsEmail
                        title={n().title}
                        body={n().body}
                        link={n().link}
                      />
                    </Box>
                  </Show>
                </div>
                <div>
                  <Box title={t`Details`}>
                    <Facts
                      rows={[
                        [
                          t`To`,
                          n().user_id ? (
                            <bdi>{n().user ?? n().user_id}</bdi>
                          ) : (
                            t`Everyone`
                          ),
                        ],
                        [t`Kind`, toneName(n().tone)],
                        [t`By email`, n().emailed ? t`Yes` : t`No`],
                        [t`Sent`, when(n().created_at)],
                        [
                          t`Shown until`,
                          n().expires_at ? when(n().expires_at) : null,
                        ],
                        [
                          t`Withdrawn`,
                          n().withdrawn_at ? when(n().withdrawn_at) : null,
                        ],
                        [t`Sent by`, <bdi>{n().created_by}</bdi>],
                        [t`Link`, n().link ? <bdi>{n().link}</bdi> : null],
                      ]}
                    />
                  </Box>
                </div>
              </Columns>
              <actions.Dialog />
            </Page>
          )}
        </Show>
      )}
    </Loaded>
  );
}

const Wrap = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "14px" },
});

const Head = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    flexWrap: "wrap",
    "& > :first-child": { flex: 1, minWidth: 0 },
  },
});

const Segments = styled("div", {
  base: {
    display: "flex",
    gap: "8px",
    "& button": {
      flex: 1,
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "8px",
      padding: "10px",
      borderRadius: "10px",
      border: "1px solid var(--z-border-subtle)",
      background: "transparent",
      color: "var(--z-fg-secondary)",
      fontWeight: 600,
      cursor: "pointer",
    },
    "& button[aria-pressed=true]": {
      borderColor: "var(--z-focus)",
      background: "var(--z-btn-surface-hover)",
      color: "var(--z-fg-primary)",
    },
    "& ~ label.check": {
      display: "flex",
      gap: "8px",
      alignItems: "center",
      cursor: "pointer",
    },
    "& ~ label .good, & ~ label .bad": {},
  },
});

const LangTabs = styled("div", {
  base: {
    display: "flex",
    gap: "4px",
    padding: "4px",
    borderRadius: "10px",
    background: "var(--z-bg-raised)",
    alignSelf: "flex-start",
    "& button": {
      display: "inline-flex",
      alignItems: "center",
      gap: "8px",
      padding: "6px 14px",
      borderRadius: "8px",
      border: "none",
      background: "transparent",
      color: "var(--z-fg-muted)",
      fontWeight: 600,
      cursor: "pointer",
    },
    "& button[aria-selected=true]": {
      background: "var(--z-card-bg)",
      color: "var(--z-fg-primary)",
    },
    "& .dot": {
      width: "8px",
      height: "8px",
      borderRadius: "50%",
      background: "var(--z-border-subtle)",
    },
    "& .dot[data-done]": { background: "var(--z-status-success)" },
  },
});

const AppNotice = styled("div", {
  base: {
    display: "flex",
    gap: "12px",
    alignItems: "flex-start",
    padding: "14px 16px",
    borderRadius: "12px",
    border: "1px solid",
    position: "relative",
    "--tone": "#3B82F6",
    borderColor: "color-mix(in srgb, var(--tone) 45%, transparent)",
    background: "color-mix(in srgb, var(--tone) 12%, var(--z-box-solid))",
    "--z-icon-color": "var(--tone)",
    "&[data-tone=warning]": { "--tone": "var(--z-status-warning)" },
    "&[data-tone=important]": { "--tone": "var(--z-danger)" },
    "& div": {
      flex: 1,
      display: "flex",
      flexDirection: "column",
      gap: "4px",
      minWidth: 0,
    },
    "& strong": { fontSize: "15px", overflowWrap: "anywhere" },
    "& p": {
      margin: 0,
      whiteSpace: "pre-wrap",
      unicodeBidi: "plaintext",
      // a value in another script stays on the page's side
      textAlign: "left",
      "&:dir(rtl)": { textAlign: "right" },
      overflowWrap: "anywhere",
      color: "var(--z-fg-secondary)",
      lineHeight: 1.5,
    },
    "& a": { color: "var(--tone)", fontWeight: 600, textDecoration: "none" },
    "& .close": { color: "var(--z-fg-muted)", fontSize: "18px", lineHeight: 1 },
  },
});

const MailBox = styled("div", {
  base: {
    borderRadius: "12px",
    overflow: "hidden",
    border: "1px solid var(--z-border-subtle)",
    background: "#ffffff",
    color: "#1f2937",
    "& header": {
      display: "flex",
      flexDirection: "column",
      gap: "2px",
      padding: "10px 14px",
      background: "#f3f4f6",
      fontSize: "13px",
      "& small": { color: "#6b7280", marginInlineEnd: "6px" },
    },
    "& section": {
      padding: "12px 16px",
      borderTop: "1px solid #e5e7eb",
      fontFamily: "ui-monospace, monospace",
      fontSize: "13px",
      "& p": {
        margin: "6px 0 0",
        whiteSpace: "pre-wrap",
        unicodeBidi: "plaintext",
        overflowWrap: "anywhere",
      },
      // a value in another script stays on the page's side
      textAlign: "left",
      "&:dir(rtl)": { textAlign: "right" },
      "& .link": { color: "#2563eb" },
    },
  },
});
