/* eslint-disable @typescript-eslint/no-explicit-any -- test doubles */
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <span /> }));
vi.mock("@revolt/ui", () => ({
  Button: (props: any) => (
    <button data-testid={props["data-testid"]}>{props.children}</button>
  ),
  FloatingSelect: (props: any) => (
    <select aria-label={props["aria-label"]}>{props.children}</select>
  ),
  MenuItem: (props: any) => (
    <option value={props.value}>{props.children}</option>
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
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <FormBuilder
          value={{
            custom_id: "za:form",
            title: "Staff",
            components: Array.from({ length: fields }, (_, i) =>
              field(`Q${i}`),
            ) as any,
          }}
          onChange={() => undefined}
          {...props}
        />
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

const addField = () =>
  document.querySelector('select[aria-label="Add a field"]');

describe("the form editor's limits", () => {
  it("keeps the ticket limit by default", () => {
    mount({}, 5);
    expect(document.body.textContent).toContain("5 of 5 fields");
    expect(addField()).toBeNull();
    expect(
      document.querySelector('input[aria-label="Title of the form"]'),
    ).not.toBeNull();
  });

  it("takes the limit it is given, and can leave the title out", () => {
    mount({ maxFields: 25, maxBlocks: 50, hideTitle: true }, 5);
    expect(document.body.textContent).toContain("5 of 25 fields");
    expect(addField()).not.toBeNull();
    expect(
      document.querySelector('input[aria-label="Title of the form"]'),
    ).toBeNull();
  });
});
