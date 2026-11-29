/**
 * The few voice-message helpers a chat needs before any player is drawn: is
 * this file a voice message, and the address to play it from. Kept apart
 * from the player (VoiceMessage, voice.ts), which loads only when a voice
 * message or a song is on screen: the app's first download stays small.
 */

/** A file named as the recorder names voice messages */
export function isVoiceMessageName(name: string | undefined) {
  return !!name && /^voice-message-\d+\.(ogg|webm|m4a|mp4)$/i.test(name);
}

/** Query that asks the media server for the AAC copy of a voice message */
export const AAC_COPY = "format=m4a";

/** What `canPlayType` is asked about a voice file's container with Opus in it */
export function opusTypeOf(contentType?: string, name?: string) {
  const type = (contentType ?? "").toLowerCase();
  const ext = name?.split(".").pop()?.toLowerCase();
  if (type.includes("ogg") || type === "audio/opus" || ext === "ogg")
    return 'audio/ogg; codecs="opus"';
  if (type.includes("webm") || ext === "webm")
    return 'audio/webm; codecs="opus"';
  return 'audio/mp4; codecs="opus"';
}

/**
 * The address a voice message is played (and its waveform read) from. A
 * browser that can't play Opus in the file's container (Safari before 18.4
 * and Ogg) gets the AAC copy the media server makes of every voice message.
 */
export function playableVoiceSrc(
  src: string,
  file: { contentType?: string; name?: string },
  canPlay: (type: string) => string = (type) =>
    typeof document === "undefined"
      ? "probably"
      : document.createElement("audio").canPlayType(type),
) {
  if (canPlay(opusTypeOf(file.contentType, file.name))) return src;
  return `${src}${src.includes("?") ? "&" : "?"}${AAC_COPY}`;
}
