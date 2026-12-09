import type { JSX } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ProfileBanner } from "./ProfileBanner";
import { profileLocked } from "./privateProfile";

vi.mock("../../design", () => ({
  Avatar: (props: { overlay?: JSX.Element; holepunch?: string }) => (
    <i data-avatar data-holepunch={props.holepunch ?? ""}>
      {props.overlay}
    </i>
  ),
  UserStatus: {
    Graphic: (props: { status?: string }) => (
      <b data-testid="presence">{props.status}</b>
    ),
  },
}));
vi.mock("./AvatarDecoration", () => ({
  AvatarDecoration: (props: { decoration?: string; children: JSX.Element }) => (
    <span data-decoration={props.decoration ?? ""}>{props.children}</span>
  ),
}));
vi.mock("@revolt/markdown/emoji/TextWithEmoji", () => ({
  TextWithEmoji: (props: { content: string }) => <>{props.content}</>,
}));

const user = {
  self: false,
  official: false,
  displayName: "Sanad",
  presence: "Busy",
  status: { text: "playing" },
  statusEmoji: undefined,
  animatedAvatarURL: "https://x.test/a.png",
  // the look comes with the user: a decoration
  style: { decoration: "lotus" },
} as never;

let dispose: (() => void) | undefined;
beforeEach(() => {
  document.body.innerHTML = '<div id="root"></div>';
});
afterEach(() => dispose?.());

function mount(locked: boolean) {
  dispose = render(
    () => (
      <ProfileBanner
        size="card"
        user={user}
        bannerUrl="https://x.test/banner.png"
        locked={locked}
      />
    ),
    document.getElementById("root")!,
  );
  return document.getElementById("root")!;
}

describe("ProfileBanner of a private profile", () => {
  it("shows the person's looks and status when the profile is open", () => {
    const root = mount(false);
    expect(root.querySelector("[data-testid=presence]")).not.toBeNull();
    expect(
      root.querySelector("[data-testid=profile-status-bubble]"),
    ).not.toBeNull();
    expect(root.innerHTML).toContain("banner.png");
  });

  it("shows only the plain picture when it is private", () => {
    const root = mount(true);
    expect(root.querySelector("[data-testid=presence]")).toBeNull();
    expect(
      root.querySelector("[data-testid=profile-status-bubble]"),
    ).toBeNull();
    expect(
      root.querySelector("[data-decoration]")!.getAttribute("data-decoration"),
    ).toBe("");
    expect(
      root.querySelector("[data-avatar]")!.getAttribute("data-holepunch"),
    ).toBe("");
    expect(root.innerHTML).not.toContain("banner.png");
  });
});

describe("profileLocked", () => {
  it("is true only for someone else's private profile", () => {
    expect(profileLocked({ self: false }, { private: true } as never)).toBe(
      true,
    );
    expect(profileLocked({ self: true }, { private: true } as never)).toBe(
      false,
    );
    expect(profileLocked({ self: false }, {} as never)).toBe(false);
    expect(profileLocked({ self: false }, undefined)).toBe(false);
  });
});
