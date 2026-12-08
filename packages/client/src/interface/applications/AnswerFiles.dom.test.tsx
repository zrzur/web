/* eslint-disable @typescript-eslint/no-explicit-any -- test doubles */
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/solid";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const opened: any[] = [];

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
vi.mock("@revolt/client", () => ({ useClient: () => () => ({}) }));
vi.mock("@revolt/modal", () => ({
  useModals: () => ({ openModal: (modal: any) => opened.push(modal) }),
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
  opened.length = 0;
});
afterEach(() => dispose?.());

describe("the files sent as an answer", () => {
  it("shows pictures as tiles that open the viewer and other files as links", () => {
    dispose = render(
      () => (
        <I18nProvider i18n={i18n}>
          <AnswerFiles
            files={[
              file("P1", "rank.png", "image/png"),
              file("D1", "cv.pdf", "application/pdf", 3 * 1024 * 1024),
            ]}
          />
        </I18nProvider>
      ),
      document.getElementById("root")!,
    );
    const img = document.querySelector<HTMLImageElement>("img")!;
    expect(img.getAttribute("src")).toBe("https://files.test/attachments/P1");
    expect(img.alt).toBe("rank.png");
    img.closest("button")!.click();
    expect(opened).toHaveLength(1);
    expect(opened[0].type).toBe("image_viewer");

    const link = document.querySelector<HTMLAnchorElement>("a")!;
    expect(link.href).toBe("https://files.test/attachments/D1");
    expect(link.target).toBe("_blank");
    expect(link.textContent).toContain("cv.pdf");
    expect(link.textContent).toMatch(/3\s?MB/);
    expect(link.querySelector('[data-icon="file-text"]')).not.toBeNull();
    // only the picture is a tile
    expect(document.querySelectorAll("img")).toHaveLength(1);
  });
});
