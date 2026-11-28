import { afterEach, describe, expect, it } from "vitest";

import type { AccountAge, Channel, Message } from "@zrzur/sdk/solid";

import { setAccountAge } from "./age";
import {
  isPendingRequest,
  isUnder18,
  mediaShield,
  mediaShieldFor,
  mediaShieldMode,
  setMediaShieldMode,
} from "./shield";

const teen: AccountAge = {
  birth_month: "2010-01",
  band: "teen",
  mature_access: "minor",
  can_raise: true,
};

const adult: AccountAge = {
  birth_month: "1990-03",
  band: "adult_declared",
  mature_access: "allowed",
  can_raise: true,
};

afterEach(() => {
  setAccountAge(undefined);
  globalThis.localStorage?.removeItem("zrzur:shield-media");
});

describe("Zrzur Shield: who is under 18", () => {
  it("counts teens and anyone below the minimum age, not adults or unknown ages", () => {
    expect(isUnder18(teen)).toBe(true);
    expect(isUnder18({ ...teen, band: "under_minimum" })).toBe(true);
    expect(isUnder18(adult)).toBe(false);
    expect(isUnder18({ ...adult, band: "unknown" })).toBe(false);
    expect(isUnder18(null)).toBe(false);
  });
});

describe("Zrzur Shield: the media choice", () => {
  it("is blur by default under 18 and off by default for adults", () => {
    expect(mediaShieldMode(true)).toBe("blur");
    expect(mediaShieldMode(false)).toBe("off");
  });

  it("can't be turned off under 18, but can be set to hide", () => {
    setMediaShieldMode("off");
    expect(mediaShieldMode(true)).toBe("blur");
    setMediaShieldMode("block");
    expect(mediaShieldMode(true)).toBe("block");
  });

  it("lets adults turn it on", () => {
    setMediaShieldMode("blur");
    expect(mediaShieldMode(false)).toBe("blur");
    setMediaShieldMode("off");
    expect(mediaShieldMode(false)).toBe("off");
  });

  it("follows the signed-in person's age", () => {
    setMediaShieldMode("off");
    setAccountAge(teen);
    expect(mediaShieldMode()).toBe("blur");
    setAccountAge(adult);
    expect(mediaShieldMode()).toBe("off");
  });
});

describe("Zrzur Shield: which media is covered", () => {
  const stranger = { fromSelf: false, fromFriend: false };

  it("covers media from people who aren't friends in direct messages and groups", () => {
    expect(
      mediaShield({ mode: "blur", channelType: "DirectMessage", ...stranger }),
    ).toBe("blur");
    expect(
      mediaShield({ mode: "block", channelType: "Group", ...stranger }),
    ).toBe("block");
  });

  it("never covers a friend's media or your own", () => {
    expect(
      mediaShield({
        mode: "blur",
        channelType: "DirectMessage",
        fromSelf: false,
        fromFriend: true,
      }),
    ).toBeUndefined();
    expect(
      mediaShield({
        mode: "blur",
        channelType: "Group",
        fromSelf: true,
        fromFriend: false,
      }),
    ).toBeUndefined();
  });

  it("leaves server channels and the off choice alone", () => {
    expect(
      mediaShield({ mode: "blur", channelType: "TextChannel", ...stranger }),
    ).toBeUndefined();
    expect(
      mediaShield({ mode: "off", channelType: "DirectMessage", ...stranger }),
    ).toBeUndefined();
  });
});

describe("Zrzur Shield: the media of a message", () => {
  const message = (
    relationship: string,
    self = false,
    type = "DirectMessage",
  ) =>
    ({
      channel: { type },
      author: { self, relationship },
    }) as unknown as Message;

  it("is blurred for a minor when it comes from someone who isn't a friend", () => {
    setMediaShieldMode("off");
    setAccountAge(teen);
    expect(mediaShieldFor(message("None"))).toBe("blur");
    expect(mediaShieldFor(message("Friend"))).toBeUndefined();
    expect(mediaShieldFor(message("None", true))).toBeUndefined();
    expect(
      mediaShieldFor(message("None", false, "TextChannel")),
    ).toBeUndefined();
  });

  it("is shown as is for an adult who didn't turn it on", () => {
    setMediaShieldMode("off");
    setAccountAge(adult);
    expect(mediaShieldFor(message("None"))).toBeUndefined();
  });
});

describe("Zrzur Shield: message requests", () => {
  const dm = (isMessageRequest: boolean, relationship: string) =>
    ({
      type: "DirectMessage",
      isMessageRequest,
      recipient: { relationship },
    }) as unknown as Channel;

  it("keeps a request apart until accepted", () => {
    expect(isPendingRequest(dm(true, "None"))).toBe(true);
    expect(isPendingRequest(dm(false, "None"))).toBe(false);
  });

  it("treats a request from someone who became a friend as accepted", () => {
    expect(isPendingRequest(dm(true, "Friend"))).toBe(false);
  });
});
