import { describe, expect, it } from "vitest";

import { listingChecklist, listingRefusal } from "./listingRequirements";

describe("listing requirements (K34)", () => {
  it("needs a picture, a banner and a description", () => {
    expect(listingChecklist({})).toEqual({
      picture: false,
      banner: false,
      description: false,
    });
    expect(
      listingChecklist({
        picture: { _id: "a" },
        banner: { _id: "b" },
        description: "Readers welcome",
      }),
    ).toEqual({ picture: true, banner: true, description: true });
  });

  it("does not count a blank description", () => {
    expect(listingChecklist({ description: "  \n " }).description).toBe(false);
    expect(listingChecklist({ description: null }).description).toBe(false);
  });

  it("reads the API's refusal, raw or parsed", () => {
    const answer = {
      type: "FailedValidation",
      error: "icon is required; description is required",
      fields: [
        { field: "icon", rule: "required" },
        { field: "description", rule: "required" },
      ],
    };
    expect(listingRefusal(answer)).toEqual(["picture", "description"]);
    expect(listingRefusal(JSON.stringify(answer))).toEqual([
      "picture",
      "description",
    ]);
    expect(
      listingRefusal({
        type: "FailedValidation",
        fields: [
          { field: "avatar", rule: "required" },
          { field: "banner", rule: "required" },
        ],
      }),
    ).toEqual(["picture", "banner"]);
  });

  it("leaves other errors alone", () => {
    expect(listingRefusal({ type: "Banned" })).toBeUndefined();
    expect(
      listingRefusal({
        type: "FailedValidation",
        fields: [{ field: "tags", rule: "count", max: 5 }],
      }),
    ).toBeUndefined();
    expect(
      listingRefusal({
        type: "FailedValidation",
        fields: [{ field: "description", rule: "length", max: 10 }],
      }),
    ).toBeUndefined();
    expect(listingRefusal("not json")).toBeUndefined();
    expect(listingRefusal(undefined)).toBeUndefined();
  });
});
