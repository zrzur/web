import { onCleanup } from "solid-js";

/**
 * A GIF that is a looping video (Klipy, Tenor, Giphy links) plays only
 * while it is on screen, and lets go of its file when its message leaves.
 *
 * Before, every GIF in the loaded history kept decoding frames off screen
 * (a busy channel holds 150+ rows), and a removed one kept its decoder
 * buffers until the next garbage collection.
 */

let observer: IntersectionObserver | undefined;

function shared() {
  if (observer || typeof IntersectionObserver === "undefined") return observer;
  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const video = entry.target as HTMLVideoElement;
        if (entry.isIntersecting) {
          // autoplay may be refused (power saving): then it waits for a tap
          if (video.paused) void video.play().catch(() => undefined);
        } else if (!video.paused) {
          video.pause();
        }
      }
    },
    // starts a little before it scrolls in, so it is already moving
    { rootMargin: "200px 0px" },
  );
  return observer;
}

/** Use as `ref={gifVideo}` on a looping, muted GIF `<video>` */
export function gifVideo(video: HTMLVideoElement) {
  const watch = shared();
  watch?.observe(video);
  onCleanup(() => {
    watch?.unobserve(video);
    video.pause();
    video.removeAttribute("src");
    video.load();
  });
}
