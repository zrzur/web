import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/ui/icons/Icon", () => ({
  Icon: (props: { name: string }) => <span data-icon={props.name} />,
}));

// the bot page's menus are not used here
vi.mock("@revolt/ui/components/design/FloatingSelect", () => ({
  FloatingSelect: () => <span />,
}));
vi.mock("@revolt/ui/components/design/Menu", () => ({ MenuItem: () => <span /> }));

import { DiscoverSection } from "./discoverView";

let dispose: (() => void) | undefined;

beforeAll(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = "";
});

const LISTED = [
  { kind: "Server", id: "S1", name: "Gamers", description: "Play together", owner: "U1", count: 1200, has_request: true, featured: true },
  { kind: "Bot", id: "B1", name: "helper", owner: "U2", count: 30, has_request: false, featured: false },
  { kind: "Server", id: "S2", name: "Old one", owner: "U3", count: 5, has_request: false, featured: false },
];

function open(permissions: string[]) {
  const calls: [string, string, unknown][] = [];
  const call = vi.fn(async (method: string, path: string, body?: unknown) => {
    calls.push([method, path, body]);
    if (path.startsWith("/staff/discover/listed")) return LISTED;
    if (path === "/staff/discover/requests") return [];
    return undefined;
  });
  const go = vi.fn();
  const root = document.createElement("div");
  document.body.append(root);
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <DiscoverSection
          api={{ call } as never}
          onEnded={() => undefined}
          permissions={permissions}
          go={go}
        />
      </I18nProvider>
    ),
    root,
  );
  return { calls, go };
}

const all = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
const one = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);

describe("Discover: what is listed now", () => {
  it("lists every server and bot on Discover, and each row opens it", async () => {
    const { calls, go } = open(["platform.servers.read"]);
    one("admin-tab-listed")!.click();
    await vi.waitFor(() => expect(all("admin-discover-listed-entry")).toHaveLength(3));
    expect(calls.some(([m, p]) => m === "get" && p === "/staff/discover/listed")).toBe(true);
    expect(document.body.textContent).toContain("2 servers and 1 bots on Discover");
    expect(document.body.textContent).toContain("Featured");
    // no Remove buttons without the Discover review permission
    expect(all("admin-discover-remove")).toHaveLength(0);
    all("admin-discover-listed-entry")[0].click();
    expect(go).toHaveBeenCalledWith("servers/S1");
    all("admin-discover-listed-entry")[1].click();
    expect(go).toHaveBeenCalledWith("bots/B1");
  });

  it("a reviewer can remove a listing, unless no request is on file for a server", async () => {
    open(["platform.servers.read", "platform.reviews.discover"]);
    one("admin-tab-listed")!.click();
    await vi.waitFor(() => expect(all("admin-discover-listed-entry")).toHaveLength(3));
    // the server with a request and the bot can be removed; the old server can't
    expect(all("admin-discover-remove")).toHaveLength(2);
    expect(document.body.textContent).toContain("No request on file");
  });

  it("searching asks the server again with the name", async () => {
    const { calls } = open(["platform.servers.read"]);
    one("admin-tab-listed")!.click();
    await vi.waitFor(() => expect(all("admin-discover-listed-entry")).toHaveLength(3));
    const input = one("admin-search") as HTMLInputElement;
    input.value = "gam";
    input.dispatchEvent(new InputEvent("input", { bubbles: true }));
    input.form!.requestSubmit();
    await vi.waitFor(() =>
      expect(calls.some(([, p]) => p === "/staff/discover/listed?q=gam")).toBe(true),
    );
  });
});
