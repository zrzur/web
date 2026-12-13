import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { MemoryRouter, Route, createMemoryHistory } from "@solidjs/router";
import { Show, createSignal } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Proposal 0041: the browser tab. The desktop app lays the real page over
// the stage; this page says where the stage is, follows where the page goes
// and steps the view aside under the app's own menus.

const browser = vi.hoisted(() => ({ on: true }));
vi.mock("@revolt/app/interface/features", () => ({
  useInAppBrowser: () => () => browser.on,
  browserBuiltIn: () =>
    !!(window as { native?: { browser?: unknown } }).native?.browser,
}));
const settings = vi.hoisted(() => ({ setValue: (() => {}) as never }));
vi.mock("@revolt/state", () => ({ useState: () => ({ settings }) }));
vi.mock("@revolt/ui", () => ({
  Header: (props: { children: unknown }) => (
    <header>{props.children as never}</header>
  ),
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <i /> }));

import { browseFromPath, browsePath } from "@revolt/state/stores/browsePlace";

import { BrowsePage } from "./BrowsePage";

type State = {
  id: number;
  url?: string;
  outside?: string;
  loading?: boolean;
};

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
const PAGE = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";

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

  it("keeps the tab's address where the page went, and offers other sites", async () => {
    const { app, tell } = fakeApp();
    (window as { native?: unknown }).native = { browser: app };
    open(browsePath(PAGE));
    await wait();
    const id = app.show.mock.calls[0][0] as number;
    tell({ id, url: "https://www.youtube.com/@zrzur", loading: false });
    await wait();
    expect(browseFromPath(history.get())).toBe(
      "https://www.youtube.com/@zrzur",
    );
    // its own move does not load the page again
    expect(app.go).not.toHaveBeenCalled();
    // another view's news is not ours
    tell({ id: id + 99, url: "https://www.youtube.com/other" });
    await wait();
    expect(browseFromPath(history.get())).toBe(
      "https://www.youtube.com/@zrzur",
    );
    // a link of another site is offered, never opened by itself
    const opened = vi.spyOn(window, "open");
    tell({ id, outside: "https://example.com/shop" });
    await wait();
    const link = document.querySelector<HTMLAnchorElement>(
      'a[href="https://example.com/shop"]',
    );
    expect(link?.target).toBe("_blank");
    expect(document.body.textContent).toContain("example.com");
    expect(opened).not.toHaveBeenCalled();
  });

  it("shows no hidden marks that could turn the address around", async () => {
    const { app, tell } = fakeApp();
    (window as { native?: unknown }).native = { browser: app };
    open(browsePath(PAGE));
    await wait();
    const id = app.show.mock.calls[0][0] as number;
    tell({ id, url: "https://www.youtube.com/@a%E2%80%AEgpj.exe" });
    await wait();
    expect(document.body.textContent).toContain("/@agpj.exe");
    expect(document.body.textContent).not.toContain("\u202e");
  });

  it("two parts on a page: the newest has the view, the other waits for a click", async () => {
    const { app } = fakeApp();
    (window as { native?: unknown }).native = { browser: app };
    const part = (path: string) => {
      const h = createMemoryHistory();
      h.set({ value: path });
      return (
        <MemoryRouter history={h}>
          <Route path="/browse/:page?" component={BrowsePage} />
        </MemoryRouter>
      );
    };
    document.body.innerHTML = '<div id="root"></div>';
    const [second, setSecond] = createSignal(false);
    dispose = render(
      () => (
        <I18nProvider i18n={i18n}>
          {part(browsePath(PAGE))}
          <Show when={second()}>
            {part(browsePath("https://kick.com/xqc"))}
          </Show>
        </I18nProvider>
      ),
      document.getElementById("root")!,
    );
    await wait();
    setSecond(true);
    await wait(1000);
    // the newest part took it once; no passing it back and forth
    const calls = app.show.mock.calls.map((c) => c[1]);
    expect(calls.at(-1)).toBe("https://kick.com/xqc");
    expect(calls.length).toBeLessThanOrEqual(3);
    const here = [...document.querySelectorAll("button")].find(
      (b) => b.textContent === "Watch here",
    );
    expect(here).toBeTruthy();
    here!.click();
    await wait();
    expect(app.show.mock.calls.at(-1)![1]).toBe(PAGE);
  });

  it("has nothing to type: not a browser to wander the web in", async () => {
    const { app } = fakeApp();
    (window as { native?: unknown }).native = { browser: app };
    open(browsePath(PAGE));
    await wait();
    expect(document.querySelector("input")).toBeNull();
    expect(document.body.textContent).toContain("youtube.com");
  });

  it("steps aside under a menu of the app, and closes (sound too) with the page", async () => {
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
    dispose?.();
    dispose = undefined;
    expect(app.close).toHaveBeenCalled();
  });

  it("takes a pasted link of a watch site in the bar, and nothing else", async () => {
    const { app } = fakeApp();
    (window as { native?: unknown }).native = { browser: app };
    open(browsePath(PAGE));
    await wait();
    const address = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Address"]',
    )!;
    address.click();
    await wait();
    const input = document.querySelector<HTMLInputElement>("input")!;
    input.value = "https://evil.example/login";
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    await wait();
    expect(document.body.textContent).toContain(
      "Only links of video and live sites open here.",
    );
    expect(browseFromPath(history.get())).toBe(PAGE);
    input.value = "https://kick.com/xqc";
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    await wait(300);
    expect(browseFromPath(history.get())).toBe("https://kick.com/xqc");
    expect(app.show.mock.calls.at(-1)![1]).toBe("https://kick.com/xqc");
  });

  it("shows a mute button while the site plays sound", async () => {
    const { app, tell } = fakeApp();
    (window as { native?: unknown }).native = { browser: app };
    open(browsePath(PAGE));
    await wait();
    expect(document.querySelector('button[aria-label="Mute"]')).toBeNull();
    tell({ id: 1, audio: true, muted: false } as never);
    await wait();
    document
      .querySelector<HTMLButtonElement>('button[aria-label="Mute"]')!
      .click();
    expect(app.go).toHaveBeenCalledWith(1, "mute");
    tell({ id: 1, audio: true, muted: true } as never);
    await wait();
    expect(
      document.querySelector('button[aria-label="Unmute"]'),
    ).not.toBeNull();
  });
});

describe("BrowsePage while off, or on the web", () => {
  it("draws no view and only offers the link", async () => {
    const { app } = fakeApp();
    (window as { native?: unknown }).native = { browser: app };
    browser.on = false;
    open(browsePath(PAGE));
    await wait();
    expect(app.show).not.toHaveBeenCalled();
    expect(
      document.querySelector(`a[href="${PAGE}"]`)?.getAttribute("target"),
    ).toBe("_blank");
    // in the desktop app the person can turn it on from here, and only so
    const set = vi.fn();
    settings.setValue = set as never;
    const turnOn = [...document.querySelectorAll("button")].find(
      (button) => button.textContent === "Turn on",
    );
    expect(set).not.toHaveBeenCalled();
    turnOn!.click();
    expect(set).toHaveBeenCalledWith("advanced:browser", true);
    browser.on = true;
  });

  it("refuses an address of another site", async () => {
    const { app } = fakeApp();
    (window as { native?: unknown }).native = { browser: app };
    open(browsePath("https://example.com/"));
    await wait();
    expect(app.show).not.toHaveBeenCalled();
  });
});
