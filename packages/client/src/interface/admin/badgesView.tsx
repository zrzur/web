import { For, Match, Show, Switch, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import {
  type SectionProps,
  ActionButton,
  Buttons,
  Loaded,
  Muted,
  Rows,
  Stack,
  Status,
  Tabs,
  can,
  fileUrl,
  num,
  useActions,
  useLoad,
  useStaff,
  when,
} from "./kit";
import { BotProfile } from "./botsView";
import {
  Ago,
  Avatar,
  Box,
  Columns,
  CopyId,
  Facts,
  OutLink,
  Page,
} from "./page";
import { toneOf, useLabels } from "./labels";
import { Card, Field } from "./parts";
import type {
  ApplicationDetail,
  BadgeRequest,
  CommunityCheck,
} from "./staffApi";
import { FloatingSelect } from "@revolt/ui/components/design/FloatingSelect";
import { MenuItem } from "@revolt/ui/components/design/Menu";

type Tab = "applications" | "requests" | "community" | "catalogue";

/** Badges and programs: applications, two-person requests, held checks */
const [badgeTab, setBadgeTab] = createSignal<Tab>("applications");

export function BadgesSection(props: SectionProps) {
  const { t } = useLingui();
  const tab = badgeTab;
  const setTab = setBadgeTab;
  // one application opens as its own page: /admin/badges/applications/<id>
  const opened = () =>
    props.path?.[0] === "applications" ? props.path?.[1] : undefined;
  return (
    <Stack data-testid="admin-badges">
      <Show when={opened()}>
        <Applications {...props} />
      </Show>
      <Show when={!opened()}>
      <Tabs
        value={tab()}
        onChange={(value) => setTab(() => value)}
        tabs={[
          { id: "applications", label: t`Applications` },
          { id: "requests", label: t`Waiting for a second person` },
          { id: "community", label: t`Held community badges` },
          { id: "catalogue", label: t`All badges` },
        ]}
      />
      <Switch>
        <Match when={tab() === "applications"}>
          <Applications {...props} />
        </Match>
        <Match when={tab() === "requests"}>
          <Requests {...props} />
        </Match>
        <Match when={tab() === "community"}>
          <Community {...props} />
        </Match>
        <Match when={tab() === "catalogue"}>
          <Catalogue {...props} />
        </Match>
      </Switch>
      </Show>
    </Stack>
  );
}

function Applications(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const actions = useActions(props);
  const [status, setStatus] = createSignal("");
  const [list, reload] = useLoad(
    props,
    () => ({ status: status() }),
    (s) => staff.applications(s.status || undefined),
  );
  const openId = () =>
    props.path?.[0] === "applications" ? props.path?.[1] : undefined;
  const setOpenId = (id: string | undefined) =>
    props.go?.(id ? `badges/applications/${id}` : "badges");
  const [app, reloadApp] = useLoad(props, openId, (id) =>
    staff.application(id),
  );
  const refresh = () => {
    reload();
    reloadApp();
  };
  const checkName = useCheckNames();
  const [reasons, setReasons] = createSignal<string[]>([]);
  const [note, setNote] = createSignal("");

  function take(a: ApplicationDetail) {
    actions.ask({
      title: t`Take the application`,
      summary: `${L.program(a.program)}: ${a.target_name ?? a.target_id}`,
      run: () => staff.takeApplication(a.id),
      done: refresh,
    });
  }

  function decide(
    a: ApplicationDetail,
    decision: "approve" | "refuse" | "more_info",
  ) {
    setReasons(decision === "approve" ? ["criteria_met"] : []);
    setNote("");
    const words = {
      approve: t`Approve`,
      refuse: t`Refuse`,
      more_info: t`Ask for more information`,
    };
    actions.ask({
      title: words[decision],
      summary: `${words[decision]}: ${L.program(a.program)} · ${a.target_name ?? a.target_id}`,
      fields: () => (
        <>
          <Field>
            <span>
              <Trans>Reasons (1 to 5)</Trans>
            </span>
            <ReasonList data-testid="admin-application-reasons">
              <For each={a.reason_codes}>
                {(code) => (
                  <label>
                    <input
                      type="checkbox"
                      value={code}
                      checked={reasons().includes(code)}
                      onChange={(e) =>
                        setReasons(
                          e.currentTarget.checked
                            ? [...reasons(), code]
                            : reasons().filter((r) => r !== code),
                        )
                      }
                    />
                    {code.replaceAll("_", " ")}
                  </label>
                )}
              </For>
            </ReasonList>
          </Field>
          <Field>
            <span>
              <Trans>Note for the applicant</Trans>
            </span>
            <textarea
              rows={3}
              maxLength={1000}
              value={note()}
              onInput={(e) => setNote(e.currentTarget.value)}
            />
          </Field>
        </>
      ),
      fieldsReady: () =>
        reasons().length >= 1 &&
        reasons().length <= 5 &&
        (!reasons().includes("other") || !!note().trim()),
      run: () =>
        staff.decideApplication(a.id, decision, reasons(), note().trim()),
      done: refresh,
    });
  }

  return (
    <Stack>
      <Show when={!openId()}>
      <div style={{ "max-width": "240px" }}>
        <FloatingSelect
          value={status()}
          onChange={(e) => setStatus(e.currentTarget.value)}
        >
          <MenuItem value="">{t`Waiting for the team`}</MenuItem>
          <MenuItem value="InReview">{L.review("InReview")}</MenuItem>
          <MenuItem value="MoreInfo">{L.review("MoreInfo")}</MenuItem>
          <MenuItem value="Approved">{L.review("Approved")}</MenuItem>
          <MenuItem value="Refused">{L.review("Refused")}</MenuItem>
        </FloatingSelect>
      </div>
      </Show>
      <actions.Done />
      <Show when={!openId()}>
        <Loaded data={list}>
          {(rows) => (
            <Show
              when={rows.length}
              fallback={
                <Muted>
                  <Trans>No applications here.</Trans>
                </Muted>
              }
            >
              <Rows>
                <For each={rows}>
                  {(row) => (
                    <li data-active={openId() === row.id ? "" : undefined}>
                      <button
                        type="button"
                        data-testid="admin-application-row"
                        onClick={() => setOpenId(row.id)}
                      >
                        <span class="grow">
                          <strong>{L.program(row.program)}</strong> ·{" "}
                          {row.target_name ?? row.target_id}
                          <br />
                          <small>
                            {row.applicant_name ?? row.applicant_id} ·{" "}
                            {when(row.submitted_at ?? row.created_at)}
                          </small>
                        </span>
                        <Show when={row.conflict}>
                          <Status tone="warn">
                            <Trans>Not yours to review</Trans>
                          </Status>
                        </Show>
                        <Status tone={toneOf(row.status)}>
                          {L.review(row.status)}
                        </Status>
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
          <Loaded data={app}>
            {(a) => (
              <Page
                back={{ label: t`Badges and programs`, onClick: () => setOpenId(undefined) }}
                title={
                  <>
                    {L.program(a.program)} · <bdi>{a.target_name ?? a.target_id}</bdi>
                  </>
                }
                subtitle={
                  <>
                    <Status tone={toneOf(a.status)}>{L.review(a.status)}</Status>
                    <Show when={a.submitted_at ?? a.created_at}>
                      {(at) => (
                        <span>
                          <Trans>Sent</Trans> <Ago ms={at()} />
                        </span>
                      )}
                    </Show>
                    <CopyId id={a.id} />
                  </>
                }
              >
                <Columns>
                  <div>
                    <Box title={t`What they wrote`} testid="admin-application">
                      <Show
                        when={a.statement}
                        fallback={
                          <Muted>
                            <Trans>Nothing written.</Trans>
                          </Muted>
                        }
                      >
                        <Statement dir="auto">{a.statement}</Statement>
                      </Show>
                    </Box>
                    <Box title={t`Links they gave`}>
                      <Show
                        when={a.links.length}
                        fallback={
                          <Muted>
                            <Trans>No links.</Trans>
                          </Muted>
                        }
                      >
                        <LinkList>
                          <For each={a.links}>
                            {(link) => (
                              <li>
                                <OutLink href={link} />
                              </li>
                            )}
                          </For>
                        </LinkList>
                      </Show>
                    </Box>
                    <Subject {...props} application={a} />
                    <Box
                      title={t`Checks now`}
                      aside={
                        <small>
                          {t`${num(a.live_checks.filter((c) => c.met).length)} of ${num(a.live_checks.length)} met`}
                        </small>
                      }
                    >
                      <Rows>
                        <For each={a.live_checks}>
                          {(check) => (
                            <li>
                              <div>
                                <span class="grow">
                                  {checkName(check.code)}
                                  <Show when={check.needed !== undefined && check.needed !== null}>
                                    {" "}
                                    <small>
                                      {num(check.value ?? 0)} / {num(check.needed!)}
                                    </small>
                                  </Show>
                                </span>
                                <Status
                                  tone={
                                    check.met === true
                                      ? "good"
                                      : check.met === false
                                        ? "bad"
                                        : "warn"
                                  }
                                >
                                  {check.met === true
                                    ? t`Met`
                                    : check.met === false
                                      ? t`Not met`
                                      : t`You check it`}
                                </Status>
                              </div>
                            </li>
                          )}
                        </For>
                      </Rows>
                    </Box>
                    <Show when={a.reviews.length}>
                      <Box title={t`Steps so far`}>
                        <Rows>
                          <For each={a.reviews}>
                            {(r) => (
                              <li>
                                <div>
                                  <span class="grow">
                                    <strong>{r.action.replaceAll("_", " ")}</strong> ·{" "}
                                    <bdi>{r.reviewer_id}</bdi>
                                    <br />
                                    <small>
                                      {when(r.created_at)}
                                      <Show when={r.reasons.length}>
                                        {" "}
                                        · {r.reasons.join(", ")}
                                      </Show>
                                    </small>
                                    <Show when={r.note}>
                                      <br />
                                      <small dir="auto">{r.note}</small>
                                    </Show>
                                  </span>
                                </div>
                              </li>
                            )}
                          </For>
                        </Rows>
                      </Box>
                    </Show>
                    <Show
                      when={!a.conflict && can(props, "platform.badges.manage")}
                    >
                      <Box title={t`Your decision`} tone="warn">
                        <Buttons>
                          <Show when={a.status === "Submitted"}>
                            <ActionButton onClick={() => take(a)}>
                              <Trans>Take it</Trans>
                            </ActionButton>
                          </Show>
                          <Show
                            when={a.status === "Submitted" || a.status === "InReview"}
                          >
                            <ActionButton
                              primary
                              testid="admin-application-approve"
                              onClick={() => decide(a, "approve")}
                            >
                              {a.first_approval_by
                                ? t`Give the second approval`
                                : t`Approve`}
                            </ActionButton>
                            <ActionButton onClick={() => decide(a, "more_info")}>
                              <Trans>Ask for more</Trans>
                            </ActionButton>
                            <ActionButton danger onClick={() => decide(a, "refuse")}>
                              <Trans>Refuse</Trans>
                            </ActionButton>
                          </Show>
                        </Buttons>
                        <Show when={a.first_approval_by}>
                          <Muted>
                            <Trans>
                              A second person from the team gives the second
                              approval.
                            </Trans>
                          </Muted>
                        </Show>
                      </Box>
                    </Show>
                    <Show when={a.conflict}>
                      <Muted>
                        <Trans>
                          You are connected to this application, so another
                          person from the team decides it.
                        </Trans>
                      </Muted>
                    </Show>
                  </div>
                  <div>
                    <Box title={t`The application`}>
                      <Facts
                        rows={[
                          [t`Program`, L.program(a.program)],
                          [
                            t`Applicant`,
                            <LinkButton
                              type="button"
                              onClick={() => props.go?.(`users/${a.applicant_id}`)}
                            >
                              <bdi>{a.applicant_name ?? a.applicant_id}</bdi>
                            </LinkButton>,
                          ],
                          [t`Started`, when(a.created_at)],
                          [t`Sent`, a.submitted_at ? when(a.submitted_at) : null],
                          [t`Taken by`, a.reviewer_id],
                          [t`First approval`, a.first_approval_by],
                          [t`Exception`, a.exception ? t`Yes` : t`No`],
                        ]}
                      />
                    </Box>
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

function Requests(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const actions = useActions(props);
  const [list, reload] = useLoad(
    props,
    () => true,
    () => staff.badgeRequests(),
  );

  function decide(q: BadgeRequest, approve: boolean) {
    actions.ask({
      title: approve ? t`Approve as the second person` : t`Refuse the request`,
      summary: `${q.grant ? t`Give` : t`Take`} ${q.badge} · ${q.user_id}`,
      run: () =>
        approve
          ? staff.approveBadgeRequest(q.id)
          : staff.refuseBadgeRequest(q.id),
      done: reload,
    });
  }

  return (
    <Stack>
      <Muted>
        <Trans>
          Some badges need two people: one asks, another approves. You can't
          approve your own request.
        </Trans>
      </Muted>
      <actions.Done />
      <Loaded data={list}>
        {(rows) => (
          <Show
            when={rows.length}
            fallback={
              <Muted>
                <Trans>No requests.</Trans>
              </Muted>
            }
          >
            <Rows>
              <For each={rows}>
                {(q) => (
                  <li>
                    <div>
                      <span class="grow">
                        <strong>
                          {q.grant ? t`Give` : t`Take`} {q.badge}
                        </strong>{" "}
                        · {q.user_id}
                        <br />
                        <small>
                          {q.reason} · {t`asked by ${q.requested_by}`} ·{" "}
                          {when(q.created_at)}
                        </small>
                      </span>
                      <Status tone={toneOf(q.status)}>
                        {L.review(q.status)}
                      </Status>
                      <Show when={q.status === "Pending"}>
                        <Buttons>
                          <Show when={can(props, "platform.badges.manage")}>
                            <ActionButton
                              testid="admin-badge-request-approve"
                              onClick={() => decide(q, true)}
                            >
                              <Trans>Approve</Trans>
                            </ActionButton>
                          </Show>
                          <ActionButton danger onClick={() => decide(q, false)}>
                            <Trans>Refuse</Trans>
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
      <actions.Dialog />
    </Stack>
  );
}

function Community(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const actions = useActions(props);
  const [list, reload] = useLoad(
    props,
    () => true,
    () => staff.communityChecks("Held"),
  );

  function decide(c: CommunityCheck, release: boolean) {
    actions.ask({
      title: release ? t`Release the badge` : t`Refuse the badge`,
      summary: c.server_name ?? c.server_id,
      reason: true,
      run: (reason) => staff.decideCommunity(c.server_id, release, reason),
      done: reload,
    });
  }

  return (
    <Stack>
      <Muted>
        <Trans>
          Community badges are held when a server grew too fast (many joins or
          new accounts at once). Look at the server, then release or refuse.
        </Trans>
      </Muted>
      <actions.Done />
      <Loaded data={list}>
        {(rows) => (
          <Show
            when={rows.length}
            fallback={
              <Muted>
                <Trans>Nothing is held.</Trans>
              </Muted>
            }
          >
            <Rows>
              <For each={rows}>
                {(c) => (
                  <li>
                    <div>
                      <span class="grow">
                        <strong>{c.server_name ?? c.server_id}</strong>
                        <br />
                        <small>
                          {t`${c.members} members, ${c.counted} counted, ${c.join_burst} joined in a burst, ${c.signup_burst} new accounts`}
                        </small>
                      </span>
                      <Status tone={toneOf(c.status)}>
                        {L.review(c.status)}
                      </Status>
                      <Show when={can(props, "platform.badges.manage")}>
                        <Buttons>
                          <ActionButton onClick={() => decide(c, true)}>
                            <Trans>Release</Trans>
                          </ActionButton>
                          <ActionButton danger onClick={() => decide(c, false)}>
                            <Trans>Refuse</Trans>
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
      <actions.Dialog />
    </Stack>
  );
}

function Catalogue(props: SectionProps) {
  const staff = useStaff(props);
  const [list] = useLoad(
    props,
    () => true,
    () => staff.catalogue(),
  );
  return (
    <Loaded data={list}>
      {(rows) => (
        <Rows>
          <For each={rows}>
            {(b) => (
              <li>
                <div>
                  <span class="grow">
                    <strong>{b.id}</strong>
                    <br />
                    <small>
                      {b.category} · {b.rule}
                    </small>
                  </span>
                  <Show when={b.retired}>
                    <Status>
                      <Trans>Retired</Trans>
                    </Status>
                  </Show>
                </div>
              </li>
            )}
          </For>
        </Rows>
      )}
    </Loaded>
  );
}

/** A check's code in words */
function useCheckNames() {
  const { t } = useLingui();
  const names: Record<string, string> = {
    members: t`Members`,
    weekly_active: t`Active members each week`,
    activity_weeks: t`Weeks of steady activity`,
    retention: t`Members who stay (percent)`,
    age: t`Age in days`,
    no_burst: t`No sudden rush of new members`,
    adult: t`Adult content only in 18+ channels`,
    owner: t`The applicant owns it`,
    ownership: t`The applicant proved the account is theirs`,
    email: t`Confirmed email`,
    target: t`It still exists`,
    bot_active: t`The bot is not suspended`,
    bot_age: t`Age of the bot in days`,
    legit_servers: t`Real servers that use it`,
    followers: t`Followers`,
    active_days: t`Active days`,
    works: t`Published works`,
    quality: t`Quality of the work`,
  };
  return (code: string) => names[code] ?? code.replaceAll("_", " ");
}

/** What the application is for: the server, bot or creator, in full */
function Subject(props: SectionProps & { application: ApplicationDetail }) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const kind = () =>
    props.application.program === "verified_bot"
      ? "bot"
      : props.application.program === "content_creator"
        ? "user"
        : "server";
  const target = () => props.application.target_id;
  const [server] = useLoad(
    props,
    () => (kind() === "server" ? target() : undefined),
    (id) => staff.server(id),
  );
  const [bot] = useLoad(
    props,
    () => (kind() === "bot" ? target() : undefined),
    (id) => staff.bot(id),
  );
  const [user] = useLoad(
    props,
    () => (kind() === "user" ? target() : undefined),
    (id) => staff.user(id),
  );

  return (
    <Switch>
      <Match when={kind() === "server"}>
        <Loaded data={server}>
          {(s) => (
            <Box
              title={t`The server`}
              testid="admin-application-subject"
              aside={
                <ActionButton onClick={() => props.go?.(`servers/${s.id}`)}>
                  <Trans>Open the server</Trans>
                </ActionButton>
              }
            >
              <Card2>
                <div
                  class="banner"
                  style={
                    fileUrl(props, "banners", s.banner)
                      ? { "background-image": `url("${fileUrl(props, "banners", s.banner)}")` }
                      : undefined
                  }
                />
                <div class="who">
                  <Avatar size={64} square name={s.name} src={fileUrl(props, "icons", s.icon)} />
                  <strong>
                    <bdi>{s.name}</bdi>
                  </strong>
                </div>
                <Show when={s.description}>
                  <p dir="auto">{s.description}</p>
                </Show>
              </Card2>
              <Facts
                rows={[
                  [t`Owner`, s.owner_username],
                  [t`Members`, num(s.members)],
                  [t`Channels`, num(s.channels)],
                  [t`Made`, s.created_at ? <Ago ms={s.created_at} /> : null],
                  [t`Marked 18+`, s.nsfw ? t`Yes` : t`No`],
                  [t`Reports about it`, num(s.reports_about)],
                ]}
              />
            </Box>
          )}
        </Loaded>
      </Match>
      <Match when={kind() === "bot"}>
        <Loaded data={bot}>
          {(b) => (
            <>
              <BotProfile bot={b} files={props.files} />
              <Buttons>
                <ActionButton onClick={() => props.go?.(`bots/${b.id}`)}>
                  <Trans>Open the bot</Trans>
                </ActionButton>
              </Buttons>
            </>
          )}
        </Loaded>
      </Match>
      <Match when={kind() === "user"}>
        <Loaded data={user}>
          {(u) => (
            <Box
              title={t`The creator`}
              testid="admin-application-subject"
              aside={
                <ActionButton onClick={() => props.go?.(`users/${u.id}`)}>
                  <Trans>Open the account</Trans>
                </ActionButton>
              }
            >
              <Card2>
                <div class="banner" />
                <div class="who">
                  <Avatar size={64} name={u.display_name ?? u.username} />
                  <strong>
                    <bdi>{u.display_name ?? u.username}</bdi>
                  </strong>
                </div>
              </Card2>
              <Facts
                rows={[
                  [t`Username`, <bdi>@{u.username}#{u.discriminator}</bdi>],
                  [t`Joined`, u.created_at ? <Ago ms={u.created_at} /> : null],
                  [t`Servers`, num(u.servers)],
                  [t`Reports about them`, num(u.reports_about)],
                ]}
              />
            </Box>
          )}
        </Loaded>
      </Match>
    </Switch>
  );
}

const Statement = styled("p", {
  base: {
    margin: 0,
    padding: "12px 14px",
    borderRadius: "10px",
    background: "var(--z-bg-raised)",
    whiteSpace: "pre-wrap",
    unicodeBidi: "plaintext",
    // a value in another script stays on the page's side
    textAlign: "left",
    "&:dir(rtl)": { textAlign: "right" },
    overflowWrap: "anywhere",
    lineHeight: 1.55,
  },
});

const LinkList = styled("ul", {
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: "6px",
  },
});

const LinkButton = styled("button", {
  base: {
    background: "none",
    border: "none",
    padding: 0,
    color: "#93C5FD",
    cursor: "pointer",
    font: "inherit",
    textAlign: "start",
    _hover: { textDecoration: "underline" },
  },
});

/** A server or creator as people see it: banner, picture, name, text */
const Card2 = styled("div", {
  base: {
    borderRadius: "12px",
    overflow: "hidden",
    background: "var(--z-bg-raised)",
    marginBottom: "12px",
    "& .banner": {
      height: "110px",
      background: "linear-gradient(135deg, #4C1D95, #1E3A8A)",
      backgroundSize: "cover",
      backgroundPosition: "center",
    },
    "& .who": {
      display: "flex",
      alignItems: "flex-end",
      gap: "12px",
      padding: "0 14px",
      marginTop: "-28px",
      "& strong": { fontSize: "16px", paddingBottom: "4px" },
    },
    "& p": {
      margin: 0,
      padding: "10px 14px 14px",
      whiteSpace: "pre-wrap",
      unicodeBidi: "plaintext",
      // a value in another script stays on the page's side
      textAlign: "left",
      "&:dir(rtl)": { textAlign: "right" },
      color: "var(--z-fg-secondary)",
    },
  },
});

const ReasonList = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    maxHeight: "220px",
    overflowY: "auto",
    "& label": {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      fontSize: "14px",
      cursor: "pointer",
    },
  },
});
