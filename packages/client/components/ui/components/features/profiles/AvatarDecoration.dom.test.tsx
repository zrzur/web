import { createSignal } from "solid-js";
import { render } from "solid-js/web";

import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("@revolt/instance", () => ({
  useInstance: () => ({ mediaUrl: "https://files.test" }),
}));
vi.mock("../../design/Avatar", async () => {
  const { createContext } = await import("solid-js");
  return { AvatarDecoratedContext: createContext(false) };
});
vi.mock("./NameplateMotion", () => ({ useDesignMotion: () => () => false }));

import { AvatarDecoration } from "./AvatarDecoration";
import { ASK_AGAIN } from "./askAgain";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("shows no broken box for a frame that fails, and asks for it again", () => {
  const host = document.createElement("div");
  const dispose = render(
    () => (
      <AvatarDecoration
        decoration="c:01ARZ3NDEKTSV4RRFFQ69G5FAV"
        file="abc"
        size={32}
      >
        <i />
      </AvatarDecoration>
    ),
    host,
  );
  const art = () => host.querySelector("img")!;
  const first = art();
  expect(first.hasAttribute("data-hidden")).toBe(true);
  first.dispatchEvent(new Event("error"));
  expect(art().hasAttribute("data-hidden")).toBe(true);
  vi.advanceTimersByTime(ASK_AGAIN[0] * 1.5);
  // a new picture, so the browser really asks again
  expect(art()).not.toBe(first);
  art().dispatchEvent(new Event("load"));
  expect(art().hasAttribute("data-hidden")).toBe(false);
  dispose();
});

it("keeps the frame when the person changes and the picture does not", () => {
  const host = document.createElement("div");
  const [user, setUser] = createSignal({ file: "abc", status: "Online" });
  const dispose = render(
    () => (
      <AvatarDecoration
        decoration="c:01ARZ3NDEKTSV4RRFFQ69G5FAV"
        file={user().file}
        size={32}
      >
        <i />
      </AvatarDecoration>
    ),
    host,
  );
  const art = () => host.querySelector("img")!;
  art().dispatchEvent(new Event("load"));
  setUser({ file: "abc", status: "Idle" });
  expect(art().hasAttribute("data-hidden")).toBe(false);
  // another frame is another picture: hidden until it is in
  setUser({ file: "def", status: "Idle" });
  expect(art().hasAttribute("data-hidden")).toBe(true);
  dispose();
});
