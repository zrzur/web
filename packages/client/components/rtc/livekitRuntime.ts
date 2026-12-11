/**
 * Everything voice needs from LiveKit, loaded with the first call (see
 * loadVoiceRuntime): it is most of the app's code otherwise
 */
export {
  DisconnectReason,
  Room,
  ScreenSharePresets,
  VideoPresets,
  createLocalAudioTrack,
  isE2EESupported,
} from "livekit-client";
export { useTracks } from "solid-livekit-components";

export { VoiceProcessor } from "./VoiceProcessor";

// end-to-end encrypted calls in encrypted chats (0029)
export { CallKeyProvider, newE2eeWorker } from "./callEncryption";

// the desktop talk check runs only during a call
export { globalTalkAllowed } from "./globalTalk";
export { shareWithStreamerMode } from "./streamerShare";
