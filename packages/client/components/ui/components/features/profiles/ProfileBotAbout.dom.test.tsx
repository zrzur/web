import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import type { JSX } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, describe, expect, it, vi } from "vitest";

// A verified bot with an official server shows a Support server button that
// opens zrzur.cc/<code> in the app; any other bot shows none.

const api = { get: vi.fn() };
const navigate = vi.fn();
let publicBot: Record<string, unknown> | undefined;

vi.mock("@revolt/client", () => ({ useClient: () => () => ({ api }) }));
vi.mock("@solidjs/router", () => ({ useNavigate: () => navigate }));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <span /> }));
vi.mock("../../design", () => ({
  Button: (props: { children?: JSX.Element; onPress?: () => void }) => (
    <button type="button" onClick={() => props.onPress?.()}>
      {props.children}
    </button>
  ),
}));
vi.mock("./ProfileCard", () => ({
  ProfileSection: (props: { children?: JSX.Element }) => (
    <section>{props.children}</section>
  ),
}));
vi.mock("./usePublicBot", () => ({
  usePublicBot: () => Object.assign(() => publicBot, { loading: () => false }),
}));

const { default: ProfileBotAbout } = await import("./ProfileBotAbout");
const { forgetOfficialInvites } = await import("./officialInvite");

let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = "";
  forgetOfficialInvites();
  vi.clearAllMocks();
});

function mount(onClose?: () => void) {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  const root = document.createElement("div");
  document.body.appendChild(root);
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <ProfileBotAbout botId="BOT" onClose={onClose} />
      </I18nProvider>
    ),
    root,
  );
  return root;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const supportButton = (root: HTMLElement) =>
  [...root.querySelectorAll("button")].find((b) =>
    b.textContent?.includes("Support server"),
  );

describe("bot profile: support server", () => {
  it("opens the official server's invite in the app", async () => {
    publicBot = { verified: true, serverCount: 3 };
    api.get.mockResolvedValue({ official_server_invite: "moderation-helper" });
    const onClose = vi.fn();
    const root = mount(onClose);
    await settle();
    expect(api.get).toHaveBeenCalledWith("/bots/BOT/invite");
    supportButton(root)!.click();
    expect(navigate).toHaveBeenCalledWith("/invite/moderation-helper");
    expect(onClose).toHaveBeenCalled();
  });

  it("shows nothing without an official server", async () => {
    publicBot = { verified: true, serverCount: 3 };
    api.get.mockResolvedValue({});
    const root = mount();
    await settle();
    expect(supportButton(root)).toBeUndefined();
  });

  it("never asks for an unverified bot", async () => {
    publicBot = { verified: false, serverCount: 3 };
    const root = mount();
    await settle();
    expect(api.get).not.toHaveBeenCalled();
    expect(supportButton(root)).toBeUndefined();
  });
});
