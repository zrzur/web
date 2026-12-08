import { For, Show, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";

import { FloatingSelect } from "@revolt/ui/components/design/FloatingSelect";
import { MenuItem } from "@revolt/ui/components/design/Menu";
import {
  type SectionProps,
  ActionButton,
  Buttons,
  Filters,
  Loaded,
  Muted,
  Rows,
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
import { Box, Facts } from "./page";
import { Field } from "./parts";
import type { AuditEntry, Langs } from "./staffApi";

const LANGS = ["ar", "en", "de"] as const;

/** Three text boxes, one per language of the app */
function LangFields(props: {
  label: string;
  value: Langs;
  onChange: (value: Langs) => void;
  max: number;
  rows?: number;
  testid?: string;
}) {
  return (
    <For each={LANGS}>
      {(lang) => (
        <Field>
          <span>
            {props.label} ({lang})
          </span>
          <textarea
            data-testid={props.testid ? `${props.testid}-${lang}` : undefined}
            dir={lang === "ar" ? "rtl" : "ltr"}
            rows={props.rows ?? 1}
            maxLength={props.max}
            value={props.value[lang]}
            onInput={(e) =>
              props.onChange({ ...props.value, [lang]: e.currentTarget.value })
            }
          />
        </Field>
      )}
    </For>
  );
}

const filled = (value: Langs, min: number, max: number) =>
  LANGS.every(
    (l) => value[l].trim().length >= min && value[l].trim().length <= max,
  );

const LEGAL_PAGES = [
  "terms",
  "privacy",
  "community-guidelines",
  "enforcement-appeals",
  "paid-services",
  "server-owner-rules",
  "discover-guidelines",
  "developer-terms",
  "plugin-policy",
  "creator-terms",
  "imprint",
  "contact",
];

export function Policies(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const actions = useActions(props);
  const [list, reload] = useLoad(
    props,
    () => can(props, "platform.settings.read"),
    () => staff.policies(),
  );
  const [messages, setMessages] = createSignal<Langs>({
    ar: "",
    en: "",
    de: "",
  });
  const [page, setPage] = createSignal("terms");
  const [days, setDays] = createSignal(14);

  function add() {
    actions.ask({
      title: t`Announce a policy change`,
      summary: `${page()} · ${messages().en}`,
      run: () =>
        staff.addPolicy(
          messages(),
          `https://zrzur.com/legal/${page()}`,
          days(),
        ),
      done: () => {
        setMessages({ ar: "", en: "", de: "" });
        reload();
      },
    });
  }

  return (
    <Stack>
      <Show
        when={can(props, "platform.settings.read")}
        fallback={
          <Muted>
            <Trans>Your rank may not see this.</Trans>
          </Muted>
        }
      >
        <actions.Done />
        <Show when={can(props, "platform.settings.manage")}>
          <Box title={t`Announce a change to a legal page`}>
            <Muted>
              <Trans>
                Everyone is told in the app. Change the page itself on the
                website first.
              </Trans>
            </Muted>
            <Filters>
              <FloatingSelect
                value={page()}
                onChange={(e) => setPage(e.currentTarget.value)}
              >
                <For each={LEGAL_PAGES}>
                  {(p) => <MenuItem value={p}>{p}</MenuItem>}
                </For>
              </FloatingSelect>
              <label>
                <Trans>In force after</Trans>{" "}
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={days()}
                  onInput={(e) => setDays(Number(e.currentTarget.value))}
                  style={{ "inline-size": "70px" }}
                />{" "}
                <Trans>days</Trans>
              </label>
            </Filters>
            <LangFields
              label={t`What changed`}
              value={messages()}
              onChange={setMessages}
              max={300}
              rows={2}
            />
            <Buttons>
              <ActionButton
                disabled={
                  !filled(messages(), 3, 300) || days() < 0 || days() > 90
                }
                onClick={add}
              >
                <Trans>Announce</Trans>
              </ActionButton>
            </Buttons>
          </Box>
        </Show>
        <Loaded data={list}>
          {(rows) => (
            <Rows>
              <For each={rows}>
                {(p) => (
                  <li>
                    <div>
                      <span class="grow">
                        <strong>{p.translations?.ar ?? p.description}</strong>
                        <br />
                        <small>
                          {p.url} · {t`in force`} {when(p.effective_time)}
                        </small>
                      </span>
                      <Show when={can(props, "platform.settings.manage")}>
                        <Buttons>
                          <ActionButton
                            danger
                            onClick={() =>
                              actions.ask({
                                title: t`Withdraw the announcement`,
                                summary: p.description,
                                reason: true,
                                run: (reason) =>
                                  staff.withdrawPolicy(p._id, reason),
                                done: reload,
                              })
                            }
                          >
                            <Trans>Withdraw</Trans>
                          </ActionButton>
                        </Buttons>
                      </Show>
                    </div>
                  </li>
                )}
              </For>
            </Rows>
          )}
        </Loaded>
      </Show>
      <actions.Dialog />
    </Stack>
  );
}

/** Audit log: every staff step, and the security view */
export function AuditSection(props: SectionProps) {
  const { t } = useLingui();
  const [tab, setTab] = createSignal<"log" | "security">("log");
  return (
    <Stack data-testid="admin-audit">
      <Show when={can(props, "platform.security.read")}>
        <Tabs
          value={tab()}
          onChange={(value) => setTab(() => value)}
          tabs={[
            { id: "log", label: t`Every step` },
            { id: "security", label: t`Security` },
          ]}
        />
      </Show>
      <Show when={tab() === "log"} fallback={<Security {...props} />}>
        <AuditLog {...props} />
      </Show>
    </Stack>
  );
}

function AuditRow(props: { entry: AuditEntry }) {
  const { t } = useLingui();
  return (
    <li>
      <div>
        <span class="grow">
          <strong>{props.entry.action}</strong>
          <Show when={props.entry.summary}> · {props.entry.summary}</Show>
          <br />
          <small>
            #{props.entry.seq} · {when(props.entry.created_at)} ·{" "}
            {props.entry.actor_id}
            <Show when={props.entry.target_id}>
              {" → "}
              {props.entry.target_kind} {props.entry.target_id}
            </Show>
            <Show when={props.entry.reason}> · «{props.entry.reason}»</Show>
            <Show when={props.entry.permission}>
              {" "}
              · {props.entry.permission}
            </Show>
          </small>
        </span>
        <Status
          tone={
            props.entry.outcome === "success"
              ? "good"
              : props.entry.outcome === "denied"
                ? "warn"
                : "bad"
          }
        >
          {props.entry.outcome === "success"
            ? t`Done`
            : props.entry.outcome === "denied"
              ? t`Refused`
              : t`Failed`}
        </Status>
      </div>
    </li>
  );
}

function AuditLog(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const [actor, setActor] = createSignal("");
  const [target, setTarget] = createSignal("");
  const [list] = useLoad(
    props,
    () => ({ actor: actor(), target: target() }),
    (s) =>
      staff.audit({
        actor: s.actor || undefined,
        target: s.target || undefined,
        limit: 100,
      }),
  );
  const [check, setCheck] = createSignal<string>();

  async function verify() {
    try {
      const result = await staff.verifyAudit();
      setCheck(
        result.ok
          ? t`The chain is whole: ${result.checked} records checked.`
          : t`The chain is broken at record #${result.first_bad_seq}.`,
      );
    } catch {
      setCheck(t`The check did not work.`);
    }
  }

  return (
    <Stack>
      <Filters>
        <input
          placeholder={t`Who (account id)`}
          maxLength={64}
          value={actor()}
          onChange={(e) => setActor(e.currentTarget.value.trim())}
        />
        <input
          placeholder={t`About (id)`}
          maxLength={64}
          value={target()}
          onChange={(e) => setTarget(e.currentTarget.value.trim())}
        />
        <Buttons>
          <ActionButton
            testid="admin-audit-verify"
            onClick={() => void verify()}
          >
            <Trans>Check the chain</Trans>
          </ActionButton>
        </Buttons>
      </Filters>
      <Show when={check()}>
        <p data-testid="admin-audit-check">{check()}</p>
      </Show>
      <Loaded data={list}>
        {(rows) => (
          <Rows data-testid="admin-audit-rows">
            <For each={rows}>{(entry) => <AuditRow entry={entry} />}</For>
          </Rows>
        )}
      </Loaded>
    </Stack>
  );
}

function Security(props: SectionProps) {
  const { t } = useLingui();
  const staff = useStaff(props);
  const [overview] = useLoad(
    props,
    () => true,
    () => staff.security(),
  );
  return (
    <Loaded data={overview}>
      {(o) => (
        <Stack>
          <Box title={t`Last 24 hours / last 7 days`}>
            <Facts
              rows={[
                [t`Refused`, `${num(o.day.denied)} / ${num(o.week.denied)}`],
                [t`Failed`, `${num(o.day.failed)} / ${num(o.week.failed)}`],
                [
                  t`Wrong sign-in codes`,
                  `${num(o.day.failed_sign_ins)} / ${num(o.week.failed_sign_ins)}`,
                ],
                [
                  t`Wrong change codes`,
                  `${num(o.day.failed_step_ups)} / ${num(o.week.failed_step_ups)}`,
                ],
                [
                  t`Sessions ended by the team`,
                  `${num(o.day.sessions_revoked)} / ${num(o.week.sessions_revoked)}`,
                ],
              ]}
            />
          </Box>
          <Show when={o.top_denied.length}>
            <Box title={t`Most refused this week`}>
              <Rows>
                <For each={o.top_denied}>
                  {(row) => (
                    <li>
                      <div>
                        <span class="grow">
                          <bdi>{row.actor_id}</bdi>
                        </span>
                        <strong>{num(row.count)}</strong>
                      </div>
                    </li>
                  )}
                </For>
              </Rows>
            </Box>
          </Show>
          <Rows>
            <For each={o.recent}>{(entry) => <AuditRow entry={entry} />}</For>
          </Rows>
        </Stack>
      )}
    </Loaded>
  );
}
