import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { MemoryRouter, Route, createMemoryHistory } from "@solidjs/router";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Proposal 0041: the browser tab. The desktop app lays the real page over
// the stage; this page says where the stage is, follows where the page goes
// and steps the view aside under the app's own menus.

const tabs = vi.hoisted(() => ({ on: true, openPath: vi.fn(() => true) }));
vi.mock("@revolt/app/interface/desktop/tabs/TabsContext", () => ({
  useTabs: () => ({ enabled: () => tabs.on, openPath: tabs.openPath }),
}));
vi.mock("@revolt/ui", () => ({
  Header: (props: { children: unknown }) => (
    <header>{props.children as never}</header>
  ),
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <i /> }));

import { browseFromPath, browsePath } from "@revolt/state/stores/browsePlace";

import { BrowsePage } from "./BrowsePage";

type State = { id: number; url?: string; popup?: string; loading?: boolean };

function fakeApp() {
  let listener: ((state: State) => void) | undefined;
  const app = {
    show: vi.fn(async (..._args: unknown[]) => undefined),
    hide: vi.fn(),
    close: vi.fn(),
    go: vi.fn(async (..._args: unknown[]) => undefined),
    onState: vi.fn((callback: (state: State) => void) => {
      listener = callback;
      return () => (listener = undefined);
    }),
  };
  return { app, tell: (state: State) => listener?.(state) };
}

let dispose: (() => void) | undefined;
let history: ReturnType<typeof createMemoryHistory>;

function open(path: string) {
  history = createMemoryHistory();
  history.set({ value: path });
  document.body.innerHTML = '<div id="root"></div>';
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <MemoryRouter history={history}>
          <Route path="/browse/:page?" component={BrowsePage} />
          <Route path="/video/*" component={() => <p>video</p>} />
        </MemoryRouter>
      </I18nProvider>
    ),
    document.getElementById("root")!,
  );
}

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
const PAGE = "https://example.com/start";

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  vi.useFakeTimers({ shouldAdvanceTime: true });
  window.scrollTo = vi.fn() as never;
  // the stage has a size (jsdom lays nothing out)
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    left: 300,
    top: 48,
    right: 1100,
    bottom: 800,
    width: 800,
    height: 752,
    x: 300,
    y: 48,
    toJSON: () => ({}),
  });
});
afterEach(() => {
  dispose?.();
  vi.useRealTimers();
  vi.restoreAllMocks();
  delete (window as { native?: unknown }).native;
});

describe("BrowsePage in the desktop app", () => {
  it("lays the view over the stage at the page's address", async () => {
    const { app } = fakeApp();
    (window as { native?: unknown }).native = { browser: app };
    open(browsePath(PAGE));
    await wait();
    expect(app.show).toHaveBeenCalledWith(expect.any(Number), PAGE, {
      x: 300,
      y: 48,
      width: 800,
      height: 752,
    });
  });

  it("keeps the tab's address where the page went, and opens pop-ups as tabs", async () => {
    const { app, tell } = fakeApp();
    (window as { native?: unknown }).native = { browser: app };
    open(browsePath(PAGE));
    await wait();
    const id = app.show.mock.calls[0][0] as number;
    tell({ id, url: "https://example.com/next", loading: false });
    await wait();
    expect(browseFromPath(history.get())).toBe("https://example.com/next");
    // its own move does not load the page again
    expect(app.go).not.toHaveBeenCalled();
    // another view's news is not ours
    tell({ id: id + 99, url: "https://evil.example/" });
    await wait();
    expect(browseFromPath(history.get())).toBe("https://example.com/next");
    tell({ id, popup: "https://example.com/popup" });
    expect(tabs.openPath).toHaveBeenCalledWith(
      browsePath("https://example.com/popup"),
    );
  });

  it("opens a typed address in the view, and searches words", async () => {
    const { app } = fakeApp();
    (window as { native?: unknown }).native = { browser: app };
    open(browsePath(PAGE));
    await wait();
    const input = document.querySelector("input")!;
    input.value = "zrzur.com";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.form!.requestSubmit();
    await wait();
    expect(app.go).toHaveBeenCalledWith(
      expect.any(Number),
      "open",
      "https://zrzur.com/",
    );
  });

  it("steps aside under a menu of the app, and when the page closes", async () => {
    const { app } = fakeApp();
    (window as { native?: unknown }).native = { browser: app };
    open(browsePath(PAGE));
    await wait();
    const menu = document.createElement("div");
    menu.setAttribute("role", "menu");
    document.body.append(menu);
    await vi.advanceTimersByTimeAsync(250);
    expect(app.hide).toHaveBeenCalled();
    menu.remove();
    app.show.mockClear();
    await vi.advanceTimersByTimeAsync(250);
    expect(app.show).toHaveBeenCalled();
    app.hide.mockClear();
    dispose?.();
    dispose = undefined;
    expect(app.hide).toHaveBeenCalled();
  });
});

describe("BrowsePage on the web", () => {
  it("opens a page in a new browser tab, and plays a video here", async () => {
    const opened = vi.spyOn(window, "open").mockReturnValue(null);
    open("/browse");
    await wait();
    const input = document.querySelector("input")!;
    input.value = "https://example.com/";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.form!.requestSubmit();
    expect(opened).toHaveBeenCalledWith(
      "https://example.com/",
      "_blank",
      "noopener,noreferrer",
    );
    input.value = "https://youtu.be/dQw4w9WgXcQ";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.form!.requestSubmit();
    await wait();
    expect(history.get()).toBe("/video/youtube/dQw4w9WgXcQ");
  });
});
