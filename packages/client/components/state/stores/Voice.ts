import { type VoiceInputMode, pttKeyAllowed } from "../../keybinds/shortcuts";

import {
  CAMERA_BACKGROUND_MODES,
  type CameraBackgroundImage,
  type CameraBackgroundMode,
  DEFAULT_BACKGROUND_IMAGE,
  isBackgroundImage,
} from "../../rtc/cameraBackground";
import {
  DEFAULT_THRESHOLD_DB,
  clampThreshold,
} from "../../rtc/voiceGateLimits";

import { State } from "..";

import { AbstractStore } from ".";

/**
 * Possible noise suppresion states. Browser is browser noise suppresion and enhanced is machine learning suppression via RNNoise.
 */
export type GameKeyAction = "talk" | "mute" | "toggleMute" | "toggleDeafen";
const GAME_KEY_ACTIONS: GameKeyAction[] = [
  "talk",
  "mute",
  "toggleMute",
  "toggleDeafen",
];

/**
 * "enhanced" is RNNoise on the device, "deepfilter" DeepFilterNet 3 on the
 * device (see rtc/noiseFilter.ts), "browser" the browser's own.
 */
export type NoiseSuppresionState =
  | "disabled"
  | "browser"
  | "enhanced"
  | "deepfilter";

/** How hard Enhanced noise suppression works */
export type NoiseStrength = "standard" | "strong";

const NoiseSuppresionStates: NoiseSuppresionState[] = [
  "disabled",
  "browser",
  "enhanced",
  "deepfilter",
];

/**
 * Screen share size and frame rate (see rtc/screenShare.ts); 60 FPS only
 * where the plan or the server's level allow it
 */
export type ScreenShareQualityName = "720p30" | "1080p30" | "1080p60";

/**
 * Array of available screen share quality names.
 */
export const ScreenShareQualityNames: ScreenShareQualityName[] = [
  "720p30",
  "1080p30",
  "1080p60",
];

/** What is shared: text and slides (sharp) or video and games (smooth) */
export type ScreenShareContent = "detail" | "motion";

/** Qualities saved before 2026-11-09, as the new size and content */
const LEGACY_QUALITIES: Record<
  string,
  [ScreenShareQualityName, ScreenShareContent]
> = {
  low: ["720p30", "detail"],
  high: ["1080p30", "detail"],
  text: ["1080p30", "detail"],
  motion: ["1080p60", "motion"],
};

/** Per-person and per-stream volume: 0 to 300 %, anything else is 100 % */
function clampVolume(volume: number) {
  if (!Number.isFinite(volume)) return 1;
  return Math.min(3, Math.max(0, volume));
}

export interface TypeVoice {
  preferredAudioInputDevice?: string;
  preferredAudioOutputDevice?: string;
  preferredVideoDevice?: string;

  /**
   * Camera background: off, blurred or a picture (rtc/cameraBackground.ts).
   * On this device only, like the camera itself; the person's own picture
   * is kept in local storage, not here.
   */
  cameraBackground: CameraBackgroundMode;
  /** The picture, when cameraBackground is "image" */
  cameraBackgroundImage: CameraBackgroundImage;

  echoCancellation: boolean;
  noiseSupression: NoiseSuppresionState;
  autoGainControl: boolean;

  screenShareQuality: ScreenShareQualityName;
  screenShareContent: ScreenShareContent;
  /**
   * Set once the person chose what they share, after 2026-11-27: before,
   * "Text and slides" was preselected and saved with every share, and its
   * screencast mode held many shares at a few frames a second
   */
  screenShareContentChosen?: boolean;
  noiseStrength: NoiseStrength;
  screenShareQualityAsk: boolean;
  screenShareAudio: boolean;

  inputVolume: number;
  outputVolume: number;
  deafen: boolean;
  micOn: boolean;

  /** Voice activity (mic always open) or push to talk */
  inputMode: VoiceInputMode;
  /** Physical key (`KeyboardEvent.code`) held to talk */
  pttKey: string;
  /**
   * Desktop app: Ctrl/Cmd+Shift with the push-to-talk key turns talking on
   * and off from other apps. Off until the person turns it on.
   */
  globalTalk: boolean;

  /**
   * Desktop app: hear the binds below while a game or another app is in
   * front. On this device only (keys and mouse buttons differ per device).
   */
  gameKeys: boolean;
  /**
   * Binds that work in games, as text ("Mouse4", "Ctrl+Shift+KeyM"; see
   * rtc/gameKeys.ts): talk and mute while held, toggleMute, toggleDeafen.
   * Without `talk`, the push-to-talk key is used.
   */
  gameBinds: Partial<Record<GameKeyAction, string>>;
  /** Push to talk: how long the microphone stays open after the key is let go (ms) */
  pttReleaseDelay: number;

  /**
   * Voice activity: let Zrzur pick the input sensitivity (true) or use
   * `inputThreshold`. Stored on this device only (the store is not synced),
   * because every microphone and room needs its own value.
   */
  inputSensitivityAuto: boolean;
  /** Manual input sensitivity: level in dBFS (-80 to 0) the voice must reach */
  inputThreshold: number;

  /**
   * High quality audio for music: 128 kbps stereo, every voice treatment
   * off (see rtc/audioQuality.ts)
   */
  highQualityAudio: boolean;

  userVolumes: Record<string, number>;
  userMutes: Record<string, boolean>;

  screenShareVolumes: Record<string, number>;
  screenShareMutes: Record<string, boolean>;
}

/**
 * Handles enabling and disabling client experiments.
 */
export class Voice extends AbstractStore<"voice", TypeVoice> {
  /**
   * Construct store
   * @param state State
   */
  constructor(state: State) {
    super(state, "voice");
  }

  /**
   * Hydrate external context
   */
  hydrate(): void {
    /** nothing needs to be done */
  }

  /**
   * Generate default values
   */
  default(): TypeVoice {
    return {
      cameraBackground: "off",
      cameraBackgroundImage: DEFAULT_BACKGROUND_IMAGE,
      echoCancellation: true,
      noiseSupression: "enhanced",
      autoGainControl: true,
      screenShareQuality: "720p30",
      // smooth by default (30 FPS held, like other chat apps)
      screenShareContent: "motion",
      noiseStrength: "standard",
      screenShareQualityAsk: true,
      screenShareAudio: true,
      inputVolume: 1.0,
      outputVolume: 1.0,
      deafen: false,
      micOn: true,
      inputMode: "voice",
      pttKey: "Backquote",
      globalTalk: false,
      gameKeys: true,
      gameBinds: {},
      pttReleaseDelay: 200,
      inputSensitivityAuto: true,
      inputThreshold: DEFAULT_THRESHOLD_DB,
      highQualityAudio: false,
      userVolumes: {},
      userMutes: {},
      screenShareVolumes: {},
      screenShareMutes: {},
    };
  }

  /**
   * Validate the given data to see if it is compliant and return a compliant object
   */
  clean(input: Partial<TypeVoice>): TypeVoice {
    const data = this.default();

    if (typeof input.preferredAudioInputDevice === "string") {
      data.preferredAudioInputDevice = input.preferredAudioInputDevice;
    }

    if (typeof input.preferredAudioOutputDevice === "string") {
      data.preferredAudioOutputDevice = input.preferredAudioOutputDevice;
    }

    if (typeof input.preferredVideoDevice === "string") {
      data.preferredVideoDevice = input.preferredVideoDevice;
    }

    if (
      input.cameraBackground &&
      CAMERA_BACKGROUND_MODES.includes(input.cameraBackground)
    ) {
      data.cameraBackground = input.cameraBackground;
    }

    if (isBackgroundImage(input.cameraBackgroundImage)) {
      data.cameraBackgroundImage = input.cameraBackgroundImage;
    }

    if (typeof input.echoCancellation === "boolean") {
      data.echoCancellation = input.echoCancellation;
    }

    // migrate legacy noise suppression to new suppression state
    if ((input.noiseSupression as unknown) === "true") {
      data.noiseSupression = "enhanced";
    } else if ((input.noiseSupression as unknown) === "false") {
      data.noiseSupression = "disabled";
    } else if (
      input.noiseSupression &&
      NoiseSuppresionStates.includes(input.noiseSupression)
    ) {
      data.noiseSupression = input.noiseSupression;
    }

    if (typeof input.autoGainControl === "boolean") {
      data.autoGainControl = input.autoGainControl;
    }

    if (
      input.screenShareQuality &&
      ScreenShareQualityNames.includes(input.screenShareQuality)
    ) {
      data.screenShareQuality = input.screenShareQuality;
    } else if (
      typeof input.screenShareQuality === "string" &&
      LEGACY_QUALITIES[input.screenShareQuality]
    ) {
      [data.screenShareQuality, data.screenShareContent] =
        LEGACY_QUALITIES[input.screenShareQuality];
    }

    // a choice saved before it was a real choice becomes the smooth default
    if (
      input.screenShareContentChosen === true &&
      (input.screenShareContent === "detail" ||
        input.screenShareContent === "motion")
    ) {
      data.screenShareContent = input.screenShareContent;
      data.screenShareContentChosen = true;
    }

    if (
      input.noiseStrength === "standard" ||
      input.noiseStrength === "strong"
    ) {
      data.noiseStrength = input.noiseStrength;
    }

    if (typeof input.screenShareQualityAsk === "boolean") {
      data.screenShareQualityAsk = input.screenShareQualityAsk;
    }

    if (typeof input.screenShareAudio === "boolean") {
      data.screenShareAudio = input.screenShareAudio;
    }

    if (typeof input.inputVolume === "number") {
      data.inputVolume = input.inputVolume;
    }

    if (typeof input.outputVolume === "number") {
      data.outputVolume = input.outputVolume;
    }

    if (typeof input.deafen === "boolean") {
      data.deafen = input.deafen;
    }

    if (typeof input.micOn === "boolean") {
      data.micOn = input.micOn;
    }

    if (input.inputMode === "voice" || input.inputMode === "ptt") {
      data.inputMode = input.inputMode;
    }

    if (typeof input.pttKey === "string" && pttKeyAllowed(input.pttKey)) {
      data.pttKey = input.pttKey;
    }

    if (typeof input.globalTalk === "boolean") {
      data.globalTalk = input.globalTalk;
    }

    if (typeof input.gameKeys === "boolean") {
      data.gameKeys = input.gameKeys;
    }

    // only the shape here; each bind is checked where it is used
    // (rtc/gameKeys.ts), so the rules stay out of the first download
    if (input.gameBinds && typeof input.gameBinds === "object") {
      data.gameBinds = {};
      for (const action of GAME_KEY_ACTIONS) {
        const bind = input.gameBinds[action];
        if (typeof bind === "string" && bind.length <= 64)
          data.gameBinds[action] = bind;
      }
    }

    if (
      typeof input.pttReleaseDelay === "number" &&
      input.pttReleaseDelay >= 0 &&
      input.pttReleaseDelay <= 2000
    ) {
      data.pttReleaseDelay = Math.round(input.pttReleaseDelay);
    }

    if (typeof input.inputSensitivityAuto === "boolean") {
      data.inputSensitivityAuto = input.inputSensitivityAuto;
    }

    if (typeof input.inputThreshold === "number") {
      data.inputThreshold = clampThreshold(input.inputThreshold);
    }

    if (typeof input.highQualityAudio === "boolean") {
      data.highQualityAudio = input.highQualityAudio;
    }

    if (typeof input.userVolumes === "object") {
      Object.entries(input.userVolumes)
        .filter(
          ([userId, volume]) =>
            typeof userId === "string" && typeof volume === "number",
        )
        .forEach(([k, v]) => (data.userVolumes[k] = v));
    }

    if (typeof input.userMutes === "object") {
      Object.entries(input.userMutes)
        .filter(
          ([userId, muted]) => typeof userId === "string" && muted === true,
        )
        .forEach(([k, v]) => (data.userMutes[k] = v));
    }

    if (typeof input.screenShareVolumes === "object") {
      Object.entries(input.screenShareVolumes)
        .filter(
          ([userId, volume]) =>
            typeof userId === "string" && typeof volume === "number",
        )
        .forEach(([k, v]) => (data.screenShareVolumes[k] = v));
    }

    if (typeof input.screenShareMutes === "object") {
      Object.entries(input.screenShareMutes)
        .filter(
          ([userId, muted]) =>
            typeof userId === "string" && typeof muted === "boolean",
        )
        .forEach(([k, v]) => (data.screenShareMutes[k] = v));
    }

    return data;
  }

  /**
   * Set a user's volume
   * @param userId User ID
   * @param volume Volume
   */
  setUserVolume(userId: string, volume: number) {
    this.set("userVolumes", userId, clampVolume(volume));
  }

  /**
   * Get a user's volume
   * @param userId User ID
   * @returns Volume or default
   */
  getUserVolume(userId: string): number {
    return this.get().userVolumes[userId] ?? 1.0;
  }

  /**
   * Set whether a user is muted
   * @param userId User ID
   * @param muted Whether they should be muted
   */
  setUserMuted(userId: string, muted: boolean) {
    this.set("userMutes", userId, muted);
  }

  /**
   * Get whether a user is muted
   * @param userId User ID
   * @returns Whether muted
   */
  getUserMuted(userId: string): boolean {
    return this.get().userMutes[userId] || false;
  }

  /**
   * Set a user's screen share volume
   * @param userId User ID
   * @param volume Volume
   */
  setScreenShareVolume(userId: string, volume: number) {
    this.set("screenShareVolumes", userId, clampVolume(volume));
  }

  /**
   * Get a user's screen share volume
   * @param userId User ID
   * @returns Volume or default
   */
  getScreenShareVolume(userId: string): number {
    return this.get().screenShareVolumes[userId] ?? 1.0;
  }

  /**
   * Set whether a user's screen share is muted
   * @param userId User ID
   * @param muted Whether they should be muted
   */
  setScreenShareMuted(userId: string, muted: boolean) {
    this.set("screenShareMutes", userId, muted);
  }

  /**
   * Get whether a user's screen share is muted (a stream's sound plays
   * unless the viewer muted it)
   * @param userId User ID
   * @returns Whether muted
   */
  getScreenShareMuted(userId: string): boolean {
    return this.get().screenShareMutes[userId] ?? false;
  }

  /**
   * Set the preferred audio input device
   */
  set preferredAudioInputDevice(value: string | undefined) {
    this.set("preferredAudioInputDevice", value);
  }

  /**
   * Set the preferred audio output device
   */
  set preferredAudioOutputDevice(value: string | undefined) {
    this.set("preferredAudioOutputDevice", value);
  }

  /**
   * Set the preferred video input device
   */
  set preferredVideoDevice(value: string | undefined) {
    this.set("preferredVideoDevice", value);
  }

  /** Set what is done to the camera's background */
  set cameraBackground(value: CameraBackgroundMode) {
    if (CAMERA_BACKGROUND_MODES.includes(value))
      this.set("cameraBackground", value);
  }

  /** What is done to the camera's background */
  get cameraBackground(): CameraBackgroundMode {
    return this.get().cameraBackground ?? "off";
  }

  /** Set the camera background picture */
  set cameraBackgroundImage(value: CameraBackgroundImage) {
    if (isBackgroundImage(value)) this.set("cameraBackgroundImage", value);
  }

  /** The camera background picture */
  get cameraBackgroundImage(): CameraBackgroundImage {
    return this.get().cameraBackgroundImage ?? DEFAULT_BACKGROUND_IMAGE;
  }

  /**
   * Set echo cancellation
   */
  set echoCancellation(value: boolean) {
    this.set("echoCancellation", value);
  }

  /**
   * Set noise cancellation
   */
  set noiseSupression(value: NoiseSuppresionState) {
    this.set("noiseSupression", value);
  }

  /**
   * Set auto gain control
   */
  set autoGainControl(value: boolean) {
    this.set("autoGainControl", value);
  }

  /**
   * Set screen share quality
   */
  set screenShareQuality(value: ScreenShareQualityName) {
    this.set("screenShareQuality", value);
  }

  /**
   * Set what is usually shared (text and slides, or video and games)
   */
  set screenShareContent(value: ScreenShareContent) {
    this.set("screenShareContent", value);
    this.set("screenShareContentChosen", true);
  }

  /**
   * Set how hard noise suppression works (Enhanced only)
   */
  set noiseStrength(value: NoiseStrength) {
    this.set("noiseStrength", value);
  }

  /**
   * How hard noise suppression works: Standard removes steady noise; Strong
   * also quietens what RNNoise judges is not speech (typing, clicks, breath)
   */
  get noiseStrength(): NoiseStrength {
    return this.get().noiseStrength ?? "standard";
  }

  /**
   * Get what is usually shared
   */
  get screenShareContent(): ScreenShareContent {
    return this.get().screenShareContent ?? "motion";
  }

  /**
   * Set screen share quality always ask
   */
  set screenShareQualityAsk(value: boolean) {
    this.set("screenShareQualityAsk", value);
  }

  /**
   * Set screen share audio
   */
  set screenShareAudio(value: boolean) {
    this.set("screenShareAudio", value);
  }

  /**
   * Set input volume
   */
  set inputVolume(value: number) {
    this.set("inputVolume", value);
  }

  /**
   * Set output volume
   */
  set outputVolume(value: number) {
    this.set("outputVolume", value);
  }

  /**
   * Set mic status
   */
  set micOn(value: boolean) {
    this.set("micOn", value);
  }

  /**
   * Set deafen status
   */
  set deafen(value: boolean) {
    this.set("deafen", value);
  }

  /**
   * Get the preferred audio input device
   */
  get preferredAudioInputDevice(): string | undefined {
    return this.get().preferredAudioInputDevice;
  }

  /**
   * Get the preferred audio output device
   */
  get preferredAudioOutputDevice(): string | undefined {
    return this.get().preferredAudioOutputDevice;
  }

  /**
   * Get the preferred video input device
   */
  get preferredVideoDevice(): string | undefined {
    return this.get().preferredVideoDevice;
  }

  /**
   * Get echo cancellation
   */
  get echoCancellation(): boolean | undefined {
    return this.get().echoCancellation;
  }

  /**
   * Get noise supression
   */
  get noiseSupression(): NoiseSuppresionState | undefined {
    return this.get().noiseSupression;
  }

  /**
   * Get auto gain control
   */
  get autoGainControl(): boolean | undefined {
    return this.get().autoGainControl;
  }

  /**
   * Get screen share quality
   */
  get screenShareQuality(): ScreenShareQualityName | undefined {
    return this.get().screenShareQuality;
  }

  /**
   * Get screen share quality always ask
   */
  get screenShareQualityAsk(): boolean {
    return this.get().screenShareQualityAsk;
  }

  /**
   * Get screen share audio
   */
  get screenShareAudio(): boolean {
    return this.get().screenShareAudio;
  }

  /**
   * Get input volume
   */
  get inputVolume(): number {
    return this.get().inputVolume;
  }

  /**
   * Get output volume
   */
  get outputVolume(): number {
    return this.get().outputVolume;
  }

  /**
   * Get deafen status
   */
  get deafen(): boolean {
    return this.get().deafen;
  }

  /**
   * Get mic status
   */
  get micOn(): boolean {
    return this.get().micOn;
  }

  /**
   * Set voice activity or push to talk
   */
  set inputMode(value: VoiceInputMode) {
    this.set("inputMode", value);
  }

  /**
   * Get voice activity or push to talk
   */
  get inputMode(): VoiceInputMode {
    return this.get().inputMode ?? "voice";
  }

  /**
   * Set the push-to-talk key (ignored when the key is not allowed)
   */
  set pttKey(value: string) {
    // kept with the synced shortcuts, so every device (and the desktop
    // app's global combination) uses the same key
    if (pttKeyAllowed(value)) this.state.set("keybinds", "pttKey", value);
  }

  /**
   * Get the push-to-talk key: the synced one, else the one this device
   * stored before keys were synced, else `
   */
  get pttKey(): string {
    return this.state.keybinds?.pttKey ?? this.get().pttKey ?? "Backquote";
  }

  /**
   * Set talking from other apps (desktop app)
   */
  set globalTalk(value: boolean) {
    this.set("globalTalk", value);
  }

  /**
   * Get talking from other apps (desktop app)
   */
  get globalTalk(): boolean {
    return this.get().globalTalk ?? false;
  }

  /** Desktop app: whether binds are heard in games and other apps */
  set gameKeys(value: boolean) {
    this.set("gameKeys", value);
  }

  get gameKeys(): boolean {
    return this.get().gameKeys ?? true;
  }

  /** Binds that work in games, as text */
  get gameBinds(): Partial<Record<GameKeyAction, string>> {
    return this.get().gameBinds ?? {};
  }

  /** Give an action a bind, or take it away (undefined) */
  setGameBind(action: GameKeyAction, bind: string | undefined) {
    const next = { ...this.gameBinds };
    if (bind) next[action] = bind;
    else delete next[action];
    this.set("gameBinds", next);
  }

  /** Push to talk: time the microphone stays open after the key is let go (ms) */
  set pttReleaseDelay(value: number) {
    this.set("pttReleaseDelay", Math.min(2000, Math.max(0, Math.round(value))));
  }

  get pttReleaseDelay(): number {
    return this.get().pttReleaseDelay ?? 200;
  }

  /**
   * Set whether the input sensitivity is automatic
   */
  set inputSensitivityAuto(value: boolean) {
    this.set("inputSensitivityAuto", value);
  }

  /**
   * Get whether the input sensitivity is automatic
   */
  get inputSensitivityAuto(): boolean {
    return this.get().inputSensitivityAuto ?? true;
  }

  /**
   * Set the manual input sensitivity (dBFS, kept between -80 and 0)
   */
  set inputThreshold(value: number) {
    this.set("inputThreshold", clampThreshold(value));
  }

  /**
   * Set high quality audio (music)
   */
  set highQualityAudio(value: boolean) {
    this.set("highQualityAudio", value);
  }

  /**
   * Get high quality audio (music)
   */
  get highQualityAudio(): boolean {
    return this.get().highQualityAudio ?? false;
  }

  /**
   * Get the manual input sensitivity (dBFS)
   */
  get inputThreshold(): number {
    return this.get().inputThreshold ?? DEFAULT_THRESHOLD_DB;
  }
}
