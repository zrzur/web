/* eslint-disable @typescript-eslint/no-explicit-any -- test doubles */
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { For, Show, createSignal } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const calls: any[] = [];
const [perks, setPerks] = createSignal<any>({
  level: 3,
  limits: { application_votes: true },
});

vi.mock("@revolt/ui/components/features/profiles/AvatarDecoration", () => ({
  AvatarDecoration: (props: any) => <>{props.children}</>,
}));
vi.mock("@revolt/i18n", async () => {
  // the app's date formats, in English
  const { default: dayjs } = await import("dayjs");
  const { default: localizedFormat } =
    await import("dayjs/plugin/localizedFormat");
  dayjs.extend(localizedFormat);
  return { useTime: () => (date: any) => dayjs(date) };
});
vi.mock("@revolt/client", () => ({
  useClient: () => () => ({ user: { id: "ME" } }),
}));
vi.mock("@revolt/markdown", () => ({
  Markdown: (props: any) => <span data-markdown="">{props.content}</span>,
}));
vi.mock("@revolt/i18n/errors", () => ({
  TranslatedError: (props: any) => <span>{String(props.error?.type)}</span>,
}));
vi.mock("@revolt/ui", () => ({
  Avatar: () => <span />,
  Button: (props: any) => (
    <button
      data-testid={props["data-testid"]}
      aria-pressed={props["aria-pressed"]}
      disabled={props.isDisabled}
      onClick={() => props.onPress?.()}
    >
      {props.children}
    </button>
  ),
  TextField: (props: any) => (
    <textarea
      aria-label={props["aria-label"] ?? props.label}
      value={props.value}
      onInput={(e) => props.onInput?.(e)}
    />
  ),
  Dialog: (props: any) => (
    <Show when={props.show}>
      <div role="dialog">
        {props.title}
        {props.children}
        <For each={props.actions}>
          {(action: any, index) => (
            <button
              data-testid={`dialog-action-${index()}`}
              onClick={async () => {
                // as the real dialog: a refusal keeps it open
                try {
                  if (action.onClick) await action.onClick();
                  props.onClose();
                } catch {
                  // shown by the component
                }
              }}
            >
              {action.text}
            </button>
          )}
        </For>
      </div>
    </Show>
  ),
}));
vi.mock("../perks/LevelLock", () => ({
  LevelLock: () => <span data-testid="level-lock" />,
}));
vi.mock("../perks/serverPerks", () => ({
  serverPerks: () => perks(),
  belowTop: (value: any) => (value.level ?? 3) < 3,
  perkLocked: (value: any, key: string) =>
    value.limits[key] === false || value.limits[key] === 0,
}));
vi.mock("./people", () => ({
  personName: (_c: any, _s: string, user: string) => `name-${user}`,
  personAvatar: () => undefined,
}));
vi.mock("./applicationApi", async (original) => {
  const real: any = await original();
  const answer = (application: any) => ({ application, reviewer: true });
  return {
    ...real,
    applicationApi: () => ({
      vote: async (_s: string, id: string, vote: string) => {
        calls.push(["vote", id, vote]);
        return answer({
          ...current(),
          votes: [{ user: "ME", vote, at: "2026-12-07T00:00:00Z" }],
        });
      },
      note: async (_s: string, id: string, text: string) => {
        calls.push(["note", id, text]);
        return answer({
          ...current(),
          notes: [{ user: "ME", text, at: "2026-12-07T00:00:00Z" }],
        });
      },
      accept: async (_s: string, id: string, reason: string) => {
        calls.push(["accept", id, reason]);
        return answer({ ...current(), status: "Accepted", reason });
      },
      refuse: async (_s: string, id: string, reason: string) => {
        calls.push(["refuse", id, reason]);
        throw { type: "ApplicationConflict", reason: "not_pending" };
      },
    }),
  };
});

const { ApplicationDetail } = await import("./ApplicationDetail");

const FSI = String.fromCharCode(0x2068);
const PDI = String.fromCharCode(0x2069);
const DAY = 86_400_000;
/** A ULID made at a moment (its first ten letters carry the time) */
const ulidAt = (ms: number) => {
  const letters = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  let time = "";
  for (let i = 0, n = ms; i < 10; i++, n = Math.floor(n / 32))
    time = letters[n % 32] + time;
  return time + "0000000000000000";
};

const base = {
  _id: "01ARYZ6S41TSV4RRFFQ69G5FAV",
  form: "F",
  server: "S",
  user: "01ARYZ6S41TSV4RRFFQ69G5FAU",
  title: "Staff",
  answers: [{ question: "q1", label: "Why you?", value: "I **care**" }],
  status: "Pending",
  decided_by: null,
  reason: null,
  votes: [],
  notes: [],
  created_at: "2026-12-06T10:00:00Z",
  decided_at: null,
};
const [view, setView] = createSignal<any>({
  application: base,
  reviewer: true,
});
const current = () => view().application;
const changes: any[] = [];
const server: any = {
  id: "S",
  roles: new Map([["R", { name: "Staff", rank: 1 }]]),
};

let dispose: (() => void) | undefined;
const q = (id: string) =>
  document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.innerHTML = '<div id="root"></div>';
  calls.length = 0;
  changes.length = 0;
  setPerks({ level: 3, limits: { application_votes: true } });
  setView({ application: base, reviewer: true });
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <ApplicationDetail
          server={server}
          view={view()}
          form={{ roles_on_accept: ["R"] } as any}
          onChange={(next) => {
            changes.push(next);
            setView(next);
          }}
        />
      </I18nProvider>
    ),
    document.getElementById("root")!,
  );
});
afterEach(() => dispose?.());

describe("an application as a reviewer sees it", () => {
  it("shows the answers as the server wrote them", () => {
    const root = q("application-detail")!;
    expect(root.textContent).toContain("Why you?");
    expect(root.querySelector("[data-markdown]")!.textContent).toBe(
      "I **care**",
    );
  });

  it("votes and shows the count", async () => {
    q("application-vote-yes")!.click();
    await flush();
    expect(calls).toEqual([["vote", base._id, "Yes"]]);
    expect(q("application-vote-yes")!.textContent).toContain("1");
    expect(q("application-vote-yes")!.getAttribute("aria-pressed")).toBe(
      "true",
    );
  });

  it("adds a private note", async () => {
    const field = document.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Write a private note"]',
    )!;
    field.value = "Seems kind";
    field.dispatchEvent(new InputEvent("input", { bubbles: true }));
    q("application-note-add")!.click();
    await flush();
    expect(calls).toEqual([["note", base._id, "Seems kind"]]);
    expect(q("application-detail")!.textContent).toContain("Seems kind");
  });

  it("names each voter apart from the vote, in a whole sentence", () => {
    setView({
      application: {
        ...base,
        votes: [
          { user: "A", vote: "Yes", at: "2026-12-07T00:00:00Z" },
          { user: "B", vote: "No", at: "2026-12-07T00:00:00Z" },
        ],
      },
      reviewer: true,
    });
    expect(q("application-voters")!.textContent).toBe(
      `${FSI}name-A${PDI}: yes · ${FSI}name-B${PDI}: no`,
    );
  });

  it("keeps the decider's name and the date apart", () => {
    setView({
      application: {
        ...base,
        status: "Refused",
        decided_by: "D",
        decided_at: "2026-12-07T09:57:00Z",
      },
      reviewer: true,
    });
    const line = q("application-decision-byline")!.textContent!;
    expect(line).toMatch(
      new RegExp(
        `^By ${FSI}name-D${PDI} · ${FSI}[0-9]{2}/[0-9]{2}/2026 [0-9]{1,2}:[0-9]{2} [AP]M${PDI}$`,
      ),
    );
  });

  it("says less than a day for a new account and a new member", () => {
    setView({
      application: { ...base, user: ulidAt(Date.now() - 3_600_000) },
      member: { joined_at: new Date(Date.now() - 60_000).toISOString() },
      reviewer: true,
    });
    expect(q("application-account-age")!.textContent).toBe("Less than a day");
    expect(q("application-member-for")!.textContent).toBe("Less than a day");
  });

  it("counts days in the plural forms", () => {
    setView({
      application: { ...base, user: ulidAt(Date.now() - 7 * DAY - 1000) },
      member: { joined_at: new Date(Date.now() - DAY - 1000).toISOString() },
      reviewer: true,
    });
    expect(q("application-account-age")!.textContent).toBe("7 days");
    expect(q("application-member-for")!.textContent).toBe("1 day");
  });

  it("locks votes and notes below Level 3", () => {
    setPerks({ level: 0, limits: { application_votes: false } });
    expect(q("level-lock")).not.toBeNull();
    expect(q("application-vote-yes")).toBeNull();
  });

  it("accepts with a reason", async () => {
    q("application-accept")!.click();
    const reason = document.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Reason (optional)"]',
    )!;
    reason.value = "Welcome";
    reason.dispatchEvent(new InputEvent("input", { bubbles: true }));
    q("dialog-action-1")!.click();
    await flush();
    expect(calls).toEqual([["accept", base._id, "Welcome"]]);
    expect(changes.at(-1).application.status).toBe("Accepted");
    expect(q("application-accept")).toBeNull();
  });

  it("keeps the application as it was when a decision fails", async () => {
    q("application-refuse")!.click();
    q("dialog-action-1")!.click();
    await flush();
    expect(calls).toEqual([["refuse", base._id, ""]]);
    expect(changes).toEqual([]);
    expect(q("application-refuse")).not.toBeNull();
  });
});
