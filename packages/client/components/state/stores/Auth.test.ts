import { describe, expect, it, vi } from "vitest";

vi.mock("@revolt/common", () => ({ CONFIGURATION: {} }));

import { Auth, TypeAuth } from "./Auth";

function makeStore(initial: TypeAuth = {}) {
  const box: { auth: TypeAuth } = { auth: initial };
  const state = {
    get: () => box.auth,
    set: (_key: string, field: keyof TypeAuth, value: never) => {
      box.auth = { ...box.auth, [field]: value };
    },
  };
  return new Auth(state as never);
}

const session = { _id: "s", token: "t", userId: "u", valid: true };

describe("the remembered name", () => {
  it("is kept for the session", () => {
    const auth = makeStore({ session });
    auth.setName("Alice");
    expect(auth.getName()).toBe("Alice");
  });

  it("is not kept without a session", () => {
    const auth = makeStore();
    auth.setName("Alice");
    expect(auth.getName()).toBeUndefined();
  });

  it("goes away on sign-out", () => {
    const auth = makeStore({ session, name: "Alice" });
    auth.removeSession();
    expect(auth.getName()).toBeUndefined();
  });

  it("does not carry over to the next account", () => {
    const auth = makeStore({ session, name: "Alice" });
    auth.setSession({ ...session, _id: "other" });
    expect(auth.getName()).toBeUndefined();
  });

  it("is dropped from stored data that has no valid session", () => {
    const auth = makeStore();
    expect(auth.clean({ name: "Alice" }).name).toBeUndefined();
    expect(auth.clean({ session, name: "Alice" }).name).toBe("Alice");
    expect(auth.clean({ session, name: 5 as never }).name).toBeUndefined();
  });
});

describe("accounts on this device", () => {
  const other = { _id: "s2", token: "t2", userId: "u2", valid: true };

  it("lists the one session of a device from before switching", () => {
    const auth = makeStore();
    const cleaned = auth.clean({ session, name: "Alice" });
    expect(cleaned.accounts).toEqual([{ session, name: "Alice" }]);
  });

  it("keeps the other accounts when one more signs in", () => {
    const auth = makeStore({ session, accounts: [{ session }] });
    auth.setSession(other);
    expect(auth.getAccounts().map((a) => a.session.userId)).toEqual([
      "u2",
      "u",
    ]);
  });

  it("switches to a saved account and back", () => {
    const auth = makeStore({
      session,
      accounts: [{ session }, { session: other, name: "Bob" }],
    });
    expect(auth.activate("u2")).toBe(true);
    expect(auth.getSession()).toEqual(other);
    expect(auth.getName()).toBe("Bob");
    expect(auth.activate("nobody")).toBe(false);
    expect(auth.getSession()).toEqual(other);
  });

  it("signs out of one account only", () => {
    const auth = makeStore({
      session,
      accounts: [{ session }, { session: other }],
    });
    auth.removeSession();
    expect(auth.getSession()).toBeUndefined();
    expect(auth.getAccounts().map((a) => a.session.userId)).toEqual(["u2"]);
  });

  it("keeps the account signed in while another is added", () => {
    const auth = makeStore({ session, accounts: [{ session }] });
    auth.deactivate();
    expect(auth.getSession()).toBeUndefined();
    expect(auth.getAccounts()).toHaveLength(1);
  });

  it("holds at most five accounts", () => {
    const many = Array.from({ length: 7 }, (_, i) => ({
      session: { ...session, _id: `s${i}`, userId: `u${i}` },
    }));
    const auth = makeStore();
    expect(auth.clean({ accounts: many }).accounts).toHaveLength(5);
    const full = makeStore({ accounts: many.slice(0, 5) });
    expect(full.canAddAccount()).toBe(false);
    full.setSession(other);
    expect(full.getAccounts()).toHaveLength(5);
    expect(full.getAccounts().some((a) => a.session.userId === "u2")).toBe(
      true,
    );
  });

  it("drops saved accounts without a whole, checked session", () => {
    const auth = makeStore();
    const cleaned = auth.clean({
      accounts: [
        { session: { ...other, valid: false } },
        { session: { _id: "x" } as never },
        { session: other, name: 3 as never },
      ],
    });
    expect(cleaned.accounts).toEqual([{ session: other }]);
  });
});
