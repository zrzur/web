import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import {
  type PendingAction,
  type SectionProps,
  ActionButton,
  Buttons,
  Loaded,
  Muted,
  Rows,
  Status,
  can,
  useLoad,
  useStaff,
} from "./kit";
import { toneOf } from "./labels";
import { Ago, Box } from "./page";
import { Field } from "./parts";
import { EntityLink } from "./serverMore";
import {
  type ChangeRequest,
  type ClearableField,
  type UserDetail,
  CLEARABLE_FIELDS,
} from "./staffApi";

type Ask = (action: PendingAction) => void;

function useFieldName() {
  const { t } = useLingui();
  return (field: string) =>
    ({
      Avatar: t`Profile picture`,
      ProfileBackground: t`Profile banner`,
      DisplayName: t`Display name`,
      Pronouns: t`Pronouns`,
      StatusText: t`Status text`,
      ProfileContent: t`About me`,
    })[field] ?? field;
}

function useRequestStatus() {
  const { t } = useLingui();
  return (status: string) =>
    ({
      Pending: t`Waiting for them`,
      Accepted: t`Accepted`,
      Declined: t`Declined`,
      Cancelled: t`Withdrawn`,
      Expired: t`Expired`,
    })[status] ?? status;
}

/**
 * Changes an account agrees to itself: profile changes asked in the app
 * (`platform.support.manage`; the list with `platform.users.read`), and a
 * new email or two-factor off through a link sent to their email.
 */
export function UserChangeRequests(
  props: SectionProps & { user: UserDetail; ask: Ask },
) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const fieldName = useFieldName();
  const statusName = useRequestStatus();
  const manage = () => can(props, "platform.support.manage");
  const [list, reload] = useLoad(
    props,
    () => props.user.id,
    (id) => staff.changeRequests(id),
  );

  const [name, setName] = createSignal("");
  const [pronouns, setPronouns] = createSignal("");
  const [status, setStatus] = createSignal("");
  const [bio, setBio] = createSignal("");
  const [clear, setClear] = createSignal<ClearableField[]>([]);
  const [email, setEmail] = createSignal("");
  const emailOk = () => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email().trim());

  const handle = () => `⁨@${props.user.username}⁩`;

  function ask() {
    setName("");
    setPronouns("");
    setStatus("");
    setBio("");
    setClear([]);
    props.ask({
      title: t`Ask for a profile change`,
      summary: t`${handle()} is asked in the app. Nothing changes unless they accept; the request ends after 14 days.`,
      fields: () => (
        <>
          <Field>
            <span>
              <Trans>New display name (optional)</Trans>
            </span>
            <input
              dir="auto"
              maxLength={32}
              data-testid="admin-change-name"
              value={name()}
              onInput={(e) => setName(e.currentTarget.value)}
            />
          </Field>
          <Field>
            <span>
              <Trans>New pronouns (optional)</Trans>
            </span>
            <input
              dir="auto"
              maxLength={32}
              value={pronouns()}
              onInput={(e) => setPronouns(e.currentTarget.value)}
            />
          </Field>
          <Field>
            <span>
              <Trans>New status text (optional)</Trans>
            </span>
            <input
              dir="auto"
              maxLength={128}
              value={status()}
              onInput={(e) => setStatus(e.currentTarget.value)}
            />
          </Field>
          <Field>
            <span>
              <Trans>New "about me" text (optional)</Trans>
            </span>
            <textarea
              dir="auto"
              rows={3}
              maxLength={2000}
              value={bio()}
              onInput={(e) => setBio(e.currentTarget.value)}
            />
          </Field>
          <Field as="div">
            <span>
              <Trans>Remove</Trans>
            </span>
            <For each={CLEARABLE_FIELDS}>
              {(field) => (
                <label class="check">
                  <input
                    type="checkbox"
                    checked={clear().includes(field)}
                    onChange={(e) =>
                      setClear(
                        e.currentTarget.checked
                          ? [...clear(), field]
                          : clear().filter((f) => f !== field),
                      )
                    }
                  />
                  {fieldName(field)}
                </label>
              )}
            </For>
          </Field>
        </>
      ),
      fieldsReady: () =>
        !!(
          name().trim() ||
          pronouns().trim() ||
          status().trim() ||
          bio().trim() ||
          clear().length
        ),
      reason: true,
      run: (reason) =>
        staff.changeRequest(
          props.user.id,
          {
            display_name: name().trim() || undefined,
            pronouns: pronouns().trim() || undefined,
            status_text: status().trim() || undefined,
            bio: bio().trim() || undefined,
            remove: clear().length ? clear() : undefined,
          },
          reason,
        ),
      done: reload,
    });
  }

  function cancel(request: ChangeRequest) {
    props.ask({
      title: t`Withdraw the request`,
      summary: t`${handle()}: the request is withdrawn and disappears from their app.`,
      run: () => staff.cancelChangeRequest(request._id),
      done: reload,
    });
  }

  function security(kind: "email" | "two_factor") {
    setEmail("");
    props.ask({
      title:
        kind === "email"
          ? t`Send a link for a new email`
          : t`Send a link to turn off two-factor`,
      summary:
        kind === "email"
          ? t`A link goes to ${handle()}'s current email. The new address is used only if they confirm within 24 hours.`
          : t`A link goes to ${handle()}'s current email. Two-factor goes off only if they confirm within 24 hours.`,
      fields: () => (
        <Show when={kind === "email"}>
          <Field>
            <span>
              <Trans>New email address</Trans>
            </span>
            <input
              type="email"
              dir="ltr"
              maxLength={254}
              data-testid="admin-security-email"
              value={email()}
              onInput={(e) => setEmail(e.currentTarget.value)}
            />
          </Field>
        </Show>
      ),
      fieldsReady: () => kind !== "email" || emailOk(),
      reason: true,
      run: (reason) =>
        staff.securityRequest(
          props.user.id,
          kind,
          reason,
          kind === "email" ? email().trim() : undefined,
        ),
      done: reload,
    });
  }

  const describe = (request: ChangeRequest) => {
    const parts: string[] = [];
    const c = request.changes;
    if (c.display_name)
      parts.push(`${fieldName("DisplayName")}: ${c.display_name}`);
    if (c.pronouns) parts.push(`${fieldName("Pronouns")}: ${c.pronouns}`);
    if (c.status_text)
      parts.push(`${fieldName("StatusText")}: ${c.status_text}`);
    if (c.bio) parts.push(fieldName("ProfileContent"));
    for (const field of c.remove ?? [])
      parts.push(t`remove ${fieldName(field)}`);
    if (request.email) parts.push(t`new email ${request.email}`);
    if (request.reset_totp) parts.push(t`two-factor off`);
    return parts.join(" · ");
  };

  return (
    <Box
      title={t`Changes they are asked to agree to`}
      testid="admin-user-change-requests"
      aside={
        <Show when={manage()}>
          <ActionButton testid="admin-change-request-new" onClick={ask}>
            <Trans>Ask for a change</Trans>
          </ActionButton>
        </Show>
      }
    >
      <Loaded data={list}>
        {(rows) => (
          <Show
            when={rows.length}
            fallback={
              <Muted>
                <Trans>Nothing was asked of them.</Trans>
              </Muted>
            }
          >
            <Rows>
              <For each={rows}>
                {(request) => (
                  <li>
                    <div data-testid="admin-change-request">
                      <span class="grow">
                        <strong>
                          <bdi>{describe(request)}</bdi>
                        </strong>
                        <br />
                        <small>
                          <bdi>{request.reason}</bdi> ·{" "}
                          <Ago ms={request.created_at} /> ·{" "}
                          <EntityLink
                            to={`users/${request.requested_by}`}
                            go={props.go}
                          >
                            {request.requested_by}
                          </EntityLink>
                        </small>
                      </span>
                      <Status
                        tone={
                          request.status === "Pending"
                            ? "warn"
                            : toneOf(request.status)
                        }
                      >
                        {statusName(request.status)}
                      </Status>
                      <Show when={manage() && request.status === "Pending"}>
                        <ActionButton
                          danger
                          testid="admin-change-request-cancel"
                          onClick={() => cancel(request)}
                        >
                          <Trans>Withdraw</Trans>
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
      <Show when={manage() && !props.user.bot}>
        <Muted>
          <Trans>
            Lost email or authenticator: send a link to their current email.
            Nothing changes until they confirm it.
          </Trans>
        </Muted>
        <Buttons>
          <ActionButton
            testid="admin-security-request-email"
            onClick={() => security("email")}
          >
            <Trans>Link for a new email</Trans>
          </ActionButton>
          <Show when={props.user.account?.mfa_enabled}>
            <ActionButton
              testid="admin-security-request-2fa"
              onClick={() => security("two_factor")}
            >
              <Trans>Link to turn off two-factor</Trans>
            </ActionButton>
          </Show>
        </Buttons>
      </Show>
    </Box>
  );
}

/**
 * Accounts of one person, linked so their violations count together
 * (`platform.reports.read` to see, `platform.reports.resolve` to link)
 */
export function UserLinks(
  props: SectionProps & {
    user: UserDetail;
    linked: string[] | undefined;
    ask: Ask;
    done: () => void;
  },
) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const [other, setOther] = createSignal("");
  const [note, setNote] = createSignal("");

  function link() {
    setOther("");
    setNote("");
    props.ask({
      title: t`Link another account`,
      summary: t`@${props.user.username} and the other account belong to one person: from now on their warnings and penalties count together.`,
      fields: () => (
        <>
          <Field>
            <span>
              <Trans>The other account (id)</Trans>
            </span>
            <input
              dir="ltr"
              maxLength={64}
              data-testid="admin-link-other"
              value={other()}
              onInput={(e) => setOther(e.currentTarget.value.trim())}
            />
          </Field>
          <Field>
            <span>
              <Trans>How you know (optional, for the team)</Trans>
            </span>
            <textarea
              dir="auto"
              rows={2}
              maxLength={300}
              value={note()}
              onInput={(e) => setNote(e.currentTarget.value)}
            />
          </Field>
        </>
      ),
      fieldsReady: () => other().length >= 10 && other() !== props.user.id,
      run: () => staff.linkUsers(props.user.id, other(), note().trim()),
      done: props.done,
    });
  }

  return (
    <Box
      title={t`Linked accounts`}
      testid="admin-user-links"
      aside={
        <Show when={can(props, "platform.reports.resolve") && !props.user.bot}>
          <ActionButton testid="admin-link-new" onClick={link}>
            <Trans>Link an account</Trans>
          </ActionButton>
        </Show>
      }
    >
      <Show
        when={props.linked?.length}
        fallback={
          <Muted>
            <Trans>No other account is linked to this one.</Trans>
          </Muted>
        }
      >
        <Rows>
          <For each={props.linked}>
            {(id) => (
              <li>
                <div>
                  <EntityLink to={`users/${id}`} go={props.go}>
                    {id}
                  </EntityLink>
                </div>
              </li>
            )}
          </For>
        </Rows>
      </Show>
    </Box>
  );
}

/** The owner's last step for a banned account: its servers and bots go */
export function DeleteOwned(
  props: SectionProps & { user: UserDetail; ask: Ask; done: () => void },
) {
  const { t } = useLingui();
  const staff = useStaff(props);
  return (
    <Box
      title={t`Owner: delete what they own`}
      tone="bad"
      testid="admin-user-delete-owned"
    >
      <Muted>
        <Trans>
          For a banned account: every server and bot it owns is deleted.
          Official ones are kept. This cannot be undone.
        </Trans>
      </Muted>
      <Buttons>
        <ActionButton
          danger
          testid="admin-user-delete-owned-go"
          onClick={() =>
            props.ask({
              title: t`Delete their servers and bots`,
              summary: t`Every server and bot @${props.user.username} owns is deleted for good. Official ones are kept.`,
              reason: true,
              run: (reason) => staff.deleteOwned(props.user.id, reason),
              done: props.done,
            })
          }
        >
          <Trans>Delete their servers and bots</Trans>
        </ActionButton>
      </Buttons>
    </Box>
  );
}

/** Accounts waiting for the deletion the team asked for (`users.pii.read`) */
export function Deletions(props: SectionProps) {
  const staff = useStaff(props);
  const [list] = useLoad(
    props,
    () => true,
    () => staff.deletions(),
  );
  return (
    <Loaded data={list}>
      {(rows) => (
        <Show
          when={rows.length}
          fallback={
            <Muted>
              <Trans>No account is waiting for deletion.</Trans>
            </Muted>
          }
        >
          <Rows data-testid="admin-deletions">
            <For each={rows}>
              {(row) => (
                <li>
                  <button
                    type="button"
                    data-testid="admin-deletion-row"
                    onClick={() => props.go?.(`users/${row.user_id}`)}
                  >
                    <span class="grow">
                      <strong>
                        <bdi>{row.username ?? row.user_id}</bdi>
                      </strong>
                      <br />
                      <small>
                        <Trans>
                          Deleted <Ago ms={row.after} />
                        </Trans>
                      </small>
                    </span>
                    <Status tone="bad">
                      <Trans>Scheduled</Trans>
                    </Status>
                  </button>
                </li>
              )}
            </For>
          </Rows>
        </Show>
      )}
    </Loaded>
  );
}
