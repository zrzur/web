import { describe, expect, it } from "vitest";

import {
  audioDeviceChoices,
  canChooseSpeaker,
  namesHidden,
  withShortcut,
} from "./deviceChoices";

const dev = (deviceId: string, label: string) => ({ deviceId, label });

describe("audioDeviceChoices", () => {
  it("puts default first, named by the system when it has a name", () => {
    const list = audioDeviceChoices(
      [dev("a", "USB mic"), dev("default", "Default - Built-in"), dev("b", "")],
      "Default",
    );
    expect(list).toEqual([
      { id: "default", label: "Default", detail: "Built-in" },
      { id: "a", label: "USB mic" },
      { id: "b", label: "b" },
    ]);
  });

  it("drops USB ids and the Windows communications entry", () => {
    const list = audioDeviceChoices(
      [
        dev("default", "Standard - Microphone (PD100X) (352f:010c)"),
        dev(
          "communications",
          "Kommunikation - Microphone (PD100X) (352f:010c)",
        ),
        dev("a", "Microphone (PD100X) (352f:010c)"),
        dev("", ""),
      ],
      "Default",
    );
    expect(list).toEqual([
      { id: "default", label: "Default", detail: "Microphone (PD100X)" },
      { id: "a", label: "Microphone (PD100X)" },
    ]);
  });

  it("always offers default, even with no devices", () => {
    expect(audioDeviceChoices([], "Default")).toEqual([
      { id: "default", label: "Default" },
    ]);
  });

  it("leaves out the virtual microphone", () => {
    const list = audioDeviceChoices(
      [dev("a", "Mic"), dev("v", "Monitor of x:stoat-virtual-source")],
      "Default",
      "stoat-virtual-source",
    );
    expect(list.map((c) => c.id)).toEqual(["default", "a"]);
  });
});

describe("namesHidden", () => {
  it("is true when every device only has its id as name", () => {
    expect(
      namesHidden([
        { id: "default", label: "Default" },
        { id: "x", label: "x" },
      ]),
    ).toBe(true);
  });
  it("is false with real names or one entry", () => {
    expect(
      namesHidden([
        { id: "default", label: "Default" },
        { id: "x", label: "Mic" },
      ]),
    ).toBe(false);
    expect(namesHidden([{ id: "default", label: "Default" }])).toBe(false);
  });
});

describe("canChooseSpeaker", () => {
  it("follows setSinkId", () => {
    expect(canChooseSpeaker({ setSinkId() {} })).toBe(true);
    expect(canChooseSpeaker({})).toBe(false);
    expect(canChooseSpeaker(undefined)).toBe(false);
  });
});

describe("withShortcut", () => {
  it("adds keys in brackets", () => {
    expect(withShortcut("Mute", "Ctrl+Shift+M")).toBe("Mute (Ctrl+Shift+M)");
    expect(withShortcut("Mute")).toBe("Mute");
  });
});
