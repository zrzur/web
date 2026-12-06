import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/ui/icons/Icon", () => ({
  Icon: (props: { name: string }) => <span data-icon={props.name} />,
}));

import { EntityLink } from "./serverMore";
import { countBits } from "./serverParts";

let dispose: (() => void) | undefined;

beforeAll(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = "";
});

describe("EntityLink: a name that opens the thing it names", () => {
  it("goes to the page when clicked", () => {
    const go = vi.fn();
    const root = document.createElement("div");
    document.body.append(root);
    dispose = render(
      () => (
        <I18nProvider i18n={i18n}>
          <EntityLink to="users/01ABC" go={go} testid="link">
            Maher
          </EntityLink>
        </I18nProvider>
      ),
      root,
    );
    document.querySelector<HTMLButtonElement>('[data-testid="link"]')!.click();
    expect(go).toHaveBeenCalledWith("users/01ABC");
  });

  it("is plain text when there is nowhere to go", () => {
    const root = document.createElement("div");
    document.body.append(root);
    dispose = render(
      () => <EntityLink to="users/01ABC">Maher</EntityLink>,
      root,
    );
    expect(root.querySelector("button")).toBeNull();
    expect(root.textContent).toBe("Maher");
  });
});

describe("countBits: how many permissions a role allows", () => {
  it("counts the bits, also above 32", () => {
    expect(countBits(undefined)).toBe(0);
    expect(countBits(0)).toBe(0);
    expect(countBits(0b1011)).toBe(3);
    expect(countBits(2 ** 40 + 1)).toBe(2);
  });
});
