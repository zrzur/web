import { For, Match, Show, Switch, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import {
  type SectionProps,
  ActionButton,
  Buttons,
  Facts,
  Loaded,
  Muted,
  PickOne,
  Rows,
  Split,
  Stack,
  Status,
  Tabs,
  can,
  useActions,
  useLoad,
  useStaff,
  when,
} from "./kit";
import { toneOf, useLabels } from "./labels";
import { Card, Field } from "./parts";
import type {
  ApplicationDetail,
  BadgeRequest,
  CommunityCheck,
} from "./staffApi";

type Tab = "applications" | "requests" | "community" | "catalogue";

/** Badges and programs: applications, two-person requests, held checks */
export function BadgesSection(props: SectionProps) {
  const { t } = useLingui();
  const [tab, setTab] = createSignal<Tab>("applications");
  return (
    <Stack data-testid="admin-badges">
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
  const [openId, setOpenId] = createSignal<string>();
  const [app, reloadApp] = useLoad(props, openId, (id) =>
    staff.application(id),
  );
  const refresh = () => {
    reload();
    reloadApp();
  };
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
            <select
              multiple
              size={Math.min(a.reason_codes.length, 8)}
              data-testid="admin-application-reasons"
              onChange={(e) =>
                setReasons(
                  Array.from(e.currentTarget.selectedOptions).map(
                    (o) => o.value,
                  ),
                )
              }
            >
              <For each={a.reason_codes}>
                {(code) => (
                  <option value={code} selected={reasons().includes(code)}>
                    {code.replaceAll("_", " ")}
                  </option>
                )}
              </For>
            </select>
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
      <select
        value={status()}
        onChange={(e) => setStatus(e.currentTarget.value)}
        style={{ "max-width": "240px" }}
      >
        <option value="">{t`Waiting for the team`}</option>
        <option value="InReview">{L.review("InReview")}</option>
        <option value="MoreInfo">{L.review("MoreInfo")}</option>
        <option value="Approved">{L.review("Approved")}</option>
        <option value="Refused">{L.review("Refused")}</option>
      </select>
      <actions.Done />
      <Split>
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
        <Show
          when={openId()}
          fallback={
            <PickOne>
              <Trans>Open an application to review it.</Trans>
            </PickOne>
          }
        >
          <Loaded data={app}>
            {(a) => (
              <Card data-testid="admin-application">
                <h2>
                  {L.program(a.program)} · {a.target_name ?? a.target_id}{" "}
                  <Status tone={toneOf(a.status)}>{L.review(a.status)}</Status>
                </h2>
                <p>{a.statement}</p>
                <Facts>
                  <dt>
                    <Trans>Applicant</Trans>
                  </dt>
                  <dd>{a.applicant_name ?? a.applicant_id}</dd>
                  <dt>
                    <Trans>Links</Trans>
                  </dt>
                  <dd>{a.links.join(" · ") || "—"}</dd>
                  <dt>
                    <Trans>First approval</Trans>
                  </dt>
                  <dd>{a.first_approval_by ?? "—"}</dd>
                </Facts>
                <h3>
                  <Trans>Checks now</Trans>
                </h3>
                <Rows>
                  <For each={a.live_checks}>
                    {(check) => (
                      <li>
                        <div>
                          <span class="grow">
                            {check.code.replaceAll("_", " ")}
                            <Show when={check.needed !== undefined}>
                              {" "}
                              <small>
                                {check.value ?? 0} / {check.needed}
                              </small>
                            </Show>
                          </span>
                          <Status tone={check.met ? "good" : "bad"}>
                            {check.met ? t`Met` : t`Not met`}
                          </Status>
                        </div>
                      </li>
                    )}
                  </For>
                </Rows>
                <Show when={a.reviews.length}>
                  <h3>
                    <Trans>Steps so far</Trans>
                  </h3>
                  <Rows>
                    <For each={a.reviews}>
                      {(r) => (
                        <li>
                          <div>
                            <span class="grow">
                              <strong>{r.action.replaceAll("_", " ")}</strong> ·{" "}
                              {r.reviewer_id}
                              <br />
                              <small>
                                {when(r.created_at)}
                                <Show when={r.reasons.length}>
                                  {" "}
                                  · {r.reasons.join(", ")}
                                </Show>
                              </small>
                            </span>
                          </div>
                        </li>
                      )}
                    </For>
                  </Rows>
                </Show>
                <Show
                  when={!a.conflict && can(props, "platform.badges.manage")}
                >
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
                </Show>
              </Card>
            )}
          </Loaded>
        </Show>
      </Split>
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
