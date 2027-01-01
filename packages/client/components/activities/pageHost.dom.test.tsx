import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ALLOW, PageHost, Presses, SANDBOX } from "./pageHost";

const at = {
  start: "http://app1.localhost:4000/.zrzur/start?ticket=T",
  origin: "http://app1.localhost:4000",
};
let host: PageHost | undefined;
const heard = { message: vi.fn(), loaded: vi.fn(), flood: vi.fn() };
let clock = 0;

function open() {
  host = new PageHost(at, heard, "Game", () => clock);
  document.body.append(host.frame);
  return host;
}
function say(
  data: unknown,
  more: { origin?: string; source?: MessageEventSource | null } = {},
) {
  window.dispatchEvent(
    new MessageEvent("message", {
      data,
      origin: at.origin,
      source: host!.frame.contentWindow,
      ...more,
    }),
  );
}

beforeEach(() => {
  clock = 0;
  vi.clearAllMocks();
});
afterEach(() => {
  host?.gone();
  host = undefined;
  document.body.innerHTML = "";
});

describe("the frame of a page", () => {
  it("is sandboxed: no top window, no windows, no dialogs, no downloads", () => {
    const { frame } = open();
    expect(frame.getAttribute("sandbox")).toBe(SANDBOX);
    expect(SANDBOX.split(" ").sort()).toEqual([
      "allow-forms",
      "allow-pointer-lock",
      "allow-same-origin",
      "allow-scripts",
    ]);
    for (const no of ["top-navigation", "popups", "modals", "downloads"])
      expect(SANDBOX).not.toContain(no);
    // which app it is, never which room
    expect(frame.referrerPolicy).toBe("origin");
  });

  it("has neither camera, microphone, screen, place nor clipboard", () => {
    expect(open().frame.getAttribute("allow")).toBe(ALLOW);
    for (const no of [
      "camera",
      "microphone",
      "display-capture",
      "geolocation",
      "clipboard-read",
      "clipboard-write",
      "fullscreen",
      "payment",
    ])
      expect(ALLOW).toContain(`${no} 'none'`);
  });

  it("is never made for the app's own origin", () => {
    expect(
      () =>
        new PageHost(
          { start: `${location.origin}/x`, origin: location.origin },
          heard,
          "Game",
        ),
    ).toThrow();
    expect(document.querySelector("iframe")).toBeNull();
  });
});

describe("what is heard", () => {
  it("takes a text of this frame and this origin", () => {
    open();
    say("[1]");
    expect(heard.message).toHaveBeenCalledExactlyOnceWith("[1]");
  });

  it("refuses the right frame with another origin", () => {
    open();
    for (const origin of [
      "http://app2.localhost:4000",
      "https://app1.localhost:4000",
      "http://app1.localhost:4001",
      "http://app1.localhost:4000.evil.example",
      "null",
      "",
      location.origin,
    ])
      say("[1]", { origin });
    expect(heard.message).not.toHaveBeenCalled();
  });

  it("refuses the right origin from another window", () => {
    open();
    const other = document.createElement("iframe");
    document.body.append(other);
    for (const source of [window, other.contentWindow, null])
      say("[1]", { source });
    expect(heard.message).not.toHaveBeenCalled();
  });

  it("refuses what is no text", () => {
    open();
    for (const data of [{ a: 1 }, 1, null, ["x"]]) say(data);
    expect(heard.message).not.toHaveBeenCalled();
  });

  it("closes a page that floods, and hears nothing more once gone", () => {
    const h = open();
    for (let i = 0; i < 5000 && !heard.flood.mock.calls.length; i++) say("[1]");
    expect(heard.flood).toHaveBeenCalled();
    const before = heard.message.mock.calls.length;
    const source = h.frame.contentWindow;
    h.gone();
    clock = 1e9;
    say("[1]", { source });
    expect(heard.message).toHaveBeenCalledTimes(before);
    expect(document.querySelector("iframe")).toBeNull();
  });
});

describe("what is said", () => {
  it("goes to that one origin, never to everybody", () => {
    const h = open();
    const post = vi
      .spyOn(h.frame.contentWindow!, "postMessage")
      .mockImplementation(() => undefined);
    h.post([1, {}]);
    expect(post).toHaveBeenCalledExactlyOnceWith([1, {}], at.origin);
    h.gone();
    h.post([1, {}]);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("cannot be pressed while one of our boxes is open", () => {
    const h = open();
    h.hold(true);
    expect(h.frame.inert).toBe(true);
    expect(h.frame.style.pointerEvents).toBe("none");
    h.hold(false);
    expect(h.frame.inert).toBe(false);
  });
});

describe("a press in the page", () => {
  const active = (isActive: boolean) =>
    Object.defineProperty(navigator, "userActivation", {
      configurable: true,
      value: { isActive },
    });
  it("counts only with the keys in the frame and none in the app", () => {
    const h = open();
    let now = 100_000;
    const p = new Presses(() => now);
    active(true);
    expect(p.inPage(h.frame)).toBe(false);
    h.frame.tabIndex = 0;
    h.frame.focus();
    expect(document.activeElement).toBe(h.frame);
    expect(p.inPage(h.frame)).toBe(true);
    window.dispatchEvent(new Event("pointerdown"));
    expect(p.inPage(h.frame)).toBe(false);
    now += 5_001;
    expect(p.inPage(h.frame)).toBe(true);
    active(false);
    expect(p.inPage(h.frame)).toBe(false);
    p.gone();
  });
});
