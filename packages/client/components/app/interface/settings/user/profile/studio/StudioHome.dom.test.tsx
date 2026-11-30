import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { createSignal } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/ui", async () => {
  const { For } = await import("solid-js");
  return {
    Button: (props: {
      children?: unknown;
      onPress?: () => void;
      isDisabled?: boolean;
      "data-testid"?: string;
    }) => (
      <button
        data-testid={props["data-testid"]}
        disabled={props.isDisabled}
        onClick={() => props.onPress?.()}
      >
        {props.children as never}
      </button>
    ),
    Checkbox: (props: {
      checked?: boolean;
      disabled?: boolean;
      children?: unknown;
      onChange?: (event: { currentTarget: HTMLInputElement }) => void;
      "aria-label"?: string;
      "data-testid"?: string;
    }) => (
      <label>
        <input
          type="checkbox"
          aria-label={props["aria-label"]}
          data-testid={props["data-testid"]}
          checked={props.checked}
          disabled={props.disabled}
          onChange={(event) => props.onChange?.(event)}
        />
        {props.children as never}
      </label>
    ),
    Dialog: (props: {
      show: boolean;
      title?: unknown;
      children?: unknown;
      actions?: { text: unknown; onClick?: () => unknown }[];
    }) => (
      <>
        {props.show ? (
          <div role="dialog">
            <h2>{props.title as never}</h2>
            {props.children as never}
            <For each={props.actions ?? []}>
              {(action) => (
                <button data-action onClick={() => action.onClick?.()}>
                  {action.text as never}
                </button>
              )}
            </For>
          </div>
        ) : null}
      </>
    ),
  };
});
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <svg /> }));
vi.mock("../CommunityParts", () => ({
  useDate: () => (ms?: number) => (ms ? "a date" : ""),
  CommunityImage: () => <span data-art />,
  DecorationArt: () => null,
  EffectArt: () => null,
  NameplateArt: () => null,
}));
vi.mock("../CreatorPublicName", () => ({
  CreatorPublicName: () => <div data-public-name />,
}));
vi.mock("../studioTemplates", () => ({
  downloadTemplate: vi.fn(),
  templatePicture: vi.fn(async () => undefined),
}));
const api = vi.hoisted(() => ({
  removed: [] as string[],
  archived: [] as string[],
  /** ids the server refuses to delete while they are out in Designs */
  out: new Set<string>(),
}));
vi.mock("@revolt/client", () => ({ useClient: () => () => ({}) }));
vi.mock("../communityApi", async (original) => ({
  ...(await original<typeof import("../communityApi")>()),
  communityApi: {
    remove: vi.fn(async (_client: unknown, id: string) => {
      if (api.out.has(id)) throw new Error("withdraw it first");
      api.removed.push(id);
    }),
    archive: vi.fn(async (_client: unknown, id: string) => {
      api.archived.push(id);
      api.out.delete(id);
    }),
  },
}));

import type { CommunityItem, CommunityPermissions } from "../communityApi";

import { StudioHome } from "./StudioHome";

const item = (over: Partial<CommunityItem>): CommunityItem =>
  ({
    _id: "01",
    kind: "Decoration",
    name: "Rose ring",
    creator_id: "u",
    file: { _id: "f" },
    status: "Draft",
    revision: 1,
    popularity: 0,
    ...over,
  }) as CommunityItem;

const perms = (creator: string) =>
  ({ creator, permissions: [] }) as unknown as CommunityPermissions;

const [items, setItems] = createSignal<CommunityItem[]>([]);
const [state, setState] = createSignal({ loading: false, failed: false });
const [readOnly, setReadOnly] = createSignal(false);
const calls = {
  retry: 0,
  created: 0,
  opened: "",
  edited: "",
  removed: [] as string[],
};

let dispose: (() => void) | undefined;
beforeEach(() => {
  setItems([]);
  setState({ loading: false, failed: false });
  setReadOnly(false);
  Object.assign(calls, {
    retry: 0,
    created: 0,
    opened: "",
    edited: "",
    removed: [],
  });
  api.removed = [];
  api.archived = [];
  api.out.clear();
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.innerHTML = '<div id="root"></div>';
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <StudioHome
          items={items()}
          loading={state().loading}
          failed={state().failed}
          onRetry={() => calls.retry++}
          perms={perms(readOnly() ? "Suspended" : "Active")}
          readOnly={readOnly()}
          effects
          name="Lina"
          onLeave={() => undefined}
          onNew={() => calls.created++}
          onOpen={(target) => (calls.opened = target._id)}
          onEdit={(target) => (calls.edited = target._id)}
          onRemoved={(ids) => calls.removed.push(...ids)}
        />
      </I18nProvider>
    ),
    document.getElementById("root")!,
  );
});
afterEach(() => dispose?.());

const q = (selector: string) => document.querySelector<HTMLElement>(selector);
const all = (selector: string) => [
  ...document.querySelectorAll<HTMLElement>(selector),
];
const tid = (id: string) => `[data-testid='${id}']`;

describe("studio home", () => {
  it("says so when there is nothing yet, with a way to start", () => {
    expect(q(tid("studio-empty"))?.textContent).toContain("No designs yet");
    q(tid("studio-new"))!.click();
    expect(calls.created).toBe(1);
  });

  it("shows loading, then an error with a retry", () => {
    setState({ loading: true, failed: false });
    expect(q(tid("studio-loading"))?.getAttribute("aria-busy")).toBe("true");
    expect(q(tid("studio-empty"))).toBeNull();
    setState({ loading: false, failed: true });
    const alert = q("[role='alert']")!;
    expect(alert.textContent).toContain("couldn't be loaded");
    alert.querySelector("button")!.click();
    expect(calls.retry).toBe(1);
  });

  it("lists designs with their state, and puts what waits for the creator on top", () => {
    setItems([
      item({
        _id: "1",
        name: "Rose ring",
        status: "Published",
        popularity: 12,
      }),
      item({
        _id: "2",
        name: "Night comets",
        kind: "Effect",
        status: "ChangesRequested",
        review_note: "frame 18 flashes",
      }),
      item({
        _id: "3",
        name: "Calm waves",
        kind: "Nameplate",
        status: "Archived",
      }),
    ]);
    expect(all(tid("studio-row")).length).toBe(3);
    expect(all(tid("studio-attention")).length).toBe(1);
    expect(q(tid("studio-attention"))!.textContent).toContain(
      "frame 18 flashes",
    );
    // no review tabs: Zrzur has no review step (owner, 2026-11-30)
    expect(q(tid("studio-tab-attention"))).toBeNull();
    expect(q(tid("studio-tab-review"))).toBeNull();
    expect(q(tid("studio-stats"))!.textContent).toContain("12");
    // a withdrawn design does not count against the limit
    expect(q(tid("studio-stats"))!.textContent).toContain("2 / 50");
    // the note sits under its row too
    const row = all(tid("studio-row")).find(
      (entry) => entry.dataset.id === "2",
    )!;
    expect(row.textContent).toContain("Reviewer's note:");
    expect(row.querySelector(tid("studio-status"))!.textContent).toBe(
      "Changes needed",
    );
  });

  it("filters by tab, type and search", () => {
    setItems([
      item({ _id: "1", name: "Rose ring", status: "Published" }),
      item({
        _id: "2",
        name: "Calm waves",
        kind: "Nameplate",
        status: "Archived",
      }),
    ]);
    q(tid("studio-tab-withdrawn"))!.click();
    expect(all(tid("studio-row")).map((row) => row.dataset.id)).toEqual(["2"]);
    q(tid("studio-tab-all"))!.click();
    const search = q(tid("studio-search")) as HTMLInputElement;
    search.value = "rose";
    search.dispatchEvent(new InputEvent("input", { bubbles: true }));
    expect(all(tid("studio-row")).map((row) => row.dataset.id)).toEqual(["1"]);
    search.value = "nothing like it";
    search.dispatchEvent(new InputEvent("input", { bubbles: true }));
    expect(q(tid("studio-empty"))!.textContent).toContain("Nothing here");
  });

  it("opens and edits from a row; a withdrawn design has no edit", () => {
    setItems([
      item({ _id: "1", name: "Rose ring", status: "Published" }),
      item({ _id: "2", name: "Calm waves", status: "Archived" }),
    ]);
    const rows = all(tid("studio-row"));
    rows[0].querySelector<HTMLElement>("button")!.click();
    expect(calls.opened).toBe("1");
    rows[0].querySelector<HTMLElement>(tid("studio-row-edit"))!.click();
    expect(calls.edited).toBe("1");
    expect(rows[1].querySelector(tid("studio-row-edit"))).toBeNull();
  });

  it("changes nothing for a suspended creator", () => {
    setItems([item({ _id: "1", status: "Draft" })]);
    setReadOnly(true);
    expect(q(tid("studio-new"))).toBeNull();
    expect(q(tid("studio-row-edit"))).toBeNull();
    expect(all(tid("studio-row")).length).toBe(1);
  });

  it("deletes many designs for good at once, published ones too", async () => {
    setItems([
      item({ _id: "1", name: "Rose ring", status: "Published", popularity: 3 }),
      item({ _id: "2", name: "Moon plate", status: "Draft" }),
      item({ _id: "3", name: "Kept", status: "Draft" }),
    ]);
    // the published one is refused until it is withdrawn
    api.out.add("1");
    const box = (name: string) =>
      q(`input[aria-label='Select ${name}']`) as HTMLInputElement;
    box("Rose ring").click();
    box("Moon plate").click();
    expect(q(tid("studio-picked-count"))!.textContent).toContain("2");
    q(tid("studio-delete-picked"))!.click();
    const dialog = q("[role='dialog']")!;
    expect(dialog.textContent).toContain("Delete 2 designs for good?");
    expect(dialog.textContent).toContain("3 people wear them now.");
    const confirm = [
      ...dialog.querySelectorAll<HTMLElement>("[data-action]"),
    ].find((button) => button.textContent === "Delete for good")!;
    confirm.click();
    await vi.waitFor(() => expect(calls.removed.length).toBe(2));
    expect([...api.removed].sort()).toEqual(["1", "2"]);
    expect(api.archived).toEqual(["1"]);
    expect(calls.removed.sort()).toEqual(["1", "2"]);
  });

  it("selects everything shown with one box", () => {
    setItems([
      item({ _id: "1", name: "A", status: "Published" }),
      item({ _id: "2", name: "B", status: "Draft" }),
      // taken down by staff: never deleted from here
      item({ _id: "3", name: "C", status: "Suspended" }),
    ]);
    (q(`${tid("studio-pick-all")}`) as HTMLInputElement).click();
    expect(q(tid("studio-picked-count"))!.textContent).toContain("2");
    expect(q("input[aria-label='Select C']")).toBeNull();
  });
});
