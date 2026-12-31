import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { QueryClient, QueryClientProvider } from "@tanstack/solid-query";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The invite card in chat: a server you can join, a server you are in, and
// an expired or unknown code, each in plain words with the right button.

const navigate = vi.fn();
const api = { get: vi.fn() };
const servers = new Map<string, { path: string }>();

vi.mock("@solidjs/router", () => ({ useNavigate: () => navigate }));
vi.mock("@revolt/client", () => ({
  useClient: () => () => ({ api, servers, configuration: undefined }),
}));
vi.mock("@revolt/i18n/bidi", () => ({ interfaceDirection: () => "ltr" }));
vi.mock("@revolt/i18n/errors", () => ({ TranslatedError: () => <span /> }));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <i /> }));
vi.mock("@revolt/instance", () => ({
  useInstance: () => ({ origin: "https://app.zrzur.com" }),
}));
vi.mock("@revolt/client/serverTags", () => ({
  serverFileUrl: (_: unknown, file?: { _id: string }) => file?._id,
}));
vi.mock("../../profiles/ServerTag", () => ({
  ServerTag: (props: { look: { tag: string } }) => <b>{props.look.tag}</b>,
}));
vi.mock("@revolt/modal", () => ({ useModals: () => ({ showError: vi.fn() }) }));
vi.mock("@revolt/ui/components/design", () => ({
  Avatar: () => <span data-avatar />,
  CircularProgress: () => <span data-progress />,
  Button: (props: {
    children: unknown;
    isDisabled?: boolean;
    onPress?: () => void;
  }) => (
    <button disabled={props.isDisabled} onClick={() => props.onPress?.()}>
      {props.children as never}
    </button>
  ),
}));
vi.mock("@zrzur/sdk/solid", () => {
  class PublicChannelInvite {
    static from(_client: unknown, invite: { type: string }) {
      return invite.type === "Server"
        ? new ServerPublicInvite(invite as never)
        : new PublicChannelInvite();
    }
  }
  class ServerPublicInvite extends PublicChannelInvite {
    serverId: string;
    serverName: string;
    memberCount: number;
    serverAccess = "Open";
    constructor(invite: {
      server_id: string;
      server_name: string;
      member_count: number;
    }) {
      super();
      this.serverId = invite.server_id;
      this.serverName = invite.server_name;
      this.memberCount = invite.member_count;
    }
    async join() {
      return { path: `/server/${this.serverId}` };
    }
  }
  class JoinRequestCreated extends Error {}
  return { PublicChannelInvite, ServerPublicInvite, JoinRequestCreated };
});

import { Invite, InviteCards } from "./Invite";
import { inviteCodes } from "./inviteCodes";

let dispose: (() => void) | undefined;

function setup() {
  document.body.innerHTML = '<div id="root"></div>';
  const queryClient = new QueryClient();
  dispose = render(
    () => (
      <QueryClientProvider client={queryClient}>
        <I18nProvider i18n={i18n}>
          <Invite code="Dm8w7T5p" />
        </I18nProvider>
      </QueryClientProvider>
    ),
    document.getElementById("root")!,
  );
  return document.querySelector<HTMLElement>("[data-invite-card]")!;
}

const settled = async (card: HTMLElement) => {
  for (let i = 0; i < 50 && card.dataset.state === "loading"; i++) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return card;
};

const server = {
  type: "Server",
  server_id: "S1",
  server_name: "Arab Gamers",
  member_count: 12,
};

beforeEach(() => {
  navigate.mockClear();
  api.get.mockReset();
  servers.clear();
  i18n.loadAndActivate({ locale: "en", messages: {} });
});
afterEach(() => dispose?.());

describe("Invite card", () => {
  it("shows the server, its members and Join; Join opens the server", async () => {
    api.get.mockResolvedValue(server);
    const card = await settled(setup());
    expect(card.dataset.state).toBe("join");
    expect(api.get).toHaveBeenCalledWith("/invites/Dm8w7T5p");
    expect(card.textContent).toContain("Arab Gamers");
    expect(card.textContent).toContain("12 members");
    card.querySelector("button")!.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(navigate).toHaveBeenCalledWith("/server/S1");
  });

  it("a server you are in says so and opens it", async () => {
    api.get.mockResolvedValue(server);
    servers.set("S1", { path: "/server/S1" });
    const card = await settled(setup());
    expect(card.dataset.state).toBe("member");
    const button = card.querySelector("button")!;
    expect(button.textContent).toBe("Go to server");
    button.click();
    expect(navigate).toHaveBeenCalledWith("/server/S1");
  });

  it("an expired or unknown invite says so, without a Join button", async () => {
    api.get.mockRejectedValue({ type: "NotFound" });
    const card = await settled(setup());
    expect(card.dataset.state).toBe("invalid");
    expect(card.textContent).toContain("Invalid invite");
    expect(card.textContent).toContain(
      "This invite has expired or doesn't exist.",
    );
    expect(card.querySelector("button")).toBeNull();
  });

  it("another kind of invite opens the invite page", async () => {
    api.get.mockResolvedValue({ type: "Group" });
    const card = await settled(setup());
    expect(card.dataset.state).toBe("other");
    card.querySelector("button")!.click();
    expect(navigate).toHaveBeenCalledWith("/invite/Dm8w7T5p");
  });

  it("says who is online, what the server is about, and opens the rest", async () => {
    api.get.mockResolvedValue({
      ...server,
      server_id: "01KZ0000000000000000000000",
      online_count: 5,
      server_description: "Races and quiz nights. ".repeat(12),
      server_tags: ["games"],
      server_tag: { tag: "ARG", badge: "bee", colour: "#e0195f" },
    });
    const card = await settled(setup());
    expect(card.textContent).toContain("5 online");
    expect(card.textContent).toContain("Races and quiz nights");
    expect(card.textContent).toContain("ARG");
    expect(card.textContent).toMatch(/Since /);
    // the keywords wait for the switch
    expect(card.textContent).not.toContain("games");
    const more = card.querySelector<HTMLElement>(
      '[data-testid="server-card-more"]',
    )!;
    more.click();
    expect(card.textContent).toContain("games");
    expect(more.textContent).toBe("Hide details");
  });

  it("a message with two links has two cards", () => {
    document.body.innerHTML = '<div id="root"></div>';
    api.get.mockResolvedValue(server);
    dispose = render(
      () => (
        <QueryClientProvider client={new QueryClient()}>
          <I18nProvider i18n={i18n}>
            <InviteCards content="https://zrzur.cc/lounge and https://zrzur.cc/arab" />
          </I18nProvider>
        </QueryClientProvider>
      ),
      document.getElementById("root")!,
    );
    expect(document.querySelectorAll("[data-invite-card]")).toHaveLength(2);
  });
});

describe("inviteCodes", () => {
  it("finds every invite link once", () => {
    expect(inviteCodes("https://zrzur.cc/lounge")).toEqual(["lounge"]);
    expect(
      inviteCodes(
        "تعالوا: https://zrzur.cc/lounge، و https://app.zrzur.com/invite/AbCd1234.",
      ),
    ).toEqual(["lounge", "AbCd1234"]);
    expect(
      inviteCodes("https://zrzur.cc/lounge\nhttps://zrzur.cc/lounge"),
    ).toEqual(["lounge"]);
    expect(inviteCodes("[join us](https://zrzur.cc/lounge)")).toEqual([
      "lounge",
    ]);
    expect(inviteCodes("it`s https://zrzur.cc/lounge")).toEqual(["lounge"]);
  });

  it("makes no card where none was asked for", () => {
    for (const text of [
      "<https://zrzur.cc/lounge>",
      "`https://zrzur.cc/lounge`",
      "```\nhttps://zrzur.cc/lounge\n```",
      "||https://zrzur.cc/lounge||",
      "https://example.com/lounge",
      "https://zrzur.cc.example.com/lounge",
      "lounge",
      "",
    ])
      expect(inviteCodes(text)).toEqual([]);
  });
});
