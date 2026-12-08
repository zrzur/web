import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { JSX } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/ui/icons/Icon", () => ({
  Icon: (props: { name: string }) => <span data-icon={props.name} />,
}));

import { clock, isCode, timeLeft } from "./adminApi";
import { ConfirmChange, SignIn } from "./parts";
import { lookOfPerson, lookOfRank } from "./rankLook";
import { visibleSections } from "./sections";

let dispose: (() => void) | undefined;

beforeAll(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = "";
});

function mount(view: () => JSX.Element) {
  const root = document.createElement("div");
  document.body.append(root);
  dispose = render(
    () => <I18nProvider i18n={i18n}>{view()}</I18nProvider>,
    root,
  );
}

const byTest = <T extends HTMLElement>(id: string) =>
  document.querySelector(`[data-testid="${id}"]`) as T;

function type(input: HTMLInputElement, value: string) {
  input.value = value;
  input.dispatchEvent(new InputEvent("input", { bubbles: true }));
}

describe("ConfirmChange: a fresh code, then one button", () => {
  function open() {
    const onConfirm = vi.fn();
    mount(() => (
      <ConfirmChange
        title="Team rank"
        summary="Give the rank Moderator to someone"
        busy={false}
        onConfirm={onConfirm}
        onCancel={() => undefined}
      />
    ));
    return {
      onConfirm,
      code: byTest<HTMLInputElement>("admin-confirm-code"),
      go: byTest<HTMLButtonElement>("admin-confirm-go"),
    };
  }
  const boxes = () => [
    ...byTest("admin-confirm").querySelectorAll<HTMLInputElement>(
      '[role="group"] input',
    ),
  ];

  it("stays shut with nothing filled in", () => {
    const { go, onConfirm } = open();
    expect(go.disabled).toBe(true);
    go.click();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("asks for no typed word", () => {
    open();
    expect(
      document.querySelector('[data-testid="admin-confirm-word"]'),
    ).toBeNull();
  });

  it("has six boxes and stays shut with a short code", () => {
    const { code, go } = open();
    expect(boxes().length).toBe(6);
    type(code, "12345");
    expect(go.disabled).toBe(true);
  });

  it("keeps only digits and spreads them over the boxes", () => {
    const { code } = open();
    type(code, "12a3-45");
    expect(
      boxes()
        .map((b) => b.value)
        .join(""),
    ).toBe("12345");
  });

  it("opens with a six-digit code and hands over the code", () => {
    const { code, go, onConfirm } = open();
    type(code, "123456");
    expect(go.disabled).toBe(false);
    go.click();
    expect(onConfirm).toHaveBeenCalledWith("123456");
  });

  it("stays shut while the change is on its way", () => {
    const onConfirm = vi.fn();
    mount(() => (
      <ConfirmChange
        title="t"
        summary="s"
        busy
        onConfirm={onConfirm}
        onCancel={() => undefined}
      />
    ));
    type(byTest("admin-confirm-code"), "123456");
    expect(byTest<HTMLButtonElement>("admin-confirm-go").disabled).toBe(true);
  });
});

describe("SignIn", () => {
  it("sends the code only when it is six digits", () => {
    const onSubmit = vi.fn();
    mount(() => <SignIn busy={false} onSubmit={onSubmit} />);
    const form = byTest("admin-sign-in").querySelector("form")!;
    const button = form.querySelector("button")!;
    type(byTest("admin-code"), "12345");
    expect(button.disabled).toBe(true);
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    expect(onSubmit).not.toHaveBeenCalled();
    type(byTest("admin-code"), "654321");
    expect(button.disabled).toBe(false);
    form.dispatchEvent(new Event("submit", { cancelable: true }));
    expect(onSubmit).toHaveBeenCalledWith("654321");
  });

  it("shows the server's refusal", () => {
    mount(() => (
      <SignIn busy={false} error="That code did not work" onSubmit={vi.fn()} />
    ));
    expect(document.querySelector('[role="alert"]')?.textContent).toContain(
      "That code did not work",
    );
  });
});

describe("helpers", () => {
  it("codes are six digits", () => {
    expect(isCode("123456")).toBe(true);
    expect(isCode(" 123456 ")).toBe(true);
    expect(isCode("12345")).toBe(false);
    expect(isCode("1234567")).toBe(false);
    expect(isCode("12345a")).toBe(false);
  });

  it("the clock never goes below zero", () => {
    expect(timeLeft(1000, 5000)).toBe(0);
    expect(clock(10 * 60 * 1000)).toBe("10:00");
    expect(clock(65_000)).toBe("1:05");
    expect(clock(0)).toBe("0:00");
  });

  it("emails show for the owner only; billing and settings follow their permissions", () => {
    const base = ["platform.dashboard.read", "platform.staff.read"];
    const staff = visibleSections(base, false).map((s) => s.id);
    expect(staff).toContain("overview");
    expect(staff).toContain("team");
    expect(staff).not.toContain("billing");
    expect(staff).not.toContain("settings");
    expect(staff).not.toContain("emails");
    const billing = visibleSections(
      [...base, "platform.billing.read"],
      false,
    ).map((s) => s.id);
    expect(billing).toContain("billing");
    expect(billing).not.toContain("emails");
    const settings = visibleSections(
      [...base, "platform.settings.read"],
      false,
    ).map((s) => s.id);
    expect(settings).toContain("settings");
    const owner = visibleSections([], true).map((s) => s.id);
    expect(owner).toEqual(["emails", "billing", "data", "settings"]);
  });

  it("someone with no permission sees nothing", () => {
    expect(visibleSections([], false)).toEqual([]);
  });

  it("ranks wear their department's look; the founder wears gold", () => {
    expect(lookOfRank({ key: "moderator", depts: ["safety"] }).color).toBe(
      "#EF4444",
    );
    expect(lookOfRank({ key: "leadership", depts: ["all"] }).icon).toBe("star");
    expect(
      lookOfPerson({
        owner: false,
        founder: true,
        ranks: [{ key: "moderator", name: "", level: 4, depts: ["safety"] }],
      }).color,
    ).toBe("#E8B931");
    expect(
      lookOfPerson({
        owner: false,
        founder: false,
        ranks: [
          { key: "moderator", name: "", level: 4, depts: ["safety"] },
          { key: "designs_lead", name: "", level: 2, depts: ["designs"] },
        ],
      }).color,
    ).toBe("#EC4899");
  });
});

describe("department sections", () => {
  it("a design reviewer sees designs, not Discover or bots", () => {
    const ids = visibleSections(
      [
        "platform.dashboard.read",
        "platform.users.read",
        "platform.reviews.designs",
      ],
      false,
    ).map((s) => s.id);
    expect(ids).toContain("designs");
    expect(ids).not.toContain("discover");
    expect(ids).not.toContain("bots");
    expect(ids).not.toContain("reports");
  });

  it("a Discover reviewer sees Discover only among the reviews", () => {
    const ids = visibleSections(
      [
        "platform.dashboard.read",
        "platform.servers.read",
        "platform.reviews.discover",
      ],
      false,
    ).map((s) => s.id);
    expect(ids).toContain("discover");
    expect(ids).not.toContain("designs");
    expect(ids).not.toContain("bots");
  });
});

describe("the shared section pieces", () => {
  it("a wrong code does not end the staff session", async () => {
    const { sessionEnded } = await import("./adminApi");
    expect(
      sessionEnded({ status: 401, body: { type: "InvalidCredentials" } }),
    ).toBe(false);
    expect(
      sessionEnded({ status: 401, body: { type: "InvalidSession" } }),
    ).toBe(true);
    expect(sessionEnded({ status: 401 })).toBe(true);
    expect(sessionEnded({ status: 403, body: { type: "NotElevated" } })).toBe(
      false,
    );
  });

  it("a list shows the new data after it is loaded again", async () => {
    const { Loaded } = await import("./kit");
    const { createResource } = await import("solid-js");
    let n = 0;
    let again: () => void = () => undefined;
    mount(() => {
      const [data, { refetch }] = createResource(async () => ++n);
      again = () => void refetch();
      return (
        <Loaded data={data}>{(v) => <p data-testid="value">{v}</p>}</Loaded>
      );
    });
    const read = () => byTest("value")?.textContent;
    await vi.waitFor(() => expect(read()).toBe("1"));
    again();
    await vi.waitFor(() => expect(read()).toBe("2"));
  });

  it("a change whose answer was lost is not offered again as if it failed", async () => {
    const { useChange } = await import("./kit");
    let run: ReturnType<typeof useChange>["run"] = async () => false;
    let error: () => string | undefined = () => undefined;
    const api = { stepUp: async () => ({ step_up_until: 0 }) };
    mount(() => {
      const change = useChange({ api: api as never, onEnded: () => undefined });
      run = change.run;
      error = change.error;
      return <p />;
    });
    const lost = await run("123456", async () => {
      throw new TypeError("Failed to fetch");
    });
    expect(lost).toBe(false);
    expect(error()).toContain("may have been made");
    const refused = await run("123456", async () => {
      throw { status: 403, body: { type: "MissingPlatformPermission" } };
    });
    expect(refused).toBe(false);
    expect(error()).toBe("Your rank may not make this change.");
  });

  it("closing the tab signs the staff session out, with a request that outlives the page", async () => {
    const { adminApi } = await import("./adminApi");
    const sent: [string, RequestInit][] = [];
    const real = globalThis.fetch;
    globalThis.fetch = (async (url: string, init: RequestInit) => {
      sent.push([url, init]);
      return new Response(null, { status: 204 });
    }) as typeof fetch;
    try {
      const client = {
        api: {
          config: {
            baseURL: "https://api.test",
            headers: { "x-session-token": "app" },
          },
        },
      };
      adminApi(client as never, "staff-token").closeOnLeave();
    } finally {
      globalThis.fetch = real;
    }
    expect(sent).toHaveLength(1);
    const [url, init] = sent[0];
    expect(url).toBe("https://api.test/staff/session");
    expect(init.method).toBe("DELETE");
    expect(init.keepalive).toBe(true);
    const headers = init.headers as Record<string, string>;
    expect(headers["x-session-token"]).toBe("app");
    expect(Object.values(headers)).toContain("staff-token");
  });

  it("another item picked: the old one's buttons go while the new one loads", async () => {
    const { Loaded, useLoad } = await import("./kit");
    const { createSignal } = await import("solid-js");
    const [picked, pick] = createSignal("a");
    let release: (v: string) => void = () => undefined;
    mount(() => {
      const [data] = useLoad(
        { api: {} as never, onEnded: () => undefined },
        picked,
        (id) =>
          id === "a"
            ? Promise.resolve("item a")
            : new Promise<string>((done) => (release = done)),
      );
      return (
        <Loaded data={data}>
          {(v) => <button data-testid="act">{v}</button>}
        </Loaded>
      );
    });
    await vi.waitFor(() => expect(byTest("act")?.textContent).toBe("item a"));
    pick("b");
    await vi.waitFor(() => expect(byTest("act")).toBeNull());
    release("item b");
    await vi.waitFor(() => expect(byTest("act")?.textContent).toBe("item b"));
  });

  it("a failed load says so instead of breaking the section", async () => {
    const { Loaded } = await import("./kit");
    const { createResource } = await import("solid-js");
    mount(() => {
      const [data] = createResource(async () => {
        throw { status: 403, body: { type: "MissingPlatformPermission" } };
      });
      return <Loaded data={data}>{() => <p>never</p>}</Loaded>;
    });
    await vi.waitFor(() =>
      expect(document.body.textContent).toContain(
        "Your rank may not see this.",
      ),
    );
  });
});
