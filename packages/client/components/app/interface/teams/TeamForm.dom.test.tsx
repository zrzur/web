import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { type JSX } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * A team's look is a ready-made crest (shape, symbol, colour), never an
 * uploaded picture, and every team belongs to a home server.
 */

type Route = (body?: unknown) => unknown;
let routes: Record<string, Route> = {};
const raw = vi.fn(async (method: string, path: string, body?: unknown) => {
  const route = routes[`${method} ${path}`];
  if (!route) throw { type: "NotFound" };
  return route(body);
});
const uploadFile = vi.fn(async () => "F1");
const client = {
  api: { raw },
  user: { id: "CAP" },
  configuration: { features: { autumn: { url: "https://media.test" } } },
  uploadFile,
  users: { get: () => undefined, fetch: vi.fn(async () => undefined) },
  servers: {
    toList: () => [
      { id: "S2", name: "Zeta", ownerId: "CAP" },
      { id: "S1", name: "Alpha", ownerId: "CAP" },
      // only a server's owner makes its team: never offered
      { id: "S3", name: "Beta", ownerId: "SOMEONE" },
    ],
    get: () => undefined,
  },
};
let plus = false;
vi.mock("@revolt/client", () => ({ useClient: () => () => client }));
vi.mock("@revolt/client/billing", () => ({ plusActive: () => plus }));
const navigate = vi.fn();
vi.mock("@revolt/routing", () => ({ useNavigate: () => navigate }));
const openModal = vi.fn();
vi.mock("@revolt/modal", () => ({
  useModals: () => ({ openModal, closeAll: vi.fn() }),
}));
vi.mock("@revolt/ui", () => ({
  Avatar: () => <i />,
  Header: (props: { children?: JSX.Element }) => (
    <header>{props.children}</header>
  ),
  Button: (props: {
    children?: JSX.Element;
    onPress?: () => void;
    isDisabled?: boolean;
    type?: string;
    "data-testid"?: string;
  }) => (
    <button
      type={(props.type as "submit" | undefined) ?? "button"}
      data-testid={props["data-testid"]}
      disabled={props.isDisabled}
      onClick={() => props.onPress?.()}
    >
      {props.children}
    </button>
  ),
  TextField: (props: { value?: string; "data-testid"?: string }) => (
    <input data-testid={props["data-testid"]} value={props.value ?? ""} />
  ),
  Toggle: () => <input type="checkbox" />,
  Segmented: (props: {
    value: string;
    options: { value: string; label: JSX.Element }[];
    onChange: (value: string) => void;
  }) => (
    <div role="radiogroup">
      {/* eslint-disable-next-line solid/prefer-for -- a fixed test double */}
      {props.options.map((option) => (
        <button
          type="button"
          role="radio"
          data-testid={`set-${option.value}`}
          aria-checked={props.value === option.value}
          onClick={() => props.onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  ),
  FloatingSelect: (props: {
    children?: JSX.Element;
    value?: string;
    "data-testid"?: string;
  }) => (
    <div
      role="listbox"
      data-testid={props["data-testid"]}
      data-value={props.value}
    >
      {props.children}
    </div>
  ),
  MenuItem: (props: { children?: JSX.Element; value: string }) => (
    <div role="option" data-value={props.value}>
      {props.children}
    </div>
  ),
}));
vi.mock("@revolt/ui/components/design", () => ({ ColourWell: () => <i /> }));
vi.mock("@revolt/i18n/errors", () => ({
  TranslatedError: (props: { error: { type?: string } }) => (
    <span>{props.error?.type}</span>
  ),
}));

import { TeamForm } from "./TeamForm";

const TEAM = {
  _id: "T1",
  name: "Zrzur Falcons",
  tag: "ZRZ",
  description: "",
  games: ["Chess"],
  region: "Levant",
  languages: ["ar"],
  captain: "CAP",
  recruiting: { open: false, games: [], note: "", questions: [] },
  record: { tournaments: 0, wins: 0, matches_won: 0, matches_lost: 0 },
  trophies: [],
};

let dispose: (() => void) | undefined;
const byTest = (id: string) =>
  document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const settle = async () => {
  for (let i = 0; i < 8; i++) await new Promise((done) => setTimeout(done, 0));
};

function show(teamId?: string) {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <TeamForm teamId={teamId} />
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
}

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  raw.mockClear();
  uploadFile.mockClear();
  openModal.mockClear();
  plus = false;
  routes = {};
  URL.createObjectURL = () => "blob:x";
});
afterEach(() => dispose?.());

describe("a team's crest and home", () => {
  it("draws the crest as it is picked, and sends it with the home server", async () => {
    routes["post /teams"] = (body) => ({ ...TEAM, ...(body as object) });
    show();
    await settle();
    expect(byTest("team-logo-upload")).toBeNull();
    const crest = () =>
      document
        .querySelector("[data-testid=team-crest-maker] [data-team-crest]")!
        .getAttribute("data-team-crest");
    // a new team starts with the shield: no cross shapes (design rules)
    expect(crest()).toBe("blade:shield:raspberry");
    byTest("team-crest-shape-hexagon")!.click();
    byTest("set-classic")!.click();
    await settle();
    byTest("team-crest-symbol-falcon")!.click();
    byTest("team-crest-colour-gold")!.click();
    await settle();
    expect(crest()).toBe("hexagon:falcon:gold");
    // an emblem of another collection, with a second colour
    byTest("set-levant")!.click();
    await settle();
    expect(byTest("team-crest-symbol-falcon")).toBeNull();
    byTest("team-crest-symbol-khatam")!.click();
    byTest("team-crest-accent-crimson")!.click();
    await settle();
    expect(crest()).toBe("hexagon:khatam:gold:crimson");
    byTest("team-crest-accent-auto")!.click();
    await settle();
    expect(crest()).toBe("hexagon:khatam:gold");
    expect(byTest("team-crest-colour-gold")!.getAttribute("aria-checked")).toBe(
      "true",
    );
    // the servers the person owns, by name, after the empty choice
    const select = byTest("team-field-server")!;
    const options = select.querySelectorAll<HTMLElement>('[role="option"]');
    expect([...options].map((option) => option.dataset.value)).toEqual([
      "",
      "S1",
      "S2",
    ]);
  });

  it("offers no cross shapes, but a team keeps the one it has", async () => {
    show();
    await settle();
    expect(byTest("team-crest-symbol-sword")).toBeNull();
    expect(byTest("team-crest-symbol-controller")).toBeNull();
    expect(byTest("team-crest-symbol-shield")).not.toBeNull();
    byTest("set-arena")!.click();
    await settle();
    for (const id of ["crossed-swords", "gamepad", "bow", "sword-shield"])
      expect(byTest(`team-crest-symbol-${id}`)).toBeNull();
    expect(byTest("team-crest-symbol-headset")).not.toBeNull();
    dispose?.();

    routes["get /teams/T1"] = () => ({
      ...TEAM,
      server: "S1",
      home: { _id: "S1", name: "Home" },
      crest: { shape: "blade", symbol: "crossed-swords", colour: "raspberry" },
    });
    show("T1");
    await settle();
    expect(
      byTest("team-crest-symbol-crossed-swords")!.getAttribute("aria-checked"),
    ).toBe("true");
    expect(byTest("team-crest-symbol-gamepad")).toBeNull();
  });

  it("asks for a home server before it creates the team", async () => {
    show();
    await settle();
    byTest("team-submit")!.click();
    await settle();
    expect(raw).not.toHaveBeenCalled();
    expect(byTest("team-server-note")!.hasAttribute("data-problem")).toBe(true);
  });

  it("shows an old uploaded logo until the captain takes a crest", async () => {
    routes["get /teams/T1"] = () => ({
      ...TEAM,
      server: "S1",
      home: { _id: "S1", name: "Home" },
      logo: { _id: "L1", tag: "icons" },
    });
    routes["patch /teams/T1"] = (body) => ({ ...TEAM, ...(body as object) });
    show("T1");
    await settle();
    expect(
      document.querySelector("[data-testid=team-crest-maker] img"),
    ).not.toBeNull();
    byTest("team-logo-remove")!.click();
    await settle();
    expect(
      document.querySelector(
        "[data-testid=team-crest-maker] [data-team-crest]",
      ),
    ).not.toBeNull();
    byTest("team-submit")!.click();
    await settle();
    const patch = raw.mock.calls.find(([method]) => method === "patch");
    expect(patch?.[2]).toMatchObject({
      crest: { shape: "blade", symbol: "shield", colour: "raspberry" },
      remove: ["Logo"],
    });
    expect((patch?.[2] as { server?: string }).server).toBeUndefined();
  });

  it("keeps a team on its server", async () => {
    routes["get /teams/T1"] = () => ({
      ...TEAM,
      server: "S1",
      home: { _id: "S1", name: "Home" },
    });
    show("T1");
    await settle();
    const select = byTest("team-field-server")!;
    const options = select.querySelectorAll<HTMLElement>('[role="option"]');
    expect([...options].map((option) => option.dataset.value)).toEqual(["S1"]);
    expect(byTest("team-server-note")!.textContent).toContain("stays with it");
    // the short tag stays (tournaments); the worn pill, its badge and its
    // colour went with server tags (proposal 0025)
    expect(byTest("team-field-tag")).not.toBeNull();
    expect(byTest("team-tag-preview")).toBeNull();
    expect(byTest("team-badge-picker")).toBeNull();
    expect(document.querySelector("[data-team-tag]")).toBeNull();
  });

  it("asks for a new home when the old one is gone, and sends it", async () => {
    // the server was deleted: the team keeps no `server` and no `home`
    routes["get /teams/T1"] = () => ({ ...TEAM, server: undefined });
    routes["patch /teams/T1"] = (body) => ({ ...TEAM, ...(body as object) });
    show("T1");
    await settle();
    byTest("team-submit")!.click();
    await settle();
    expect(
      raw.mock.calls.find(([method]) => method === "patch"),
    ).toBeUndefined();
    expect(byTest("team-server-note")!.hasAttribute("data-problem")).toBe(true);
  });
});
