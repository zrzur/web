import { For, Show, createSignal } from "solid-js";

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
  Search,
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
import { toneOf, useLabels, who } from "./labels";
import { Card, Field } from "./parts";
import type {
  BotDetail,
  BotRow,
  SafetyCategory,
  VerificationEntry,
} from "./staffApi";
import { CategoryField } from "./usersView";

function BotMarks(props: { bot: BotRow }) {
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
    </>
  );
}

/** Bots: verification requests, and every bot */
export function BotsSection(props: SectionProps) {
  const { t } = useLingui();
  const [tab, setTab] = createSignal<"requests" | "all">(
    can(props, "platform.servers.read") ? "requests" : "all",
  );
  return (
    <Stack data-testid="admin-bots">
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
    </Stack>
  );
}

function Requests(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const L = useLabels();
  const actions = useActions(props);
  const [status, setStatus] = createSignal("Pending");
  const [list, reload] = useLoad(props, status, (s) => staff.verifications(s));
  const [note, setNote] = createSignal("");

  function decide(
    entry: VerificationEntry,
    choice: "approve" | "changes" | "refuse",
  ) {
    setNote("");
    const name = entry.bot?.username ?? entry.bot_id;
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
          entry.id,
          choice === "approve",
          choice === "changes",
          note().trim(),
        ),
      done: reload,
    });
  }

  return (
    <Stack>
      <select
        value={status()}
        onChange={(e) => setStatus(e.currentTarget.value)}
        style={{ "max-width": "240px" }}
      >
        <option value="Pending">{t`Waiting`}</option>
        <option value="ChangesRequested">{t`Changes asked for`}</option>
        <option value="Approved">{t`Approved`}</option>
        <option value="Denied">{t`Refused`}</option>
        <option value="all">{t`All`}</option>
      </select>
      <actions.Done />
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
            <For each={rows}>
              {(entry) => (
                <Card data-testid="admin-bot-request">
                  <h3>
                    {entry.bot?.username ?? entry.bot_id}{" "}
                    <Status tone={toneOf(entry.status)}>
                      {L.review(entry.status)}
                    </Status>
                  </h3>
                  <p>{entry.statement}</p>
                  <Facts>
                    <dt>
                      <Trans>Owner</Trans>
                    </dt>
                    <dd>{who(entry.bot?.owner_username, entry.owner_id)}</dd>
                    <dt>
                      <Trans>In servers</Trans>
                    </dt>
                    <dd>{entry.servers}</dd>
                    <Show when={entry.website}>
                      <dt>
                        <Trans>Website</Trans>
                      </dt>
                      <dd>{entry.website}</dd>
                    </Show>
                    <Show when={entry.privacy_policy_url}>
                      <dt>
                        <Trans>Privacy policy</Trans>
                      </dt>
                      <dd>{entry.privacy_policy_url}</dd>
                    </Show>
                    <Show when={entry.terms_of_service_url}>
                      <dt>
                        <Trans>Terms</Trans>
                      </dt>
                      <dd>{entry.terms_of_service_url}</dd>
                    </Show>
                    <dt>
                      <Trans>Sent</Trans>
                    </dt>
                    <dd>{when(entry.created_at)}</dd>
                    <Show when={entry.decision_note}>
                      <dt>
                        <Trans>Note</Trans>
                      </dt>
                      <dd>{entry.decision_note}</dd>
                    </Show>
                  </Facts>
                  <Show
                    when={
                      entry.status === "Pending" &&
                      can(props, "platform.reviews.bots")
                    }
                  >
                    <Buttons>
                      <ActionButton
                        testid="admin-bot-approve"
                        onClick={() => decide(entry, "approve")}
                      >
                        <Trans>Verify</Trans>
                      </ActionButton>
                      <ActionButton onClick={() => decide(entry, "changes")}>
                        <Trans>Ask for changes</Trans>
                      </ActionButton>
                      <ActionButton
                        danger
                        onClick={() => decide(entry, "refuse")}
                      >
                        <Trans>Refuse</Trans>
                      </ActionButton>
                    </Buttons>
                  </Show>
                </Card>
              )}
            </For>
          </Show>
        )}
      </Loaded>
      <actions.Dialog />
    </Stack>
  );
}

function AllBots(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const actions = useActions(props);
  const [search, setSearch] = createSignal("");
  const [list, reload] = useLoad(
    props,
    () => ({ q: search() }),
    (s) => staff.bots(s.q || undefined),
  );
  const [openId, setOpenId] = createSignal<string>();
  const [bot, reloadBot] = useLoad(props, openId, (id) => staff.bot(id));
  const [category, setCategory] = createSignal<SafetyCategory>("BotAbuse");
  const [publicReason, setPublicReason] = createSignal("");
  const refresh = () => {
    reload();
    reloadBot();
  };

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
      done: refresh,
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
      done: () => {
        if (kind === "delete") setOpenId(undefined);
        refresh();
      },
    });
  }

  return (
    <Stack>
      <Search
        placeholder={t`Bot id or owner id`}
        onSearch={(text) => {
          setSearch(text);
          setOpenId(undefined);
        }}
      />
      <actions.Done />
      <Split>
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
              <Rows>
                <For each={rows}>
                  {(row) => (
                    <li data-active={openId() === row.id ? "" : undefined}>
                      <button
                        type="button"
                        data-testid="admin-bot-row"
                        onClick={() => setOpenId(row.id)}
                      >
                        <span class="grow">
                          <strong>{row.username ?? row.id}</strong>
                          <br />
                          <small>{who(row.owner_username, row.owner_id)}</small>
                        </span>
                        <BotMarks bot={row} />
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
              <Trans>Open a bot to see it.</Trans>
            </PickOne>
          }
        >
          <Loaded data={bot}>
            {(b) => (
              <Card data-testid="admin-bot">
                <h2>
                  {b.username ?? b.id} <BotMarks bot={b} />
                </h2>
                <Facts>
                  <dt>
                    <Trans>Bot id</Trans>
                  </dt>
                  <dd>{b.id}</dd>
                  <dt>
                    <Trans>Owner</Trans>
                  </dt>
                  <dd>{who(b.owner_username, b.owner_id)}</dd>
                  <dt>
                    <Trans>In servers</Trans>
                  </dt>
                  <dd>{b.servers}</dd>
                  <Show when={b.interactions_url}>
                    <dt>
                      <Trans>Interactions address</Trans>
                    </dt>
                    <dd>{b.interactions_url}</dd>
                  </Show>
                  <Show when={b.privacy_policy_url}>
                    <dt>
                      <Trans>Privacy policy</Trans>
                    </dt>
                    <dd>{b.privacy_policy_url}</dd>
                  </Show>
                </Facts>
                <Buttons>
                  <Show
                    when={
                      can(props, "platform.reports.resolve") && !b.suspended
                    }
                  >
                    <ActionButton
                      testid="admin-bot-disable"
                      danger
                      onClick={() => disable(b)}
                    >
                      <Trans>Disable</Trans>
                    </ActionButton>
                  </Show>
                  <Show
                    when={can(props, "platform.servers.restrict") && b.verified}
                  >
                    <ActionButton onClick={() => simple(b, "unverify")}>
                      <Trans>Take the Verified mark</Trans>
                    </ActionButton>
                  </Show>
                  <Show when={props.owner && !b.official}>
                    <ActionButton danger onClick={() => simple(b, "delete")}>
                      <Trans>Delete the bot</Trans>
                    </ActionButton>
                  </Show>
                </Buttons>
              </Card>
            )}
          </Loaded>
        </Show>
      </Split>
      <actions.Dialog />
    </Stack>
  );
}
