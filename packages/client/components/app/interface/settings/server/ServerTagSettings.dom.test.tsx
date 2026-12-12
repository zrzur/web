import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import type { JSX } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Route = (body?: unknown) => unknown;
let routes: Record<string, Route> = {};
const raw = vi.fn(async (method: string, path: string, body?: unknown) => {
  const route = routes[`${method} ${path}`];
  if (!route) throw { type: "NotFound" };
  return route(body);
});
const client = {
  api: { raw },
  user: { id: "ME", displayName: "Maher" },
  configuration: { features: { autumn: { url: "https://media.test" } } },
};
vi.mock("@revolt/client", () => ({ useClient: () => () => client }));
let storeOpen = true;
vi.mock("@revolt/client/billing", () => ({
  billingPlans: () => ({ available: storeOpen, levels: [] }),
  refreshBilling: vi.fn(),
}));
const openModal = vi.fn();
vi.mock("@revolt/modal", () => ({ useModals: () => ({ openModal }) }));
vi.mock("@revolt/ui", () => ({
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
  ColourWell: () => <i data-colour-well />,
  Avatar: () => <i data-avatar />,
  // the page's save bar: there only while something can be saved
  SettingsSaveBar: (props: {
    show: boolean;
    saving?: boolean;
    canSave?: boolean;
    onSave?: () => void;
  }) => (
    <>
      {props.show && (
        <button
          type="button"
          data-testid="server-tag-save"
          disabled={props.saving || props.canSave === false}
          onClick={() => props.onSave?.()}
        >
          Save
        </button>
      )}
    </>
  ),
  SettingsSection: (props: { children: JSX.Element }) => (
    <section>{props.children}</section>
  ),
  SettingsRow: (props: {
    title: JSX.Element;
    description?: JSX.Element;
    "data-testid"?: string;
  }) => (
    <div data-testid={props["data-testid"]}>
      <b>{props.title}</b>
      <p>{props.description}</p>
    </div>
  ),
  TextField: (props: {
    value?: string;
    error?: string;
    onInput?: JSX.EventHandler<HTMLInputElement, InputEvent>;
    "data-testid"?: string;
  }) => (
    <label>
      <input
        data-testid={props["data-testid"]}
        value={props.value ?? ""}
        onInput={(event) => props.onInput?.(event)}
      />
      <em data-testid="field-error">{props.error}</em>
    </label>
  ),
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <i /> }));
vi.mock("@revolt/i18n/errors", () => ({
  TranslatedError: (props: { error: { type?: string } }) => (
    <span>{props.error?.type}</span>
  ),
}));
(globalThis as Record<string, unknown>).floating = () => {};

import { resetPerks } from "../../../../../src/interface/perks/serverPerks";
import { ServerTagSettings } from "./ServerTagSettings";

const server = {
  id: "S1",
  havePermission: () => true,
  supercharge: { count: 3, level: 0 },
};

const perksAnswer = (
  chosen: string[],
  active: string[],
  wings = { count: 3, used: 0, free: 3 },
  price = 1,
) => ({
  level: 0,
  limits: {},
  chosen,
  active,
  catalog: [{ id: "server_tag", wings: price, badges: [] }],
  wings,
});

let dispose: (() => void) | undefined;
const byTest = (id: string) =>
  document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const settle = async () => {
  for (let i = 0; i < 6; i++) await new Promise((done) => setTimeout(done, 0));
};
const page = () => document.body.textContent ?? "";

async function show() {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <ServerTagSettings server={server as never} />
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
  await settle();
}

function type(value: string) {
  const input = byTest("server-tag-text") as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  resetPerks();
  raw.mockClear();
  openModal.mockReset();
  storeOpen = true;
  routes = {
    "get /servers/S1": () => ({ _id: "S1", name: "Zrzur" }),
    "get /servers/S1/perks": () => perksAnswer([], []),
  };
});
afterEach(() => dispose?.());

describe("server settings: Server tag", () => {
  it("is off until turned on, with its price and the free Wings", async () => {
    let on = false;
    routes["get /servers/S1/perks"] = () =>
      on ? perksAnswer(["server_tag"], ["server_tag"]) : perksAnswer([], []);
    routes["put /servers/S1/perks/server_tag"] = () => {
      on = true;
      return {};
    };
    await show();
    expect(byTest("server-tag-off")!.textContent).toContain("Costs 1 Wing");
    expect(byTest("server-tag-off")!.textContent).toContain(
      "The server has 3 Wings free.",
    );
    expect(byTest("server-tag-text")).toBeNull();

    byTest("server-tag-turn-on")!.click();
    await settle();
    expect(raw).toHaveBeenCalledWith(
      "put",
      "/servers/S1/perks/server_tag",
      undefined,
    );
    expect(byTest("server-tag-text")).not.toBeNull();
  });

  it("offers Give Wings when the free Wings can't pay", async () => {
    routes["get /servers/S1/perks"] = () =>
      perksAnswer([], [], { count: 0, used: 0, free: 0 });
    await show();
    expect(byTest("server-tag-turn-on")).toBeNull();
    byTest("server-tag-give")!.click();
    expect(openModal).toHaveBeenCalledWith({
      type: "supercharge_server",
      server,
    });
  });

  it("is free while the server sets no price: Turn on, no Wings", async () => {
    routes["get /servers/S1/perks"] = () =>
      perksAnswer([], [], { count: 0, used: 0, free: 0 }, 0);
    await show();
    const off = byTest("server-tag-off")!.textContent;
    expect(off).toContain("Free");
    expect(off).not.toContain("Costs");
    expect(off).not.toContain("Wings free");
    expect(byTest("server-tag-give")).toBeNull();
    expect(byTest("server-tag-turn-on")).not.toBeNull();
  });

  it("edits the tag with a live preview and saves it", async () => {
    routes["get /servers/S1/perks"] = () =>
      perksAnswer(["server_tag"], ["server_tag"]);
    routes["get /servers/S1"] = () => ({
      _id: "S1",
      tag: { tag: "ZRZ", badge: "shield", colour: "#e0195f" },
    });
    routes["patch /servers/S1"] = (body) => ({
      _id: "S1",
      tag: (body as { tag: object }).tag,
    });
    await show();
    expect((byTest("server-tag-text") as HTMLInputElement).value).toBe("ZRZ");
    // unchanged: no save bar
    expect(byTest("server-tag-save")).toBeNull();

    type("f l");
    expect(
      byTest("server-tag-live")!.querySelector("[data-server-tag]")
        ?.textContent,
    ).toBe("FL");
    document.querySelector<HTMLButtonElement>('[data-badge="crown"]')!.click();
    expect(
      document
        .querySelector('[data-badge="crown"]')!
        .getAttribute("aria-checked"),
    ).toBe("true");

    // a new badge comes in its own colour, first in the colour row
    const colours = [
      ...byTest("server-tag-colours")!.querySelectorAll<HTMLButtonElement>(
        "[data-colour]",
      ),
    ];
    expect(colours[0].dataset.colour).toBe("#ffc531");
    expect(colours[0].getAttribute("aria-checked")).toBe("true");
    // another colour repaints it
    document
      .querySelector<HTMLButtonElement>('[data-colour="#57c28b"]')!
      .click();

    byTest("server-tag-save")!.click();
    await settle();
    expect(raw).toHaveBeenCalledWith("patch", "/servers/S1", {
      tag: { tag: "FL", badge: "crown", colour: "#57c28b" },
    });
    expect(page()).toContain("Saved.");
  });

  it("refuses a tag the server would refuse", async () => {
    routes["get /servers/S1/perks"] = () =>
      perksAnswer(["server_tag"], ["server_tag"]);
    await show();
    type("ZR Z😀");
    expect(byTest("field-error")!.textContent).not.toBe("");
    expect((byTest("server-tag-save") as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it("offers every badge, in groups, with nothing to unlock", async () => {
    routes["get /servers/S1/perks"] = () =>
      perksAnswer(["server_tag"], ["server_tag"], {
        count: 1,
        used: 1,
        free: 0,
      });
    await show();
    for (const group of ["animals", "food", "things", "sky"])
      expect(byTest(`server-tag-group-${group}`)).not.toBeNull();
    const badges =
      document.querySelectorAll<HTMLButtonElement>("button[data-badge]");
    expect(badges.length).toBe(84);
    for (const badge of badges) expect(badge.disabled).toBe(false);
    expect(
      byTest("server-tag-group-animals")!.querySelector('[data-badge="fox"]'),
    ).not.toBeNull();
    expect(byTest("server-tag-pack-locked")).toBeNull();
  });

  it("opens the tag while Wings are not on sale, once turned on", async () => {
    // the store closed: the server answers the chosen tag as active
    storeOpen = false;
    routes["get /servers/S1/perks"] = () =>
      perksAnswer(["server_tag"], ["server_tag"], {
        count: 0,
        used: 0,
        free: 0,
      });
    await show();
    expect(byTest("server-tag-text")).not.toBeNull();
    expect(byTest("server-tag-pack-locked")).toBeNull();
  });

  it("says when the tag can be changed again", async () => {
    routes["get /servers/S1/perks"] = () =>
      perksAnswer(["server_tag"], ["server_tag"]);
    routes["patch /servers/S1"] = () => {
      throw { type: "ServerTagCooldown", retry_after_secs: 1790 };
    };
    await show();
    type("ZRZ");
    byTest("server-tag-save")!.click();
    await settle();
    expect(byTest("server-tag-error")!.textContent).toBe(
      "You changed the tag recently. You can change it again in 30 min.",
    );
  });

  it("turns the tag off after asking", async () => {
    routes["get /servers/S1/perks"] = () =>
      perksAnswer(["server_tag"], ["server_tag"]);
    routes["delete /servers/S1/perks/server_tag"] = () => ({});
    await show();
    byTest("server-tag-turn-off")!.click();
    expect(raw).not.toHaveBeenCalledWith(
      "delete",
      "/servers/S1/perks/server_tag",
      undefined,
    );
    byTest("server-tag-turn-off-confirm")!.click();
    await settle();
    expect(raw).toHaveBeenCalledWith(
      "delete",
      "/servers/S1/perks/server_tag",
      undefined,
    );
  });
});
