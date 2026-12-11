import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import type { JSX } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const raw = vi.fn();
const client = {
  api: { raw },
  user: { id: "ME", displayName: "Maher" },
  configuration: { features: { autumn: { url: "https://media.test" } } },
};
vi.mock("@revolt/client", () => ({ useClient: () => () => client }));
// the settings row and section, reduced to what they show
vi.mock("@revolt/ui", () => ({
  Avatar: () => <i />,
  SettingsSection: (props: { title?: JSX.Element; children: JSX.Element }) => (
    <section>
      <h2>{props.title}</h2>
      {props.children}
    </section>
  ),
  SettingsRow: (props: {
    title: JSX.Element;
    description?: JSX.Element;
    onClick?: () => void;
    control?: (ids: { labelId: string }) => JSX.Element;
    "data-testid"?: string;
  }) => (
    <div data-testid={props["data-testid"]} onClick={() => props.onClick?.()}>
      <b>{props.title}</b>
      <p>{props.description}</p>
      {props.control?.({ labelId: "L" })}
    </div>
  ),
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <i /> }));
vi.mock("@revolt/i18n/errors", () => ({
  TranslatedError: (props: { error: { type?: string } }) => (
    <span data-testid="error">{props.error?.type}</span>
  ),
}));
(globalThis as Record<string, unknown>).floating = () => {};

import {
  noteServerTagUser,
  resetServerTags,
  serverTagOf,
} from "@revolt/client/serverTags";

import { ServerTagSetting } from "./ServerTagSetting";

const TAGS = [
  {
    server: "S1",
    server_name: "Zrzur",
    tag: "ZRZ",
    badge: "bee",
    colour: "#e0195f",
  },
  {
    server: "S2",
    server_name: "Falcons",
    tag: "FLC",
    badge: "crown",
    colour: "#1f6fd1",
  },
];

let dispose: (() => void) | undefined;
const byTest = (id: string) =>
  document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const settle = async () => {
  for (let i = 0; i < 4; i++) await new Promise((done) => setTimeout(done, 0));
};
const preview = () =>
  byTest("server-tag-preview")!.querySelector("[data-server-tag]")?.textContent;

let wearable: unknown[] = TAGS;
let refuse: unknown;

async function show() {
  raw.mockImplementation(
    async (method: string, path: string, body?: unknown) => {
      if (method === "get" && path === "/users/@me/server_tags")
        return wearable;
      if (method === "patch" && path === "/users/@me") {
        if (refuse) throw refuse;
        return { _id: "ME", body };
      }
      throw { type: "NotFound" };
    },
  );
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <ServerTagSetting />
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
  await settle();
}

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  resetServerTags();
  raw.mockReset();
  wearable = TAGS;
  refuse = undefined;
});
afterEach(() => dispose?.());

describe("profile settings: Server tag", () => {
  it("lists every tag you can wear, with a preview of the worn one", async () => {
    noteServerTagUser("ME", {
      _id: "ME",
      username: "maher",
      server_tag: {
        server: "S2",
        tag: "FLC",
        badge: "crown",
        colour: "#1f6fd1",
      },
    });
    await show();
    expect(byTest("server-tag-row-S1")!.textContent).toContain("Zrzur");
    expect(byTest("server-tag-row-S2")!.textContent).toContain(
      "Beside your name everywhere.",
    );
    expect(preview()).toBe("FLC");
  });

  it("wears a tag when its row is chosen", async () => {
    noteServerTagUser("ME", { _id: "ME", username: "maher" });
    await show();
    expect(preview()).toBeUndefined();
    byTest("server-tag-row-S1")!.click();
    // at once on screen
    expect(serverTagOf("ME")?.server).toBe("S1");
    expect(preview()).toBe("ZRZ");
    await settle();
    expect(raw).toHaveBeenCalledWith("patch", "/users/@me", {
      server_tag: "S1",
    });
  });

  it("takes the tag off with ✕", async () => {
    noteServerTagUser("ME", {
      _id: "ME",
      username: "maher",
      server_tag: { server: "S1", tag: "ZRZ", badge: "bee", colour: "#e0195f" },
    });
    await show();
    byTest("server-tag-remove")!.click();
    await settle();
    expect(raw).toHaveBeenCalledWith("patch", "/users/@me", {
      remove: ["ServerTag"],
    });
    expect(serverTagOf("ME")).toBeNull();
    expect(preview()).toBeUndefined();
  });

  it("puts the old tag back when the server refuses", async () => {
    noteServerTagUser("ME", { _id: "ME", username: "maher" });
    refuse = {
      type: "ServerTagInvalid",
      field: "server_tag",
      reason: "not_member",
    };
    await show();
    byTest("server-tag-row-S2")!.click();
    await settle();
    expect(serverTagOf("ME")).toBeNull();
    expect(byTest("error")?.textContent).toBe("ServerTagInvalid");
  });

  it("says so when there is no tag to wear", async () => {
    wearable = [];
    await show();
    expect(byTest("server-tag-none")).not.toBeNull();
  });
});
