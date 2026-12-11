import {
  Accessor,
  createContext,
  createSignal,
  JSX,
  onCleanup,
  useContext,
} from "solid-js";

import Breakpoint from "./Breakpoint";
import { trackShortViewport } from "./shortViewport";

export type Layout = "desktop" | "tablet" | "phone";

declare global {
  interface Navigator {
    virtualKeyboard?: {
      overlaysContent: boolean;
    };
  }
}

/**
 * Same test LiveKit uses (its helper would load all of LiveKit with the app)
 */
function isMobileBrowser() {
  return typeof window !== "undefined" && /Mobi/i.test(navigator.userAgent);
}

/** Device type and compatibility info */
export class Device {
  /** Layout type based on viewport size

   * **Note:** This is for advanced reactivity. If you only need to
   * adjust CSS, use the `_phone` and `_tablet` PandaCSS breakpoints. */
  readonly layout: Accessor<Layout>;

  /** Mobile device detection based on User Agent.

   * **Warning:** Don't use unless absolutely necessary.
   * Granular feature-detection is preferred when possible. */
  readonly isMobile: boolean;

  /** If Stoat is running as a web app */
  readonly isPWA =
    //Safari
    (window.navigator as unknown as { standalone?: boolean }).standalone ||
    //Other
    window.matchMedia("(display-mode: standalone)").matches;

  /**
   * Whether this device is an IOS Touch device. Relies on useragent.
   *
   * **Warning:** Don't use unless absolutely necessary.
   * Granular feature-detection is preferred when possible.
   */
  readonly isIOSTouch =
    /iphone|ipad|ipod/i.test(window.navigator.userAgent) ||
    // iPadOS reports itself as a Mac
    (/macintosh/i.test(window.navigator.userAgent) &&
      navigator.maxTouchPoints > 1);

  /**
   * Whether this device supports touch input.
   */
  readonly hasTouch =
    typeof window !== "undefined" &&
    ("ontouchstart" in window || navigator.maxTouchPoints > 0);

  /**
   * A finger is the main way in (phones and tablets, whatever the browser
   * calls itself; an iPad says it is a Mac). Lists are not reordered by
   * dragging there: the same movement is the scroll, and a row came away
   * under the finger instead of the list moving.
   */
  readonly fingerFirst =
    typeof window !== "undefined" &&
    !!window.matchMedia?.("(pointer: coarse)").matches;

  private pMedia;
  private tMedia;
  private setLayout;
  private wakeLock: WakeLockSentinel | undefined;

  constructor() {
    this.isMobile = isMobileBrowser();

    const [lo, setLo] = createSignal<Layout>("desktop");
    this.layout = lo;
    this.setLayout = setLo;

    this.pMedia = matchMedia(Breakpoint.phone);
    this.tMedia = matchMedia(Breakpoint.tablet);
    (this.pMedia.onchange = this.tMedia.onchange = this.onLayout)();

    if (this.isPWA && navigator.virtualKeyboard) {
      navigator.virtualKeyboard.overlaysContent = true;
    }

    if (this.isIOSTouch && window.visualViewport) {
      this.trackKeyboard(window.visualViewport);
    }

    if (this.isIOSTouch && this.isPWA) {
      // the page must be as tall as the screen (styles.css, WebKit 301108)
      document.documentElement.dataset.installed = "";
      this.untrackShortViewport = trackShortViewport();
    }
  }

  private untrackShortViewport?: () => void;

  /**
   * Track visible viewport on iOS to adjust layout when on-screen keyboard opens
   */
  private trackKeyboard(viewport: VisualViewport) {
    const update = () => {
      // pinch-zoomed: the visual viewport is smaller without any keyboard
      if (Math.abs(viewport.scale - 1) > 0.01) {
        const zoomed = document.documentElement.style;
        zoomed.setProperty("--keyboard-inset", "0px");
        zoomed.setProperty("--viewport-offset-top", "0px");
        return;
      }

      const keyboardHeight = Math.max(
        0,
        document.documentElement.clientHeight -
          viewport.height -
          viewport.offsetTop,
      );

      const style = document.documentElement.style;
      style.setProperty("--keyboard-inset", `${keyboardHeight}px`);

      // Safari may still pan the visible area down when focusing an input,
      // so follow it rather than letting the header slide off screen
      style.setProperty(
        "--viewport-offset-top",
        `${Math.max(0, viewport.offsetTop)}px`,
      );
    };

    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);

    this.untrackKeyboard = () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }

  private untrackKeyboard?: () => void;

  onLayout = () => {
    this.setLayout(
      this.pMedia.matches
        ? "phone"
        : this.tMedia.matches
          ? "tablet"
          : "desktop",
    );
  };

  destroy = () => {
    this.pMedia.onchange = this.tMedia.onchange = null;
    this.untrackKeyboard?.();
    this.untrackShortViewport?.();
  };

  get isWakeLocked(): boolean {
    return !!this.wakeLock && !this.wakeLock.released;
  }

  /**
   * Create a wake lock on the host device. The promise will reject if
   * acquiring the wake lock fails. You should release the lock after it is no
   * longer needed. Setting a wake lock will noop if there is already a wake
   * lock on the device.
   */
  setWakeLocked = async () => {
    // Noop if already wake locked
    if (this.isWakeLocked) {
      return;
    }

    this.wakeLock = await navigator.wakeLock.request("screen");
  };

  /**
   * Release the wake lock on the host device. Releasing the wake lock will
   * noop if there is no current wake lock.
   */
  releaseWakeLock = async () => {
    // Noop if no wake lock
    if (!this.isWakeLocked) {
      return;
    }

    return this.wakeLock!.release();
  };
}

const deviceCtx = createContext<Device>(null! as Device);

/** Mount device context */
export function DeviceContext(props: { children: JSX.Element }) {
  const dev = new Device();
  onCleanup(dev.destroy);

  return <deviceCtx.Provider value={dev}>{props.children}</deviceCtx.Provider>;
}

/** Device type and compatibility info */
export const useDevice = () => useContext(deviceCtx);

/**
 * A part of the page laid out as on a tablet while `when` holds on a desktop
 * (split view, in-app tabs: each view is about half the window). Side panels
 * (members, search, pins) then lie over the conversation instead of beside
 * it. While `when` is false nothing differs from the page around it.
 */
export function NarrowLayout(props: {
  when: () => boolean;
  children: JSX.Element;
}) {
  const device = useDevice();
  const narrowed = Object.create(device) as Device;
  Object.defineProperty(narrowed, "layout", {
    value: (): Layout =>
      props.when() && device.layout() === "desktop"
        ? "tablet"
        : device.layout(),
  });
  return (
    <deviceCtx.Provider value={narrowed}>{props.children}</deviceCtx.Provider>
  );
}
