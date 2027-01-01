/**
 * Screen layout (proposal 0038): the window in parts, in rows from top to
 * bottom with up to four beside each other, for a tall screen.
 *
 * Each part shows what its owner chose: the place you are (the page the
 * sidebar and links lead to), a place of its own, the channels, the members,
 * the call, or a widget (a clock, a picture, shortcuts…). Where everything
 * stands is reckoned by state/stores/screenGrid.ts; here it is drawn, dragged
 * and resized, as in the desktop app (ui/screen_parts). Kept on this device
 * (state/stores/ScreenLayout.ts).
 *
 * The parts are laid over the board by their place alone: one that moves is
 * never drawn again, so a video plays on and a list keeps where it was.
 */
import {
  type JSX,
  For,
  Index,
  Match,
  Show,
  Switch,
  children,
  createEffect,
  createMemo,
  createSignal,
  on,
  onCleanup,
  onMount,
  untrack,
} from "solid-js";
import { Portal } from "solid-js/web";

import { Trans, useLingui } from "@lingui/solid/macro";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { useTabs } from "@revolt/app/interface/desktop/tabs/TabsContext";
import {
  arm,
  arranging,
  commitParts,
  moves,
  remember,
  stopArranging,
} from "@revolt/app/interface/screenArranging";
import { useState } from "@revolt/state";
import {
  type Dir,
  type Rect,
  type Spot,
  add,
  fold,
  grow,
  isWidget,
  lineMoves,
  places,
  put,
  remove,
  resizeCell,
  resizeRow,
  rowsOf,
  sameSpot,
  shape,
  spotAt,
  step,
} from "@revolt/state/stores/screenGrid";
import {
  type Part,
  type PartKind,
  TEXT_ZOOM,
  setKind,
  sidePartId,
  updatePart,
  withSidePart,
} from "@revolt/state/stores/screenLayoutLogic";
import { splitTab, tabPath } from "@revolt/state/stores/tabsLogic";
import { Icon } from "@revolt/ui/icons/Icon";
import { useStillMotion } from "@revolt/ui/motion";

import { ArrangeBar } from "./ArrangeBar";
import { CallPane } from "./CallPane";
import { Gallery, ShortcutsDialog } from "./Gallery";
import { Bar, PartBar, WidgetMenu } from "./PartBar";
import type { Board } from "./board";
import {
  BESIDE_WAIT,
  EASE,
  REST,
  ROW_WAIT,
  START,
  holdShare,
  inHand,
} from "./hand";
import { Cut, Empty } from "./looks";
import {
  CallChatPane,
  ChannelsPane,
  ChipsLine,
  MembersPane,
  MentionsPane,
  PlacePane,
  PlacePicker,
  StagePane,
} from "./panes";
import { usePartName } from "./partName";
import { Clock } from "./widgets/Clock";
import { ComingEvents } from "./widgets/Events";
import { Conversations, FriendsOnline, VoiceNow } from "./widgets/People";
import { Picture, usePicturePicker } from "./widgets/Picture";
import { Shortcuts } from "./widgets/Shortcuts";

/** A part in the hand */
type Carried = {
  id: string;
  kind: PartKind;
  /** the arrangement as it is shown while carrying */
  parts: Part[];
  size: { w: number; h: number };
  hold: { x: number; y: number };
  /** let go: on its way to its place */
  landing?: boolean;
};

const byId = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id, i) => id === b[i]);

/** The window in parts (drawn by Interface while Screen layout is on) */
export default function ScreenParts(props: { children?: JSX.Element }) {
  const state = useState();
  const { t } = useLingui();
  const still = useStillMotion();
  const nameOf = usePartName();
  const parts = () => state.screenLayout.parts;
  const save = (next: Part[]) => state.screenLayout.setParts(next);
  const commit = (next: Part[]) => commitParts(state, next);
  // the page you are on, made once: it moves between parts without starting again
  const page = children(() => props.children);

  let element!: HTMLDivElement;
  const [size, setSize] = createSignal({ w: 0, h: 0 });
  const measure = () =>
    setSize({ w: element.clientWidth, h: element.clientHeight });
  onMount(() => {
    measure();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    onCleanup(() => observer.disconnect());
  });
  const rtl = () => getComputedStyle(element).direction === "rtl";

  const [carried, setCarried] = createSignal<Carried>();
  /** as saved, or as the carried part has them */
  const shown = () => carried()?.parts ?? parts();
  const layout = createMemo(() => places(shown(), size().w, size().h));
  const rows = createMemo(() => rowsOf(shown()));

  const ids = createMemo(() => parts().map((part) => part.id), undefined, {
    equals: byId,
  });
  // the boxes keep the order they were made in: an element that changes its
  // place among the others would start again (a video, a scrolled list)
  const boxes = createMemo<string[]>(
    (before) => {
      const now = ids();
      return [
        ...before.filter((id) => now.includes(id)),
        ...now.filter((id) => !before.includes(id)),
      ];
    },
    [],
    { equals: byId },
  );
  const partOf = (id: string) => parts().find((part) => part.id === id);
  const rectOf = (id: string): Rect =>
    layout().parts.get(id) ?? { x: 0, y: 0, w: 0, h: 0 };

  /* ---- a change of places is a movement, a dragged line is not ---- */

  const [moving, setMoving] = createSignal(false);
  createEffect(
    on(
      moves,
      () => {
        if (still()) return;
        setMoving(true);
        const timer = setTimeout(() => setMoving(false), REST + 20);
        onCleanup(() => clearTimeout(timer));
      },
      { defer: true },
    ),
  );

  /* ---- what a part shows ---- */

  // a part choosing its place shows the picker instead of its page
  const [picking, setPicking] = createSignal<string>();
  // something else gave the part its place meanwhile (a video link opened
  // beside the chat): the picker gives way to it
  createEffect(
    on(
      () => {
        const id = picking();
        return id ? partOf(id)?.path : undefined;
      },
      (path, before) => {
        if (picking() && before !== undefined && path !== before)
          setPicking(undefined);
      },
    ),
  );
  const [adding, setAdding] = createSignal(false);
  const [shortcutsOf, setShortcutsOf] = createSignal<string>();
  const choosePicture = usePicturePicker();

  const board: Board = {
    size,
    parts,
    commit,
    picking,
    setPicking,
    add(kind, path) {
      const made = add(parts(), kind, path, size().w);
      if (!made) return;
      commit(made.parts);
      const part = partOf(made.id);
      if (part && !path) board.changeContent(part);
    },
    changeContent(part) {
      if (part.kind === "picture") choosePicture(part.id);
      else if (part.kind === "shortcuts") setShortcutsOf(part.id);
      else if (part.kind === "place") setPicking(part.id);
    },
    press,
  };

  /* ---- tabs ---- */

  // tabs, split view (proposal 0040): on a tall window the side tab shows
  // in the first part of its own place, kept in step with the tab
  const tabs = useTabs();
  const sidePath = createMemo(() => {
    const value = tabs?.tabs();
    const side = value ? splitTab(value) : undefined;
    return side ? tabPath(side) : undefined;
  });
  const sideId = () => (sidePath() ? sidePartId(parts()) : undefined);
  createEffect(
    on(sidePath, (path) => {
      if (!path) return;
      // the part takes the tab's place, so its bar names it and it stays
      // there when split view closes
      const next = withSidePart(untrack(parts), path);
      const id = sidePartId(next);
      const part = next.find((entry) => entry.id === id);
      save(id && part?.path !== path ? updatePart(next, id, { path }) : next);
    }),
  );
  const sideFocused = () => !!tabs?.tabs()?.sideFocus;

  /* ---- carrying a part ---- */

  let hand: HTMLDivElement | undefined;
  let letGo: ((keep: boolean) => void) | undefined;

  function press(id: string, event: PointerEvent) {
    if (event.button !== 0 || letGo || carried()) return;
    const from = { x: event.clientX, y: event.clientY };
    const source = event.currentTarget as HTMLElement;
    source.setPointerCapture?.(event.pointerId);
    let at = from;
    let wish: { spot: Spot; timer: ReturnType<typeof setTimeout> } | undefined;
    let changed = 0;

    const place = () => {
      const now = carried();
      if (!now || !hand) return;
      const x = at.x - now.hold.x * now.size.w;
      const y = at.y - now.hold.y * now.size.h;
      hand.style.transform = `translate(${x}px, ${y}px)`;
    };
    const unwish = () => {
      clearTimeout(wish?.timer);
      wish = undefined;
    };
    /** the others make room where the hand stays */
    const look = () => {
      const now = carried();
      if (!now) return;
      const box = element.getBoundingClientRect();
      const x = rtl() ? box.right - at.x : at.x - box.left;
      const { w, h } = size();
      const spot = spotAt(now.parts, id, x, at.y - box.top, w, h);
      const next = spot && put(now.parts, id, spot);
      if (!next || shape(next) === shape(now.parts)) return unwish();
      if (wish && sameSpot(wish.spot, spot)) return;
      unwish();
      const wait = Math.max(
        spot.cell === undefined ? ROW_WAIT : BESIDE_WAIT,
        changed + REST - Date.now(),
      );
      wish = {
        spot,
        timer: setTimeout(() => {
          wish = undefined;
          changed = Date.now();
          arm();
          setCarried({ ...now, parts: next });
          // what is under the hand now that they moved
          wish = undefined;
          settle = setTimeout(look, REST);
        }, wait),
      };
    };
    let settle: ReturnType<typeof setTimeout> | undefined;

    const move = (moved: PointerEvent) => {
      at = { x: moved.clientX, y: moved.clientY };
      if (!carried()) {
        if (Math.max(Math.abs(at.x - from.x), Math.abs(at.y - from.y)) < START)
          return;
        const part = partOf(id);
        const own = element
          .querySelector(`[data-part="${CSS.escape(id)}"]`)
          ?.getBoundingClientRect();
        if (!part || !own) return;
        setPicking(undefined);
        setCarried({
          id,
          kind: part.kind,
          parts: parts(),
          size: inHand(part.kind, own.width, own.height),
          hold: {
            x: holdShare(from.x - own.left, own.width),
            y: holdShare(from.y - own.top, own.height),
          },
        });
      }
      place();
      look();
    };
    const stop = (keep: boolean) => {
      letGo = undefined;
      unwish();
      clearTimeout(settle);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      const now = carried();
      if (!now) return;
      const kept = keep && shape(now.parts) !== shape(parts());
      const target = places(kept ? now.parts : parts(), size().w, size().h);
      if (kept) commit(now.parts);
      else arm();
      land(now, target.parts.get(id));
    };
    const up = () => stop(true);
    const cancel = () => stop(false);
    letGo = stop;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
  }

  /** From the hand to its place */
  function land(now: Carried, rect?: Rect) {
    const done = () => setCarried(undefined);
    if (!hand || !rect || still() || typeof hand.animate !== "function")
      return done();
    setCarried({ ...now, parts: parts(), landing: true });
    const box = element.getBoundingClientRect();
    const x = rtl() ? box.right - rect.x - rect.w : box.left + rect.x;
    hand.animate(
      [
        {},
        {
          transform: `translate(${x}px, ${box.top + rect.y}px)`,
          width: `${rect.w}px`,
          height: `${rect.h}px`,
        },
      ],
      { duration: REST, easing: EASE, fill: "forwards" },
    ).onfinish = done;
  }
  onCleanup(() => letGo?.(false));

  // Escape puts a lifted part back, else the arranging ends (an open menu
  // or box takes it first)
  onMount(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (carried() && letGo) {
        event.preventDefault();
        letGo(false);
      } else if (
        arranging() &&
        !document.querySelector(
          '[role="dialog"][aria-modal="true"], [role="menu"]',
        )
      ) {
        event.preventDefault();
        stopArranging(state);
      }
    };
    window.addEventListener("keydown", onKey);
    onCleanup(() => window.removeEventListener("keydown", onKey));
  });
  // the window is no longer tall, or the parts were turned off
  onCleanup(() => stopArranging(state));

  /* ---- the lines ---- */

  // the sizes show while a line is dragged
  const [sizing, setSizing] = createSignal(false);
  const startLine = (
    event: PointerEvent,
    change: (start: Part[], dx: number, dy: number) => Part[],
  ) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const line = event.currentTarget as HTMLElement;
    line.setPointerCapture(event.pointerId);
    const start = untrack(parts);
    const side = rtl() ? -1 : 1;
    const from = { x: event.clientX, y: event.clientY };
    let used = false;
    const move = (moved: PointerEvent) => {
      if (!used) {
        used = true;
        remember(start);
        setSizing(true);
      }
      save(
        change(start, (moved.clientX - from.x) * side, moved.clientY - from.y),
      );
    };
    const stop = () => {
      setSizing(false);
      line.removeEventListener("pointermove", move);
      line.removeEventListener("pointerup", stop);
      line.removeEventListener("pointercancel", stop);
    };
    line.addEventListener("pointermove", move);
    line.addEventListener("pointerup", stop);
    line.addEventListener("pointercancel", stop);
  };
  // the arrow keys move a line too, with Shift by more
  const keyLine = (
    event: KeyboardEvent,
    keys: [string, string],
    change: (by: number) => Part[],
  ) => {
    const way = event.key === keys[0] ? -1 : event.key === keys[1] ? 1 : 0;
    if (!way) return;
    event.preventDefault();
    remember(parts());
    save(change(way * (event.shiftKey ? 120 : 24)));
  };
  const sideKeys = (): [string, string] =>
    rtl() ? ["ArrowRight", "ArrowLeft"] : ["ArrowLeft", "ArrowRight"];

  /* ---- arranging with the keyboard ---- */

  const coverKey = (id: string, event: KeyboardEvent) => {
    if (event.target !== event.currentTarget) return;
    const { w, h } = size();
    const now = parts();
    const key = event.key;
    const sideways = key === "ArrowLeft" || key === "ArrowRight";
    const toEnd = (key === "ArrowRight") !== rtl();
    let next: Part[];
    if (key === "Delete" || key === "Backspace") next = remove(now, id);
    else if (key === "ArrowUp" || key === "ArrowDown") {
      const down = key === "ArrowDown";
      next = event.shiftKey
        ? grow(now, id, 0, down ? 40 : -40, w, h)
        : step(now, id, down ? "down" : "up", w);
    } else if (sideways) {
      const dir: Dir = toEnd ? "end" : "start";
      next = event.shiftKey
        ? grow(now, id, toEnd ? 40 : -40, 0, w, h)
        : step(now, id, dir, w);
    } else return;
    event.preventDefault();
    event.stopPropagation();
    commit(next);
    // its cover moved among the others, which takes the focus away
    queueMicrotask(() =>
      element
        .querySelector<HTMLElement>(`[data-cover="${CSS.escape(id)}"]`)
        ?.focus(),
    );
  };

  /* ---- drawing ---- */

  // on whole pixels, so every thin border is sharp
  const at = (rect: Rect): JSX.CSSProperties => {
    const [x, y] = [Math.round(rect.x), Math.round(rect.y)];
    return {
      "inset-inline-start": `${x}px`,
      top: `${y}px`,
      width: `${Math.round(rect.x + rect.w) - x}px`,
      height: `${Math.round(rect.y + rect.h) - y}px`,
    };
  };
  const zoom = () => TEXT_ZOOM[state.screenLayout.text];

  function Content(own: { part: Part }) {
    const id = own.part.id;
    const inner = () => ({
      part: own.part,
      width: Math.max((rectOf(id).w - 2) / zoom(), 0),
      height: Math.max((rectOf(id).h - 2) / zoom(), 0),
    });
    return (
      <Switch>
        <Match when={picking() === id}>
          <PlacePicker
            taken={parts().flatMap((part) =>
              part.id === id ? [] : (part.path ?? []),
            )}
            onPick={(path) => {
              setPicking(undefined);
              commit(setKind(parts(), id, "place", path));
            }}
            onCancel={() => setPicking(undefined)}
          />
        </Match>
        <Match when={own.part.kind === "here"}>{page()}</Match>
        <Match when={own.part.kind === "place"}>
          <Show
            when={sideId() === id ? sidePath() : own.part.path}
            fallback={
              <Empty
                action={<Trans>Choose a place</Trans>}
                onAction={() => setPicking(id)}
              >
                <Trans>This part shows a place of its own.</Trans>
              </Empty>
            }
          >
            {(path) => (
              // the same pane follows the address (drawn
              // again only for another part)
              <PlacePane
                path={path()}
                onMoved={(next) => {
                  if (sideId() === id) tabs?.sideNavigated(next);
                  save(updatePart(parts(), id, { path: next }));
                }}
              />
            )}
          </Show>
        </Match>
        <Match when={own.part.kind === "channels"}>
          <ChannelsPane />
        </Match>
        <Match when={own.part.kind === "members"}>
          <MembersPane />
        </Match>
        <Match when={own.part.kind === "call"}>
          <CallPane />
        </Match>
        <Match when={own.part.kind === "stage"}>
          {/* the call lies over the window and would take the hand */}
          <Show when={!arranging()}>
            <StagePane place={Object.values(rectOf(id)).join()} />
          </Show>
        </Match>
        <Match when={own.part.kind === "callchat"}>
          <CallChatPane />
        </Match>
        <Match when={own.part.kind === "mentions"}>
          <MentionsPane />
        </Match>
        <Match when={own.part.kind === "chips"}>
          <ChipsLine />
        </Match>
        <Match when={own.part.kind === "clock"}>
          <Clock {...inner()} />
        </Match>
        <Match when={own.part.kind === "picture"}>
          <Picture {...inner()} />
        </Match>
        <Match when={own.part.kind === "shortcuts"}>
          <Shortcuts {...inner()} onChoose={() => setShortcutsOf(id)} />
        </Match>
        <Match when={own.part.kind === "voice"}>
          <VoiceNow {...inner()} />
        </Match>
        <Match when={own.part.kind === "friends"}>
          <FriendsOnline {...inner()} />
        </Match>
        <Match when={own.part.kind === "chats"}>
          <Conversations {...inner()} />
        </Match>
        <Match when={own.part.kind === "events"}>
          <ComingEvents {...inner()} />
        </Match>
      </Switch>
    );
  }

  let drawn = false;
  onMount(() => (drawn = true));

  function Box(own: { id: string }) {
    const part = () => partOf(own.id)!;
    const rect = () => rectOf(own.id);
    const bare = () => isWidget(part().kind) || part().kind === "chips";
    const menu = () => <WidgetMenu part={part()} board={board} />;
    let box!: HTMLElement;
    onMount(() => {
      if (!drawn || still() || typeof box.animate !== "function") return;
      box.animate(
        [
          { transform: "scale(.88)", opacity: 0 },
          { transform: "none", opacity: 1 },
        ],
        { duration: REST, easing: EASE },
      );
    });
    return (
      <PartBox
        ref={box}
        data-part={own.id}
        data-kind={part().kind}
        data-folded={!!part().folded}
        data-carried={carried()?.id === own.id ? "" : undefined}
        data-composer-scope
        // the side tab of split view: clicks give it the focus, and
        // the sidebar's places open in it then (TabsContext.tsx)
        data-split-side={sideId() === own.id ? "" : undefined}
        data-focused={sideId() === own.id ? sideFocused() : undefined}
        style={at(rect())}
      >
        <Show when={!bare() || part().folded}>
          <Show when={!arranging()} fallback={<Bar />}>
            <PartBar
              part={part()}
              board={board}
              narrow={rect().w < 330}
              measure={
                sizing()
                  ? `${Math.round(rect().w)} × ${Math.round(rect().h)}`
                  : undefined
              }
            />
          </Show>
        </Show>
        <Show when={!part().folded}>
          <div
            class={bodyClass}
            data-part-body
            style={{ zoom: part().kind === "stage" ? 1 : zoom() }}
            inert={arranging() && picking() !== own.id}
            use:floating={{ contextMenu: bare() ? menu : undefined }}
          >
            <Content part={part()} />
          </div>
        </Show>
      </PartBox>
    );
  }

  function Cover(own: { id: string }) {
    const part = () => partOf(own.id)!;
    const rect = () => rectOf(own.id);
    const name = () => nameOf(part());
    // a low clock or line of shortcuts says itself what it is, and a name
    // would lie over it
    const itself = () =>
      (part().kind === "clock" || part().kind === "shortcuts") &&
      rect().h < 120;
    const changes = () =>
      part().kind === "picture" ||
      part().kind === "shortcuts" ||
      part().kind === "place";
    return (
      <div
        class={coverClass}
        data-cover={own.id}
        data-widget={isWidget(part().kind) ? "" : undefined}
        data-low={rect().h < 60 ? "" : undefined}
        data-carried={carried()?.id === own.id ? "" : undefined}
        tabIndex={0}
        role="group"
        aria-label={name().name}
        style={at(rect())}
        onPointerDown={(event) => {
          // (its own two buttons are pressed, not carried)
          if ((event.target as Element).closest("button")) return;
          board.press(own.id, event);
        }}
        onKeyDown={(event) => coverKey(own.id, event)}
      >
        <Show when={!itself()}>
          <span class={chipTitle}>
            <Icon name={name().icon} size={15} />
            <Cut>
              <bdi>{name().name}</bdi>
            </Cut>
          </span>
        </Show>
        <span style={{ flex: 1 }} />
        <Show when={changes()}>
          <button
            type="button"
            class={tool}
            onClick={() => board.changeContent(part())}
            use:floating={{
              tooltip: { placement: "bottom", content: t`Change` },
            }}
          >
            <Icon name="pencil-simple" size={15} />
          </button>
        </Show>
        <Show when={part().kind !== "here"}>
          <button
            type="button"
            class={tool}
            data-danger
            onClick={() => commit(remove(parts(), own.id))}
            use:floating={{
              tooltip: { placement: "bottom", content: t`Remove the part` },
            }}
          >
            <Icon name="trash" size={15} />
          </button>
        </Show>
      </div>
    );
  }

  return (
    <Column
      role="region"
      aria-label={t`Screen layout`}
      data-screen-parts
      data-arranging={arranging() ? "" : undefined}
    >
      <Show when={arranging()}>
        <ArrangeBar board={board} onAdd={() => setAdding(true)} />
      </Show>
      <BoardBox
        ref={element}
        data-moving={moving() ? "" : undefined}
        data-carrying={carried() ? "" : undefined}
      >
        <For each={boxes()}>
          {(id) => (
            <Show when={partOf(id)}>
              <Box id={id} />
            </Show>
          )}
        </For>
        {/* in the order they are read, so Tab goes through them in it */}
        <Show when={arranging()}>
          <For each={ids()}>
            {(id) => (
              <Show when={partOf(id) && picking() !== id}>
                <Cover id={id} />
              </Show>
            )}
          </For>
        </Show>
        <Index each={layout().rows}>
          {(line) => (
            <Show when={lineMoves(rows(), line().row)}>
              <div
                class={lineClass}
                data-across
                role="separator"
                aria-orientation="horizontal"
                aria-label={t`Resize the parts`}
                tabIndex={0}
                style={at(line().rect)}
                onPointerDown={(event) =>
                  startLine(event, (start, _dx, dy) =>
                    resizeRow(start, line().row, dy, size().h),
                  )
                }
                onKeyDown={(event) =>
                  keyLine(event, ["ArrowUp", "ArrowDown"], (by) =>
                    resizeRow(parts(), line().row, by, size().h),
                  )
                }
                onDblClick={() =>
                  commit(fold(parts(), rows()[line().row].cells[0].id))
                }
              />
            </Show>
          )}
        </Index>
        <Index each={layout().cells}>
          {(line) => (
            <Show when={!rows()[line().row]?.cells[0].folded}>
              <div
                class={lineClass}
                role="separator"
                aria-orientation="vertical"
                aria-label={t`Resize the parts`}
                tabIndex={0}
                style={at(line().rect)}
                onPointerDown={(event) =>
                  startLine(event, (start, dx) =>
                    resizeCell(start, line().row, line().cell, dx, size().w),
                  )
                }
                onKeyDown={(event) =>
                  keyLine(event, sideKeys(), (by) =>
                    resizeCell(parts(), line().row, line().cell, by, size().w),
                  )
                }
              />
            </Show>
          )}
        </Index>
      </BoardBox>

      <Show when={carried()?.id} keyed>
        {(id) => (
          <Portal mount={document.getElementById("floating") ?? document.body}>
            <div
              ref={(el) => {
                hand = el;
                onCleanup(() => (hand = undefined));
              }}
              class={handClass}
              data-hand
              style={{
                width: `${carried()!.size.w}px`,
                height: `${carried()!.size.h}px`,
              }}
            >
              <Show
                when={isWidget(untrack(carried)!.kind)}
                fallback={
                  <>
                    <Icon name={nameOf(partOf(id)!).icon} size={20} />
                    <Cut>
                      <bdi>{nameOf(partOf(id)!).name}</bdi>
                    </Cut>
                  </>
                }
              >
                <Likeness id={id} board={element} />
              </Show>
            </div>
          </Portal>
        )}
      </Show>

      <Gallery show={adding()} onClose={() => setAdding(false)} board={board} />
      <ShortcutsDialog
        part={shortcutsOf()}
        onClose={() => setShortcutsOf(undefined)}
        board={board}
      />
    </Column>
  );
}

/** A widget in the hand: a still likeness of it, not a second one at work */
function Likeness(props: { id: string; board: HTMLElement }) {
  const own = untrack(() =>
    props.board.querySelector(
      `[data-part="${CSS.escape(props.id)}"] > [data-part-body]`,
    ),
  );
  const copy = own?.cloneNode(true) as HTMLElement | undefined;
  copy?.setAttribute("aria-hidden", "true");
  return <>{copy}</>;
}

/* ---------------- looks ---------------- */

const Column = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    display: "flex",
    flexDirection: "column",
    background: "var(--z-bg-frame, var(--md-sys-color-surface))",
  },
});

const BoardBox = styled("div", {
  base: {
    flex: 1,
    minWidth: 0,
    minHeight: 0,
    position: "relative",
    "&[data-moving] > *": {
      transitionProperty: "inset-inline-start, top, width, height",
      transitionDuration: "200ms",
      transitionTimingFunction: "cubic-bezier(.2,0,0,1)",
    },
    "&[data-carrying]": { cursor: "grabbing", userSelect: "none" },
  },
});

const PartBox = styled("section", {
  base: {
    position: "absolute",
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    background: "var(--z-bg-sidebar, var(--z-bg-shell))",
    borderRadius: "var(--z-radius-md, 10px)",
    border: "1px solid var(--z-border-subtle)",
    // the open place of the part in the hand
    "&[data-carried]": {
      borderColor: "color-mix(in srgb, var(--z-accent) 55%, transparent)",
      background: "color-mix(in srgb, var(--z-accent) 10%, transparent)",
    },
    "&[data-carried] > *": { visibility: "hidden" },
  },
});

const bodyClass = css({
  flex: 1,
  minHeight: 0,
  display: "flex",
  "& > *": { flex: 1, minWidth: 0 },
});

/** The line between two parts: drag, arrow keys; between rows, a double
 * click folds the row above */
const lineClass = css({
  position: "absolute",
  cursor: "col-resize",
  touchAction: "none",
  outline: "none",
  "&::after": {
    content: '""',
    position: "absolute",
    inset: 0,
    margin: "auto",
    width: "3px",
    height: "min(44px, 60%)",
    borderRadius: "2px",
    background: "var(--z-border-strong, var(--z-border-subtle))",
    transition: "background var(--z-motion-fast, 120ms)",
  },
  "&[data-across]": { cursor: "row-resize" },
  "&[data-across]::after": { width: "44px", height: "3px" },
  "[data-arranging] &": {
    "&::after": {
      background: "color-mix(in srgb, var(--z-accent) 60%, transparent)",
    },
  },
  "&:hover::after, &:focus-visible::after": {
    background: "var(--z-accent) !important",
  },
});

const coverClass = css({
  position: "absolute",
  boxSizing: "border-box",
  display: "flex",
  alignItems: "flex-start",
  gap: "6px",
  padding: "1px 8px",
  borderRadius: "var(--z-radius-md, 10px)",
  border: "1px solid transparent",
  cursor: "grab",
  outline: "none",
  touchAction: "none",
  userSelect: "none",
  background: "color-mix(in srgb, var(--z-bg-frame) 55%, transparent)",
  "&[data-widget]": {
    paddingBlock: "6px",
    background: "color-mix(in srgb, var(--z-bg-frame) 25%, transparent)",
  },
  "&[data-low]": { alignItems: "center", paddingBlock: 0 },
  _hover: {
    background: "color-mix(in srgb, var(--z-bg-frame) 40%, transparent)",
  },
  "&[data-widget]:hover": {
    background: "color-mix(in srgb, var(--z-bg-frame) 10%, transparent)",
  },
  _focusVisible: { borderColor: "var(--z-accent)" },
  "&[data-carried]": { opacity: 0, cursor: "grabbing" },
});

const chipTitle = css({
  minWidth: 0,
  boxSizing: "border-box",
  display: "flex",
  alignItems: "center",
  gap: "7px",
  height: "28px",
  paddingInline: "10px",
  borderRadius: "var(--z-radius-sm, 8px)",
  border: "1px solid var(--z-border-strong)",
  background: "var(--z-bg-raised)",
  color: "var(--z-fg-primary)",
  fontSize: "13px",
  fontWeight: 600,
});

const tool = css({
  all: "unset",
  position: "relative",
  flexShrink: 0,
  boxSizing: "border-box",
  cursor: "pointer",
  display: "grid",
  placeItems: "center",
  width: "28px",
  height: "28px",
  borderRadius: "var(--z-radius-sm, 8px)",
  border: "1px solid var(--z-border-strong)",
  background: "var(--z-bg-raised)",
  color: "var(--z-fg-secondary)",
  "--z-icon-color": "currentColor",
  "&[data-danger]": { color: "var(--z-danger)" },
  _hover: {
    background:
      "linear-gradient(var(--z-nav-hover), var(--z-nav-hover)), var(--z-bg-raised)",
  },
  _active: { transform: "scale(.98)" },
  _focusVisible: { outline: "2px solid var(--z-focus, var(--z-accent))" },
});

const handClass = css({
  position: "fixed",
  top: 0,
  left: 0,
  zIndex: 200,
  boxSizing: "border-box",
  display: "flex",
  alignItems: "center",
  gap: "10px",
  overflow: "hidden",
  pointerEvents: "none",
  borderRadius: "var(--z-radius-md, 10px)",
  border: "1px solid var(--z-accent)",
  background: "var(--z-bg-sidebar)",
  boxShadow: "0 12px 30px rgba(0, 0, 0, .4)",
  color: "var(--z-fg-primary)",
  fontSize: "15px",
  fontWeight: 600,
  "&:not(:has([data-part-body]))": {
    paddingInline: "16px",
    background: "var(--z-bg-raised)",
  },
  "& > [data-part-body]": { alignSelf: "stretch" },
});
