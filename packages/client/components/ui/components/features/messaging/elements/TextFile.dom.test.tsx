import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/ui/components/design", () => ({
  Button: (props: { onPress: () => void; children: unknown }) => (
    <button data-button onClick={() => props.onPress()}>
      {props.children as never}
    </button>
  ),
  CircularProgress: () => <span data-progress />,
}));
vi.mock("@revolt/ui/components/layout", () => ({
  Row: (props: { children: unknown }) => <div>{props.children as never}</div>,
}));
vi.mock("@revolt/ui/components/utils", () => ({
  humanFileSize: (size: number) => `${size} B`,
}));
vi.mock("@revolt/ui/components/utils/Symbol", () => ({
  Symbol: (props: { children: unknown }) => (
    <span data-symbol>{props.children as never}</span>
  ),
}));

import { setSaveData } from "@revolt/common/lib/saveData";

import { TextFile } from "./TextFile";

let dispose: (() => void) | undefined;

function mount(file: {
  originalUrl: string;
  filename?: string;
  size?: number;
}) {
  dispose = render(
    () => (
      <I18nProvider i18n={i18n}>
        <TextFile file={file as never} />
      </I18nProvider>
    ),
    document.body.firstElementChild as HTMLElement,
  );
}

function serve(text: string, ok = true, type = "text/plain") {
  const bytes = new TextEncoder().encode(text);
  const fetchMock = vi.fn(async (_url: string) => ({
    ok,
    status: ok ? 200 : 404,
    headers: new Headers({ "content-type": type }),
    arrayBuffer: async () => bytes.buffer,
  }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const code = () => document.querySelector("[data-text-preview] code");
const toggle = () =>
  document.querySelector<HTMLButtonElement>("[data-text-preview-toggle]");

const LINES = Array.from({ length: 12 }, (_, i) => `السطر ${i + 1}`);

beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.replaceChildren(document.createElement("div"));
  setSaveData(false);
});
afterEach(() => {
  dispose?.();
  vi.unstubAllGlobals();
  setSaveData(false);
});

describe("a text attachment in a message", () => {
  it("shows the first lines, then all of them on Expand", async () => {
    const text = LINES.join("\n");
    serve(text);
    mount({ originalUrl: "https://files.test/message.txt", size: 200 });
    await settle();

    expect(code()!.textContent).toBe(LINES.slice(0, 6).join("\n"));
    expect(code()!.getAttribute("dir")).toBe("auto");
    expect(document.body.textContent).toContain("12 lines");
    expect(toggle()!.getAttribute("aria-expanded")).toBe("false");

    toggle()!.click();
    expect(code()!.textContent).toBe(text);
    expect(toggle()!.getAttribute("aria-expanded")).toBe("true");
    expect(toggle()!.textContent).toContain("Collapse");

    toggle()!.click();
    expect(code()!.textContent).toBe(LINES.slice(0, 6).join("\n"));
  });

  it("has nothing to unfold for a short text", async () => {
    serve("one line 😀");
    mount({ originalUrl: "https://files.test/a.txt", size: 14 });
    await settle();

    expect(code()!.textContent).toBe("one line 😀");
    expect(toggle()).toBeNull();
    expect(document.body.textContent).toContain("1 line");
  });

  it("waits for a tap while saving data", async () => {
    const fetchMock = serve("hello");
    setSaveData(true);
    mount({ originalUrl: "https://files.test/a.txt", size: 5 });
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();

    document.querySelector<HTMLButtonElement>("[data-button]")!.click();
    await settle();
    expect(code()!.textContent).toBe("hello");
  });

  it("waits for a tap when the file is big", async () => {
    const fetchMock = serve("big");
    mount({ originalUrl: "https://files.test/a.txt", size: 5_000_000 });
    await settle();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain("Load file (5000000 B)");
  });

  it("reads the file by its name", async () => {
    const fetchMock = serve("hi");
    mount({
      originalUrl: "https://files.test/attachments/x/original",
      filename: "message.txt",
      size: 2,
    });
    await settle();
    expect(fetchMock).toHaveBeenCalledWith(
      "https://files.test/attachments/x/message.txt",
    );
  });

  it("does not show a web page answered instead of the file", async () => {
    serve("<!doctype html><html></html>", true, "text/html");
    mount({ originalUrl: "https://files.test/a.txt", size: 30 });
    await settle();
    expect(code()).toBeNull();
    expect(document.body.textContent).toContain("Could not load the file");
  });

  it("offers to try again when the file can't be read", async () => {
    serve("", false);
    mount({ originalUrl: "https://files.test/gone.txt", size: 5 });
    await settle();
    expect(code()).toBeNull();
    expect(document.body.textContent).toContain("Could not load the file");

    serve("back");
    document.querySelector<HTMLButtonElement>("[data-button]")!.click();
    await settle();
    expect(code()!.textContent).toBe("back");
  });
});
