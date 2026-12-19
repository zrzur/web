import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/ui", () => ({
  Button: (props: { children?: unknown; onPress?: () => void }) => (
    <button type="button" onClick={() => props.onPress?.()}>
      {props.children as never}
    </button>
  ),
}));

import { DesktopReturn } from "./DesktopReturn";

const TARGET =
  "zrzur://app/connections/twitch/return?code=abc&state=d.0123456789abcdef";

describe("DesktopReturn", () => {
  let dispose: (() => void) | undefined;
  let opened: string[];

  beforeEach(() => {
    i18n.loadAndActivate({ locale: "en", messages: {} });
    window.history.replaceState(
      null,
      "",
      "/connections/twitch/return?code=abc&state=d.0123456789abcdef",
    );
    opened = [];
    // the app link is not a page jsdom can open: record it instead
    vi.spyOn(window, "location", "get").mockReturnValue({
      ...window.location,
      pathname: "/connections/twitch/return",
      set href(value: string) {
        opened.push(value);
      },
    } as unknown as Location);
  });

  afterEach(() => {
    dispose?.();
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  const mount = () => {
    const root = document.createElement("div");
    document.body.append(root);
    dispose = render(
      () => (
        <I18nProvider i18n={i18n}>
          <DesktopReturn target={TARGET} />
        </I18nProvider>
      ),
      root,
    );
    return root;
  };

  it("opens the app at once and drops the one-use code from the address", () => {
    const root = mount();
    expect(opened).toEqual([TARGET]);
    expect(window.history.state).toBeNull();
    expect(root.textContent).toContain("Back to the Zrzur app");
  });

  it("opens it again from the button", () => {
    const root = mount();
    root.querySelector("button")!.click();
    expect(opened).toEqual([TARGET, TARGET]);
    expect(root.querySelector("button")!.textContent).toBe("Open Zrzur");
  });
});
