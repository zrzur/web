import { useLingui } from "@lingui/solid/macro";

import {
  type CommunityKind,
  type DesignFileLimits,
  designLimits,
  effectProblem,
} from "../communityApi";

import { FRAME_MAX_FRAMES } from "./frameCheck";

/**
 * Plain words for what the media server's machine check found in a design's
 * file, by the rule it refused; undefined for any other error. The single
 * design editor and the pack say the same (owner, 2026-11-29: a pack showed a
 * bare error where the editor explained, so an effect seemed to vanish).
 */
export function useRefusalWords() {
  const { t, i18n } = useLingui();
  const number = (value: number) =>
    new Intl.NumberFormat(i18n().locale).format(value);

  return (
    failure: unknown,
    kind: CommunityKind,
    /** this person's limits (`design_limits`), when the server sent them */
    from?: DesignFileLimits | null,
  ): string | undefined => {
    const limits = () => designLimits(from);
    const isEffect = () => kind === "effects";
    const isFrame = () => kind === "frames";
    const props = { limits: from };
    // the same words for everyone; the number is this person's limit
    const COMMUNITY_MAX_DIMENSION = limits().dimension;
    const problem = effectProblem(failure);
    // past this person's limits (their tier, from the server)
    if (props.limits && problem === "too_long") {
      const seconds = isEffect() ? limits().effectSeconds : limits().seconds;
      return t`This design is too long. The limit is ${seconds} seconds.`;
    }
    if (props.limits && problem === "too_many_frames" && !isFrame()) {
      const frames = limits().frames;
      if (frames)
        return t`This design has too many frames. The limit is ${frames}.`;
    }
    switch (problem) {
      case "flashing":
        return t`This effect flashes too much to be safe for people with photosensitive epilepsy. Keep to 3 flashes a second or fewer, or make the flashing part smaller.`;
      case "too_solid":
        return t`This effect covers too much of the profile. Keep at least half of each frame transparent so text stays readable.`;
      case "blank":
        return t`There's nothing to see in this file. Every frame is transparent.`;
      case "unreadable":
        return t`This file couldn't be checked, so it can't be used. Export it again and try once more.`;
      case "not_animated":
        return t`An effect has to move. This file has only one frame.`;
      case "repeats":
        return t`This file is set to repeat. Export it to play once.`;
      case "too_fast":
        return t`Some frames are too short. Each frame must show for at least 33 ms.`;
      case "shape":
        return t`An effect has the shape of a profile: 9 by 16, such as 576 × 1024 px.`;
      case "too_many_frames":
        return isFrame()
          ? t`This frame has too many pictures. The limit is ${number(FRAME_MAX_FRAMES)}.`
          : t`This effect has too many frames. The limit is 120.`;
      case "too_long":
        return t`This effect is too long. The limit is 4 seconds.`;
      case "too_many_pixels":
        return t`That image is too large. Keep it within ${COMMUNITY_MAX_DIMENSION} × ${COMMUNITY_MAX_DIMENSION} pixels.`;
      case "webm":
        return t`That WebM can't be read. Use VP8 or VP9, at most ${COMMUNITY_MAX_DIMENSION} px on each side, and export it again.`;
      case "webm_slow":
        return t`That WebM couldn't be turned into an image in time. Try a shorter one, or try again in a moment.`;
      case "covers_content":
        return t`The art covers the card's content. Keep the card clear 20 px in from its edge; only the crest window over the middle of the banner may be drawn on.`;
      case "frame_size":
        return t`A frame file is exactly 800 × 1020 px. Start from the template in the frame kit.`;
      case "frame_still":
        // a server from before moving frames were allowed
        return t`Moving frames are not open yet. Export one picture as PNG or WebP.`;
      default:
        return undefined;
    }
  };
}
