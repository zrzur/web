import { describe, expect, it } from "vitest";

import {
  COMMUNITY_MAX_BYTES,
  EFFECT_MAX_BYTES,
  STAFF_DESIGN_MAX_BYTES,
  STAFF_DESIGN_MAX_DIMENSION,
  STAFF_DESIGN_WEBM_MAX_BYTES,
  checkCommunityFile,
  designLimits,
} from "./communityApi";
import { packProblem } from "./studio/packModel";

const png = (size: number) => ({ type: "image/png", size });
const webm = (size: number) => ({ type: "video/webm", size });

describe("design file limits", () => {
  it("a creator keeps 2.5 MB, and 2 MB for an effect", () => {
    expect(checkCommunityFile(png(COMMUNITY_MAX_BYTES + 1))).toBe("size");
    expect(checkCommunityFile(png(EFFECT_MAX_BYTES + 1), "effects")).toBe(
      "size",
    );
  });

  it("the ranks that run the project get the staff limits", () => {
    expect(
      checkCommunityFile(png(10_000_000), "decorations", true),
    ).toBeUndefined();
    expect(
      checkCommunityFile(png(10_000_000), "effects", true),
    ).toBeUndefined();
    expect(
      checkCommunityFile(png(STAFF_DESIGN_MAX_BYTES + 1), "nameplates", true),
    ).toBe("size");
    // WebM is not taken by the app at all (it failed too often)
    expect(checkCommunityFile(webm(1_000), "decorations", true)).toBe("type");
    expect(STAFF_DESIGN_WEBM_MAX_BYTES).toBeGreaterThan(STAFF_DESIGN_MAX_BYTES);
    expect(designLimits(true).dimension).toBe(STAFF_DESIGN_MAX_DIMENSION);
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
    expect(packProblem(item, "decorations", true)).toBeUndefined();
  });
});
