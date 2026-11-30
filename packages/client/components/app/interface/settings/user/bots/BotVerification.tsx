import { Trans, useLingui } from "@lingui/solid/macro";
import { Bot, withoutNull } from "@zrzur/sdk/solid";
import {
  For,
  JSX,
  Match,
  Show,
  Switch,
  createResource,
  createSignal,
} from "solid-js";

import { useClient } from "@revolt/client";
import { resourceValue } from "@revolt/common/lib/resource";
import { useError } from "@revolt/i18n";
import { useModals } from "@revolt/modal";
import {
  Button,
  Checkbox,
  Column,
  SettingsFormPanel,
  SettingsRow,
  SettingsSection,
  SettingsStatus,
  TextField,
} from "@revolt/ui";
import { Icon, IconName } from "@revolt/ui/icons/Icon";
import { styled } from "styled-system/jsx";

import { failureCode } from "../badges/programsApi";
import { useProgramText } from "../badges/useProgramText";
import { useDate } from "../profile/CommunityParts";
import { PRIVILEGED_INTENTS } from "./PrivilegedIntents";
import type { BotRecord } from "./ViewBot";
import { charCount } from "./verificationLinks";
import {
  Requirement,
  STATEMENT_MAX,
  STATEMENT_MIN,
  Stage,
  VerificationState,
  canApplyNow,
  isOpen,
  missingIntents,
  requirements,
  stageOf,
  teamLines,
} from "./verificationModel";

const DEVELOPER_TERMS_URL = "https://zrzur.com/legal/developer-terms";
const GUIDELINES_URL = "https://zrzur.com/legal/community-guidelines";
const APPEALS_URL = "https://zrzur.com/legal/enforcement-appeals";

/**
 * Verification from start to end, as Discord's Developer Portal does it
 * (owner, 2026-11-30): where the bot stands and what happens next, what a
 * request needs and why, a short form, and how verification works. The
 * bot's details stay editable in every state; only the request's own text
 * lives here. Any bot may ask, whatever its size; only the owner's own
 * lines (a confirmed e-mail, 16 or older) and the bot's details stop it.
 *
 * `record` is undefined while the bot's intents and links are read.
 */
export function BotVerification(props: {
  bot: Bot;
  record?: BotRecord;
  recordFailed?: boolean;
  /** the bot's description (its profile text) */
  description: string;
  onOpenTab?: (tab: "overview" | "bot") => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const describeError = useError();
  const words = useProgramText();
  const date = useDate();
  const { openModal } = useModals();

  const [state, { mutate, refetch }] = createResource(() =>
    client()
      .api.get(`/bots/${props.bot.id as ""}/verification`)
      .then((value) => withoutNull(value) as unknown as VerificationState),
  );
  const current = () => resourceValue(state);
  const stage = (): Stage | undefined => {
    const s = current();
    return s ? stageOf(s) : undefined;
  };

  const intentNames = (mask: number) =>
    (
      [
        [PRIVILEGED_INTENTS.messageContent, t`Message content`],
        [PRIVILEGED_INTENTS.serverMembers, t`Server members`],
        [PRIVILEGED_INTENTS.presence, t`Presence`],
      ] as const
    )
      .filter(([bit]) => (mask & bit) !== 0)
      .map(([, name]) => name)
      .join(", ");

  const enabled = () => props.record?.privileged_intents ?? 0;
  const missing = () =>
    missingIntents(enabled(), props.record?.approved_intents ?? 0);
  /** what a new request asks for: a verified bot only the new ones */
  const askedIntents = () => (current()?.verified ? missing() : enabled());

  const needs = () =>
    requirements({
      description: props.description,
      privacy: props.record?.links.privacy_policy_url ?? "",
      terms: props.record?.links.terms_of_service_url ?? "",
      checks: current()?.checks ?? [],
    });
  const blocked = () => needs().some((line) => !line.met);

  // the form: a new request, or the open one being changed
  const [editing, setEditing] = createSignal(false);
  const [statement, setStatement] = createSignal("");
  const [agreed, setAgreed] = createSignal(false);
  const [tried, setTried] = createSignal(false);
  const [busy, setBusy] = createSignal<"send" | "withdraw">();
  const [error, setError] = createSignal<string>();
  const [notice, setNotice] = createSignal<string>();

  const canApply = () => {
    const s = current();
    return !!s && canApplyNow(s, missing());
  };
  /** the form is on screen: a new request, a request sent back, or an edit */
  const formOpen = () =>
    (canApply() && (stage() !== "verified" || editing())) ||
    stage() === "changes" ||
    (stage() === "waiting" && editing());

  const statementError = () => {
    if (!tried()) return undefined;
    const n = charCount(statement());
    if (n < STATEMENT_MIN)
      return t`Write at least ${STATEMENT_MIN} characters.`;
    if (n > STATEMENT_MAX) return t`At most ${STATEMENT_MAX} characters.`;
    return undefined;
  };

  function startEdit() {
    setStatement(current()?.request?.statement ?? "");
    setTried(false);
    setError(undefined);
    setEditing(true);
  }

  async function send() {
    if (busy() || props.record === undefined) return;
    const s = current();
    if (!s) return;
    setTried(true);
    setError(undefined);
    setNotice(undefined);
    const open = isOpen(stageOf(s));
    if (statementError() || (!open && !agreed())) return;
    if (stageOf(s) !== "waiting" && blocked()) return;
    setBusy("send");
    try {
      const body = { statement: statement().trim(), intents: askedIntents() };
      const next = open
        ? await client().api.patch(
            `/bots/${props.bot.id as ""}/verification`,
            // a request sent back goes into the queue again
            { ...body, resubmit: stageOf(s) === "changes" } as never,
          )
        : await client().api.post(
            `/bots/${props.bot.id as ""}/verification`,
            body as never,
          );
      mutate(withoutNull(next) as unknown as VerificationState);
      setNotice(
        stageOf(s) === "waiting"
          ? t`Your request was updated.`
          : t`Your request was sent. A person on the Zrzur team will read it.`,
      );
      setEditing(false);
      setTried(false);
      setAgreed(false);
    } catch (failure) {
      const code = failureCode(failure);
      // the checklist changed meanwhile: show it as it is now
      if (code?.startsWith("not_eligible:")) void refetch();
      setError(words.failure(code) ?? describeError(failure));
    } finally {
      setBusy(undefined);
    }
  }

  async function withdraw() {
    if (busy()) return;
    setBusy("withdraw");
    setError(undefined);
    setNotice(undefined);
    try {
      const next = await client().api.delete(
        `/bots/${props.bot.id as ""}/verification` as never,
      );
      mutate(withoutNull(next) as unknown as VerificationState);
      setEditing(false);
      setNotice(
        t`Your request was withdrawn. You can send a new one at any time.`,
      );
    } catch (failure) {
      setError(describeError(failure));
    } finally {
      setBusy(undefined);
    }
  }

  const openAccount = () =>
    openModal({ type: "settings", config: "user", initialPage: "account" });

  return (
    <Column gap="xl">
      <Show
        when={!state.error}
        fallback={
          <SettingsSection title={<Trans>Verification</Trans>}>
            <SettingsRow
              icon={<Icon name="warning" size={20} />}
              title={<Trans>Couldn't load the verification.</Trans>}
              control={() => (
                <Button
                  size="sm"
                  variant="tonal"
                  onPress={() => void refetch()}
                >
                  <Trans>Try again</Trans>
                </Button>
              )}
            />
          </SettingsSection>
        }
      >
        <Show
          when={current()}
          fallback={
            <Muted role="status">
              <Trans>Loading…</Trans>
            </Muted>
          }
        >
          {(s) => (
            <>
              <StatusCard
                stage={stageOf(s())}
                state={s()}
                date={date}
                intentNames={intentNames}
                actions={
                  <Switch>
                    <Match when={stageOf(s()) === "waiting" && !editing()}>
                      <Button size="sm" variant="tonal" onPress={startEdit}>
                        <Icon name="pencil-simple" size={16} />
                        <Trans>Edit request</Trans>
                      </Button>
                      <Button
                        size="sm"
                        variant="text"
                        isDisabled={!!busy()}
                        onPress={() => void withdraw()}
                      >
                        <Show
                          when={busy() === "withdraw"}
                          fallback={<Trans>Withdraw</Trans>}
                        >
                          <Trans>Withdrawing…</Trans>
                        </Show>
                      </Button>
                    </Match>
                    <Match when={stageOf(s()) === "changes"}>
                      <Button
                        size="sm"
                        variant="text"
                        isDisabled={!!busy()}
                        onPress={() => void withdraw()}
                      >
                        <Trans>Withdraw</Trans>
                      </Button>
                    </Match>
                    <Match
                      when={
                        stageOf(s()) === "verified" &&
                        missing() !== 0 &&
                        canApply() &&
                        !editing()
                      }
                    >
                      <Button size="sm" variant="tonal" onPress={startEdit}>
                        <Icon name="shield-check" size={16} />
                        <Trans>Ask for the new intents</Trans>
                      </Button>
                    </Match>
                  </Switch>
                }
              />

              <Show when={notice()}>
                <Notice role="status">
                  <Icon name="check-circle" size={18} />
                  {notice()}
                </Notice>
              </Show>

              {/* what a request needs: before asking, and when the
                  reviewer sent it back */}
              <Show
                when={
                  (canApply() && stageOf(s()) !== "verified") ||
                  stageOf(s()) === "changes"
                }
              >
                <Requirements
                  needs={needs()}
                  team={teamLines(s().checks ?? [])}
                  loading={props.record === undefined && !props.recordFailed}
                  check={(line) => words.check(line, "verified_bot")}
                  onFix={(line) => {
                    if (line.fix === "account") return openAccount();
                    props.onOpenTab?.("overview");
                    // a link: straight to the Links section, once drawn
                    if (line.code === "privacy" || line.code === "terms")
                      setTimeout(() => {
                        const target = document.getElementById("bot-links");
                        target?.scrollIntoView({ block: "start" });
                        // privacy is the first field, terms the second
                        target?.nextElementSibling
                          ?.querySelectorAll<HTMLInputElement>("input")
                          [line.code === "terms" ? 1 : 0]?.focus({
                            preventScroll: true,
                          });
                      }, 300);
                  }}
                />
              </Show>

              <Show when={formOpen()}>
                <RequestForm
                  stage={stageOf(s())}
                  statement={statement()}
                  onStatement={setStatement}
                  statementError={statementError()}
                  intents={
                    props.record === undefined
                      ? undefined
                      : intentNames(askedIntents())
                  }
                  links={props.record?.links}
                  agreed={agreed()}
                  onAgreed={setAgreed}
                  agreeError={tried() && !agreed() && !isOpen(stageOf(s()))}
                  blocked={stageOf(s()) !== "waiting" && blocked()}
                  busy={busy() === "send"}
                  error={error()}
                  onSend={() => void send()}
                  onCancel={
                    editing()
                      ? () => {
                          setEditing(false);
                          setError(undefined);
                        }
                      : undefined
                  }
                  onOpenTab={props.onOpenTab}
                />
              </Show>
              <Show when={!formOpen() && error()}>
                <Refused role="alert">{error()}</Refused>
              </Show>

              <HowItWorks />
            </>
          )}
        </Show>
      </Show>
    </Column>
  );
}

/** Each stage: its icon, tone and badge */
const STAGE_LOOK: Record<
  Stage,
  { icon: IconName; tone: "neutral" | "success" | "warning" | "danger" }
> = {
  draft: { icon: "seal", tone: "neutral" },
  waiting: { icon: "hourglass", tone: "warning" },
  changes: { icon: "note-pencil", tone: "warning" },
  verified: { icon: "seal-check", tone: "success" },
  refused: { icon: "x-circle", tone: "danger" },
  removed: { icon: "warning-octagon", tone: "danger" },
  withdrawn: { icon: "arrow-counter-clockwise", tone: "neutral" },
};

/** Where the bot stands, the reviewer's words, and what happens next */
function StatusCard(props: {
  stage: Stage;
  state: VerificationState;
  date: (at?: number) => string;
  intentNames: (mask: number) => string;
  actions: JSX.Element;
}) {
  const request = () => props.state.request;
  const look = () => STAGE_LOOK[props.stage];
  const waitUntil = () =>
    props.state.can_apply_at && props.state.can_apply_at > Date.now()
      ? props.state.can_apply_at
      : undefined;

  return (
    <SettingsSection
      title={<Trans>Verification status</Trans>}
      aside={
        <SettingsStatus
          tone={
            look().tone === "danger" ? "warning" : (look().tone as "neutral")
          }
          data-stage={props.stage}
        >
          <StageName stage={props.stage} />
        </SettingsStatus>
      }
    >
      <Body data-testid="verification-status" data-stage={props.stage}>
        <Head>
          <Badge data-tone={look().tone} aria-hidden="true">
            <Icon name={look().icon} size={22} />
          </Badge>
          <div>
            <h3>
              <Switch>
                <Match when={props.stage === "draft"}>
                  <Trans>Not verified yet</Trans>
                </Match>
                <Match when={props.stage === "waiting"}>
                  <Trans>Waiting for review</Trans>
                </Match>
                <Match when={props.stage === "changes"}>
                  <Trans>Changes requested</Trans>
                </Match>
                <Match when={props.stage === "verified"}>
                  <Trans>Verified</Trans>
                </Match>
                <Match when={props.stage === "refused"}>
                  <Trans>Not verified this time</Trans>
                </Match>
                <Match when={props.stage === "removed"}>
                  <Trans>The verified mark was removed</Trans>
                </Match>
                <Match when={props.stage === "withdrawn"}>
                  <Trans>Request withdrawn</Trans>
                </Match>
              </Switch>
            </h3>
            <p>
              <Switch>
                <Match when={props.stage === "draft"}>
                  <Trans>
                    Check what a request needs below, then send it. A person on
                    the Zrzur team reads every request.
                  </Trans>
                </Match>
                <Match when={props.stage === "waiting"}>
                  <Trans>
                    A person on the Zrzur team will read your request. You'll
                    get a message from Zrzur when it is decided. Until then you
                    can still change the bot and this request.
                  </Trans>
                </Match>
                <Match when={props.stage === "changes"}>
                  <Trans>
                    The team needs a few changes before it can verify the bot.
                    Make them, then send the request again. There's no waiting
                    time.
                  </Trans>
                </Match>
                <Match when={props.stage === "verified"}>
                  <Trans>
                    The mark shows next to the bot's name and it can join any
                    number of servers. You can keep changing its details:
                    changes go live at once, and the team is told about changed
                    links or a new name so it can look again.
                  </Trans>
                </Match>
                <Match when={props.stage === "refused" && waitUntil()}>
                  <Trans>
                    You can send a new request on {props.date(waitUntil())}.
                    Until then you can improve the bot and its details.
                  </Trans>
                </Match>
                <Match when={props.stage === "refused"}>
                  <Trans>You can send a new request with more detail.</Trans>
                </Match>
                <Match when={props.stage === "removed" && waitUntil()}>
                  <Trans>
                    The bot is limited to 100 servers again. You can send a new
                    request on {props.date(waitUntil())}.
                  </Trans>
                </Match>
                <Match when={props.stage === "removed"}>
                  <Trans>
                    The bot is limited to 100 servers again. You can send a new
                    request.
                  </Trans>
                </Match>
                <Match when={props.stage === "withdrawn"}>
                  <Trans>
                    You can send a new request whenever you're ready.
                  </Trans>
                </Match>
              </Switch>
            </p>
          </div>
        </Head>

        <Show
          when={
            request()?.decision_note &&
            ["changes", "refused", "removed"].includes(props.stage)
          }
        >
          <Note>
            <span>
              <Trans>The reviewer wrote</Trans>
            </span>
            <blockquote dir="auto">{request()!.decision_note}</blockquote>
          </Note>
        </Show>

        <Show when={request() && props.stage !== "draft"}>
          <Facts>
            <div>
              <dt>
                <Trans>Sent on</Trans>
              </dt>
              <dd>{props.date(request()!.created_at)}</dd>
            </div>
            <Show when={request()!.updated_at}>
              <div>
                <dt>
                  <Trans>Changed on</Trans>
                </dt>
                <dd>{props.date(request()!.updated_at)}</dd>
              </div>
            </Show>
            <Show when={request()!.decided_at && !isOpen(props.stage)}>
              <div>
                <dt>
                  <Trans>Decided on</Trans>
                </dt>
                <dd>{props.date(request()!.decided_at)}</dd>
              </div>
            </Show>
            <Show when={isOpen(props.stage)}>
              <div>
                <dt>
                  <Trans>Privileged intents asked for</Trans>
                </dt>
                <dd>
                  {props.intentNames(request()!.intents ?? 0) || (
                    <Trans>None</Trans>
                  )}
                </dd>
              </div>
            </Show>
          </Facts>
        </Show>

        <Actions>{props.actions}</Actions>
      </Body>
    </SettingsSection>
  );
}

/** The badge's word for a stage */
function StageName(props: { stage: Stage }) {
  return (
    <Switch>
      <Match when={props.stage === "draft"}>
        <Trans>Not applied</Trans>
      </Match>
      <Match when={props.stage === "waiting"}>
        <Trans>In review</Trans>
      </Match>
      <Match when={props.stage === "changes"}>
        <Trans>Changes requested</Trans>
      </Match>
      <Match when={props.stage === "verified"}>
        <Trans>Verified</Trans>
      </Match>
      <Match when={props.stage === "refused"}>
        <Trans>Refused</Trans>
      </Match>
      <Match when={props.stage === "removed"}>
        <Trans>Mark removed</Trans>
      </Match>
      <Match when={props.stage === "withdrawn"}>
        <Trans>Withdrawn</Trans>
      </Match>
    </Switch>
  );
}

/** What a request needs, each line with why, and where to fix it */
function Requirements(props: {
  needs: Requirement[];
  team: { code: string; met?: boolean; value?: number; needed?: number }[];
  loading: boolean;
  check: (line: { code: string; value?: number; needed?: number }) => string;
  onFix: (line: Requirement) => void;
}) {
  const { t } = useLingui();
  const title = (line: Requirement) =>
    ({
      description: t`A description of the bot`,
      privacy: t`A privacy policy`,
      terms: t`Terms of service`,
      email: t`A confirmed e-mail address`,
      adult: t`You are 16 or older`,
      owner: t`You own the bot`,
      bot_active: t`The bot is not suspended`,
    })[line.code];
  const why = (line: Requirement) =>
    ({
      description: t`People and the team see what the bot does. Write it in the bot's profile on the General tab.`,
      privacy: t`It tells people what data the bot keeps, why and for how long (GDPR).`,
      terms: t`The rules people agree to when they use the bot.`,
      email: t`So the team can reach you about the bot.`,
      adult: t`The person responsible for a verified bot must be 16 or older.`,
      owner: t`Only the owner can ask.`,
      bot_active: t`A suspended bot can't be verified.`,
    })[line.code];

  return (
    <SettingsSection
      title={<Trans>What a request needs</Trans>}
      description={
        <Trans>
          Everything here can be fixed and changed at any time, also while a
          request waits.
        </Trans>
      }
    >
      <For each={props.needs}>
        {(line) => (
          <SettingsRow
            data-testid={`need-${line.code}`}
            icon={
              <NeedIcon data-met={props.loading ? "loading" : String(line.met)}>
                <Icon
                  name={
                    props.loading
                      ? "circle"
                      : line.met
                        ? "check-circle"
                        : "circle"
                  }
                  size={20}
                />
              </NeedIcon>
            }
            title={
              <>
                {title(line)}
                <Show when={!props.loading}>
                  <VisuallyHidden>
                    {line.met ? t`(done)` : t`(missing)`}
                  </VisuallyHidden>
                </Show>
              </>
            }
            description={why(line)}
            control={
              !props.loading && !line.met && line.fix
                ? () => (
                    <Button
                      size="sm"
                      variant="tonal"
                      onPress={() => props.onFix(line)}
                    >
                      <Show
                        when={line.fix === "account"}
                        fallback={<Trans>Add</Trans>}
                      >
                        <Trans>Open account</Trans>
                      </Show>
                    </Button>
                  )
                : undefined
            }
          />
        )}
      </For>
      <Show when={props.team.length}>
        <TeamLines>
          <h4>
            <Trans>The team also looks at</Trans>
          </h4>
          <ul>
            <For each={props.team}>
              {(line) => (
                <li data-check={line.code}>
                  <Icon name="users" size={16} />
                  <span>
                    {props.check(line)}
                    {" · "}
                    <Trans>a person checks it, it never stops a request</Trans>
                  </span>
                </li>
              )}
            </For>
          </ul>
        </TeamLines>
      </Show>
    </SettingsSection>
  );
}

/** The request's own text and the confirmation */
function RequestForm(props: {
  stage: Stage;
  statement: string;
  onStatement: (value: string) => void;
  statementError?: string;
  /** names of the privileged intents asked for; undefined while read */
  intents?: string;
  links?: BotRecord["links"];
  agreed: boolean;
  onAgreed: (value: boolean) => void;
  agreeError: boolean;
  blocked: boolean;
  busy: boolean;
  error?: string;
  onSend: () => void;
  onCancel?: () => void;
  onOpenTab?: (tab: "overview" | "bot") => void;
}) {
  const { t } = useLingui();
  const open = () => isOpen(props.stage);

  return (
    <SettingsSection
      title={
        <Switch fallback={<Trans>Your request</Trans>}>
          <Match when={props.stage === "changes"}>
            <Trans>Change your request</Trans>
          </Match>
          <Match when={props.stage === "waiting"}>
            <Trans>Edit your request</Trans>
          </Match>
        </Switch>
      }
    >
      <SettingsFormPanel>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            props.onSend();
          }}
        >
          <Column gap="lg">
            <TextField
              label={t`About your bot`}
              helper={t`What it does, who uses it, what data it keeps and for how long, and why it needs each privileged intent.`}
              placeholder={t`What it does, who uses it, and what data it keeps`}
              rows={5}
              maxlength={STATEMENT_MAX}
              counter
              required
              dir="auto"
              value={props.statement}
              onInput={(e) => props.onStatement(e.currentTarget.value)}
              error={props.statementError}
            />

            <Summary>
              <div>
                <dt>
                  <Icon name="shield-check" size={16} />
                  <Trans>Privileged intents in this request</Trans>
                </dt>
                <dd>
                  <Show
                    when={props.intents !== undefined}
                    fallback={t`Loading…`}
                  >
                    {props.intents || (
                      <Trans>
                        None. Turn them on in the Bot tab first if your bot
                        needs them.
                      </Trans>
                    )}
                  </Show>{" "}
                  <InlineLink
                    type="button"
                    onClick={() => props.onOpenTab?.("bot")}
                  >
                    <Trans>Change in the Bot tab</Trans>
                  </InlineLink>
                </dd>
              </div>
              <div>
                <dt>
                  <Icon name="link" size={16} />
                  <Trans>Links sent with the request</Trans>
                </dt>
                <dd>
                  <LinkList>
                    <LinkLine
                      label={t`Privacy policy`}
                      value={props.links?.privacy_policy_url}
                    />
                    <LinkLine
                      label={t`Terms of service`}
                      value={props.links?.terms_of_service_url}
                    />
                    <Show when={props.links?.website_url}>
                      <LinkLine
                        label={t`Website`}
                        value={props.links?.website_url}
                      />
                    </Show>
                    <Show when={props.links?.support_url}>
                      <LinkLine
                        label={t`Support`}
                        value={props.links?.support_url}
                      />
                    </Show>
                  </LinkList>
                  <InlineLink
                    type="button"
                    onClick={() => props.onOpenTab?.("overview")}
                  >
                    <Trans>Change on the General tab</Trans>
                  </InlineLink>
                </dd>
              </div>
            </Summary>

            <Show when={!open()}>
              <Agree data-error={props.agreeError}>
                <Checkbox
                  checked={props.agreed}
                  onChange={(e) => props.onAgreed(e.currentTarget.checked)}
                >
                  <span>
                    <Trans>
                      I confirm that what I wrote is true, and that the bot
                      follows the{" "}
                      <a
                        href={DEVELOPER_TERMS_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Developer Terms
                      </a>{" "}
                      and the{" "}
                      <a
                        href={GUIDELINES_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        Community Guidelines
                      </a>
                      .
                    </Trans>
                  </span>
                </Checkbox>
                <Show when={props.agreeError}>
                  <Refused role="alert">
                    <Trans>Tick the box to confirm.</Trans>
                  </Refused>
                </Show>
              </Agree>
            </Show>

            <Show when={props.blocked}>
              <Refused role="status">
                <Trans>
                  Something in "What a request needs" is still missing.
                </Trans>
              </Refused>
            </Show>
            <Show when={props.error}>
              <Refused role="alert">{props.error}</Refused>
            </Show>

            <Submit>
              <Show when={props.onCancel}>
                <Button
                  variant="text"
                  isDisabled={props.busy}
                  onPress={() => props.onCancel?.()}
                >
                  <Trans>Cancel</Trans>
                </Button>
              </Show>
              <Button
                type="submit"
                isDisabled={
                  props.busy || props.blocked || props.intents === undefined
                }
              >
                <Show when={!props.busy} fallback={<Trans>Sending…</Trans>}>
                  <Switch fallback={<Trans>Send request</Trans>}>
                    <Match when={props.stage === "changes"}>
                      <Trans>Send again</Trans>
                    </Match>
                    <Match when={props.stage === "waiting"}>
                      <Trans>Save changes</Trans>
                    </Match>
                  </Switch>
                </Show>
              </Button>
            </Submit>
          </Column>
        </form>
      </SettingsFormPanel>
    </SettingsSection>
  );
}

/** One link of the request: its name in the reader's language, then the
 * address left to right (or "Not set" in the reader's direction) */
function LinkLine(props: { label: string; value?: string }) {
  return (
    <li>
      <span>{props.label}</span>
      <Show when={props.value} fallback={<Trans>Not set</Trans>}>
        <bdi dir="ltr">{props.value}</bdi>
      </Show>
    </li>
  );
}

/** What verification gives, how long it takes, and what can end it */
function HowItWorks() {
  return (
    <SettingsSection title={<Trans>How verification works</Trans>}>
      <SettingsRow
        icon={<Icon name="seal-check" size={20} />}
        title={<Trans>What it gives</Trans>}
        description={
          <Trans>
            A verified mark next to the bot's name, no limit of 100 servers, and
            the privileged intents the team approved, also past 100 servers.
          </Trans>
        }
      />
      <SettingsRow
        icon={<Icon name="clock" size={20} />}
        title={<Trans>How long it takes</Trans>}
        description={
          <Trans>
            A person reads every request. There is no fixed time; Zrzur sends
            you a message when it is decided.
          </Trans>
        }
      />
      <SettingsRow
        icon={<Icon name="note-pencil" size={20} />}
        title={<Trans>The possible answers</Trans>}
        description={
          <Trans>
            Verified; changes requested (fix them and send again, no waiting);
            or not verified (you can ask again after 7 days). Each answer other
            than verified comes with the reviewer's reason.
          </Trans>
        }
      />
      <SettingsRow
        icon={<Icon name="pencil-simple" size={20} />}
        title={<Trans>Changing the bot later</Trans>}
        description={
          <Trans>
            Nothing is locked. Its description, links and other details can be
            changed in every state. On a verified bot, changes go live at once
            and the team is told about changed links or a new name so it can
            look again.
          </Trans>
        }
      />
      <SettingsRow
        icon={<Icon name="warning" size={20} />}
        title={<Trans>When the mark is removed</Trans>}
        description={
          <Trans>
            If the bot breaks the Developer Terms or the Community Guidelines,
            or its details no longer match what it does, the team can remove the
            mark and says why. If you think a decision is wrong, you can{" "}
            <a href={APPEALS_URL} target="_blank" rel="noopener noreferrer">
              appeal it
            </a>
            .
          </Trans>
        }
      />
    </SettingsSection>
  );
}

const Muted = styled("p", {
  base: { margin: 0, color: "var(--z-fg-muted)", fontSize: "14px" },
});

const Refused = styled("p", {
  base: {
    margin: 0,
    color: "var(--z-danger)",
    fontSize: "13px",
    lineHeight: "20px",
  },
});

const Notice = styled("p", {
  base: {
    margin: 0,
    display: "flex",
    alignItems: "center",
    gap: "8px",
    fontSize: "14px",
    lineHeight: "20px",
    color: "var(--z-fg-primary)",
    "& svg": { color: "var(--z-status-success)", flexShrink: 0 },
  },
});

/** the status card's inside: one block in the section's panel */
const Body = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "14px",
    padding: "16px",
  },
});

const Head = styled("div", {
  base: {
    display: "flex",
    alignItems: "flex-start",
    gap: "14px",
    "& h3": {
      margin: 0,
      fontSize: "15px",
      lineHeight: "22px",
      fontWeight: 600,
      color: "var(--z-fg-primary)",
    },
    "& p": {
      margin: "2px 0 0",
      fontSize: "13px",
      lineHeight: "20px",
      color: "var(--z-fg-secondary)",
    },
  },
});

/** the stage's icon on a soft disc of its tone */
const Badge = styled("span", {
  base: {
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    width: "40px",
    height: "40px",
    borderRadius: "50%",
    color: "var(--z-fg-secondary)",
    background: "color-mix(in srgb, var(--z-fg-primary) 7%, transparent)",
    "&[data-tone='success']": {
      color: "var(--z-status-success)",
      background:
        "color-mix(in srgb, var(--z-status-success) 14%, transparent)",
    },
    "&[data-tone='warning']": {
      color: "var(--z-status-warning)",
      background:
        "color-mix(in srgb, var(--z-status-warning) 14%, transparent)",
    },
    "&[data-tone='danger']": {
      color: "var(--z-danger)",
      background: "color-mix(in srgb, var(--z-danger) 12%, transparent)",
    },
  },
});

/** the reviewer's words, quoted */
const Note = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    padding: "12px 14px",
    borderRadius: "var(--z-radius, 10px)",
    background: "color-mix(in srgb, var(--z-fg-primary) 5%, transparent)",
    borderInlineStart: "3px solid var(--z-status-warning)",
    "& span": {
      fontSize: "12px",
      fontWeight: 600,
      color: "var(--z-fg-muted)",
    },
    "& blockquote": {
      margin: 0,
      fontSize: "14px",
      lineHeight: "21px",
      color: "var(--z-fg-primary)",
      whiteSpace: "pre-wrap",
      overflowWrap: "anywhere",
    },
  },
});

/** sent / changed / decided: small facts in a row, wrapping on a phone */
const Facts = styled("dl", {
  base: {
    margin: 0,
    display: "flex",
    flexWrap: "wrap",
    gap: "8px 24px",
    "& div": { minWidth: 0 },
    "& dt": { fontSize: "12px", color: "var(--z-fg-muted)" },
    "& dd": {
      margin: 0,
      fontSize: "13px",
      color: "var(--z-fg-primary)",
    },
  },
});

const Actions = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    "&:empty": { display: "none" },
  },
});

const NeedIcon = styled("span", {
  base: {
    display: "contents",
    "&[data-met='true'] svg": { color: "var(--z-status-success)" },
    "&[data-met='false'] svg": { color: "var(--z-fg-muted)" },
    "&[data-met='loading'] svg": { opacity: 0.4 },
  },
});

const VisuallyHidden = styled("span", {
  base: {
    position: "absolute",
    width: "1px",
    height: "1px",
    overflow: "hidden",
    clip: "rect(0 0 0 0)",
    whiteSpace: "nowrap",
  },
});

const TeamLines = styled("div", {
  base: {
    padding: "12px 16px 14px",
    borderTop: "1px solid var(--z-border-soft)",
    "& h4": {
      margin: "0 0 6px",
      fontSize: "12px",
      fontWeight: 600,
      color: "var(--z-fg-muted)",
    },
    "& ul": {
      margin: 0,
      padding: 0,
      listStyle: "none",
      display: "flex",
      flexDirection: "column",
      gap: "6px",
    },
    "& li": {
      display: "flex",
      alignItems: "flex-start",
      gap: "8px",
      fontSize: "13px",
      lineHeight: "20px",
      color: "var(--z-fg-secondary)",
    },
    "& li svg": { flexShrink: 0, marginTop: "2px" },
  },
});

/** intents and links that go with the request */
const Summary = styled("dl", {
  base: {
    margin: 0,
    display: "grid",
    // two columns when they fit, one when the form is narrow
    gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))",
    gap: "16px",
    "& > *": { minWidth: 0 },
    "& dt": {
      display: "flex",
      alignItems: "center",
      gap: "6px",
      fontSize: "13px",
      fontWeight: 600,
      color: "var(--z-fg-primary)",
      marginBottom: "4px",
    },
    "& dd": {
      margin: 0,
      fontSize: "13px",
      lineHeight: "20px",
      color: "var(--z-fg-secondary)",
    },
  },
});

const LinkList = styled("ul", {
  base: {
    margin: "0 0 4px",
    padding: 0,
    listStyle: "none",
    "& li": { overflowWrap: "anywhere" },
    "& li span": {
      color: "var(--z-fg-muted)",
      marginInlineEnd: "6px",
    },
    "& li span::after": { content: "':'" },
  },
});

const InlineLink = styled("button", {
  base: {
    all: "unset",
    // all: unset drops it; the tap area needs it (unsetTapArea.test.ts)
    position: "relative",
    cursor: "pointer",
    color: "var(--z-accent-text, var(--z-accent))",
    fontWeight: 600,
    _hover: { textDecoration: "underline" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
      borderRadius: "4px",
    },
  },
});

const Agree = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    fontSize: "14px",
    lineHeight: "20px",
    "& a": {
      color: "var(--z-accent-text, var(--z-accent))",
      fontWeight: 600,
    },
  },
});

/** the form's buttons, at its end */
const Submit = styled("div", {
  base: {
    display: "flex",
    justifyContent: "flex-end",
    gap: "8px",
    flexWrap: "wrap",
  },
});
