import { useClient } from "@revolt/client";
import { joinRefusal } from "@revolt/ui/components/features/voice/rooms/roomAccess";
import {
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createSignal,
  on,
  onCleanup,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useDevice } from "@revolt/common";
import { useUsers } from "@revolt/markdown/users";
import { useModals } from "@revolt/modal";
import { useNavigate } from "@revolt/routing";
import { useVoice } from "@revolt/rtc";
import { voiceOccupancy } from "@revolt/rtc/moderation";
import { useState } from "@revolt/state";
import { LAYOUT_SECTIONS } from "@revolt/state/stores/Layout";
import { Avatar, Header } from "@revolt/ui";
import { VoiceChannelCallCardMount } from "@revolt/ui/components/features/voice/callCard/VoiceCallCard";
import { lazyRetry } from "@revolt/ui/components/utils/lazyRetry";
import { Icon } from "@revolt/ui/icons/Icon";

import { AvatarDecoration } from "@revolt/ui/components/features/profiles/AvatarDecoration";
import { nameRoom } from "@revolt/ui/components/features/profiles/nameRoom";
import { VoiceName } from "@revolt/ui/components/features/voice/VoiceName";
import { ChannelHeader } from "../ChannelHeader";
import { ChannelPageProps } from "../ChannelPage";
import { pullCallDown } from "./callPull";
import "./phoneCall.css";
import { VoiceRoomChat } from "./VoiceRoomChat";

// a tournament's commentary room: on air, time left, the close (proposal
// 0007); loaded with the first server voice room, not with the app
const CommentaryStrip = lazyRetry(
  () =>
    import("../../tournaments/CommentaryRoom").then((m) => ({
      default: m.CommentaryStrip,
    })),
  () => null,
);

/**
 * Server voice channel: the call, and the room's chat beside it (proposal
 * 0004, owner 2026-12-06: "with every voice room, a chat room beside it";
 * before that the page was the call alone, owner 2026-11-09). The chat is
 * the room's own messages or the text channel the server linked to the room,
 * the same one Zrzur Voice shows. Wide layouts keep it open beside the call
 * (remembered); narrow ones open it in place of the call, which goes on in
 * the floating card. Viewing a channel never changes the active call.
 * Joining requires an explicit action; leaving the call from here returns to
 * the server.
 */
export function VoiceChannel(props: ChannelPageProps) {
  const voice = useVoice();
  const navigate = useNavigate();

  const inThisCall = () => voice.channel()?.id === props.channel.id;
  // left the call while looking at it: nothing to show here any more
  createEffect(
    on(
      () => [props.channel.id, inThisCall()] as const,
      ([id, now], previous) => {
        if (previous?.[0] === id && previous[1] && !now && !voice.error())
          navigate(`/server/${props.channel.serverId}`);
      },
    ),
  );

  const device = useDevice();
  const state = useState();

  // the room's chat: beside the call on desktop (open unless closed, and
  // remembered), in place of it on narrower layouts (opened on demand)
  const wide = () => device.layout() === "desktop";
  const [chatOnNarrow, setChatOnNarrow] = createSignal(false);
  createEffect(
    on(
      () => props.channel.id,
      () => setChatOnNarrow(false),
    ),
  );
  const chatOpen = () =>
    wide()
      ? state.layout.getSectionState(LAYOUT_SECTIONS.VOICE_ROOM_CHAT, true)
      : chatOnNarrow();
  const setChatOpen = (open: boolean) =>
    wide()
      ? state.layout.setSectionState(
          LAYOUT_SECTIONS.VOICE_ROOM_CHAT,
          open,
          true,
        )
      : setChatOnNarrow(open);
  const chatFull = () => !wide() && chatOpen();
  const roomChat = { open: chatOpen, toggle: () => setChatOpen(!chatOpen()) };

  const phoneCall = () =>
    device.layout() === "phone" && inThisCall() && !chatFull();
  // the call card is drawn over the stage from outside it: the phone look of
  // its tiles and controls hangs on <html> (phoneCall.css)
  createEffect(() => {
    if (!phoneCall()) return;
    document.documentElement.setAttribute("data-phone-call", "");
    onCleanup(() =>
      document.documentElement.removeAttribute("data-phone-call"),
    );
    // drag the call down to put it aside: the call goes on, the lists come
    // back (the same as the arrow in the top row)
    onCleanup(
      pullCallDown(() => {
        state.appDrawer()?.setShown(false);
      }),
    );
  });

  // desktop: the chat is a card of its own beside the call, from the top
  const chatBeside = () => wide() && chatOpen();

  return (
    <Split
      beside={chatBeside()}
      data-split-beside={chatBeside() ? "" : undefined}
    >
      <Column beside={chatBeside()}>
        <Show
          when={phoneCall()}
          fallback={
            <Header
              placement="primary"
              compact={device.layout() === "tablet"}
              data-voice-header=""
              // on the element itself: the rule on Column below did not win
              // in the production build, and the line came back (owner,
              // 2026-12-06: "remove the line above the call")
              style={{
                "border-bottom": "none",
                "background-color": "transparent",
              }}
            >
              <ChannelHeader channel={props.channel} roomChat={roomChat} />
            </Header>
          }
        >
          <CallTop {...props} onChat={() => setChatOpen(true)} />
        </Show>
        <Show when={props.channel.serverId}>
          <CommentaryStrip channel={props.channel} />
        </Show>
        <Row>
          <Show when={!chatFull()}>
            <Stage data-voice-stage={props.channel.id}>
              <Show when={inThisCall()} fallback={<Unavailable {...props} />}>
                <VoiceChannelCallCardMount channel={props.channel} stage />
              </Show>
            </Stage>
          </Show>
          <Show when={chatFull()}>
            <VoiceRoomChat
              channel={props.channel}
              full
              onClose={() => setChatOpen(false)}
            />
          </Show>
        </Row>
      </Column>
      <Show when={chatBeside()}>
        <VoiceRoomChat
          channel={props.channel}
          full={false}
          onClose={() => setChatOpen(false)}
        />
      </Show>
    </Split>
  );
}

/** The room and, on desktop, its chat beside it */
const Split = styled("div", {
  base: {
    display: "flex",
    flexDirection: "row",
    flexGrow: 1,
    minWidth: 0,
    minHeight: 0,
  },
  variants: {
    // two cards, the gap between them in the app's darkest colour
    beside: {
      true: { gap: "8px", background: "var(--z-bg-rail, var(--z-bg-app))" },
    },
  },
});

/**
 * The call's own colour: our dark chat surface sunk most of the way to the
 * rail (the app's darkest), a shade above it so the gap around the cards
 * still shows
 */
const CALL_BG =
  "color-mix(in srgb, var(--z-bg-shell, var(--z-bg-chat)) 30%, var(--z-bg-rail, var(--z-bg-app)))";

/** The room: its header over the call, one surface (no header box) */
const Column = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    flexGrow: 1,
    minWidth: 0,
    minHeight: 0,
    background: CALL_BG,
    // the header sits on the call itself: no band of its own, no line
    "& > [data-voice-header]": {
      backgroundColor: "transparent !important",
      borderBottom: "none !important",
      boxShadow: "none",
    },
  },
  variants: {
    beside: {
      true: {
        // rounded only where it meets the chat, its own surface
        borderStartEndRadius: "var(--z-radius-lg, 12px)",
        borderEndEndRadius: "var(--z-radius-lg, 12px)",
        overflow: "hidden",
      },
    },
  },
});

/**
 * Phones, in the call: back to the channel list, the room's name, then the
 * speaker (hear or not), an invite and the room's chat.
 *
 * [v] [speaker Lounge]            [speaker] [invite] [chat]
 */
function CallTop(props: ChannelPageProps & { onChat: () => void }) {
  const { t } = useLingui();
  const voice = useVoice();
  const state = useState();
  const { openModal } = useModals();

  return (
    <Top data-call-top>
      <TopButton
        type="button"
        aria-label={t`Back`}
        onClick={() => state.appDrawer()?.setShown(false)}
      >
        <Icon name="caret-down" size={22} />
      </TopButton>
      <RoomPill>
        <Icon name="speaker-high" size={18} />
        <span dir="auto">{props.channel.name}</span>
      </RoomPill>
      <span style={{ flex: 1 }} />
      <TopButton
        type="button"
        data-off={voice.deafen() ? "" : undefined}
        aria-pressed={voice.deafen()}
        aria-label={voice.deafen() ? t`Undeafen` : t`Deafen`}
        aria-disabled={!voice.listenPermission}
        onClick={() => voice.listenPermission && voice.toggleDeafen()}
      >
        <Icon
          name={voice.deafen() ? "speaker-slash" : "speaker-high"}
          size={22}
        />
      </TopButton>
      <Show when={props.channel.havePermission("InviteOthers")}>
        <TopButton
          type="button"
          aria-label={t`Create invite`}
          onClick={() =>
            openModal({ type: "create_invite", channel: props.channel })
          }
        >
          <Icon name="user-plus" size={22} />
        </TopButton>
      </Show>
      <TopButton
        type="button"
        aria-label={t`Room chat`}
        data-room-chat-open
        onClick={() => props.onChat()}
      >
        <Icon name="chat-circle" size={22} />
      </TopButton>
    </Top>
  );
}

const Top = styled("div", {
  base: {
    flex: "none",
    display: "flex",
    alignItems: "center",
    gap: "10px",
    padding: "calc(8px + var(--z-phone-top-gap, 0px)) 14px 8px",
    background: "var(--z-bg-app)",
  },
});

const TopButton = styled("button", {
  base: {
    flex: "none",
    width: "44px",
    height: "44px",
    display: "grid",
    placeItems: "center",
    border: "none",
    borderRadius: "14px",
    cursor: "pointer",
    color: "var(--z-fg-primary)",
    background: "var(--z-bg-raised)",
    "--z-icon-color": "currentColor",
    transition: "background-color .15s ease, color .15s ease, scale .1s ease",
    _motionReduce: { transition: "none" },
    "&:active:not([aria-disabled='true'])": { scale: "0.94" },
    // The row is one family: every button the same tile. Only "you hear
    // nothing" stands out, in the colour the call's own controls use for
    // "off" (a white tile for "sound is on" read as a different kind of
    // button; owner, 2026-11-17).
    "&[data-off]": {
      color: "var(--z-danger)",
      background: "var(--z-danger-muted)",
    },
    "&[aria-disabled='true']": { opacity: 0.4 },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});

const RoomPill = styled("div", {
  base: {
    minWidth: 0,
    height: "44px",
    display: "flex",
    alignItems: "center",
    gap: "6px",
    paddingInline: "12px",
    borderRadius: "14px",
    fontSize: "16px",
    fontWeight: 600,
    color: "var(--z-fg-primary)",
    background: "var(--z-bg-raised)",
    "--z-icon-color": "var(--z-fg-muted)",
    "& > span": {
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
});

const Row = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexGrow: 1,
    minHeight: 0,
    minWidth: 0,
  },
});

/**
 * Preview and explicit join action when this channel is not the active call:
 * the room, who is in it, and Join on the bottom edge where a thumb reaches.
 *
 *        (speaker)
 *        room name
 *    3 people are here
 *  [avatar name] [avatar name] ...
 * [ ........ Join call ........ ]
 */
function Unavailable(props: ChannelPageProps) {
  const { t } = useLingui();
  const ids = () => [...props.channel.voiceParticipants.keys()];
  const users = useUsers(ids);
  const count = () => ids().length;

  return (
    <Lobby>
      <Room>
        <RoomIcon>
          <Icon name="speaker-high" size={34} />
        </RoomIcon>
        <RoomName dir="auto">{props.channel.name}</RoomName>
        <RoomHint>
          {count() === 0
            ? t`No one is here yet. Start the call and others can join.`
            : count() === 1
              ? t`1 person is here`
              : t`${count()} people are here`}
        </RoomHint>
        <Show when={count()}>
          <People>
            <For each={users()}>
              {(user) => (
                <Person>
                  <AvatarDecoration
                    decoration={user?.user?.style?.decoration}
                    file={user?.user?.style?.decoration_file}
                    size={48}
                  >
                    <Avatar
                      size={48}
                      src={user?.avatar}
                      fallback={user?.username}
                    />
                  </AvatarDecoration>
                  <span class={nameRoom} data-name-room="" dir="auto">
                    <VoiceName
                      name={user?.username}
                      user={user?.user}
                      member={user?.member}
                    />
                  </span>
                </Person>
              )}
            </For>
          </People>
        </Show>
      </Room>
      <Dock>
        <Unavailable.Action {...props} />
      </Dock>
    </Lobby>
  );
}

/** Join, or why joining is not possible */
Unavailable.Action = function Action(props: ChannelPageProps) {
  const { t } = useLingui();
  const client = useClient();
  const refusal = () => joinRefusal(props.channel, client().user?.id);
  const voice = useVoice();
  const state = useState();
  // the saved choice: before joining there is no call to ask (VoiceRoom.tsx)
  const micOn = () => state.voice.micOn && !state.voice.deafen;

  return (
    <Notice>
      <Switch>
        <Match when={refusal() === "permission"}>
          <Trans>You don't have permission to join.</Trans>
        </Match>
        <Match when={refusal() === "locked"}>
          <Trans>This room is locked. Its owner can let you in.</Trans>
        </Match>
        <Match when={voiceOccupancy(props.channel).full}>
          <Trans>This voice channel is full.</Trans>
        </Match>
        <Match when={voice.error()}>
          <span role="alert">{voice.error()}</span>
          <Retry type="button" onClick={() => voice.connect(props.channel)}>
            <Trans>Try again</Trans>
          </Retry>
        </Match>
        <Match when={true}>
          <JoinRow>
            {/* mute before joining: the choice is kept for the call */}
            <MicToggle
              type="button"
              aria-pressed={!micOn()}
              aria-label={micOn() ? t`Join muted` : t`Join with microphone on`}
              title={micOn() ? t`Join muted` : t`Join with microphone on`}
              onClick={() => void voice.toggleMute()}
            >
              <Icon name={micOn() ? "call-mic" : "call-mic-off"} size={20} />
            </MicToggle>
            <Retry
              type="button"
              data-join
              onClick={() => voice.connect(props.channel)}
            >
              <Icon name="phone" size={20} />
              <Trans>Join call</Trans>
            </Retry>
          </JoinRow>
        </Match>
      </Switch>
    </Notice>
  );
};

const Lobby = styled("div", {
  base: {
    flexGrow: 1,
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
  },
});

const Room = styled("div", {
  base: {
    flexGrow: 1,
    minHeight: 0,
    overflowY: "auto",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "10px",
    padding: "32px 16px 16px",
    textAlign: "center",
  },
});

const RoomIcon = styled("div", {
  base: {
    width: "88px",
    height: "88px",
    display: "grid",
    placeItems: "center",
    color: "var(--z-accent)",
    "--z-icon-color": "currentColor",
    marginBottom: "6px",
  },
});

const RoomName = styled("h2", {
  base: {
    margin: 0,
    fontSize: "22px",
    fontWeight: 700,
    color: "var(--z-fg-primary)",
    overflowWrap: "anywhere",
  },
});

const RoomHint = styled("p", {
  base: {
    margin: 0,
    maxWidth: "320px",
    fontSize: "14px",
    lineHeight: "20px",
    color: "var(--z-fg-muted)",
  },
});

const People = styled("div", {
  base: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: "16px",
    marginTop: "18px",
    maxWidth: "420px",
  },
});

const Person = styled("div", {
  base: {
    width: "72px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "6px",
    fontSize: "12px",
    fontWeight: 600,
    color: "var(--z-fg-secondary)",
    "& > span": {
      // the room of a name (nameRoom) comes on top
      maxWidth: "calc(100% + 16px)",
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
});

/** bottom edge: the one action of this screen */
const Dock = styled("div", {
  base: {
    flexShrink: 0,
    // #root already stops above the home bar (styles.css)
    padding: "12px 16px 16px",
    "& > div": { padding: 0, flexGrow: 0 },
  },
});

const Stage = styled("div", {
  base: {
    position: "relative",
    flexGrow: 1,
    minHeight: 0,
    minWidth: 0,
    display: "flex",
    background: CALL_BG,
  },
});

const Notice = styled("div", {
  base: {
    flexGrow: 1,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "12px",
    padding: "32px 16px",
    textAlign: "center",
    fontSize: "15px",
    color: "var(--z-fg-muted)",
  },
});

const JoinRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    width: "100%",
  },
});

/** Microphone on or off before joining; muted shows the danger colour */
const MicToggle = styled("button", {
  base: {
    display: "grid",
    placeItems: "center",
    flexShrink: 0,
    width: "52px",
    height: "52px",
    border: "none",
    borderRadius: "16px",
    cursor: "pointer",
    color: "var(--z-fg-primary)",
    background: "var(--z-bg-input)",
    "--z-icon-color": "currentColor",
    _hover: { background: "var(--z-nav-hover)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
    "&[aria-pressed=true]": {
      color: "var(--z-danger)",
    },
    _phone: { width: "52px", height: "52px" },
  },
});

const Retry = styled("button", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "8px",
    "--z-icon-color": "currentColor",
    "&[data-join]": {
      height: "52px",
      width: "min(100%, 360px)",
      fontSize: "16px",
      borderRadius: "16px",
    },
    height: "36px",
    paddingInline: "18px",
    border: "none",
    borderRadius: "var(--borderRadius-full)",
    fontFamily: "inherit",
    fontSize: "14px",
    fontWeight: 600,
    cursor: "pointer",
    color: "var(--z-on-accent)",
    background: "var(--z-accent-fill, var(--z-accent))",

    _hover: { background: "var(--z-btn-primary-hover)" },
    "&:active": { boxShadow: "var(--z-btn-pressed)" },
    _focusVisible: {
      outline: "2px solid var(--z-focus)",
      outlineOffset: "2px",
    },
  },
});
