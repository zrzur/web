/* eslint-disable @typescript-eslint/no-explicit-any -- test doubles */
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { Show, createSignal } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const calls: any[] = [];
const [forms, setForms] = createSignal<any[]>([]);
// the save bar as the page shows it, and where the page asked to go with it
const bar = { show: false, saving: false, canSave: true };
const moves: { to: string; held: boolean }[] = [];

vi.mock("@revolt/client", () => ({
  useClient: () => () => ({ user: { id: "ME" } }),
}));
vi.mock("@revolt/i18n/errors", () => ({
  TranslatedError: (props: any) => <span>{String(props.error?.type)}</span>,
  useError: () => (error: any) => String(error?.type),
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <i /> }));
vi.mock("@revolt/ui", () => ({
  Button: (props: any) => (
    <button
      data-testid={props["data-testid"]}
      disabled={props.isDisabled}
      onClick={() => props.onPress?.()}
    >
      {props.children}
    </button>
  ),
  TextField: (props: any) => (
    <input
      data-testid={props["data-testid"]}
      aria-label={props["aria-label"] ?? props.label}
      value={props.value ?? ""}
      onInput={(e) => props.onInput?.(e)}
    />
  ),
  FloatingSelect: (props: any) => (
    <div role="listbox">
      <input
        data-testid="panel-channel"
        value={props.value}
        onChange={(e) => props.onChange?.(e)}
      />
      {props.children}
    </div>
  ),
  MenuItem: (props: any) => (
    <div role="option" data-value={props.value}>
      {props.children}
    </div>
  ),
  SettingsNote: (props: any) => <p>{props.children}</p>,
  SettingsRow: (props: any) => (
    <div>
      {props.title}
      {props.control?.({ labelId: "l" })}
    </div>
  ),
  SettingsSection: (props: any) => <section>{props.children}</section>,
  Toggle: () => <input type="checkbox" />,
  useSnackbar: () => ({ show: () => undefined }),
  SettingsSaveBar: (props: any) => {
    // the real bar holds back leaving the page while it shows or saves
    const track = () => {
      bar.show = props.show;
      bar.saving = !!props.saving;
      bar.canSave = props.canSave !== false;
      return null;
    };
    return (
      <>
        {track()}
        <Show when={props.show}>
          <div data-testid="save-bar">
            <button data-testid="save" onClick={() => props.onSave()} />
            <button data-testid="reset" onClick={() => props.onReset()} />
          </div>
        </Show>
      </>
    );
  },
}));
vi.mock("../layout", () => ({
  Anchor: (props: any) => (
    <div data-anchor={props.id}>
      {props.title}
      {props.children}
    </div>
  ),
  PageWithAside: (props: any) => (
    <div>
      {props.children}
      {props.aside}
    </div>
  ),
  ReadOnlyNote: (props: any) => <p>{props.children}</p>,
  missing: () => undefined,
}));
vi.mock("../../Settings", () => ({
  useSettingsNavigation: () => ({
    navigate: (to: string) => moves.push({ to, held: bar.show || bar.saving }),
  }),
}));
vi.mock("../ConfirmDialog", () => ({ ConfirmDialog: () => null }));
vi.mock("../tickets/FormBuilder", () => ({
  FormBuilder: (props: any) => (
    <button
      data-testid="add-question"
      onClick={() =>
        props.onChange({
          ...props.value,
          components: [
            ...props.value.components,
            {
              type: "Field",
              label: "Why?",
              component: { type: "TextInput", custom_id: "q1" },
            },
          ],
        })
      }
    />
  ),
  formProblems: () => [],
}));
vi.mock("./RoleChips", () => ({ RoleChips: () => <span /> }));
vi.mock("../../../channels/text/interactions/store", () => ({
  openLocalForm: () => undefined,
}));
vi.mock("../../../../../../src/interface/perks/LevelLock", () => ({
  LimitHint: () => null,
}));
vi.mock("../../../../../../src/interface/perks/serverPerks", () => ({
  serverPerks: () => ({ level: 0, limits: {} }),
  limitOf: () => ({ max: undefined, raised: false }),
}));
vi.mock("../../../../../../src/interface/applications/store", () => ({
  serverForms: () => forms(),
  keepForm: (_server: string, form: any) =>
    setForms((now) => [...now.filter((f) => f._id !== form._id), form]),
  dropForm: () => undefined,
}));
vi.mock(
  "../../../../../../src/interface/applications/applicationApi",
  async (original) => {
    const real: any = await original();
    return {
      ...real,
      applicationApi: () => ({
        createForm: async (_s: string, body: any) => {
          calls.push(["create", body.title]);
          return { ...body, _id: "NEWFORM", server: "S", panel: null };
        },
        editForm: async (_s: string, id: string, body: any) => {
          calls.push(["edit", id, body]);
          const before = forms().find((f) => f._id === id);
          return { ...before, ...body };
        },
        postPanel: async (_s: string, id: string, channel: string) => {
          calls.push(["panel", id, channel]);
          return { _id: "" };
        },
      }),
    };
  },
);

const { ApplicationFormPage } = await import("./ApplicationFormPage");
const { emptyForm } =
  await import("../../../../../../src/interface/applications/rules");

const savedForm = () => ({
  ...emptyForm("S"),
  _id: "F1",
  title: "Staff",
  description: "Join the team",
  form: {
    custom_id: "application",
    title: "Staff",
    components: [
      {
        type: "Field",
        label: "Why?",
        component: { type: "TextInput", custom_id: "q1" },
      },
    ],
  },
  // the server writes the keys in its own order
  requirements: { roles_any: [], min_member_days: 0, min_account_age_days: 0 },
});

const server: any = {
  id: "S",
  channels: [{ id: "C1", name: "general", type: "TextChannel" }],
  roles: new Map(),
  havePermission: () => true,
  owner: { self: true },
};

let dispose: (() => void) | undefined;
const q = (id: string) =>
  document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const type = (id: string, value: string) => {
  const field = q(id) as HTMLInputElement;
  field.value = value;
  field.dispatchEvent(new InputEvent("input", { bubbles: true }));
};

function open(formId: string) {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <ApplicationFormPage server={server} formId={formId} />
      </I18nProvider>
    ),
    document.getElementById("root")!,
  );
}

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.innerHTML = '<div id="root"></div>';
  calls.length = 0;
  moves.length = 0;
  setForms([]);
});
afterEach(() => dispose?.());

describe("a saved form, opened again", () => {
  it("shows what was saved, with nothing unsaved, once the forms load", async () => {
    open("F1");
    // the forms are not loaded yet
    setForms([savedForm()]);
    await flush();
    expect((q("application-form-title") as HTMLInputElement).value).toBe(
      "Staff",
    );
    expect(q("save-bar")).toBeNull();
    expect(q("application-form-problems")).toBeNull();
  });

  it("can post its panel", async () => {
    setForms([savedForm()]);
    open("F1");
    const select = q("panel-channel") as HTMLInputElement;
    select.value = "C1";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    const post = q("application-post-panel") as HTMLButtonElement;
    expect(post.disabled).toBe(false);
    post.click();
    await flush();
    expect(calls).toEqual([["panel", "F1", "C1"]]);
  });

  it("only holds the page while something really changed", async () => {
    setForms([savedForm()]);
    open("F1");
    expect(q("save-bar")).toBeNull();
    type("application-form-title", "Staff team");
    expect(q("save-bar")).not.toBeNull();
    // typed back as it was: nothing to save
    type("application-form-title", "Staff");
    expect(q("save-bar")).toBeNull();
    type("application-form-title", "Staff team");
    q("reset")!.click();
    expect(q("save-bar")).toBeNull();
    expect((q("application-form-title") as HTMLInputElement).value).toBe(
      "Staff",
    );
  });

  it("is not held by a new copy of the same form from the server", async () => {
    setForms([savedForm()]);
    open("F1");
    setForms([
      { ...savedForm(), requirements: { ...savedForm().requirements } },
    ]);
    await flush();
    expect(q("save-bar")).toBeNull();
  });
});

describe("a new form", () => {
  it("is not held before anything is entered", () => {
    open("new");
    expect(q("save-bar")).toBeNull();
  });

  it("is saved once, then edited, and the page moves to it", async () => {
    open("new");
    type("application-form-title", "Staff");
    q("add-question")!.click();
    expect(q("save-bar")).not.toBeNull();
    q("save")!.click();
    await flush();
    expect(calls).toEqual([["create", "Staff"]]);
    // the page could leave: nothing unsaved, nothing saving
    expect(moves).toEqual([{ to: "applications/NEWFORM", held: false }]);
    expect(q("save-bar")).toBeNull();
    // the panel part of a saved form shows
    expect(q("application-post-panel")).not.toBeNull();

    type("application-form-title", "Staff team");
    q("save")!.click();
    await flush();
    expect(calls).toEqual([
      ["create", "Staff"],
      ["edit", "NEWFORM", expect.objectContaining({ title: "Staff team" })],
    ]);
    expect(moves).toHaveLength(1);
  });
});
