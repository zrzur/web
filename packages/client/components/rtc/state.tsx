import { t } from "@lingui/core/macro";

import { lazy } from "@revolt/common/lib/lazyPart";
import {
  cameraSendWhenSaving,
  saveData,
  voiceBitrateWhenSaving,
} from "@revolt/common/lib/saveData";
import {
  Accessor,
  batch,
  createContext,
  createEffect,
  createRoot,
  createSignal,
  getOwner,
  JSX,
  on,
  onCleanup,
  runWithOwner,
  Setter,
  Show,
  untrack,
  useContext,
} from "solid-js";
import { Portal } from "solid-js/web";
import type { TrackReferenceOrPlaceholder } from "solid-livekit-components";

import { useLocation, useNavigate } from "@solidjs/router";
import { Channel } from "@zrzur/sdk/solid";
import type {
  LocalAudioTrack,
  LocalTrackPublication,
  LocalVideoTrack,
  Room,
} from "livekit-client";

import {
  SoundController,
  useClient,
  useClientLifecycle,
  useSound,
} from "@revolt/client";
import {
  activePlusLimits,
  levelPerks,
  voiceBitrateFor,
} from "@revolt/client/billing";
import { e2eeOf } from "@revolt/client/e2ee";
import { assertAllowedServiceUrl } from "@revolt/common/lib/env";
import { translatedError } from "@revolt/i18n/errors";
import { useInstance } from "@revolt/instance";
import { ModalController, useModals } from "@revolt/modal";
import { useState } from "@revolt/state";
import { type Settings, BY_SHARE } from "@revolt/state/stores/Settings";
import {
  ScreenShareContent,
  ScreenShareQualityName,
  Voice as VoiceSettings,
} from "@revolt/state/stores/Voice";
import { VoiceCallCardContext } from "@revolt/ui/components/features/voice/callCard/VoiceCallCard";
import {
  setSoundboardOpen,
  soundboardOpen,
} from "@revolt/ui/components/features/voice/soundboard/soundboardOpen";

import { Device, useDevice } from "@revolt/common";
import { holdStaleReload } from "../../src/staleBuild";
import { devicePlatform, shortcutsPaused } from "../keybinds/active";
import {
  isTypingTarget,
  matchGlobalShortcut,
  transmitting,
} from "../keybinds/shortcuts";
import { ALONE_CALL_MS, endsWhenAlone } from "./aloneCall";
import {
  audioCaptureFor,
  audioPublishFor,
  callBitrate,
  watchAudioSettings,
} from "./audioQuality";
import {
  type CallEncryption,
  type OwnSide,
  callEncryptionOf,
  canEncryptFrames,
  e2eeFlagOf,
  encryptedCallsOffered,
  keepSendingEncrypted,
  takeDownPlainTracks,
} from "./callE2ee";
import { createCallTracks } from "./callFocus";
import { deviceFallback } from "./callHealth";
import {
  type BackgroundEffect,
  CAMERA_EFFECT_NAME,
  chosenBackgroundEffect,
} from "./cameraBackground";
import {
  type CarriedShare,
  dropShare,
  resumeShare,
  takeShare,
} from "./carryShare";
import { InRoom } from "./components/InRoom";
import { desktopPushToTalk, latchPress } from "./desktopPushToTalk";
import type { GameKeyAction, GameKeysStatus } from "./gameKeys";
import { RoomState, TrackSource } from "./livekitConstants";
import { type VoiceRuntime, loadVoiceRuntime } from "./loadVoiceRuntime";
import { useVoiceError } from "./messages";
import { voiceErrorType } from "./moderation";
import { keepsTrying, lostConnection, rejoinDelay } from "./rejoinPolicy";
import { keepForReload, takeReload } from "./reloadRejoin";
import {
  clearOutgoingRing,
  followRinging,
  restoreOutgoingRing,
  ringState,
  startOutgoingRing,
} from "./ringing";
import {
  type ShareCap,
  applyQuality,
  capShareLimits,
  captureOptions,
  isCaptureBlocked,
  isShareCancelled,
  probeSteadyShare,
  publishOptions,
  publishSafeQuality,
  republishCodec,
  resolveQuality,
  ScreenShareLimits,
  screenShareQualities,
  ScreenShareQuality,
  setDisplayMediaCap,
  shareBitrateOf,
  shareCapOf,
  videoFlagOf,
  watchRetiredCodecs,
} from "./screenShare";
import { createTalkGate } from "./talkGate";
import type { VoiceProcessor } from "./VoiceProcessor";
import { type NetworkLevel, weakNetworkSettings } from "./weakNetwork";
import { watchWeakNetwork } from "./weakNetworkWatch";

/** The call's audio, with LiveKit (loaded with the first call) */
const RoomAudio = lazy(() => import("./components/RoomAudio"));

/** Incoming call card and the caller's tone, loaded when a call rings */
const CallRinging = lazy(
  () => import("@revolt/ui/components/features/voice/ringing/CallRinging"),
);

type State =
  | "READY"
  | "DISCONNECTED"
  | "CONNECTING"
  | "CONNECTED"
  | "RECONNECTING";

/** LiveKit advertises ws/wss. The node probe must be http/https or fetch rejects and the call stays on Connecting. */
function livekitHealthUrl(publicUrl: string): string {
  if (publicUrl.startsWith("wss://")) {
    return `https://${publicUrl.slice("wss://".length)}`;
  }
  if (publicUrl.startsWith("ws://")) {
    return `http://${publicUrl.slice("ws://".length)}`;
  }
  return publicUrl;
}

function isMissingDevice(error: unknown): boolean {
  const name = (error as Error)?.name;
  const message = String((error as Error)?.message ?? error);
  return (
    name === "NotFoundError" || message.includes("Requested device not found")
  );
}

/** Where and since when the current call is connected */
export type VoiceConnection = { url: string; since: number };

export type VoiceLayout = "fullscreen" | "expanded" | "collapsed" | undefined;

/** Short notices about the call, shown next to its status for a few seconds */
export type CallNotice =
  | "reconnected"
  | "inputFallback"
  | "inputRestored"
  | "outputFallback"
  | "outputRestored"
  | "cameraEffectFailed";

/** How long a call notice stays */
const NOTICE_MS = 6000;
/** How long frames must keep failing to decrypt before the call says so */
const DECRYPT_FAILING_MS = 3000;

/** Global push to talk (desktop): not asked, holding the combination, refused */
export type GlobalPttState = "off" | "on" | "unavailable";

/** A bound key heard by the desktop app; `away`: another window was in front */
export type GameKeyHeard = {
  action: GameKeyAction;
  down: boolean;
  away: boolean;
};

class Voice {
  #client = useClient();
  #connectionAttempt = 0;
  #recentRemoval?: { channelId: string; at: number };
  #disconnecting: Promise<void> = Promise.resolve();
  #disposeTracks?: () => void;
  /** The screen being shared, kept across a rejoin (carryShare.ts) */
  #carried?: CarriedShare;
  /** The quality the screen is shared at, for sharing it again after a rejoin */
  #shareQuality?: ScreenShareQuality;
  /** Weak-connection steps of the current call (see weakNetwork.ts) */
  network: Accessor<NetworkLevel>;
  #setNetwork: Setter<NetworkLevel>;
  #stopNetworkWatch?: () => void;
  #networkBitrateCap?: number;
  /**
   * The call's connection: the voice node's address and since when the
   * call is on (kept across a rejoin after a network drop)
   */
  connection: Accessor<VoiceConnection | undefined>;
  #setConnection: Setter<VoiceConnection | undefined>;
  /** LiveKit, once the first call loaded it */
  #lk?: VoiceRuntime;
  error: Accessor<string | undefined>;
  #setError: Setter<string | undefined>;
  #errorMessage = useVoiceError();
  #settings: VoiceSettings;

  channel: Accessor<Channel | undefined>;
  #setChannel: Setter<Channel | undefined>;

  /** Voice bitrate of the current call (bits per second) */
  bitrate: Accessor<number>;
  #setBitrate: Setter<number>;

  room: Accessor<Room | undefined>;
  #setRoom: Setter<Room | undefined>;

  /** Cameras and screen shares of the call: always the current room's */
  vidTracks: Accessor<TrackReferenceOrPlaceholder[]>;
  /** The tracks and the focus (see callFocus.ts) */
  #call = createCallTracks<TrackReferenceOrPlaceholder>((t) => this.trackId(t));

  state: Accessor<State>;
  #setState: Setter<State>;

  deafen: Accessor<boolean>;
  /** The person's mute choice (what mute buttons show) */
  unmuted: Accessor<boolean>;
  /** Whether the microphone is sending right now (push to talk included) */
  microphone: Accessor<boolean>;

  /** Push to talk: whether the key is held right now */
  pttHeld: Accessor<boolean>;
  #setPttHeld: Setter<boolean>;

  /**
   * Push to talk from other apps (desktop app): turned on and off by the
   * global combination, because the desktop cannot see the key's release
   */
  pttLatched: Accessor<boolean>;
  #setPttLatched: Setter<boolean>;

  /**
   * Whether Rejoin makes sense after the call ended: not when this seat was
   * taken by another tab or device of the same account
   */
  canRejoin: Accessor<boolean>;
  #setCanRejoin: Setter<boolean>;
  /** When a private call last ended because nobody else was in it */
  endedAlone: Accessor<number | undefined>;
  #setEndedAlone: Setter<number | undefined>;
  /** Ends a private call that only this account is still in */
  #aloneTimer?: ReturnType<typeof setTimeout>;

  /** A short notice about the call (reconnected, device unplugged) */
  notice: Accessor<CallNotice | undefined>;
  #setNotice: Setter<CallNotice | undefined>;
  #noticeTimer?: ReturnType<typeof setTimeout>;
  /** Ends the wait before the next rejoin attempt (the network came back) */
  #wake?: () => void;
  /** When the connection of the current call dropped (while it rejoins) */
  #droppedAt?: number;
  /** The LiveKit session of the call that dropped, for a later rejoin */
  #lostSession?: string;
  /** The microphone opened while the room connects (see #captureEarly) */
  #earlyMic?: Promise<LocalAudioTrack | undefined>;
  /** Keeps the page from reloading by itself while a call is on */
  #releaseReloadHold?: () => void;

  /** Push to mute: whether its key is held right now (desktop app) */
  muteHeld: Accessor<boolean>;
  #setMuteHeld: Setter<boolean>;

  /** Desktop app: whether keys are heard in games (undefined in a browser) */
  gameKeys: Accessor<GameKeysStatus | undefined>;
  #setGameKeys: Setter<GameKeysStatus | undefined>;

  /** The last bound key the desktop app heard (for the test in voice settings) */
  gameKeyHeard: Accessor<GameKeyHeard | undefined>;
  #setGameKeyHeard: Setter<GameKeyHeard | undefined>;

  /** Voice settings are testing the keys: listen outside a call too */
  gameKeyTest: Accessor<boolean>;
  #setGameKeyTest: Setter<boolean>;

  /** Whether the desktop app holds the global combination right now */
  globalPtt: Accessor<GlobalPttState>;
  #setGlobalPtt: Setter<GlobalPttState>;

  video: Accessor<boolean>;
  #setVideo: Setter<boolean>;

  screenshare: Accessor<boolean>;
  #setScreenshare: Setter<boolean>;

  /**
   * The most a commentator publishes in a tournament's commentary room
   * (`screen_quality` of the join answer, 720 or 1080); undefined in any
   * other call
   */
  shareCap: Accessor<ShareCap | undefined>;
  #setShareCap: Setter<ShareCap | undefined>;

  /**
   * The most a commentator's share sends in the commentary room (bits per
   * second, `screen_max_bitrate` of the join answer); undefined elsewhere
   */
  shareBitrate: Accessor<number | undefined>;
  #setShareBitrate: Setter<number | undefined>;

  /**
   * Zrzur sends this commentary listener the voice only (`video: false`:
   * too many people are watching); no camera or screen is received
   */
  voiceOnly: Accessor<boolean>;
  #setVoiceOnly: Setter<boolean>;

  /**
   * End-to-end encryption of this call (0029): off; on (this device and
   * everyone else encrypt); partial (someone sends without it); failing
   * (someone's frames cannot be decrypted for a while)
   */
  callEncryption: Accessor<CallEncryption>;
  #setCallEncryption: Setter<CallEncryption>;
  /** Stops following the chat's call key (a new key at every MLS epoch) */
  #stopCallKey?: () => void;
  /** When frames last failed to decrypt, and since when they keep failing */
  #decryptFailedAt?: number;
  #decryptFailingSince?: number;
  #decryptTimer?: ReturnType<typeof setInterval>;

  layout: Accessor<VoiceLayout>;
  #setLayout: Setter<VoiceLayout>;

  /** The track shown large: only while it is still in the call */
  focusId: Accessor<string | undefined>;

  showBar: Accessor<boolean>;
  #setShowBar: Setter<boolean>;

  /** On a stage: whether you may speak */
  stageGate: Accessor<(() => boolean) | undefined>;
  #setStageGate: Setter<(() => boolean) | undefined>;

  private sound: SoundController;
  private device: Device;

  private openModal;
  /** The desktop picker listener is registered and has not fired yet */
  #pickerWaiting = false;
  /** Called with the room a room maker made for this user */
  onRoomMade?: (room: Channel) => void;
  private config;
  private limits;
  private screenShareTracks: Set<string>;
  private voiceProcessor?: VoiceProcessor;

  constructor(
    voiceSettings: VoiceSettings,
    modals: ModalController,
    sound: SoundController,
    device: Device,
  ) {
    this.#settings = voiceSettings;
    const [error, setError] = createSignal<string>();
    this.error = error;
    this.#setError = setError;
    this.sound = sound;
    this.device = device;

    const [channel, setChannel] = createSignal<Channel>();
    this.channel = channel;
    this.#setChannel = setChannel;

    const [network, setNetwork] = createSignal<NetworkLevel>("good");
    this.network = network;
    this.#setNetwork = setNetwork;

    [this.connection, this.#setConnection] = createSignal<VoiceConnection>();

    const [bitrate, setBitrate] = createSignal(64_000);
    this.bitrate = bitrate;
    this.#setBitrate = setBitrate;

    const [room, setRoom] = createSignal<Room>();
    this.room = room;
    this.#setRoom = setRoom;

    this.vidTracks = this.#call.tracks;

    const [state, setState] = createSignal<State>("READY");
    this.state = state;
    this.#setState = setState;

    const [pttHeld, setPttHeld] = createSignal(false);
    this.pttHeld = pttHeld;
    this.#setPttHeld = setPttHeld;

    const [pttLatched, setPttLatched] = createSignal(false);
    this.pttLatched = pttLatched;
    this.#setPttLatched = setPttLatched;

    const [canRejoin, setCanRejoin] = createSignal(true);
    this.canRejoin = canRejoin;
    this.#setCanRejoin = setCanRejoin;

    const [endedAlone, setEndedAlone] = createSignal<number>();
    this.endedAlone = endedAlone;
    this.#setEndedAlone = setEndedAlone;

    const [notice, setNotice] = createSignal<CallNotice>();
    this.notice = notice;
    this.#setNotice = setNotice;

    const [globalPtt, setGlobalPtt] = createSignal<GlobalPttState>("off");
    this.globalPtt = globalPtt;
    this.#setGlobalPtt = setGlobalPtt;

    const [muteHeld, setMuteHeld] = createSignal(false);
    this.muteHeld = muteHeld;
    this.#setMuteHeld = setMuteHeld;

    const [gameKeys, setGameKeys] = createSignal<GameKeysStatus>();
    this.gameKeys = gameKeys;
    this.#setGameKeys = setGameKeys;

    const [gameKeyHeard, setGameKeyHeard] = createSignal<GameKeyHeard>();
    this.gameKeyHeard = gameKeyHeard;
    this.#setGameKeyHeard = setGameKeyHeard;

    const [gameKeyTest, setGameKeyTest] = createSignal(false);
    this.gameKeyTest = gameKeyTest;
    this.#setGameKeyTest = setGameKeyTest;

    this.deafen = () => voiceSettings.deafen;
    this.unmuted = () =>
      voiceSettings.micOn && !voiceSettings.deafen && this.speakingPermission;
    this.microphone = () =>
      this.unmuted() &&
      transmitting(voiceSettings.inputMode, pttHeld() || pttLatched()) &&
      // push to mute closes the microphone for as long as its key is held
      !muteHeld();

    // talking from other apps stops on mute, deafen and any change of room
    createEffect(
      on(
        [() => this.unmuted(), () => this.channel()],
        () => this.#setPttLatched(false),
        { defer: true },
      ),
    );

    const [video, setVideo] = createSignal(false);
    this.video = video;
    this.#setVideo = setVideo;

    const [screenshare, setScreenshare] = createSignal(false);
    this.screenshare = screenshare;
    this.#setScreenshare = setScreenshare;

    const [shareCap, setShareCap] = createSignal<ShareCap | undefined>();
    this.shareCap = shareCap;
    this.#setShareCap = setShareCap;
    const [shareBitrate, setShareBitrate] = createSignal<number>();
    this.shareBitrate = shareBitrate;
    this.#setShareBitrate = setShareBitrate;
    const [voiceOnly, setVoiceOnly] = createSignal(false);
    this.voiceOnly = voiceOnly;
    this.#setVoiceOnly = setVoiceOnly;
    const [callEncryption, setCallEncryption] =
      createSignal<CallEncryption>("off");
    this.callEncryption = callEncryption;
    this.#setCallEncryption = setCallEncryption;

    const [layout, setLayout] = createSignal<VoiceLayout>();
    this.layout = layout;
    this.#setLayout = setLayout;

    // a share that ended, or a camera that left, is never the focus: the
    // call goes back to everyone's tiles at once, in every view
    this.focusId = this.#call.focus;

    const [showBar, setShowBar] = createSignal(true);
    this.showBar = showBar;
    this.#setShowBar = setShowBar;

    [this.stageGate, this.#setStageGate] = createSignal<() => boolean>();

    const inst = useInstance();
    this.config = inst.config;
    this.limits = inst.limits;
    this.openModal = modals.openModal;
    // set by the app (it has the router): open the room a room maker made
    this.onRoomMade = undefined;

    this.screenShareTracks = new Set();

    // Setup settings listeners
    this.settingsListeners();

    // The voice quality follows the server's supercharge level, also when
    // it changes during a call
    createEffect(() => {
      const room = this.room();
      const level = this.channel()?.server?.supercharge?.level;
      const bitrate = callBitrate(
        // Save data sends voice at a lower rate; music mode is the
        // person's own choice and keeps its rate
        voiceBitrateWhenSaving(
          saveData() && !this.#settings.highQualityAudio,
          voiceBitrateFor(level),
        ),
        this.#settings.highQualityAudio,
      );
      this.#setBitrate(bitrate);
      if (this.state() !== "CONNECTED" || !room) return;
      void this.applyVoiceBitrate(room, bitrate);
    });

    // Save data turned on or off while the camera runs: the running camera
    // changes size too (a camera turned on later is sent at the right size
    // from the start, see toggleCamera)
    createEffect(() => {
      const room = this.room();
      const saving = saveData();
      if (this.state() !== "CONNECTED" || !room) return;
      untrack(() => void this.applyCameraSize(room, saving));
    });

    // Camera background chosen, changed or turned off while the camera
    // runs: the running camera follows (one change at a time, in order)
    createEffect(
      on(
        () => JSON.stringify(this.#cameraEffect() ?? null),
        () => {
          const room = this.room();
          if (this.state() !== "CONNECTED" || !room) return;
          void this.#applyCameraBackground(room);
        },
        { defer: true },
      ),
    );

    // The voice server does not report a mute or a deafen: tell the server,
    // so people who look at the channel from outside the call see it. This
    // is the person's own choice (micOn, deafen), never the push-to-talk key
    // opening and closing the microphone.
    let shown: { channel: string; muted: boolean; deafened: boolean } = {
      channel: "",
      muted: false,
      deafened: false,
    };
    const report = (
      channel: string,
      muted: boolean,
      deafened: boolean,
      attempt = 0,
    ) => {
      // the route is newer than the SDK's generated route table (it comes
      // with the next API snapshot)
      const api = this.#client().api as unknown as {
        patch(path: string, body: unknown): Promise<unknown>;
      };
      void api
        .patch(`/channels/${channel}/voice_state`, { muted, deafened })
        .catch((error: unknown) => {
          // pressed before the server registered the join: try again
          const still =
            shown.channel === channel &&
            shown.muted === muted &&
            shown.deafened === deafened;
          if (still && attempt < 3)
            setTimeout(
              () => report(channel, muted, deafened, attempt + 1),
              1000,
            );
          else console.warn("[rtc] mute state not shown to others", error);
        });
    };
    createEffect(() => {
      const channel = this.state() === "CONNECTED" ? this.channel() : undefined;
      const muted = !this.#settings.micOn;
      const deafened = this.#settings.deafen;
      if (!channel) return;
      // this account's own entry in the channel (the server's voice state):
      // when it appears, a mute chosen before it is sent again
      const self = this.#client().user?.id;
      const listed = !!self && channel.voiceParticipants.has(self);
      const before =
        shown.channel === channel.id
          ? shown
          : { channel: channel.id, muted: false, deafened: false };
      const changed = before.muted !== muted || before.deafened !== deafened;
      shown = { channel: channel.id, muted, deafened };
      if (changed || (listed && (muted || deafened)))
        report(channel.id, muted, deafened);
    });

    createEffect(() => {
      const room = this.room();
      if (this.state() !== "CONNECTED" || !room) return;
      // Moderation affects effective media only; user preferences remain untouched.
      const enabled = this.microphone();
      // the microphone opened while connecting is being published: a second
      // enable now would publish a second microphone track (enableMicrophone
      // settles the state when it is done)
      if (enabled && this.#earlyMic) return;
      void room.localParticipant
        .setMicrophoneEnabled(enabled)
        .catch((error) => this.onErr(error));
    });
  }

  // Dynamically set echo cancellation and gain control when the settings are changed
  // These functions are needed to maintain reactivity. Don't ask me why but if you make them not functions it breaks.
  private settingsListeners() {
    watchAudioSettings(this.#settings, {
      // capture constraints changed: restart the microphone with them
      restartCapture: (capture) => {
        const track = untrack(() => this.getMicrophoneTrack()?.audioTrack);
        if (!track) return;
        track.constraints.echoCancellation = capture.echoCancellation;
        track.constraints.autoGainControl = capture.autoGainControl;
        track.constraints.noiseSuppression = capture.noiseSuppression;
        //@ts-expect-error voiceIsolation is not yet standard, but it supported by livekit and most chromium based browsers, including electron.
        track.constraints.voiceIsolation = capture.voiceIsolation;
        track.constraints.channelCount = capture.channelCount;
        void track
          .restartTrack()
          .catch((error: unknown) =>
            console.warn("[rtc] microphone not restarted", error),
          );
      },
      // high quality audio changes the encoder (stereo, DTX)
      republish: () => {
        const room = untrack(this.room);
        if (!room || untrack(this.state) !== "CONNECTED") return;
        void this.republishMicrophone(room);
      },
    });
  }

  /**
   * Publish the microphone again with the current audio settings (stereo
   * and DTX are fixed when a track is published)
   */
  private async republishMicrophone(room: Room) {
    const music = this.#settings.highQualityAudio;
    Object.assign(
      (room.options.publishDefaults ??= {}),
      audioPublishFor(
        voiceBitrateFor(this.channel()?.server?.supercharge?.level),
        music,
      ),
    );
    Object.assign(
      (room.options.audioCaptureDefaults ??= {}),
      audioCaptureFor(this.#settings, music),
    );
    try {
      const track = this.getMicrophoneTrack()?.track;
      if (track) await room.localParticipant.unpublishTrack(track);
      await this.enableMicrophone(room);
    } catch (error) {
      this.onErr(error);
    }
  }

  /**
   * Join a voice channel
   * @param auth Token and node URL already issued (moves)
   * @param previousSession LiveKit session of this device before its
   *   connection dropped; the server refuses the rejoin when another tab or
   *   device took the seat meanwhile
   * @param options.video Turn the camera on once connected (accept with video)
   */
  async connect(
    channel: Channel,
    auth?: { url: string; token: string },
    previousSession?: string,
    retry = 0,
    options?: { video?: boolean },
  ): Promise<void> {
    // a room maker is never joined itself: it hands the member a room of
    // their own, and that room is joined and opened. Here, so every way of
    // joining (the channel list, a phone's join sheet, the channel page, the
    // header button) does the same.
    if (!auth && !previousSession && channel.isRoomMaker) {
      try {
        const room = await channel.makeRoom();
        this.onRoomMade?.(room);
        channel = room;
      } catch (error) {
        this.openModal({ type: "error2", error });
        return;
      }
    }

    // a rejoin after a network drop keeps what was on: the shared screen
    // (the same capture, shared again) and the camera. It used to come back
    // with both off, and the other side saw the share end at every blip.
    const carried = previousSession
      ? (takeShare(this.room()) ?? this.#takeCarried())
      : undefined;
    const cameraWasOn = !!previousSession && this.video();
    // a move to another node or a rejoin keeps the room's share cap when
    // the new answer does not say it again
    const sameRoom = this.channel()?.id === channel.id;
    const keptCap = sameRoom ? this.shareCap() : undefined;
    const keptBitrate = sameRoom ? this.shareBitrate() : undefined;
    const keptVoiceOnly = sameRoom ? this.voiceOnly() : false;
    const keptE2ee = sameRoom && this.callEncryption() !== "off";

    const ringing = previousSession ? ringState().outgoing : undefined;
    // a rejoin after a network drop is the same call: it keeps its start
    const callSince =
      previousSession && this.channel()?.id === channel.id
        ? this.connection()?.since
        : undefined;

    // a rejoin after a network drop is not a leave: no leave sound
    this.disconnect(!!previousSession);
    this.#carried = carried;
    if (ringing?.channelId === channel.id) restoreOutgoingRing(ringing);
    const attempt = ++this.#connectionAttempt;
    this.#setError();
    this.#setCanRejoin(true);

    void this.device.setWakeLocked().catch(() => undefined);

    const isPrivate =
      channel.type === "DirectMessage" || channel.type === "Group";
    /** The chat's group was seen here: no plain call, whatever the server says */
    const mustEncrypt = () =>
      isPrivate && e2eeOf(this.#client()).knowsEncrypted(channel.id);
    if (
      !encryptedCallsOffered(this.#client(), channel) &&
      (mustEncrypt() || keptE2ee)
    ) {
      this.#refuseE2eeCall("E2eeCallPlain");
      return;
    }

    // a chat known here to be encrypted (0029): refuse before the server is
    // asked, so nobody is rung for a call this device cannot encrypt. The
    // join answer is checked again below (a chat encrypted elsewhere).
    if (
      !auth &&
      !previousSession &&
      encryptedCallsOffered(this.#client(), channel) &&
      e2eeOf(this.#client()).isEncrypted(channel.id)
    ) {
      const refusal = this.#e2eeRefusal(canEncryptFrames());
      if (refusal) {
        this.#refuseE2eeCall(refusal);
        return;
      }
    }

    // the call carries the voice quality of the server's level; the call
    // bar shows the same number
    const voiceBitrate = voiceBitrateWhenSaving(
      saveData() && !this.#settings.highQualityAudio,
      voiceBitrateFor(channel.server?.supercharge?.level),
    );
    this.#setBitrate(
      callBitrate(voiceBitrate, this.#settings.highQualityAudio),
    );

    // the join token is asked for while LiveKit loads (it loads with the
    // first call, not with the app): one wait instead of two in a row
    const authRequest = auth
      ? Promise.resolve(auth)
      : this.#requestAuth(channel, previousSession);
    // handled where it is awaited; never an unhandled rejection
    authRequest.catch(() => undefined);

    let lk: VoiceRuntime;
    try {
      lk = this.#lk ??= await loadVoiceRuntime();
    } catch (error) {
      if (attempt === this.#connectionAttempt) this.onErr(error);
      return;
    }
    if (attempt !== this.#connectionAttempt) return;

    // an encrypted chat's call (0029): the server says so in the join answer,
    // and the room needs its encryption before it is made. Never a plain
    // call instead: no key, no join.
    let e2eeCall = false;
    if (encryptedCallsOffered(this.#client(), channel)) {
      try {
        e2eeCall = e2eeFlagOf(await authRequest) ?? keptE2ee;
        if (attempt !== this.#connectionAttempt) return;
        if (!e2eeCall && mustEncrypt()) {
          this.#refuseE2eeCall("E2eeCallPlain");
          return;
        }
      } catch {
        // the join answer failed: reported below, where it is awaited again
      }
      if (attempt !== this.#connectionAttempt) return;
    }
    let keys: InstanceType<VoiceRuntime["CallKeyProvider"]> | undefined;
    let firstKey: { key: CryptoKey; epoch: number } | undefined;
    if (e2eeCall) {
      try {
        const refusal = this.#e2eeRefusal(lk.isE2EESupported());
        if (refusal) throw JSON.stringify({ type: refusal });
        const e2ee = e2eeOf(this.#client());
        firstKey = await e2ee.callKey(channel.id).catch(() => {
          throw JSON.stringify({ type: "E2eeCallNotReady" });
        });
        keys = new lk.CallKeyProvider();
      } catch (error) {
        if (attempt !== this.#connectionAttempt) return;
        this.#refuseE2eeCall(error);
        return;
      }
    }

    const encryptionWorker = keys && lk.newE2eeWorker();
    /** The voice node's address, once the join token came */
    let joinedUrl: string | undefined;
    const room = new lk.Room({
      // frames encrypted on this device, decrypted on the listener's (0029)
      e2ee:
        keys && encryptionWorker
          ? { keyProvider: keys, worker: encryptionWorker }
          : undefined,
      // one peer connection for sending and receiving (/rtc/v1): fewer round
      // trips to join. The voice server (LiveKit 1.13) serves it; an older
      // server answers 404 and the client falls back to two connections.
      singlePeerConnection: true,
      // receive each video at the size it is shown, and none while hidden
      // or off screen; senders stop encoding layers nobody watches. Saves
      // bandwidth, CPU and battery in camera and screen share calls.
      adaptiveStream: true,
      dynacast: true,
      audioCaptureDefaults: audioCaptureFor(
        this.#settings,
        this.#settings.highQualityAudio,
      ),
      audioOutput: {
        deviceId: this.#settings.preferredAudioOutputDevice,
      },
      videoCaptureDefaults: {
        // TODO: Support higher resolutions based on limits
        resolution: lk.VideoPresets.h720.resolution,
        deviceId: this.#settings.preferredVideoDevice,
      },
      publishDefaults: {
        videoEncoding: lk.VideoPresets.h720.encoding,
        screenShareEncoding: lk.ScreenSharePresets.h720fps30.encoding,
        // Opus with DTX and RED; a supercharged server carries clearer
        // voice for everyone (see audioQuality.ts)
        ...audioPublishFor(voiceBitrate, this.#settings.highQualityAudio),
      },
    });

    // connect() runs from event handlers, outside any reactive owner: give
    // the track subscriptions their own root so disconnect() can dispose
    // them (they used to leak on every join)
    this.#disposeTracks?.();
    createRoot((dispose) => {
      this.#disposeTracks = dispose;
      const tracks = lk.useTracks(
        [
          { source: TrackSource.Camera, withPlaceholder: true },
          { source: TrackSource.ScreenShare, withPlaceholder: false },
        ],
        { room, onlySubscribed: false },
      );
      this.#call.setSource(tracks);
      this.#call.forgetEnded(() => this.#setShowBar(true));
    });

    // a part of the app that fails to load during the call must not reload
    // the page (that would drop the call)
    this.#releaseReloadHold?.();
    this.#releaseReloadHold = holdStaleReload();

    batch(() => {
      this.#setRoom(room);
      this.#setChannel(channel);
      this.#setState(previousSession ? "RECONNECTING" : "CONNECTING");
      this.#setVideo(false);
      this.#setScreenshare(false);
    });

    // the share ended without our buttons (the browser's Stop sharing,
    // the shared window closed, LiveKit dropping it): say so at once, so
    // the controls and everyone's view follow
    room.addListener(
      "localTrackUnpublished",
      (publication: { source?: string }) => {
        if (publication.source === TrackSource.ScreenShare)
          this.#setScreenshare(false);
      },
    );

    room.addListener("connected", () => {
      this.#droppedAt = undefined;
      this.#lostSession = undefined;
      this.#setState("CONNECTED");
      this.#setConnection({
        url: joinedUrl ?? "",
        since: callSince ?? Date.now(),
      });
      // settled before anyone shares (see probeSteadyShare)
      void probeSteadyShare();
      if (previousSession) this.showNotice("reconnected");
      void this.enableMicrophone(room);
      this.#watchNetwork(room);
      this.#watchAlone(room, channel);
      if (options?.video || cameraWasOn) void this.toggleCamera();
      const share = this.#takeCarried();
      if (share) void this.#resumeShare(room, share);
      // the first in an encrypted call renews the chat's keys: this call
      // gets a key no earlier call used (0029); everyone follows the commit
      if (keys && room.remoteParticipants.size === 0)
        void e2eeOf(this.#client())
          .renewForCall(channel.id)
          .catch((error) => console.warn("[rtc] call key not renewed", error));
      // a DM or group call nobody else is in yet rings the others (the
      // server rings them; this side plays the tone and ends the call when
      // nobody answers)
      if (!previousSession) {
        // ringing is extra: it must never break the join (an error thrown in
        // this listener would make room.connect fail)
        try {
          this.#ringOthers(room, channel);
        } catch (error) {
          console.warn("[rtc] could not start ringing", error);
        }
      }
      for (const p of room.remoteParticipants.values()) {
        const screenShareTrack = p.getTrackPublication(TrackSource.ScreenShare);
        if (screenShareTrack) {
          this.screenShareTracks.add(screenShareTrack.trackSid);
        }
      }
      this.sound.playSound("userJoinVoice");
    });

    room.addListener("disconnected", (reason) => {
      if (this.room() === room) {
        if (reason === lk.DisconnectReason.PARTICIPANT_REMOVED) {
          const channelId = this.channel()?.id;
          this.disconnect();
          // LiveKit removal can precede the application's move/token event.
          if (channelId) this.#recentRemoval = { channelId, at: Date.now() };
          return;
        }
        // the connection was lost (not a leave, a removal or a join from
        // another device): go back into the same room, as on Discord
        const session = room.localParticipant.sid;
        if (
          session &&
          lostConnection(
            reason === undefined ? undefined : lk.DisconnectReason[reason],
          )
        ) {
          void this.connect(channel, undefined, session);
          return;
        }
        // the same account joined from another tab or device: that one
        // has the seat now, a Rejoin here would only push it out
        this.#setCanRejoin(reason !== lk.DisconnectReason.DUPLICATE_IDENTITY);
        this.#setState("DISCONNECTED");
        this.device.releaseWakeLock();
      }
    });
    // LiveKit's own reconnect reuses the token of the original join: after a
    // network drop its resume can take over the session of a tab or device
    // the user joined from meanwhile (same identity), and a full rejoin
    // pushes that one out. Rejoin through join_call instead, with the session
    // this device had: the server refuses when the seat has moved on.
    const rejoin = () => {
      if (this.room() !== room) return;
      const session = room.localParticipant.sid;
      if (!session) return this.#setState("RECONNECTING");
      void this.connect(channel, undefined, session);
    };
    room.addListener("signalReconnecting", rejoin);
    room.addListener("reconnecting", rejoin);
    room.addListener("reconnected", () => {
      this.#setState("CONNECTED");
      this.showNotice("reconnected");
    });
    // an unplugged headset: the call moves to the system default and says
    // so; plugged in again, it moves back
    room.addListener("mediaDevicesChanged", () => {
      if (this.room() === room) void this.followDevices(room);
    });

    room.addListener("localTrackPublished", (pub) => {
      if (pub.audioTrack && pub.audioTrack.source === TrackSource.Microphone) {
        if (!pub.audioTrack.getProcessor()) {
          void pub.audioTrack
            .setProcessor(
              (this.voiceProcessor = new lk.VoiceProcessor(this.#settings)),
            )
            .catch((error: unknown) => {
              // the call ended while the filters were starting (the
              // connection is closed): nothing is lost
              if (this.room() === room && room.state === RoomState.Connected)
                console.warn("[rtc] voice filters not applied", error);
            });
        }
      }
    });

    room.addListener("participantConnected", () => {
      this.sound.playSound("userJoinVoice");
      this.#watchAlone(room, channel);
    });

    room.addListener("participantDisconnected", () => {
      this.sound.playSound("userLeaveVoice");
      this.#watchAlone(room, channel);
    });

    room.addListener("trackPublished", (pub) => {
      if (pub.source === TrackSource.ScreenShare) {
        pub.once("subscribed", (track) => {
          // Play the sound once playback starts, which might be quite a bit after subscription
          // as it starts paused for the screen share settings modal.
          track.once("videoPlaybackStarted", () => {
            this.sound.playSound("streamStart");
            if (track.sid) {
              this.screenShareTracks.add(track.sid);
            }
          });
        });
      }
    });

    // a screen share is watched at the quality it is sent at, not at the
    // size of its tile (cameras stay adaptive)
    room.addListener("trackSubscribed", (track, publication) => {
      if (publication.source !== "screen_share") return;
      void import("./shareWatch").then(({ watchShareAtChosenQuality }) =>
        watchShareAtChosenQuality(track, publication as never),
      );
    });

    room.addListener("trackUnpublished", (unpub) => {
      if (this.screenShareTracks.has(unpub.trackSid)) {
        this.sound.playSound("streamEnd");
        this.screenShareTracks.delete(unpub.trackSid);
      }
    });

    try {
      await this.#disconnecting;
      if (attempt !== this.#connectionAttempt) return;
      auth = await authRequest;
      if (attempt !== this.#connectionAttempt) return;
      if (!auth.token || !auth.url)
        throw new Error("Missing voice connection token");
      this.#setShareCap(shareCapOf(auth) ?? keptCap);
      this.#setShareBitrate(shareBitrateOf(auth) ?? keptBitrate);
      // each answer says it again: a listener let back to video gets it;
      // an answer that is silent about it (a node move) keeps the room's
      const flag = videoFlagOf(auth);
      this.#setVoiceOnly(flag === undefined ? keptVoiceOnly : !flag);
      assertAllowedServiceUrl(auth.url, "livekit joinCall url");
      // the chat was encrypted while the call was being joined: never in plain
      if (!keys && mustEncrypt())
        throw JSON.stringify({ type: "E2eeCallPlain" });
      joinedUrl = auth.url;
      if (keys && firstKey) {
        // the key before anything is published; then every new epoch's
        // (someone joined or left the chat, a call started)
        keys.use(firstKey.key, firstKey.epoch);
        await room.setE2EEEnabled(true);
        if (encryptionWorker)
          keepSendingEncrypted(room as unknown as OwnSide, encryptionWorker);
        takeDownPlainTracks(room as unknown as OwnSide, (source) =>
          this.#plainTrackTaken(room, source),
        );
        this.#stopCallKey?.();
        this.#stopCallKey = e2eeOf(this.#client()).watchCallKey(
          channel.id,
          firstKey.epoch,
          (next) => keys.use(next.key, next.epoch),
        );
        this.#watchCallEncryption(room);
      }
      // the microphone opens while the connection is made, so it can be
      // published the moment the room is joined
      this.#earlyMic = this.#captureEarly(lk, room);
      await room.connect(auth.url, auth.token, {
        autoSubscribe: false,
      });
    } catch (e) {
      console.warn("[rtc] join failed", e);
      this.#dropEarlyMic();
      if (attempt !== this.#connectionAttempt) return;
      room.removeAllListeners();
      await room.disconnect();
      // While the network is still coming back, keep trying (for ten
      // minutes, as Discord keeps a dropped call); a server refusal is final.
      const type = voiceErrorType(e);
      const refused =
        type === "AlreadyConnected" ||
        type === "VoiceRejoinRefused" ||
        type.startsWith("E2eeCall");
      if (previousSession && !refused) this.#droppedAt ??= Date.now();
      if (previousSession && !refused && keepsTrying(this.#droppedAt!)) {
        this.#setState("RECONNECTING");
        // wait, unless the network comes back first (see networkBack)
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, rejoinDelay(retry));
          this.#wake = () => {
            clearTimeout(timer);
            resolve();
          };
        });
        this.#wake = undefined;
        if (attempt !== this.#connectionAttempt) return;
        return this.connect(channel, undefined, previousSession, retry + 1);
      }
      this.#setCanRejoin(!refused);
      // given up while offline: the network coming back still takes the
      // call back into its room (see networkBack)
      this.#lostSession =
        previousSession && !refused ? previousSession : undefined;
      this.#droppedAt = undefined;
      this.#setState("DISCONNECTED");
      this.device.releaseWakeLock();
      this.onErr(e);
    }
  }

  /**
   * The node to join and a token for it. Move events already supply both,
   * so this never runs for them. With a single node there is nothing to
   * choose, so the health probe is skipped (one round trip less on every
   * join); room.connect reports an unreachable node anyway.
   */
  async #requestAuth(channel: Channel, previousSession?: string) {
    const nodes = this.config.features.livekit.nodes;
    for (const node of nodes) {
      assertAllowedServiceUrl(node.public_url, `livekit node ${node.name}`);
    }
    const selected =
      nodes.length === 1
        ? nodes[0].name
        : await Promise.any(
            nodes.map(async (node) => {
              const response = await fetch(livekitHealthUrl(node.public_url), {
                signal: AbortSignal.timeout(5000),
              });
              if (!response.ok) throw new Error("Voice node unavailable");
              return node.name;
            }),
          );
    return (
      previousSession
        ? await this.rejoinCall(channel, selected, previousSession)
        : await channel.joinCall(selected)
    ) as { url: string; token: string };
  }

  /**
   * Open the microphone while the room connects (voice activity only: push
   * to talk publishes a muted track on purpose, see enableMicrophone). A
   * failure here is not shown: enableMicrophone tries again the usual way.
   */
  #captureEarly(lk: VoiceRuntime, room: Room) {
    if (!this.microphone() || this.#settings.inputMode === "ptt") return;
    return lk
      .createLocalAudioTrack(room.options.audioCaptureDefaults)
      .catch(() => undefined);
  }

  #dropEarlyMic() {
    const early = this.#earlyMic;
    this.#earlyMic = undefined;
    void early?.then((track) => track?.stop());
  }

  /**
   * join_call for a device coming back from a network drop. A refusal from
   * the server (seat taken by another tab or device, moderator disconnect)
   * is final; network failures are retried by connect().
   */
  private async rejoinCall(
    channel: Channel,
    node: string,
    previousSession: string,
  ) {
    try {
      return (await this.#client().api.post(
        `/channels/${channel.id}/join_call`,
        {
          node,
          force_disconnect: true,
          previous_session: previousSession,
        },
      )) as { url: string; token: string };
    } catch (error) {
      const type = voiceErrorType(error);
      // fetch rejects with a TypeError while offline
      if (
        error instanceof TypeError ||
        type === "RateLimited" ||
        type === "AlreadyConnected"
      )
        throw error;
      throw JSON.stringify({ type: "VoiceRejoinRefused" });
    }
  }

  /**
   * Keep callEncryption() current: whether everyone's tracks, your own
   * included, are encrypted, and whether someone's keep failing to decrypt (0029)
   */
  #watchCallEncryption(room: Room) {
    const update = () => {
      if (this.room() !== room && this.room()) return;
      this.#setCallEncryption(
        callEncryptionOf(
          true,
          [room.localParticipant, ...room.remoteParticipants.values()],
          !!this.#decryptFailingSince &&
            Date.now() - this.#decryptFailingSince > DECRYPT_FAILING_MS,
        ),
      );
    };
    this.#setCallEncryption("on");
    for (const event of [
      "participantEncryptionStatusChanged",
      "participantConnected",
      "participantDisconnected",
      "trackPublished",
      "trackUnpublished",
      "localTrackPublished",
      "localTrackUnpublished",
    ] as const)
      room.on(event, update);
    room.on("encryptionError", () => {
      const now = Date.now();
      this.#decryptFailedAt = now;
      this.#decryptFailingSince ??= now;
      // a key change makes a moment of failures: only lasting ones count
      this.#decryptTimer ??= setInterval(() => {
        if (Date.now() - (this.#decryptFailedAt ?? 0) > DECRYPT_FAILING_MS) {
          this.#decryptFailingSince = undefined;
          clearInterval(this.#decryptTimer);
          this.#decryptTimer = undefined;
        }
        update();
      }, 1000);
    });
  }

  /** The server would not take a track of ours encrypted: it is out */
  #plainTrackTaken(room: Room, source: string | undefined) {
    if (this.room() !== room) return;
    if (source === TrackSource.Microphone) this.#settings.micOn = false;
    this.#setVideo(room.localParticipant.isCameraEnabled);
    this.#setScreenshare(room.localParticipant.isScreenShareEnabled);
    this.onErr({ type: "E2eeCallPlain" });
  }

  /** Start the caller's side of ringing when nobody else is in the call */
  #ringOthers(room: Room, channel: Channel) {
    if (channel.type !== "DirectMessage" && channel.type !== "Group") return;
    const self = this.#client().user?.id;
    const someoneThere =
      room.remoteParticipants.size > 0 ||
      [...channel.voiceParticipants.keys()].some((id) => id !== self);
    if (someoneThere) return;
    startOutgoingRing(
      channel.id,
      [...channel.recipientIds].filter((id) => id !== self),
    );
  }

  disconnect(quiet = false) {
    this.#recentRemoval = undefined;
    clearTimeout(this.#aloneTimer);
    this.#aloneTimer = undefined;
    // leaving (not the quiet disconnect of a rejoin) ends the drop too
    if (!quiet) {
      this.#droppedAt = undefined;
      this.#lostSession = undefined;
    }
    // a screen kept for a rejoin that did not happen is let go
    dropShare(this.#takeCarried());
    this.#releaseReloadHold?.();
    this.#releaseReloadHold = undefined;
    clearOutgoingRing();
    // a microphone opened for a join that did not happen closes again
    this.#dropEarlyMic();
    // notices belong to the call that ends here
    clearTimeout(this.#noticeTimer);
    this.#setNotice();
    this.#setShareCap(undefined);
    this.#setShareBitrate(undefined);
    this.#setVoiceOnly(false);
    this.#stopCallKey?.();
    this.#stopCallKey = undefined;
    clearInterval(this.#decryptTimer);
    this.#decryptTimer = undefined;
    this.#decryptFailedAt = this.#decryptFailingSince = undefined;
    this.#setCallEncryption("off");
    ++this.#connectionAttempt;
    this.device.releaseWakeLock();
    try {
      const room = this.room();
      if (!room) return;

      this.#stopNetworkWatch?.();
      this.#stopNetworkWatch = undefined;
      room.removeAllListeners();
      this.#disconnecting = room
        .disconnect()
        .catch((error) => this.onErr(error));

      // drop ourselves from the channel's roster right away instead of
      // waiting for the server's leave event to round-trip
      const channel = this.channel();
      const self = this.#client().user?.id;
      if (channel && self) channel.voiceParticipants.delete(self);

      batch(() => {
        this.#setState("READY");
        this.#setRoom();
        this.#setConnection();
        this.#setChannel();
        this.#setLayout();
        this.#call.setSource(() => []);
        this.#call.setFocus(undefined);
        this.#setShowBar(true);
      });
      this.#disposeTracks?.();
      this.#disposeTracks = undefined;

      this.screenShareTracks = new Set();

      if (!quiet) this.sound.playSound("userLeaveVoice");
    } catch (e) {
      this.onErr(e);
    }
  }

  async toggleDeafen(fromMute?: boolean) {
    try {
      const room = this.room();
      if (!room) throw "invalid state";
      if (room.state !== RoomState.Connected) return;
      this.#settings.deafen = !this.#settings.deafen;
      if (fromMute) {
        this.#settings.micOn = true;
      }
      await room.localParticipant.setMicrophoneEnabled(this.microphone());
      if (this.#settings.deafen) {
        this.sound.playSound("deafen");
      } else {
        this.sound.playSound("undeafen");
      }
    } catch (e) {
      this.onErr(e);
    }
  }

  /** Show a short notice next to the call status */
  showNotice(notice: CallNotice) {
    clearTimeout(this.#noticeTimer);
    this.#setNotice(notice);
    this.#noticeTimer = setTimeout(() => this.#setNotice(), NOTICE_MS);
  }

  /**
   * A DM or group call that only this account is still in ends after
   * ALONE_CALL_MS (the others left, or answered and then left); someone
   * joining again keeps it open. Server voice channels never end so.
   */
  #watchAlone(room: Room, channel: Channel) {
    if (this.room() !== room || !endsWhenAlone(channel.type)) return;
    if (room.remoteParticipants.size > 0) {
      clearTimeout(this.#aloneTimer);
      this.#aloneTimer = undefined;
      return;
    }
    this.#aloneTimer ??= setTimeout(() => {
      this.#aloneTimer = undefined;
      if (this.room() !== room || room.remoteParticipants.size > 0) return;
      this.disconnect();
      this.#setEndedAlone(Date.now());
    }, ALONE_CALL_MS);
  }

  /**
   * The browser is online again: try the next rejoin now instead of after
   * the rest of the wait
   */
  networkBack() {
    if (this.#wake) return this.#wake();
    // the call gave up while offline: back into the same room, with the
    // session it had (the server refuses if the seat moved on meanwhile)
    const channel = this.channel();
    const session = this.#lostSession;
    if (
      channel &&
      session &&
      this.state() === "DISCONNECTED" &&
      this.canRejoin()
    ) {
      this.#lostSession = undefined;
      void this.connect(channel, undefined, session);
    }
  }

  /** Join the same channel again after the call gave up reconnecting */
  rejoin() {
    const channel = this.channel();
    if (channel && this.state() === "DISCONNECTED" && this.canRejoin())
      void this.connect(channel);
  }

  /** Apply deviceFallback to the microphone and the speaker */
  private async followDevices(room: Room) {
    let devices: MediaDeviceInfo[];
    try {
      devices = await navigator.mediaDevices.enumerateDevices();
    } catch {
      return;
    }
    for (const kind of ["audioinput", "audiooutput"] as const) {
      const preferred =
        kind === "audioinput"
          ? this.#settings.preferredAudioInputDevice
          : this.#settings.preferredAudioOutputDevice;
      const { switchTo, notice } = deviceFallback({
        preferred,
        active: room.getActiveDevice(kind) ?? preferred,
        available: devices.filter((device) => device.kind === kind),
      });
      if (switchTo) {
        try {
          await room.switchActiveDevice(kind, switchTo);
        } catch (error) {
          console.warn("[rtc] could not switch device", error);
          continue;
        }
      }
      if (notice)
        this.showNotice(
          kind === "audioinput"
            ? notice === "fallback"
              ? "inputFallback"
              : "inputRestored"
            : notice === "fallback"
              ? "outputFallback"
              : "outputRestored",
        );
    }
  }

  /**
   * Push to talk: the key went down or up (or the window lost focus)
   */
  setPushToTalk(held: boolean) {
    this.#setPttHeld(held);
  }

  /**
   * Push to talk from other apps (desktop): the global combination was
   * pressed. A sound says which way it went, since the window may be hidden.
   */
  togglePushToTalkLatch() {
    const { latched, sound } = latchPress(this.pttLatched(), this.unmuted());
    this.#setPttLatched(latched);
    this.sound.playSound(sound);
  }

  /** Stop talking from other apps (leaving the call, leaving push to talk) */
  clearPushToTalkLatch() {
    this.#setPttLatched(false);
  }

  /** Push to mute: its key went down or up */
  setPushToMute(held: boolean) {
    this.#setMuteHeld(held);
  }

  /** What the desktop app says about hearing keys in games */
  setGameKeys(status: GameKeysStatus | undefined) {
    this.#setGameKeys(status);
  }

  /** A bound key was heard by the desktop app */
  noteGameKey(heard: GameKeyHeard | undefined) {
    this.#setGameKeyHeard(heard);
  }

  /** Voice settings start or end the key test */
  setGameKeyTest(on: boolean) {
    this.#setGameKeyTest(on);
  }

  /** What the desktop app answered when asked for the global combination */
  setGlobalPtt(state: GlobalPttState) {
    this.#setGlobalPtt(state);
  }

  async toggleMute() {
    if (this.#settings.deafen) {
      this.toggleDeafen(true);
      return;
    }
    try {
      const room = this.room();
      // not in a call yet: the choice is saved and used when joining
      if (!room || room.state !== RoomState.Connected) {
        this.#settings.micOn = !this.#settings.micOn;
        return;
      }
      if (!this.speakingPermission) return;
      // flip the saved choice, not the live track: with push to talk the
      // track is off between presses while the person is not muted
      this.#settings.micOn = !this.#settings.micOn;
      try {
        await room.localParticipant.setMicrophoneEnabled(this.microphone());
      } catch (error) {
        // refused by the browser, or no microphone there: nobody hears a
        // word, so the button must not say that they do
        this.#settings.micOn = false;
        throw error;
      }

      if (this.#settings.micOn) {
        this.sound.playSound("unmute");
      } else {
        this.sound.playSound("mute");
      }
    } catch (e) {
      this.onErr(e);
    }
  }

  async toggleCamera() {
    try {
      const room = this.room();
      if (!room) throw "invalid state";
      if (room.state !== RoomState.Connected) return;
      if (!this.videoPermission && !room.localParticipant.isCameraEnabled)
        return;
      const turningOn = !room.localParticipant.isCameraEnabled;
      // Save data: the camera is captured and sent at 360p (about a third of
      // the 720p default's bitrate); takes effect each time it is turned on
      const small = cameraSendWhenSaving(
        turningOn && saveData(),
        this.#lk?.VideoPresets.h360,
      );
      // the background effect starts with the camera, so not even the
      // first frame shows the room
      const processor = turningOn
        ? await this.#newCameraEffect(room)
        : undefined;
      if (processor === null) return;
      await room.localParticipant.setCameraEnabled(
        turningOn,
        processor ? { ...small?.capture, processor } : small?.capture,
        small?.publish,
      );
      if (turningOn) this.#cameraSmall = !!small;

      this.#setVideo(room.localParticipant.isCameraEnabled);
    } catch (e) {
      this.onErr(e);
    }
  }

  /**
   * Screen share qualities the plan and the server's level allow (720p 30
   * FPS always), tuned for what is shared
   * @param content Text and slides (sharp) or video and games (smooth)
   */
  getEnabledScreenShareQualities(
    content: ScreenShareContent = this.#settings.screenShareContent,
  ): Partial<Record<ScreenShareQualityName, ScreenShareQuality>> {
    return screenShareQualities(this.screenShareLimits(), content);
  }

  /** Resolution and frame rate the plan and the server's level allow */
  private screenShareLimits(): ScreenShareLimits {
    // Plus and a supercharged server raise resolution and frame rate
    const perks = levelPerks(this.channel()?.server?.supercharge?.level);
    const own = this.limits().video_resolution;
    const limit =
      perks &&
      own[0] !== 0 &&
      perks.video_resolution[0] * perks.video_resolution[1] > own[0] * own[1]
        ? perks.video_resolution
        : own;
    const fps = Math.max(
      activePlusLimits()?.video_framerate ?? 30,
      perks?.video_framerate ?? 30,
    );

    // the commentary room's cap comes last: never above it
    return capShareLimits(
      { resolution: [limit[0], limit[1]], framerate: fps },
      this.shareCap(),
      this.shareBitrate(),
    );
  }

  /** Set by VoiceContext: the settings streamer mode follows a share with */
  streamer?: { settings: Settings };

  async toggleScreenshare() {
    const run = () => this.#toggleScreenshare();
    // streamer mode on before the capture starts, off again if it failed
    // or was cancelled (the helper comes with the voice runtime)
    return this.#lk && this.streamer
      ? this.#lk.shareWithStreamerMode(
          this.streamer,
          this.screenshare(),
          run,
          this.screenshare,
        )
      : run();
  }

  async #toggleScreenshare() {
    const room = this.room();
    if (!room) throw "invalid state";
    if (room.state !== RoomState.Connected) return;
    if (!this.videoPermission && !room.localParticipant.isScreenShareEnabled)
      return;

    if (this.screenshare()) {
      await room.localParticipant.setScreenShareEnabled(false);

      this.#setScreenshare(room.localParticipant.isScreenShareEnabled);

      this.sound.playSound("streamEnd");
    } else {
      watchRetiredCodecs(room);
      const qualities = this.getEnabledScreenShareQualities();
      let screenPickerQualityName: ScreenShareQualityName | undefined;
      let screenPickerAudio: boolean | undefined;
      let screenPickerContent: ScreenShareContent | undefined;
      let screenPickerClosed = false;
      // the desktop app's own picker was shown (Windows, Linux, older macOS);
      // on macOS 15 and later the system's picker asks instead
      let screenPickerShown = false;

      // Register the modal on screen picker handler if it exists (once:
      // where the system's picker is used it never fires, and a second
      // registration would open two pickers later)
      if (
        window.native &&
        window.native.onceScreenPicker &&
        !this.#pickerWaiting
      ) {
        this.#pickerWaiting = true;
        window.native.onceScreenPicker((sources) => {
          this.#pickerWaiting = false;
          screenPickerShown = true;
          this.openModal({
            type: "screen_share_picker",
            onCancel: () => {
              screenPickerClosed = true;
              window.native.screenPickerCallback(-1, false);
            },
            callback: (
              idx: number,
              qualityName: ScreenShareQualityName,
              audio: boolean,
              content: ScreenShareContent,
            ) => {
              window.native.screenPickerCallback(idx, audio);
              screenPickerQualityName = qualityName;
              screenPickerAudio = audio;
              screenPickerContent = content;
            },
            sources: sources,
            qualities: Object.keys(qualities).map((k) => {
              const v = qualities[k as ScreenShareQualityName]!;
              return { name: k, fullName: v.fullName };
            }),
          });
        });
      }

      try {
        // Publish at the stored quality (the dialog's default), as large as
        // voice-ingress accepts for the plan: it removes users whose
        // published video is bigger. The chosen quality is applied right
        // after on every path (this used to start at 640×480 / 5 FPS and
        // stay there when the dialog was turned off).
        const startQuality = publishSafeQuality(
          resolveQuality(qualities, this.#settings.screenShareQuality),
          this.screenShareLimits().resolution,
        );
        setDisplayMediaCap(startQuality);
        this.#shareQuality = startQuality;
        const localTrack = await room.localParticipant
          .setScreenShareEnabled(
            true,
            captureOptions(startQuality, {
              autoGainControl: false,
              echoCancellation: false,
              noiseSuppression: false,
              voiceIsolation: false,
              restrictOwnAudio: true,
            }),
            publishOptions(startQuality, republishCodec(room)),
          )
          .finally(() => setDisplayMediaCap(undefined));

        const screenAudioTrack = room.localParticipant.getTrackPublication(
          TrackSource.ScreenShareAudio,
        );

        this.#setScreenshare(room.localParticipant.isScreenShareEnabled);

        if (localTrack) {
          // This event is only fired if the screen share is ended by closing the window being streamed.
          // This catches the ending and disables screen sharing on our side. If this weren't here,
          // livekit would still share stream audio after closing the window being streamed.
          localTrack.on("ended", () => {
            // stop, never toggle: LiveKit may have ended it already, and a
            // toggle would then start a new share
            if (this.screenshare()) void this.toggleScreenshare();
            const oldAudioTrack = room.localParticipant.getTrackPublication(
              TrackSource.ScreenShareAudio,
            );
            if (oldAudioTrack && oldAudioTrack.track) {
              room.localParticipant.unpublishTrack(oldAudioTrack.track);
            }
          });

          const callback = async (
            qualityName: ScreenShareQualityName | undefined,
            audio: boolean,
            content: ScreenShareContent,
          ) => {
            const quality = resolveQuality(
              this.getEnabledScreenShareQualities(content),
              qualityName,
            );

            if (localTrack.videoTrack) {
              try {
                await applyQuality(localTrack, quality);
                this.#shareQuality = quality;
              } catch (error) {
                // the capture keeps the size it started with
                console.warn("[rtc] screen share quality not applied", error);
              }
              if (!audio && screenAudioTrack?.track) {
                room.localParticipant.unpublishTrack(screenAudioTrack.track);
              }
              this.sound.playSound("streamStart");
            }
          };

          if (screenPickerQualityName) {
            callback(
              screenPickerQualityName,
              screenPickerAudio || false,
              screenPickerContent ?? this.#settings.screenShareContent,
            );
          } else if (window.native && !screenPickerShown) {
            // the system's own picker already asked what to share: it is
            // not asked again (people were asked twice); the saved choice
            // applies, and Settings › Voice changes it
            callback(
              this.#settings.screenShareQuality,
              this.#settings.screenShareAudio,
              this.#settings.screenShareContent,
            );
          } else if (this.#settings.screenShareQualityAsk) {
            // the dialog also asks what is shared, so it opens even when
            // the plan offers one size
            {
              localTrack.pauseUpstream();
              screenAudioTrack?.pauseUpstream();
              this.openModal({
                onCancel: async () => {
                  await room.localParticipant.setScreenShareEnabled(false);
                  this.#setScreenshare(
                    room.localParticipant.isScreenShareEnabled,
                  );
                },
                type: "screen_share_settings",
                trackReference: {
                  participant: room.localParticipant,
                  publication: localTrack,
                  source: TrackSource.ScreenShare,
                },
                qualities: Object.keys(qualities).map((k) => {
                  const v = qualities[k as ScreenShareQualityName]!;
                  return { name: k, fullName: v.fullName };
                }),
                audio: !!screenAudioTrack,
                callback: async (qualityName, audio, content) => {
                  // apply first so viewers never get frames of the old size
                  await callback(qualityName, audio, content);
                  localTrack.resumeUpstream();
                  if (audio) {
                    screenAudioTrack?.resumeUpstream();
                  }
                },
              });
            }
          } else {
            // "Don't ask again": use the saved choice (this path used to
            // keep the 640×480 / 5 FPS start-up capture for the whole share)
            callback(
              this.#settings.screenShareQuality,
              this.#settings.screenShareAudio,
              this.#settings.screenShareContent,
            );
          }
        }
      } catch (e) {
        // closing the picker without choosing is not an error
        this.#setScreenshare(room.localParticipant.isScreenShareEnabled);
        if (!screenPickerClosed && isCaptureBlocked(e))
          this.onErr({ type: "ScreenCaptureBlocked" });
        else if (!isShareCancelled(e, screenPickerClosed)) this.onErr(e);
      }
    }
  }

  /** The screen kept for a rejoin, once (the next one owns it) */
  #takeCarried() {
    const carried = this.#carried;
    this.#carried = undefined;
    return carried;
  }

  /**
   * The quality this device shares its screen at (as picked), while it
   * shares; for the call info
   */
  get shareQuality(): ScreenShareQuality | undefined {
    return this.screenshare() ? this.#shareQuality : undefined;
  }

  /** After a rejoin: the same screen, shared again in the new room */
  async #resumeShare(room: Room, share: CarriedShare) {
    try {
      const quality =
        this.#shareQuality ??
        publishSafeQuality(
          resolveQuality(
            this.getEnabledScreenShareQualities(),
            this.#settings.screenShareQuality,
          ),
          this.screenShareLimits().resolution,
        );
      const publication = await resumeShare(
        room,
        share,
        publishOptions(quality, republishCodec(room)),
      );
      if (!publication) return;
      if (this.room() !== room) {
        void room.localParticipant.unpublishTrack(publication.track!);
        return;
      }
      this.#setScreenshare(true);
      // stopped from the browser's own bar: stop here too
      publication.track?.on("ended", () => {
        if (this.room() === room && this.screenshare())
          void this.toggleScreenshare();
      });
    } catch (error) {
      dropShare(share);
      console.warn("[rtc] the shared screen could not be shared again", error);
    }
  }

  resetLayout() {
    this.#setLayout();
  }

  toggleLayout(type: VoiceLayout) {
    this.#setLayout((l) => (l === type ? undefined : type));
  }

  trackId(t: TrackReferenceOrPlaceholder) {
    return `${t.source}_${t.participant.sid}`;
  }

  toggleFocus(t?: TrackReferenceOrPlaceholder) {
    const id = t ? this.trackId(t) : undefined;
    this.#call.setFocus(
      this.focusId() === id || this.vidTracks().length < 2 ? undefined : id,
    );
  }

  isFocus(t: TrackReferenceOrPlaceholder) {
    return this.trackId(t) === this.focusId();
  }

  focusTrack() {
    const id = this.focusId();
    return id
      ? this.vidTracks().find((t) => this.trackId(t) === id)
      : undefined;
  }

  toggleShowBar() {
    this.#setShowBar((s) => !s);
  }

  getConnectedUser(userId: string) {
    return this.room()?.getParticipantByIdentity(userId);
  }

  showCard(channel: Channel) {
    return (
      channel.isVoice &&
      (this.channel()?.id === channel.id ||
        channel.type === "TextChannel" ||
        !!channel.voiceParticipants.size)
    );
  }

  getMicrophoneTrack(): LocalTrackPublication | undefined {
    const track = this.room()?.localParticipant.getTrackPublication(
      TrackSource.Microphone,
    );
    return track;
  }

  get listenPermission() {
    return !!this.channel()?.havePermission("Listen") && !this.serverDeafened;
  }

  /** Who may open their microphone on a stage (unset: nobody) */
  setStageGate(gate: (() => boolean) | undefined) {
    this.#setStageGate(() => gate);
  }

  get speakingPermission() {
    const channel = this.channel();
    return (
      !!channel?.havePermission("Speak") &&
      !this.serverMuted &&
      // on a stage only speakers talk (rtc/voiceExtras.ts sets the gate);
      // until it loads nobody opens a microphone
      (!channel.isStage || !!this.stageGate()?.())
    );
  }

  get ownMember() {
    const server = this.channel()?.serverId;
    const user = this.#client().user?.id;
    return server && user
      ? this.#client().serverMembers.getByKey({ server, user })
      : undefined;
  }

  acceptsMoveFrom(channelId: string) {
    return (
      this.channel()?.id === channelId ||
      (this.#recentRemoval?.channelId === channelId &&
        Date.now() - this.#recentRemoval.at < 15000)
    );
  }

  get serverMuted() {
    return this.ownMember?.canPublish === false;
  }
  get serverDeafened() {
    return this.ownMember?.canReceive === false;
  }
  get videoPermission() {
    return !!this.channel()?.havePermission("Video");
  }

  /** The camera background effect's code, loaded when first used */
  #effects?: Promise<typeof import("./cameraBackgroundEffect")>;
  /** Changes to the running camera's effect, one after the other */
  #effectQueue: Promise<void> = Promise.resolve();

  /** The background effect the person chose on this device, if any */
  #cameraEffect(): BackgroundEffect | undefined {
    return chosenBackgroundEffect(
      this.#settings.cameraBackground,
      this.#settings.cameraBackgroundImage,
    );
  }

  #loadEffects() {
    this.#effects ??= import("./cameraBackgroundEffect").catch((error) => {
      this.#effects = undefined;
      throw error;
    });
    return this.#effects;
  }

  /**
   * A processor for a camera about to start, or undefined when no effect
   * is chosen. Null: an effect is chosen but cannot run (its code did not
   * load, or this browser lacks WebGL 2), so the camera stays off rather
   * than showing the room; the notice and the settings say why.
   */
  async #newCameraEffect(room: Room) {
    const effect = untrack(() => this.#cameraEffect());
    if (!effect) return undefined;
    try {
      const fx = await this.#loadEffects();
      if (!fx.effectSupported()) throw new Error("not supported here");
      return new fx.CameraBackgroundEffect(effect, () =>
        this.#cameraEffectFailed(room),
      );
    } catch (error) {
      console.warn("[rtc] camera background not loaded", error);
      this.showNotice("cameraEffectFailed");
      return null;
    }
  }

  /**
   * The effect could not start: the camera has sent black so far; turn it
   * off and say why, instead of showing the room
   */
  #cameraEffectFailed(room: Room) {
    this.showNotice("cameraEffectFailed");
    queueMicrotask(() => {
      if (this.room() !== room) return;
      void room.localParticipant
        .setCameraEnabled(false)
        .catch(() => undefined)
        .finally(() => this.#setVideo(room.localParticipant.isCameraEnabled));
    });
  }

  /** Put the chosen effect on the running camera, change it or take it off */
  #applyCameraBackground(room: Room) {
    const run = async () => {
      const track = room.localParticipant.getTrackPublication(
        TrackSource.Camera,
      )?.videoTrack as LocalVideoTrack | undefined;
      if (!track || this.room() !== room) return;
      const effect = untrack(() => this.#cameraEffect());
      const current = track.getProcessor();
      if (!effect) {
        if (current?.name === CAMERA_EFFECT_NAME) await track.stopProcessor();
        return;
      }
      const fx = await this.#loadEffects();
      if (!fx.effectSupported()) return;
      if (current instanceof fx.CameraBackgroundEffect && !current.failed)
        await current.switchTo(effect);
      else
        await track.setProcessor(
          new fx.CameraBackgroundEffect(effect, () =>
            this.#cameraEffectFailed(room),
          ),
        );
    };
    this.#effectQueue = this.#effectQueue.then(run).catch((error) => {
      console.warn("[rtc] camera background not changed", error);
    });
    return this.#effectQueue;
  }

  /** Whether the running camera was last set to the saving size */
  #cameraSmall = false;
  /** The camera's bitrate caps before Save data lowered them */
  #cameraCaps?: (number | undefined)[];

  /**
   * Make the camera that is already sending match Save data: 360p while it
   * is on, the call's usual 720p when it is off. The capture is restarted at
   * the new size (the same published track, no new publication) and the
   * encoder's cap follows.
   */
  private async applyCameraSize(room: Room, saving: boolean) {
    const track = room.localParticipant.getTrackPublication(
      TrackSource.Camera,
    )?.track;
    const lk = this.#lk;
    if (!track || !lk || !("restartTrack" in track)) {
      // no camera running: the next one starts at the right size
      this.#cameraSmall = saving;
      return;
    }
    if (this.#cameraSmall === saving) return;
    this.#cameraSmall = saving;
    const preset = saving ? lk.VideoPresets.h360 : lk.VideoPresets.h720;
    try {
      await (track as LocalVideoTrack).restartTrack({
        resolution: preset.resolution,
      });
      const sender = track.sender;
      if (!sender) return;
      const parameters = sender.getParameters();
      const encodings = parameters.encodings ?? [];
      if (saving) {
        this.#cameraCaps = encodings.map((e) => e.maxBitrate);
        for (const e of encodings)
          e.maxBitrate = Math.min(
            e.maxBitrate ?? Infinity,
            lk.VideoPresets.h360.encoding.maxBitrate,
          );
      } else {
        encodings.forEach((e, i) => {
          const before = this.#cameraCaps?.[i];
          if (before !== undefined) e.maxBitrate = before;
        });
        this.#cameraCaps = undefined;
      }
      await sender.setParameters(parameters);
    } catch (error) {
      this.#cameraSmall = !saving;
      console.warn("[rtc] camera size not changed", error);
    }
  }

  /**
   * Cap the microphone's outgoing bitrate (new publications get it from the
   * room defaults; this updates one that is already sending)
   */
  private async applyVoiceBitrate(room: Room, bitrate: number) {
    const sender = room.localParticipant.getTrackPublication(
      TrackSource.Microphone,
    )?.track?.sender;
    if (!sender) return;
    // a weak connection sends lighter voice, whatever the call's rate is
    if (this.#networkBitrateCap)
      bitrate = Math.min(bitrate, this.#networkBitrateCap);
    try {
      const parameters = sender.getParameters();
      if (!parameters.encodings?.length) parameters.encodings = [{}];
      for (const encoding of parameters.encodings) {
        encoding.maxBitrate = bitrate;
      }
      await sender.setParameters(parameters);
    } catch {
      // the next join uses the new quality anyway
    }
  }

  /**
   * Step the call down on a weak connection and back up when it recovers
   * (only when the server turned it on: features.voice_weak_network)
   */
  #watchNetwork(room: Room) {
    this.#stopNetworkWatch?.();
    this.#stopNetworkWatch = undefined;
    const feature = (
      this.#client().configuration?.features as
        | {
            voice_weak_network?: { enabled?: boolean } & Partial<
              Parameters<typeof weakNetworkSettings>[0] & object
            >;
          }
        | undefined
    )?.voice_weak_network;
    if (!feature?.enabled) return;
    this.#stopNetworkWatch = watchWeakNetwork(room, {
      settings: weakNetworkSettings(feature),
      baseBitrate: () => this.bitrate(),
      music: () => this.#settings.highQualityAudio,
      setVoiceBitrate: (bitrate) => {
        this.#networkBitrateCap =
          bitrate < this.bitrate() ? bitrate : undefined;
        void this.applyVoiceBitrate(room, this.bitrate());
      },
      onLevel: (level) => {
        if (level === "good") this.#networkBitrateCap = undefined;
        this.#setNetwork(level);
      },
    });
  }

  private async enableMicrophone(room: Room) {
    // push to talk: publish the microphone already muted, so the first
    // press only unmutes it and no word is cut off; nothing is sent
    // before the key goes down
    if (
      this.unmuted() &&
      !this.microphone() &&
      this.#settings.inputMode === "ptt"
    ) {
      try {
        const track = await this.#lk!.createLocalAudioTrack(
          room.options.audioCaptureDefaults,
        );
        await track.mute();
        await room.localParticipant.publishTrack(track, {
          source: TrackSource.Microphone,
        });
        // the key may have gone down while publishing
        if (this.microphone())
          await room.localParticipant.setMicrophoneEnabled(true);
        await this.applyVoiceBitrate(room, this.bitrate());
      } catch (error) {
        // the first press opens the microphone the usual way instead
        if (!isMissingDevice(error)) this.onErr(error);
      }
      return;
    }

    if (!this.microphone()) {
      this.#dropEarlyMic();
      return;
    }

    // opened while connecting: publish it as it is
    const early = await this.#earlyMic;
    if (early && this.room() === room && this.microphone()) {
      try {
        await room.localParticipant.publishTrack(early, {
          source: TrackSource.Microphone,
        });
        this.#earlyMic = undefined;
        this.#settings.micOn = true;
        // muted or moderated while it was published: follow that now
        if (!this.microphone())
          await room.localParticipant.setMicrophoneEnabled(false);
        await this.applyVoiceBitrate(room, this.bitrate());
        return;
      } catch (error) {
        console.warn("[rtc] early microphone not published", error);
        early.stop();
      }
    } else early?.stop();
    this.#earlyMic = undefined;

    try {
      const track = await room.localParticipant.setMicrophoneEnabled(true);
      this.#settings.micOn = track != null;
      if (track) await this.applyVoiceBitrate(room, this.bitrate());
      return;
    } catch (error) {
      if (!isMissingDevice(error)) {
        this.#settings.micOn = false;
        this.onErr(error);
        return;
      }
    }

    this.#settings.preferredAudioInputDevice = undefined;
    try {
      await room.switchActiveDevice("audioinput", "default");
      const track = await room.localParticipant.setMicrophoneEnabled(true);
      this.#settings.micOn = track != null;
    } catch (error) {
      this.#settings.micOn = false;
      this.onErr(error);
    }
  }

  /**
   * Why this device cannot join an encrypted call (0029), if it cannot: a
   * browser without frame encryption, or encryption locked (the unlock
   * window opens, so one step joins after)
   */
  #e2eeRefusal(
    supported: boolean,
  ): "E2eeCallUnsupported" | "E2eeCallLocked" | undefined {
    if (!supported) return "E2eeCallUnsupported";
    const e2ee = e2eeOf(this.#client());
    if (e2ee.status() !== "unlocked") {
      this.openModal({ type: "e2ee_unlock", e2ee });
      return "E2eeCallLocked";
    }
    return undefined;
  }

  /**
   * An encrypted call not joined: said where the call would show, and, as a
   * DM or group call has no card to say it on, in a window too (not when
   * locked: the unlock window is already open)
   */
  #refuseE2eeCall(error: unknown) {
    if (typeof error === "string" && !error.startsWith("{"))
      error = JSON.stringify({ type: error });
    this.#setCanRejoin(true);
    this.#setState("DISCONNECTED");
    this.device.releaseWakeLock();
    this.onErr(error);
    if (!String(error).includes("E2eeCallLocked"))
      this.openModal({
        type: "error2",
        error: translatedError(this.#errorMessage(error) ?? ""),
      });
  }

  private onErr(e: unknown) {
    this.#setError(this.#errorMessage(e));
  }
}

const voiceContext = createContext<Voice>(null as unknown as Voice);

/**
 * Mount global voice context and room audio manager
 */
export function VoiceContext(props: { children: JSX.Element }) {
  const state = useState();
  const modals = useModals();
  const sound = useSound();
  const device = useDevice();
  const voice = new Voice(state.voice, modals, sound, device);
  const client = useClient();
  const navigate = useNavigate();
  const location = useLocation();
  // a room maker made a room for this user: show it
  voice.onRoomMade = (room) =>
    navigate(`/server/${room.serverId}/channel/${room.id}`);

  // App-wide shortcuts (listed in Ctrl+/) and push to talk. Physical keys,
  // so they match on every keyboard layout.
  const mac = devicePlatform();
  const inCall = () => voice.state() === "CONNECTED";
  // push to talk is open while the key is held in this window or heard by
  // the desktop app, and for the release delay after it is let go
  const talkGate = createTalkGate(
    (open) => voice.setPushToTalk(open),
    () => state.voice.pttReleaseDelay,
  );
  const onKeyDown = (event: KeyboardEvent) => {
    const shortcut = matchGlobalShortcut(event, mac);
    if (shortcut === "open_shortcuts") {
      event.preventDefault();
      if (!event.repeat)
        modals.openModal({
          type: "settings",
          config: "user",
          initialPage: "keybinds",
        });
      return;
    }
    if (shortcut === "open_quick_switcher") {
      // heard before the message box, so Ctrl+K works while typing too
      event.preventDefault();
      if (!event.repeat && !modals.isOpen())
        modals.openModal({ type: "quick_switcher" });
      return;
    }
    if (shortcut === "toggle_streamer") {
      event.preventDefault();
      if (!event.repeat)
        state.settings.streamerMode = !state.settings.streamerMode;
      return;
    }
    if (shortcut === "save_clip") {
      // only in a call; the capture code listens while clips are on
      if (!inCall()) return;
      event.preventDefault();
      if (!event.repeat) window.dispatchEvent(new Event("zrzur:save-clip"));
      return;
    }
    if (shortcut === "leave_call") {
      // only while connected; three keys, so it never happens by accident,
      // and joining again is one click
      if (!inCall()) return;
      event.preventDefault();
      if (!event.repeat) voice.disconnect();
      return;
    }
    if (shortcut === "toggle_soundboard") {
      // in a server call, for those who may play sounds
      const channel = voice.channel();
      if (
        !inCall() ||
        !channel?.server ||
        !channel.havePermission("UseSoundboard")
      )
        return;
      event.preventDefault();
      if (!event.repeat) setSoundboardOpen(!soundboardOpen());
      return;
    }
    if (shortcut) {
      // outside a call the browser keeps its own meaning for these keys
      if (!inCall()) return;
      event.preventDefault();
      if (event.repeat) return;
      if (shortcut === "toggle_mute") void voice.toggleMute();
      else void voice.toggleDeafen();
      return;
    }
    if (
      inCall() &&
      !shortcutsPaused() &&
      state.voice.inputMode === "ptt" &&
      event.code === state.voice.pttKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !isTypingTarget(event.target)
    ) {
      // also on repeats, so a held Space never scrolls the page
      event.preventDefault();
      talkGate.down("window");
    }
  };
  const onKeyUp = (event: KeyboardEvent) => {
    if (event.code === state.voice.pttKey) talkGate.up("window");
  };
  // a key released in another window never reaches this page: let go of
  // it (the desktop app hears the key itself and holds on its own)
  const release = () => talkGate.up("window");
  const onVisibility = () => document.hidden && release();
  const onOnline = () => voice.networkBack();
  window.addEventListener("online", onOnline);
  window.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("keyup", onKeyUp, true);
  window.addEventListener("blur", release);
  document.addEventListener("visibilitychange", onVisibility);
  onCleanup(() => {
    window.removeEventListener("online", onOnline);
    window.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("keyup", onKeyUp, true);
    window.removeEventListener("blur", release);
    document.removeEventListener("visibilitychange", onVisibility);
  });
  createEffect(() => {
    if (!inCall() || state.voice.inputMode !== "ptt") {
      talkGate.reset();
      voice.clearPushToTalkLatch();
    }
    if (!inCall()) voice.setPushToMute(false);
  });

  // Desktop app: the person's binds are heard while a game or another app
  // is in front (rtc/gameKeysWiring.ts, loaded only inside the desktop app)
  const gameKeysBridge = (
    window as unknown as { native?: { globalKeys?: unknown } }
  ).native?.globalKeys;
  if (gameKeysBridge) {
    const owner = getOwner();
    void import("./gameKeysWiring").then((wiring) =>
      runWithOwner(owner, () =>
        wiring.wireGameKeys({ voice, state, talkGate, inCall }),
      ),
    );
  }
  /** Whether the desktop app hears the push-to-talk key itself */
  const heardInGames = () => {
    const status = voice.gameKeys()?.state;
    return state.voice.gameKeys && (status === "ready" || status === "on");
  };

  // streamer mode on while sharing the screen, if the person asked for it
  // (toggleScreenshare); off again when sharing stops, unless they turned
  // it on themselves
  voice.streamer = state;
  // a share that ended later (window closed, quality dialog cancelled)
  createEffect(
    on(voice.screenshare, (sharing) => {
      if (!sharing && state.settings.getValue(BY_SHARE))
        state.settings.streamerMode = false;
    }),
  );

  // Desktop app: Ctrl+Shift (⌘⇧) with the push-to-talk key works from other
  // apps too, as a toggle. Held only during a push-to-talk call, so the
  // combination stays free for other apps the rest of the time. Browsers
  // keep the in-window key and stop talking when the window loses focus.
  const desktopPtt = desktopPushToTalk();
  if (desktopPtt) {
    const stopListening = desktopPtt.onToggle(() => {
      if (inCall() && state.voice.inputMode === "ptt")
        voice.togglePushToTalkLatch();
    });
    onCleanup(() => stopListening());
    createEffect(() => {
      const key = state.voice.pttKey;
      // tracked: the person's shortcuts decide which keys are free
      state.keybinds.table();
      if (
        !inCall() ||
        state.voice.inputMode !== "ptt" ||
        // off until the person turns "Talk from other apps" on
        !state.voice.globalTalk ||
        // the key itself is heard in other apps: no combination is taken
        heardInGames()
      ) {
        voice.setGlobalPtt("off");
        return;
      }
      let current = true;
      onCleanup(() => {
        current = false;
        desktopPtt.unregister();
      });
      // the key check comes with the voice runtime (loaded for the call),
      // never for keys other apps need with Ctrl+Shift or Zrzur's own
      void loadVoiceRuntime().then((runtime) => {
        if (!current) return;
        if (!runtime.globalTalkAllowed(key)) return voice.setGlobalPtt("off");
        void desktopPtt
          .register(key)
          .catch(() => false)
          .then(
            (ok) => current && voice.setGlobalPtt(ok ? "on" : "unavailable"),
          );
      });
    });
  }
  createEffect(() => {
    const instance = client();
    const onMove = (move: {
      node: string;
      from: string;
      to: string;
      token: string;
    }) => {
      if (!voice.acceptsMoveFrom(move.from)) return;
      const channel = instance.channels.get(move.to);
      const node = instance.configuration?.features.livekit.nodes.find(
        (node) => node.name === move.node,
      );
      if (!channel || !node || !move.token) {
        voice.disconnect();
        modals.openModal({
          type: "error2",
          // the reader's language: it was the only English error here
          error: translatedError(
            t`You were moved to another voice channel, but it couldn't be opened. Join it again yourself.`,
            new Error(
              "Voice move is missing a destination, node or new token.",
            ),
          ),
        });
        return;
      }
      void voice.connect(channel, { url: node.public_url, token: move.token });
      // Like Discord, a move only follows into the new room when the user
      // was looking at the old one; any other page stays open.
      if (location.pathname.includes(move.from)) navigate(channel.path);
    };
    const onLeave = (channelId: string, userId: string) => {
      // Roster leave events have no session identifier. An old session's leave
      // may arrive after a same-channel rejoin, or while LiveKit is still
      // reconnecting this one after a network drop (the replaced session
      // leaves); LiveKit owns active media state, so only a room it already
      // gave up on is cleared here.
      if (
        userId === instance.user?.id &&
        voice.channel()?.id === channelId &&
        voice.state() !== "RECONNECTING" &&
        (voice.room()?.state ?? RoomState.Disconnected) ===
          RoomState.Disconnected
      )
        voice.disconnect();
    };
    instance.on("userMoveVoiceChannel", onMove);
    instance.on("voiceChannelLeave", onLeave);
    onCleanup(() => {
      instance.off("userMoveVoiceChannel", onMove);
      instance.off("voiceChannelLeave", onLeave);
    });
  });

  onCleanup(() => voice.disconnect());

  // A reload during a call goes back into the same room, as on Discord
  // (reloadRejoin.ts). LiveKit leaves the room on beforeunload: this listener
  // is added first, so it still sees the call.
  const keepCall = () => {
    const channel = voice.channel();
    const session = voice.room()?.localParticipant.sid;
    const state = voice.state();
    if (channel && session && state !== "DISCONNECTED" && state !== "READY")
      keepForReload({ channelId: channel.id, session });
  };
  window.addEventListener("beforeunload", keepCall);
  window.addEventListener("pagehide", keepCall);
  onCleanup(() => {
    window.removeEventListener("beforeunload", keepCall);
    window.removeEventListener("pagehide", keepCall);
  });
  createEffect(
    on(
      () => client()?.ready(),
      (ready) => {
        if (!ready) return;
        const call = takeReload();
        // nothing joined yet on this page ("READY"), nor left
        const state = voice.state();
        if (
          !call ||
          voice.channel() ||
          (state !== "READY" && state !== "DISCONNECTED")
        )
          return;
        const channel = client().channels.get(call.channelId);
        if (channel) void voice.connect(channel, undefined, call.session);
      },
    ),
  );

  // Signed out (by the person, by another device, or an expired session):
  // the call ends with it. It used to stay connected, with its card still
  // floating over the sign-in page.
  const lifecycle = useClientLifecycle();
  createEffect(
    on(
      () => lifecycle?.isLoggedIn(),
      (loggedIn) => {
        if (loggedIn === false) voice.disconnect(true);
      },
      { defer: true },
    ),
  );

  // DM and group calls ring here: a small listener from the start, the
  // card and its sounds only when a call rings
  createEffect(() => followRinging(client()));

  return (
    <voiceContext.Provider value={voice}>
      <VoiceCallCardContext>{props.children}</VoiceCallCardContext>
      {/* its own mount node: an overlay, and it appears in the same tick as
          the call card (sharing this list of children broke Solid's insert) */}
      <Portal>
        <Show when={ringState().incoming.length || ringState().outgoing}>
          <CallRinging />
        </Show>
      </Portal>
      <InRoom>
        <RoomAudio />
      </InRoom>
    </voiceContext.Provider>
  );
}

export const useVoice = () => useContext(voiceContext);
