import {
  type Placement,
  autoUpdate,
  flip,
  offset,
  shift,
  size,
} from "@floating-ui/dom";
import { useLingui } from "@lingui/solid/macro";
import { useDevice } from "@revolt/common";
import { lazy } from "@revolt/common/lib/lazyPart";
import type { Channel } from "@zrzur/sdk/solid";
import { useFloating } from "solid-floating-ui";
import {
  type Accessor,
  type JSX,
  type Setter,
  Match,
  Show,
  Suspense,
  Switch,
  createContext,
  createEffect,
  createSignal,
  onCleanup,
  onMount,
} from "solid-js";
import { Portal } from "solid-js/web";
import { cva } from "styled-system/css";
import { editorHooks } from "../../../texteditor/editorHooks";
import { EmojiPicker } from "./EmojiPicker";
import { mediaPickerTrigger } from "./mediaPickerTrigger";
import "./picker.css";
import { pickerOrigin } from "./pickerOrigin";

// fetched when the GIF side is first opened: kept out of the files the app
// installs up front (scripts/precacheShell.mjs)
const GifPicker = lazy(() =>
  import("./GifPicker").then((m) => ({ default: m.GifPicker })),
);
// the same for the server's stickers
const StickerPicker = lazy(() =>
  import("./StickerPicker").then((m) => ({ default: m.StickerPicker })),
);

/** What the docked panel shows: "add" is the phone's list of things to add */
type Shown = "gif" | "emoji" | "sticker" | "add";

/** The things-to-add panel: drawn by the message box, given these to act */
export type MediaPickerAdd = (actions: {
  close: () => void;
  openGif: () => void;
}) => JSX.Element;

export type MediaPickerProps = {
  ref: Setter<HTMLElement | undefined>;
  /**
   * Open the GIF picker. `placement` places it against `ref` for this
   * opening only (the "+" menu opens it at the start side, next to "+")
   */
  onClickGif: (_: unknown, ref?: HTMLElement, placement?: Placement) => void;
  onClickEmoji: (_: unknown, ref?: HTMLElement) => void;
  /** Open the stickers (a message box with onSticker only) */
  onClickSticker: (_: unknown, ref?: HTMLElement) => void;
  onClickAdd: (_: unknown, ref?: HTMLElement) => void;
};
interface Props {
  children: (trigProps: MediaPickerProps) => JSX.Element;
  onMessage: (content: string) => void;
  onTextReplacement: (node: string) => void;
  /** Send a sticker: your own, or one of the channel's server (message boxes only) */
  onSticker?: (stickerId: string) => void;
  channel?: Channel;
  /** Close after one emoji (a field that holds one emoji, not a message) */
  closeOnPick?: boolean;
  /** Where the picker opens next to its button (default: above, at the end) */
  placement?: Placement;
  /** Phones: the content of the "add" panel (see onClickAdd) */
  add?: MediaPickerAdd;
  /** Told what the panel shows now (nothing when it is closed) */
  onShown?: (shown: Shown | undefined) => void;
}
export const CompositionMediaPickerContext = createContext(
  null as unknown as Pick<
    Props,
    "onMessage" | "onTextReplacement" | "onSticker"
  >,
);

export function CompositionMediaPicker(props: Props) {
  const [anchor, setAnchor] = createSignal<HTMLElement>();
  const [show, setShow] = createSignal<Shown>();
  createEffect(() => props.onShown?.(show()));
  const [altRef, setAltRef] = createSignal<HTMLElement>();
  const [trigger, setTrigger] = createSignal<HTMLElement>();
  const [openPlacement, setOpenPlacement] = createSignal<Placement>();
  function captureTrigger(event: unknown, ref?: HTMLElement) {
    const button = mediaPickerTrigger(event);
    if (button instanceof HTMLElement) setTrigger(button);
    setAltRef(ref ?? (button instanceof HTMLElement ? button : undefined));
  }
  return (
    <CompositionMediaPickerContext.Provider
      value={{
        onTextReplacement: (text) => {
          props.onTextReplacement(text);
          if (props.closeOnPick) setShow(undefined);
        },
        onMessage: (content) => {
          props.onMessage(content);
          setShow(undefined);
        },
        onSticker: (stickerId) => {
          props.onSticker?.(stickerId);
          setShow(undefined);
        },
      }}
    >
      {props.children({
        ref: setAnchor,
        onClickGif: (event, ref, placement) => {
          if (props.channel && !props.channel.havePermission("SendEmbeds"))
            return;
          captureTrigger(event, ref);
          setOpenPlacement(placement);
          setShow((current) => (current === "gif" ? undefined : "gif"));
        },
        onClickEmoji: (event, ref) => {
          captureTrigger(event, ref);
          setOpenPlacement(undefined);
          setShow((current) => (current === "emoji" ? undefined : "emoji"));
        },
        onClickSticker: (event, ref) => {
          if (!stickersAllowed(props)) return;
          captureTrigger(event, ref);
          setOpenPlacement(undefined);
          setShow((current) => (current === "sticker" ? undefined : "sticker"));
        },
        onClickAdd: (event, ref) => {
          if (!props.add) return;
          captureTrigger(event, ref);
          setShow((current) => (current === "add" ? undefined : "add"));
        },
      })}
      <Show when={show()}>
        <Portal mount={document.getElementById("floating")!}>
          {/* placed once when it opens: a new placement opens a new one */}
          <Show when={openPlacement() ?? props.placement ?? "top-end"} keyed>
            {(placement) => (
              <Picker
                channel={props.channel}
                anchor={() => altRef() || anchor()}
                trigger={trigger}
                show={show}
                setShow={setShow}
                placement={placement}
                add={props.add}
                onSticker={props.onSticker}
              />
            )}
          </Show>
        </Portal>
      </Show>
    </CompositionMediaPickerContext.Provider>
  );
}

/**
 * Stickers can be sent here: any chat of a message box (your own stickers
 * go everywhere; a server's only in its channels)
 */
function stickersAllowed(picker: Pick<Props, "channel" | "onSticker">) {
  return (
    !!picker.onSticker &&
    !!picker.channel &&
    picker.channel.havePermission("SendMessage")
  );
}

function Picker(
  props: Pick<Props, "channel" | "add" | "onSticker"> & {
    anchor: Accessor<HTMLElement | undefined>;
    trigger: Accessor<HTMLElement | undefined>;
    show: Accessor<Shown | undefined>;
    setShow: Setter<Shown | undefined>;
    placement?: Placement;
  },
) {
  const device = useDevice();
  const { t } = useLingui();
  const [floating, setFloating] = createSignal<HTMLDivElement>();
  const [phone, setPhone] = createSignal(device.layout() === "phone");
  const allowGifs = () =>
    !props.channel || props.channel.havePermission("SendEmbeds");
  const allowStickers = () => stickersAllowed(props);
  createEffect(() => {
    if (props.show() === "gif" && !allowGifs()) props.setShow(undefined);
    if (props.show() === "sticker" && !allowStickers())
      props.setShow(undefined);
  });
  const position = useFloating(() => props.anchor(), floating, {
    // eslint-disable-next-line solid/reactivity
    placement: props.placement ?? "top-end",
    strategy: "fixed",
    // The picker has a fixed size, so only the anchor moving (scroll,
    // window resize) should move it. Re-measuring on every content change
    // (categories -> loading -> results) produced a bad reading that threw
    // the picker into the top-left corner for a moment.
    whileElementsMounted: (reference, floating, update) =>
      autoUpdate(reference, floating, update, {
        elementResize: false,
        layoutShift: false,
      }),
    middleware: [
      offset(6),
      flip({ padding: { top: 64, bottom: 8, left: 8, right: 8 } }),
      shift({ padding: 8 }),
      size({
        padding: { top: 64, bottom: 8, left: 8, right: 8 },
        apply({ availableHeight, elements }) {
          elements.floating.style.setProperty(
            "--z-picker-available-height",
            `${Math.max(0, availableHeight)}px`,
          );
        },
      }),
    ],
  });
  // Positioned only once floating-ui has measured a live anchor. If the
  // anchor is re-rendered away (the composer re-mounting), close instead of
  // jumping to the top-left corner.
  const placed = () =>
    position.x != null && position.y != null && !!props.anchor()?.isConnected;
  createEffect(() => {
    void position.x;
    void position.y;
    const anchor = props.anchor();
    if (anchor && !anchor.isConnected) props.setShow(undefined);
  });

  function close() {
    props.setShow(undefined);
    props.trigger()?.focus({ preventScroll: true });
  }
  function onPointerDown(e: PointerEvent) {
    const target = e.target as Node;
    if (
      !floating()?.contains(target) &&
      !props.anchor()?.contains(target) &&
      !props.trigger()?.contains(target)
    ) {
      // not close(): that moves the focus to the button. A tap into the
      // message text gives the focus to the text, so the phone keyboard
      // comes back. Closing the docked panel moves the text down at once, so
      // the tap's own mouse events would land on the message list instead:
      // they are cancelled and the text is focused here, in the gesture
      const text = (target as Element).closest?.(
        "[data-composer-box] .cm-editor",
      );
      // where the finger is in the text, measured before the panel closes
      // and the text moves down
      const hooks = text && phone() ? editorHooks.get(text) : undefined;
      const pos = hooks?.posAt(e.clientX, e.clientY) ?? null;
      props.setShow(undefined);
      if (text && phone()) {
        e.preventDefault();
        if (hooks) hooks.focusAt(pos);
        else text.querySelector<HTMLElement>(".cm-content")?.focus();
      }
    }
  }
  function onKeyDown(e: KeyboardEvent) {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    close();
    (
      props.trigger() ??
      props.anchor()?.parentElement?.querySelector("button") ??
      props.anchor()
    )?.focus();
  }
  const onResize = () => setPhone(device.layout() === "phone");

  // phones: the panel is docked at the bottom; the app above it gives it room
  createEffect(() => {
    if (!phone()) return;
    // the panel takes the keyboard's place: the text loses focus so the
    // keyboard goes down. The emoji button keeps the focus in the text when
    // pressed (preventFocusOnPress), so the keyboard stayed open, the panel
    // was squeezed above it and the app between them was ~130 px tall
    const active = document.activeElement as HTMLElement | null;
    if (active?.isContentEditable || active?.closest?.(".cm-editor"))
      active.blur();
    const style = document.documentElement.style;
    style.setProperty("--z-picker-dock", "min(360px, 48dvh)");
    onCleanup(() => style.removeProperty("--z-picker-dock"));
  });
  onMount(() => {
    document.addEventListener("pointerdown", onPointerDown);
    // capture: Escape is also "jump to latest" (a keybind on document.body,
    // which would otherwise run first), and closing the picker must not
    // scroll the chat away or refetch it
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onResize);
  });
  onCleanup(() => {
    document.removeEventListener("pointerdown", onPointerDown);
    document.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("resize", onResize);
  });
  return (
    <div
      ref={setFloating}
      class="z-media-picker"
      data-picker-type={props.show()}
      // it opens from its button once it has its place (picker.css)
      data-placed={(!phone() && placed()) || undefined}
      classList={{ "z-media-picker--phone": phone() }}
      role="dialog"
      aria-label={
        props.show() === "gif"
          ? t`GIF picker`
          : props.show() === "sticker"
            ? t`Stickers`
            : props.show() === "add"
              ? t`Add`
              : t`Emoji`
      }
      style={
        phone()
          ? undefined
          : {
              position: position.strategy,
              top: `${position.y ?? 0}px`,
              left: `${position.x ?? 0}px`,
              // never flash at the corner before the first real position
              visibility: placed() ? undefined : "hidden",
              // grows from the side its button is on
              "transform-origin": pickerOrigin(
                position.placement ?? props.placement,
              ),
            }
      }
    >
      <Show when={phone() && props.show() !== "add"}>
        <div class="z-picker-dock-head">
          <span class="z-picker-grab" aria-hidden="true" />
          {/* a message can take either; a field for one emoji has no GIFs */}
          <Show when={props.channel && (allowGifs() || allowStickers())}>
            <div class="z-picker-switch" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={props.show() === "emoji"}
                onClick={() => props.setShow("emoji")}
              >
                {t`Emoji`}
              </button>
              <Show when={allowGifs()}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={props.show() === "gif"}
                  onClick={() => props.setShow("gif")}
                >
                  {t`GIF`}
                </button>
              </Show>
              <Show when={allowStickers()}>
                <button
                  type="button"
                  role="tab"
                  aria-selected={props.show() === "sticker"}
                  onClick={() => props.setShow("sticker")}
                >
                  {t`Stickers`}
                </button>
              </Show>
            </div>
          </Show>
        </div>
      </Show>
      <div class="z-picker-panel">
        <Switch>
          <Match when={props.show() === "gif" && allowGifs()}>
            <Suspense>
              <GifPicker />
            </Suspense>
          </Match>
          <Match when={props.show() === "emoji"}>
            <EmojiPicker />
          </Match>
          <Match when={props.show() === "sticker" && allowStickers()}>
            <Suspense>
              <StickerPicker server={props.channel!.server} />
            </Suspense>
          </Match>
          <Match when={props.show() === "add" && props.add}>
            {props.add!({
              close: () => props.setShow(undefined),
              openGif: () => props.setShow("gif"),
            })}
          </Match>
        </Switch>
      </div>
    </div>
  );
}

export const compositionContent = cva({
  base: { flexGrow: 1, minHeight: 0, minWidth: 0 },
});
