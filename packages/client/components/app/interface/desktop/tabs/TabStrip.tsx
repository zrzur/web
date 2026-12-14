import {
  For,
  Show,
  createMemo,
  createSignal,
  onCleanup,
  onMount,
} from "solid-js";
import { Portal } from "solid-js/web";

import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/solid/macro";
import { createDateNow } from "@solid-primitives/date";
import { css } from "styled-system/css";
import { styled } from "styled-system/jsx";

import { useFeature } from "@revolt/app/interface/features";
import {
  ContextMenu,
  ContextMenuButton,
  ContextMenuDivider,
} from "@revolt/app/menus/ContextMenu";
import { useClient } from "@revolt/client";
import { openInWindow } from "@revolt/common/lib/sideWindow";
import { activeKeymap } from "@revolt/keybinds/active";
import type { ShortcutId } from "@revolt/keybinds/keymap";
import { comboKeys } from "@revolt/keybinds/keymapRules";
import { useVoice } from "@revolt/rtc";
import { useState } from "@revolt/state";
import { tabPlace } from "@revolt/state/stores/tabPlace";
import { Tab, tabPath } from "@revolt/state/stores/tabsLogic";
import { isVideoAddress } from "@revolt/state/stores/videoPlace";
import { Avatar } from "@revolt/ui";
import { Icon } from "@revolt/ui/icons/Icon";

import { useScreenLayoutOn } from "../../screenLayoutActive";
import { usePlaceLabel } from "../placeLabel";
import { useTabs } from "./TabsContext";

/** "12:05" or "1:02:03" */
export function callTime(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** The page's writing direction, kept up to date when the language changes */
function useDirection() {
  const root = document.documentElement;
  const [dir, setDir] = createSignal<"rtl" | "ltr">(
    root.dir === "rtl" ? "rtl" : "ltr",
  );
  const watch = new MutationObserver(() =>
    setDir(root.dir === "rtl" ? "rtl" : "ltr"),
  );
  watch.observe(root, { attributes: true, attributeFilter: ["dir"] });
  onCleanup(() => watch.disconnect());
  return dir;
}

/** The running time of the call, ticking only while it is shown */
function CallTimer(props: { since: number }) {
  const [now] = createDateNow(1000);
  return <>{callTime(now().getTime() - props.since)}</>;
}

/** Key caps for a tooltip: "Ctrl" "T", or "⌘" "T" on a Mac */
function Keys(props: { label: string; keys: string[] }) {
  return (
    <TipBody>
      <span>{props.label}</span>
      <Show when={props.keys.length}>
        <TipKeys>
          <For each={props.keys}>{(key) => <kbd>{key}</kbd>}</For>
        </TipKeys>
      </Show>
    </TipBody>
  );
}

const isNative = typeof window !== "undefined" && !!window.native;
/** The person asked for less motion */
const reducedMotion = () =>
  typeof matchMedia !== "undefined" &&
  matchMedia("(prefers-reduced-motion: reduce)").matches;
const isMac =
  typeof navigator !== "undefined" && navigator.platform.startsWith("Mac");
/** A key's name as printed on this system's keyboard */
const capOf = (key: string) =>
  isMac
    ? ((
        { Mod: "⌘", Ctrl: "⌃", Alt: "⌥", Shift: "⇧" } as Record<string, string>
      )[key] ?? key)
    : key === "Mod"
      ? "Ctrl"
      : key;

/** The keys a shortcut has now (the person may have changed them) */
function keysFor(id: ShortcutId): string[] {
  const combo = activeKeymap().byId[id];
  return combo ? comboKeys(combo).map(capOf) : [];
}

/** A shortcut's keys at the end of a menu row */
function MenuKeys(props: { keys: string[] }) {
  return (
    <Show when={props.keys.length}>
      <TipKeys data-menu-keys aria-hidden="true">
        <For each={props.keys}>{(key) => <kbd>{key}</kbd>}</For>
      </TipKeys>
    </Show>
  );
}

/**
 * The tab bar in the title bar (in-app tabs, P7-19), drawn while tabs are on:
 * back and forward in the tab's own history, search (the quick switcher),
 * the tabs, and + for a new one. Discord's layout, in Zrzur's colours.
 */
export function TabStrip() {
  const tabs = useTabs()!;
  const state = useState();
  const client = useClient();
  const voice = useVoice();
  const placeLabel = usePlaceLabel();
  // a tall window in parts: the second tab shows in a part (proposal 0040)
  const partsOn = useScreenLayoutOn();
  // the page's direction: in Arabic the bar mirrors, as the server list
  // under it does (owner, 2026-12-11), starting at the right
  const pageDir = useDirection();
  const { t } = useLingui();

  /** A tooltip with its keys (desktop keys only in the desktop app) */
  const tip = (label: string, keys: string[] = [], desktopKeys = true) => ({
    placement: "bottom" as const,
    content: () => (
      <Keys label={label} keys={desktopKeys && !isNative ? [] : keys} />
    ),
    aria: label,
  });

  /** What a background tab's place has going on */
  const activity = (tab: Tab) => {
    const place = tabPlace(tabPath(tab));
    const c = client();
    if (place.kind === "channel") {
      const channel = c?.channels.get(place.channelId);
      const inCall =
        voice.state() === "CONNECTED" &&
        voice.channel()?.id === place.channelId;
      const since = inCall ? voice.connection()?.since : undefined;
      if (!channel) return { since };
      const muted = state.notifications.isMuted(channel);
      return {
        since,
        mentions: channel.mentions?.size ?? 0,
        unread: !muted && !!channel.unread,
      };
    }
    if (place.kind === "server") {
      const server = c?.servers.get(place.serverId);
      if (!server) return {};
      const muted = state.notifications.isMuted(server);
      return {
        mentions: server.mentions?.length ?? 0,
        unread: !muted && !!server.unread,
      };
    }
    return {};
  };

  // dragging: the tab moves as the pointer passes the middle of another;
  // pulled down into the page, it opens there in split view
  const [dragging, setDragging] = createSignal<string>();
  /** Where a tab pulled into the page would go (split view), on screen */
  const [dropArea, setDropArea] = createSignal<DOMRect>();
  let strip!: HTMLDivElement;
  let start:
    | {
        id: string;
        x: number;
        y: number;
        pointer: number;
        front?: string;
        /** Where on the tab it was picked up (px from its left edge) */
        grab: number;
      }
    | undefined;

  /** The tab element of a tab id */
  const itemOf = (id: string) =>
    strip.querySelector<HTMLElement>(`[data-tab-id="${id}"]`);

  /**
   * The dragged tab sits under the pointer, inside the bar. Its place in
   * the row is measured without the shift, then shifted to the pointer.
   */
  const follow = (clientX: number) => {
    const item = start && itemOf(start.id);
    if (!item) return;
    item.style.transform = "";
    const r = item.getBoundingClientRect();
    const bar = strip.getBoundingClientRect();
    const left = Math.max(
      bar.left,
      Math.min(bar.right - r.width, clientX - start!.grab),
    );
    item.style.transform = `translateX(${left - r.left}px)`;
  };

  /**
   * A change of the row (a tab moved or closed), the other tabs sliding to
   * their new places instead of jumping (the way channels move in the
   * channel list)
   */
  const slide = (change: () => void, skip?: string) => {
    const items = [...strip.querySelectorAll<HTMLElement>("[data-tab-id]")];
    const before = new Map(
      items.map((el) => [el, el.getBoundingClientRect().left]),
    );
    change();
    if (reducedMotion()) return;
    for (const el of items) {
      if (el.dataset.tabId === skip || !el.isConnected) continue;
      const delta = before.get(el)! - el.getBoundingClientRect().left;
      if (!delta) continue;
      el.animate(
        [{ transform: `translateX(${delta}px)` }, { transform: "none" }],
        { duration: 180, easing: EASE_OUT },
      );
    }
  };
  const moveSmoothly = (id: string, to: number) =>
    slide(() => tabs.move(id, to), id);
  /** Closed with the pointer: the tabs after it slide into its place */
  const closeSmoothly = (id: string) => slide(() => tabs.close(id), id);

  /**
   * Switching with the pointer: the front tab's tile glides from the tab
   * that was in front to the new one (where the page went). Picked up
   * from where it is when switched again mid-way. With the keyboard
   * (Ctrl+Tab, Ctrl+1…9) the switch stays instant.
   */
  let ghost!: HTMLSpanElement;
  let gliding: { animation: Animation; to: HTMLElement } | undefined;
  const glide = (from: string | undefined, to: string) => {
    if (!from || from === to || reducedMotion()) return;
    const old = itemOf(from);
    const next = itemOf(to);
    if (!old || !next) return;
    const start = (gliding ? ghost : old).getBoundingClientRect();
    if (gliding) {
      gliding.animation.cancel();
      delete gliding.to.dataset.arriving;
    }
    ghost.style.left = `${next.offsetLeft}px`;
    ghost.style.top = `${next.offsetTop}px`;
    ghost.style.width = `${next.offsetWidth}px`;
    ghost.style.height = `${next.offsetHeight}px`;
    ghost.dataset.on = "true";
    next.dataset.arriving = "true";
    const end = next.getBoundingClientRect();
    const animation = ghost.animate(
      [
        {
          transform: `translateX(${start.left - end.left}px) scaleX(${start.width / Math.max(end.width, 1)})`,
        },
        { transform: "none" },
      ],
      { duration: 200, easing: EASE_IN_OUT },
    );
    const run = { animation, to: next };
    gliding = run;
    animation.onfinish = () => {
      if (gliding !== run) return;
      gliding = undefined;
      delete next.dataset.arriving;
      delete ghost.dataset.on;
    };
  };

  const onPointerDown = (event: PointerEvent, tab: Tab) => {
    if (event.button !== 0) return;
    const front = tabs.tabs()?.active;
    const item = itemOf(tab.id);
    start = {
      id: tab.id,
      x: event.clientX,
      y: event.clientY,
      pointer: event.pointerId,
      front,
      grab: item ? event.clientX - item.getBoundingClientRect().left : 0,
    };
    // a tab switches on press, as in a browser: no wait for the release
    tabs.activate(tab.id);
    glide(front, tab.id);
  };

  /** The half of the page a tab pulled down would take (inline end) */
  const splitArea = () => {
    const page = document.querySelector(".app_body");
    if (!page) return;
    const r = page.getBoundingClientRect();
    const half = r.width / 2;
    return new DOMRect(
      pageDir() === "rtl" ? r.left : r.left + half,
      r.top,
      half,
      r.height,
    );
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!start || event.pointerId !== start.pointer) return;
    if (!dragging()) {
      if (
        Math.abs(event.clientX - start.x) < 5 &&
        Math.abs(event.clientY - start.y) < 5
      )
        return;
      setDragging(start.id);
      strip.setPointerCapture(event.pointerId);
    }
    // below the bar: split view (with two tabs or more)
    const bar = strip.getBoundingClientRect();
    if (
      event.clientY > bar.bottom + 24 &&
      (tabs.tabs()?.tabs.length ?? 0) > 1
    ) {
      if (!dropArea()) setDropArea(splitArea());
      follow(event.clientX);
      return;
    }
    if (dropArea()) setDropArea(undefined);
    follow(event.clientX);
    const items = [...strip.querySelectorAll<HTMLElement>("[data-tab-id]")];
    const from = items.findIndex((el) => el.dataset.tabId === start!.id);
    // the tab under the pointer, not counting the dragged one (it sits
    // under the pointer itself)
    const over = items.findIndex((el, index) => {
      if (index === from) return false;
      const r = el.getBoundingClientRect();
      return event.clientX >= r.left && event.clientX <= r.right;
    });
    if (over < 0 || over === from) return;
    // past the middle of the tab it is over, in the direction it travels
    const r = items[over].getBoundingClientRect();
    const middle = r.left + r.width / 2;
    // (the dragged tab is shifted on screen: its order says where it was)
    // the dragged tab is shifted on screen: its order says where it was
    // (right to left in Arabic, so later tabs sit further left)
    const toRight = pageDir() === "rtl" ? over < from : over > from;
    if (toRight ? event.clientX > middle : event.clientX < middle)
      moveSmoothly(start.id, over);
  };
  const endDrag = (event: PointerEvent) => {
    if (dragging() && strip.hasPointerCapture(event.pointerId))
      strip.releasePointerCapture(event.pointerId);
    // let go over the page: the tab opens beside the one that was in front
    if (dropArea() && start && event.type === "pointerup") {
      const { id, front } = start;
      if (front && front !== id) tabs.splitPair(front, id);
      else tabs.split(id);
    }
    setDropArea(undefined);
    // the dragged tab glides into its place in the row
    const item = start && dragging() ? itemOf(start.id) : undefined;
    if (item?.style.transform) {
      const shift = item.style.transform;
      item.style.transform = "";
      item.animate([{ transform: shift }, { transform: "none" }], {
        duration: reducedMotion() ? 0 : 160,
        easing: "cubic-bezier(0.2, 0.8, 0.2, 1)",
      });
    }
    // the click that ends a drag does not switch tabs
    if (dragging()) setTimeout(() => setDragging(undefined));
    start = undefined;
  };

  /** Arrows move along the tabs, mirrored in right-to-left languages */
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const list = tabs.tabs()?.tabs ?? [];
    let step = 0;
    if (event.key === "ArrowRight") step = pageDir() === "rtl" ? -1 : 1;
    if (event.key === "ArrowLeft") step = pageDir() === "rtl" ? 1 : -1;
    if (!step) return;
    event.preventDefault();
    const next = list[(index + step + list.length) % list.length];
    if (!next) return;
    tabs.activate(next.id);
    queueMicrotask(() =>
      strip
        .querySelector<HTMLElement>(`[data-tab-id="${next.id}"] [role=tab]`)
        ?.focus(),
    );
  };

  const ownWindow = useFeature("advanced:own_window");
  const menu = (tab: Tab) => (
    <ContextMenu style={{ "white-space": "nowrap" }}>
      <ContextMenuButton
        icon={<Icon name="push-pin" size={18} />}
        onClick={() => tabs.pin(tab.id)}
        actionIcon={<MenuKeys keys={keysFor("tab_pin")} />}
      >
        <Show when={tab.pinned} fallback={<Trans>Pin tab</Trans>}>
          <Trans>Unpin tab</Trans>
        </Show>
      </ContextMenuButton>
      {/* one tab for videos (oneVideoTab): no copy of it, no own window */}
      <Show when={!tabs.full() && !isVideoAddress(tabPath(tab))}>
        <ContextMenuButton
          icon={<Icon name="copy" size={18} />}
          onClick={() => tabs.duplicate(tab.id)}
          actionIcon={<MenuKeys keys={keysFor("tab_duplicate")} />}
        >
          <Trans>Duplicate tab</Trans>
        </ContextMenuButton>
      </Show>
      <Show when={ownWindow() && !isVideoAddress(tabPath(tab))}>
        <ContextMenuButton
          icon={<Icon name="app-window" size={18} />}
          onClick={() => openInWindow(tabPath(tab))}
        >
          <Trans>Open in a new window</Trans>
        </ContextMenuButton>
      </Show>
      {/* the only tab: split view opens with Home beside it */}
      <Show when={(tabs.tabs()?.tabs.length ?? 0) === 1}>
        <ContextMenuButton
          icon={<Icon name="split-view" size={18} />}
          onClick={() => tabs.split()}
          actionIcon={<MenuKeys keys={keysFor("tab_split")} />}
        >
          <Show when={partsOn()} fallback={<Trans>Open in split view</Trans>}>
            <Trans>Open in a part</Trans>
          </Show>
        </ContextMenuButton>
        <ContextMenuButton
          icon={<Icon name="plus" size={18} />}
          onClick={() => tabs.openHome()}
          actionIcon={<MenuKeys keys={keysFor("tab_new")} />}
        >
          <Trans>New tab</Trans>
        </ContextMenuButton>
      </Show>
      <Show when={(tabs.tabs()?.tabs.length ?? 0) > 1}>
        <Show
          when={
            tabs.tabs()?.split &&
            (tab.id === tabs.tabs()?.active || tab.id === tabs.tabs()?.split)
          }
          fallback={
            <ContextMenuButton
              icon={<Icon name="split-view" size={18} />}
              onClick={() => tabs.split(tab.id)}
            >
              <Show
                when={partsOn()}
                fallback={<Trans>Open in split view</Trans>}
              >
                <Trans>Open in a part</Trans>
              </Show>
            </ContextMenuButton>
          }
        >
          <ContextMenuButton
            icon={<Icon name="arrows-left-right" size={18} />}
            onClick={() => tabs.swap()}
          >
            <Trans>Swap sides</Trans>
          </ContextMenuButton>
          <ContextMenuButton
            icon={<Icon name="split-view" size={18} />}
            onClick={() => tabs.closeSplit()}
          >
            <Show when={partsOn()} fallback={<Trans>Close split view</Trans>}>
              <Trans>One tab only</Trans>
            </Show>
          </ContextMenuButton>
        </Show>
        <ContextMenuDivider />
        <ContextMenuButton
          icon={<Icon name="x" size={18} />}
          onClick={() => tabs.close(tab.id)}
          actionIcon={<MenuKeys keys={keysFor("tab_close")} />}
        >
          <Trans>Close tab</Trans>
        </ContextMenuButton>
        <ContextMenuButton onClick={() => tabs.closeOthers(tab.id)}>
          <Trans>Close other tabs</Trans>
        </ContextMenuButton>
        <ContextMenuButton onClick={() => tabs.closeRight(tab.id)}>
          {/* toward the end of the row: left in Arabic */}
          <Show
            when={pageDir() === "rtl"}
            fallback={<Trans>Close tabs to the right</Trans>}
          >
            <Trans>Close tabs to the left</Trans>
          </Show>
        </ContextMenuButton>
      </Show>
      <Show when={tabs.canReopen()}>
        <ContextMenuDivider />
        <ContextMenuButton
          icon={<Icon name="arrow-counter-clockwise" size={18} />}
          onClick={() => tabs.reopen()}
          actionIcon={<MenuKeys keys={keysFor("tab_reopen")} />}
        >
          <Trans>Reopen closed tab</Trans>
        </ContextMenuButton>
      </Show>
    </ContextMenu>
  );

  // the tabs by id, and their ids in order (a new list only when a tab
  // opens, closes or moves: navigating changes neither)
  const byId = createMemo(
    () => new Map((tabs.tabs()?.tabs ?? []).map((tab) => [tab.id, tab])),
  );
  const ids = createMemo(
    () => (tabs.tabs()?.tabs ?? []).map((tab) => tab.id),
    undefined,
    {
      equals: (a, b) => a.length === b.length && a.every((v, k) => v === b[k]),
    },
  );

  /** The bar's menu: a new tab and split view */
  const barMenu = () => (
    <ContextMenu style={{ "white-space": "nowrap" }}>
      {/* all nine open: no new tab (the + button says so) */}
      <Show when={!tabs.full()}>
        <ContextMenuButton
          icon={<Icon name="plus" size={18} />}
          onClick={() => tabs.openHome()}
          actionIcon={<MenuKeys keys={keysFor("tab_new")} />}
        >
          <Trans>New tab</Trans>
        </ContextMenuButton>
      </Show>
      <Show when={tabs.canReopen()}>
        <ContextMenuButton
          icon={<Icon name="arrow-counter-clockwise" size={18} />}
          onClick={() => tabs.reopen()}
          actionIcon={<MenuKeys keys={keysFor("tab_reopen")} />}
        >
          <Trans>Reopen closed tab</Trans>
        </ContextMenuButton>
      </Show>
      <Show
        when={tabs.tabs()?.split}
        fallback={
          <ContextMenuButton
            icon={<Icon name="split-view" size={18} />}
            onClick={() => tabs.split()}
            actionIcon={<MenuKeys keys={keysFor("tab_split")} />}
          >
            <Show when={partsOn()} fallback={<Trans>Split view</Trans>}>
              <Trans>A second tab in a part</Trans>
            </Show>
          </ContextMenuButton>
        }
      >
        <ContextMenuButton
          icon={<Icon name="arrows-left-right" size={18} />}
          onClick={() => tabs.swap()}
          actionIcon={<MenuKeys keys={keysFor("tab_swap")} />}
        >
          <Trans>Swap sides</Trans>
        </ContextMenuButton>
        <ContextMenuButton
          icon={<Icon name="split-view" size={18} />}
          onClick={() => tabs.closeSplit()}
          actionIcon={<MenuKeys keys={keysFor("tab_split")} />}
        >
          <Show when={partsOn()} fallback={<Trans>Close split view</Trans>}>
            <Trans>One tab only</Trans>
          </Show>
        </ContextMenuButton>
      </Show>
    </ContextMenu>
  );

  // the first tab starts over the sidebar's edge, wherever the bar starts:
  // in the browser at the window's edge, in the desktop app after its logo
  // (owner, 2026-12-11). The gap before it is the rail's width less where
  // the gap itself begins, measured; it does not move what it measures.
  let lead: HTMLDivElement | undefined;
  const [leadWidth, setLeadWidth] = createSignal<number>();
  const measureLead = () => {
    if (!lead) return;
    const rail =
      parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue(
          "--z-rail-width",
        ),
      ) || 72;
    const box = lead.getBoundingClientRect();
    const from =
      getComputedStyle(lead).direction === "rtl"
        ? window.innerWidth - box.right
        : box.left;
    // less the 6 px gap between it and the first tab; past the rail
    // already (the logo fills it), it pulls the tabs back instead
    setLeadWidth(Math.round(rail - from - 6));
  };
  onMount(() => {
    measureLead();
    window.addEventListener("resize", measureLead);
    onCleanup(() => window.removeEventListener("resize", measureLead));
  });

  return (
    <div
      class={barClass}
      dir={pageDir()}
      style={{ "-webkit-app-region": "no-drag" }}
      // right click on the bar itself (not on a tab): the bar's own menu,
      // never the browser's
      use:floating={{ contextMenu: barMenu }}
    >
      {/* back and forward over the server rail, where the logo was
          (owner, 2026-12-11): the first tab starts at the sidebar's edge */}
      <Nav
        ref={lead}
        style={
          leadWidth() === undefined
            ? undefined
            : {
                width: `${Math.max(0, leadWidth()!)}px`,
                "margin-inline-end": `${Math.min(0, leadWidth()!)}px`,
              }
        }
      >
        <button
          class={navClass}
          type="button"
          aria-label={t`Go back`}
          disabled={!tabs.canGo(-1)}
          onClick={() => tabs.go(-1)}
          use:floating={{ tooltip: tip(t`Go back`) }}
        >
          {/* the arrows mirror with the page (styles.css) */}
          <Icon name="arrow-left" size={16} />
        </button>
        <button
          class={navClass}
          type="button"
          aria-label={t`Go forward`}
          disabled={!tabs.canGo(1)}
          onClick={() => tabs.go(1)}
          use:floating={{ tooltip: tip(t`Go forward`) }}
        >
          <Icon name="arrow-right" size={16} />
        </button>
      </Nav>
      <Strip
        ref={strip}
        role="tablist"
        aria-label={t`Tabs`}
        data-dragging={!!dragging()}
        data-single={(tabs.tabs()?.tabs.length ?? 0) < 2}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {/* by id: a tab whose place changes keeps its element (no redraw,
            no entrance again) */}
        <For each={ids()}>
          {(id, index) => {
            let last = byId().get(id)!;
            const tab = () => (last = byId().get(id) ?? last);
            const front = () => tabs.tabs()?.active === id;
            // split view: the tab shown beside the front one
            const side = () => tabs.tabs()?.split === id;
            const focused = () => {
              const value = tabs.tabs();
              if (!value?.split) return front();
              return value.sideFocus ? side() : front();
            };
            const label = createMemo(() => placeLabel(tabPath(tab()), true));
            // a tab on screen shows no news of its own
            const news = createMemo(() =>
              front() || side() ? {} : activity(tab()),
            );
            const inCall = () => news().since !== undefined;
            const kind = () => tabPlace(tabPath(tab())).kind;
            const title = () =>
              label().serverName
                ? `${label().name} · ${label().serverName}`
                : label().name;
            return (
              <div
                class={itemClass}
                data-tab-id={id}
                data-front={front() || side()}
                data-side={side()}
                data-focused={!!tabs.tabs()?.split && focused()}
                data-pinned={tab().pinned}
                data-call={inCall()}
                data-dragged={dragging() === id}
                use:floating={{ contextMenu: () => menu(tab()) }}
                onAuxClick={(event: MouseEvent) => {
                  // middle click closes
                  if (event.button === 1) {
                    event.preventDefault();
                    closeSmoothly(id);
                  }
                }}
                onMouseDown={(event: MouseEvent) => {
                  // no auto-scroll circle on middle click
                  if (event.button === 1) event.preventDefault();
                }}
              >
                <TabButton
                  role="tab"
                  aria-selected={focused()}
                  tabIndex={focused() ? 0 : -1}
                  title={title()}
                  onPointerDown={(event: PointerEvent) =>
                    onPointerDown(event, tab())
                  }
                  onClick={() => {
                    if (dragging()) return;
                    tabs.activate(id);
                    // split view: the view picked takes the keyboard, so
                    // what is typed goes into its message box, not the tab
                    // button (owner, 2026-12-11)
                    if (tabs.tabs()?.split) focusComposer();
                  }}
                  onKeyDown={(event: KeyboardEvent) =>
                    onKeyDown(event, index())
                  }
                >
                  <Show when={side()}>
                    <Mark
                      data-split
                      role="img"
                      aria-label={t`Shown in split view`}
                    >
                      <Icon name="split-view" size={13} />
                    </Mark>
                  </Show>
                  {/* pinned: no pin mark, the place's own icon only (owner,
                      2026-12-11); screen readers still hear it */}
                  <Show when={tab().pinned}>
                    <span class={srOnly}>{t`Pinned tab`}</span>
                  </Show>
                  <Picture>
                    <Show
                      when={label().image !== undefined || !label().icon}
                      fallback={<Icon name={label().icon!} size={16} />}
                    >
                      <Avatar
                        size={20}
                        src={label().image}
                        fallback={label().name}
                        shape={
                          label().serverName || kind() === "server"
                            ? "rounded-square"
                            : "circle"
                        }
                      />
                    </Show>
                  </Picture>
                  {/* a server's channel: # before its name, a speaker for a
                      voice channel or a call */}
                  <Show when={label().serverName}>
                    <Mark data-kind>
                      <Icon
                        name={
                          inCall() || label().voice ? "speaker-high" : "hash"
                        }
                        size={14}
                      />
                    </Mark>
                  </Show>
                  {/* the name in its own direction (Arabic reads right to left
                      inside a bar that keeps its order) */}
                  <Name dir="auto">{label().name}</Name>
                  <Show when={inCall()}>
                    <Call>
                      <CallTimer since={news().since!} />
                    </Call>
                  </Show>
                  <Show when={!inCall() && news().mentions}>
                    <Count
                      aria-label={t`${plural(news().mentions ?? 0, {
                        one: "# mention",
                        other: "# mentions",
                      })}`}
                    >
                      {news().mentions! > 99 ? "99+" : news().mentions}
                    </Count>
                  </Show>
                  <Show when={!inCall() && !news().mentions && news().unread}>
                    <Dot aria-label={t`Unread messages`} />
                  </Show>
                </TabButton>
                {/* a pinned tab has no close button: its menu (right click) has it */}
                <Show
                  when={!tab().pinned && (tabs.tabs()?.tabs.length ?? 0) > 1}
                >
                  <button
                    class={closeClass}
                    type="button"
                    aria-label={t`Close tab`}
                    onClick={() => closeSmoothly(id)}
                    use:floating={{
                      tooltip: tip(t`Close tab`, keysFor("tab_close")),
                    }}
                  >
                    <Icon name="x" size={13} />
                  </button>
                </Show>
              </div>
            );
          }}
        </For>
        <span ref={ghost} class={ghostClass} aria-hidden="true" />
        <button
          class={addClass}
          type="button"
          disabled={tabs.full()}
          aria-label={t`New tab`}
          onClick={() => tabs.openHome()}
          use:floating={{
            tooltip: tabs.full()
              ? tip(t`You can have up to 9 tabs`)
              : tip(t`New tab`, keysFor("tab_new")),
          }}
        >
          <Icon name="plus" size={16} />
        </button>
      </Strip>
      {/* a tab pulled down into the page: where it will open */}
      <Show when={dropArea()}>
        {(area) => (
          <Portal>
            <DropHint
              style={{
                left: `${area().left}px`,
                top: `${area().top}px`,
                width: `${area().width}px`,
                height: `${area().height}px`,
              }}
            >
              <Icon name="split-view" size={28} />
              <span>
                <Trans>Drop to open in split view</Trans>
              </span>
            </DropHint>
          </Portal>
        )}
      </Show>
    </div>
  );
}

const barClass = css({
  flex: 1,
  display: "flex",
  alignItems: "center",
  gap: "6px",
  height: "100%",
  minWidth: 0,
  paddingInline: "4px",
  // tab names are not text to select (a stray drag would leave a
  // selection that the browser's menu then offers to copy)
  userSelect: "none",
  _phone: { display: "none" },
});

/**
 * Split view: the message box of the view with the focus, once the views
 * have changed (the side view or the main page beside it)
 */
function focusComposer() {
  requestAnimationFrame(() => {
    const side = document.querySelector("[data-split-side]");
    const inSide = side?.getAttribute("data-focused") === "true";
    const boxes = [
      ...document.querySelectorAll<HTMLElement>(
        "[contenteditable='true'][role='textbox'], textarea",
      ),
    ].filter((box) => !!side?.contains(box) === inSide);
    boxes.at(-1)?.focus();
  });
}

const Nav = styled("div", {
  base: {
    flexShrink: 0,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "2px",
    // as wide as the server rail, so the first tab starts where the
    // sidebar under it starts (owner, 2026-12-11): the rail, less the
    // bar's 4 px edge and the 6 px gap to the tabs
    width: "calc(var(--z-rail-width, 72px) - 10px)",
  },
});

const iconButton = {
  all: "unset",
  position: "relative",
  boxSizing: "border-box",
  flexShrink: 0,
  display: "grid",
  placeItems: "center",
  borderRadius: "6px",
  color: "var(--z-fg-secondary)",
  "--z-icon-color": "currentColor",
  cursor: "pointer",
  transition: "background-color 0.12s ease, color 0.12s ease",
  _hover: {
    background: "var(--z-nav-hover)",
    color: "var(--z-fg-primary)",
  },
  "&:focus-visible": {
    outline: "2px solid var(--z-accent)",
    outlineOffset: "-2px",
  },
  "&:disabled": {
    cursor: "default",
    opacity: 0.35,
    _hover: { background: "none", color: "var(--z-fg-secondary)" },
  },
} as const;

const navClass = css({ ...iconButton, width: "28px", height: "28px" });

/** Strong curves (animate skill): on screen moves, and arrivals */
const EASE_IN_OUT = "cubic-bezier(0.77, 0, 0.175, 1)";
const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";

/** The front tab's tile while it glides to the new front tab */
const ghostClass = css({
  position: "absolute",
  display: "none",
  zIndex: 0,
  borderRadius: "9px",
  pointerEvents: "none",
  transformOrigin: "left center",
  background: "var(--z-bg-sidebar, var(--z-bg-raised))",
  boxShadow: "inset 0 0 0 1px var(--z-border-subtle, rgb(255 255 255 / 0.06))",
  "&[data-on='true']": { display: "block" },
});

const Strip = styled("div", {
  base: {
    position: "relative",
    flex: 1,
    display: "flex",
    alignItems: "center",
    // room between the tabs (owner, 2026-12-11: they touched)
    gap: "6px",
    height: "100%",
    minWidth: 0,
    overflow: "hidden",
    "&[data-dragging='true']": { cursor: "grabbing" },
  },
});

/** Read out, not shown */
const srOnly = css({
  position: "absolute",
  width: "1px",
  height: "1px",
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
});

/** Tabs share the width (as Discord's), each at most 240 px */
const itemClass = css({
  position: "relative",
  display: "flex",
  alignItems: "center",
  flex: "0 1 232px",
  minWidth: "96px",
  height: "32px",
  borderRadius: "9px",
  color: "var(--z-fg-muted)",
  zIndex: 1,
  transition: "background-color 0.12s ease, color 0.12s ease",
  animation: "zTabIn 0.18s cubic-bezier(0.23, 1, 0.32, 1)",
  "@media (prefers-reduced-motion: reduce)": {
    animation: "zFadeIn 0.18s ease",
  },

  _hover: {
    background: "var(--z-nav-hover)",
    color: "var(--z-fg-primary)",
  },
  // the front tab in the sidebar's own colour, not a lighter tile
  // (owner, 2026-12-11: too light beside the rest)
  "&[data-front='true']": {
    background: "var(--z-bg-sidebar, var(--z-bg-raised))",
    color: "var(--z-fg-primary)",
    boxShadow:
      "inset 0 0 0 1px var(--z-border-subtle, rgb(255 255 255 / 0.06))",
  },
  // split view: the side the person works in, a quiet line under its tab
  // (no colour: owner, 2026-12-11)
  "&[data-focused='true']::after": {
    content: '""',
    position: "absolute",
    insetInline: "12px",
    bottom: "-4px",
    height: "2px",
    borderRadius: "2px",
    background: "var(--z-fg-muted)",
    opacity: 0.6,
  },
  // in a call in this tab: green, with the call's time
  "&[data-call='true']": {
    color: "var(--z-status-success)",
    "--z-icon-color": "var(--z-status-success)",
  },
  // the tile is still gliding here: drawn by the glide, not the tab
  "&[data-arriving='true']": {
    background: "transparent",
    boxShadow: "none",
    transition: "color 0.12s ease",
  },
  // picked up: lifted over the others, under the pointer
  "&[data-dragged='true']": {
    zIndex: 2,
    cursor: "grabbing",
    background: "var(--z-bg-raised)",
    boxShadow:
      "0 6px 18px rgb(0 0 0 / 0.4), 0 0 0 1px var(--z-border-subtle, rgb(255 255 255 / 0.08))",
  },
  // the close button only on the front tab and under the pointer
  "&:not([data-front='true']):not(:hover):not(:focus-within) button:not([role=tab])":
    { visibility: "hidden" },
});

const TabButton = styled("button", {
  base: {
    all: "unset",
    position: "relative",
    boxSizing: "border-box",
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flex: 1,
    minWidth: 0,
    height: "100%",
    paddingInlineStart: "12px",
    paddingInlineEnd: "6px",
    cursor: "default",
    fontSize: "13px",
    fontWeight: 500,
    "&:focus-visible": {
      outline: "2px solid var(--z-accent)",
      outlineOffset: "-2px",
      borderRadius: "8px",
    },
  },
});

const Picture = styled("span", {
  base: {
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    width: "20px",
    height: "20px",
    "--z-icon-color": "currentColor",
  },
});

const Mark = styled("span", {
  base: {
    flexShrink: 0,
    display: "grid",
    placeItems: "center",
    color: "var(--z-fg-muted)",
    "--z-icon-color": "currentColor",
    marginInlineEnd: "-2px",
  },
});

const Name = styled("span", {
  base: {
    flex: 1,
    minWidth: 0,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
});

const Call = styled("span", {
  base: {
    flexShrink: 0,
    fontFamily: "var(--z-font-mono, ui-monospace, monospace)",
    fontSize: "12px",
    fontWeight: 500,
    fontVariantNumeric: "tabular-nums",
    color: "var(--z-status-success)",
    direction: "ltr",
    paddingInlineEnd: "4px",
  },
});

const Count = styled("span", {
  base: {
    flexShrink: 0,
    minWidth: "16px",
    height: "16px",
    paddingInline: "4px",
    borderRadius: "8px",
    display: "grid",
    placeItems: "center",
    fontSize: "11px",
    fontWeight: 700,
    color: "#fff",
    background: "var(--z-mention-badge, var(--z-status-error))",
  },
});

const Dot = styled("span", {
  base: {
    flexShrink: 0,
    width: "8px",
    height: "8px",
    borderRadius: "50%",
    background: "var(--z-fg-primary)",
    marginInline: "4px",
  },
});

const closeClass = css({
  ...iconButton,
  width: "22px",
  height: "22px",
  marginInlineEnd: "3px",
  color: "var(--z-fg-muted)",
});

const addClass = css({
  ...iconButton,
  width: "30px",
  height: "30px",
  marginInlineStart: "4px",
});

const TipBody = styled("span", {
  base: {
    display: "inline-flex",
    alignItems: "center",
    gap: "10px",
  },
});

const TipKeys = styled("span", {
  base: {
    display: "inline-flex",
    gap: "4px",
    direction: "ltr",
    // in a menu row: at its far end, quieter than the words
    "&[data-menu-keys]": {
      marginInlineStart: "auto",
      paddingInlineStart: "20px",
      color: "var(--z-fg-muted)",
      "& kbd": { fontSize: "11px", minWidth: "18px", height: "18px" },
    },
    "& kbd": {
      fontFamily: "inherit",
      fontSize: "11px",
      fontWeight: 600,
      minWidth: "20px",
      height: "20px",
      paddingInline: "5px",
      display: "inline-grid",
      placeItems: "center",
      borderRadius: "5px",
      background: "var(--z-bg-input, rgb(255 255 255 / 0.08))",
      boxShadow: "inset 0 -1px 0 rgb(0 0 0 / 0.35)",
    },
  },
});

const DropHint = styled("div", {
  base: {
    position: "fixed",
    zIndex: 100,
    pointerEvents: "none",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "10px",
    borderRadius: "12px",
    border: "2px dashed color-mix(in srgb, var(--z-accent) 70%, transparent)",
    background: "color-mix(in srgb, var(--z-accent) 12%, transparent)",
    color: "var(--z-fg-primary)",
    "--z-icon-color": "var(--z-accent)",
    fontSize: "14px",
    fontWeight: 600,
    animation: "zTabIn 0.14s ease-out",
    "@media (prefers-reduced-motion: reduce)": { animation: "none" },
  },
});
