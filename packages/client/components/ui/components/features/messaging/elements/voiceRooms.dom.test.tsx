import { describe, expect, it } from "vitest";

import { namedChannels } from "./voiceRooms";

const A = "01MAND55N06J1KG6KB0PH630F4";
const B = "01MAND55KSHB6E9YQFXBDSAB6C";
const o = { appOrigins: ["https://app.zrzur.com"] };
const named = (text: string) => namedChannels(text, o);

describe("the channels a message names", () => {
  it("finds mentions and addresses, each once and in order", () => {
    expect(
      named(
        `تعالوا <#${B}> ثم https://app.zrzur.com/server/${B}/channel/${A}، و<#${B}>`,
      ),
    ).toEqual([B, A]);
  });
  it("knows the short domain the desktop app writes", () => {
    expect(named(`https://zrzur.cc/server/${B}/channel/${A}`)).toEqual([A]);
    expect(named(`http://zrzur.cc/server/${B}/channel/${A}`)).toEqual([]);
  });
  it("leaves out code, spoilers and addresses in <…>", () => {
    expect(
      named(
        `\`<#${A}>\` ||<#${A}>|| <https://app.zrzur.com/server/${B}/channel/${A}>`,
      ),
    ).toEqual([]);
  });
  it("is not taken in by another site or a message's address", () => {
    expect(
      named(
        `https://app.zrzur.com.evil.example/server/${B}/channel/${A} https://evil.example/server/${B}/channel/${A}`,
      ),
    ).toEqual([]);
    expect(named("<#nothing> @everyone")).toEqual([]);
  });
});
