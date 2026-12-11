import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { For } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// the app's floating layer (the server card); a stand-in here
const floating = vi.fn();
(globalThis as Record<string, unknown>).floating = floating;

import {
  noteServerTagUser,
  readServerTagEvent,
  resetServerTags,
} from "@revolt/client/serverTags";

import { ServerTag } from "./ServerTag";

let dispose: (() => void) | undefined;
const pill = () => document.querySelector<HTMLElement>("[data-server-tag]");

function show(userId: string, dir: "rtl" | "ltr" = "ltr") {
  const root = document.body.firstElementChild as HTMLElement;
  root.setAttribute("dir", dir);
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <p>
          <span>ماهر</span>
          <ServerTag userId={userId} />
        </p>
      </I18nProvider>
    ),
    root,
  );
}

const look = { server: "S1", tag: "ZRZ", badge: "bee", colour: "#e0195f" };

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  resetServerTags();
  floating.mockReset();
});
afterEach(() => dispose?.());

describe("ServerTag", () => {
  it("draws nothing for a person who wears no tag", () => {
    noteServerTagUser("U1", { _id: "U1", username: "maher" });
    show("U1");
    expect(pill()).toBeNull();
  });

  it("shows the tag from the user's server_tag, after the name", () => {
    noteServerTagUser("U1", { _id: "U1", username: "maher", server_tag: look });
    show("U1", "rtl");
    const shown = pill()!;
    expect(shown.textContent).toBe("ZRZ");
    // left to right inside Arabic text
    expect(shown.querySelector("bdi")?.getAttribute("dir")).toBe("ltr");
    expect(shown.getAttribute("aria-label")).toBe("Server tag ZRZ");
    // the badge in the tag's colour
    expect(
      shown
        .querySelector("[data-server-tag-badge]")
        ?.getAttribute("data-server-tag-badge"),
    ).toBe("bee");
    expect(shown.style.getPropertyValue("--team-tag")).toBe("#e0195f");
    // a button that opens the server's card
    expect(shown.tagName).toBe("BUTTON");
    expect(shown.getAttribute("aria-haspopup")).toBe("dialog");
    expect(floating).toHaveBeenCalled();
    expect(shown.previousElementSibling?.textContent).toBe("ماهر");
  });

  it("follows UserUpdate: set, changed and cleared", () => {
    noteServerTagUser("U1", { _id: "U1", username: "maher" });
    show("U1");
    expect(pill()).toBeNull();

    readServerTagEvent({
      type: "UserUpdate",
      id: "U1",
      data: { server_tag: look },
    });
    expect(pill()?.textContent).toBe("ZRZ");

    readServerTagEvent({
      type: "UserUpdate",
      id: "U1",
      data: { server_tag: { ...look, tag: "FLC", badge: "cat" } },
    });
    expect(pill()?.textContent).toBe("FLC");
    expect(
      pill()!
        .querySelector("[data-server-tag-badge]")
        ?.getAttribute("data-server-tag-badge"),
    ).toBe("cat");

    readServerTagEvent({
      type: "UserUpdate",
      id: "U1",
      data: {},
      clear: ["ServerTag"],
    });
    expect(pill()).toBeNull();
  });

  it("draws a shield for a badge it does not know", () => {
    noteServerTagUser("U1", {
      _id: "U1",
      server_tag: { ...look, badge: "unicorn" },
    });
    show("U1");
    expect(
      pill()!
        .querySelector("[data-server-tag-badge]")
        ?.getAttribute("data-server-tag-badge"),
    ).toBe("shield");
  });

  it("draws every badge, base and packs, as a filled shape", async () => {
    const { PACK_DRAWINGS } = await import("./serverTagPacks");
    const { SERVER_TAG_BADGES } = await import("@revolt/client/serverTags");
    const { ServerTagBadge } = await import("./ServerTagBadge");
    const root = document.body.firstElementChild as HTMLElement;
    dispose = render(
      () => (
        <For each={[...SERVER_TAG_BADGES]}>
          {(name) => <ServerTagBadge name={name} />}
        </For>
      ),
      root,
    );
    const drawn = [...root.querySelectorAll("svg")];
    expect(
      drawn.map((svg) => svg.getAttribute("data-server-tag-badge")),
    ).toEqual([...SERVER_TAG_BADGES]);
    for (const svg of drawn) {
      const path = svg.querySelector("path")!;
      expect(path.getAttribute("d")?.length).toBeGreaterThan(10);
      // the packs are Fluent Emoji drawings on their own 32 grid
      const pack = svg.getAttribute("data-server-tag-badge")! in PACK_DRAWINGS;
      expect(svg.getAttribute("viewBox")).toBe(
        pack ? "0 0 32 32" : "0 0 24 24",
      );
      expect(svg.querySelector("linearGradient, radialGradient")).toBeNull();
    }
  });
});
