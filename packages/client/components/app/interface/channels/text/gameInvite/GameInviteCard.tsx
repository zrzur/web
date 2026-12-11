import {
  Match,
  Show,
  Switch,
  createSignal,
  onCleanup,
  onMount,
} from "solid-js";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import type { Message } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { desktopActivity } from "@revolt/client/ActivityWorker";
import { useNavigate } from "@revolt/routing";
import { Button } from "@revolt/ui";
import { ActivityArt } from "@revolt/ui/components/features/activity/ActivityArt";
import {
  type JoinOutcome,
  followJoin,
  inviteExpired,
  joinInvite,
  minutesLeft,
} from "@revolt/ui/components/features/gameInvites/gameInvites";

import { hideInvite, inviteHidden } from "./hiddenInvites";

/**
 * An invite to play in the message list (P7-08): the game, who invites,
 * the group and how long it is valid. Join asks the server where to go and
 * hands that to the desktop app (into the game, or starting it), else to
 * voice. "Not now" only hides the card for you. The person who sent it sees
 * how long others can still join.
 */
export function GameInviteCard(props: { message: Message }) {
  const { t } = useLingui();
  const client = useClient();
  const navigate = useNavigate();

  const [now, setNow] = createSignal(Date.now());
  onMount(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    onCleanup(() => clearInterval(timer));
  });

  const invite = () => props.message.gameInvite!;
  const own = () => props.message.authorId === client()?.user?.id;
  const expired = () => inviteExpired(invite(), now());
  const minutes = () => minutesLeft(invite(), now());
  const author = () =>
    props.message.member?.displayName ??
    props.message.author?.displayName ??
    props.message.author?.username ??
    t`Someone`;
  const voiceChannel = () =>
    invite().voice_channel
      ? client()?.channels.get(invite().voice_channel!)
      : undefined;

  const [busy, setBusy] = createSignal(false);
  const [outcome, setOutcome] = createSignal<JoinOutcome>();
  const [gone, setGone] = createSignal(false);
  const [failed, setFailed] = createSignal(false);

  async function join() {
    if (busy()) return;
    setBusy(true);
    setFailed(false);
    try {
      const where = await joinInvite(client()!, invite()._id);
      const result = await followJoin(where);
      setOutcome(result);
      if (result === "voice") goToVoice();
    } catch (error) {
      const type = (error as { type?: string })?.type;
      if (type === "NotFound") setGone(true);
      else setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  function goToVoice() {
    const channel = voiceChannel();
    if (channel) navigate(channel.path);
  }

  const desktop = () => !!desktopActivity()?.join;

  return (
    <Show when={!inviteHidden(invite()._id)}>
      <Card
        data-testid="game-invite"
        data-expired={expired() || gone() ? "" : undefined}
        role="group"
        aria-label={t`Invite to play ${invite().game.name}`}
      >
        <Head>
          <ActivityArt
            size="card"
            name={invite().game.name}
            src={invite().game.large_image ?? undefined}
          />
          <Lines>
            <Caption>
              <Show
                when={own()}
                fallback={<Trans>{author()} invites you to play</Trans>}
              >
                <Trans>You invited people to play</Trans>
              </Show>
            </Caption>
            {/* a long name is cut to one line: the whole of it on hover */}
            {/* the name takes its own direction, so a long Latin name in
                Arabic is cut at its end, not its start; it still sits at the
                line's start (see Title) */}
            <Title title={invite().game.name} dir="auto">
              {invite().game.name}
            </Title>
            <Show when={invite().party}>
              {(party) => (
                <Fact>{t`${party().size} of ${party().max} in the group`}</Fact>
              )}
            </Show>
            <Meta data-testid="game-invite-time">
              <Show
                when={!expired() && !gone()}
                fallback={<Trans>This invite has expired.</Trans>}
              >
                {plural(minutes(), {
                  one: "Valid for # more minute",
                  other: "Valid for # more minutes",
                })}
              </Show>
            </Meta>
          </Lines>
        </Head>

        <Show when={!own() && !expired() && !gone()}>
          <Row>
            <Button
              variant="filled"
              isDisabled={busy()}
              onPress={() => void join()}
              data-testid="game-invite-join"
            >
              <Trans>Join</Trans>
            </Button>
            <Button
              variant="tonal"
              onPress={() => hideInvite(invite()._id)}
              data-testid="game-invite-hide"
            >
              <Trans>Not now</Trans>
            </Button>
          </Row>
        </Show>

        <Show when={outcome() || failed()}>
          <Result role="status" data-testid="game-invite-result">
            <Switch>
              <Match when={failed()}>
                <Trans>That didn't work. Try again.</Trans>
              </Match>
              <Match when={outcome() === "sent"}>
                <Trans>Sent to {invite().game.name}.</Trans>
              </Match>
              <Match when={outcome() === "launched"}>
                <Trans>Opening {invite().game.name}…</Trans>
              </Match>
              <Match when={outcome() === "voice"}>
                <Trans>
                  Meet in voice, then join through the game's friends list.
                </Trans>
              </Match>
              <Match when={desktop()}>
                <Trans>
                  Start {invite().game.name} and join through its friends list.
                </Trans>
              </Match>
              <Match when={true}>
                <Trans>
                  Open Zrzur on your computer to join {invite().game.name}.
                </Trans>
              </Match>
            </Switch>
          </Result>
        </Show>
        <Show when={own() && !expired() && invite().joinable}>
          <Note>
            <Trans>Join puts people straight into your game.</Trans>
          </Note>
        </Show>
      </Card>
    </Show>
  );
}

const Card = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    marginBlockStart: "6px",
    padding: "12px",
    width: "100%",
    maxWidth: "420px",
    borderRadius: "12px",
    border: "1px solid var(--z-border-subtle, var(--z-slate-2))",
    background: "var(--z-bg-raised)",
    color: "var(--z-fg-primary)",
    "&[data-expired]": { opacity: 0.72 },
  },
});

const Head = styled("div", {
  base: { display: "flex", alignItems: "center", gap: "12px", minWidth: 0 },
});

const Lines = styled("div", {
  base: { display: "flex", flexDirection: "column", flex: 1, minWidth: 0 },
});

const Caption = styled("span", {
  base: {
    fontSize: "12px",
    lineHeight: "16px",
    fontWeight: 500,
    color: "var(--z-fg-secondary)",
  },
});

const Title = styled("strong", {
  base: {
    fontSize: "15px",
    lineHeight: "20px",
    fontWeight: 600,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    // dir="auto" sets the name's own direction; the line's start follows
    // the page's
    textAlign: "left",
    "[dir=rtl] &": { textAlign: "right" },
  },
});

const Fact = styled("span", {
  base: {
    fontSize: "13px",
    lineHeight: "20px",
    color: "var(--z-fg-secondary)",
    fontVariantNumeric: "tabular-nums",
  },
});

const Meta = styled("span", {
  base: {
    fontSize: "12px",
    lineHeight: "16px",
    color: "var(--z-fg-muted)",
    fontVariantNumeric: "tabular-nums",
  },
});

const Row = styled("div", {
  base: {
    display: "flex",
    gap: "8px",
    flexWrap: "wrap",
    _phone: { "& > *": { flex: 1, minHeight: "44px" } },
  },
});

const Result = styled("p", {
  base: {
    margin: 0,
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-fg-secondary)",
  },
});

const Note = styled("p", {
  base: {
    margin: 0,
    fontSize: "12px",
    lineHeight: "16px",
    color: "var(--z-fg-muted)",
  },
});
