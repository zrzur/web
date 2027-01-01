/* eslint-disable @typescript-eslint/no-explicit-any -- test doubles */
// The tall arrangement drawn: parts stand where the grid puts them, are
// added from the gallery, moved and resized with the keyboard and by hand,
// and nothing is drawn again when it only moves.
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { batch, onMount } from "solid-js";
import { createStore } from "solid-js/store";
import { render } from "solid-js/web";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
  type Part,
  cleanParts,
  fresh,
} from "@revolt/state/stores/screenLayoutLogic";

const made = vi.hoisted(() => vi.fn());
const navigate = vi.hoisted(() => vi.fn());
const fake = vi.hoisted(() => ({}) as { state: any });

vi.mock("@revolt/state", () => ({ useState: () => fake.state }));
vi.mock("@revolt/state/stores/screenPictures", () => ({
  sweepPictures: vi.fn(async () => {}),
  keepPicture: vi.fn(),
  readPicture: vi.fn(async () => undefined),
  PICTURE_TYPES: "image/png",
}));
vi.mock("@revolt/client", () => ({
  useClient: () => () => ({
    channels: { get: () => undefined, toList: () => [] },
    servers: { get: () => undefined },
  }),
}));
vi.mock("@revolt/routing", () => ({
  useNavigate: () => navigate,
  useSmartParams: () => () => ({}),
  paramsFromPathname: () => ({}),
}));
vi.mock("@revolt/common", () => ({
  useDevice: () => ({ layout: () => "desktop" }),
}));
vi.mock("@revolt/common/lib/sideWindow", () => ({ openInWindow: vi.fn() }));
vi.mock("@revolt/keybinds/quickSwitch", () => ({ channelListed: () => true }));
vi.mock("@revolt/modal", () => ({ useModals: () => ({ openModal: vi.fn() }) }));
vi.mock("@revolt/i18n", () => ({
  timeLocale: () => ["en", { formats: { LT: "HH:mm" } }],
}));
vi.mock("@revolt/app/interface/desktop/tabs/TabsContext", () => ({
  useTabs: () => undefined,
}));
vi.mock("@revolt/app/interface/desktop/placeLabel", () => ({
  usePlaceLabel: () => (path: string) => ({
    name: path === "/friends" ? "Friends" : path,
    icon: "users",
  }),
}));
vi.mock("@revolt/app/interface/channels/conversationName", () => ({
  conversationName: () => "",
}));
vi.mock("@revolt/app/interface/features", () => ({
  useFeature: () => () => true,
}));
vi.mock("@revolt/app/menus/ContextMenu", () => ({
  ContextMenu: () => null,
  ContextMenuButton: () => null,
  ContextMenuDivider: () => null,
}));
vi.mock("@revolt/ui", () => ({
  Avatar: () => <span />,
  Button: (props: any) => (
    <button
      aria-label={props["aria-label"]}
      disabled={props.isDisabled}
      onClick={() => props.onPress()}
    >
      {props.children}
    </button>
  ),
  Dialog: (props: any) => (
    <>{props.show ? <div role="dialog">{props.children}</div> : null}</>
  ),
}));
vi.mock("@revolt/ui/motion", () => ({ useStillMotion: () => () => true }));
vi.mock("@revolt/ui/icons/Icon", () => ({
  Icon: (props: { name: string }) => <i data-icon={props.name} />,
}));
vi.mock("@revolt/ui/components/features/profiles/GroupPicture", () => ({
  GroupPicture: () => <span />,
}));
vi.mock("./CallPane", () => ({ CallPane: () => <div data-call /> }));
vi.mock("./widgets/People", () => ({
  VoiceNow: () => <div />,
  FriendsOnline: () => <div />,
  Conversations: () => <div />,
}));
vi.mock("./widgets/Events", () => ({ ComingEvents: () => <div /> }));
vi.mock("./panes", () => ({
  searchField: "",
  channelIcon: () => "hash",
  ChannelsPane: () => <div data-channels />,
  ChipsLine: () => <div data-chips />,
  MembersPane: () => {
    onMount(() => made("members"));
    return <div data-members />;
  },
  MentionsPane: () => <div />,
  CallChatPane: () => <div />,
  StagePane: () => <div data-stage />,
  PlacePane: (props: any) => <div data-place={props.path} />,
  PlacePicker: (props: any) => (
    <button data-picker onClick={() => props.onPick("/friends")} />
  ),
}));

import {
  arranging,
  startArranging,
  stopArranging,
} from "@revolt/app/interface/screenArranging";

import ScreenParts from "./ScreenParts";

const W = 1000;
const H = 1008;
const [store, setStore] = createStore<{ parts: Part[]; mode: string }>({
  parts: [],
  mode: "off",
});
const kinds = () =>
  store.parts.map((part) => (part.beside ? "+" : "") + part.kind).join();
let dispose: (() => void) | undefined;
const $ = <T extends HTMLElement>(selector: string) =>
  document.querySelector(selector) as T;
const all = (selector: string) => [...document.querySelectorAll(selector)];
const box = (kind: string) => $(`[data-part][data-kind="${kind}"]`);
const cover = (kind: string) =>
  $(`[data-cover="${box(kind).getAttribute("data-part")}"]`);
const key = (el: Element, name: string, shiftKey = false) =>
  el.dispatchEvent(
    new KeyboardEvent("keydown", { key: name, shiftKey, bubbles: true }),
  );
const pointer = (el: EventTarget, type: string, x: number, y: number) =>
  el.dispatchEvent(
    Object.assign(
      new MouseEvent(type, {
        clientX: x,
        clientY: y,
        button: 0,
        bubbles: true,
      }),
      { pointerId: 1 },
    ),
  );

function mount(parts: Part[]) {
  setStore("parts", cleanParts(parts));
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <ScreenParts>
          <p data-page>page</p>
        </ScreenParts>
      </I18nProvider>
    ),
    $("#root"),
  );
}

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.innerHTML = '<div id="floating"></div><div id="root"></div>';
  Object.assign(globalThis, { floating: () => {}, scrollable: () => {} });
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get: () => W,
  });
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get: () => H,
  });
  (globalThis as any).CSS ??= {};
  CSS.escape ??= (text) => text;
  HTMLElement.prototype.setPointerCapture = () => {};
  fake.state = {
    settings: {},
    ordering: { orderedServers: () => [], orderedConversations: () => [] },
    screenLayout: {
      get parts() {
        return store.parts;
      },
      get mode() {
        return store.mode;
      },
      text: "normal",
      setups: [],
      arrangement: "own",
      setParts: (next: Part[]) => setStore("parts", cleanParts(next)),
      setMode: (mode: string) => setStore("mode", mode),
      turnOnToArrange: () => setStore("mode", "always"),
      picturesUsed: () => new Set(),
    },
  };
  made.mockClear();
  navigate.mockClear();
});
afterEach(() => {
  stopArranging(fake.state);
  dispose?.();
  vi.useRealTimers();
});

it("parts stand in rows, and beside each other", () => {
  mount([
    { id: "a", kind: "chips", size: 5 },
    { id: "b", kind: "here", size: 50 },
    { id: "c", kind: "members", size: 45 },
    { id: "d", kind: "clock", size: 45, beside: true },
  ]);
  expect(box("chips").style.height).toBe("48px");
  expect(box("here").style.top).toBe("56px");
  expect(box("here").style.width).toBe("1000px");
  expect(box("members").style.top).toBe(box("clock").style.top);
  expect(box("clock").style.getPropertyValue("inset-inline-start")).toBe(
    "504px",
  );
  expect($("[data-page]")).not.toBeNull();
  // the chips and the clock have no bar, the others do
  expect(all("[data-part-bar]")).toHaveLength(2);
  // no line where there is nothing to give: under the chips
  expect(all("[role='separator'][aria-orientation='horizontal']")).toHaveLength(
    1,
  );
});

it("the clock sleeps until the next minute, and stops with its part", () => {
  vi.useFakeTimers({ now: new Date(2027, 0, 1, 9, 5, 30) });
  mount([
    { id: "b", kind: "here", size: 80 },
    { id: "d", kind: "clock", size: 20 },
  ]);
  const time = () => box("clock").querySelector("time")!.textContent;
  expect(time()).toBe("09:05");
  expect(box("clock").textContent).toContain("Friday 1 January");
  expect(vi.getTimerCount()).toBe(1);
  vi.advanceTimersByTime(30_030);
  expect(time()).toBe("09:06");
  setStore("parts", cleanParts([{ id: "b", kind: "here", size: 80 }]));
  expect(vi.getTimerCount()).toBe(0);
});

it("adds from the gallery; what is there already cannot be added twice", () => {
  mount(fresh("own"));
  startArranging(fake.state);
  expect(store.mode).toBe("always");
  $<HTMLButtonElement>("[data-arrange-bar] button[aria-label='Add']").click();
  const offer = (name: string) =>
    $<HTMLButtonElement>(`[data-offer="${name}"]`);
  expect(offer("chips").disabled).toBe(true);
  expect(offer("clock").disabled).toBe(false);
  offer("clock").click();
  expect(kinds()).toBe("chips,here,clock");
  expect($("[role='dialog']")).toBeNull();
  // a place asks at once which one; its cover makes way for the list
  $<HTMLButtonElement>("[data-arrange-bar] button[aria-label='Add']").click();
  offer("place").click();
  expect(kinds()).toBe("chips,here,clock,place");
  expect(cover("place")).toBeNull();
  $("[data-picker]").click();
  expect(store.parts[3].path).toBe("/friends");
  expect($("[data-place='/friends']")).not.toBeNull();
  // Undo goes back step by step
  const undo = $<HTMLButtonElement>(
    "[data-arrange-bar] button[aria-label='Undo']",
  );
  undo.click();
  undo.click();
  expect(kinds()).toBe("chips,here,clock");
  undo.click();
  expect(kinds()).toBe("chips,here");
  expect(undo.disabled).toBe(true);
});

it("arranges with the keyboard, and keeps the focus on the part", async () => {
  mount([
    { id: "b", kind: "here", size: 40 },
    { id: "c", kind: "members", size: 40 },
    { id: "d", kind: "clock", size: 20 },
  ]);
  startArranging(fake.state);
  cover("clock").focus();
  key(cover("clock"), "ArrowUp");
  expect(kinds()).toBe("here,clock,members");
  await Promise.resolve();
  expect(document.activeElement).toBe(cover("clock"));
  key(cover("clock"), "ArrowLeft");
  expect(kinds()).toBe("here,+clock,members");
  const before = store.parts[1].wide!;
  key(cover("clock"), "ArrowLeft", true);
  // with Shift its line moves instead: the last of a row gives way
  expect(store.parts[1].wide).toBeLessThan(before);
  // the members' list was made once, wherever it went
  expect(made).toHaveBeenCalledTimes(1);
  key(cover("clock"), "Delete");
  expect(kinds()).toBe("here,members");
  // where you are stays
  key(cover("here"), "Delete");
  expect(kinds()).toBe("here,members");
  key(document.body, "Escape");
  expect(arranging()).toBe(false);
});

it("carries a part by hand and drops it where the others made room", () => {
  vi.useFakeTimers({ now: 1_000_000 });
  mount([
    { id: "b", kind: "here", size: 50 },
    { id: "c", kind: "members", size: 30 },
    { id: "d", kind: "events", size: 20 },
  ]);
  startArranging(fake.state);
  pointer(cover("events"), "pointerdown", 500, 900);
  // not yet: a press is no lift
  pointer(window, "pointermove", 502, 901);
  expect($("[data-hand]")).toBeNull();
  pointer(window, "pointermove", 500, 3);
  expect($("[data-hand]")).not.toBeNull();
  vi.advanceTimersByTime(400);
  // shown there, saved only when let go
  expect(box("events").style.top).toBe("0px");
  expect(kinds()).toBe("here,members,events");
  pointer(window, "pointerup", 500, 3);
  expect(kinds()).toBe("events,here,members");
  expect($("[data-hand]")).toBeNull();
  // Escape puts a lifted part back, and the arranging goes on
  pointer(cover("events"), "pointerdown", 500, 20);
  pointer(window, "pointermove", 500, 1000);
  vi.advanceTimersByTime(400);
  key(document.body, "Escape");
  expect(kinds()).toBe("events,here,members");
  expect(arranging()).toBe(true);
});

it("a dragged line resizes, a double click folds the row above it", () => {
  mount([
    { id: "b", kind: "here", size: 50 },
    { id: "c", kind: "members", size: 50 },
  ]);
  const line = () => $("[role='separator']");
  pointer(line(), "pointerdown", 500, 504);
  pointer(line(), "pointermove", 500, 604);
  pointer(line(), "pointermove", 500, 554);
  expect(box("here").style.height).toBe("550px");
  expect($("[data-part-bar]").textContent).toContain("1000 × 550");
  pointer(line(), "pointerup", 500, 554);
  expect($("[data-part-bar]").textContent).not.toContain("×");
  key(line(), "ArrowUp", true);
  expect(box("here").style.height).toBe("430px");
  line().dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  expect(box("here").style.height).toBe("30px");
  expect(store.parts[0].folded).toBe(true);
});

it("shortcuts open their place, and ask to be chosen while there are none", () => {
  mount([
    { id: "b", kind: "here", size: 80 },
    { id: "d", kind: "shortcuts", size: 20 },
  ]);
  const own = () => box("shortcuts");
  own().querySelector("button")!.click();
  const pick = (name: string) =>
    all("[role='dialog'] button").find((el) =>
      el.textContent!.includes(name),
    ) as HTMLButtonElement;
  batch(() => pick("Friends").click());
  expect(store.parts[1].items).toEqual(["/friends"]);
  expect(pick("Friends").getAttribute("aria-pressed")).toBe("true");
  (own().querySelector("button") as HTMLElement).click();
  expect(navigate).toHaveBeenCalledWith("/friends");
});
