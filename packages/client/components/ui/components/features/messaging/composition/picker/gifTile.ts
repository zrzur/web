/**
 * What a grid tile loads. With Save data on nothing animated is fetched:
 * only the still frame (a few KB), or no picture at all when a GIF has none.
 */
export function gifTileMedia(
  saving: boolean,
  reduceMotion: boolean,
  media: { still?: string; video?: string; animated?: string },
): { mode: "video" | "image" | "none"; src?: string } {
  if (saving)
    return media.still ? { mode: "image", src: media.still } : { mode: "none" };
  if (media.video && media.still && !reduceMotion)
    return { mode: "video", src: media.video };
  const src = media.still ?? media.animated;
  return src ? { mode: "image", src } : { mode: "none" };
}
