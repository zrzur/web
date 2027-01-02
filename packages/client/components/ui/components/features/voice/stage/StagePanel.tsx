import { For, Show, createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import type { Channel } from "@zrzur/sdk/solid";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useError } from "@revolt/i18n";
import { useUsers } from "@revolt/markdown/users";
import { Avatar, Button } from "@revolt/ui/components/design";
import { AvatarDecoration } from "@revolt/ui/components/features/profiles/AvatarDecoration";
import { nameRoom } from "@revolt/ui/components/features/profiles/nameRoom";
import { VoiceName } from "@revolt/ui/components/features/voice/VoiceName";
import { Icon } from "@revolt/ui/icons/Icon";

import {
  type StageState,
  editStage,
  endStage,
  inviteToSpeak,
  lowerHand,
  moveToAudience,
  raiseHand,
  stageOf,
} from "@revolt/rtc/voiceExtrasStore";

import { mayActOn, stageRoles } from "./stageRoles";

/**
 * Stage controls above the call: topic, who speaks, raised hands, and the
 * buttons for what you may do. Lazy: only a stage call loads it.
 */
export default function StagePanel(props: { channel: Channel }) {
  const { t } = useLingui();
  const client = useClient();
  const describeError = useError();

  const me = () => client().user?.id ?? "";
  const stage = () => stageOf(props.channel.id);
  /** An answer carries the whole state: show it at once */
  const keep = (state: StageState) => stage().set(state);
  const moderator = () => props.channel.havePermission("MuteMembers");
  /** Closing takes everyone out of the call: the server wants both */
  const mayClose = () =>
    moderator() && props.channel.havePermission("MoveMembers");
  /** Only people the server lets you act on get the buttons */
  const mayAct = (id: string) => {
    const server = props.channel.server;
    return mayActOn(server?.ownerId, me(), id, (userId) =>
      server
        ? client().serverMembers?.getByKey({ server: server.id, user: userId })
            ?.ranking
        : undefined,
    );
  };
  const roles = createMemo(() =>
    stageRoles(
      stage().state(),
      [...props.channel.voiceParticipants.keys()],
      me(),
    ),
  );
  const speakers = useUsers(() => roles().speakers);
  const hands = useUsers(() => roles().hands);
  /** The first listeners, shown as faces; the rest as +n */
  const AUDIENCE_FACES = 5;
  const audience = useUsers(() => roles().audience.slice(0, AUDIENCE_FACES));

  const [error, setError] = createSignal<string>();
  const [busy, setBusy] = createSignal(false);
  const [editing, setEditing] = createSignal(false);
  const [topic, setTopic] = createSignal("");
  const [confirmEnd, setConfirmEnd] = createSignal(false);

  /** Run one stage action; its error shows in the panel in plain words */
  async function act(action: () => Promise<unknown>) {
    if (busy()) return;
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }

  function startEdit() {
    setTopic(stage().state().topic ?? "");
    setEditing(true);
  }

  /** Enter or leaving the field saves; an unchanged topic just closes */
  function saveTopic() {
    if (!editing() || busy()) return;
    const next = topic().trim();
    if (next === (stage().state().topic ?? "")) return setEditing(false);
    void act(async () => {
      await editStage(client(), props.channel, next).then(keep);
      setEditing(false);
    });
  }

  return (
    <Panel data-stage-panel aria-label={t`Stage`}>
      <Head>
        <Title>
          <Show
            when={editing()}
            fallback={
              <Show
                when={moderator()}
                fallback={
                  <Topic data-stage-topic>
                    {stage().state().topic ?? (
                      <Muted>
                        <Trans>No topic yet</Trans>
                      </Muted>
                    )}
                  </Topic>
                }
              >
                {/* those who may change it click the topic itself, as on
                    the profile: no pencil */}
                <Topic data-stage-topic>
                  <TopicButton
                    type="button"
                    data-stage-topic-edit
                    title={t`Change the topic`}
                    onClick={startEdit}
                  >
                    {stage().state().topic ?? (
                      <Muted>
                        <Trans>Add a topic</Trans>
                      </Muted>
                    )}
                  </TopicButton>
                </Topic>
              </Show>
            }
          >
            <TopicInput
              ref={(element) => queueMicrotask(() => element.select())}
              aria-label={t`Topic`}
              data-stage-topic-input
              value={topic()}
              maxlength={120}
              placeholder={t`Add a topic`}
              disabled={busy()}
              onInput={(event) => setTopic(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  saveTopic();
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  event.stopPropagation();
                  setEditing(false);
                }
              }}
              onBlur={() => saveTopic()}
            />
          </Show>
          <Kicker>
            <Show when={roles().speakers.length}>
              <OnAir>
                <Trans>On air</Trans>
              </OnAir>
            </Show>
            <Show when={!roles().speakers.length}>
              <Trans>Stage</Trans>
            </Show>
            <Count data-stage-speaker-count>
              <Trans>Speakers: {roles().speakers.length}</Trans>
            </Count>
            <Count data-stage-audience-count>
              <Trans>Listening: {roles().audience.length}</Trans>
            </Count>
          </Kicker>
        </Title>
      </Head>

      <Show when={roles().speakers.length}>
        <Speakers aria-label={t`Speakers`}>
          <For each={roles().speakers}>
            {(id, index) => (
              <Speaker data-stage-speaker={id}>
                <AvatarDecoration
                  decoration={speakers()[index()]?.user?.style?.decoration}
                  file={speakers()[index()]?.user?.style?.decoration_file}
                  size={24}
                >
                  <Avatar
                    size={24}
                    src={speakers()[index()]?.avatar}
                    fallback={speakers()[index()]?.username}
                  />
                </AvatarDecoration>
                <Name class={nameRoom}>
                  <VoiceName
                    name={speakers()[index()]?.username}
                    user={speakers()[index()]?.user}
                    member={speakers()[index()]?.member}
                  />
                </Name>
                <Show when={moderator() && id !== me() && mayAct(id)}>
                  <Button
                    size="xs"
                    variant="text"
                    isDisabled={busy()}
                    onPress={() =>
                      act(() =>
                        moveToAudience(client(), props.channel, id).then(keep),
                      )
                    }
                  >
                    <Trans>Back to listeners</Trans>
                  </Button>
                </Show>
              </Speaker>
            )}
          </For>
        </Speakers>
      </Show>

      <Show when={moderator() && roles().hands.length}>
        <Hands aria-label={t`Asking to speak`} data-stage-hands>
          <For each={roles().hands}>
            {(id, index) => (
              <Hand data-stage-hand={id}>
                <Icon name="hand-waving" size={18} />
                <AvatarDecoration
                  decoration={hands()[index()]?.user?.style?.decoration}
                  file={hands()[index()]?.user?.style?.decoration_file}
                  size={24}
                >
                  <Avatar
                    size={24}
                    src={hands()[index()]?.avatar}
                    fallback={hands()[index()]?.username}
                  />
                </AvatarDecoration>
                <Name class={nameRoom}>
                  <VoiceName
                    name={hands()[index()]?.username}
                    user={hands()[index()]?.user}
                    member={hands()[index()]?.member}
                  />
                </Name>
                <Show when={mayAct(id)}>
                  <Button
                    size="xs"
                    isDisabled={busy()}
                    onPress={() =>
                      act(() =>
                        inviteToSpeak(client(), props.channel, id).then(keep),
                      )
                    }
                  >
                    <Trans>Give the floor</Trans>
                  </Button>
                  <Button
                    size="xs"
                    variant="text"
                    isDisabled={busy()}
                    onPress={() =>
                      act(() =>
                        lowerHand(client(), props.channel, id).then(keep),
                      )
                    }
                  >
                    <Trans>Put hand down</Trans>
                  </Button>
                </Show>
              </Hand>
            )}
          </For>
        </Hands>
      </Show>

      <Foot>
        <Show when={roles().audience.length}>
          <Faces aria-hidden="true">
            <For each={audience()}>
              {(user) => (
                <Face>
                  <Avatar
                    size={24}
                    src={user?.avatar}
                    fallback={user?.username}
                  />
                </Face>
              )}
            </For>
            <Show when={roles().audience.length > AUDIENCE_FACES}>
              <More>+{roles().audience.length - AUDIENCE_FACES}</More>
            </Show>
          </Faces>
        </Show>
        <Show
          when={confirmEnd()}
          fallback={
            <Actions>
              {/* away from the main button: it ends the stage for all */}
              <Show when={mayClose()}>
                <Button
                  size="sm"
                  variant="text"
                  data-stage-action="end"
                  onPress={() => setConfirmEnd(true)}
                >
                  <Trans>Close the stage</Trans>
                </Button>
                <Spacer />
              </Show>
              <Show when={roles().mine === "hand"}>
                <Button
                  size="sm"
                  variant="tonal"
                  data-stage-action="lower-hand"
                  isDisabled={busy()}
                  onPress={() =>
                    act(() => lowerHand(client(), props.channel).then(keep))
                  }
                >
                  <Trans>Put hand down</Trans>
                </Button>
              </Show>
              <Show when={roles().mine === "speaker"}>
                <Button
                  size="sm"
                  variant="tonal"
                  data-stage-action="stop-speaking"
                  isDisabled={busy()}
                  onPress={() =>
                    act(() =>
                      moveToAudience(client(), props.channel).then(keep),
                    )
                  }
                >
                  <Trans>Back to listeners</Trans>
                </Button>
              </Show>
              {/* a moderator takes the floor with Speak: no hand to raise */}
              <Show when={roles().mine === "audience" && !moderator()}>
                <Button
                  size="sm"
                  data-stage-action="raise-hand"
                  isDisabled={busy()}
                  onPress={() =>
                    act(() => raiseHand(client(), props.channel).then(keep))
                  }
                >
                  <Icon name="hand-waving" size={18} />
                  <Trans>Ask to speak</Trans>
                </Button>
              </Show>
              <Show when={moderator() && roles().mine !== "speaker"}>
                <Button
                  size="sm"
                  data-stage-action="speak"
                  isDisabled={busy()}
                  onPress={() =>
                    act(() =>
                      inviteToSpeak(client(), props.channel, "@me").then(keep),
                    )
                  }
                >
                  <Icon name="microphone" size={18} />
                  <Trans>Speak</Trans>
                </Button>
              </Show>
            </Actions>
          }
        >
          <Confirm role="group" aria-label={t`Close the stage`}>
            <span>
              <Trans>Everyone leaves the stage.</Trans>
            </span>
            <Button
              size="sm"
              variant="text"
              onPress={() => setConfirmEnd(false)}
            >
              <Trans>Cancel</Trans>
            </Button>
            <Button
              size="sm"
              variant="_error"
              data-stage-action="end-confirm"
              isDisabled={busy()}
              onPress={() =>
                act(async () => {
                  await endStage(client(), props.channel).then(keep);
                  setConfirmEnd(false);
                })
              }
            >
              <Trans>Close the stage</Trans>
            </Button>
          </Confirm>
        </Show>
      </Foot>

      <Show when={error()}>
        <ErrorLine role="alert">{error()}</ErrorLine>
      </Show>
    </Panel>
  );
}

/**
 * The stage as a slim bar over the call, not a box (owner, 2026-12-08: the
 * box on top looked wrong): the topic and counts at the start, the actions
 * at the end on the same line, a hairline under it; speakers and raised
 * hands get their own line only when there are some
 */
const Panel = styled("section", {
  base: {
    // phones: every control is at least 44 px tall
    _phone: { "& button": { minHeight: "44px" } },
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "10px 16px",
    flexShrink: 0,
    padding: "4px 4px 14px",
    borderBottom: "1px solid var(--z-border-subtle)",
    color: "var(--z-fg-primary)",
    "--z-icon-color": "var(--z-icon-muted)",
    "& button": { gap: "6px" },
    // the buttons stay up beside the topic; the speakers, raised hands
    // and messages go under both (owner, 2026-12-11)
    "& > ul, & > p": { flexBasis: "100%", margin: 0, order: 1 },
  },
});

const Head = styled("div", {
  base: {
    flex: "1 1 200px",
    minWidth: 0,
    display: "flex",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "12px",
    minHeight: "40px",
  },
});

const Title = styled("div", {
  base: {
    flex: "1 1 0",
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
  },
});

const Kicker = styled("span", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "0 6px",
    fontSize: "12px",
    lineHeight: "16px",
    fontWeight: 600,
    color: "var(--z-fg-secondary)",
  },
});

const Topic = styled("h2", {
  base: {
    margin: 0,
    fontSize: "15px",
    lineHeight: "20px",
    fontWeight: 650,
    overflowWrap: "anywhere",
  },
});

const Muted = styled("span", {
  base: { color: "var(--z-fg-muted)", fontWeight: 500 },
});

const Speakers = styled("ul", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "8px",
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
});

const Speaker = styled("li", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    minWidth: 0,
    maxWidth: "100%",
    minHeight: "32px",
    paddingBlock: "4px",
    paddingInline: "4px 12px",
    borderRadius: "var(--z-radius-sm, 8px)",
    background: "color-mix(in srgb, var(--z-fg-primary) 6%, transparent)",
    "& button": { marginInlineEnd: "-6px" },
  },
});

const Hands = styled("ul", {
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
});

/** Someone asks to speak: the warning colour, quietly */
const Hand = styled("li", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    minHeight: "40px",
    paddingBlock: "4px",
    paddingInline: "10px 6px",
    borderRadius: "var(--z-radius, 10px)",
    background: "color-mix(in srgb, var(--z-status-warning) 10%, transparent)",
    border:
      "1px solid color-mix(in srgb, var(--z-status-warning) 24%, transparent)",
    "--z-icon-color": "var(--z-status-warning)",
  },
});

const Name = styled("span", {
  base: {
    flex: "1 1 auto",
    minWidth: 0,
    fontSize: "14px",
    fontWeight: 500,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

const Foot = styled("div", {
  base: {
    flex: "0 1 auto",
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "8px 16px",
    marginInlineStart: "auto",
  },
});

/** "· Speakers: 2": the counts read on from the word Stage */
const Count = styled("span", {
  base: {
    fontWeight: 500,
    fontVariantNumeric: "tabular-nums",
    "&::before": {
      content: '"·"',
      marginInlineEnd: "6px",
      color: "var(--z-fg-muted)",
    },
  },
});

/** The topic for those who may change it: reads as the title, shows a
 * soft field on hover and focus, and opens in place when clicked */
const TopicButton = styled("button", {
  base: {
    all: "unset",
    position: "relative",
    boxSizing: "border-box",
    display: "inline-block",
    maxWidth: "100%",
    marginInline: "-6px",
    paddingInline: "6px",
    borderRadius: "6px",
    cursor: "text",
    overflowWrap: "anywhere",
    transition: "background-color 120ms ease",
    _motionReduce: { transition: "none" },
    _hover: { background: "var(--z-field-bg)" },
    "&:focus-visible": {
      background: "var(--z-field-bg)",
      outline: "2px solid var(--z-focus, var(--z-accent))",
      outlineOffset: "1px",
    },
  },
});

/** The topic being written: the title's own size, in a field */
const TopicInput = styled("input", {
  base: {
    boxSizing: "border-box",
    width: "100%",
    maxWidth: "520px",
    height: "28px",
    marginInline: "-6px",
    paddingInline: "6px",
    border: "1px solid var(--z-accent)",
    borderRadius: "6px",
    background: "var(--z-field-bg)",
    boxShadow: "var(--z-field-focus-shadow)",
    color: "var(--z-fg-primary)",
    font: "inherit",
    fontSize: "15px",
    fontWeight: 650,
    outline: "none",
    _phone: { fontSize: "16px", height: "36px" },
  },
});

/** Someone speaks: a small red dot that breathes */
const OnAir = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "5px",
    color: "var(--z-danger)",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.04em",
    fontSize: "11px",
    "&::before": {
      content: '""',
      width: "7px",
      height: "7px",
      borderRadius: "50%",
      background: "currentColor",
      animation: "skeletonPulse 1.6s ease-in-out infinite",
      _motionReduce: { animation: "none" },
    },
  },
});

/** Who is listening, as faces side by side, each over the last */
const Faces = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    paddingInlineStart: "4px",
  },
});

const Face = styled("span", {
  base: {
    display: "inline-flex",
    marginInlineStart: "-6px",
    borderRadius: "999px",
    boxShadow: "0 0 0 2px var(--z-box-bg)",
  },
});

const More = styled("span", {
  base: {
    marginInlineStart: "6px",
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--z-fg-secondary)",
    fontVariantNumeric: "tabular-nums",
  },
});

const Spacer = styled("span", { base: { flex: "1 1 auto" } });

const Actions = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: "8px",
    flex: "0 1 auto",
    "&:empty": { display: "none" },
    _phone: {
      flexBasis: "100%",
      "& > button": { flex: "1 1 auto", minHeight: "44px" },
    },
  },
});

const Confirm = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: "8px",
    marginInlineStart: "auto",
    fontSize: "13px",
    color: "var(--z-fg-secondary)",
  },
});

const ErrorLine = styled("p", {
  base: {
    margin: 0,
    fontSize: "13px",
    lineHeight: "18px",
    color: "var(--z-danger)",
  },
});
