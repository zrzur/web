import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import type { JSX } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const raw = vi.fn();
const post = vi.fn();
const client = {
  api: { raw, post },
  configuration: { features: { autumn: { url: "https://media.test" } } },
};
vi.mock("@revolt/client", () => ({ useClient: () => () => client }));
const navigate = vi.fn();
vi.mock("@solidjs/router", () => ({ useNavigate: () => navigate }));
vi.mock("@revolt/ui/components/design", () => ({
  Avatar: (props: { fallback?: string }) => <i data-avatar={props.fallback} />,
  Button: (props: {
    children?: JSX.Element;
    onPress?: () => void;
    isDisabled?: boolean;
    "data-testid"?: string;
  }) => (
    <button
      type="button"
      data-testid={props["data-testid"]}
      disabled={props.isDisabled}
      onClick={() => props.onPress?.()}
    >
      {props.children}
    </button>
  ),
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <i /> }));
vi.mock("@revolt/i18n/errors", () => ({
  TranslatedError: (props: { error: { type?: string } }) => (
    <span>{props.error?.type}</span>
  ),
}));
(globalThis as Record<string, unknown>).floating = () => {};

import { ServerTagCard, cardAction } from "./ServerTagCard";

const profile = (extra: object = {}) => ({
  _id: "S1",
  name: "Zrzur",
  description: "Friends and games",
  member_count: 12,
  access: "Open",
  tag: { tag: "ZRZ", badge: "bee", colour: "#e0195f" },
  member: false,
  ...extra,
});

let dispose: (() => void) | undefined;
const byTest = (id: string) =>
  document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const settle = async () => {
  for (let i = 0; i < 4; i++) await new Promise((done) => setTimeout(done, 0));
};

async function show(answer: unknown) {
  raw.mockImplementation(async (method: string, path: string) => {
    if (method === "get" && path === "/servers/S1/profile") {
      if (answer instanceof Error) throw answer;
      return answer;
    }
    throw { type: "NotFound" };
  });
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <ServerTagCard serverId="S1" />
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
  await settle();
}

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  raw.mockReset();
  post.mockReset();
  navigate.mockReset();
});
afterEach(() => dispose?.());

describe("cardAction", () => {
  it("picks Open, Closed, Request to join or Join", () => {
    expect(cardAction({ member: true, access: "Locked" }, "idle")).toBe("open");
    expect(cardAction({ member: false, access: "Locked" }, "idle")).toBe(
      "closed",
    );
    expect(cardAction({ member: false, access: "Approval" }, "idle")).toBe(
      "request",
    );
    expect(cardAction({ member: false, access: "Approval" }, "requested")).toBe(
      "requested",
    );
    expect(cardAction({ member: false, access: "Open" }, "idle")).toBe("join");
    expect(cardAction({ member: false, access: "Open" }, "closed")).toBe(
      "closed",
    );
  });
});

describe("ServerTagCard", () => {
  it("shows who is online, the members, the link and the keywords", async () => {
    await show(
      profile({
        online_count: 3,
        member_count: 1847,
        link: "zrzur",
        tags: ["games", "arabic"],
      }),
    );
    expect(byTest("server-card-online")!.textContent).toBe("3 online");
    expect(byTest("server-card-members")!.textContent).toBe("1,847 members");
    const chips = byTest("server-card-chips")!.textContent;
    expect(chips).toContain("zrzur.cc/zrzur");
    expect(chips).toContain("games");
    expect(chips).toContain("arabic");
    // "S1" is not an id with a time in it: no date rather than a wrong one
    expect(byTest("server-card-since")).toBeNull();
  });

  it("shows the server's card from GET /servers/:id/profile", async () => {
    await show(profile());
    const card = byTest("server-tag-card")!;
    expect(card.getAttribute("aria-label")).toBe("Zrzur");
    expect(card.textContent).toContain("Friends and games");
    expect(card.textContent).toContain("12 members");
    expect(card.querySelector("[data-server-tag]")?.textContent).toBe("ZRZ");
  });

  it("joins an open server and opens it", async () => {
    post.mockResolvedValue({ type: "Server" });
    await show(profile());
    byTest("server-card-join")!.click();
    await settle();
    expect(post).toHaveBeenCalledWith("/invites/S1");
    expect(navigate).toHaveBeenCalledWith("/server/S1");
  });

  it("sends a join request to a server that takes them", async () => {
    post.mockResolvedValue({ type: "JoinRequest" });
    await show(profile({ access: "Approval" }));
    expect(byTest("server-card-join")).toBeNull();
    byTest("server-card-request")!.click();
    await settle();
    expect(byTest("server-card-requested")).not.toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("is closed for a Locked server, and when joining is refused", async () => {
    await show(profile({ access: "Locked" }));
    expect(byTest("server-card-closed")).not.toBeNull();
    expect(byTest("server-card-join")).toBeNull();
    dispose?.();
    document.body.replaceChildren(document.createElement("div"));

    post.mockRejectedValue({ type: "Banned" });
    await show(profile());
    byTest("server-card-join")!.click();
    await settle();
    expect(byTest("server-card-closed")).not.toBeNull();
  });

  it("opens a server you are in already", async () => {
    await show(profile({ member: true }));
    expect(byTest("server-card-join")).toBeNull();
    byTest("server-card-open")!.click();
    expect(navigate).toHaveBeenCalledWith("/server/S1");
    expect(post).not.toHaveBeenCalled();
  });

  it("says so when the server can't be seen", async () => {
    await show(new Error("NotFound"));
    expect(byTest("server-tag-card")!.textContent).toContain(
      "This server can't be seen.",
    );
  });
});
