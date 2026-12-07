import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { type JSX } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Proposal 0008, Limits / 0007 "Server cost": a team logo is at most
 * `team_logo_size` bytes (free 1 MB). A larger one is refused before the
 * upload, and the server's `TeamLogoTooLarge` is shown the same way.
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
  FloatingSelect: (props: { children?: JSX.Element }) => (
    <select>{props.children}</select>
  ),
  MenuItem: (props: { children?: JSX.Element; value: string }) => (
    <option value={props.value}>{props.children}</option>
  ),
}));
vi.mock("@revolt/ui/components/design", () => ({ ColourWell: () => <i /> }));
vi.mock("@revolt/i18n/errors", () => ({
  TranslatedError: (props: { error: { type?: string } }) => (
    <span>{props.error?.type}</span>
  ),
}));

import { TeamForm } from "./TeamForm";

const MIB = 1_048_576;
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

/** Pick a file of this many bytes in the logo picker */
function pick(bytes: number, type = "image/png") {
  const input = byTest("team-logo-input") as HTMLInputElement;
  const file = new File(["x"], "logo.png", { type });
  Object.defineProperty(file, "size", { value: bytes });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  input.dispatchEvent(new Event("change", { bubbles: true }));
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

describe("team logo size", () => {
  it("refuses a picture over 1 MB on a new free team before uploading, with the Feather hint", async () => {
    show();
    await settle();
    expect(byTest("team-form")!.textContent).toContain("Up to 1 MB.");
    pick(2_000_000);
    await settle();
    expect(uploadFile).not.toHaveBeenCalled();
    expect(byTest("team-logo-problem")!.textContent).toContain(
      "This picture is 2 MB. A team logo can be at most 1 MB.",
    );
    byTest("team-logo-hint")!.click();
    expect(openModal).toHaveBeenCalledWith(
      expect.objectContaining({ type: "settings", config: "user" }),
    );
  });

  it("uploads a picture that fits", async () => {
    show();
    await settle();
    pick(MIB);
    await settle();
    expect(uploadFile).toHaveBeenCalledTimes(1);
    expect(byTest("team-logo-problem")).toBeNull();
  });

  it("follows the team's team_logo_size, without the hint on Plus", async () => {
    plus = true;
    routes["get /teams/T1"] = () => ({
      ...TEAM,
      perks: { plus: true, team_logo_size: 2_500_000 },
    });
    show("T1");
    await settle();
    pick(2_000_000);
    await settle();
    expect(uploadFile).toHaveBeenCalledTimes(1);
    pick(3_000_000);
    await settle();
    expect(uploadFile).toHaveBeenCalledTimes(1);
    expect(byTest("team-logo-problem")!.textContent).toContain(
      "A team logo can be at most 2.5 MB.",
    );
    expect(byTest("team-logo-hint")).toBeNull();
  });

  it("checks nothing for a team whose server does not say the size", async () => {
    routes["get /teams/T1"] = () => TEAM;
    show("T1");
    await settle();
    pick(5_000_000);
    await settle();
    expect(uploadFile).toHaveBeenCalledTimes(1);
    expect(byTest("team-logo-problem")).toBeNull();
  });

  it("shows the server's TeamLogoTooLarge with the limit and the hint", async () => {
    routes["get /teams/T1"] = () => TEAM;
    routes["patch /teams/T1"] = () => {
      throw { type: "TeamLogoTooLarge", max: MIB, plus_max: 2_500_000 };
    };
    show("T1");
    await settle();
    pick(900_000);
    await settle();
    expect(uploadFile).toHaveBeenCalledTimes(1);
    byTest("team-submit")!.click();
    await settle();
    expect(
      raw.mock.calls.some(
        ([method, path]) => method === "patch" && path === "/teams/T1",
      ),
    ).toBe(true);
    expect(byTest("team-logo-problem")!.textContent).toContain(
      "This picture is too large. A team logo can be at most 1 MB.",
    );
    expect(byTest("team-logo-hint")).not.toBeNull();
    expect(byTest("team-error")).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });
});
