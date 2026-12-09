import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import { FloatingSelect } from "@revolt/ui/components/design/FloatingSelect";
import { MenuItem } from "@revolt/ui/components/design/Menu";
import { useBadgeText } from "@revolt/ui/components/features/profiles/badges/useBadgeText";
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
  fileUrl,
  num,
  ulidTime,
  useActions,
  useLoad,
  useStaff,
  when,
} from "./kit";
import { toneOf, useLabels } from "./labels";
import { Ago, Avatar, Box, Columns, CopyId, Page, PicturePick } from "./page";
import { Card, Field } from "./parts";
import { UserEntities } from "./serverMore";
import {
  type SafetyAction,
  type SafetyCategory,
  type UserDetail,
  type UserRow,
  type UserSession,
  SAFETY_CATEGORIES,
} from "./staffApi";
import {
  DeleteOwned,
  Deletions,
  UserChangeRequests,
  UserLinks,
} from "./userMore";

/** A badge in the give menu: its name, and why it is not given the plain way */
const BadgeChoice = styled("span", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    "& small": { fontSize: "12px", opacity: 0.7 },
  },
});

/** The marks of an account, as small labels */
export function AccountMarks(props: { user: UserRow }) {
  return (
    <>
      <Show when={props.user.bot}>
        <Status tone="info">
          <Trans>Bot</Trans>
        </Status>
      </Show>
      <Show when={props.user.official}>
        <Status tone="good">
          <Trans>Official</Trans>
        </Status>
      </Show>
      <Show when={props.user.privileged}>
        <Status tone="info">
          <Trans>Protected</Trans>
        </Status>
      </Show>
      <Show when={props.user.suspended}>
        <Status tone="warn">
          <Trans>Suspended</Trans>
        </Status>
      </Show>
      <Show when={props.user.banned}>
        <Status tone="bad">
          <Trans>Banned</Trans>
        </Status>
      </Show>
      <Show when={props.user.deleted}>
        <Status>
          <Trans>Deleted</Trans>
        </Status>
      </Show>
    </>
  );
}

/** A category picker for a safety decision */
export function CategoryField(props: {
  value: SafetyCategory;
  onChange: (value: SafetyCategory) => void;
}) {
  const L = useLabels();
  return (
    <Field>
      <span>
        <Trans>Which rule was broken</Trans>
      </span>
      <FloatingSelect
        data-testid="admin-category"
        value={props.value}
        onChange={(e) =>
          props.onChange(e.currentTarget.value as SafetyCategory)
        }
      >
        <For each={SAFETY_CATEGORIES}>
          {(c) => <MenuItem value={c}>{L.category(c)}</MenuItem>}
        </For>
      </FloatingSelect>
    </Field>
  );
}

/** Users: find any account, see it, and act on it */
export function UsersSection(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const actions = useActions(props);

  const [search, setSearch] = createSignal("");
  const [list, reload] = useLoad(
    props,
    () => ({ q: search() }),
    (s) => staff.users(s.q || undefined),
  );
  // the open account is in the address: /admin/users/<id>
  const openId = () => props.path?.[0];
  const setOpenId = (id: string | undefined) =>
    props.go?.(id ? `users/${id}` : "users");
  const [person, reloadPerson] = useLoad(props, openId, (id) => staff.user(id));
  const [tickets] = useLoad(
    props,
    () => can(props, "platform.support.read") && openId(),
    (id) => staff.tickets({ user: id as string }),
  );
  const [ownerName, setOwnerName] = createSignal<string>();
  const [history, reloadHistory] = useLoad(
    props,
    () => can(props, "platform.reports.read") && openId(),
    (id) => staff.userHistory(id),
  );
  const [badges, reloadBadges] = useLoad(props, openId, (id) =>
    staff.userBadges(id),
  );
  // account help: the owner, or a rank with `platform.users.recover`
  const helper = () => !!props.owner || can(props, "platform.users.recover");
  const seesSessions = () => helper() || can(props, "platform.users.pii.read");
  const [sessions, reloadSessions] = useLoad(
    props,
    () => seesSessions() && openId(),
    (id) => staff.userSessions(id as string),
  );
  const [newAvatar, setNewAvatar] = createSignal<File>();
  const [newBanner, setNewBanner] = createSignal<File>();
  const [identity, setIdentity] = createSignal("");
  const [newEmail, setNewEmail] = createSignal("");
  const identityOk = () => identity().trim().length >= 10;
  const emailOk = () => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail().trim());

  const refresh = () => {
    reload();
    reloadPerson();
    reloadHistory();
    reloadBadges();
    reloadSessions();
  };

  // fields of the decision being confirmed
  const [category, setCategory] = createSignal<SafetyCategory>("Harassment");
  const [publicReason, setPublicReason] = createSignal("");
  const [days, setDays] = createSignal(7);
  const [badge, setBadge] = createSignal("");

  function decide(
    user: UserDetail,
    kind: "Warning" | "SuspendAccount" | "BanAccount",
  ) {
    setCategory("Harassment");
    setPublicReason("");
    setDays(7);
    // isolated, so it reads the same inside Arabic text (not "name@")
    const name = `\u2068@${user.username}\u2069`;
    actions.ask({
      title: L.actionKind(kind),
      summary:
        kind === "Warning"
          ? t`Warn ${name}`
          : kind === "SuspendAccount"
            ? t`Suspend ${name}`
            : t`Ban ${name}`,
      fields: () => (
        <>
          <CategoryField value={category()} onChange={setCategory} />
          <Show when={kind === "SuspendAccount"}>
            <Field>
              <span>
                <Trans>For how many days (1 to 365)</Trans>
              </span>
              <input
                type="number"
                min={1}
                max={365}
                value={days()}
                onInput={(e) => setDays(Number(e.currentTarget.value))}
              />
            </Field>
          </Show>
          <Field>
            <span>
              <Trans>Reason the person reads</Trans>
            </span>
            <textarea
              data-testid="admin-public-reason"
              rows={3}
              maxLength={300}
              value={publicReason()}
              onInput={(e) => setPublicReason(e.currentTarget.value)}
            />
            <small>
              <Trans>3 to 300 characters. They can appeal it.</Trans>
            </small>
          </Field>
        </>
      ),
      fieldsReady: () =>
        publicReason().trim().length >= 3 &&
        publicReason().trim().length <= 300 &&
        (kind !== "SuspendAccount" || (days() >= 1 && days() <= 365)),
      run: () =>
        staff.userAction(user.id, {
          kind,
          category: category(),
          public_reason: publicReason().trim(),
          duration_days: kind === "SuspendAccount" ? days() : undefined,
        }),
      done: refresh,
    });
  }

  function revokeSessions(user: UserDetail) {
    actions.ask({
      title: t`Sign out everywhere`,
      summary: t`End every session of @${user.username}`,
      reason: true,
      run: (reason) => staff.revokeUserSessions(user.id, reason),
      done: refresh,
    });
  }

  function revokeAction(action: SafetyAction) {
    actions.ask({
      title: t`Undo a decision`,
      summary: t`Undo: ${L.actionKind(action.kind)}`,
      reason: true,
      run: (reason) => staff.revokeAction(action._id, reason),
      done: refresh,
    });
  }

  const badgeText = useBadgeText();
  // the server's fixed reasons, in the panel's language; the record's
  // own reasons ("needs …") stay as the server wrote them
  const badgeReason = (reason: string | null | undefined) => {
    const known: Record<string, string> = {
      "locked: follows the founder setting": t`Locked: follows the founder setting`,
      "follows an official appointment": t`Follows an official appointment (a team rank)`,
      "given automatically from the account's record": t`Given automatically from the account's record`,
      "not on your own account": t`Not on your own account`,
      "the Owner only": t`The Owner only`,
      "not for bots": t`Not for bots`,
      "a deleted account": t`A deleted account`,
      "not allowed for you": t`Your rank may not give it`,
    };
    return reason ? (known[reason] ?? reason) : "";
  };
  /** Givable first, then direct, then the rest; by name within each */
  const sortedEligibility = () => {
    const rank = (b: { allowed: boolean; direct?: boolean }) =>
      b.allowed ? 0 : b.direct ? 1 : 2;
    return [...(badges()?.eligibility ?? [])].sort(
      (a, b) =>
        rank(a) - rank(b) ||
        badgeText(a.badge).name.localeCompare(badgeText(b.badge).name),
    );
  };
  const chosenDirect = () => {
    const chosen = badges()?.eligibility.find((b) => b.badge === badge());
    return !!chosen && !chosen.allowed && !!chosen.direct;
  };

  function changeBadge(user: UserDetail, give: boolean, current?: string) {
    setBadge(current ?? "");
    actions.ask({
      title: give ? t`Give a badge` : t`Take a badge`,
      summary: give
        ? t`Give a badge to @${user.username}`
        : t`Take the badge ${current ?? ""} from @${user.username}`,
      fields: () => (
        <Show when={give}>
          <Field>
            <span>
              <Trans>Badge</Trans>
            </span>
            <FloatingSelect
              data-testid="admin-badge-pick"
              value={badge()}
              onChange={(e) => setBadge(e.currentTarget.value)}
            >
              <MenuItem value="">—</MenuItem>
              {/* every badge: the ones the record backs, the program
                  badges the Owner and Leadership give directly, and the
                  rest greyed out with the reason */}
              <For each={sortedEligibility()}>
                {(b) => (
                  <MenuItem
                    value={b.badge}
                    disabled={!b.allowed && !b.direct}
                    title={badgeReason(b.reason) || undefined}
                  >
                    <BadgeChoice>
                      <span>{badgeText(b.badge).name}</span>
                      <Show when={!b.allowed}>
                        <small>
                          {b.direct
                            ? t`Owner or Leadership: given directly`
                            : badgeReason(b.reason)}
                        </small>
                      </Show>
                    </BadgeChoice>
                  </MenuItem>
                )}
              </For>
            </FloatingSelect>
          </Field>
          <Show when={chosenDirect()}>
            <Muted>
              <Trans>
                The record does not back this badge yet. The Owner or Leadership
                gives it directly; it goes to the audit log with your reason.
              </Trans>
            </Muted>
          </Show>
        </Show>
      ),
      fieldsReady: () => !!badge(),
      reason: true,
      run: (reason) =>
        give && chosenDirect()
          ? staff.giveBadgeDirectly(user.id, badge(), reason)
          : staff.badge(user.id, give, badge(), reason),
      done: refresh,
    });
  }

  function deleteRequest(user: UserDetail) {
    setCategory("Spam");
    actions.ask({
      title: t`Delete the account`,
      summary: t`Schedule @${user.username} for deletion. The account is switched off now and deleted after the waiting time.`,
      fields: () => <CategoryField value={category()} onChange={setCategory} />,
      reason: true,
      run: (reason) => staff.deleteRequest(user.id, reason, category()),
      done: refresh,
    });
  }

  function cancelDelete(user: UserDetail) {
    actions.ask({
      title: t`Stop the deletion`,
      summary: t`Keep @${user.username}: stop the deletion the team asked for`,
      reason: true,
      run: (reason) => staff.cancelDeleteRequest(user.id, reason),
      done: refresh,
    });
  }

  function ownerEdit(
    user: UserDetail,
    edit: {
      display_name?: string;
      clear_avatar?: boolean;
      clear_banner?: boolean;
      clear_profile_text?: boolean;
    },
    words: string,
    pictures?: { avatar?: File; banner?: File },
  ) {
    actions.ask({
      title: t`Change the account's profile`,
      summary: t`@${user.username}: ${words}`,
      reason: true,
      run: async (reason) => {
        // the pictures go up only now, after the code was confirmed
        const upload = props.upload;
        const files: { avatar?: string; banner?: string } = {};
        if (pictures?.avatar && upload)
          files.avatar = await upload("avatars", pictures.avatar);
        if (pictures?.banner && upload)
          files.banner = await upload("backgrounds", pictures.banner);
        return staff.editUser(user.id, reason, { ...edit, ...files });
      },
      done: () => {
        setOwnerName(undefined);
        setNewAvatar(undefined);
        setNewBanner(undefined);
        refresh();
      },
    });
  }

  /** The proof of who they are, asked for in every account-help change */
  const identityField = () => (
    <Field>
      <span>
        <Trans>How did they prove it is their account?</Trans>
      </span>
      <textarea
        dir="auto"
        data-testid="admin-identity-note"
        rows={3}
        maxLength={1000}
        placeholder={t`For example: answered from the old email, showed the payment receipt, knew the server's first channel`}
        value={identity()}
        onInput={(e) => setIdentity(e.currentTarget.value)}
      />
      <small>
        <Trans>At least 10 characters. Kept in the audit log.</Trans>
      </small>
    </Field>
  );

  function removeTwoFactor(user: UserDetail) {
    setIdentity("");
    actions.ask({
      title: t`Remove two-step sign-in`,
      reasonMin: 5,
      summary: t`@${user.username} lost their authenticator. Two-step sign-in is turned off, every session ends, and an email tells them. They can set it up again.`,
      reason: true,
      fields: identityField,
      fieldsReady: identityOk,
      run: (reason) =>
        staff.removeTwoFactor(user.id, reason, identity().trim()),
      done: refresh,
    });
  }

  function changeEmail(user: UserDetail) {
    setIdentity("");
    setNewEmail("");
    actions.ask({
      title: t`Change the email`,
      reasonMin: 5,
      summary: t`@${user.username} gets a new sign-in address. Every session ends; the old and the new address are both told.`,
      reason: true,
      fields: () => (
        <>
          <Field>
            <span>
              <Trans>New email address</Trans>
            </span>
            <input
              type="email"
              dir="ltr"
              data-testid="admin-new-email"
              maxLength={254}
              value={newEmail()}
              onInput={(e) => setNewEmail(e.currentTarget.value)}
            />
          </Field>
          {identityField()}
        </>
      ),
      fieldsReady: () => emailOk() && identityOk(),
      run: (reason) =>
        staff.setEmail(user.id, reason, identity().trim(), newEmail().trim()),
      done: refresh,
    });
  }

  function endSession(user: UserDetail, session: UserSession) {
    actions.ask({
      title: t`Sign out one device`,
      summary: t`@${user.username}: sign out "${session.name}"`,
      reason: true,
      run: (reason) => staff.revokeSession(user.id, session.id, reason),
      done: refresh,
    });
  }

  // the accounts waiting for deletion: personal data, `users.pii.read`
  const [listTab, setListTab] = createSignal<"find" | "deletions">("find");
  const seesDeletions = () => can(props, "platform.users.pii.read");
  const finding = () => listTab() === "find" || !seesDeletions();

  return (
    <Stack data-testid="admin-users">
      <Show when={!openId() && seesDeletions()}>
        <Tabs
          value={listTab()}
          onChange={(value) => setListTab(() => value)}
          tabs={[
            { id: "find", label: t`Find an account` },
            { id: "deletions", label: t`Waiting for deletion` },
          ]}
        />
      </Show>
      <Show when={!openId() && !finding()}>
        <Deletions {...props} />
      </Show>
      <Show when={!openId() && finding()}>
        <Search
          placeholder={t`Name, @username or account id`}
          initial={search()}
          onSearch={(text) => setSearch(text)}
        />
      </Show>
      <actions.Done />
      <Show when={!openId() && finding()}>
        <Loaded data={list}>
          {(rows) => (
            <Show
              when={rows.length}
              fallback={
                <Muted>
                  <Trans>No account found.</Trans>
                </Muted>
              }
            >
              <Rows>
                <For each={rows}>
                  {(row) => (
                    <li data-active={openId() === row.id ? "" : undefined}>
                      <button
                        type="button"
                        data-testid="admin-user-row"
                        onClick={() => setOpenId(row.id)}
                      >
                        <span class="grow">
                          <strong>{row.display_name ?? row.username}</strong>
                          <br />
                          <small>
                            <bdi>
                              @{row.username}#{row.discriminator}
                            </bdi>
                            <Show when={row.email}>
                              {" · "}
                              <bdi>{row.email}</bdi>
                            </Show>
                          </small>
                        </span>
                        <AccountMarks user={row} />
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
        <Loaded data={person}>
          {(user) => (
            <Page
              back={{ label: t`Users`, onClick: () => setOpenId(undefined) }}
              picture={
                <Avatar size={56} name={user.display_name ?? user.username} />
              }
              title={<bdi>{user.display_name ?? user.username}</bdi>}
              subtitle={
                <>
                  <bdi>
                    @{user.username}#{user.discriminator}
                  </bdi>
                  <CopyId id={user.id} />
                  <AccountMarks user={user} />
                </>
              }
            >
              <Columns>
                <div>
                  <Card data-testid="admin-user-servers">
                    <h3>
                      <Trans>Servers and bots</Trans>
                    </h3>
                    <UserEntities {...props} userId={user.id} />
                  </Card>

                  <Show when={can(props, "platform.reports.read")}>
                    <Card data-testid="admin-user-reports">
                      <h3>
                        <Trans>Reports about this account</Trans>{" "}
                        <Status tone={user.reports_about ? "bad" : "good"}>
                          {num(user.reports_about)}
                        </Status>
                      </h3>
                      <Loaded data={history}>
                        {(h) => (
                          <Show
                            when={h.reported.length}
                            fallback={
                              <Muted>
                                <Trans>None.</Trans>
                              </Muted>
                            }
                          >
                            <Rows>
                              <For each={h.reported}>
                                {(report) => (
                                  <li>
                                    <div>
                                      <span class="grow">
                                        <strong>
                                          {L.category(report.category)}
                                        </strong>{" "}
                                        · {L.caseStatus(report.status)}
                                        <br />
                                        <small>
                                          {report.reference} ·{" "}
                                          {when(report.created_at)}
                                          <Show when={report.description}>
                                            {" · "}
                                            <bdi>{report.description}</bdi>
                                          </Show>
                                        </small>
                                      </span>
                                      <ActionButton
                                        onClick={() =>
                                          props.go?.(`reports/${report._id}`)
                                        }
                                      >
                                        <Trans>Open</Trans>
                                      </ActionButton>
                                    </div>
                                  </li>
                                )}
                              </For>
                            </Rows>
                          </Show>
                        )}
                      </Loaded>
                    </Card>
                  </Show>

                  <Show when={can(props, "platform.reports.read")}>
                    <Card>
                      <h3>
                        <Trans>Decisions about this account</Trans>
                      </h3>
                      <Loaded data={history}>
                        {(h) => (
                          <Show
                            when={h.actions.length}
                            fallback={
                              <Muted>
                                <Trans>None.</Trans>
                              </Muted>
                            }
                          >
                            <Rows>
                              <For each={h.actions}>
                                {(action) => (
                                  <li>
                                    <div>
                                      <span class="grow">
                                        <strong>
                                          {L.actionKind(action.kind)}
                                        </strong>{" "}
                                        · {L.category(action.category)}
                                        <br />
                                        <small>
                                          {when(action.created_at)}
                                          <Show when={action.expires_at}>
                                            {" "}
                                            → {when(action.expires_at)}
                                          </Show>
                                          {" · "}
                                          {action.public_reason}
                                        </small>
                                      </span>
                                      <Show
                                        when={!action.revoked}
                                        fallback={
                                          <Status>
                                            <Trans>Undone</Trans>
                                          </Status>
                                        }
                                      >
                                        <Show
                                          when={can(
                                            props,
                                            "platform.reports.resolve",
                                          )}
                                        >
                                          <Buttons>
                                            <ActionButton
                                              onClick={() =>
                                                revokeAction(action)
                                              }
                                            >
                                              <Trans>Undo</Trans>
                                            </ActionButton>
                                          </Buttons>
                                        </Show>
                                      </Show>
                                    </div>
                                  </li>
                                )}
                              </For>
                            </Rows>
                          </Show>
                        )}
                      </Loaded>
                    </Card>
                  </Show>

                  <Show when={!user.bot}>
                    <Card>
                      <h3>
                        <Trans>Badges</Trans>
                      </h3>
                      <Loaded data={badges}>
                        {(b) => (
                          <>
                            <Show
                              when={
                                b.grants.filter((g) => !g.revoked_at).length
                              }
                              fallback={
                                <Muted>
                                  <Trans>No badges given by the team.</Trans>
                                </Muted>
                              }
                            >
                              <Rows>
                                <For
                                  each={b.grants.filter((g) => !g.revoked_at)}
                                >
                                  {(grant) => (
                                    <li>
                                      <div>
                                        <span class="grow">
                                          <strong>{grant.badge}</strong>
                                          <br />
                                          <small>
                                            {when(grant.granted_at)}
                                            <Show when={grant.reason}>
                                              {" "}
                                              · {grant.reason}
                                            </Show>
                                          </small>
                                        </span>
                                        <Show
                                          when={
                                            can(
                                              props,
                                              "platform.badges.manage",
                                            ) &&
                                            b.revocable.includes(grant.badge)
                                          }
                                        >
                                          <Buttons>
                                            <ActionButton
                                              onClick={() =>
                                                changeBadge(
                                                  user,
                                                  false,
                                                  grant.badge,
                                                )
                                              }
                                            >
                                              <Trans>Take</Trans>
                                            </ActionButton>
                                          </Buttons>
                                        </Show>
                                      </div>
                                    </li>
                                  )}
                                </For>
                              </Rows>
                            </Show>
                            <Show
                              when={
                                can(props, "platform.badges.manage") ||
                                props.owner
                              }
                            >
                              <Buttons>
                                <ActionButton
                                  testid="admin-badge-give"
                                  onClick={() => changeBadge(user, true)}
                                >
                                  <Trans>Give a badge</Trans>
                                </ActionButton>
                              </Buttons>
                            </Show>
                          </>
                        )}
                      </Loaded>
                    </Card>
                  </Show>

                  <Show when={can(props, "platform.support.read")}>
                    <Box title={t`Their tickets`}>
                      <Loaded data={tickets}>
                        {(rows) => (
                          <Show
                            when={rows.length}
                            fallback={
                              <Muted>
                                <Trans>No tickets.</Trans>
                              </Muted>
                            }
                          >
                            <Rows>
                              <For each={rows}>
                                {(ticket) => (
                                  <li>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        props.go?.(`tickets/${ticket.id}`)
                                      }
                                    >
                                      <span class="grow">
                                        <strong>
                                          <bdi>{ticket.subject}</bdi>
                                        </strong>
                                        <br />
                                        <small>
                                          <Ago ms={ticket.updated_at} />
                                        </small>
                                      </span>
                                      <Status tone={toneOf(ticket.status)}>
                                        {L.ticketStatus(ticket.status)}
                                      </Status>
                                    </button>
                                  </li>
                                )}
                              </For>
                            </Rows>
                          </Show>
                        )}
                      </Loaded>
                    </Box>
                  </Show>

                  <Show when={!user.bot}>
                    <UserChangeRequests
                      {...props}
                      user={user}
                      ask={actions.ask}
                    />
                  </Show>

                  <Show when={can(props, "platform.reports.read")}>
                    <UserLinks
                      {...props}
                      user={user}
                      linked={history()?.linked_accounts}
                      ask={actions.ask}
                      done={refresh}
                    />
                  </Show>

                  <Show when={props.owner && !user.bot}>
                    <Box
                      title={t`Owner: change the profile`}
                      tone="warn"
                      testid="admin-user-owner-edit"
                    >
                      <Muted>
                        <Trans>
                          For profiles that break the rules. Every change needs
                          a reason and is written to the audit log.
                        </Trans>
                      </Muted>
                      <Field>
                        <span>
                          <Trans>Display name (empty removes it)</Trans>
                        </span>
                        <input
                          data-testid="admin-user-edit-name"
                          maxLength={32}
                          value={ownerName() ?? user.display_name ?? ""}
                          onInput={(e) => setOwnerName(e.currentTarget.value)}
                        />
                      </Field>
                      <PicturePick
                        label={t`Profile picture`}
                        current={fileUrl(props, "avatars", user.avatar)}
                        file={newAvatar()}
                        onPick={setNewAvatar}
                        testid="admin-user-pick-avatar"
                      />
                      <PicturePick
                        label={t`Profile banner`}
                        shape="wide"
                        current={fileUrl(props, "backgrounds", user.banner)}
                        file={newBanner()}
                        onPick={setNewBanner}
                        testid="admin-user-pick-banner"
                      />
                      <Buttons>
                        <ActionButton
                          testid="admin-user-edit-pictures"
                          disabled={!newAvatar() && !newBanner()}
                          onClick={() =>
                            ownerEdit(user, {}, t`new pictures`, {
                              avatar: newAvatar(),
                              banner: newBanner(),
                            })
                          }
                        >
                          <Trans>Save the pictures</Trans>
                        </ActionButton>
                      </Buttons>
                      <Buttons>
                        <ActionButton
                          testid="admin-user-edit-save"
                          disabled={
                            ownerName() === undefined ||
                            ownerName()!.trim() === (user.display_name ?? "")
                          }
                          onClick={() =>
                            ownerEdit(
                              user,
                              { display_name: ownerName()!.trim() },
                              ownerName()!.trim()
                                ? t`display name to "${ownerName()!.trim()}"`
                                : t`remove the display name`,
                            )
                          }
                        >
                          <Trans>Save the name</Trans>
                        </ActionButton>
                        <ActionButton
                          danger
                          onClick={() =>
                            ownerEdit(
                              user,
                              { clear_avatar: true },
                              t`remove the profile picture`,
                            )
                          }
                        >
                          <Trans>Remove the picture</Trans>
                        </ActionButton>
                        <ActionButton
                          danger
                          onClick={() =>
                            ownerEdit(
                              user,
                              { clear_banner: true },
                              t`remove the banner`,
                            )
                          }
                        >
                          <Trans>Remove the banner</Trans>
                        </ActionButton>
                        <ActionButton
                          danger
                          onClick={() =>
                            ownerEdit(
                              user,
                              { clear_profile_text: true },
                              t`remove the "about me" text`,
                            )
                          }
                        >
                          <Trans>Remove the about text</Trans>
                        </ActionButton>
                      </Buttons>
                    </Box>
                  </Show>

                  <Show when={props.owner && !user.bot}>
                    <DeleteOwned
                      {...props}
                      user={user}
                      ask={actions.ask}
                      done={refresh}
                    />
                  </Show>
                </div>
                <div>
                  <Card data-testid="admin-user">
                    <h3>
                      <Trans>The account</Trans>
                    </h3>
                    <Facts>
                      <dt>
                        <Trans>Username</Trans>
                      </dt>
                      <dd>
                        <bdi>
                          @{user.username}#{user.discriminator}
                        </bdi>
                      </dd>
                      <Show when={user.email}>
                        <dt>
                          <Trans>Email</Trans>
                        </dt>
                        <dd>
                          <bdi>{user.email}</bdi>
                        </dd>
                      </Show>
                      <dt>
                        <Trans>Joined</Trans>
                      </dt>
                      <dd>{when(user.created_at ?? ulidTime(user.id))}</dd>
                      <dt>
                        <Trans>Online</Trans>
                      </dt>
                      <dd>{user.online ? t`Yes` : t`No`}</dd>
                      <dt>
                        <Trans>Servers</Trans>
                      </dt>
                      <dd>{user.servers}</dd>
                      <dt>
                        <Trans>Open sessions</Trans>
                      </dt>
                      <dd>{user.sessions}</dd>
                      <Show when={user.account}>
                        {(acc) => (
                          <>
                            <dt>
                              <Trans>Two-factor</Trans>
                            </dt>
                            <dd>{acc().mfa_enabled ? t`On` : t`Off`}</dd>
                            <dt>
                              <Trans>Email confirmed</Trans>
                            </dt>
                            <dd>{acc().verified ? t`Yes` : t`No`}</dd>
                            <Show when={acc().deletion_pending}>
                              <dt>
                                <Trans>Deletion</Trans>
                              </dt>
                              <dd>
                                <Status tone="bad">
                                  <Trans>Scheduled</Trans>
                                </Status>
                              </dd>
                            </Show>
                          </>
                        )}
                      </Show>
                      <dt>
                        <Trans>Reports about them</Trans>
                      </dt>
                      <dd>{user.reports_about}</dd>
                      <Show when={user.suspended_until}>
                        <dt>
                          <Trans>Suspended until</Trans>
                        </dt>
                        <dd>{when(user.suspended_until)}</dd>
                      </Show>
                    </Facts>
                    <Show when={!user.bot && (user.privileged || user.staff)}>
                      <Muted data-testid="admin-user-protected">
                        <Trans>
                          A staff or protected account: no warning, suspension
                          or ban can be given here. A rank is taken away in Team
                          and ranks.
                        </Trans>
                      </Muted>
                    </Show>
                    <Show when={!user.bot}>
                      <Buttons>
                        <Show
                          when={
                            can(props, "platform.reports.resolve") &&
                            !user.privileged &&
                            !user.staff
                          }
                        >
                          <ActionButton
                            testid="admin-user-warn"
                            onClick={() => decide(user, "Warning")}
                          >
                            <Trans>Warn</Trans>
                          </ActionButton>
                        </Show>
                        <Show
                          when={
                            can(props, "platform.users.suspend") &&
                            !user.privileged &&
                            !user.staff
                          }
                        >
                          <ActionButton
                            testid="admin-user-suspend"
                            danger
                            onClick={() => decide(user, "SuspendAccount")}
                          >
                            <Trans>Suspend for a time</Trans>
                          </ActionButton>
                          <ActionButton
                            danger
                            onClick={() => decide(user, "BanAccount")}
                          >
                            <Trans>Ban for good</Trans>
                          </ActionButton>
                        </Show>
                        <Show
                          when={can(props, "platform.users.sessions.revoke")}
                        >
                          <ActionButton onClick={() => revokeSessions(user)}>
                            <Trans>Sign out everywhere</Trans>
                          </ActionButton>
                        </Show>
                        <Show when={props.owner}>
                          <Show
                            when={user.account?.deletion_pending}
                            fallback={
                              <ActionButton
                                danger
                                onClick={() => deleteRequest(user)}
                              >
                                <Trans>Delete the account</Trans>
                              </ActionButton>
                            }
                          >
                            <ActionButton onClick={() => cancelDelete(user)}>
                              <Trans>Stop the deletion</Trans>
                            </ActionButton>
                          </Show>
                        </Show>
                      </Buttons>
                    </Show>
                  </Card>
                  <Show when={helper() && !user.bot}>
                    <Box title={t`Account help`} testid="admin-user-help">
                      {/* opened from a ticket's "Account help": bring it into view */}
                      <Show when={props.path?.[1] === "help"}>
                        <span
                          ref={(el) =>
                            queueMicrotask(() =>
                              el.parentElement?.scrollIntoView?.({
                                block: "center",
                              }),
                            )
                          }
                        />
                      </Show>
                      <Muted>
                        <Trans>
                          For someone who lost access. Check who they are first:
                          the change asks how they proved it.
                        </Trans>
                      </Muted>
                      <Buttons>
                        <Show when={user.account?.mfa_enabled}>
                          <ActionButton
                            testid="admin-user-remove-2fa"
                            onClick={() => removeTwoFactor(user)}
                          >
                            <Trans>Remove two-step sign-in</Trans>
                          </ActionButton>
                        </Show>
                        <ActionButton
                          testid="admin-user-change-email"
                          onClick={() => changeEmail(user)}
                        >
                          <Trans>Change the email</Trans>
                        </ActionButton>
                      </Buttons>
                    </Box>
                  </Show>
                  <Show when={seesSessions() && !user.bot}>
                    <Box
                      title={t`Signed-in devices`}
                      testid="admin-user-sessions"
                    >
                      <Loaded data={sessions}>
                        {(list) => (
                          <Show
                            when={list.length}
                            fallback={
                              <Muted>
                                <Trans>Not signed in anywhere.</Trans>
                              </Muted>
                            }
                          >
                            <Rows>
                              <For each={list}>
                                {(session) => (
                                  <li>
                                    <div>
                                      <span class="grow">
                                        <strong>
                                          <bdi>{session.name}</bdi>
                                        </strong>
                                        <br />
                                        <small>
                                          <Show
                                            when={session.last_seen}
                                            fallback={<Trans>Never seen</Trans>}
                                          >
                                            <Trans>
                                              Last seen{" "}
                                              <Ago ms={session.last_seen} />
                                            </Trans>
                                          </Show>
                                        </small>
                                      </span>
                                      <Show
                                        when={
                                          can(
                                            props,
                                            "platform.users.sessions.revoke",
                                          ) || helper()
                                        }
                                      >
                                        <ActionButton
                                          onClick={() =>
                                            endSession(user, session)
                                          }
                                        >
                                          <Trans>Sign out</Trans>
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
                    </Box>
                  </Show>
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
