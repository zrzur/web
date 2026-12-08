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
  can,
  num,
  useActions,
  useLoad,
  useStaff,
  when,
} from "./kit";
import { toneOf, useLabels, who } from "./labels";
import {
  Ago,
  Avatar,
  Box,
  Columns,
  CopyId,
  Facts,
  OutLink,
  Page,
  Table,
  TableBox,
} from "./page";
import { Field } from "./parts";
import {
  type BotDetail,
  type BotEdit,
  type BotRow,
  type SafetyCategory,
  type Verification,
  type VerificationEntry,
  PRIVILEGED_INTENTS,
} from "./staffApi";
import { CategoryField } from "./usersView";

export function BotMarks(props: { bot: BotRow }) {
  return (
    <>
      <Show when={props.bot.official}>
        <Status tone="good">
          <Trans>Official</Trans>
        </Status>
      </Show>
      <Show when={props.bot.verified}>
        <Status tone="info">
          <Trans>Verified</Trans>
        </Status>
      </Show>
      <Show when={props.bot.suspended}>
        <Status tone="bad">
          <Trans>Disabled</Trans>
        </Status>
      </Show>
      <Show when={props.bot.public}>
        <Status>
          <Trans>Public</Trans>
        </Status>
      </Show>
      <Show when={props.bot.discoverable}>
        <Status>
          <Trans>On Discover</Trans>
        </Status>
      </Show>
    </>
  );
}

/** The privileged intents, in words */
export function useIntentNames() {
  const { t } = useLingui();
  return (bits: number | undefined) => {
    const names: string[] = [];
    if ((bits ?? 0) & PRIVILEGED_INTENTS.message_content)
      names.push(t`Message content`);
    if ((bits ?? 0) & PRIVILEGED_INTENTS.members) names.push(t`Server members`);
    if ((bits ?? 0) & PRIVILEGED_INTENTS.presence) names.push(t`Presence`);
    return names.length ? names.join(" · ") : t`None`;
  };
}

const botName = (b: {
  display_name?: string | null;
  username: string | null;
  id: string;
}) => b.display_name || b.username || b.id;

/**
 * Bots: verification requests and every bot. A bot opens as its own page
 * (`/admin/bots/<id>`) with everything about it; the owner can change
 * every field from `/admin/bots/<id>/edit`. A verification request opens
 * as `/admin/bots/requests/<id>` with what the owner sent and the checks.
 */
export function BotsSection(props: SectionProps) {
  const { t } = useLingui();
  const [tab, setTab] = createSignal<"requests" | "all">(
    can(props, "platform.servers.read") ? "requests" : "all",
  );
  return (
    <Switch
      fallback={
        <Wrap data-testid="admin-bots">
          <Tabs
            value={tab()}
            onChange={(value) => setTab(() => value)}
            tabs={[
              { id: "requests", label: t`Verification requests` },
              { id: "all", label: t`All bots` },
            ]}
          />
          <Show when={tab() === "requests"} fallback={<AllBots {...props} />}>
            <Requests {...props} />
          </Show>
        </Wrap>
      }
    >
      <Match when={props.path?.[0] === "requests" && props.path?.[1]}>
        {(requestId) => <RequestPage {...props} requestId={requestId()} />}
      </Match>
      <Match when={props.path?.[1] === "edit" && props.path?.[0]}>
        {(botId) => <BotEditPage {...props} botId={botId()} />}
      </Match>
      <Match when={props.path?.[0]}>
        {(botId) => <BotPage {...props} botId={botId()} />}
      </Match>
    </Switch>
  );
}

// ------------------------------------------------------------- requests

const [requestStatus, setRequestStatus] = createSignal("Pending");

function Requests(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const [list] = useLoad(props, requestStatus, (s) => staff.verifications(s));

  return (
    <>
      <Filters>
        <FloatingSelect
          data-testid="admin-bot-request-status"
          value={requestStatus()}
          onChange={(e) => setRequestStatus(e.currentTarget.value)}
        >
          <MenuItem value="Pending">{t`Waiting`}</MenuItem>
          <MenuItem value="ChangesRequested">{t`Changes asked for`}</MenuItem>
          <MenuItem value="Approved">{t`Approved`}</MenuItem>
          <MenuItem value="Denied">{t`Refused`}</MenuItem>
          <MenuItem value="all">{t`All`}</MenuItem>
        </FloatingSelect>
      </Filters>
      <Loaded data={list}>
        {(rows) => (
          <Show
            when={rows.length}
            fallback={
              <Muted>
                <Trans>No requests here.</Trans>
              </Muted>
            }
          >
            <TableBox>
              <Table>
                <thead>
                  <tr>
                    <th>{t`Bot`}</th>
                    <th>{t`Owner`}</th>
                    <th>{t`In servers`}</th>
                    <th>{t`Privacy policy`}</th>
                    <th>{t`Terms`}</th>
                    <th>{t`Status`}</th>
                    <th>{t`Sent`}</th>
                  </tr>
                </thead>
                <tbody>
                  <For each={rows}>
                    {(entry) => (
                      <tr
                        data-testid="admin-bot-request"
                        data-unread={
                          entry.status === "Pending" ? "" : undefined
                        }
                        onClick={() => props.go?.(`bots/requests/${entry.id}`)}
                      >
                        <td>
                          <div class="main">
                            <bdi>{entry.bot?.username ?? entry.bot_id}</bdi>
                          </div>
                        </td>
                        <td>
                          <bdi>
                            {who(entry.bot?.owner_username, entry.owner_id)}
                          </bdi>
                        </td>
                        <td>{num(entry.servers)}</td>
                        <td>
                          <Present value={entry.privacy_policy_url} />
                        </td>
                        <td>
                          <Present value={entry.terms_of_service_url} />
                        </td>
                        <td>
                          <Status tone={toneOf(entry.status)}>
                            {L.review(entry.status)}
                          </Status>
                        </td>
                        <td class="sub">
                          <Ago ms={entry.created_at} />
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
    </>
  );
}

function Present(props: { value: string | null | undefined }) {
  return (
    <Show
      when={props.value}
      fallback={
        <Status tone="bad">
          <Trans>Missing</Trans>
        </Status>
      }
    >
      <Status tone="good">
        <Trans>Given</Trans>
      </Status>
    </Show>
  );
}

function RequestPage(props: SectionProps & { requestId: string }) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const intents = useIntentNames();
  const actions = useActions(props);
  const [note, setNote] = createSignal("");
  const [checks, setChecks] = createSignal<Record<string, boolean>>({});

  const [entry, reload] = useLoad(
    props,
    () => props.requestId,
    async (requestId) => {
      const all = await staff.verifications("all");
      const found = all.find((x) => x.id === requestId);
      if (!found) throw { type: "NotFound" };
      return found;
    },
  );
  const [bot] = useLoad(
    props,
    () => entry.latest?.bot_id,
    (botId) => staff.bot(botId as string),
  );

  const CHECKS = () => [
    {
      id: "privacy",
      label: t`The privacy policy opens and says what the bot keeps and for how long`,
    },
    { id: "terms", label: t`The terms open and are the bot's own` },
    {
      id: "description",
      label: t`The description says clearly what the bot does`,
    },
    {
      id: "intents",
      label: t`Every privileged intent it asks for is needed for what it does`,
    },
    { id: "owner", label: t`The owner's account is in good standing` },
  ];
  const allChecked = () => CHECKS().every((c) => checks()[c.id]);

  function decide(
    item: VerificationEntry,
    choice: "approve" | "changes" | "refuse",
  ) {
    setNote("");
    const name = item.bot?.username ?? item.bot_id;
    actions.ask({
      title:
        choice === "approve"
          ? t`Verify the bot`
          : choice === "changes"
            ? t`Ask for changes`
            : t`Refuse the request`,
      summary:
        choice === "approve"
          ? t`Verify ${name}`
          : choice === "changes"
            ? t`Ask the owner of ${name} for changes`
            : t`Refuse verification for ${name}`,
      fields: () => (
        <Field>
          <span>
            {choice === "approve"
              ? t`A note for the owner (optional)`
              : t`What the owner should know (3 to 300 characters)`}
          </span>
          <textarea
            data-testid="admin-bot-note"
            rows={3}
            maxLength={300}
            value={note()}
            onInput={(e) => setNote(e.currentTarget.value)}
          />
        </Field>
      ),
      fieldsReady: () => {
        const n = note().trim();
        return choice === "approve"
          ? n.length === 0 || n.length >= 3
          : n.length >= 3;
      },
      run: () =>
        staff.decideVerification(
          item.id,
          choice === "approve",
          choice === "changes",
          note().trim(),
        ),
      done: reload,
    });
  }

  return (
    <Loaded data={entry}>
      {(item) => (
        <Page
          testid="admin-bot-request-page"
          back={{ label: t`Bots`, onClick: () => props.go?.("bots") }}
          picture={
            <Avatar
              size={56}
              square
              name={item.bot?.username}
              src={
                bot.latest?.avatar
                  ? `${props.files}/avatars/${bot.latest.avatar}`
                  : undefined
              }
            />
          }
          title={
            <>
              <Trans>Verification request</Trans>:{" "}
              <bdi>{item.bot?.username ?? item.bot_id}</bdi>
            </>
          }
          subtitle={
            <>
              <Status tone={toneOf(item.status)}>
                {L.review(item.status)}
              </Status>
              <span>
                <Trans>Sent</Trans> <Ago ms={item.created_at} />
              </span>
              <Show when={item.updated_at}>
                <span>
                  <Trans>Changed</Trans> <Ago ms={item.updated_at!} />
                </span>
              </Show>
              <CopyId id={item.id} />
            </>
          }
        >
          <actions.Done />
          <Columns>
            <div>
              <Box title={t`What the owner wrote`}>
                <Quote dir="auto">{item.statement}</Quote>
              </Box>
              <Box title={t`Links the owner gave`}>
                <Facts
                  rows={[
                    [
                      t`Privacy policy`,
                      <OutLink href={item.privacy_policy_url} />,
                    ],
                    [
                      t`Terms of service`,
                      <OutLink href={item.terms_of_service_url} />,
                    ],
                    [t`Website`, <OutLink href={item.website} />],
                    [t`Support`, <OutLink href={item.support} />],
                  ]}
                />
                <Muted>
                  <Trans>
                    Links open in a new tab, without telling the site where you
                    came from.
                  </Trans>
                </Muted>
              </Box>
              <Box title={t`Privileged intents asked for`}>
                <p>{intents(item.intents)}</p>
              </Box>
              <Show when={bot.latest}>
                {(b) => <BotProfile bot={b()} files={props.files} />}
              </Show>
              <Show
                when={
                  item.status === "Pending" &&
                  can(props, "platform.reviews.bots")
                }
              >
                <Box
                  title={t`Before you decide`}
                  tone={allChecked() ? "good" : "warn"}
                  testid="admin-bot-checks"
                >
                  <CheckList>
                    <For each={CHECKS()}>
                      {(c) => (
                        <label>
                          <input
                            type="checkbox"
                            data-testid={`admin-bot-check-${c.id}`}
                            checked={!!checks()[c.id]}
                            onChange={(e) =>
                              setChecks({
                                ...checks(),
                                [c.id]: e.currentTarget.checked,
                              })
                            }
                          />
                          <span>{c.label}</span>
                        </label>
                      )}
                    </For>
                  </CheckList>
                  <Buttons>
                    <ActionButton
                      primary
                      testid="admin-bot-approve"
                      disabled={!allChecked()}
                      onClick={() => decide(item, "approve")}
                    >
                      <Trans>Verify</Trans>
                    </ActionButton>
                    <ActionButton onClick={() => decide(item, "changes")}>
                      <Trans>Ask for changes</Trans>
                    </ActionButton>
                    <ActionButton danger onClick={() => decide(item, "refuse")}>
                      <Trans>Refuse</Trans>
                    </ActionButton>
                  </Buttons>
                  <Show when={!allChecked()}>
                    <Muted>
                      <Trans>
                        Tick every check to verify. Asking for changes or
                        refusing needs no ticks.
                      </Trans>
                    </Muted>
                  </Show>
                </Box>
              </Show>
              <Show when={item.decision_note}>
                <Box title={t`Decision note`}>
                  <p dir="auto">{item.decision_note}</p>
                  <Muted>
                    {when(item.decided_at)} · <bdi>{item.decided_by}</bdi>
                  </Muted>
                </Box>
              </Show>
            </div>
            <div>
              <Box title={t`The bot`}>
                <Facts
                  rows={[
                    [t`Bot id`, <CopyId id={item.bot_id} />],
                    [
                      t`Owner`,
                      <bdi>{who(item.bot?.owner_username, item.owner_id)}</bdi>,
                    ],
                    [t`In servers`, num(item.servers)],
                    [
                      t`Made`,
                      bot.latest?.created_at ? (
                        <Ago ms={bot.latest.created_at} />
                      ) : null,
                    ],
                    [
                      t`Reports about it`,
                      bot.latest?.reports_about !== undefined
                        ? num(bot.latest.reports_about)
                        : null,
                    ],
                  ]}
                />
                <Buttons>
                  <ActionButton
                    onClick={() => props.go?.(`bots/${item.bot_id}`)}
                  >
                    <Trans>Open the bot</Trans>
                  </ActionButton>
                  <Show when={can(props, "platform.users.read")}>
                    <ActionButton
                      onClick={() => props.go?.(`users/${item.owner_id}`)}
                    >
                      <Trans>Open the owner</Trans>
                    </ActionButton>
                  </Show>
                </Buttons>
              </Box>
              <Show when={(bot.latest?.verifications.length ?? 0) > 1}>
                <Box title={t`Earlier requests`}>
                  <History
                    list={bot.latest!.verifications.filter(
                      (v) => v.id !== item.id,
                    )}
                  />
                </Box>
              </Show>
            </div>
          </Columns>
          <actions.Dialog />
        </Page>
      )}
    </Loaded>
  );
}

function History(props: { list: Verification[] }) {
  const L = useLabels();
  return (
    <HistoryList>
      <For each={props.list}>
        {(v) => (
          <li>
            <Status tone={toneOf(v.status)}>{L.review(v.status)}</Status>
            <Ago ms={v.created_at} />
            <Show when={v.decision_note}>
              <p dir="auto">{v.decision_note}</p>
            </Show>
          </li>
        )}
      </For>
    </HistoryList>
  );
}

/** The bot as people see it: banner, picture, name, description, commands */
export function BotProfile(props: { bot: BotDetail; files?: string }) {
  const { t } = useLingui();
  return (
    <Box title={t`Its profile`} testid="admin-bot-profile">
      <Profile>
        <div
          class="banner"
          style={
            props.bot.banner && props.files
              ? {
                  "background-image": `url("${props.files}/backgrounds/${encodeURIComponent(props.bot.banner)}")`,
                }
              : undefined
          }
        />
        <div class="who">
          <Avatar
            size={64}
            name={botName(props.bot)}
            src={
              props.bot.avatar && props.files
                ? `${props.files}/avatars/${encodeURIComponent(props.bot.avatar)}`
                : undefined
            }
          />
          <div>
            <strong>
              <bdi>{botName(props.bot)}</bdi>
            </strong>
            <small>
              <bdi>
                {props.bot.username}#{props.bot.discriminator}
              </bdi>
            </small>
          </div>
        </div>
        <Show
          when={props.bot.description}
          fallback={
            <Muted>
              <Trans>No description.</Trans>
            </Muted>
          }
        >
          <p class="desc" dir="auto">
            {props.bot.description}
          </p>
        </Show>
      </Profile>
      <Show when={props.bot.commands?.length}>
        <h3 class="sub">
          <Trans>Commands ({num(props.bot.commands!.length)})</Trans>
        </h3>
        <Commands>
          <For each={props.bot.commands}>
            {(c) => (
              <li>
                <code>/{c.name}</code>
                <span dir="auto">{c.description}</span>
              </li>
            )}
          </For>
        </Commands>
      </Show>
    </Box>
  );
}

// ------------------------------------------------------------- all bots

const [botSearch, setBotSearch] = createSignal("");

function AllBots(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const [list] = useLoad(
    props,
    () => ({ q: botSearch() }),
    (s) => staff.bots(s.q || undefined),
  );
  return (
    <>
      <Filters>
        <SearchBox
          onSubmit={(event) => {
            event.preventDefault();
            const input = event.currentTarget.elements.namedItem(
              "q",
            ) as HTMLInputElement;
            setBotSearch(input.value.trim());
          }}
        >
          <input
            name="q"
            type="search"
            maxLength={100}
            value={botSearch()}
            data-testid="admin-search"
            placeholder={t`Bot name, bot id or owner id`}
            onInput={(e) => !e.currentTarget.value && setBotSearch("")}
          />
        </SearchBox>
      </Filters>
      <Loaded data={list}>
        {(rows) => (
          <Show
            when={rows.length}
            fallback={
              <Muted>
                <Trans>No bot found.</Trans>
              </Muted>
            }
          >
            <TableBox>
              <Table>
                <thead>
                  <tr>
                    <th>{t`Bot`}</th>
                    <th>{t`Owner`}</th>
                    <th>{t`Marks`}</th>
                  </tr>
                </thead>
                <tbody>
                  <For each={rows}>
                    {(row) => (
                      <tr
                        data-testid="admin-bot-row"
                        onClick={() => props.go?.(`bots/${row.id}`)}
                      >
                        <td>
                          <div class="main">
                            <bdi>{row.username ?? row.id}</bdi>
                          </div>
                          <div class="sub">
                            <bdi>{row.id}</bdi>
                          </div>
                        </td>
                        <td>
                          <bdi>{who(row.owner_username, row.owner_id)}</bdi>
                        </td>
                        <td>
                          <Marks>
                            <BotMarks bot={row} />
                          </Marks>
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
    </>
  );
}

// ------------------------------------------------------------- one bot

function BotPage(props: SectionProps & { botId: string }) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const intents = useIntentNames();
  const actions = useActions(props);
  const [bot, reload] = useLoad(
    props,
    () => props.botId,
    (botId) => staff.bot(botId),
  );
  const [category, setCategory] = createSignal<SafetyCategory>("BotAbuse");
  const [publicReason, setPublicReason] = createSignal("");

  function disable(b: BotDetail) {
    setCategory("BotAbuse");
    setPublicReason("");
    actions.ask({
      title: t`Disable the bot`,
      summary: t`Disable ${b.username ?? b.id}. A case is opened and the owner can appeal.`,
      fields: () => (
        <>
          <CategoryField value={category()} onChange={setCategory} />
          <Field>
            <span>
              <Trans>Reason the owner reads</Trans>
            </span>
            <textarea
              rows={3}
              maxLength={300}
              value={publicReason()}
              onInput={(e) => setPublicReason(e.currentTarget.value)}
            />
          </Field>
        </>
      ),
      fieldsReady: () => publicReason().trim().length >= 3,
      run: () => staff.disableBot(b.id, category(), publicReason().trim()),
      done: reload,
    });
  }

  function simple(b: BotDetail, kind: "unverify" | "delete") {
    actions.ask({
      title:
        kind === "unverify" ? t`Take the Verified mark` : t`Delete the bot`,
      summary: `${kind === "unverify" ? t`Take the Verified mark` : t`Delete the bot`}: ${b.username ?? b.id}`,
      reason: true,
      run: (reason) =>
        kind === "unverify"
          ? staff.unverifyBot(b.id, reason)
          : staff.deleteBot(b.id, reason),
      done: () => (kind === "delete" ? props.go?.("bots") : reload()),
    });
  }

  const perms = (bits: number | null | undefined) =>
    bits === null || bits === undefined ? null : `0x${bits.toString(16)}`;

  return (
    <Loaded data={bot}>
      {(b) => (
        <Page
          testid="admin-bot"
          back={{ label: t`Bots`, onClick: () => props.go?.("bots") }}
          picture={
            <Avatar
              size={56}
              name={botName(b)}
              src={
                b.avatar && props.files
                  ? `${props.files}/avatars/${encodeURIComponent(b.avatar)}`
                  : undefined
              }
            />
          }
          title={<bdi>{botName(b)}</bdi>}
          subtitle={
            <>
              <CopyId id={b.id} />
              <BotMarks bot={b} />
            </>
          }
          actions={
            <>
              <Show when={props.owner}>
                <ActionButton
                  primary
                  testid="admin-bot-edit"
                  onClick={() => props.go?.(`bots/${b.id}/edit`)}
                >
                  <Trans>Change the bot</Trans>
                </ActionButton>
              </Show>
              <Show
                when={can(props, "platform.servers.restrict") && b.verified}
              >
                <ActionButton onClick={() => simple(b, "unverify")}>
                  <Trans>Take the Verified mark</Trans>
                </ActionButton>
              </Show>
              <Show
                when={can(props, "platform.reports.resolve") && !b.suspended}
              >
                <ActionButton
                  testid="admin-bot-disable"
                  danger
                  onClick={() => disable(b)}
                >
                  <Trans>Disable</Trans>
                </ActionButton>
              </Show>
              <Show when={props.owner && !b.official}>
                <ActionButton danger onClick={() => simple(b, "delete")}>
                  <Trans>Delete the bot</Trans>
                </ActionButton>
              </Show>
            </>
          }
        >
          <actions.Done />
          <Columns>
            <div>
              <BotProfile bot={b} files={props.files} />
              <Box title={t`Links`}>
                <Facts
                  rows={[
                    [t`Website`, <OutLink href={b.website_url} />],
                    [t`Support`, <OutLink href={b.support_url} />],
                    [
                      t`Privacy policy`,
                      <OutLink href={b.privacy_policy_url} />,
                    ],
                    [
                      t`Terms of service`,
                      <OutLink href={b.terms_of_service_url} />,
                    ],
                    [
                      t`Interactions address`,
                      <OutLink
                        href={b.interactions_endpoint ?? b.interactions_url}
                      />,
                    ],
                  ]}
                />
              </Box>
              <Box title={t`Verification requests`}>
                <Show
                  when={b.verifications.length}
                  fallback={
                    <Muted>
                      <Trans>It never asked to be verified.</Trans>
                    </Muted>
                  }
                >
                  <History list={b.verifications} />
                </Show>
              </Box>
            </div>
            <div>
              <Box title={t`Facts`}>
                <Facts
                  rows={[
                    [t`Owner`, <bdi>{who(b.owner_username, b.owner_id)}</bdi>],
                    [t`In servers`, num(b.servers)],
                    [t`Made`, b.created_at ? <Ago ms={b.created_at} /> : null],
                    [t`Anyone may add it`, b.public ? t`Yes` : t`No`],
                    [t`On Discover`, b.discoverable ? t`Yes` : t`No`],
                    [t`Shows its maker`, b.show_creator ? t`Yes` : t`No`],
                    [t`Analytics`, b.analytics ? t`On` : t`Off`],
                    [t`Permissions it asks for`, perms(b.default_permissions)],
                    [t`Intents turned on`, intents(b.privileged_intents)],
                    [t`Intents approved`, intents(b.approved_intents)],
                    [
                      t`Reports about it`,
                      b.reports_about !== undefined
                        ? num(b.reports_about)
                        : null,
                    ],
                  ]}
                />
                <Show when={can(props, "platform.users.read")}>
                  <Buttons>
                    <ActionButton
                      onClick={() => props.go?.(`users/${b.owner_id}`)}
                    >
                      <Trans>Open the owner</Trans>
                    </ActionButton>
                  </Buttons>
                </Show>
              </Box>
            </div>
          </Columns>
          <actions.Dialog />
        </Page>
      )}
    </Loaded>
  );
}

// ------------------------------------------------------- owner's change

function BotEditPage(props: SectionProps & { botId: string }) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const actions = useActions(props);
  const [bot] = useLoad(
    props,
    () => props.botId,
    (botId) => staff.bot(botId),
  );
  const [draft, setDraft] = createSignal<BotEdit>({});

  const field = (key: keyof BotEdit, original: string | null | undefined) => ({
    value: (draft()[key] as string | undefined) ?? original ?? "",
    onInput: (
      e: InputEvent & { currentTarget: HTMLInputElement | HTMLTextAreaElement },
    ) => setDraft({ ...draft(), [key]: e.currentTarget.value }),
  });

  /** Only what differs from the bot as it is */
  function changes(b: BotDetail): BotEdit {
    const d = draft();
    const out: BotEdit = {};
    const text = (key: keyof BotEdit, now: string | null | undefined) => {
      const next = d[key] as string | undefined;
      if (next !== undefined && next.trim() !== (now ?? ""))
        (out as Record<string, unknown>)[key] = next.trim();
    };
    text("display_name", b.display_name);
    text("description", b.description);
    text("website_url", b.website_url);
    text("support_url", b.support_url);
    text("privacy_policy_url", b.privacy_policy_url);
    text("terms_of_service_url", b.terms_of_service_url);
    if (d.public !== undefined && d.public !== b.public) out.public = d.public;
    if (d.discoverable !== undefined && d.discoverable !== b.discoverable)
      out.discoverable = d.discoverable;
    if (
      d.approved_intents !== undefined &&
      d.approved_intents !== (b.approved_intents ?? 0)
    )
      out.approved_intents = d.approved_intents;
    if (d.analytics !== undefined && d.analytics !== !!b.analytics)
      out.analytics = d.analytics;
    if (d.show_creator !== undefined && d.show_creator !== !!b.show_creator)
      out.show_creator = d.show_creator;
    const bits = permBits();
    if (
      bits !== undefined &&
      bits !== null &&
      bits !== (b.default_permissions ?? null)
    )
      out.default_permissions = bits;
    if (d.clear_interactions_endpoint && b.interactions_endpoint)
      out.clear_interactions_endpoint = true;
    if (d.reset_token) out.reset_token = true;
    return out;
  }

  // the permission bits as typed: a number or 0x… (undefined: untouched,
  // null: not a number)
  const [permText, setPermText] = createSignal<string>();
  const permBits = () => {
    const text = permText()?.trim();
    if (text === undefined) return undefined;
    const value = /^0x[0-9a-f]+$/i.test(text)
      ? parseInt(text.slice(2), 16)
      : /^\d+$/.test(text)
        ? Number(text)
        : NaN;
    return Number.isSafeInteger(value) ? value : null;
  };

  const urlOk = (v: string | undefined) =>
    v === undefined ||
    v.trim() === "" ||
    /^https:\/\/\S{1,248}$/.test(v.trim());
  const valid = () => {
    const d = draft();
    return (
      (d.display_name ?? "").length <= 32 &&
      (d.description ?? "").length <= 2000 &&
      urlOk(d.website_url) &&
      urlOk(d.support_url) &&
      urlOk(d.privacy_policy_url) &&
      urlOk(d.terms_of_service_url) &&
      permBits() !== null
    );
  };

  function save(b: BotDetail) {
    const edit = changes(b);
    const names = Object.keys(edit).join(", ");
    actions.ask({
      title: t`Change the bot`,
      summary: t`Change ${botName(b)}: ${names}`,
      reason: true,
      run: (reason) => staff.editBot(b.id, reason, edit),
      done: () => {
        setDraft({});
        setPermText(undefined);
        props.go?.(`bots/${b.id}`);
      },
    });
  }

  const intentBox = (b: BotDetail, bit: number, label: string) => {
    const now = () => draft().approved_intents ?? b.approved_intents ?? 0;
    return (
      <label>
        <input
          type="checkbox"
          checked={(now() & bit) !== 0}
          onChange={(e) =>
            setDraft({
              ...draft(),
              approved_intents: e.currentTarget.checked
                ? now() | bit
                : now() & ~bit,
            })
          }
        />
        <span>{label}</span>
      </label>
    );
  };

  return (
    <Show
      when={props.owner}
      fallback={
        <Muted>
          <Trans>Only the owner and the founder change bots.</Trans>
        </Muted>
      }
    >
      <Loaded data={bot}>
        {(b) => (
          <Page
            testid="admin-bot-edit-page"
            back={{
              label: botName(b),
              onClick: () => props.go?.(`bots/${b.id}`),
            }}
            title={
              <>
                <Trans>Change the bot</Trans>: <bdi>{botName(b)}</bdi>
              </>
            }
            subtitle={
              <Trans>
                Every change is written to the audit log with your reason. The
                bot's owner sees the new values at once.
              </Trans>
            }
            actions={
              <>
                <ActionButton onClick={() => props.go?.(`bots/${b.id}`)}>
                  <Trans>Cancel</Trans>
                </ActionButton>
                <ActionButton
                  primary
                  testid="admin-bot-save"
                  disabled={
                    !Object.keys(changes(b)).length ||
                    !valid() ||
                    actions.busy()
                  }
                  onClick={() => save(b)}
                >
                  <Trans>Save the changes</Trans>
                </ActionButton>
              </>
            }
          >
            <Columns>
              <div>
                <Box title={t`Profile`}>
                  <Field>
                    <span>
                      <Trans>
                        Display name (up to 32; empty uses the username)
                      </Trans>
                    </span>
                    <input
                      data-testid="admin-bot-edit-name"
                      maxLength={32}
                      {...field("display_name", b.display_name)}
                    />
                  </Field>
                  <Field>
                    <span>
                      <Trans>Description (up to 2000)</Trans>
                    </span>
                    <textarea
                      data-testid="admin-bot-edit-description"
                      dir="auto"
                      rows={6}
                      maxLength={2000}
                      {...field("description", b.description)}
                    />
                  </Field>
                </Box>
                <Box title={t`Links (https only; empty removes it)`}>
                  <Field>
                    <span>{t`Website`}</span>
                    <input
                      dir="ltr"
                      maxLength={256}
                      {...field("website_url", b.website_url)}
                    />
                  </Field>
                  <Field>
                    <span>{t`Support`}</span>
                    <input
                      dir="ltr"
                      maxLength={256}
                      {...field("support_url", b.support_url)}
                    />
                  </Field>
                  <Field>
                    <span>{t`Privacy policy`}</span>
                    <input
                      dir="ltr"
                      maxLength={256}
                      {...field("privacy_policy_url", b.privacy_policy_url)}
                    />
                  </Field>
                  <Field>
                    <span>{t`Terms of service`}</span>
                    <input
                      dir="ltr"
                      maxLength={256}
                      {...field("terms_of_service_url", b.terms_of_service_url)}
                    />
                  </Field>
                  <Show when={!valid()}>
                    <Muted>
                      <Trans>
                        A link must start with https:// and have no spaces.
                      </Trans>
                    </Muted>
                  </Show>
                </Box>
              </div>
              <div>
                <Box title={t`Who may use it`}>
                  <CheckList>
                    <label>
                      <input
                        type="checkbox"
                        checked={draft().public ?? b.public}
                        onChange={(e) =>
                          setDraft({
                            ...draft(),
                            public: e.currentTarget.checked,
                          })
                        }
                      />
                      <span>{t`Anyone may add it to a server`}</span>
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={draft().discoverable ?? b.discoverable}
                        onChange={(e) =>
                          setDraft({
                            ...draft(),
                            discoverable: e.currentTarget.checked,
                          })
                        }
                      />
                      <span>{t`Listed on Discover`}</span>
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        data-testid="admin-bot-show-creator"
                        checked={draft().show_creator ?? !!b.show_creator}
                        onChange={(e) =>
                          setDraft({
                            ...draft(),
                            show_creator: e.currentTarget.checked,
                          })
                        }
                      />
                      <span>{t`Its page names who made it`}</span>
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={draft().analytics ?? !!b.analytics}
                        onChange={(e) =>
                          setDraft({
                            ...draft(),
                            analytics: e.currentTarget.checked,
                          })
                        }
                      />
                      <span>{t`Analytics on`}</span>
                    </label>
                  </CheckList>
                  <Field>
                    <span>{t`Permissions it asks for (a number or 0x…)`}</span>
                    <input
                      dir="ltr"
                      data-testid="admin-bot-permissions"
                      maxLength={24}
                      value={
                        permText() ??
                        (b.default_permissions === null ||
                        b.default_permissions === undefined
                          ? ""
                          : `0x${b.default_permissions.toString(16)}`)
                      }
                      onInput={(e) => setPermText(e.currentTarget.value)}
                    />
                  </Field>
                  <Show when={permBits() === null}>
                    <Muted>
                      <Trans>Write a whole number, or 0x and hex digits.</Trans>
                    </Muted>
                  </Show>
                </Box>
                <Box title={t`Connection`} tone="warn">
                  <CheckList>
                    <Show when={b.interactions_endpoint}>
                      <label>
                        <input
                          type="checkbox"
                          checked={!!draft().clear_interactions_endpoint}
                          onChange={(e) =>
                            setDraft({
                              ...draft(),
                              clear_interactions_endpoint:
                                e.currentTarget.checked,
                            })
                          }
                        />
                        <span>
                          {t`Stop sending its interactions to`}{" "}
                          <bdi dir="ltr">{b.interactions_endpoint}</bdi>
                        </span>
                      </label>
                    </Show>
                    <label>
                      <input
                        type="checkbox"
                        data-testid="admin-bot-reset-token"
                        checked={!!draft().reset_token}
                        onChange={(e) =>
                          setDraft({
                            ...draft(),
                            reset_token: e.currentTarget.checked,
                          })
                        }
                      />
                      <span>{t`Make a new token (the old one stops working at once)`}</span>
                    </label>
                  </CheckList>
                  <Muted>
                    <Trans>
                      For a leaked token: the owner sees the new one in their
                      bot settings.
                    </Trans>
                  </Muted>
                </Box>
                <Box title={t`Approved privileged intents`}>
                  <CheckList>
                    {intentBox(
                      b,
                      PRIVILEGED_INTENTS.message_content,
                      t`Message content`,
                    )}
                    {intentBox(
                      b,
                      PRIVILEGED_INTENTS.members,
                      t`Server members`,
                    )}
                    {intentBox(b, PRIVILEGED_INTENTS.presence, t`Presence`)}
                  </CheckList>
                  <Muted>
                    <Trans>
                      Past the limit of servers for unverified bots, only
                      approved intents stay on.
                    </Trans>
                  </Muted>
                </Box>
              </div>
            </Columns>
            <actions.Dialog />
          </Page>
        )}
      </Loaded>
    </Show>
  );
}

// ------------------------------------------------------------------ looks

const Wrap = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "14px" },
});

const Quote = styled("p", {
  base: {
    whiteSpace: "pre-wrap",
    unicodeBidi: "plaintext",
    // a value in another script stays on the page's side
    textAlign: "left",
    "&:dir(rtl)": { textAlign: "right" },
    overflowWrap: "anywhere",
    padding: "12px 14px",
    borderRadius: "10px",
    background: "var(--z-bg-raised)",
    borderInlineStart: "3px solid var(--z-border-subtle)",
    color: "var(--z-fg-primary)",
  },
});

export const CheckList = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    "& label": {
      display: "flex",
      alignItems: "flex-start",
      gap: "10px",
      cursor: "pointer",
      lineHeight: 1.45,
    },
    "& input": {
      marginTop: "3px",
      width: "16px",
      height: "16px",
      accentColor: "var(--z-status-success)",
    },
  },
});

const HistoryList = styled("ul", {
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    "& li": {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "8px",
      fontSize: "13px",
      color: "var(--z-fg-muted)",
    },
    "& p": { width: "100%", color: "var(--z-fg-secondary)" },
  },
});

export const Profile = styled("div", {
  base: {
    borderRadius: "12px",
    overflow: "hidden",
    background: "var(--z-bg-raised)",
    "& .banner": {
      height: "110px",
      background: "linear-gradient(135deg, #3B2F63, #1F2A44)",
      backgroundSize: "cover",
      backgroundPosition: "center",
    },
    "& .who": {
      display: "flex",
      alignItems: "flex-end",
      gap: "12px",
      padding: "0 16px",
      marginTop: "-32px",
      "& > span": { border: "4px solid var(--z-bg-raised)" },
      "& div": {
        display: "flex",
        flexDirection: "column",
        paddingBottom: "4px",
      },
      "& small": { color: "var(--z-fg-muted)" },
    },
    "& .desc": {
      padding: "12px 16px 16px",
      whiteSpace: "pre-wrap",
      unicodeBidi: "plaintext",
      // a value in another script stays on the page's side
      textAlign: "left",
      "&:dir(rtl)": { textAlign: "right" },
      overflowWrap: "anywhere",
      color: "var(--z-fg-primary)",
    },
    "& > p": { padding: "12px 16px 16px" },
  },
});

const Commands = styled("ul", {
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    maxHeight: "320px",
    overflowY: "auto",
    "& li": {
      display: "flex",
      gap: "10px",
      alignItems: "baseline",
      fontSize: "13px",
      "& code": { color: "#93C5FD", whiteSpace: "nowrap" },
      "& span": { color: "var(--z-fg-secondary)" },
    },
  },
});

const Marks = styled("span", {
  base: { display: "inline-flex", flexWrap: "wrap", gap: "4px" },
});

const SearchBox = styled("form", {
  base: {
    flex: 1,
    display: "flex",
    "& input": {
      flex: 1,
      padding: "9px 12px",
      borderRadius: "10px",
      border: "1px solid var(--z-border-subtle)",
      background: "var(--z-bg-raised)",
      color: "var(--z-fg-primary)",
      outline: "none",
      _focusVisible: { borderColor: "var(--z-focus)" },
    },
  },
});
