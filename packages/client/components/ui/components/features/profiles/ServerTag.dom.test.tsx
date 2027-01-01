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

  it("draws every badge as a pixel drawing in its colour", async () => {
    const { SERVER_TAG_BADGES } = await import("@revolt/client/serverTags");
    const { ServerTagBadge, loadBadgeDrawings } =
      await import("./ServerTagBadge");
    await loadBadgeDrawings();
    const root = document.body.firstElementChild as HTMLElement;
    dispose = render(
      () => (
        <For each={[...SERVER_TAG_BADGES]}>
          {(name) => <ServerTagBadge name={name} colour="#57c28b" />}
        </For>
      ),
      root,
    );
    const drawn = [...root.querySelectorAll("svg")];
    expect(
      drawn.map((svg) => svg.getAttribute("data-server-tag-badge")),
    ).toEqual([...SERVER_TAG_BADGES]);
    for (const svg of drawn) {
      expect(svg.getAttribute("viewBox")).toBe("0 0 16 16");
      const fills = [...svg.querySelectorAll("rect")].map((rect) =>
        rect.getAttribute("fill"),
      );
      // an outline and the chosen colour, inside the 16 grid
      expect(fills).toContain("#140f1c");
      expect(fills).toContain("#57c28b");
    }
  });

  it("gives every badge its own colour and only known paints", async () => {
    const { SERVER_TAG_BADGES } = await import("@revolt/client/serverTags");
    const { BADGE_NATURAL_COLOURS, PIXEL_BADGES } =
      await import("./serverTagPixels");
    for (const name of SERVER_TAG_BADGES) {
      expect(BADGE_NATURAL_COLOURS[name], name).toMatch(/^#[0-9a-f]{6}$/i);
      for (const run of PIXEL_BADGES[name].split(";")) {
        const [y, x, width, paint] = run.split(",");
        expect(Number(y) + 0, `${name} ${run}`).toBeLessThan(16);
        expect(Number(x) + Number(width), `${name} ${run}`).toBeLessThanOrEqual(
          16,
        );
        expect(paint, `${name} ${run}`).toMatch(/^(m[012]|o|#[0-9a-f]{6})$/i);
      }
    }
  });
});
