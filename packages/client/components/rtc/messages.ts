import { useLingui } from "@lingui/solid/macro";
import { voiceErrorType } from "./moderation";

export function useVoiceError() {
  const { t } = useLingui();
  return (error: unknown) => {
    switch (voiceErrorType(error)) {
      case "RateLimited":
        return t`Too many actions. Wait a moment and try again.`;
      case "InternalError":
        return t`The server could not apply this voice change. Check the participant state before retrying.`;
      case "CannotJoinCall":
        return t`This voice channel is full.`;
      case "MissingPermission":
        return t`You don't have permission.`;
      case "NotElevated":
        return t`That member's role is too high.`;
      case "InvalidOperation":
        return t`You can't do that to the server owner.`;
      case "NotConnected":
        return t`That member is not in a voice channel.`;
      case "NotAVoiceChannel":
      case "UnknownChannel":
        return t`That voice channel is no longer available.`;
      // a message request they have not accepted: no calls yet
      case "NotFriends":
        return t`You can call once they accept your message.`;
      case "AlreadyConnected":
        return t`You joined voice from another tab or device.`;
      case "VoiceRejoinRefused":
        return t`You were disconnected from voice.`;
      // an end-to-end encrypted chat's call (0029): never joined in plain
      case "E2eeCallLocked":
        return t`This call is end-to-end encrypted. Unlock encryption to join it.`;
      case "E2eeCallUnsupported":
        return t`This browser can't encrypt calls. Use a recent Chrome, Edge, Firefox or Safari, or the desktop app.`;
      case "E2eeCallNotReady":
        return t`This call is end-to-end encrypted, and this device can't join its encryption yet. Try again in a moment.`;
      case "E2eeCallPlain":
        return t`This chat is end-to-end encrypted, but the server did not encrypt the call. Nothing was sent.`;
      case "ScreenCaptureBlocked":
        return t`Your screen could not be captured. On a Mac, allow this app in System Settings › Privacy & Security › Screen & System Audio Recording, then reopen it.`;
      case "NotAllowedError":
        return t`Allow microphone or camera access in your browser settings.`;
      case "NotFoundError":
        return t`No media device was found. Check your device settings.`;
      default:
        return t`Voice connection failed. Check your connection and try again.`;
    }
  };
}
