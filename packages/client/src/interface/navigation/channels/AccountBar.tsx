import { AvatarDecoration } from "@revolt/ui/components/features/profiles/AvatarDecoration";
import { nameRoom } from "@revolt/ui/components/features/profiles/nameRoom";
import { nameStyle } from "@revolt/ui/components/features/profiles/userStyle";
import {
  type JSX,
  Show,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
} from "solid-js";
import { Portal } from "solid-js/web";
import { openMentions } from "../MentionsPanel";
import { UserMenu } from "../servers/UserMenu";
import { pendingPresence } from "../servers/presenceUpdate";
import { DeviceMenu } from "./DeviceMenu";
import { withShortcut } from "./deviceChoices";
import { shortcutText } from "./shortcutText";

import { useLingui } from "@lingui/solid/macro";
import { useNavigate } from "@solidjs/router";
import { cva, cx } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { conversationName } from "@revolt/app/interface/channels/conversationName";
import { useClient, useUser } from "@revolt/client";
import { useDevice } from "@revolt/common";
import { statusLine } from "@revolt/common/lib/statusWrite";
import { useInstance } from "@revolt/instance";
import { TextWithEmoji } from "@revolt/markdown";
import { useModals } from "@revolt/modal";
import { useVoice } from "@revolt/rtc";
import { canShareScreen } from "@revolt/rtc/screenShare";
import { useState } from "@revolt/state";
import { Avatar, OverflowingText, UserStatus } from "@revolt/ui";
import { SignalBars } from "@revolt/ui/components/features/voice/SignalBars";
import { watchVoiceStrip } from "@revolt/ui/components/features/voice/callCard/voiceStrip";
import {
  connectionDetailsOpen,
  setConnectionDetailsOpen,
} from "@revolt/ui/components/features/voice/connection/connectionDetailsOpen";
import { reopenPhoneCall } from "@revolt/ui/components/features/voice/dmCall/dmCallView";
import {
  controlsRoom,
  roomControlsOpen,
  setRoomControlsOpen,
} from "@revolt/ui/components/features/voice/rooms/roomControlsOpen";
import SoundsUnavailable from "@revolt/ui/components/features/voice/soundboard/SoundsUnavailable";
import {
  setSoundboardOpen,
  soundboardOpen,
} from "@revolt/ui/components/features/voice/soundboard/soundboardOpen";
import { lazyRetry } from "@revolt/ui/components/utils/lazyRetry";
import { touchHitArea } from "@revolt/ui/components/utils/touchHitArea";
import { Icon } from "@revolt/ui/icons/Icon";

/**
 * Account / voice control panel: a card floating at the bottom of the left
 * navigation, across the server rail and the channel list, level with the
 * message composer (both use --z-dock-height / --z-dock-gap).
 * Preserves RTC mute / deafen behaviour from VoiceCallCardActions.
 *
 * @param props.compact Only the avatar, for when the channel list is hidden
 */
export function AccountBar(props: { compact?: boolean; overPage?: boolean }) {
  const user = useUser();
  const voice = useVoice();
  const { openModal } = useModals();
  const { t } = useLingui();
  const [menuAnchor, setMenuAnchor] = createSignal<HTMLElement>();

  // same localized presence labels as the member list
  const presenceLabel = (s?: string) =>
    s === "Online"
      ? t`Online`
      : s === "Busy"
        ? t`Do not disturb`
        : s === "Focus"
          ? t`Focus`
          : s === "Idle"
            ? t`Idle`
            : s === "Invisible"
              ? t`Invisible`
              : t`Offline`;

  // custom status if set, otherwise the presence itself (statusMessage only
  // returns custom text, so plain "Online" left the line empty)
  // a status still being saved shows right away
  const presence = () => pendingPresence() ?? user()?.presence;
  const statusText = () =>
    (user()?.status?.text || user()?.statusEmoji
      ? statusLine(user()?.statusEmoji, user()?.status?.text)
      : undefined) ?? presenceLabel(presence());

  // in a call the voice controls join the same card, above the account row
  const inCall = () => !props.compact && !!voice.channel();
  // phones: the call's controls live on the call screen only. Over the lists
  // there is one slim line: the room's name (a tap goes back to the call)
  // and the way to leave it (owner, 2026-11-17: the computer's call card
  // must not show over the channel list)
  const device = useDevice();
  const phoneCall = () => inCall() && device.layout() === "phone";
  // outside a call there is nothing to mute yet: show the controls neutral
  // instead of red "muted" icons that claim a missing permission
  const offCall = () => !voice.channel();

  // unread mentions across every channel, shown on the Mentions button
  const client = useClient();
  const unreadMentions = createMemo(() =>
    [...client().channels.values()].reduce(
      (sum, channel) => sum + (channel.mentions?.size ?? 0),
      0,
    ),
  );

  return (
    <Bar
      data-account-panel
      data-compact={!!props.compact}
      data-over-page={props.overPage && !props.compact ? "" : undefined}
      data-in-call={inCall()}
      data-phone-call={phoneCall() ? "" : undefined}
    >
      <Show when={phoneCall()}>
        <PhoneCallStrip />
      </Show>
      <Show when={inCall() && !phoneCall()}>
        <VoiceSection />
      </Show>
      <AccountRow data-account-row>
        <button
          class={identity()}
          // with a name on show that name is the label, the tooltip describes
          aria-label={props.compact ? t`Profile and status` : undefined}
          ref={setMenuAnchor}
          use:floating={{
            tooltip: {
              placement: "top",
              content: t`Profile and status`,
            },
          }}
        >
          <AvatarDecoration
            decoration={user()?.style?.decoration}
            file={user()?.style?.decoration_file}
            size={props.compact || inCall() ? 44 : 56}
          >
            <Avatar
              // the picture fills the card's height, from the top of the
              // name to the foot of the status (owner, 2026-12-08: the
              // picture larger, the card as tall as the composer); larger
              // than the card, half outside its start (owner, 2026-12-08)
              size={props.compact || inCall() ? 44 : 56}
              src={user()?.animatedAvatarURL}
              fallback={user()?.username}
              holepunch="bottom-right"
              overlay={<UserStatus.Graphic status={presence()} />}
            />
          </AvatarDecoration>
          <Show when={!props.compact}>
            <Meta>
              <Name>
                {/* room for a styled name's glow inside the cut */}
                <OverflowingText class={nameRoom} data-name-room="">
                  <span style={nameStyle(user()?.style)}>
                    {user()?.displayName ?? user()?.username ?? ""}
                  </span>
                </OverflowingText>
              </Name>
              <StatusLine data-testid="account-status">
                <OverflowingText>
                  <TextWithEmoji content={statusText()} />
                </OverflowingText>
              </StatusLine>
            </Meta>
          </Show>
        </button>
        <UserMenu anchor={menuAnchor} />

        <Show when={!props.compact}>
          <Controls>
            <button
              class={cx(controlButton(), touchHitArea)}
              aria-label={
                unreadMentions()
                  ? t`Mentions, ${unreadMentions()} unread`
                  : t`Mentions`
              }
              aria-haspopup="dialog"
              onClick={openMentions}
              data-active="false"
              data-danger="false"
              use:floating={{
                tooltip: { placement: "top", content: t`Mentions` },
              }}
            >
              <Icon name="at" size={20} />
              <Show when={unreadMentions()}>
                <MentionCount aria-hidden="true">
                  {unreadMentions() > 99 ? "99+" : unreadMentions()}
                </MentionCount>
              </Show>
            </button>
            <div
              class={controlGroup()}
              use:floating={{
                contextMenu: () => <DeviceMenu kind="audioinput" />,
              }}
            >
              <button
                class={cx(controlButton(), touchHitArea)}
                // off a call the two controls still need different names
                aria-label={voice.unmuted() || offCall() ? t`Mute` : t`Unmute`}
                aria-description={
                  offCall() ? t`Not connected to voice` : undefined
                }
                aria-pressed={offCall() ? undefined : !voice.unmuted()}
                data-active={voice.unmuted() ? "true" : "false"}
                data-danger={offCall() || voice.unmuted() ? "false" : "true"}
                disabled={!voice.speakingPermission}
                onClick={() => voice.toggleMute()}
                use:floating={{
                  tooltip: {
                    placement: "top",
                    content: offCall()
                      ? t`Not connected to voice`
                      : voice.speakingPermission
                        ? voice.unmuted()
                          ? withShortcut(t`Mute`, shortcutText("toggle_mute"))
                          : withShortcut(t`Unmute`, shortcutText("toggle_mute"))
                        : t`Missing permission`,
                  },
                }}
              >
                <Show
                  when={offCall() || voice.unmuted()}
                  fallback={<Icon name="microphone-slash" size={20} />}
                >
                  <Icon name="microphone" size={20} />
                </Show>
              </button>

              <button
                class={cx(chevronButton(), touchHitArea)}
                aria-label={t`Microphone settings`}
                aria-haspopup="menu"
                data-device-chevron="audioinput"
                use:floating={{
                  tooltip: {
                    placement: "top",
                    content: t`Microphone settings`,
                  },
                  contextMenu: () => <DeviceMenu kind="audioinput" />,
                  contextMenuHandler: "click",
                }}
              >
                <Icon name="caret-up" size={12} />
              </button>
            </div>

            <div
              class={controlGroup()}
              use:floating={{
                contextMenu: () => <DeviceMenu kind="audiooutput" />,
              }}
            >
              <button
                class={cx(controlButton(), touchHitArea)}
                aria-label={
                  voice.deafen() && !offCall() ? t`Undeafen` : t`Deafen`
                }
                aria-description={
                  offCall() ? t`Not connected to voice` : undefined
                }
                aria-pressed={
                  offCall()
                    ? undefined
                    : voice.deafen() || !voice.listenPermission
                }
                data-active={
                  voice.deafen() || !voice.listenPermission ? "false" : "true"
                }
                data-danger={
                  !offCall() && (voice.deafen() || !voice.listenPermission)
                    ? "true"
                    : "false"
                }
                disabled={!voice.listenPermission}
                onClick={() => voice.toggleDeafen()}
                use:floating={{
                  tooltip: {
                    placement: "top",
                    content: offCall()
                      ? t`Not connected to voice`
                      : voice.listenPermission
                        ? voice.deafen()
                          ? withShortcut(
                              t`Undeafen`,
                              shortcutText("toggle_deafen"),
                            )
                          : withShortcut(
                              t`Deafen`,
                              shortcutText("toggle_deafen"),
                            )
                        : t`Missing permission`,
                  },
                }}
              >
                <Show
                  when={
                    !offCall() && (voice.deafen() || !voice.listenPermission)
                  }
                  fallback={<Icon name="headphones" size={20} />}
                >
                  <Icon name="headphones-slash" size={20} />
                </Show>
              </button>

              <button
                class={cx(chevronButton(), touchHitArea)}
                aria-label={t`Sound settings`}
                aria-haspopup="menu"
                data-device-chevron="audiooutput"
                use:floating={{
                  tooltip: { placement: "top", content: t`Sound settings` },
                  contextMenu: () => <DeviceMenu kind="audiooutput" />,
                  contextMenuHandler: "click",
                }}
              >
                <Icon name="caret-up" size={12} />
              </button>
            </div>
            <button
              class={cx(controlButton(), touchHitArea)}
              aria-label={t`User settings`}
              onClick={() => openModal({ type: "settings", config: "user" })}
              use:floating={{
                tooltip: {
                  placement: "top",
                  content: t`User settings`,
                },
              }}
            >
              <Icon name="gear-six" size={20} />
            </button>
          </Controls>
        </Show>
      </AccountRow>
    </Bar>
  );
}

/**
 * Voice part of the account card while in a call: connection state, where
 * you are (click to go back to the room), disconnect, camera and screen share
 */
function VoiceSection() {
  const voice = useVoice();
  const { layout } = useDevice();
  const navigate = useNavigate();
  const { t } = useLingui();
  const { limits } = useInstance();

  // until the call is connected a click would be ignored, so say so
  const notReady = () => voice.state() !== "CONNECTED";
  const cameraDisabled = () =>
    notReady() || !limits().video || (!voice.videoPermission && !voice.video());
  const screenDisabled = () =>
    notReady() ||
    !limits().video ||
    (!voice.videoPermission && !voice.screenshare());
  const roomClient = useClient();
  const soundboardAllowed = () =>
    !!voice.channel()?.havePermission("UseSoundboard");
  const soundboardDisabled = () =>
    notReady() || !voice.speakingPermission || !soundboardAllowed();

  // a new call starts with the sounds closed
  createEffect(
    on(
      () => voice.channel()?.id,
      () => {
        setSoundboardOpen(false);
        setRoomControlsOpen(false);
        setConnectionDetailsOpen(false);
      },
    ),
  );

  // the call is in a temporary room this user controls
  const myRoom = () => controlsRoom(voice.channel(), roomClient().user?.id);
  // one thing above the card at a time
  createEffect(() => soundboardOpen() && setRoomControlsOpen(false));
  createEffect(
    () =>
      (soundboardOpen() || roomControlsOpen()) &&
      setConnectionDetailsOpen(false),
  );
  const openDetails = () => {
    setSoundboardOpen(false);
    setRoomControlsOpen(false);
    setConnectionDetailsOpen(!connectionDetailsOpen());
  };
  createEffect(() => !myRoom() && setRoomControlsOpen(false));

  // where the sounds open: just above this card, at its reading-start edge
  let panel: HTMLDivElement | undefined;

  // while this strip is on screen, an audio-only call needs no floating card
  onMount(() => {
    if (panel) onCleanup(watchVoiceStrip(panel));
  });
  const [place, setPlace] = createSignal<DOMRect>();
  // the whole voice card (the panel's parent), so the sounds match its width
  const measure = () =>
    setPlace((panel?.parentElement ?? panel)?.getBoundingClientRect());
  createEffect(() => {
    if (!soundboardOpen() && !roomControlsOpen() && !connectionDetailsOpen())
      return;
    measure();
    window.addEventListener("resize", measure);
    onCleanup(() => window.removeEventListener("resize", measure));
  });
  const abovePanel = (): JSX.CSSProperties => {
    const rect = place();
    if (!rect) return { visibility: "hidden" };
    const rtl = document.dir === "rtl";
    return {
      bottom: `${window.innerHeight - rect.top + 8}px`,
      width: `${rect.width}px`,
      ...(rtl
        ? { right: `${window.innerWidth - rect.right}px` }
        : { left: `${rect.left}px` }),
    };
  };

  const status = () => {
    switch (voice.state()) {
      case "CONNECTED":
        return t`Voice connected`;
      case "RECONNECTING":
        return t`Reconnecting`;
      case "DISCONNECTED":
        return t`Disconnected`;
      default:
        return t`Connecting`;
    }
  };

  const location = () =>
    [conversationName(voice.channel()), voice.channel()?.server?.name]
      .filter(Boolean)
      .join(" / ");

  return (
    <VoicePanel ref={panel} data-voice-panel data-state={voice.state()}>
      <VoiceHead>
        <VoiceTexts>
          {/* like Discord: "Voice connected" opens the connection's details */}
          <button
            class={voiceTarget()}
            data-voice-control="connection"
            aria-haspopup="dialog"
            aria-pressed={connectionDetailsOpen()}
            aria-disabled={notReady()}
            onClick={() => !notReady() && openDetails()}
            use:floating={{
              tooltip: { placement: "top", content: t`Connection details` },
            }}
          >
            <VoiceStatus>
              <SignalBars state={voice.state()} size={16} />
              <span>{status()}</span>
              {/* the voice server this call is on ("Frankfurt") */}
              <Show when={voice.state() === "CONNECTED"}>
                <VoiceRegionName
                  nodes={roomClient().configuration?.features.livekit.nodes}
                  url={voice.connection()?.url}
                />
              </Show>
            </VoiceStatus>
          </button>
          <button
            class={voiceTarget()}
            onClick={() => navigate(voice.channel()?.path ?? "")}
            use:floating={{
              tooltip: {
                placement: "top",
                content: t`Return to voice channel`,
              },
            }}
          >
            <VoiceLocation>
              <OverflowingText>{location()}</OverflowingText>
            </VoiceLocation>
          </button>
        </VoiceTexts>
        <button
          class={controlButton()}
          data-danger="true"
          data-voice-control="disconnect"
          aria-label={t`Disconnect`}
          onClick={() => voice.disconnect()}
          use:floating={{
            tooltip: { placement: "top", content: t`Disconnect` },
          }}
        >
          <Icon name="phone-disconnect" size={20} filled />
        </button>
      </VoiceHead>
      <VoiceActions>
        <button
          class={voiceAction()}
          data-voice-control="camera"
          aria-label={voice.video() ? t`Stop camera` : t`Start camera`}
          aria-pressed={!!voice.video()}
          aria-disabled={cameraDisabled()}
          onClick={() => !cameraDisabled() && voice.toggleCamera()}
          use:floating={{
            tooltip: {
              placement: "top",
              content: voice.video() ? t`Stop camera` : t`Start camera`,
            },
          }}
        >
          <Show
            when={voice.video()}
            fallback={<Icon name="video-camera-slash" size={20} />}
          >
            <Icon name="video-camera" size={20} />
          </Show>
        </button>
        <Show when={canShareScreen}>
          <button
            class={voiceAction()}
            data-voice-control="screenshare"
            aria-label={voice.screenshare() ? t`Stop sharing` : t`Share screen`}
            aria-pressed={!!voice.screenshare()}
            aria-disabled={screenDisabled()}
            onClick={() => !screenDisabled() && voice.toggleScreenshare()}
            use:floating={{
              tooltip: {
                placement: "top",
                content: voice.screenshare()
                  ? t`Stop sharing`
                  : t`Share screen`,
              },
            }}
          >
            <Icon name="monitor-arrow-up" size={20} />
          </button>
        </Show>
        <Show when={voice.channel()?.server}>
          <button
            class={voiceAction()}
            data-voice-control="soundboard"
            aria-label={t`Soundboard`}
            aria-pressed={soundboardOpen()}
            aria-haspopup="dialog"
            aria-disabled={soundboardDisabled()}
            onClick={() =>
              !soundboardDisabled() && setSoundboardOpen(!soundboardOpen())
            }
            use:floating={{
              tooltip: {
                placement: "top",
                content: soundboardAllowed()
                  ? t`Soundboard`
                  : t`Missing permission`,
              },
            }}
          >
            <Icon name="music-note" size={20} />
          </button>
        </Show>
        {/* your own temporary room: its controls open right above this card */}
        <Show when={myRoom()}>
          <button
            class={voiceAction()}
            data-voice-control="room"
            aria-label={t`Room controls`}
            aria-pressed={roomControlsOpen()}
            aria-haspopup="dialog"
            onClick={() => {
              setSoundboardOpen(false);
              setRoomControlsOpen(!roomControlsOpen());
            }}
            use:floating={{
              tooltip: { placement: "top", content: t`Room controls` },
            }}
          >
            <Icon
              name={
                voice.channel()?.voice?.locked
                  ? "lock-simple"
                  : "lock-simple-open"
              }
              size={20}
            />
          </button>
        </Show>
      </VoiceActions>
      <Show
        when={
          layout() !== "phone" &&
          voice.layout() !== "fullscreen" &&
          roomControlsOpen() &&
          myRoom() &&
          voice.channel()
        }
      >
        {(channel) => (
          <Portal mount={document.getElementById("floating") ?? undefined}>
            <SoundboardAbove style={abovePanel()}>
              <RoomControlsPanel
                channel={channel()}
                onClose={() => setRoomControlsOpen(false)}
              />
            </SoundboardAbove>
          </Portal>
        )}
      </Show>
      <Show
        when={
          layout() !== "phone" &&
          voice.layout() !== "fullscreen" &&
          connectionDetailsOpen() &&
          voice.state() === "CONNECTED" &&
          voice.room()
        }
      >
        {(room) => (
          <Portal mount={document.getElementById("floating") ?? undefined}>
            <SoundboardAbove style={abovePanel()}>
              <ConnectionDetailsPanel
                room={room()}
                connection={voice.connection()}
                network={voice.network}
                ownShare={() => {
                  const quality = voice.shareQuality;
                  return quality?.width && quality.height
                    ? {
                        width: quality.width,
                        height: quality.height,
                        fps: quality.frameRate,
                      }
                    : undefined;
                }}
                onClose={() => setConnectionDetailsOpen(false)}
              />
            </SoundboardAbove>
          </Portal>
        )}
      </Show>
      {/* the sounds open over the call, right above this card; drawn in the
          floating layer, since the channel list cuts off what reaches past it */}
      <Show
        when={
          // phones and full screen open the sounds from the call's own bar
          layout() !== "phone" &&
          voice.layout() !== "fullscreen" &&
          !soundboardDisabled() &&
          soundboardOpen() &&
          voice.channel()
        }
      >
        {(channel) => (
          <Portal mount={document.getElementById("floating") ?? undefined}>
            <SoundboardAbove style={abovePanel()}>
              <SoundboardPicker channel={channel()} placement="dock" />
            </SoundboardAbove>
          </Portal>
        )}
      </Show>
    </VoicePanel>
  );
}

// the sounds load with the first open; a failed load is tried again and
// never reloads the page during the call
const SoundboardPicker = lazyRetry(
  () =>
    import("@revolt/ui/components/features/voice/soundboard/SoundboardPicker"),
  SoundsUnavailable,
);

// the room's controls load with their first open
const RoomControlsPanel = lazyRetry(
  () => import("@revolt/ui/components/features/voice/rooms/RoomControlsPanel"),
  () => null,
);

// the voice server's name, once a call connects
const VoiceRegionName = lazyRetry(
  () =>
    import("@revolt/ui/components/features/voice/connection/VoiceRegionName"),
  () => null,
);

// the connection's details load with their first open
const ConnectionDetailsPanel = lazyRetry(
  () =>
    import("@revolt/ui/components/features/voice/connection/ConnectionDetailsPanel"),
  () => null,
);

const SoundboardAbove = styled("div", {
  base: {
    position: "fixed",
    zIndex: 20,
    boxSizing: "border-box",
  },
});

const VoicePanel = styled("div", {
  base: {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    padding: "8px 6px 10px 8px",
    borderBottom: "1px solid var(--z-border-subtle)",
  },
});

const VoiceHead = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    minWidth: 0,
  },
});

const VoiceActions = styled("div", {
  base: {
    display: "grid",
    // camera, screen and (on a server) the soundboard, side by side
    gridAutoFlow: "column",
    gridAutoColumns: "minmax(0, 1fr)",
    gap: "6px",
    "& span": {
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
  },
});

const voiceAction = cva({
  base: {
    height: "32px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "6px",
    border: "none",
    borderRadius: "var(--z-shape-row, 8px)",
    fontFamily: "inherit",
    fontSize: "12px",
    fontWeight: 600,
    cursor: "pointer",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "currentColor",
    background: "color-mix(in srgb, var(--z-fg-primary) 7%, transparent)",
    transition: "background-color .12s ease, color .12s ease",

    _hover: {
      color: "var(--z-fg-primary)",
      background: "color-mix(in srgb, var(--z-fg-primary) 12%, transparent)",
    },
    _focusVisible: {
      outline: "none",
      boxShadow: "var(--z-focus-ring)",
    },
    "&[aria-pressed='true']": {
      color: "var(--z-on-accent)",
      background: "var(--z-accent-fill, var(--z-accent))",
    },
    "&[aria-disabled='true']": {
      opacity: "var(--z-disabled-opacity, 0.5)",
      cursor: "not-allowed",
    },
  },
});

const AccountRow = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "var(--z-space-2, 8px)",
    height: "calc(var(--z-dock-height, 56px) - 2px)",
    paddingInline: "8px 6px",
  },
});

const voiceTarget = cva({
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "1px",
    padding: "4px 6px",
    marginInlineStart: "-6px",
    border: "none",
    borderRadius: "var(--z-radius-sm, 6px)",
    background: "transparent",
    color: "inherit",
    cursor: "pointer",
    textAlign: "start",

    _hover: {
      background:
        "color-mix(in srgb, var(--z-fg-primary, #E6E1EE) 6%, transparent)",
    },
    _focusVisible: {
      outline: "none",
      boxShadow: "var(--z-focus-ring)",
    },
  },
});

const VoiceStatus = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "6px",
    fontSize: "13px",
    fontWeight: 700,
    lineHeight: "16px",
    color: "var(--z-presence-online)",
    "--z-icon-color": "currentColor",

    "[data-state='CONNECTING'] &, [data-state='RECONNECTING'] &": {
      color: "var(--z-status-warning)",
    },
    "[data-state='DISCONNECTED'] &": {
      color: "var(--z-status-error)",
    },
  },
});

const VoiceTexts = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    "& > button": { flex: "none", maxWidth: "100%", paddingBlock: "2px" },
  },
});

const VoiceLocation = styled("div", {
  base: {
    maxWidth: "100%",
    fontSize: "11px",
    lineHeight: "14px",
    color: "var(--z-fg-muted)",
  },
});

/**
 * Phones, while in a call and looking at the lists: the room's name, which
 * leads back to the call, and Disconnect
 */
function PhoneCallStrip() {
  const { t } = useLingui();
  const state = useState();
  const voice = useVoice();
  const navigate = useNavigate();
  let strip: HTMLDivElement | undefined;
  // while this line is on screen, an audio-only call needs no floating card
  onMount(() => {
    if (strip) onCleanup(watchVoiceStrip(strip));
  });

  return (
    <CallStrip ref={strip} data-call-strip data-state={voice.state()}>
      <button
        type="button"
        data-call-return
        aria-label={t`Return to voice channel`}
        onClick={() => {
          // the address may already be the call's (he is looking at the
          // lists beside it): the page side has to come on screen too.
          // A call in a conversation opens full screen again.
          reopenPhoneCall();
          navigate(voice.channel()?.path ?? "");
          state.appDrawer()?.setShown(true);
        }}
      >
        <SignalBars state={voice.state()} size={16} />
        <bdi>{conversationName(voice.channel())}</bdi>
      </button>
      <button
        type="button"
        data-voice-control="disconnect"
        aria-label={t`Disconnect`}
        onClick={() => voice.disconnect()}
      >
        <Icon name="phone-disconnect" size={20} filled />
      </button>
    </CallStrip>
  );
}

const CallStrip = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    height: "44px",
    paddingInline: "4px",
    "& button": {
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: "10px",
      height: "44px",
      minWidth: "44px",
      border: "none",
      borderRadius: "12px",
      background: "none",
      color: "var(--z-fg-primary)",
      font: "inherit",
      fontSize: "15px",
      fontWeight: 600,
      cursor: "pointer",
      "--z-icon-color": "currentColor",
    },
    "& button[data-call-return]": {
      flex: 1,
      minWidth: 0,
      justifyContent: "flex-start",
      paddingInline: "10px",
    },
    "& button[data-call-return] bdi": {
      minWidth: 0,
      overflow: "hidden",
      textOverflow: "ellipsis",
      whiteSpace: "nowrap",
    },
    "& button[data-voice-control='disconnect']": {
      color: "var(--z-danger)",
    },
    "& button:active": {
      background: "color-mix(in srgb, var(--z-fg-primary) 10%, transparent)",
    },
    "& button:focus-visible": {
      outline: "none",
      boxShadow: "inset 0 0 0 2px var(--z-focus)",
    },
  },
});

const Bar = styled("div", {
  base: {
    position: "absolute",
    zIndex: 3,
    // phones in a call: only the slim line, on the fill of every box
    "&[data-phone-call]": {
      minHeight: "44px",
      border: "none",
      borderRadius: "14px",
      boxShadow: "none",
      background:
        "color-mix(in srgb, var(--z-fg-primary) 8%, var(--z-bg-frame))",
      "& > :not([data-call-strip])": { display: "none" },
    },
    insetInline: "var(--z-dock-gap, 8px)",
    bottom: "var(--z-dock-gap, 8px)",
    // grows upwards when the voice section is shown
    minHeight: "var(--z-dock-height, 56px)",

    display: "flex",
    flexDirection: "column",
    justifyContent: "flex-end",
    margin: 0,
    // visible, so an avatar decoration can reach past the card
    overflow: "visible",
    borderRadius: "var(--z-dock-radius, 12px)",
    // same chrome as the message composer (--z-dock-*)
    background: "var(--z-float-sheen, none), var(--z-dock-bg)",
    border: "1px solid var(--z-dock-border)",
    boxShadow: "var(--z-dock-lift)",
    boxSizing: "border-box",
    // the status dot's cut-out matches the dock, not the channel list
    "--avatar-status-ring": "var(--z-dock-bg)",

    // full pages (Discover, Designs) put their own menu where the channel
    // list is: the card spans the rail and that menu, as on every page
    "&[data-over-page]": {
      insetInlineEnd: "auto",
      width:
        "calc(100% + var(--z-sidebar-width, 260px) - 2 * var(--z-dock-gap, 8px))",
    },

    // out of a call the card starts behind the picture, at its middle, and
    // the picture (larger than the card) sits half outside it (owner,
    // 2026-12-08, design 6 of six; corners as everywhere else). In a call
    // the card keeps its place under the channel list and the picture its
    // 44 px inside the row (owner, 2026-12-08: "back in its place")
    "&[data-in-call='false']:not([data-compact='true'])": {
      marginInlineStart: "28px",
    },
    "&[data-in-call='false'][data-over-page]:not([data-compact='true'])": {
      width:
        "calc(100% + var(--z-sidebar-width, 260px) - 2 * var(--z-dock-gap, 8px) - 28px)",
    },
    "&[data-in-call='false']:not([data-compact='true']) > [data-account-row]": {
      paddingInlineEnd: "6px",
    },
    "&[data-in-call='false']:not([data-compact='true']) > [data-account-row] > button:first-child":
      {
        marginInlineStart: "-36px",
        paddingBlock: 0,
        paddingInlineStart: 0,
        paddingInlineEnd: "4px",
        gap: "8px",
        // no hover shape around the picture and name (owner, 2026-12-08)
        _hover: { background: "transparent" },
      },
    // channel list hidden: no card squeezed into the rail, just the avatar,
    // centred like the server icons above it
    "&[data-compact='true']": {
      justifyContent: "center",
      insetInline: 0,
      paddingInline: 0,
      background: "transparent",
      border: "none",
      boxShadow: "none",
    },
    "&[data-compact='true'] > div": {
      justifyContent: "center",
      paddingInline: 0,
    },
    "&[data-compact='true'] > div > button": {
      flex: "0 0 auto",
      margin: 0,
      padding: "4px",
      borderRadius: "12px",
    },
  },
});

const identity = cva({
  base: {
    display: "flex",
    alignItems: "center",
    gap: "var(--z-space-2, 8px)",
    minWidth: 0,
    flex: 1,
    padding: "4px 6px",
    marginInlineStart: "-6px",
    border: "none",
    background: "transparent",
    color: "inherit",
    cursor: "pointer",
    borderRadius: "var(--z-radius-sm, 6px)",
    textAlign: "start",

    // A decoration is 1.5x the picture, so it reaches a quarter of the
    // picture below it; the card sits only the dock gap above the window's
    // edge, and the rest was cut off (owner, 2026-12-10: "the effects
    // disappear at the bottom"). Lift the picture with its decoration by
    // what does not fit, no more.
    "& > .z-deco": {
      translate:
        "0 min(0px, calc(var(--z-dock-gap, 8px) - var(--deco-size) * 0.25))",
    },

    _hover: {
      background:
        "color-mix(in srgb, var(--z-fg-primary, #E6E1EE) 6%, transparent)",
    },

    _focusVisible: {
      outline: "none",
      boxShadow: "var(--z-focus-ring)",
    },
  },
});

const Meta = styled("div", {
  base: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
    gap: "1px",
  },
});

const Name = styled("div", {
  base: {
    fontSize: "15px",
    fontWeight: 600,
    lineHeight: "20px",
    color: "var(--z-fg-primary, var(--md-sys-color-on-surface))",
  },
});

const StatusLine = styled("div", {
  base: {
    fontSize: "13px",
    lineHeight: "16px",
    // the bar is lifted above the sidebar; secondary keeps 4.5:1 there
    color: "var(--z-fg-secondary, var(--md-sys-color-on-surface-variant))",
  },
});

/** Unread mentions on the Mentions button */
const MentionCount = styled("span", {
  base: {
    position: "absolute",
    top: "-3px",
    insetInlineEnd: "-4px",
    minWidth: "16px",
    height: "16px",
    paddingInline: "4px",
    display: "grid",
    placeItems: "center",
    borderRadius: "999px",
    fontSize: "11px",
    fontWeight: 700,
    lineHeight: 1,
    color: "var(--z-on-mention-badge, #FFFFFF)",
    background: "var(--z-mention-badge, #C2337A)",
    boxShadow: "0 0 0 2px var(--z-bg-dock, var(--z-bg-raised))",
    pointerEvents: "none",
  },
});

const Controls = styled("div", {
  base: {
    display: "flex",
    alignItems: "center",
    gap: "2px",
    flexShrink: 0,
  },
});

/** A button with the small arrow beside it that opens its menu */
const controlGroup = cva({
  base: { display: "flex", alignItems: "center" },
});

/** The small arrow beside the microphone and headphones */
const chevronButton = cva({
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: "16px",
    height: "32px",
    marginInlineStart: "-4px",
    padding: 0,
    border: "none",
    borderRadius: "var(--z-radius-sm, 6px)",
    background: "transparent",
    color: "var(--z-fg-muted)",
    "--z-icon-color": "currentColor",
    cursor: "pointer",
    transition: "background-color 0.12s ease, color 0.12s ease",
    _hover: {
      color: "var(--z-fg-primary)",
      background: "color-mix(in srgb, var(--z-fg-primary) 8%, transparent)",
    },
    _focusVisible: { outline: "none", boxShadow: "var(--z-focus-ring)" },
  },
});

const controlButton = cva({
  base: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: "32px",
    height: "32px",
    padding: 0,
    border: "none",
    borderRadius: "var(--z-radius-sm, 6px)",
    background: "transparent",
    color: "var(--z-fg-secondary)",
    "--z-icon-color": "var(--z-icon-neutral)",
    cursor: "pointer",
    transition:
      "background-color 0.12s ease, color 0.12s ease, transform 0.1s ease",
    "&:active:not(:disabled)": { transform: "scale(0.92)" },
    // a new icon (muted, deafened) arrives with a small turn
    "& > .z-icon": {
      animation: "zIconSwap 240ms cubic-bezier(0.3, 1.45, 0.55, 1) both",
      _motionReduce: { animation: "none" },
    },

    // colour only, no shape behind the icon
    _hover: {
      color: "var(--z-fg-primary)",
      "--z-icon-color": "var(--z-icon-active)",
    },

    _focusVisible: {
      outline: "none",
      boxShadow: "var(--z-focus-ring)",
    },

    _disabled: {
      opacity: "var(--z-disabled-opacity, 0.5)",
      cursor: "not-allowed",
    },

    "&[data-danger='true']": {
      color: "var(--z-danger)",
      "--z-icon-color": "var(--z-icon-danger)",
    },
    // Leaving the call sits with the call's other buttons (camera, screen,
    // sounds): the same tile, in the danger tint, not a bare icon beside
    // three tiles (owner, 2026-11-17).
    // (phones only: the computer's account card keeps its bare icon)
    "&[data-voice-control='disconnect']": {
      _phone: {
        width: "48px",
        height: "36px",
        borderRadius: "var(--z-shape-row, 8px)",
        background: "var(--z-danger-muted)",
      },
    },
    "&[data-danger='true']:hover": {
      color: "var(--z-danger)",
      "--z-icon-color": "var(--z-icon-danger)",
    },
  },
});
