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
const client = { api: { raw }, user: { id: "ME" } };
vi.mock("@revolt/client", () => ({ useClient: () => () => client }));
const nextLevel = vi.fn((count: number) =>
  count < 6 ? { level: 1, supercharges: 6 } : undefined,
);
vi.mock("@revolt/client/billing", () => ({
  billingPlans: () => ({ available: true, levels: [] }),
  refreshBilling: vi.fn(),
  formatMegabytes: () => "",
  nextLevel: (count: number) => nextLevel(count),
}));
vi.mock("@revolt/modal", () => ({ useModals: () => ({ openModal: vi.fn() }) }));
vi.mock("@revolt/ui", () => {
  const Pressable = (props: {
    children?: JSX.Element;
    onPress?: () => void;
    isDisabled?: boolean;
    "aria-label"?: string;
    "data-testid"?: string;
  }) => (
    <button
      type="button"
      aria-label={props["aria-label"]}
      data-testid={props["data-testid"]}
      disabled={props.isDisabled}
      onClick={() => props.onPress?.()}
    >
      {props.children}
    </button>
  );
  return {
    Button: Pressable,
    IconButton: Pressable,
    Column: (props: { children: JSX.Element }) => <div>{props.children}</div>,
    SettingsSection: (props: {
      title?: JSX.Element;
      children: JSX.Element;
    }) => (
      <section>
        <h2>{props.title}</h2>
        {props.children}
      </section>
    ),
    SettingsRow: (props: {
      title: JSX.Element;
      description?: JSX.Element;
      control?: (ids: { labelId: string }) => JSX.Element;
      "data-testid"?: string;
    }) => (
      <div data-testid={props["data-testid"]}>
        <b>{props.title}</b>
        <p>{props.description}</p>
        {props.control?.({ labelId: "L" })}
      </div>
    ),
  };
});
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <i /> }));
vi.mock("@revolt/ui/icons/FeatherIcon", () => ({ FeatherIcon: () => <i /> }));
vi.mock("@revolt/i18n/errors", () => ({
  TranslatedError: (props: { error: { type?: string } }) => (
    <span>{props.error?.type}</span>
  ),
}));

import { resetPerks } from "../../../../../src/interface/perks/serverPerks";
import { WingsSettings } from "./WingsSettings";

const server = { id: "S1", supercharge: { count: 7, level: 1 } };

const answer = (chosen: string[], active: string[], used: number) => ({
  level: 1,
  limits: {},
  chosen,
  active,
  catalog: [
    { id: "server_tag", wings: 2 },
    { id: "badges_critters", wings: 2 },
    { id: "badges_pets", wings: 3 },
    { id: "badges_plants", wings: 3 },
    { id: "badges_flex", wings: 5 },
  ],
  wings: { count: 7, used, free: 7 - used },
});

let dispose: (() => void) | undefined;
const byTest = (id: string) =>
  document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const settle = async () => {
  for (let i = 0; i < 6; i++) await new Promise((done) => setTimeout(done, 0));
};

async function show() {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <WingsSettings server={server as never} />
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
  await settle();
}

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  resetPerks();
  raw.mockClear();
  nextLevel.mockClear();
  routes = {
    "get /servers/S1/perks": () =>
      answer(["server_tag", "badges_flex"], ["server_tag"], 2),
  };
});
afterEach(() => dispose?.());

describe("Wings: Perks", () => {
  it("lists each perk with its Wings and whether it is active", async () => {
    await show();
    const rows = [
      ...byTest("wings-perks")!.querySelectorAll("[data-testid^='perk-']"),
    ].filter((row) => !row.getAttribute("data-testid")!.includes("toggle"));
    // the chosen ones first, in their order
    expect(rows.map((row) => row.getAttribute("data-testid"))).toEqual([
      "perk-server_tag",
      "perk-badges_flex",
      "perk-badges_critters",
      "perk-badges_pets",
      "perk-badges_plants",
    ]);
    expect(byTest("perk-server_tag")!.textContent).toContain("2 Wings");
    expect(byTest("perk-server_tag")!.textContent).toContain("Active");
    expect(byTest("perk-badges_flex")!.textContent).toContain(
      "Inactive: not enough Wings",
    );
    expect(byTest("perk-badges_pets")!.textContent).toContain("Off");
  });

  it("counts the level from the Wings the perks do not use", async () => {
    await show();
    // 7 placed, 2 used by the server tag
    expect(nextLevel).toHaveBeenCalledWith(5);
  });

  it("turns a perk on and off", async () => {
    routes["put /servers/S1/perks/badges_pets"] = () => ({});
    routes["delete /servers/S1/perks/badges_flex"] = () => ({});
    await show();
    byTest("perk-toggle-badges_pets")!.click();
    await settle();
    expect(raw).toHaveBeenCalledWith(
      "put",
      "/servers/S1/perks/badges_pets",
      undefined,
    );
    byTest("perk-toggle-badges_flex")!.click();
    await settle();
    expect(raw).toHaveBeenCalledWith(
      "delete",
      "/servers/S1/perks/badges_flex",
      undefined,
    );
  });

  it("moves a perk up so it stays when Wings fall", async () => {
    routes["put /servers/S1/perks"] = () => ({});
    await show();
    const flex = byTest("perk-badges_flex")!;
    flex.querySelector<HTMLButtonElement>('[aria-label="Move up"]')!.click();
    await settle();
    expect(raw).toHaveBeenCalledWith("put", "/servers/S1/perks", {
      order: ["badges_flex", "server_tag"],
    });
    // the top one cannot go higher
    expect(
      byTest("perk-server_tag")!.querySelector<HTMLButtonElement>(
        '[aria-label="Move up"]',
      )!.disabled,
    ).toBe(true);
  });

  it("says why a perk could not be turned on", async () => {
    routes["put /servers/S1/perks/badges_pets"] = () => {
      throw { type: "NotEnoughWings", needed: 3, free: 1 };
    };
    await show();
    byTest("perk-toggle-badges_pets")!.click();
    await settle();
    expect(byTest("perks-error")!.textContent).toBe(
      "This needs 3 Wings. The server has 1 free.",
    );
  });
});
