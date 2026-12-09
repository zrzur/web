/* eslint-disable @typescript-eslint/no-explicit-any -- test doubles */
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { createSignal } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <span /> }));
vi.mock("@revolt/ui", () => ({
  Button: (props: any) => (
    <button data-testid={props["data-testid"]}>{props.children}</button>
  ),
  FloatingSelect: (props: any) => (
    <div role="listbox" aria-label={props["aria-label"]}>
      {props.children}
    </div>
  ),
  MenuItem: (props: any) => (
    <div role="option" data-value={props.value}>
      {props.children}
    </div>
  ),
  TextField: (props: any) => (
    <input
      aria-label={props["aria-label"] ?? props.label}
      value={props.value}
    />
  ),
  Toggle: () => <input type="checkbox" />,
}));
vi.mock("../../../channels/text/interactions/store", () => ({
  openLocalForm: () => undefined,
}));

const { FormBuilder } = await import("./FormBuilder");

const field = (label: string) => ({
  type: "Field",
  label,
  component: { type: "TextInput", custom_id: label, style: "Short" },
});

let dispose: (() => void) | undefined;
function mount(props: Record<string, unknown>, fields: number) {
  // the form changes as the owner of the builder keeps it
  const [value, setValue] = createSignal<any>({
    custom_id: "za:form",
    title: "Staff",
    components: Array.from({ length: fields }, (_, i) => field(`Q${i}`)),
  });
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <FormBuilder value={value()} onChange={setValue} {...props} />
      </I18nProvider>
    ),
    document.getElementById("root")!,
  );
}

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.innerHTML = '<div id="root"></div>';
});
afterEach(() => dispose?.());

/** Opens the list of kinds and gives the button that adds a short answer */
const addField = () => {
  document
    .querySelector<HTMLButtonElement>('[data-testid="add-question"]')
    ?.click();
  return document.querySelector<HTMLButtonElement>('button[data-kind="Short"]');
};

describe("the form editor's limits", () => {
  it("keeps the ticket limit by default", () => {
    mount({}, 5);
    expect(document.body.textContent).toContain("5 of 5 questions");
    // words can still be added; another question can't
    expect(addField()?.disabled).toBe(true);
    expect(
      document.querySelector('input[aria-label="Title of the form"]'),
    ).not.toBeNull();
  });

  it("takes the limit it is given, and can leave the title out", () => {
    mount({ maxFields: 25, maxBlocks: 50, hideTitle: true }, 5);
    expect(document.body.textContent).toContain("5 of 25 questions");
    expect(addField()?.disabled).toBe(false);
    expect(
      document.querySelector('input[aria-label="Title of the form"]'),
    ).toBeNull();
  });

  it("closes every question but one, and adds a question open", () => {
    mount({ maxFields: 25, maxBlocks: 50, hideTitle: true }, 3);
    const cards = () => document.querySelectorAll('[data-testid="form-card"]');
    const open = () =>
      document.querySelectorAll('[data-testid="form-card"][data-open]');
    expect(cards()).toHaveLength(3);
    expect(open()).toHaveLength(0);
    cards()[1]
      .querySelector<HTMLButtonElement>('[data-testid="form-card-toggle"]')!
      .click();
    expect(open()).toHaveLength(1);
    expect(open()[0]).toBe(cards()[1]);
    addField()!.click();
    expect(cards()).toHaveLength(4);
    expect(open()).toHaveLength(1);
    expect(open()[0]).toBe(cards()[3]);
  });

  it("offers files only where they are taken", () => {
    mount({ maxFields: 25, maxBlocks: 50, hideTitle: true }, 1);
    addField();
    expect(document.querySelector('button[data-kind="FileUpload"]')).toBeNull();
    dispose?.();
    document.body.innerHTML = '<div id="root"></div>';
    mount(
      { maxFields: 25, maxBlocks: 50, hideTitle: true, allowFiles: true },
      1,
    );
    addField();
    document
      .querySelector<HTMLButtonElement>('button[data-kind="FileUpload"]')!
      .click();
    expect(document.body.textContent).toContain("Accepted files");
  });
});
