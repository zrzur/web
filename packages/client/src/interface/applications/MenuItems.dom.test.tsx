/* eslint-disable @typescript-eslint/no-explicit-any -- test doubles */
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { createSignal } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const [on, setOn] = createSignal(true);
const [list, setList] = createSignal<any>({
  forms: [],
  manager: false,
  reviews: [],
});
const [waiting, setWaiting] = createSignal<number | undefined>(0);
const opened: any[] = [];
const navigated: string[] = [];
const applied: string[] = [];

vi.mock("@revolt/client", () => ({ useClient: () => () => ({}) }));
vi.mock("@revolt/modal", () => ({
  useModals: () => ({
    openModal: (modal: any) => opened.push(modal),
    showError: () => undefined,
  }),
}));
vi.mock("@revolt/routing", () => ({
  useNavigate: () => (to: string) => navigated.push(to),
}));
vi.mock("@revolt/state", () => ({
  useState: () => ({ appDrawer: () => undefined }),
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <span /> }));
vi.mock("@revolt/app/menus/ContextMenu", () => ({
  ContextMenuButton: (props: any) => (
    <button data-testid={props["data-testid"]} onClick={() => props.onClick()}>
      {props.children}
      {props.actionIcon}
    </button>
  ),
  ContextMenuDivider: () => <hr />,
  ContextMenuSubMenu: (props: any) => (
    <div data-testid={props["data-testid"]}>
      {props.buttonContent}
      {props.children}
    </div>
  ),
}));
vi.mock("../common/ListPageHeader", () => ({
  ListCount: (props: any) => (
    <span data-testid={props["data-testid"]} aria-label={props["aria-label"]}>
      {props.children}
    </span>
  ),
}));
vi.mock("./useApply", () => ({
  useApply: () => async (server: string) => {
    applied.push(server);
  },
}));
vi.mock("./store", () => ({
  applicationsOn: () => on(),
  serverFormList: () => list(),
  openForms: (forms: any[]) => forms.filter((form) => form.open),
  isReviewer: (value: any) => value.manager || value.reviews.length > 0,
  pendingCount: () => waiting(),
}));

const { ApplicationMenuItems } = await import("./MenuItems");

let dispose: (() => void) | undefined;
const server: any = { id: "S" };
const q = (id: string) =>
  document.querySelector<HTMLElement>(`[data-testid="${id}"]`);

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.innerHTML = '<div id="root"></div>';
  setOn(true);
  setList({ forms: [], manager: false, reviews: [] });
  setWaiting(0);
  opened.length = 0;
  navigated.length = 0;
  applied.length = 0;
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <ApplicationMenuItems server={server} />
      </I18nProvider>
    ),
    document.getElementById("root")!,
  );
});
afterEach(() => dispose?.());

describe("the server menu's applications entries", () => {
  it("shows nothing while applications are off", () => {
    setOn(false);
    expect(q("applications-mine")).toBeNull();
    expect(q("applications-apply")).toBeNull();
  });

  it("offers Apply only with an open form", () => {
    expect(q("applications-apply")).toBeNull();
    setList({ forms: [{ _id: "F", open: true }], manager: false, reviews: [] });
    q("applications-apply")!.click();
    expect(applied).toEqual(["S"]);
  });

  it("shows nothing to a member with no form open to apply to", () => {
    expect(q("applications-menu")).toBeNull();
  });

  it("opens the person's own applications", () => {
    setList({ forms: [{ _id: "F", open: true }], manager: false, reviews: [] });
    q("applications-mine")!.click();
    expect(opened).toEqual([{ type: "my_applications" }]);
  });

  it("shows reviewers the review page with the number waiting", () => {
    expect(q("applications-review")).toBeNull();
    setList({ forms: [], manager: false, reviews: ["F"] });
    setWaiting(3);
    const badge = q("applications-pending")!;
    expect(badge.textContent).toBe("3");
    expect(badge.getAttribute("aria-label")).toBe("3 applications waiting");
    q("applications-review")!.click();
    expect(navigated).toEqual(["/server/S/applications"]);
  });

  it("shows no badge with nothing waiting", () => {
    setList({ forms: [], manager: true, reviews: [] });
    expect(q("applications-review")).not.toBeNull();
    expect(q("applications-pending")).toBeNull();
  });
});
