import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { type JSX, splitProps } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, describe, expect, it, vi } from "vitest";

import { officialCode } from "./officialLink";

// A verified bot's official server: not verified it only says what
// verification brings; verified it offers the owner's own servers and links
// one; linked it shows the server, its zrzur.cc link, and unlinks.

const api = {
  get: vi.fn(),
  put: vi.fn(),
  delete: vi.fn(),
};
type FakeServer = {
  id: string;
  name: string;
  ownerId: string;
  iconURL?: string;
  animatedIconURL?: string;
  vanityInvite?: { code: string };
};
let servers: FakeServer[] = [];
const members = new Set<string>();

vi.mock("@revolt/client", () => ({
  useClient: () => () => ({
    api,
    user: { id: "ME" },
    servers: {
      toList: () => servers,
      get: (id: string) => servers.find((server) => server.id === id),
    },
    serverMembers: {
      hasByKey: (key: { server: string; user: string }) =>
        members.has(key.server + key.user),
    },
  }),
}));
vi.mock("@revolt/instance", () => ({
  useInstance: () => ({ href: (path: string) => `https://app.test${path}` }),
}));
vi.mock("@revolt/modal/modals/inviteLink", () => ({
  getInviteLink: (code: string) => `https://zrzur.cc/${code}`,
}));
vi.mock("@revolt/i18n", () => ({
  useError: () => (error: { type?: string }) => `error:${error?.type}`,
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <span /> }));
vi.mock("@revolt/ui", () => {
  const Button = (props: Record<string, unknown>) => {
    const [local] = splitProps(props, ["children", "onPress", "isDisabled"]);
    return (
      <button
        type="button"
        disabled={local.isDisabled as boolean}
        onClick={() => (local.onPress as (() => void) | undefined)?.()}
      >
        {local.children as never}
      </button>
    );
  };
  const Box = (props: { children?: JSX.Element }) => (
    <div>{props.children}</div>
  );
  const TextField = (props: Record<string, unknown>) => (
    <label>
      {props.label as string}
      <input
        data-testid={props["data-testid"] as string}
        value={(props.value as string) ?? ""}
        onInput={props.onInput as never}
      />
      <span>{(props.error ?? props.helper) as string}</span>
    </label>
  );
  return {
    Button,
    TextField,
    Avatar: () => <span />,
    SettingsFormPanel: Box,
    SettingsSection: (props: {
      title?: JSX.Element;
      description?: JSX.Element;
      children?: JSX.Element;
    }) => (
      <section>
        <h2>{props.title}</h2>
        <p>{props.description}</p>
        {props.children}
      </section>
    ),
    SettingsRow: (props: {
      title?: JSX.Element;
      description?: JSX.Element;
      control?: () => JSX.Element;
      "data-testid"?: string;
    }) => (
      <div data-testid={props["data-testid"]}>
        <strong>{props.title}</strong>
        <span>{props.description}</span>
        {props.control?.()}
      </div>
    ),
  };
});

const { OfficialServer } = await import("./OfficialServer");

const bot = {
  id: "BOT",
  user: { username: "Moderation Helper!" },
} as never;

let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = "";
  servers = [];
  members.clear();
  vi.clearAllMocks();
});

function mount(props: { verified: boolean; linked?: string }) {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  const root = document.createElement("div");
  document.body.appendChild(root);
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <OfficialServer bot={bot} {...props} />
      </I18nProvider>
    ),
    root,
  );
  return root;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const button = (root: HTMLElement, text: string) =>
  [...root.querySelectorAll("button")].find((b) =>
    b.textContent?.includes(text),
  )!;

describe("the link name", () => {
  it("is the bot's name in lowercase, other characters one hyphen", () => {
    expect(officialCode("Moderation Helper!")).toBe("moderation-helper");
    expect(officialCode("  Zrzur__Bot 2 ")).toBe("zrzur-bot-2");
    expect(officialCode("بوت")).toBe("");
  });
});

describe("official server", () => {
  it("not verified: says it comes with verification, no picker", () => {
    servers = [{ id: "S1", name: "Home", ownerId: "ME" }];
    const root = mount({ verified: false });
    expect(
      root.querySelector("[data-testid=official-unverified]")?.textContent,
    ).toContain("come with verification");
    expect(root.querySelector("[data-testid=official-picker]")).toBeNull();
    expect(api.get).not.toHaveBeenCalled();
  });

  it("verified, not linked: previews the link, lists owned servers, links one", async () => {
    servers = [
      { id: "S1", name: "Home", ownerId: "ME" },
      { id: "S2", name: "Away", ownerId: "ME" },
      { id: "S3", name: "Someone else's", ownerId: "OTHER" },
    ];
    members.add("S1BOT");
    // the bot isn't in S2
    api.get.mockRejectedValue({ type: "NotFound" });
    api.put.mockResolvedValue({
      code: "moderation-helper",
      channel: "C1",
      via: "VerifiedBot",
    });

    const root = mount({ verified: true });
    await settle();

    expect(
      root.querySelector("[data-testid=official-explain]")?.textContent,
    ).toContain("zrzur.cc/moderation-helper");
    const radios = [
      ...root.querySelectorAll<HTMLInputElement>("input[type=radio]"),
    ];
    // only the servers the reader owns, by name
    expect(radios.map((radio) => radio.value)).toEqual(["S2", "S1"]);
    // the bot isn't in Away: not a choice, and says why
    expect(radios[0].disabled).toBe(true);
    expect(
      root.querySelector("[data-testid=official-absent]")?.textContent,
    ).toContain("Add the bot to this server first");
    expect(radios[1].disabled).toBe(false);
    // a member found in the cache needs no look
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(api.get).toHaveBeenCalledWith("/servers/S2/members/BOT");

    expect(button(root, "Link server").disabled).toBe(true);
    radios[1].click();
    expect(button(root, "Link server").disabled).toBe(false);

    // the owner picks the name: the bot's name is offered first
    const field = root.querySelector<HTMLInputElement>(
      "[data-testid=official-name]",
    )!;
    expect(field.value).toBe("moderation-helper");
    // a name that can't be a link: no linking, and it says why
    field.value = "ab";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    expect(button(root, "Link server").disabled).toBe(true);
    expect(root.textContent).toContain("3 to 32 characters");
    field.value = "Mod Help";
    field.dispatchEvent(new Event("input", { bubbles: true }));
    expect(field.value).toBe("mod-help");
    expect(button(root, "Link server").disabled).toBe(false);
    button(root, "Link server").click();
    await settle();

    expect(api.put).toHaveBeenCalledWith("/bots/BOT/official_server", {
      server: "S1",
      code: "mod-help",
    });
    const linked = root.querySelector("[data-testid=official-linked]");
    expect(linked?.textContent).toContain("Home");
    expect(root.querySelector("[data-testid=official-link]")?.textContent).toBe(
      "zrzur.cc/moderation-helper",
    );
  });

  it("shows the server's refusal and marks a server the bot left", async () => {
    servers = [{ id: "S1", name: "Home", ownerId: "ME" }];
    api.get.mockResolvedValue({});
    api.put.mockRejectedValue({ type: "BotNotInServer" });
    const root = mount({ verified: true });
    await settle();
    root.querySelector<HTMLInputElement>("input[type=radio]")!.click();
    button(root, "Link server").click();
    await settle();
    expect(
      root.querySelector("[data-testid=official-error]")?.textContent,
    ).toBe("error:BotNotInServer");
    expect(
      root.querySelector<HTMLInputElement>("input[type=radio]")!.disabled,
    ).toBe(true);
  });

  it("linked: shows the server and its link, and unlinks after a second press", async () => {
    servers = [
      {
        id: "S1",
        name: "Home",
        ownerId: "ME",
        vanityInvite: { code: "moderation-helper" },
      },
    ];
    api.delete.mockResolvedValue(undefined);
    api.get.mockResolvedValue({});
    const root = mount({ verified: true, linked: "S1" });
    await settle();

    const linked = root.querySelector("[data-testid=official-linked]");
    expect(linked?.textContent).toContain("Home");
    expect(root.querySelector("[data-testid=official-link]")?.textContent).toBe(
      "zrzur.cc/moderation-helper",
    );
    expect(button(root, "Copy link")).toBeTruthy();
    expect(root.querySelector("[data-testid=official-picker]")).toBeNull();

    button(root, "Unlink").click();
    expect(api.delete).not.toHaveBeenCalled();
    button(root, "Press again to unlink").click();
    await settle();
    expect(api.delete).toHaveBeenCalledWith("/bots/BOT/official_server");
    expect(root.querySelector("[data-testid=official-linked]")).toBeNull();
    expect(root.querySelector("[data-testid=official-picker]")).not.toBeNull();
  });

  it("linked to a server not in the cache: reads the code from the bot's page", async () => {
    api.get.mockResolvedValue({ official_server_invite: "moderation-helper" });
    const root = mount({ verified: true, linked: "GONE" });
    await settle();
    expect(api.get).toHaveBeenCalledWith("/bots/BOT/invite");
    expect(root.querySelector("[data-testid=official-link]")?.textContent).toBe(
      "zrzur.cc/moderation-helper",
    );
  });
});
