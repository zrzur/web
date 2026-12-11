import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { createSignal } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Reaction chips under a message: a click shows at once, quick clicks send
// one request at a time (not one per click), and a refused request puts
// the chip back as the server has it.

vi.mock("@revolt/app", () => ({ useMessage: () => ({ reactPicker: null }) }));
vi.mock("@revolt/markdown", () => ({
  Emoji: (props: { emoji: string }) => <span>{props.emoji}</span>,
}));
vi.mock("@revolt/markdown/users", () => ({
  useUsers: (ids: () => string[]) => () =>
    ids().map((id) => ({ id, username: id })),
}));
vi.mock("@revolt/ui/components/floating", () => ({
  Tooltip: (props: { children: unknown }) => props.children as never,
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <span /> }));
vi.mock("../../../design/RollingCount", () => ({
  RollingCount: (props: { value: number }) => (
    <span data-count>{props.value}</span>
  ),
  bounceEmoji: () => {},
}));

import { Reactions } from "./Reactions";

const ME = "me";

let root: HTMLDivElement;
let dispose: () => void;

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  root = document.createElement("div");
  document.body.append(root);
});

afterEach(() => {
  dispose?.();
  root.remove();
});

/** a deferred request the test settles by hand */
function pending() {
  let resolve!: () => void;
  let reject!: (e: Error) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

function mount(users: string[]) {
  const [reactions, setReactions] = createSignal(
    new Map([["👍", new Set(users)]]),
  );
  const calls: { kind: "add" | "remove"; done: ReturnType<typeof pending> }[] =
    [];
  const call = (kind: "add" | "remove") => {
    const done = pending();
    calls.push({ kind, done });
    return done.promise;
  };
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <Reactions
          reactions={reactions()}
          interactions={undefined as never}
          userId={ME}
          addReaction={() => call("add")}
          removeReaction={() => call("remove")}
        />
      </I18nProvider>
    ),
    root,
  );
  const chip = () =>
    root.querySelector<HTMLButtonElement>("button[aria-pressed]");
  const count = () => chip()?.querySelector("[data-count]")?.textContent;
  /** the server's event: set who has reacted */
  const server = (list: string[]) =>
    setReactions(new Map([["👍", new Set(list)]]));
  return { chip, count, calls, server };
}

describe("Reactions", () => {
  it("shows a click at once, before the server answers", () => {
    const r = mount(["ana"]);
    expect(r.chip()!.getAttribute("aria-pressed")).toBe("false");
    r.chip()!.click();
    expect(r.chip()!.getAttribute("aria-pressed")).toBe("true");
    expect(r.count()).toBe("2");
    expect(r.calls.map((c) => c.kind)).toEqual(["add"]);
  });

  it("sends one request at a time however fast the clicks", async () => {
    const r = mount(["ana"]);
    for (let i = 0; i < 5; i++) r.chip()!.click();
    // five clicks: on, off, on, off, on; only the first request is out
    expect(r.calls).toHaveLength(1);
    expect(r.chip()!.getAttribute("aria-pressed")).toBe("true");
    r.calls[0].done.resolve();
    await flush();
    // the last click wanted "on", and "on" was sent: nothing more
    expect(r.calls).toHaveLength(1);
  });

  it("follows up once when the last click differs from what was sent", async () => {
    const r = mount(["ana"]);
    r.chip()!.click(); // on
    r.chip()!.click(); // off
    r.calls[0].done.resolve();
    await flush();
    expect(r.calls.map((c) => c.kind)).toEqual(["add", "remove"]);
    r.calls[1].done.resolve();
    await flush();
    expect(r.chip()!.getAttribute("aria-pressed")).toBe("false");
    expect(r.count()).toBe("1");
  });

  it("puts the chip back when the server refuses", async () => {
    const r = mount(["ana"]);
    r.chip()!.click();
    expect(r.count()).toBe("2");
    r.calls[0].done.reject(new Error("429"));
    await flush();
    expect(r.chip()!.getAttribute("aria-pressed")).toBe("false");
    expect(r.count()).toBe("1");
  });

  it("hides the chip at once when your reaction was the only one", () => {
    const r = mount([ME]);
    r.chip()!.click();
    expect(r.chip()).toBeNull();
  });

  it("agrees with the server's event once it arrives", async () => {
    const r = mount(["ana"]);
    r.chip()!.click();
    r.calls[0].done.resolve();
    await flush();
    r.server(["ana", ME]);
    await flush();
    expect(r.chip()!.getAttribute("aria-pressed")).toBe("true");
    expect(r.count()).toBe("2");
    // someone else removes theirs later: the count follows the server
    r.server([ME]);
    await flush();
    expect(r.count()).toBe("1");
  });
});
