import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { createSignal } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/ui", async () => {
  const settings = await import("@revolt/ui/components/design/Settings");
  return {
    SettingsSection: settings.SettingsSection,
    SettingsRow: settings.SettingsRow,
    Button: (props: {
      children?: unknown;
      onPress?: () => void;
      isDisabled?: boolean;
    }) => (
      <button
        type="button"
        disabled={props.isDisabled}
        onClick={() => props.onPress?.()}
      >
        {props.children as never}
      </button>
    ),
    Checkbox: (props: {
      children?: unknown;
      checked?: boolean;
      disabled?: boolean;
      onChange?: (event: { currentTarget: { checked: boolean } }) => void;
    }) => (
      <label>
        <input
          type="checkbox"
          checked={props.checked}
          disabled={props.disabled}
          onChange={(event) =>
            props.onChange?.({
              currentTarget: { checked: event.currentTarget.checked },
            })
          }
        />
        {props.children as never}
      </label>
    ),
    TextField: (props: {
      value?: string;
      disabled?: boolean;
      onInput?: (event: { currentTarget: { value: string } }) => void;
    }) => (
      <input
        data-handle
        value={props.value ?? ""}
        disabled={props.disabled}
        onInput={(event) =>
          props.onInput?.({ currentTarget: { value: event.currentTarget.value } })
        }
      />
    ),
    Toggle: (props: {
      checked: boolean;
      onChange?: (checked: boolean) => void;
    }) => (
      <button
        type="button"
        role="switch"
        aria-checked={props.checked}
        onClick={() => props.onChange?.(!props.checked)}
      />
    ),
  };
});
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <span /> }));
vi.mock("@revolt/i18n/errors", () => ({
  TranslatedError: (props: { error: unknown }) => (
    <span data-error>{String((props.error as Error)?.message)}</span>
  ),
  useLinkedServiceError: () => (error: unknown) => error,
}));
vi.mock("@revolt/client", () => ({
  useClient: () => () => ({ user: { id: "me" } }),
}));
const invalidate = vi.fn();
vi.mock("@tanstack/solid-query", () => ({
  useQueryClient: () => ({ invalidateQueries: invalidate }),
}));

const bluesky = vi.hoisted(() => ({ start: vi.fn(), finish: vi.fn() }));
const api = vi.hoisted(() => ({
  start: vi.fn(),
  edit: vi.fn(),
  refresh: vi.fn(),
  disconnect: vi.fn(),
}));
vi.mock("./serviceConnectionsApi", async (original) => ({
  ...(await original<typeof import("./serviceConnectionsApi")>()),
  serviceConnectionsApi: api,
  blueskyApi: bluesky,
}));

import { BlueskyCard } from "./BlueskyCard";
import { ServiceCards } from "./ServiceCards";
import type { ServiceAccount, ServiceConnection } from "./serviceConnectionsApi";

let dispose: (() => void) | undefined;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const text = () => document.body.textContent ?? "";
const button = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (el) => el.textContent?.trim() === name,
  ) as HTMLButtonElement | undefined;

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  Object.values(api).forEach((fn) => fn.mockReset());
  Object.values(bluesky).forEach((fn) => fn.mockReset());
});
afterEach(() => dispose?.());

describe("P7-15 services", () => {
  it("names the transfer only for companies outside the EU and the Framework", async () => {
    dispose = render(
      () => (
        <I18nProvider i18n={i18n}>
          <ServiceCards
            connections={{
              spotify: { available: true },
              xbox: { available: true },
              playstation: { available: true },
            }}
            onChange={() => {}}
          />
        </I18nProvider>
      ),
      document.body.firstElementChild as HTMLElement,
    );
    await flush();
    button("Connect Spotify")!.click();
    await flush();
    expect(text()).toContain("nothing about what you listen to");
    expect(text()).not.toContain("is a US company");
    expect(text()).not.toContain("in the United States");
    button("Not now")!.click();
    button("Connect PlayStation")!.click();
    await flush();
    expect(text()).toContain("PlayStation is a US company");
  });

  it("links Bluesky with a code, after consent", async () => {
    const [connection, setConnection] = createSignal<ServiceConnection>({
      available: true,
    });
    dispose = render(
      () => (
        <I18nProvider i18n={i18n}>
          <BlueskyCard
            connection={connection()}
            onChange={(account) => setConnection({ available: true, account })}
          />
        </I18nProvider>
      ),
      document.body.firstElementChild as HTMLElement,
    );
    await flush();
    button("Connect Bluesky")!.click();
    await flush();
    const handle = document.querySelector<HTMLInputElement>("input[data-handle]")!;
    expect(handle.disabled).toBe(true);
    document.querySelector<HTMLInputElement>("input[type=checkbox]")!.click();
    await flush();
    handle.value = "maher.example";
    handle.dispatchEvent(new InputEvent("input", { bubbles: true }));
    bluesky.start.mockResolvedValue({
      handle: "maher.example",
      code: "zrzur-verify=me",
      dns_name: "_zrzur.maher.example",
      file_url: "https://maher.example/.well-known/zrzur-verify",
      profile: true,
    });
    button("Get code")!.click();
    await flush();
    expect(bluesky.start).toHaveBeenCalledWith(expect.anything(), "maher.example");
    expect(text()).toContain("zrzur-verify=me");
    expect(text()).toContain("_zrzur.maher.example");

    bluesky.finish.mockRejectedValueOnce(new Error("LinkedSignInFailed"));
    button("Check")!.click();
    await flush();
    expect(text()).toContain("We could not find the code");

    const linked: ServiceAccount = {
      service: "bluesky",
      display_name: "Maher",
      profile_url: "https://bsky.app/profile/maher.example",
      shown: false,
      linked_at: 1,
      refreshed_at: 1,
      refresh_after: 0,
    };
    bluesky.finish.mockResolvedValue(linked);
    button("Check")!.click();
    await flush();
    expect(text()).toContain("Maher");
    expect(text()).toContain("Bluesky handle");
    expect(button("Disconnect")).toBeTruthy();
  });
});
