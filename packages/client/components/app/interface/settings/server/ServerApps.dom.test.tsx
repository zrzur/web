import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { JSX } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Server settings → Apps froze the tab on a server with 5,008 members: it
// put every member in the client's store to find the bots. Now only the
// bots go there.

const store = { members: 0, users: 0 };
const client = {
  api: { config: { baseURL: "https://api.test", headers: {} } },
  serverMembers: {
    getOrCreate: (id: { user: string }) => {
      store.members++;
      return {
        id,
        displayName: `Bot ${id.user}`,
        user: { bot: {}, username: id.user.toLowerCase() },
      };
    },
  },
  users: {
    getOrCreate: (id: string) => {
      store.users++;
      return { id };
    },
  },
};

vi.mock("@revolt/client", () => ({ useClient: () => () => client }));
vi.mock("@revolt/modal", () => ({ useModals: () => ({ openModal: vi.fn() }) }));
vi.mock("../Settings", () => ({
  useSettingsNavigation: () => ({ navigate: vi.fn() }),
}));
vi.mock("./apps/api", () => ({
  serverAppsApi: { installed: vi.fn(async () => []) },
}));
vi.mock("@revolt/ui/components/features/profiles/BotLabel", () => ({
  BotLabel: () => <span />,
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <i /> }));
vi.mock("@revolt/ui", () => {
  const Box = (props: {
    children?: JSX.Element;
    title?: JSX.Element;
    description?: JSX.Element;
  }) => (
    <section>
      {props.title}
      {props.description}
      {props.children}
    </section>
  );
  return {
    Avatar: () => <img />,
    Button: Box,
    SettingsSection: Box,
    SettingsRow: Box,
  };
});

import { ServerBots } from "./ServerApps";

const TOTAL = 5008;
const ids = Array.from(
  { length: TOTAL },
  (_, i) => `U${String(i).padStart(6, "0")}`,
);
const isBot = (index: number) => index % 2000 === 7;

let requests: URL[];
let dispose: (() => void) | undefined;
let root: HTMLDivElement;

beforeEach(() => {
  root = document.createElement("div");
  document.body.append(root);
  i18n.loadAndActivate({ locale: "en", messages: {} });
  store.members = 0;
  store.users = 0;
  requests = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string) => {
      const url = new URL(input);
      requests.push(url);
      const limit = Number(url.searchParams.get("limit"));
      const after = url.searchParams.get("after");
      const start = after ? ids.indexOf(after) + 1 : 0;
      const page = ids.slice(start, start + limit);
      return new Response(
        JSON.stringify({
          members: page.map((user) => ({ _id: { server: "SV", user } })),
          users: page.map((user, i) => ({
            _id: user,
            ...(isBot(start + i) ? { bot: { owner: "O" } } : {}),
          })),
          next: page.length === limit ? page[page.length - 1] : undefined,
        }),
      );
    }),
  );
});
afterEach(() => {
  dispose?.();
  root.remove();
  vi.unstubAllGlobals();
});

describe("server settings, Apps", () => {
  it("lists the bots of a big server without loading every member", async () => {
    dispose = render(
      () => (
        <I18nProvider i18n={i18n}>
          <ServerBots
            server={
              {
                id: "SV",
                havePermission: (name: string) => name === "ManageServer",
              } as never
            }
          />
        </I18nProvider>
      ),
      root,
    );

    await vi.waitFor(() =>
      expect(root.querySelectorAll("[data-bot-row]")).toHaveLength(3),
    );
    expect(
      [...root.querySelectorAll("[data-bot-row]")].map((row) =>
        row.getAttribute("data-bot-row"),
      ),
    ).toEqual(["U000007", "U002007", "U004007"]);

    // the member list was read in pages of a thousand, never in one go
    expect(requests.length).toBe(Math.ceil(TOTAL / 1000));
    for (const url of requests) {
      expect(url.pathname).toBe("/servers/SV/members");
      expect(url.searchParams.get("limit")).toBe("1000");
    }
    // and only the three bots went into the client's store
    expect(store.members).toBe(3);
    expect(store.users).toBe(3);
  });
});
