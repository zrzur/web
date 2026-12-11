import { afterEach, describe, expect, it } from "vitest";

import {
  DEFAULT_MEDIA_FILTER,
  filterForYoung,
  isFlagged,
  mediaSafetyModel,
  sensitiveMediaAction,
  setPictureCheck,
} from "./sensitiveMedia";
import { modelInput } from "./sensitiveMediaInput";

afterEach(() => setPictureCheck(undefined));

describe("sensitive-media filter: what a flagged picture gets", () => {
  const base = { fromSelf: false, fromFriend: false };

  it("follows the choice for each kind of conversation", () => {
    const filter = {
      friends: "Show",
      others: "Hide",
      servers: "Blur",
    } as const;
    expect(
      sensitiveMediaAction({
        ...base,
        filter,
        channelType: "DirectMessage",
        fromFriend: true,
      }),
    ).toBeUndefined();
    expect(
      sensitiveMediaAction({ ...base, filter, channelType: "Group" }),
    ).toBe("block");
    expect(
      sensitiveMediaAction({ ...base, filter, channelType: "TextChannel" }),
    ).toBe("blur");
  });

  it("never covers your own pictures", () => {
    expect(
      sensitiveMediaAction({
        ...base,
        fromSelf: true,
        filter: { friends: "Hide", others: "Hide", servers: "Hide" },
        channelType: "TextChannel",
      }),
    ).toBeUndefined();
  });

  it("lets a server's filter tighten Show to Blur, but never loosen", () => {
    const show = { friends: "Show", others: "Show", servers: "Show" } as const;
    expect(
      sensitiveMediaAction({
        ...base,
        filter: show,
        channelType: "TextChannel",
        serverFilter: true,
      }),
    ).toBe("blur");
    const hide = { ...show, servers: "Hide" } as const;
    expect(
      sensitiveMediaAction({
        ...base,
        filter: hide,
        channelType: "TextChannel",
        serverFilter: true,
      }),
    ).toBe("block");
    // a server's switch says nothing about direct messages
    expect(
      sensitiveMediaAction({
        ...base,
        filter: show,
        channelType: "DirectMessage",
        serverFilter: true,
      }),
    ).toBeUndefined();
  });

  it("under 18 nothing is shown unblurred, as the server keeps it", () => {
    expect(
      filterForYoung({ friends: "Show", others: "Show", servers: "Show" }),
    ).toEqual({
      friends: "Blur",
      others: "Hide",
      servers: "Blur",
    });
    expect(
      filterForYoung({ friends: "Hide", others: "Blur", servers: "Hide" }),
    ).toEqual({
      friends: "Hide",
      others: "Blur",
      servers: "Hide",
    });
  });

  it("has the server's defaults", () => {
    expect(DEFAULT_MEDIA_FILTER).toEqual({
      friends: "Show",
      others: "Blur",
      servers: "Blur",
    });
  });
});

describe("sensitive-media filter: the check", () => {
  it("is off without a model from the server", () => {
    expect(mediaSafetyModel(undefined)).toBeUndefined();
    const client = (features: unknown) =>
      ({ configuration: { features } }) as unknown as Parameters<
        typeof mediaSafetyModel
      >[0];
    expect(
      mediaSafetyModel(client({ media_safety: { enabled: true, url: "" } })),
    ).toBeUndefined();
    expect(
      mediaSafetyModel(
        client({ media_safety: { enabled: false, url: "https://cdn/m.onnx" } }),
      ),
    ).toBeUndefined();
    expect(
      mediaSafetyModel(
        client({ media_safety: { enabled: true, url: "https://cdn/m.onnx" } }),
      ),
    ).toBe("https://cdn/m.onnx");
  });

  it("flags at the threshold, asks once per picture, and counts a failure as not flagged", async () => {
    const asked: string[] = [];
    setPictureCheck(async (url) => {
      asked.push(url);
      if (url === "broken") throw new Error("no");
      return url === "flagged" ? 0.93 : 0.2;
    });
    expect(await isFlagged("flagged", "m")).toBe(true);
    expect(await isFlagged("flagged", "m")).toBe(true);
    expect(await isFlagged("plain", "m")).toBe(false);
    expect(await isFlagged("broken", "m")).toBe(false);
    expect(asked).toEqual(["flagged", "plain", "broken"]);
  });

  it("prepares a picture as open_nsfw expects (BGR, mean taken off)", () => {
    const input = modelInput(new Uint8Array([200, 150, 100, 255]));
    expect(Array.from(input)).toEqual([100 - 104, 150 - 117, 200 - 123]);
  });
});
