import { type Accessor, createSignal, onCleanup } from "solid-js";

/**
 * The devices of one kind, kept current when one is plugged in or out.
 *
 * Settings used LiveKit's `useMediaDeviceSelect` for this: that one import
 * made opening Settings (and the app preloading it while idle) download and
 * parse the whole call library (578 kB) and build an empty call room, with
 * no call anywhere. The browser's own list is all this needs.
 */
export function useMediaDevices(
  kind: MediaDeviceKind,
): Accessor<MediaDeviceInfo[]> {
  const [devices, setDevices] = createSignal<MediaDeviceInfo[]>([]);
  const media = typeof navigator === "undefined" ? undefined : navigator.mediaDevices;
  if (!media?.enumerateDevices) return devices;

  let alive = true;
  const read = () =>
    media
      .enumerateDevices()
      .then((all) => {
        if (alive) setDevices(all.filter((device) => device.kind === kind));
      })
      .catch(() => undefined);

  void read();
  media.addEventListener?.("devicechange", read);
  onCleanup(() => {
    alive = false;
    media.removeEventListener?.("devicechange", read);
  });
  return devices;
}
