import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The old desktop app (26.x) cannot update itself: inside it, and only
// there, the web app offers the new app once a week at most.

type Shown = {
  message: string;
  action?: string;
  onAction?: () => void;
  onClose?: () => void;
};

const show = vi.fn<(opts: Shown) => string>(() => "id");
vi.mock("@revolt/ui", () => ({
  useSnackbar: () => ({ show }),
}));

import { NewDesktopOffer } from "./NewDesktopOffer";

/** The page's window, loosely: the shell objects come and go per test */
const win = window as unknown as Record<string, unknown>;

let dispose: (() => void) | undefined;

function mount() {
  document.body.innerHTML = "<div></div>";
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <NewDesktopOffer />
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
  vi.advanceTimersByTime(6000);
}

function asTauri(version = "26.5.0") {
  win.native = { versions: { desktop: () => version } };
  win.desktopConfig = { get: () => ({}) };
}

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  vi.useFakeTimers();
  localStorage.clear();
  show.mockClear();
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  delete win.native;
  delete win.desktopConfig;
  vi.useRealTimers();
});

describe("NewDesktopOffer", () => {
  it("says nothing in a browser", () => {
    mount();
    expect(show).not.toHaveBeenCalled();
  });

  it("says nothing in the new app (27 or newer)", () => {
    asTauri("27.0.0");
    mount();
    expect(show).not.toHaveBeenCalled();
  });

  it("offers the new app inside the 26.5 desktop app", () => {
    asTauri();
    mount();
    expect(show).toHaveBeenCalledTimes(1);
    expect(show.mock.calls[0][0].message).toContain("new Zrzur desktop app");
    expect(show.mock.calls[0][0].action).toBe("Download");
  });

  it("opens the download page outside the app", () => {
    asTauri();
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    mount();
    show.mock.calls[0][0].onAction?.();
    expect(open).toHaveBeenCalledWith(
      "https://zrzur.com/download",
      "_blank",
      "noopener,noreferrer",
    );
    open.mockRestore();
  });

  it("stays away for a week once closed", () => {
    asTauri();
    mount();
    show.mock.calls[0][0].onClose?.();
    dispose?.();

    show.mockClear();
    mount();
    expect(show).not.toHaveBeenCalled();

    dispose?.();
    vi.setSystemTime(Date.now() + 7 * 24 * 60 * 60 * 1000);
    mount();
    expect(show).toHaveBeenCalledTimes(1);
  });
});
