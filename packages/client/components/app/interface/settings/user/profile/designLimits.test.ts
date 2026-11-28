import { describe, expect, it } from "vitest";

import {
  type DesignFileLimits,
  COMMUNITY_MAX_BYTES,
  EFFECT_MAX_BYTES,
  checkCommunityFile,
  designLimits,
} from "./communityApi";
import { packProblem } from "./studio/packModel";

const png = (size: number) => ({ type: "image/png", size });
const tier = (over: Partial<DesignFileLimits>): DesignFileLimits => ({
  tier: "creator",
  max_bytes: 8_000_000,
  effect_max_bytes: 8_000_000,
  max_dimension: 1024,
  max_frames: 360,
  max_duration_ms: 20_000,
  effect_max_duration_ms: 8_000,
  ...over,
});

describe("design file limits", () => {
  it("an older server without limits: the base ones (2.5 MB, 2 MB for an effect)", () => {
    expect(checkCommunityFile(png(COMMUNITY_MAX_BYTES + 1))).toBe("size");
    expect(checkCommunityFile(png(EFFECT_MAX_BYTES + 1), "effects")).toBe(
      "size",
    );
    expect(designLimits().effectSeconds).toBe(4);
  });

  it("each tier uses the limits the server sends", () => {
    const creator = tier({});
    const superCreator = tier({
      tier: "super_creator",
      max_bytes: 15_000_000,
      effect_max_bytes: 15_000_000,
      max_dimension: 1536,
    });
    const staff = tier({
      tier: "staff",
      max_bytes: 25_000_000,
      effect_max_bytes: 25_000_000,
      max_dimension: 2048,
      effect_max_duration_ms: 60_000,
    });
    expect(
      checkCommunityFile(png(5_000_000), "decorations", creator),
    ).toBeUndefined();
    expect(checkCommunityFile(png(10_000_000), "decorations", creator)).toBe(
      "size",
    );
    expect(
      checkCommunityFile(png(10_000_000), "effects", superCreator),
    ).toBeUndefined();
    expect(
      checkCommunityFile(png(20_000_000), "nameplates", superCreator),
    ).toBe("size");
    expect(
      checkCommunityFile(png(20_000_000), "effects", staff),
    ).toBeUndefined();
    expect(designLimits(staff).effectSeconds).toBe(60);
    expect(designLimits(superCreator).dimension).toBe(1536);
  });

  it("WebM is not taken by the app at all (it failed too often)", () => {
    expect(
      checkCommunityFile(
        { type: "video/webm", size: 1_000 },
        "decorations",
        tier({}),
      ),
    ).toBe("type");
  });

  it("a pack follows the same limits", () => {
    const item = {
      name: "Big ring",
      type: "image/png",
      entry: { size: 5_000_000 },
      width: 1600,
      height: 1600,
    } as unknown as Parameters<typeof packProblem>[0];
    expect(packProblem(item, "decorations")).toBe("size");
    expect(packProblem(item, "decorations", tier({}))).toBe("dimension");
    expect(
      packProblem(
        item,
        "decorations",
        tier({ tier: "staff", max_bytes: 25_000_000, max_dimension: 2048 }),
      ),
    ).toBeUndefined();
  });
});
