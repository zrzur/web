/* eslint-disable @typescript-eslint/no-explicit-any -- test doubles */
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { QueryClient, QueryClientProvider } from "@tanstack/solid-query";
import { createSignal } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { EventLinkCard } from "./EventLinkCard";

const SV = "01ARZ3NDEKTSV4RRFFQ69G5FSV";
const E1 = "01ARZ3NDEKTSV4RRFFQ69G5FE1";

const event: any = {
  _id: E1,
  server: SV,
  creator: "me",
  title: "New Style",
  description: "**A New Year**, A New Beginning.",
  starts_at: new Date(Date.now() + 1000).toISOString(),
  status: "Scheduled",
  place: { type: "External", location: "The old town" },
  interested_count: 6,
};
const [mine, setMine] = createSignal<any>();
const navigate = vi.fn();
const showError = vi.fn();
const setAnswer = vi.fn();
const withdraw = vi.fn();
const fake: any = {
  servers: { get: () => ({ name: "Designers", iconURL: undefined }) },
  channels: { get: () => undefined },
  users: { get: () => undefined },
  serverEvents: {
    get: (id: string) => (id === E1 ? event : undefined),
    fetch: vi.fn(async () => {
      throw new Error("not found");
    }),
    answerOf: () => mine(),
    setAnswer,
    withdraw,
  },
};

vi.mock("@solidjs/router", () => ({ useNavigate: () => navigate }));
vi.mock("@revolt/client", () => ({ useClient: () => () => fake }));
vi.mock("@revolt/i18n", () => ({
  timeLocale: () => ["en", { formats: { LT: "HH:mm" } }],
}));
vi.mock("@revolt/modal", () => ({ useModals: () => ({ showError }) }));
vi.mock("@revolt/ui/icons/Icon", () => ({
  Icon: (props: { name: string }) => <i data-icon={props.name} />,
}));
vi.mock("@revolt/ui/components/design", () => ({
  Avatar: () => <span />,
  Button: (props: any) => (
    <button aria-pressed={props["aria-pressed"]} onClick={props.onPress}>
      {props.children}
    </button>
  ),
}));
vi.mock("./eventCovers", () => ({ EventCover: () => <span data-cover /> }));

let host: HTMLElement;
let dispose: () => void;
function show(id = E1) {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <QueryClientProvider client={new QueryClient()}>
          <EventLinkCard server={SV} id={id} path={`/server/${SV}/events`} />
        </QueryClientProvider>
      </I18nProvider>
    ),
    host,
  );
}

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  host = document.body.appendChild(document.createElement("div"));
  setMine(undefined);
  vi.clearAllMocks();
});
afterEach(() => {
  dispose();
  host.remove();
});

describe("event link card", () => {
  it("says when, how many, what, where", () => {
    show();
    const text = host.textContent ?? "";
    for (const words of [
      "6",
      "New Style",
      "A New Year, A New Beginning.",
      "Designers",
      "The old town",
      "Interested",
    ])
      expect(text).toContain(words);
    // no picture: no empty band
    expect(host.querySelector("[data-cover]")).toBeNull();
  });

  it("answers in place, without opening the event", async () => {
    show();
    const button = host.querySelector("button")!;
    let done = () => {};
    setAnswer.mockReturnValue(new Promise<void>((r) => (done = r)));
    button.click();
    expect(setAnswer).toHaveBeenCalledWith(SV, E1, "Maybe");
    // shown at once, before the server has answered
    expect(host.querySelector("button")!.getAttribute("aria-pressed")).toBe(
      "true",
    );
    setMine({ answer: "Maybe" });
    done();
    await vi.waitFor(() => {
      host.querySelector("button")!.click();
      expect(withdraw).toHaveBeenCalledWith(SV, E1);
    });
    expect(navigate).not.toHaveBeenCalled();
  });

  it("goes back and says why when the server refuses", async () => {
    setAnswer.mockRejectedValue(new Error("no"));
    show();
    host.querySelector("button")!.click();
    await vi.waitFor(() => expect(showError).toHaveBeenCalled());
    expect(host.querySelector("button")!.getAttribute("aria-pressed")).toBe(
      "false",
    );
  });

  it("opens the event from anywhere else on the card", () => {
    show();
    host.querySelector<HTMLElement>("[data-event-link-card]")!.click();
    expect(navigate).toHaveBeenCalledWith(`/server/${SV}/events/${E1}`);
  });

  it("says nothing about an event you can't see", async () => {
    show("01ARZ3NDEKTSV4RRFFQ69G5FXX");
    await vi.waitFor(() =>
      expect(
        host.querySelector("[data-event-link-card][data-state=missing]"),
      ).not.toBeNull(),
    );
    expect(host.textContent).not.toContain("New Style");
  });
});
