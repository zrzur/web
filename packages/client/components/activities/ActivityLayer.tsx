/**
 * The layer the running activity is drawn in: over the place in the call or
 * chat, in a small card while the person looks at something else, or on the
 * whole screen. The app's own boxes always lie above it, and while one is
 * open nothing reaches the page.
 */
import {
  Show,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
  untrack,
} from "solid-js";
import { Portal } from "solid-js/web";

import { useLingui } from "@lingui/solid/macro";
import { styled } from "styled-system/jsx";

import { useClient } from "@revolt/client";
import { useModals } from "@revolt/modal";

import { hearPage } from "./doings";
import { PageHost, Presses } from "./pageHost";
import { ActivitySign, Line, SmallButton, signOf } from "./parts";
import {
  type Rect,
  isCovered,
  slot,
  toggleWholeScreen,
  wholeScreen,
  wholeScreenEnded,
} from "./place-in-page";
import {
  type Session,
  failed,
  leave,
  loaded,
  maySteer,
  mine,
  serverNow,
  session,
  setFailed,
  setLength,
  setLoaded,
  setProblem,
  speakThrough,
  steer,
  tellPage,
  using,
  volume,
} from "./store";
import { WatchPlayer, onOf } from "./watchPlayer";
import { nameOf } from "./words";

/** Page and row under it, while the person looks at something else */
const CARD = { width: 320, page: 180, row: 52, gap: 16 };
/** A page that says nothing for so long is said to be silent */
const SILENT = 15_000;

export function ActivityHost(props: { tick(small: boolean): void }) {
  return (
    <Show when={session()} keyed>
      {(s) => (
        <Portal mount={document.getElementById("floating")!}>
          <Running session={s} tick={props.tick} />
        </Portal>
      )}
    </Show>
  );
}

function Running(props: { session: Session; tick(small: boolean): void }) {
  const { t } = useLingui();
  const modals = useModals();
  const client = useClient();
  // the session is this component's own: a new one makes a new component
  const s = untrack(() => props.session);
  let layer!: HTMLDivElement;
  let ground!: HTMLDivElement;
  const [rect, setRect] = createSignal<Rect>();
  const [hidden, setHidden] = createSignal(false);
  const [moved, setMoved] = createSignal({ x: 0, y: 0 });

  const boxOpen = () => modals.isOpen();
  const small = () => !wholeScreen() && !rect();
  const nothingOn = () => s.kind === "watch" && !mine()?.watch?.current;
  /** the small card has nothing to show then */
  const shown = () => !hidden() && !(nothingOn() || failed());

  // --------------------------------------------------------- where it is

  function measure() {
    const place = slot();
    const r = place?.isConnected ? place.getBoundingClientRect() : undefined;
    const there =
      r && r.width >= 40 && r.height >= 40
        ? { x: r.x, y: r.y, width: r.width, height: r.height }
        : undefined;
    const was = rect();
    if (
      !was !== !there ||
      (was &&
        there &&
        (was.x !== there.x ||
          was.y !== there.y ||
          was.width !== there.width ||
          was.height !== there.height))
    )
      setRect(there);
    setHidden(!!there && !wholeScreen() && isCovered(place!, layer, there));
  }

  const sized = new ResizeObserver(measure);
  createEffect(
    on(slot, (el) => {
      sized.disconnect();
      if (el) sized.observe(el);
      measure();
    }),
  );
  onMount(() => {
    const timer = setInterval(measure, 250);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    const screen = () => {
      if (!document.fullscreenElement) wholeScreenEnded();
    };
    document.addEventListener("fullscreenchange", screen);
    onCleanup(() => {
      clearInterval(timer);
      sized.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      document.removeEventListener("fullscreenchange", screen);
      if (wholeScreen()) void toggleWholeScreen();
    });
  });

  const box = createMemo(() => {
    if (wholeScreen()) return { inset: "0", "z-index": 101 };
    const r = rect();
    if (r)
      return {
        left: `${r.x}px`,
        top: `${r.y}px`,
        width: `${r.width}px`,
        height: `${r.height}px`,
        "z-index": 11,
        "border-radius": "12px",
      };
    const m = moved();
    return {
      right: `${CARD.gap - m.x}px`,
      bottom: `${CARD.gap + 80 - m.y}px`,
      width: `${CARD.width}px`,
      height: `${CARD.page + CARD.row}px`,
      "max-width": "calc(100vw - 32px)",
      "z-index": 11,
      "border-radius": "12px",
      border: "1px solid var(--z-border-subtle)",
      "box-shadow": "var(--z-shadow-md)",
    };
  });

  // ----------------------------------------------------- a page in a frame

  if (s.page && s.bridge)
    onMount(() => {
      const presses = new Presses();
      let heard = false;
      const look = () => ({
        front:
          document.hasFocus() &&
          !boxOpen() &&
          !small() &&
          !hidden() &&
          loaded(),
        pressed: presses.inPage(host.frame),
      });
      const host = new PageHost(
        s.page!,
        {
          message: (raw) => {
            if (!heard) {
              heard = true;
              setProblem(undefined);
            }
            hearPage(raw, look);
          },
          loaded: () => setLoaded(true),
          flood: () => leave({ type: "Flood" }),
        },
        untrack(() => nameOf(mine()!)),
      );
      speakThrough((v) => host.post(v));
      ground.append(host.frame);
      const silence = setTimeout(() => {
        if (!heard)
          setProblem({ channel: s.channel, what: { type: "Silent" } });
      }, SILENT);
      createEffect(() => host.hold(boxOpen()));
      createEffect(() => tellPage(...s.bridge!.setSmall(small())));
      const timer = setInterval(() => props.tick(small()), 250);
      onCleanup(() => {
        clearInterval(timer);
        clearTimeout(silence);
        speakThrough(undefined);
        presses.gone();
        host.gone();
      });
    });
  else
    onMount(() => {
      const player = new WatchPlayer(ground, (said) => {
        switch (said.t) {
          case "length":
            return void setLength({ id: said.id, ms: said.ms });
          case "failed":
            if (mine()?.watch?.current?._id === said.id) setFailed(said.id);
            return;
          case "ended":
            // everybody's app says so; the server moves on once
            if (maySteer() && mine()?.watch?.current?._id === said.id)
              void steer({ do: "next", id: said.id });
            return;
          default:
            void steer({ do: said.t, position_ms: said.ms });
        }
      });
      setLoaded(true);
      createEffect(() => {
        const w = mine()?.watch;
        const files = client()?.configuration?.features.autumn.url;
        const on = w ? onOf(w, serverNow(), files) : undefined;
        if (failed() && on?.id !== failed()) setFailed(undefined);
        // something this app does not play: said, not left empty
        if (w?.current && !on) setFailed(w.current._id);
        player.set(on, { may: maySteer(), lang: using()?.language() ?? "en" });
      });
      createEffect(() => player.volume(volume()));
      onCleanup(() => player.gone());
    });

  // -------------------------------------------------------- the small card

  function drag(e: PointerEvent & { currentTarget: HTMLElement }) {
    if ((e.target as HTMLElement).closest("button")) return;
    const from = { x: e.clientX, y: e.clientY };
    const start = moved();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    let far = false;
    const move = (e: PointerEvent) => {
      const by = { x: e.clientX - from.x, y: e.clientY - from.y };
      far ||= Math.hypot(by.x, by.y) > 6;
      if (!far) return;
      const most = {
        x: innerWidth - CARD.width - 2 * CARD.gap,
        y: innerHeight - CARD.page - CARD.row - 2 * CARD.gap - 80,
      };
      setMoved({
        x: Math.min(0, Math.max(-Math.max(0, most.x), start.x + by.x)),
        y: Math.min(80, Math.max(-Math.max(0, most.y), start.y + by.y)),
      });
    };
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      if (!far) using()?.goTo(s.channel);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  }

  return (
    <Layer
      ref={layer}
      data-activity-layer={
        wholeScreen() ? "whole" : small() ? "small" : "place"
      }
      style={{
        ...box(),
        visibility:
          hidden() || (!small() && !wholeScreen() && !shown())
            ? "hidden"
            : "visible",
      }}
    >
      <Show when={wholeScreen() && mine()}>
        {(a) => (
          <Bar>
            <ActivitySign {...signOf(a())} size={24} />
            <Line look="name">{nameOf(a())}</Line>
            <Grow />
            <SmallButton
              icon="arrows-in"
              label={t`Exit full screen`}
              onPress={() => void toggleWholeScreen()}
            />
            <SmallButton
              icon="sign-out"
              label={t`Leave the activity`}
              onPress={() => leave()}
            />
          </Bar>
        )}
      </Show>
      <Ground
        ref={ground}
        data-loaded={loaded() ? "" : undefined}
        style={{
          "pointer-events":
            boxOpen() || (small() && s.kind !== "app" && s.kind !== "draw")
              ? "none"
              : "auto",
        }}
      />
      <Show when={small() && mine()}>
        {(a) => (
          <CardRow
            onPointerDown={drag}
            title={t`Return to the activity`}
            data-activity="return"
          >
            <ActivitySign {...signOf(a())} size={28} />
            <Line look="name">{nameOf(a())}</Line>
            <Grow />
            <SmallButton
              icon="arrows-out"
              label={t`Return to the activity`}
              onPress={() => using()?.goTo(s.channel)}
            />
            <SmallButton
              icon="sign-out"
              label={t`Leave the activity`}
              onPress={() => leave()}
            />
          </CardRow>
        )}
      </Show>
    </Layer>
  );
}

const Layer = styled("div", {
  base: {
    position: "fixed",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    background: "var(--z-bg-raised)",
    color: "var(--z-fg-primary)",
    // the layer over everything lets presses through; this one takes them
    pointerEvents: "auto",
  },
});
const Ground = styled("div", {
  base: {
    position: "relative",
    flex: 1,
    minHeight: 0,
    "& > iframe, & > video": {
      position: "absolute",
      inset: 0,
      width: "100%",
      height: "100%",
      border: 0,
      background: "var(--z-bg-raised)",
      opacity: 0,
    },
    "&[data-loaded] > iframe, &[data-loaded] > video": { opacity: 1 },
  },
});
const Bar = styled("div", {
  base: {
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    gap: "8px",
    height: "48px",
    paddingInline: "16px 8px",
    background: "var(--z-bg-raised)",
  },
});
const CardRow = styled("div", {
  base: {
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    gap: "8px",
    height: "52px",
    paddingInline: "12px 8px",
    cursor: "grab",
    touchAction: "none",
    userSelect: "none",
  },
});
const Grow = styled("span", { base: { flex: 1 } });
