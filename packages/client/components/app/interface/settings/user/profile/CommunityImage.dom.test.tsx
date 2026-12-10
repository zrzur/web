import { createSignal } from "solid-js";
import { render } from "solid-js/web";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@revolt/client", () => ({ useClient: () => () => ({}) }));
vi.mock("@revolt/instance", () => ({
  useInstance: () => ({ mediaUrl: "https://cdn" }),
}));
vi.mock("@revolt/modal", () => ({ useModals: () => ({}) }));
vi.mock("@revolt/ui", () => ({ Avatar: () => null }));
vi.mock(
  "@revolt/ui/components/features/profiles/effects/ProfileEffect",
  () => ({
    ProfileEffect: () => null,
  }),
);
vi.mock("@revolt/ui/icons/PremiumArt", () => ({
  FeatherField: () => null,
  WaveEdge: () => null,
}));

import { setSaveData } from "@revolt/common/lib/saveData";

import { CommunityImage } from "./CommunityParts";
import type { CommunityItem } from "./communityApi";

/** Images "load" when the test says so */
const pending: { src: string; onload: (() => void) | null }[] = [];
class FakeImage {
  onload: (() => void) | null = null;
  decoding = "";
  set src(value: string) {
    pending.push({ src: value, onload: this.onload });
  }
}

const item = (kind: string, status = "Published") =>
  ({
    _id: "item",
    kind,
    status,
    file: { _id: "file1" },
  }) as unknown as CommunityItem;

let host: HTMLDivElement;
let dispose: () => void;

beforeEach(() => {
  pending.length = 0;
  vi.stubGlobal("Image", FakeImage);
  host = document.createElement("div");
  document.body.append(host);
});

afterEach(() => {
  dispose?.();
  host.remove();
  setSaveData(false);
  vi.unstubAllGlobals();
});

const shown = () => host.querySelector("img")?.getAttribute("src");

describe("CommunityImage", () => {
  it("shows a published decoration's still frame, never its animated file", () => {
    dispose = render(
      () => (
        <CommunityImage item={item("Decoration")}>
          {(url) => <img src={url} />}
        </CommunityImage>
      ),
      host,
    );
    expect(shown()).toBe("https://cdn/decorations/file1");
    expect(pending).toEqual([]);
  });

  it("plays when asked, once the animated file has loaded", async () => {
    const [moving, setMoving] = createSignal(false);
    dispose = render(
      () => (
        <CommunityImage item={item("Nameplate")} moving={moving()}>
          {(url) => <img src={url} />}
        </CommunityImage>
      ),
      host,
    );
    setMoving(true);
    // still shown while the moving file loads: no blink
    expect(shown()).toBe("https://cdn/decorations/file1");
    expect(pending.map((p) => p.src)).toEqual([
      "https://cdn/decorations/file1/original",
    ]);
    pending[0].onload?.();
    expect(shown()).toBe("https://cdn/decorations/file1/original");
    // back to the still when no longer pointed at
    setMoving(false);
    expect(shown()).toBe("https://cdn/decorations/file1");
  });

  it("keeps the still with Save data even when asked to play", () => {
    setSaveData(true);
    dispose = render(
      () => (
        <CommunityImage item={item("Decoration")} moving>
          {(url) => <img src={url} />}
        </CommunityImage>
      ),
      host,
    );
    expect(shown()).toBe("https://cdn/decorations/file1");
    expect(pending).toEqual([]);
  });
});
