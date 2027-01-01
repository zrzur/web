import {
  type JSX,
  For,
  Match,
  Show,
  Switch,
  batch,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { leaveForSignIn } from "@revolt/app/interface/settings/user/connections/leaveForSignIn";
import { useClient } from "@revolt/client";
import { TranslatedError } from "@revolt/i18n/errors";
import { useInstance } from "@revolt/instance";
import { getInviteLink } from "@revolt/modal/modals/inviteLink";
import { useLocation, useNavigate } from "@revolt/routing";
import {
  Button,
  CircularProgress,
  FloatingSelect,
  MenuItem,
  SettingsRow,
  SettingsSection,
  SettingsStatus,
  TextField,
  Toggle,
} from "@revolt/ui";
import { type IconName, Icon } from "@revolt/ui/icons/Icon";

import {
  type DiscordAnnounceChannel,
  type DiscordGuildChoice,
  type DiscordMove,
  type DiscordMoveLink,
  type DiscordMovePreview,
  type MoveChoices,
  type MoveFailure,
  BOT_RETURN_PATH,
  MOVE_PATH,
  READ_PHASES,
  RETURN_PATH,
  activeMoveId,
  botReturnMove,
  buildRequest,
  creationResetsAt,
  defaultChoices,
  discordMoveApi,
  formatResetTime,
  mergeMove,
  moveAvailability,
  moveFailure,
  moveOfEvent,
  moveSession,
  moveToResume,
  movingCount,
  overallProgress,
  phaseStates,
  returnFields,
  skippedGroups,
  stepOf,
} from "./discordMove";

const NAME_LIMIT = 32;
const SERVER_RULES = "https://zrzur.com/legal/server-owner-rules";
const ANNOUNCE_LIMIT = 2000;

/** Names in a row, joined the way the app's language joins a list */
const listed = (names: string[]) =>
  new Intl.ListFormat(document.documentElement.lang || undefined, {
    style: "short",
    type: "conjunction",
  }).format(names);

type Stage = "loading" | "intro" | "pick" | "move";

/**
 * Move your server from Discord: one page for the whole way, from signing
 * in with Discord to the announcement in the old server. Discord sends the
 * owner back here twice (`/discord-move/return` after sign-in,
 * `/discord-move/bot-return` after the bot was added); the move itself lives
 * on the server, so a reload lands on the step it is on.
 */
export function DiscordMovePage() {
  const { t } = useLingui();
  const client = useClient();
  const location = useLocation();
  const navigate = useNavigate();

  const [stage, setStage] = createSignal<Stage>("loading");
  const [link, setLink] = createSignal<DiscordMoveLink>();
  const [move, setMove] = createSignal<DiscordMove>();
  const [busy, setBusy] = createSignal(false);
  const [failure, setFailure] = createSignal<MoveFailure>();
  const [cause, setCause] = createSignal<unknown>();
  /** A short line about what just happened (a cancel at Discord) */
  const [notice, setNotice] = createSignal<JSX.Element>();
  const [stuck, setStuck] = createSignal(false);

  const available = () => moveAvailability(client());

  function fail(error: unknown) {
    setCause(error);
    setFailure(moveFailure(error));
  }
  function clearFailure() {
    setFailure(undefined);
    setCause(undefined);
  }

  /** Show a move: from the list, a return, or an event */
  function showMove(next: DiscordMove) {
    batch(() => {
      setMove((current) => mergeMove(current, next));
      setStage("move");
    });
  }

  async function begin() {
    const linked = moveSession.link();
    try {
      const open = moveToResume(await discordMoveApi.list(client()));
      if (open) {
        // a list leaves the preview out on some servers: fetch the move
        return showMove(
          open.state === "preview_ready" && !open.preview
            ? await discordMoveApi.fetch(client(), open._id)
            : open,
        );
      }
    } catch (error) {
      fail(error);
    }
    if (linked) {
      setLink(linked);
      setStage("pick");
    } else setStage("intro");
  }

  /** Back from Discord's sign-in page */
  async function signInReturned(search: string) {
    const fields = returnFields(search);
    if (fields.denied || !fields.code || !fields.state) {
      setNotice(t`The Discord sign-in was cancelled. Nothing was read.`);
      setStage("intro");
      return;
    }
    try {
      const linked = await discordMoveApi.linkFinish(
        client(),
        fields.code,
        fields.state,
      );
      moveSession.setLink(linked);
      batch(() => {
        setLink(linked);
        setStage("pick");
      });
    } catch (error) {
      fail(error);
      setStage("intro");
    }
  }

  /** Back from adding the bot */
  async function botReturned(search: string) {
    const fields = returnFields(search);
    const pending = moveSession.pending();
    const denied = fields.denied || !fields.code || !fields.state;
    // a "no" ends a move only when this tab asked: a link someone sends
    // must not cancel it
    if (denied && !pending) return begin();
    let target: DiscordMove | undefined;
    try {
      target = botReturnMove(
        await discordMoveApi.list(client()),
        pending?.id,
        fields.guildId,
      );
    } catch (error) {
      fail(error);
    }
    if (!target) return begin();
    if (denied) {
      // the owner said no at Discord: this move ends, nothing was read
      try {
        await discordMoveApi.cancel(client(), target._id);
      } catch {
        /* it expires on its own after an hour */
      }
      moveSession.setPending(undefined);
      setNotice(t`The bot was not added, so nothing was read.`);
      return begin();
    }
    try {
      const next = await discordMoveApi.bot(client(), target._id, {
        code: fields.code,
        state: fields.state,
        guild_id: fields.guildId,
      });
      moveSession.setPending(undefined);
      showMove(next);
    } catch (error) {
      fail(error);
      showMove(target);
    }
  }

  onMount(() => {
    const search = window.location.search;
    const path = location.pathname;
    moveSession.claim(client().user?.id ?? "");
    // the one-use code never stays in the address or the history
    if (path.endsWith(RETURN_PATH) || path.endsWith(BOT_RETURN_PATH))
      window.history.replaceState(null, "", MOVE_PATH);
    // not offered on this server: the page says so and asks nothing
    if (!available().open) return void setStage("intro");
    if (path.endsWith(BOT_RETURN_PATH)) void botReturned(search);
    else if (path.endsWith(RETURN_PATH)) void signInReturned(search);
    else void begin();
  });

  // live progress: every change of the move comes as an event
  const onUpdate = (event: unknown) => {
    const next = moveOfEvent(event);
    if (next && move()?._id === next._id) showMove(next);
  };
  onMount(() => {
    const { events } = client();
    events.on("event", onUpdate);
    onCleanup(() => events.off("event", onUpdate));
  });

  // and a slow look now and then, in case an event was missed
  createEffect(
    on(
      () => move()?.state,
      (state) => {
        const id = move()?._id;
        if (!id || !state || !["queued", "reading", "building"].includes(state))
          return;
        const timer = setInterval(async () => {
          try {
            showMove(await discordMoveApi.fetch(client(), id));
          } catch {
            /* the next look tries again */
          }
        }, 5000);
        onCleanup(() => clearInterval(timer));
      },
    ),
  );

  // the preview is left out of later events: fetch it once when missing
  createEffect(
    on(
      () =>
        move()?.state === "preview_ready" && !move()?.preview
          ? move()?._id
          : undefined,
      async (id) => {
        if (!id) return;
        try {
          showMove(await discordMoveApi.fetch(client(), id));
        } catch (error) {
          fail(error);
        }
      },
    ),
  );

  async function signIn() {
    if (busy()) return;
    setBusy(true);
    clearFailure();
    setNotice(undefined);
    setStuck(false);
    try {
      const { url } = await discordMoveApi.linkStart(
        client(),
        window.location.origin,
      );
      leaveForSignIn(url, () => {
        setStuck(true);
        setBusy(false);
      });
    } catch (error) {
      fail(error);
      setBusy(false);
    }
  }

  async function pickGuild(guild: DiscordGuildChoice, manageServer: boolean) {
    if (busy()) return;
    setBusy(true);
    clearFailure();
    setStuck(false);
    try {
      const created = await discordMoveApi.create(client(), {
        guild_id: guild.id,
        origin: window.location.origin,
        manage_server: manageServer,
      });
      moveSession.setPending({ id: created.move._id, botUrl: created.bot_url });
      setMove(created.move);
      leaveForSignIn(created.bot_url, () => {
        setStuck(true);
        setBusy(false);
        setStage("move");
      });
    } catch (error) {
      const open = activeMoveId(error);
      if (open) {
        // one open move at a time: carry on with the one already there
        try {
          showMove(await discordMoveApi.fetch(client(), open));
          setBusy(false);
          return;
        } catch {
          /* say the first failure */
        }
      }
      fail(error);
      setBusy(false);
    }
  }

  /** A call on the move on screen that answers with the move */
  async function act(call: (id: string) => Promise<DiscordMove>) {
    const id = move()?._id;
    if (!id || busy()) return;
    setBusy(true);
    clearFailure();
    try {
      showMove(await call(id));
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  }

  function startAgain() {
    batch(() => {
      setMove(undefined);
      clearFailure();
      setNotice(undefined);
      const linked = moveSession.link();
      setLink(linked);
      setStage(linked ? "pick" : "intro");
    });
  }

  const failureText = (): JSX.Element => {
    switch (failure()) {
      case "disabled":
        return t`Moving a server from Discord is not switched on here yet.`;
      case "link_failed":
        return t`The Discord sign-in did not work or ran out. Sign in again.`;
      case "guild_not_allowed":
        return t`You need to own this Discord server or be an administrator there. If you are, sign in again.`;
      case "wrong_guild":
        return t`The bot was added to another server than the one you picked. It left that server again. Add it to the right one.`;
      case "move_state":
        return t`This step is already done. The page shows where the move is now.`;
      case "cannot_post":
        return t`The bot may not post in that channel. Pick another one.`;
      case "unavailable":
        return t`Discord did not answer. Try again in a moment.`;
      case "limited":
        return t`Too many tries. Wait a little and try again.`;
      case "too_many_servers":
        return t`You can't make another server right now. Leave or delete one first.`;
      case "creation_limit":
        return <CreationLimit at={creationResetsAt(cause())} />;
      default:
        return <TranslatedError error={cause()} />;
    }
  };

  const step = () => {
    const current = move();
    if (stage() !== "move" || !current) return stage() === "pick" ? 1 : 0;
    switch (stepOf(current)) {
      case "bot":
      case "reading":
        return 2;
      case "preview":
        return 3;
      case "building":
        return 4;
      case "failed":
        // a stop while reading is on the bot step; while building, on build
        return current.phase && READ_PHASES.includes(current.phase as never)
          ? 2
          : current.server || current.phase
            ? 4
            : 3;
      default:
        return 5;
    }
  };

  return (
    <Base>
      <Page data-discord-move={stage() === "move" ? stepOf(move()!) : stage()}>
        <Head>
          <h1>
            <Trans>Move your server from Discord</Trans>
          </h1>
          <Steps aria-label={t`Steps`}>
            <For
              each={[
                t`Sign in`,
                t`Pick a server`,
                t`Add the bot`,
                t`Check`,
                t`Build`,
                t`Done`,
              ]}
            >
              {(label, index) => (
                <li
                  data-state={
                    index() < step()
                      ? "done"
                      : index() === step()
                        ? "now"
                        : "next"
                  }
                  aria-current={index() === step() ? "step" : undefined}
                >
                  {label}
                </li>
              )}
            </For>
          </Steps>
        </Head>

        <Show when={notice()}>
          <Note role="status">{notice()}</Note>
        </Show>

        <Switch>
          <Match when={!available().open && stage() !== "loading"}>
            <Fine>
              <Trans>
                Moving a server from Discord is not switched on here yet.
              </Trans>
            </Fine>
          </Match>
          <Match when={stage() === "loading"}>
            <Loading>
              <CircularProgress />
            </Loading>
          </Match>
          <Match when={stage() === "intro"}>
            <Intro busy={busy()} onSignIn={signIn} />
          </Match>
          <Match when={stage() === "pick" && link()}>
            {(current) => (
              <Pick
                link={current()}
                busy={busy()}
                onPick={pickGuild}
                onSignInAgain={signIn}
              />
            )}
          </Match>
          <Match when={stage() === "move" && move()}>
            {(current) => (
              <MoveView
                move={current()}
                busy={busy()}
                act={act}
                onStartAgain={startAgain}
                onFail={fail}
                failure={failure()}
                onOpen={(path) => navigate(path)}
              />
            )}
          </Match>
        </Switch>

        <Show when={stuck()}>
          <Failure role="alert">
            <Trans>
              Discord's page did not open. If you use the Zrzur desktop app,
              install the latest version, then try again.
            </Trans>
          </Failure>
        </Show>
        <Show when={failure()}>
          <Failure role="alert" data-move-failure={failure()}>
            {failureText()}
          </Failure>
        </Show>
      </Page>
    </Base>
  );
}

/** What moves and what stays, then the Discord sign-in */
function Intro(props: { busy: boolean; onSignIn: () => void }) {
  return (
    <Stack>
      <Lead>
        <Trans>
          Sign in with Discord, pick your server and Zrzur builds it here:
          channels, roles, emoji and more, in a few clicks.
        </Trans>
      </Lead>
      <SettingsSection title={<Trans>Moves over</Trans>}>
        <Line
          tone="success"
          text={
            <Trans>
              Categories, channels and their permissions, roles with their
              colours
            </Trans>
          }
        />
        <Line
          tone="success"
          text={
            <Trans>Emoji, stickers, the icon, banner and description</Trans>
          }
        />
        <Line
          tone="success"
          text={
            <Trans>
              The rules channel, events still to come and AutoMod rules Zrzur
              has a match for
            </Trans>
          }
        />
        <Line
          tone="success"
          text={
            <Trans>
              Later, members who link Discord get their old roles back
            </Trans>
          }
        />
      </SettingsSection>
      <SettingsSection title={<Trans>Stays behind</Trans>}>
        <Line
          tone="muted"
          text={
            <Trans>
              Messages, members, bans, invites, webhooks, bots and nicknames.
              Nothing about a person is copied.
            </Trans>
          }
        />
      </SettingsSection>
      <Fine>
        <Trans>
          Zrzur never sees your Discord password and keeps no Discord sign-in.
          Only servers you own or run as an administrator are listed. Zrzur is
          not affiliated with Discord.
        </Trans>
      </Fine>
      <Actions>
        <Button
          size="md"
          isDisabled={props.busy}
          onPress={props.onSignIn}
          data-move-sign-in
        >
          <Trans>Sign in with Discord</Trans>
        </Button>
      </Actions>
    </Stack>
  );
}

/** The Discord servers the owner may move */
function Pick(props: {
  link: DiscordMoveLink;
  busy: boolean;
  onPick: (guild: DiscordGuildChoice, manageServer: boolean) => void;
  onSignInAgain: () => void;
}) {
  const { t } = useLingui();
  const [automod, setAutomod] = createSignal(false);
  const name = () => props.link.discord_user.name;
  const hidden = () => props.link.hidden;
  return (
    <Stack>
      <Lead>
        <Trans>
          Signed in to Discord as <Bidi>{name()}</Bidi>. Pick the server to
          move.
        </Trans>
      </Lead>
      <Show
        when={props.link.guilds.length}
        fallback={
          <Fine>
            <Trans>
              No server you own or run as an administrator was found on this
              Discord account.
            </Trans>
          </Fine>
        }
      >
        <Guilds role="list" aria-label={t`Your Discord servers`}>
          <For each={props.link.guilds}>
            {(guild) => (
              <GuildButton
                type="button"
                role="listitem"
                data-move-guild={guild.id}
                disabled={props.busy}
                onClick={() => props.onPick(guild, automod())}
              >
                <GuildPicture name={guild.name} url={guild.icon_url} />
                <GuildName>
                  <bdi>{guild.name}</bdi>
                </GuildName>
                <SettingsStatus>
                  <Show
                    when={guild.role === "owner"}
                    fallback={<Trans>Administrator</Trans>}
                  >
                    <Trans>Owner</Trans>
                  </Show>
                </SettingsStatus>
                <Icon name="caret-right" size={16} />
              </GuildButton>
            )}
          </For>
        </Guilds>
      </Show>
      <Show when={hidden()}>
        <Fine>
          {t`Servers where you are only a member are not listed: ${hidden()}`}
        </Fine>
      </Show>
      <SettingsSection>
        <SettingsRow
          icon={<Icon name="shield" size={20} />}
          title={<Trans>Also move AutoMod rules and the welcome screen</Trans>}
          description={
            <Trans>
              The bot then also asks for Manage Server, only to read them.
            </Trans>
          }
          onClick={() => setAutomod(!automod())}
          disabled={props.busy}
          control={(ids) => (
            <Toggle
              checked={automod()}
              onChange={setAutomod}
              disabled={props.busy}
              aria-labelledby={ids.labelId}
            />
          )}
        />
      </SettingsSection>
      <Fine>
        <Trans>
          Next, Discord asks you to add the Zrzur bot to that server. It only
          reads, posts nothing unless you ask, and leaves when the move ends.
        </Trans>
      </Fine>
      <Actions>
        <Button
          variant="text"
          size="md"
          isDisabled={props.busy}
          onPress={props.onSignInAgain}
        >
          <Trans>Use another Discord account</Trans>
        </Button>
      </Actions>
    </Stack>
  );
}

/** A Discord server's picture, through Zrzur's own proxy, or its first letter */
function GuildPicture(props: { name: string; url?: string | null }) {
  const client = useClient();
  const [broken, setBroken] = createSignal(false);
  const src = () =>
    props.url && !broken() ? client().proxyFile(props.url) : undefined;
  return (
    <Show
      when={src()}
      fallback={
        <Initial aria-hidden="true">
          {Array.from(props.name.trim())[0]?.toUpperCase() ?? "?"}
        </Initial>
      }
    >
      {(url) => <Picture src={url()} alt="" onError={() => setBroken(true)} />}
    </Show>
  );
}

/** The move on screen, at whatever step it is */
function MoveView(props: {
  move: DiscordMove;
  busy: boolean;
  failure?: MoveFailure;
  act: (call: (id: string) => Promise<DiscordMove>) => Promise<void>;
  onStartAgain: () => void;
  onFail: (error: unknown) => void;
  onOpen: (path: string) => void;
}) {
  const client = useClient();
  const guildName = () => props.move.guild_name;
  const cancel = () => props.act((id) => discordMoveApi.cancel(client(), id));
  return (
    <Stack>
      <GuildHead>
        <GuildPicture
          name={props.move.guild_name}
          url={props.move.guild_icon_url}
        />
        <div>
          <strong>
            <Bidi>{guildName()}</Bidi>
          </strong>
          <small>
            <Show
              when={props.move.role === "owner"}
              fallback={<Trans>On Discord, you are an administrator</Trans>}
            >
              <Trans>On Discord, you are the owner</Trans>
            </Show>
          </small>
        </div>
      </GuildHead>
      <Switch>
        <Match when={stepOf(props.move) === "bot"}>
          <BotStep move={props.move} busy={props.busy} onCancel={cancel} />
        </Match>
        <Match when={stepOf(props.move) === "reading"}>
          <Working
            move={props.move}
            title={<Trans>Reading your server…</Trans>}
          />
          <Actions>
            <Button
              variant="text"
              size="md"
              isDisabled={props.busy}
              onPress={cancel}
            >
              <Trans>Cancel the move</Trans>
            </Button>
          </Actions>
        </Match>
        <Match when={stepOf(props.move) === "preview" && props.move.preview}>
          {(preview) => (
            <PreviewStep
              move={props.move}
              preview={preview()}
              busy={props.busy}
              onCancel={cancel}
              onBuild={(choices) =>
                props.act((id) =>
                  discordMoveApi.build(
                    client(),
                    id,
                    buildRequest(preview(), choices),
                  ),
                )
              }
            />
          )}
        </Match>
        <Match when={stepOf(props.move) === "preview"}>
          <Loading>
            <CircularProgress />
          </Loading>
        </Match>
        <Match when={stepOf(props.move) === "building"}>
          <BuildStep move={props.move} busy={props.busy} onCancel={cancel} />
        </Match>
        <Match when={stepOf(props.move) === "announce"}>
          <AnnounceStep
            move={props.move}
            busy={props.busy}
            act={props.act}
            onFail={props.onFail}
          />
        </Match>
        <Match when={stepOf(props.move) === "done"}>
          <DoneStep move={props.move} onOpen={props.onOpen} />
        </Match>
        <Match when={stepOf(props.move) === "failed"}>
          <FailedStep
            move={props.move}
            busy={props.busy}
            onResume={() =>
              props.act((id) => discordMoveApi.resume(client(), id))
            }
            onCancel={cancel}
            onStartAgain={props.onStartAgain}
          />
        </Match>
        <Match when={stepOf(props.move) === "cancelled"}>
          <SettingsSection>
            <Line
              tone="muted"
              text={
                <Trans>
                  The move was cancelled. Anything half built was removed and
                  the bot left your Discord server.
                </Trans>
              }
            />
          </SettingsSection>
          <Actions>
            <Button size="md" onPress={props.onStartAgain}>
              <Trans>Start again</Trans>
            </Button>
          </Actions>
        </Match>
      </Switch>
    </Stack>
  );
}

function BotStep(props: {
  move: DiscordMove;
  busy: boolean;
  onCancel: () => void;
}) {
  const botUrl = () => {
    const pending = moveSession.pending();
    return pending?.id === props.move._id ? pending.botUrl : undefined;
  };
  const [stuck, setStuck] = createSignal(false);
  return (
    <>
      <Lead>
        <Trans>
          Add the Zrzur bot to your Discord server. Discord shows what it may
          do; it only reads the server.
        </Trans>
      </Lead>
      <Show when={stuck()}>
        <Failure role="alert">
          <Trans>
            Discord's page did not open. If you use the Zrzur desktop app,
            install the latest version, then try again.
          </Trans>
        </Failure>
      </Show>
      <Actions>
        <Button
          variant="text"
          size="md"
          isDisabled={props.busy}
          onPress={props.onCancel}
        >
          <Trans>Cancel the move</Trans>
        </Button>
        <Show
          when={botUrl()}
          fallback={
            <Button size="md" isDisabled={props.busy} onPress={props.onCancel}>
              <Trans>Start again</Trans>
            </Button>
          }
        >
          {(url) => (
            <Button
              size="md"
              isDisabled={props.busy}
              onPress={() => {
                setStuck(false);
                leaveForSignIn(url(), () => setStuck(true));
              }}
            >
              <Trans>Add the bot on Discord</Trans>
            </Button>
          )}
        </Show>
      </Actions>
    </>
  );
}

/** Progress of reading or building, with the step it is on */
function Working(props: { move: DiscordMove; title: JSX.Element }) {
  const { t } = useLingui();
  const value = () => Math.round(overallProgress(props.move) * 100);
  const counts = () => props.move.progress ?? { done: 0, total: 0 };
  return (
    <SettingsSection>
      <ProgressBlock role="status" aria-live="polite">
        <ProgressHead>
          <strong>{props.title}</strong>
          <Number>{t`${value()}%`}</Number>
        </ProgressHead>
        <Meter
          role="progressbar"
          aria-label={t`Progress`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={value()}
        >
          <span style={{ width: `${value()}%` }} />
        </Meter>
        <small>
          <PhaseName phase={props.move.phase} />
          <Show when={counts().total > 1}>
            {" · "}
            <Number>{t`${counts().done} of ${counts().total}`}</Number>
          </Show>
        </small>
      </ProgressBlock>
    </SettingsSection>
  );
}

/** A phase of the move in the owner's words */
function PhaseName(props: { phase?: string | null }) {
  return (
    <Switch fallback={<Trans>Getting ready</Trans>}>
      <Match when={props.phase === "guild"}>
        <Trans>The server and its roles</Trans>
      </Match>
      <Match when={props.phase === "channels" || props.phase === "structure"}>
        <Trans>Categories, channels and roles</Trans>
      </Match>
      <Match
        when={
          props.phase === "onboarding" ||
          props.phase === "welcome" ||
          props.phase === "rules"
        }
      >
        <Trans>Rules and welcome</Trans>
      </Match>
      <Match
        when={props.phase === "automod" || props.phase === "automod_build"}
      >
        <Trans>AutoMod rules</Trans>
      </Match>
      <Match when={props.phase === "events" || props.phase === "events_build"}>
        <Trans>Events</Trans>
      </Match>
      <Match when={props.phase === "look"}>
        <Trans>Icon and banner</Trans>
      </Match>
      <Match when={props.phase === "emoji"}>
        <Trans>Emoji</Trans>
      </Match>
      <Match when={props.phase === "stickers"}>
        <Trans>Stickers</Trans>
      </Match>
      <Match when={props.phase === "carry_over"}>
        <Trans>Member roles</Trans>
      </Match>
    </Switch>
  );
}

/** Everything that will move, with the owner's choices */
function PreviewStep(props: {
  move: DiscordMove;
  preview: DiscordMovePreview;
  busy: boolean;
  onBuild: (choices: MoveChoices) => void;
  onCancel: () => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  // eslint-disable-next-line solid/reactivity
  const start = defaultChoices(props.preview, {
    // eslint-disable-next-line solid/reactivity
    manageServer: props.move.manage_server,
    carryOver: moveAvailability(client()).carryOver,
  });
  const [choices, setChoices] = createSignal<MoveChoices>(start);
  const [agreed, setAgreed] = createSignal(false);
  const [open, setOpen] = createSignal<string>();
  const groups = () => props.preview.groups;
  const report = () => props.preview.report;
  const skip = () => choices().skip;
  const change = (patch: Partial<MoveChoices>) =>
    setChoices((current) => ({ ...current, ...patch }));
  const toggleItem = (id: string, on: boolean) => {
    const next = new Set(skip());
    if (on) next.delete(id);
    else next.add(id);
    change({ skip: next });
  };
  const toggleCarry = (id: string, on: boolean) => {
    const next = new Set(choices().noCarry);
    if (on) next.delete(id);
    else next.add(id);
    change({ noCarry: next });
  };
  // (v1.3) a moderation role starts off: its switch writes `carry`
  const toggleModeration = (id: string, on: boolean) => {
    const next = new Set(choices().carry);
    if (on) next.add(id);
    else next.delete(id);
    change({ carry: next });
  };
  const carried = (role: { id: string; moderation?: boolean }) =>
    role.moderation
      ? choices().carry.has(role.id)
      : !choices().noCarry.has(role.id);
  const setCarried = (
    role: { id: string; moderation?: boolean },
    on: boolean,
  ) => (role.moderation ? toggleModeration : toggleCarry)(role.id, on);
  const has = (warning: string) => props.preview.warnings.includes(warning);
  const name = () => choices().name;
  const canBuild = () =>
    !props.busy &&
    !!name().trim() &&
    agreed() &&
    movingCount(groups().channels, skip()) > 0;
  const heldBack = () =>
    (groups().roles.items ?? [])
      .filter((role) => role.held_back)
      .map((role) => role.name);
  const colourOf = createMemo(() => {
    const colours = new Map<string, string | null | undefined>();
    for (const role of props.preview.structure.roles ?? [])
      colours.set(role.key, role.colour);
    return colours;
  });

  /** One group row: icon, name, how many move, its switch or list */
  const group = (options: {
    id: string;
    icon: IconName;
    title: JSX.Element;
    count: number;
    total?: number;
    on?: boolean;
    onToggle?: (on: boolean) => void;
    description?: JSX.Element;
    list?: boolean;
  }) => (
    <SettingsRow
      icon={<Icon name={options.icon} size={20} />}
      title={options.title}
      description={options.description}
      onClick={
        options.list
          ? () => setOpen(open() === options.id ? undefined : options.id)
          : options.onToggle
            ? () => options.onToggle!(!options.on)
            : undefined
      }
      disabled={props.busy}
      secondary={
        <Count data-move-count={options.id}>
          <Show
            when={
              options.total !== undefined && options.total !== options.count
            }
            fallback={options.count}
          >
            {t`${options.count} of ${options.total!}`}
          </Show>
        </Count>
      }
      control={(ids) => (
        <Show
          when={options.onToggle}
          fallback={
            <Show when={options.list}>
              <Icon
                name={open() === options.id ? "caret-down" : "caret-right"}
                size={16}
              />
            </Show>
          }
        >
          <Toggle
            checked={!!options.on}
            onChange={(value) => options.onToggle!(value)}
            disabled={props.busy}
            aria-labelledby={ids.labelId}
          />
        </Show>
      )}
    />
  );

  /** The items of a group, each with its own switch */
  const items = (
    list: {
      id: string;
      name: string;
      kind?: string | null;
      held_back?: boolean;
    }[],
    options: {
      off?: boolean;
      colour?: boolean;
      icon?: (kind?: string | null) => IconName;
    } = {},
  ) => (
    <Items>
      <For each={list}>
        {(item) => (
          <SettingsRow
            icon={
              options.colour ? (
                <Dot
                  style={{
                    background: colourOf().get(item.id) ?? "var(--z-fg-muted)",
                  }}
                />
              ) : options.icon ? (
                <Icon name={options.icon(item.kind)} size={18} />
              ) : undefined
            }
            title={<Bidi>{item.name}</Bidi>}
            disabled={props.busy || options.off}
            onClick={() => toggleItem(item.id, skip().has(item.id))}
            secondary={
              item.held_back ? (
                <SettingsStatus tone="warning">
                  <Trans>Control held back</Trans>
                </SettingsStatus>
              ) : undefined
            }
            control={(ids) => (
              <Toggle
                checked={!skip().has(item.id) && !options.off}
                onChange={(value) => toggleItem(item.id, value)}
                disabled={props.busy || options.off}
                aria-labelledby={ids.labelId}
              />
            )}
          />
        )}
      </For>
    </Items>
  );

  const channelIcon = (kind?: string | null): IconName =>
    kind === "voice" || kind === "stage"
      ? "speaker-high"
      : kind === "forum"
        ? "chats-circle"
        : kind === "announcement"
          ? "megaphone"
          : "hash";

  return (
    <>
      <Lead>
        <Trans>Nothing is built yet. Check what moves, then build.</Trans>
      </Lead>
      <TextField
        name="name"
        label={t`Server name`}
        maxlength={NAME_LIMIT}
        disabled={props.busy}
        value={name()}
        onInput={(event) => change({ name: event.currentTarget.value })}
      />

      <SettingsSection title={<Trans>What moves</Trans>}>
        {group({
          id: "channels",
          icon: "hash",
          title: <Trans>Channels and categories</Trans>,
          count: movingCount(groups().channels, skip()),
          total: groups().channels.count,
          list: true,
        })}
        <Show when={open() === "channels"}>
          {items(groups().channels.items ?? [], { icon: channelIcon })}
        </Show>
        {group({
          id: "roles",
          icon: "users",
          title: <Trans>Roles and their colours</Trans>,
          count: movingCount(groups().roles, skip()),
          total: groups().roles.count,
          list: true,
        })}
        <Show when={open() === "roles"}>
          {items(groups().roles.items ?? [], { colour: true })}
        </Show>
        {group({
          id: "emoji",
          icon: "smiley",
          title: <Trans>Emoji</Trans>,
          count: movingCount(groups().emoji, skip(), choices().emoji),
          total: groups().emoji.count,
          on: choices().emoji,
          onToggle: (value) => change({ emoji: value }),
          description: has("emoji_over_limit") ? (
            <Trans>
              More than this server holds here: the first ones move.
            </Trans>
          ) : undefined,
        })}
        {group({
          id: "stickers",
          icon: "image",
          title: <Trans>Stickers</Trans>,
          count: movingCount(groups().stickers, skip(), choices().stickers),
          total: groups().stickers.count,
          on: choices().stickers,
          onToggle: (value) => change({ stickers: value }),
          description: has("lottie_stickers_skipped") ? (
            <Trans>Animated Lottie stickers can't move.</Trans>
          ) : undefined,
        })}
        {group({
          id: "events",
          icon: "calendar",
          title: <Trans>Events still to come</Trans>,
          count: movingCount(groups().events, skip(), choices().events),
          total: groups().events.count,
          on: choices().events,
          onToggle: (value) => change({ events: value }),
        })}
        {group({
          id: "look",
          icon: "palette",
          title: <Trans>Icon, banner and description</Trans>,
          count: choices().look
            ? [
                groups().look.icon,
                groups().look.banner,
                groups().look.description,
              ].filter(Boolean).length
            : 0,
          on: choices().look,
          onToggle: (value) => change({ look: value }),
        })}
        {group({
          id: "welcome",
          icon: "sign-in",
          title: <Trans>Rules channel and welcome questions</Trans>,
          count: choices().welcome
            ? (groups().welcome.rules_channel ? 1 : 0) +
              groups().welcome.onboarding_questions
            : 0,
          on: choices().welcome,
          onToggle: (value) => change({ welcome: value }),
        })}
        <Show
          when={groups().safety.read}
          fallback={
            <SettingsRow
              icon={<Icon name="shield" size={20} />}
              title={<Trans>AutoMod rules</Trans>}
              description={
                <Trans>
                  Not read: the bot did not get Manage Server. Start again with
                  AutoMod switched on to move them.
                </Trans>
              }
            />
          }
        >
          {group({
            id: "safety",
            icon: "shield",
            title: <Trans>AutoMod rules Zrzur has a match for</Trans>,
            count: choices().safety ? groups().safety.automod_rules : 0,
            on: choices().safety,
            onToggle: (value) => change({ safety: value }),
          })}
        </Show>
      </SettingsSection>

      <SettingsSection
        title={<Trans>Member roles</Trans>}
        description={
          <>
            <Trans>
              When a member links Discord in Settings › Connections, they get
              the roles they hold there. Roles with control of the server are
              never given this way.
            </Trans>{" "}
            <Trans>
              Roles that can moderate (kick, ban, manage messages and the like)
              stay off unless you switch them on.
            </Trans>
          </>
        }
      >
        <SettingsRow
          icon={<Icon name="key" size={20} />}
          title={<Trans>Give members their roles back</Trans>}
          disabled={props.busy || !moveAvailability(client()).carryOver}
          onClick={() => change({ carryOver: !choices().carryOver })}
          control={(ids) => (
            <Toggle
              checked={choices().carryOver}
              onChange={(value) => change({ carryOver: value })}
              disabled={props.busy || !moveAvailability(client()).carryOver}
              aria-labelledby={ids.labelId}
            />
          )}
        />
        <Show when={choices().carryOver}>
          <Items>
            <For
              each={(groups().roles.items ?? []).filter(
                (role) => !role.held_back && !skip().has(role.id),
              )}
            >
              {(role) => (
                <SettingsRow
                  icon={
                    <Dot
                      style={{
                        background:
                          colourOf().get(role.id) ?? "var(--z-fg-muted)",
                      }}
                    />
                  }
                  title={<Bidi>{role.name}</Bidi>}
                  disabled={props.busy}
                  onClick={() => setCarried(role, !carried(role))}
                  secondary={
                    role.moderation ? (
                      <SettingsStatus tone="neutral">
                        <Trans>Moderation</Trans>
                      </SettingsStatus>
                    ) : undefined
                  }
                  control={(ids) => (
                    <Toggle
                      checked={carried(role)}
                      onChange={(value) => setCarried(role, value)}
                      disabled={props.busy}
                      aria-labelledby={ids.labelId}
                    />
                  )}
                />
              )}
            </For>
          </Items>
        </Show>
      </SettingsSection>

      <div data-move-wont>
        <SettingsSection title={<Trans>Can't move</Trans>}>
          <Show when={heldBack().length}>
            <Line
              tone="warning"
              text={t`Control of the server is not copied. You switch it on yourself in Roles for: ${listed(heldBack())}`}
            />
          </Show>
          <Show when={report().skipped_channels.length}>
            <Line
              tone="warning"
              text={t`Channels of a kind Zrzur can't build: ${listed(report().skipped_channels)}`}
            />
          </Show>
          <Show when={report().over_limit_channels + report().over_limit_roles}>
            <Line
              tone="warning"
              text={t`Beyond what one server holds here and left out: ${report().over_limit_channels} channels, ${report().over_limit_roles} roles`}
            />
          </Show>
          <Show when={has("stage_channels_as_voice")}>
            <Line
              tone="muted"
              text={<Trans>Stage channels become voice channels.</Trans>}
            />
          </Show>
          <Show
            when={has("member_overwrites_dropped") || report().member_overrides}
          >
            <Line
              tone="muted"
              text={
                <Trans>Permissions set for single members are left out.</Trans>
              }
            />
          </Show>
          <Show when={has("welcome_screen_not_readable")}>
            <Line
              tone="muted"
              text={<Trans>The welcome screen could not be read.</Trans>}
            />
          </Show>
          <Show when={report().unmatched_permissions.length}>
            <Line
              tone="muted"
              text={t`Kinds of permission Zrzur has no match for: ${report().unmatched_permissions.length}`}
            />
          </Show>
          <Line
            tone="muted"
            text={
              <Trans>
                Messages, members, bans, invites, webhooks, bots and nicknames
              </Trans>
            }
          />
        </SettingsSection>
      </div>

      <SettingsSection>
        <SettingsRow
          title={
            <RulesText>
              <Trans>
                I agree to{" "}
                <a
                  href={SERVER_RULES}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(event) => event.stopPropagation()}
                >
                  Zrzur's rules for server owners
                </a>
              </Trans>
            </RulesText>
          }
          disabled={props.busy}
          onClick={() => setAgreed(!agreed())}
          control={(ids) => (
            <Toggle
              checked={agreed()}
              onChange={setAgreed}
              disabled={props.busy}
              aria-labelledby={ids.labelId}
            />
          )}
        />
      </SettingsSection>
      <Actions>
        <Button
          variant="text"
          size="md"
          isDisabled={props.busy}
          onPress={props.onCancel}
        >
          <Trans>Cancel the move</Trans>
        </Button>
        <Button
          size="md"
          isDisabled={!canBuild()}
          onPress={() => props.onBuild(choices())}
          data-move-build
        >
          <Trans>Build the server</Trans>
        </Button>
      </Actions>
    </>
  );
}

function BuildStep(props: {
  move: DiscordMove;
  busy: boolean;
  onCancel: () => void;
}) {
  return (
    <>
      <Working move={props.move} title={<Trans>Building your server…</Trans>} />
      <SettingsSection>
        <For each={phaseStates(props.move)}>
          {(entry) => (
            <SettingsRow
              icon={<StateDot data-state={entry.state} />}
              title={<PhaseName phase={entry.phase} />}
            />
          )}
        </For>
      </SettingsSection>
      <Fine>
        <Trans>
          You can leave this page: the move goes on, and it is here when you
          come back.
        </Trans>
      </Fine>
      <Actions>
        <Button
          variant="text"
          size="md"
          isDisabled={props.busy}
          onPress={props.onCancel}
        >
          <Trans>Cancel and remove what was built</Trans>
        </Button>
      </Actions>
    </>
  );
}

/** What was built, in numbers */
function Built(props: { move: DiscordMove }) {
  const { t } = useLingui();
  // the icon and banner have no name of their own: say which one it was
  const names = (group: { kind: string; names: string[] }) =>
    group.kind === "icon"
      ? [t`Icon`]
      : group.kind === "banner"
        ? [t`Banner`]
        : group.names;
  const report = () => props.move.preview?.report;
  const result = () => props.move.result;
  return (
    <SettingsSection>
      <Show when={report()}>
        {(current) => (
          <Line
            tone="success"
            text={t`Categories: ${current().categories} · Channels: ${current().channels} · Roles: ${current().roles}`}
          />
        )}
      </Show>
      <Show when={result()}>
        {(current) => (
          <>
            <Line
              tone="success"
              text={t`Emoji: ${current().emoji} · Stickers: ${current().stickers} · Events: ${current().events}`}
            />
            <Show when={current().automod_rules}>
              <Line
                tone="success"
                text={t`AutoMod rules: ${current().automod_rules}`}
              />
            </Show>
            <For each={skippedGroups(current().skipped)}>
              {(group) => (
                <Line
                  tone="warning"
                  text={
                    <Bidi>
                      {group.reason === "too_large"
                        ? t`Too large to move: ${listed(names(group))}`
                        : t`Could not be moved: ${listed(names(group))}`}
                    </Bidi>
                  }
                />
              )}
            </For>
          </>
        )}
      </Show>
    </SettingsSection>
  );
}

/** The server is built: an invite, and the announcement in the old server */
function AnnounceStep(props: {
  move: DiscordMove;
  busy: boolean;
  act: (call: (id: string) => Promise<DiscordMove>) => Promise<void>;
  onFail: (error: unknown) => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const instance = useInstance();
  const [channels, setChannels] = createSignal<DiscordAnnounceChannel[]>();
  const [channel, setChannel] = createSignal("");
  const [text, setText] = createSignal("");
  const [invite, setInvite] = createSignal("");

  onMount(async () => {
    try {
      const list = await discordMoveApi.channels(client(), props.move._id);
      batch(() => {
        setChannels(list);
        setChannel(
          (list.find((entry) => entry.kind === "announcement") ?? list[0])
            ?.id ?? "",
        );
      });
    } catch (error) {
      setChannels([]);
      props.onFail(error);
    }
    const link = await inviteFor(client(), props.move.server, instance);
    setInvite(link);
    setText(
      link
        ? t`We are moving to Zrzur! The channels, roles and emoji are already there. Join us here: ${link}`
        : t`We are moving to Zrzur! The channels, roles and emoji are already there.`,
    );
  });

  return (
    <>
      <Lead>
        <Trans>
          Your server is built. Tell your Discord members where to find it: the
          bot posts your message once, then leaves.
        </Trans>
      </Lead>
      <Built move={props.move} />
      <Show when={invite()}>
        <CopyField label={t`Invite link`} value={invite()} />
      </Show>
      <Show
        when={channels()?.length}
        fallback={
          <Show when={channels()}>
            <Fine>
              <Trans>
                The bot can't post in any channel there. Copy the message and
                post it yourself.
              </Trans>
            </Fine>
          </Show>
        }
      >
        <FloatingSelect
          label={t`Post in`}
          value={channel()}
          disabled={props.busy}
          onChange={(event) => setChannel(event.currentTarget.value)}
        >
          <For each={channels()}>
            {(entry) => (
              <MenuItem value={entry.id}>
                <Bidi>
                  #{entry.name}
                  {entry.category ? ` · ${entry.category}` : ""}
                </Bidi>
              </MenuItem>
            )}
          </For>
        </FloatingSelect>
      </Show>
      <TextField
        name="announcement"
        label={t`Your message`}
        rows={4}
        maxlength={ANNOUNCE_LIMIT}
        disabled={props.busy}
        value={text()}
        onInput={(event) => setText(event.currentTarget.value)}
      />
      <Fine>
        <Trans>
          Posted with every mention switched off, so nobody is pinged.
        </Trans>
      </Fine>
      <Actions>
        <Button
          variant="text"
          size="md"
          isDisabled={props.busy}
          onPress={() => {
            postedIn = undefined;
            void props.act((id) => discordMoveApi.finish(client(), id));
          }}
          data-move-self
        >
          <Trans>I'll post it myself</Trans>
        </Button>
        <Button
          size="md"
          isDisabled={props.busy || !channel() || !text().trim()}
          onPress={() => {
            const chosen = channels()?.find((entry) => entry.id === channel());
            postedIn = chosen?.name;
            void props.act((id) =>
              discordMoveApi.announce(client(), id, {
                channel_id: channel(),
                text: text().trim(),
              }),
            );
          }}
          data-move-announce
        >
          <Trans>Post in Discord</Trans>
        </Button>
      </Actions>
    </>
  );
}

/** The channel the announcement went to, for the last step */
let postedIn: string | undefined;

/** Invites made on this page, by server: the done step shows the same one */
const invites = new Map<string, string>();

/** A lasting invite to the built server's first text channel */
async function inviteFor(
  client: ReturnType<ReturnType<typeof useClient>>,
  serverId: string | null | undefined,
  instance: ReturnType<typeof useInstance>,
) {
  if (serverId && invites.has(serverId)) return invites.get(serverId)!;
  const server = serverId ? client.servers.get(serverId) : undefined;
  const channel = server?.channels.find(
    (entry) => entry.type === "TextChannel",
  );
  if (!channel) return "";
  try {
    const link = getInviteLink(
      (await channel.createInvite({ expiresIn: null }))._id,
      instance,
    );
    invites.set(serverId!, link);
    return link;
  } catch {
    return "";
  }
}

function DoneStep(props: {
  move: DiscordMove;
  onOpen: (path: string) => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const instance = useInstance();
  const [invite, setInvite] = createSignal("");
  const posted = postedIn;
  onMount(async () =>
    setInvite(await inviteFor(client(), props.move.server, instance)),
  );
  return (
    <>
      <Lead>
        <Trans>Your server has moved. Welcome to Zrzur!</Trans>
      </Lead>
      <Built move={props.move} />
      <Show when={posted}>
        {(name) => (
          <SettingsSection>
            <Line
              tone="success"
              text={t`Your message was posted in #${name()} on Discord. The bot has left.`}
            />
          </SettingsSection>
        )}
      </Show>
      <Show when={invite()}>
        <CopyField label={t`Share this invite`} value={invite()} />
      </Show>
      <Fine>
        <Trans>
          Members get their roles back when they link Discord in Settings ›
          Connections. You can change that in Server settings › Discord.
        </Trans>
      </Fine>
      <Actions>
        <Show when={props.move.server}>
          {(server) => (
            <Button
              size="md"
              onPress={() => props.onOpen(`/server/${server()}`)}
            >
              <Trans>Go to the server</Trans>
            </Button>
          )}
        </Show>
      </Actions>
    </>
  );
}

/** New servers come at a pace: say when the next one can be made */
function CreationLimit(props: { at?: number }) {
  const { t, i18n } = useLingui();
  return (
    <Show
      when={props.at}
      fallback={t`You have made as many new servers as you can for now. Try again later.`}
    >
      {(at) =>
        t`You have made as many new servers as you can for now. You can make the next one from ${formatResetTime(at(), i18n().locale)}.`
      }
    </Show>
  );
}

function FailedStep(props: {
  move: DiscordMove;
  busy: boolean;
  onResume: () => void;
  onCancel: () => void;
  onStartAgain: () => void;
}) {
  const error = () => props.move.error;
  return (
    <>
      <SettingsSection>
        <Line
          tone="warning"
          text={
            <Switch
              fallback={<Trans>Something went wrong while moving.</Trans>}
            >
              <Match when={error()?.code === "rate_limited"}>
                <Trans>Discord asked Zrzur to slow down.</Trans>
              </Match>
              <Match when={error()?.code === "discord_unavailable"}>
                <Trans>Discord did not answer.</Trans>
              </Match>
              <Match
                when={
                  error()?.code === "discord_forbidden" ||
                  error()?.code === "bot_removed"
                }
              >
                <Trans>
                  The bot can't read the server any more. Was it removed?
                </Trans>
              </Match>
              <Match when={error()?.code === "server_creation_limit"}>
                <CreationLimit at={creationResetsAt(props.move)} />
              </Match>
              <Match when={error()?.code === "server_limit"}>
                <Trans>You can't make another server right now.</Trans>
              </Match>
              <Match when={error()?.code === "expired"}>
                <Trans>The move waited too long and ran out.</Trans>
              </Match>
            </Switch>
          }
        />
      </SettingsSection>
      <Show when={error()?.resumable}>
        <Fine>
          <Trans>
            Nothing done so far is lost: it goes on from where it stopped.
          </Trans>
        </Fine>
      </Show>
      <Actions>
        <Show
          when={error()?.resumable}
          fallback={
            <Button size="md" onPress={props.onStartAgain}>
              <Trans>Start again</Trans>
            </Button>
          }
        >
          <Button
            variant="text"
            size="md"
            isDisabled={props.busy}
            onPress={props.onCancel}
          >
            <Trans>Cancel the move</Trans>
          </Button>
          <Button size="md" isDisabled={props.busy} onPress={props.onResume}>
            <Trans>Try again</Trans>
          </Button>
        </Show>
      </Actions>
    </>
  );
}

/** A value to copy, with its button */
function CopyField(props: { label: string; value: string }) {
  const [copied, setCopied] = createSignal(false);
  return (
    <div>
      <FieldLabel>{props.label}</FieldLabel>
      <CopyRow>
        <input
          readOnly
          dir="ltr"
          aria-label={props.label}
          value={props.value}
          onFocus={(event) => event.currentTarget.select()}
        />
        <Button
          variant="tonal"
          size="md"
          onPress={async () => {
            try {
              await navigator.clipboard.writeText(props.value);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            } catch {
              /* the field stays selectable */
            }
          }}
        >
          <Show when={copied()} fallback={<Trans>Copy</Trans>}>
            <Trans>Copied</Trans>
          </Show>
        </Button>
      </CopyRow>
    </div>
  );
}

/** One line of a list: a small coloured dot, then the words */
function Line(props: {
  tone: "success" | "warning" | "muted";
  text: JSX.Element;
}) {
  return (
    <SettingsRow
      icon={<StateDot data-tone={props.tone} />}
      title={<LineText>{props.text}</LineText>}
    />
  );
}

const Base = styled("main", {
  base: {
    width: "100%",
    minHeight: 0,
    overflowY: "auto",
    display: "flex",
    justifyContent: "center",
    padding: "32px 16px",
    color: "var(--z-fg-primary)",
  },
});
const Page = styled("section", {
  base: {
    width: "min(100%, 640px)",
    height: "fit-content",
    display: "flex",
    flexDirection: "column",
    gap: "16px",
  },
});
const Head = styled("header", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    "& h1": {
      margin: 0,
      fontSize: "22px",
      lineHeight: "30px",
      fontWeight: 700,
    },
  },
});
/** The steps, as words with a dot: the current one in the accent */
const Steps = styled("ol", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "6px 16px",
    margin: 0,
    padding: 0,
    listStyle: "none",
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-fg-muted)",
    "& li": {
      display: "inline-flex",
      alignItems: "center",
      gap: "6px",
      "&::before": {
        content: "''",
        width: "6px",
        height: "6px",
        borderRadius: "50%",
        background: "currentColor",
      },
    },
    "& li[data-state=done]": { color: "var(--z-fg-secondary)" },
    "& li[data-state=now]": { color: "var(--z-accent)", fontWeight: 600 },
  },
});
const Stack = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "16px", minWidth: 0 },
});
const Lead = styled("p", {
  base: {
    margin: 0,
    fontSize: "15px",
    lineHeight: "22px",
    color: "var(--z-fg-secondary)",
  },
});
const Fine = styled("p", {
  base: {
    margin: 0,
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-fg-muted)",
  },
});
const Note = styled("p", {
  base: {
    margin: 0,
    padding: "12px",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
  },
});
const Failure = styled("div", {
  base: {
    padding: "12px",
    borderRadius: "var(--z-box-radius)",
    border: "var(--z-box-border)",
    background: "var(--z-box-bg)",
    color: "var(--z-status-error)",
    fontSize: "13px",
    lineHeight: "20px",
  },
});
const Loading = styled("div", {
  base: { height: "120px", display: "grid", placeItems: "center" },
});
const Actions = styled("div", {
  base: {
    display: "flex",
    justifyContent: "flex-end",
    flexWrap: "wrap",
    gap: "8px",
    "& button": { minHeight: "44px" },
  },
});
const Guilds = styled("div", {
  base: { display: "flex", flexDirection: "column", gap: "8px" },
});
/** A Discord server to pick: the app's one box, like the create-server rows */
const GuildButton = styled("button", {
  base: {
    width: "100%",
    display: "flex",
    alignItems: "center",
    gap: "12px",
    minHeight: "60px",
    padding: "10px 12px",
    border: "var(--z-box-border)",
    borderRadius: "var(--z-box-radius)",
    background: "var(--z-box-bg)",
    color: "var(--z-fg-primary)",
    fontFamily: "inherit",
    fontSize: "15px",
    fontWeight: 600,
    textAlign: "start",
    cursor: "pointer",
    "--z-icon-color": "var(--z-icon-muted)",
    transition: "background-color 0.12s ease, border-color 0.12s ease",
    "& > .z-icon": { flexShrink: 0 },
    _hover: {
      background: "var(--z-card-bg-hover)",
      borderColor: "color-mix(in srgb, var(--z-accent) 45%, transparent)",
      "--z-icon-color": "var(--z-fg-secondary)",
    },
    _disabled: { cursor: "default", opacity: 0.6 },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    _motionReduce: { transition: "none" },
  },
});
const GuildName = styled("span", {
  base: {
    flex: 1,
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});
const Picture = styled("img", {
  base: {
    width: "40px",
    height: "40px",
    // the shape of the app's server icons
    borderRadius: "34%",
    objectFit: "cover",
    flexShrink: 0,
  },
});
/** A server without a picture: its first letter on the accent, like a server icon */
const Initial = styled("span", {
  base: {
    width: "40px",
    height: "40px",
    // the shape of the app's server icons
    borderRadius: "34%",
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    background: "var(--z-accent)",
    color: "var(--z-on-accent)",
    fontSize: "16px",
    fontWeight: 700,
  },
});
const GuildHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    "& div": { display: "flex", flexDirection: "column", minWidth: 0 },
    "& strong": { fontSize: "16px", lineHeight: "22px" },
    "& small": {
      fontSize: "13px",
      lineHeight: "18px",
      color: "var(--z-fg-muted)",
    },
  },
});
const ProgressBlock = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    padding: "14px 16px",
    "& small": {
      fontSize: "13px",
      lineHeight: "18px",
      color: "var(--z-fg-secondary)",
    },
  },
});
const ProgressHead = styled("div", {
  base: {
    display: "flex",
    justifyContent: "space-between",
    gap: "12px",
    fontSize: "15px",
  },
});
const Meter = styled("div", {
  base: {
    height: "6px",
    borderRadius: "999px",
    background: "color-mix(in srgb, var(--z-fg-primary) 8%, transparent)",
    overflow: "hidden",
    "& > span": {
      display: "block",
      height: "100%",
      borderRadius: "inherit",
      background: "var(--z-accent)",
      transition: "width 0.4s ease",
      _motionReduce: { transition: "none" },
    },
  },
});
const Number = styled("span", {
  base: { fontVariantNumeric: "tabular-nums" },
});
const Count = styled("span", {
  base: {
    fontSize: "14px",
    lineHeight: "20px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    fontVariantNumeric: "tabular-nums",
    whiteSpace: "nowrap",
  },
});
/** The items of a group, set in under it */
const Items = styled("div", {
  base: {
    paddingInlineStart: "24px",
    "& [data-row-title]": { fontWeight: 400 },
  },
});
/** A role's colour, in the row's icon slot */
const Dot = styled("span", {
  base: {
    display: "block",
    width: "12px",
    height: "12px",
    borderRadius: "50%",
  },
});
/** Status of a line or a phase: a small dot, never a check mark */
const StateDot = styled("span", {
  base: {
    display: "block",
    width: "8px",
    height: "8px",
    marginInline: "6px",
    borderRadius: "50%",
    background: "var(--z-fg-muted)",
    "&[data-tone=success], &[data-state=done]": {
      background: "var(--z-status-success)",
    },
    "&[data-tone=warning]": { background: "var(--z-status-warning)" },
    "&[data-state=now]": { background: "var(--z-accent)" },
  },
});
const LineText = styled("span", { base: { fontWeight: 400 } });
/** A name from Discord keeps its own direction */
const Bidi = styled("bdi", { base: {} });
const RulesText = styled("span", {
  base: { "& a": { color: "var(--z-link)", textDecoration: "underline" } },
});
const FieldLabel = styled("div", {
  base: {
    marginBlockEnd: "6px",
    fontSize: "13px",
    lineHeight: "20px",
    fontWeight: 600,
    color: "var(--z-fg-secondary)",
  },
});
const CopyRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "stretch",
    gap: "8px",
    minWidth: 0,
    "& input": {
      flex: 1,
      minWidth: 0,
      height: "44px",
      paddingInline: "12px",
      borderRadius: "var(--z-radius, 10px)",
      border:
        "1px solid color-mix(in srgb, var(--z-fg-primary) 10%, transparent)",
      background: "var(--z-field-bg)",
      boxShadow: "var(--z-field-shadow)",
      color: "var(--z-fg-primary)",
      fontFamily: "var(--fonts-monospace, monospace)",
      fontSize: "14px",
      textAlign: "left",
      textOverflow: "ellipsis",
      _focusVisible: {
        outline: "none",
        borderColor: "var(--z-accent)",
        boxShadow: "var(--z-field-focus-shadow)",
      },
    },
    "& button": { flexShrink: 0, minHeight: "44px" },
  },
});
