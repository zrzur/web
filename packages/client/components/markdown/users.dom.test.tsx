import { i18n } from "@lingui/core";
import { ReactiveMap } from "@solid-primitives/map";
import { render } from "solid-js/web";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

/**
 * Owner, 2026-11-29: a person in a call (on a phone) and members of his
 * server showed "Unknown user" for good. One failed fetch of the user (a
 * rate limit, a moment without connection) was never tried again.
 */

const users = new ReactiveMap<string, { displayName: string }>();
const fetchUser = vi.fn();
const client = {
  users: {
    get: (id: string) => users.get(id),
    has: (id: string) => users.has(id),
    fetch: fetchUser,
  },
  serverMembers: { getByKey: () => undefined },
};
vi.mock("@revolt/client", () => ({ useClient: () => () => client }));
vi.mock("@revolt/routing", () => ({ useSmartParams: () => () => ({}) }));

import { USER_RETRY_MS, useUser } from "./users";

const arrive = (id: string, name: string) => () => {
  users.set(id, { displayName: name });
  return Promise.resolve(users.get(id));
};
const fail = (status: number) => () =>
  Promise.reject(Object.assign(new Error("failed"), { status }));

let dispose: (() => void) | undefined;
function show(id: string) {
  const root = document.createElement("div");
  dispose = render(() => {
    const user = useUser(id);
    return <span>{user().username}</span>;
  }, root);
  return root;
}

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  vi.useFakeTimers();
  users.clear();
  fetchUser.mockReset();
});
afterEach(() => {
  dispose?.();
  vi.useRealTimers();
});

it("shows the name once a failed fetch is tried again", async () => {
  fetchUser
    .mockImplementationOnce(fail(429))
    .mockImplementationOnce(arrive("u1", "Haris"));
  const root = show("u1");
  await vi.advanceTimersByTimeAsync(0);
  expect(root.textContent).toBe("Unknown user");
  await vi.advanceTimersByTimeAsync(USER_RETRY_MS[0]);
  expect(root.textContent).toBe("Haris");
  expect(fetchUser).toHaveBeenCalledTimes(2);
});

it("keeps trying through a longer loss of connection", async () => {
  fetchUser
    .mockImplementationOnce(fail(0))
    .mockImplementationOnce(fail(0))
    .mockImplementationOnce(fail(0))
    .mockImplementationOnce(arrive("u2", "Sara"));
  const root = show("u2");
  await vi.advanceTimersByTimeAsync(
    USER_RETRY_MS[0] + USER_RETRY_MS[1] + USER_RETRY_MS[2],
  );
  expect(root.textContent).toBe("Sara");
});

it("asks once for a user shown in many places", async () => {
  fetchUser.mockImplementation(arrive("u3", "Rami"));
  const a = show("u3");
  const first = dispose;
  const b = show("u3");
  await vi.advanceTimersByTimeAsync(0);
  expect(fetchUser).toHaveBeenCalledTimes(1);
  expect(a.textContent).toBe("Rami");
  expect(b.textContent).toBe("Rami");
  first?.();
});

it("does not keep asking for a user who does not exist", async () => {
  fetchUser.mockImplementation(fail(404));
  show("gone");
  await vi.advanceTimersByTimeAsync(USER_RETRY_MS.reduce((a, b) => a + b));
  expect(fetchUser).toHaveBeenCalledTimes(1);
});

it("asks for nothing while a call is still connecting (no id yet)", async () => {
  show("");
  await vi.advanceTimersByTimeAsync(0);
  expect(fetchUser).not.toHaveBeenCalled();
});
