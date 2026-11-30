import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { type JSX, splitProps } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { VerificationState } from "./verificationModel";

// The Verification tab from start to end: each state says where the bot
// stands and what comes next, and every action sends what the server takes.

const api = {
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  delete: vi.fn(),
};
const openModal = vi.fn();

vi.mock("@revolt/client", () => ({ useClient: () => () => ({ api }) }));
vi.mock("@revolt/modal", () => ({ useModals: () => ({ openModal }) }));
vi.mock("@revolt/i18n", () => ({
  useError: () => (error: unknown) => String(error),
}));
vi.mock("@zrzur/sdk/solid", () => ({ withoutNull: (value: unknown) => value }));
vi.mock("../profile/CommunityParts", () => ({
  useDate: () => (at?: number) => (at ? `day-${at}` : ""),
}));
vi.mock("@revolt/ui/icons/Icon", () => ({ Icon: () => <span /> }));
vi.mock("@revolt/ui", () => {
  const Button = (props: Record<string, unknown>) => {
    const [local, rest] = splitProps(props, [
      "children",
      "onPress",
      "size",
      "variant",
      "isDisabled",
    ]);
    return (
      <button
        type={(rest.type as "submit") ?? "button"}
        disabled={local.isDisabled as boolean}
        onClick={() => (local.onPress as (() => void) | undefined)?.()}
      >
        {local.children as never}
      </button>
    );
  };
  const Box = (props: { children?: JSX.Element }) => <div>{props.children}</div>;
  return {
    Button,
    Column: Box,
    SettingsFormPanel: Box,
    SettingsStatus: (props: { children?: JSX.Element }) => (
      <em data-badge>{props.children}</em>
    ),
    SettingsSection: (props: {
      title?: JSX.Element;
      aside?: JSX.Element;
      children?: JSX.Element;
    }) => (
      <section>
        <h2>{props.title}</h2>
        {props.aside}
        {props.children}
      </section>
    ),
    SettingsRow: (props: {
      title?: JSX.Element;
      description?: JSX.Element;
      control?: () => JSX.Element;
      "data-testid"?: string;
    }) => (
      <div data-testid={props["data-testid"]}>
        <strong>{props.title}</strong>
        <span>{props.description}</span>
        {props.control?.()}
      </div>
    ),
    Checkbox: (props: {
      checked?: boolean;
      children?: JSX.Element;
      onChange?: (e: { currentTarget: { checked: boolean } }) => void;
    }) => (
      <label>
        <input
          type="checkbox"
          data-testid="agree"
          checked={props.checked}
          onChange={(e) =>
            props.onChange?.({
              currentTarget: { checked: e.currentTarget.checked },
            })
          }
        />
        {props.children}
      </label>
    ),
    TextField: (props: Record<string, unknown>) => {
      const [local, rest] = splitProps(props, [
        "label",
        "error",
        "helper",
        "rows",
        "counter",
        "maxlength",
      ]);
      return (
        <span>
          <textarea
            {...(rest as object)}
            aria-label={local.label as string}
          />
          {local.error ? (
            <span data-error>{local.error as string}</span>
          ) : null}
        </span>
      );
    },
  };
});

const { BotVerification } = await import("./BotVerification");

const LINKS = {
  privacy_policy_url: "https://example.org/privacy",
  terms_of_service_url: "https://example.org/terms",
  website_url: "",
  support_url: "",
};
const CHECKS = [
  { code: "owner", met: true },
  { code: "bot_active", met: true },
  { code: "email", met: true },
  { code: "adult", met: true },
  { code: "bot_age", value: 3, needed: 30 },
];
const STATEMENT = "Moderation helper used in 40 Arabic communities.";
const request = (status: string, extra = {}) => ({
  _id: "r1",
  bot_id: "b1",
  statement: STATEMENT,
  status,
  created_at: 100,
  intents: 1024,
  ...extra,
});

let dispose: (() => void) | undefined;
let root: HTMLElement;
const onOpenTab = vi.fn();

async function mount(
  state: VerificationState,
  options: { description?: string; links?: typeof LINKS; approved?: number } = {},
) {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  api.get.mockResolvedValue(state);
  root = document.createElement("div");
  document.body.append(root);
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <BotVerification
          bot={{ id: "b1" } as never}
          record={{
            privileged_intents: 1024,
            approved_intents: options.approved ?? 0,
            links: options.links ?? LINKS,
          }}
          description={options.description ?? "A helper bot"}
          onOpenTab={onOpenTab}
        />
      </I18nProvider>
    ),
    root,
  );
  await settle();
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const text = () => root.textContent ?? "";
const button = (label: string) =>
  [...root.querySelectorAll("button")].find((b) =>
    b.textContent?.includes(label),
  ) as HTMLButtonElement;
const stage = () =>
  root.querySelector("[data-testid='verification-status']")?.getAttribute(
    "data-stage",
  );
function type(value: string) {
  const field = root.querySelector("textarea")!;
  field.value = value;
  field.dispatchEvent(new InputEvent("input", { bubbles: true }));
}
async function submit() {
  root.querySelector("form")!.dispatchEvent(
    new Event("submit", { bubbles: true, cancelable: true }),
  );
  await settle();
}

afterEach(() => {
  dispose?.();
  root?.remove();
  vi.clearAllMocks();
});

describe("a bot that never asked", () => {
  it("lists what is missing and sends nothing until it is there", async () => {
    await mount(
      { verified: false, checks: CHECKS },
      { description: "", links: { ...LINKS, terms_of_service_url: "" } },
    );
    expect(stage()).toBe("draft");
    expect(text()).toContain("Not verified yet");
    const description = root.querySelector("[data-testid='need-description']")!;
    expect(description.textContent).toContain("(missing)");
    expect(
      root.querySelector("[data-testid='need-privacy']")!.textContent,
    ).toContain("(done)");
    // the fix opens the General tab
    (description.querySelector("button") as HTMLButtonElement).click();
    expect(onOpenTab).toHaveBeenCalledWith("overview");
    // the team's own lines never stop it
    expect(text()).toContain("The team also looks at");
    expect(button("Send request").disabled).toBe(true);
  });

  it("needs the box ticked, then sends the statement and the intents", async () => {
    await mount({ verified: false, checks: CHECKS });
    type(STATEMENT);
    await submit();
    expect(text()).toContain("Tick the box to confirm.");
    expect(api.post).not.toHaveBeenCalled();

    const agree = root.querySelector("[data-testid='agree']") as HTMLInputElement;
    agree.click();
    api.post.mockResolvedValue({
      verified: false,
      request: request("Pending"),
    });
    await submit();
    expect(api.post).toHaveBeenCalledWith("/bots/b1/verification", {
      statement: STATEMENT,
      intents: 1024,
    });
    expect(stage()).toBe("waiting");
    expect(text()).toContain("Your request was sent.");
  });

  it("refuses a statement that is too short, in words", async () => {
    await mount({ verified: false, checks: CHECKS });
    type("short");
    (root.querySelector("[data-testid='agree']") as HTMLInputElement).click();
    await submit();
    expect(root.querySelector("[data-error]")?.textContent).toContain("20");
    expect(api.post).not.toHaveBeenCalled();
  });
});

describe("a waiting request", () => {
  it("can be changed, and withdrawn", async () => {
    await mount({ verified: false, request: request("Pending") });
    expect(stage()).toBe("waiting");
    expect(text()).toContain("Waiting for review");
    expect(text()).toContain("day-100");
    expect(root.querySelector("form")).toBeNull();

    button("Edit request").click();
    await settle();
    expect(root.querySelector("textarea")!.value).toBe(STATEMENT);
    // no box to tick again for a request already sent
    expect(root.querySelector("[data-testid='agree']")).toBeNull();
    type(`${STATEMENT} It keeps no logs.`);
    api.patch.mockResolvedValue({
      verified: false,
      request: request("Pending", { updated_at: 200 }),
    });
    await submit();
    expect(api.patch).toHaveBeenCalledWith("/bots/b1/verification", {
      statement: `${STATEMENT} It keeps no logs.`,
      intents: 1024,
      resubmit: false,
    });
    expect(text()).toContain("Your request was updated.");

    api.delete.mockResolvedValue({
      verified: false,
      request: request("Withdrawn", { decided_at: 300 }),
    });
    button("Withdraw").click();
    await settle();
    expect(api.delete).toHaveBeenCalledWith("/bots/b1/verification");
    expect(stage()).toBe("withdrawn");
    // a new request needs no wait
    expect(button("Send request")).toBeTruthy();
  });
});

describe("a request sent back for changes", () => {
  it("shows the reviewer's words and goes back in the queue", async () => {
    await mount({
      verified: false,
      checks: CHECKS,
      request: request("ChangesRequested", {
        decision_note: "Say what data you keep",
        decided_at: 150,
      }),
    });
    expect(stage()).toBe("changes");
    expect(root.querySelector("blockquote")?.textContent).toBe(
      "Say what data you keep",
    );
    // the form is open at once
    type(`${STATEMENT} It keeps message ids for 30 days.`);
    api.patch.mockResolvedValue({
      verified: false,
      request: request("Pending", { updated_at: 200 }),
    });
    await submit();
    expect(api.patch).toHaveBeenCalledWith(
      "/bots/b1/verification",
      expect.objectContaining({ resubmit: true }),
    );
    expect(stage()).toBe("waiting");
  });
});

describe("decided requests", () => {
  it("a refusal says when to ask again, and shows no form before", async () => {
    await mount({
      verified: false,
      can_apply_at: Date.now() + 86_400_000,
      request: request("Denied", { decision_note: "Too little detail" }),
    });
    expect(stage()).toBe("refused");
    expect(text()).toContain("Too little detail");
    expect(text()).toContain("You can send a new request on");
    expect(root.querySelector("form")).toBeNull();
  });

  it("a verified bot asks again only for intents it doesn't have", async () => {
    await mount(
      { verified: true, request: request("Approved") },
      { approved: 1024 },
    );
    expect(stage()).toBe("verified");
    expect(button("Ask for the new intents")).toBeUndefined();
    dispose?.();
    root.remove();

    await mount({ verified: true, request: request("Approved") });
    button("Ask for the new intents").click();
    await settle();
    expect(root.querySelector("form")).not.toBeNull();
  });
});
