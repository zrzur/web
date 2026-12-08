/* eslint-disable @typescript-eslint/no-explicit-any -- test doubles */
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const asked: { url: string; headers: any }[] = [];

vi.mock("@zrzur/sdk/solid", () => ({
  File: class {
    constructor(
      _client: unknown,
      public data: any,
    ) {}
    createFileURL() {
      return `https://files.test/${this.data.tag}/${this.data._id}`;
    }
  },
}));
vi.mock("@revolt/client", () => ({
  useClient: () => () => ({
    authenticationHeader: ["X-Session-Token", "SESSION"],
  }),
}));
vi.mock("@revolt/ui/icons/Icon", () => ({
  Icon: (props: any) => <span data-icon={props.name} />,
}));

const { AnswerFiles } = await import("./AnswerFiles");

const file = (
  id: string,
  filename: string,
  content_type: string,
  size = 2048,
) =>
  ({
    _id: id,
    tag: "attachments",
    filename,
    content_type,
    size,
    metadata: content_type.startsWith("image/")
      ? { type: "Image", width: 10, height: 10 }
      : { type: "File" },
  }) as any;

let dispose: (() => void) | undefined;
beforeEach(() => {
  i18n.loadAndActivate({ locale: "en", messages: {} });
  document.body.innerHTML = '<div id="root"></div>';
  asked.length = 0;
  globalThis.fetch = vi.fn(async (url: any, init: any) => {
    asked.push({ url: String(url), headers: init?.headers });
    return new Response(new Blob(["x"]), { status: 200 });
  }) as any;
  let n = 0;
  URL.createObjectURL = () => `blob:test/${++n}`;
  URL.revokeObjectURL = () => undefined;
});
afterEach(() => dispose?.());

const settle = async () => {
  for (let i = 0; i < 8; i++) await new Promise((done) => setTimeout(done, 0));
};

describe("the files sent as an answer", () => {
  it("loads pictures with the session and opens them larger in place", async () => {
    dispose = render(
      () => (
        <I18nProvider i18n={i18n}>
          <AnswerFiles
            files={[
              file("P1", "rank.png", "image/png"),
              file("D1", "cv.pdf", "application/pdf", 3 * 1024 * 1024),
              file("S1", "logo.svg", "image/svg+xml"),
            ]}
          />
        </I18nProvider>
      ),
      document.getElementById("root")!,
    );
    await settle();
    expect(asked).toEqual([
      {
        url: "https://files.test/attachments/P1",
        headers: { "X-Session-Token": "SESSION" },
      },
    ]);
    const img = document.querySelector<HTMLImageElement>("img")!;
    expect(img.getAttribute("src")).toMatch(/^blob:/);
    expect(img.alt).toBe("rank.png");
    img.closest("button")!.click();
    await settle();
    expect(
      document.querySelector("[data-testid=answer-picture-large] img"),
    ).not.toBeNull();
    // an SVG is never a picture tile: it is saved like any other file
    expect(
      document.querySelectorAll("[data-testid=answer-picture]"),
    ).toHaveLength(1);
    expect(document.querySelector("a[href]")).toBeNull();
  });

  it("saves any other file under its name, never opening it", async () => {
    const clicked: { href: string; download: string }[] = [];
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      clicked.push({ href: this.href, download: this.download });
    };
    dispose = render(
      () => (
        <I18nProvider i18n={i18n}>
          <AnswerFiles
            files={[file("D1", "cv.pdf", "application/pdf", 3 * 1024 * 1024)]}
          />
        </I18nProvider>
      ),
      document.getElementById("root")!,
    );
    const line = document.querySelector<HTMLButtonElement>("button")!;
    expect(line.textContent).toContain("cv.pdf");
    expect(line.textContent).toMatch(/3\s?MB/);
    expect(line.querySelector('[data-icon="file-text"]')).not.toBeNull();
    expect(asked).toHaveLength(0);
    line.click();
    await settle();
    expect(asked[0].headers).toEqual({ "X-Session-Token": "SESSION" });
    expect(clicked).toEqual([{ href: "blob:test/1", download: "cv.pdf" }]);
  });
});
